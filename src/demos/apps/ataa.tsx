import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, PhoneStage, sar, Sheet, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import a from './ataa.module.css';

/* ───────── البيانات التجريبية ───────── */
type Category = 'food' | 'water' | 'family' | 'education' | 'health';
const categories: Record<Category, string> = { food: 'الغذاء', water: 'السقيا', family: 'الأسر', education: 'التعليم', health: 'الصحة' };

/** صيغ العدد العربية لوحدة الأثر */
interface Unit {
  price: number;
  one: string;
  two: string;
  few: string;
  many: string;
  part: string;
}

interface Need {
  label: string;
  share: number;
}

interface Cause {
  id: string;
  name: string;
  place: string;
  category: Category;
  goal: number;
  base: number;
  donors: number;
  story: string;
  unit: Unit;
  needs: Need[];
  updates: { daysAgo: number; title: string; text: string }[];
}

interface Gift {
  to: string;
  from: string;
  message: string;
  pattern: Pattern;
}

interface Donation {
  id: string;
  causeId: string;
  amount: number;
  at: string;
  monthly: boolean;
  stoppedAt?: string;
  zakat?: boolean;
  gift?: Gift;
  sample?: boolean;
}

/** A donation made outside the app: counts in totals and CSV, never in campaign progress */
interface External {
  id: string;
  to: string;
  amount: number;
  at: string;
  zakat: boolean;
}

type Pattern = 'sadu' | 'olive' | 'pomegranate';
const patterns: Record<Pattern, string> = { sadu: 'سدو', olive: 'زيتون', pomegranate: 'رمان' };

const causes: Cause[] = [
  {
    id: 'salal',
    name: 'سلة الشهر، جنوب الرياض',
    place: 'العزيزية ومنفوحة',
    category: 'food',
    goal: 62_500,
    base: 38_415,
    donors: 417,
    story: 'سلة غذائية تكفي أسرة من خمسة أفراد قرابة شهر: أرز ودقيق وزيت وتمر وبقوليات، تُسلَّم للبيت دون طابور.',
    unit: { price: 50, one: 'سلة غذائية واحدة', two: 'سلتان غذائيتان', few: 'سلال غذائية', many: 'سلة غذائية', part: 'سلة غذائية' },
    needs: [
      { label: 'الأرز والدقيق', share: 0.4 },
      { label: 'الزيت والبقوليات', share: 0.3 },
      { label: 'التمر والحليب', share: 0.2 },
      { label: 'النقل والتغليف', share: 0.1 },
    ],
    updates: [
      { daysAgo: 4, title: 'تسليم 173 سلة من 190', text: '17 أسرة لم ترد على الاتصال، وتبقى سلالها في المستودع.' },
      { daysAgo: 19, title: 'سُجّلت 190 أسرة', text: 'راجع الفريق الميداني البيانات في 3 أحياء. موعد التسليم كل خميس.' },
    ],
  },
  {
    id: 'suqya',
    name: 'سقيا الوادي',
    place: 'قرى غرب عسير',
    category: 'water',
    goal: 45_000,
    base: 44_085,
    donors: 683,
    story: 'خزانات وصهاريج ماء للبيوت البعيدة عن الشبكة، مع صيانة المضخة المشتركة في القرية.',
    unit: { price: 25, one: 'ألف لتر ماء', two: 'ألفا لتر ماء', few: 'آلاف لتر ماء', many: 'ألف لتر ماء', part: 'ألف لتر ماء' },
    needs: [
      { label: 'خزانات منزلية', share: 0.55 },
      { label: 'رحلات الصهاريج', share: 0.3 },
      { label: 'صيانة المضخة', share: 0.15 },
    ],
    updates: [{ daysAgo: 6, title: 'رُكّب 19 خزاناً', text: 'المضخة تنتظر قطعة غيار من المورّد.' }],
  },
  {
    id: 'kiswa',
    name: 'دفء الشتاء',
    place: 'مرتفعات تبوك',
    category: 'family',
    goal: 35_640,
    base: 11_375,
    donors: 143,
    story: 'كسوة شتوية وبطانيات لأطفال الأسر المتعففة قبل أشد أسابيع البرد.',
    unit: { price: 120, one: 'كسوة طفل واحد', two: 'كسوتا طفلين', few: 'كسوات أطفال', many: 'كسوة طفل', part: 'كسوة طفل' },
    needs: [
      { label: 'معاطف وأحذية', share: 0.5 },
      { label: 'بطانيات', share: 0.3 },
      { label: 'مدافئ آمنة', share: 0.2 },
    ],
    updates: [{ daysAgo: 2, title: 'تسليم 64 بطانية', text: 'وُزّعت البطانيات قبل المعاطف بسبب البرد. المعاطف والأحذية لم تُشترَ بعد.' }],
  },
  {
    id: 'haqiba',
    name: 'حقائب الفصل الثاني',
    place: 'مدارس أطراف جازان',
    category: 'education',
    goal: 28_350,
    base: 16_935,
    donors: 209,
    story: 'حقيبة مدرسية كاملة بدفاترها وأدواتها لكل طالب يبدأ الفصل الثاني دون نواقص.',
    unit: { price: 90, one: 'حقيبة مدرسية واحدة', two: 'حقيبتان مدرسيتان', few: 'حقائب مدرسية', many: 'حقيبة مدرسية', part: 'حقيبة مدرسية' },
    needs: [
      { label: 'الحقائب', share: 0.35 },
      { label: 'الدفاتر والأدوات', share: 0.4 },
      { label: 'الزي المدرسي', share: 0.25 },
    ],
    updates: [{ daysAgo: 11, title: 'وصلت قوائم 6 مدارس', text: 'أرسل المرشدون الطلابيون أعداد المستحقين دون أسمائهم. بقيت مدرستان.' }],
  },
  {
    id: 'balsam',
    name: 'علاج طبيعي لكبار السن',
    place: 'القصيم',
    category: 'health',
    goal: 78_400,
    base: 29_745,
    donors: 168,
    story: 'جلسات علاج طبيعي وأجهزة مساندة لكبار السن الذين لا يقدرون على تكلفتها.',
    unit: { price: 200, one: 'جلسة علاج واحدة', two: 'جلستا علاج', few: 'جلسات علاج', many: 'جلسة علاج', part: 'جلسة علاج' },
    needs: [
      { label: 'الجلسات العلاجية', share: 0.55 },
      { label: 'الكراسي المتحركة', share: 0.3 },
      { label: 'نقل المرضى', share: 0.15 },
    ],
    updates: [],
  },
  {
    id: 'sakan',
    name: 'ترميم البيوت',
    place: 'الأحساء',
    category: 'family',
    goal: 118_750,
    base: 118_750,
    donors: 641,
    story: 'ترميم أسقف وتمديدات كهرباء في بيوت متهالكة تسكنها أرامل وأيتام.',
    unit: { price: 500, one: 'متر مربع مرمَّم', two: 'متران مربعان مرمَّمان', few: 'أمتار مربعة مرمَّمة', many: 'متراً مربعاً مرمَّماً', part: 'متر مربع' },
    needs: [
      { label: 'الأسقف والعزل', share: 0.6 },
      { label: 'الكهرباء والسباكة', share: 0.4 },
    ],
    updates: [{ daysAgo: 15, title: 'بدأ العزل في 4 بيوت', text: 'اكتمل المبلغ. المدة المقدرة شهران، وتمديدات الكهرباء لم تبدأ.' }],
  },
];

const t0 = todayIso();
/** Receipt number: AT-<yymm>-<5 digits> */
const refNo = (at: string, n: number) => `AT-${at.slice(2, 4)}${at.slice(5, 7)}-${n}`;
const past = (days: number, n: number, d: Omit<Donation, 'id' | 'at' | 'sample' | 'monthly'> & { monthly?: boolean }): Donation => {
  const at = addDays(t0, -days);
  return { monthly: false, ...d, at, id: refNo(at, n), sample: true };
};
const seed: Donation[] = [
  past(6, 48307, { causeId: 'suqya', amount: 75 }),
  past(17, 47952, { causeId: 'haqiba', amount: 90, monthly: true }),
  past(34, 46118, { causeId: 'salal', amount: 310 }),
  past(52, 44760, { causeId: 'kiswa', amount: 240, gift: { to: 'جدتي أم عبدالرحمن منيرة بنت سليمان العبدالكريم رحمها الله', from: '', message: '', pattern: 'olive' } }),
  past(79, 42035, { causeId: 'salal', amount: 1284.5, zakat: true }),
  past(101, 39874, { causeId: 'suqya', amount: 125 }),
  past(134, 36590, { causeId: 'balsam', amount: 100, monthly: true, stoppedAt: addDays(t0, -68) }),
  past(167, 33201, { causeId: 'haqiba', amount: 500 }),
  past(208, 29446, { causeId: 'kiswa', amount: 120 }),
];

const pages = ['causes', 'cause', 'give', 'zakat', 'impact'] as const;
type Page = (typeof pages)[number];

interface Nav {
  go: (p: Page, param?: string) => void;
  href: (p: Page, param?: string) => string;
}

/* ───────── أدوات ───────── */
function unitPhrase(n: number, u: Unit) {
  if (n === 1) return u.one;
  if (n === 2) return u.two;
  const r = n % 100;
  return `${fmt(n)} ${r >= 3 && r <= 10 ? u.few : u.many}`;
}

function impactText(amount: number, u: Unit) {
  const n = Math.floor(amount / u.price);
  if (n >= 1) return unitPhrase(n, u);
  return `${Math.round((amount / u.price) * 100)}% من ثمن ${u.part}`;
}

/** موعد الدفعة الشهرية القادمة: أول موعد (كل 30 يوماً) لم يمضِ بعد */
function nextPayment(at: string) {
  const today = todayIso();
  let next = addDays(at, 30);
  while (next < today) next = addDays(next, 30);
  return next;
}

/** يقبل الأرقام العربية والفاصلة، ويعيد NaN لغير الأرقام، وصفراً للحقل الفارغ */
function toNumber(raw: string) {
  const clean = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[,\s٬]/g, '')
    .replace('٫', '.');
  return clean === '' ? 0 : /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
}

const causeById = (id: string) => causes.find((c) => c.id === id);
const raisedFor = (c: Cause, gifts: Donation[]) => c.base + gifts.reduce((sum, d) => sum + (d.causeId === c.id ? d.amount : 0), 0);
const percent = (raised: number, goal: number) => Math.min(100, Math.floor((raised / goal) * 100));
const refLabel = (id: string) => id.toUpperCase();
const money = (n: number) => sar(n, n % 1 ? 2 : 0);
const sumOf = (list: { amount: number }[]) => list.reduce((n, d) => n + d.amount, 0);
const typeLabel = (d: Donation) => (d.zakat ? 'زكاة' : d.monthly ? 'صدقة شهرية' : 'صدقة');
const fullDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
/** Loose Arabic matching: hamza forms, ta marbuta, alef maqsura and diacritics */
const normalize = (text: string) =>
  text
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();

interface Row {
  id: string;
  at: string;
  name: string;
  type: string;
  amount: number;
  zakat: boolean;
}

function downloadCsv(rows: Row[]) {
  const cell = (v: string | number) => {
    const text = String(v);
    // a leading =+-@ would run as a formula in spreadsheet apps
    return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
  };
  const lines = [['رقم', 'تاريخ', 'حملة', 'نوع', 'مبلغ'], ...rows.map((r) => [r.id, r.at, r.name, r.type, r.amount.toFixed(2)])];
  const url = URL.createObjectURL(new Blob([`\uFEFF${lines.map((l) => l.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ataa-donations.csv';
  link.click();
  URL.revokeObjectURL(url);
}

/* ───────── لبنات الواجهة ───────── */
/** 2px funding line */
function Line({ value, label }: { value: number; label: string }) {
  return (
    <span className={a.line} role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${value}%` }} />
    </span>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={a.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/** Two-cell voucher amount box: riyals | halalas */
function AmountCells({ riyals, halalas }: { riyals: ReactNode; halalas: string }) {
  return (
    <div className={a.cells}>
      <div>
        <span>ريال</span>
        {riyals}
      </div>
      <div>
        <span>هللة</span>
        <b className={a.num}>{halalas}</b>
      </div>
    </div>
  );
}

const halalasOf = (n: number) => String(Math.round(n * 100) % 100).padStart(2, '0');
const donationCount = (n: number) => arCount(n, 'تبرع واحد', 'تبرعان', 'تبرعات', 'تبرعاً');

function GiftCard({ gift, amount, cause }: { gift: Gift; amount: number; cause: Cause }) {
  const id = `p${useId().replace(/\W/g, '')}`;
  return (
    <div className={a.giftCard}>
      <svg className={a.giftBand} width="100%" height="44" aria-hidden="true">
        <defs>
          <pattern id={id} width="36" height="44" patternUnits="userSpaceOnUse">
            {gift.pattern === 'sadu' && <path d="M0 22 18 4l18 18-18 18zM12 22l6-6 6 6-6 6zM0 2h36M0 42h36" />}
            {gift.pattern === 'olive' && <path d="M0 30q18-20 36 0M9 24q-4-12 6-14 4 10-6 14M27 24q4-12-6-14-4 10 6 14M18 34a3 4 0 1 0 .1 0" />}
            {gift.pattern === 'pomegranate' && <path d="M18 14a11 11 0 1 0 .1 0M13 15l-2-8 7 4 7-4-2 8M18 20v10M13 25h10" />}
          </pattern>
        </defs>
        <rect width="100%" height="44" fill={`url(#${id})`} />
      </svg>
      <div className={a.giftBody}>
        <p className={a.giftTo}>إلى {gift.to.trim() || 'اسم المستلم'}</p>
        <p>{gift.message.trim() || 'تبرعت باسمك في هذه الحملة.'}</p>
        <p className={a.giftImpact}>
          {impactText(amount || cause.unit.price, cause.unit)} ضمن «{cause.name}»
        </p>
        {gift.from.trim() && <p className={a.giftFrom}>من {gift.from.trim()}</p>}
      </div>
    </div>
  );
}

/* ───────── الصفحات ───────── */
function CausesPage({ gifts, go, href }: { gifts: Donation[] } & Nav) {
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const [query, setQuery] = useState('');
  const openCount = causes.filter((c) => raisedFor(c, gifts) < c.goal).length;
  const list = causes.filter((c) => (filter === 'all' || c.category === filter) && normalize(`${c.name} ${c.place} ${c.story}`).includes(normalize(query)));

  return (
    <div className={a.page}>
      <header className={a.head}>
        <h1 className={a.title}>الحملات</h1>
        <Link to={href('impact')} go={() => go('impact')} className={a.textLink}>
          سجل تبرعاتي
        </Link>
      </header>
      <p className={a.fine}>
        {arCount(causes.length, 'حملة واحدة', 'حملتان', 'حملات', 'حملة')}، {openCount} مفتوحة
      </p>

      <label className={a.search}>
        <Icon name="search" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الحملة أو المنطقة" aria-label="ابحث في الحملات" enterKeyHint="search" />
      </label>

      <div className={a.chips} role="group" aria-label="تصنيف الحملات">
        {(['all', ...Object.keys(categories)] as (Category | 'all')[]).map((c) => (
          <button key={c} type="button" className={a.chip} aria-pressed={filter === c} onClick={() => setFilter(c)}>
            {c === 'all' ? 'الكل' : categories[c]}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Blank
          title="لا توجد حملة بهذا الوصف"
          hint="جرّب كلمة أخرى أو تصنيفاً مختلفاً."
          action={
            <button
              type="button"
              className={a.btn}
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              مسح البحث
            </button>
          }
        />
      ) : (
        <ul className={a.causes}>
          {list.map((c) => {
            const raised = raisedFor(c, gifts);
            return (
              <li key={c.id}>
                <Link to={href('cause', c.id)} go={() => go('cause', c.id)} className={a.causeRow}>
                  <span className={a.grow}>
                    <span className={a.causeName}>{c.name}</span>
                    <span className={a.causePlace}>{c.place}</span>
                  </span>
                  <span className={a.remaining}>
                    {raised >= c.goal ? (
                      <span className={a.ok}>اكتملت</span>
                    ) : (
                      <>
                        <span className={a.causePlace}>المتبقي</span>
                        <b className={a.money}>{sar(c.goal - raised)}</b>
                      </>
                    )}
                  </span>
                  <Line value={percent(raised, c.goal)} label={`نسبة التمويل لحملة ${c.name}`} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className={a.fine}>لا يُخصم أي مبلغ.</p>
    </div>
  );
}

function BackLink({ to, label, go }: { to: string; label: string; go: () => void }) {
  return (
    <Link to={to} go={go} className={a.back}>
      <Icon name="arrowR" />
      <span>{label}</span>
    </Link>
  );
}

function NotFound({ go, href }: Nav) {
  return (
    <div className={a.page}>
      <h1 className={a.title}>الحملة غير موجودة</h1>
      <Blank
        title="لم نجد هذه الحملة"
        hint="ربما تغيّر الرابط أو انتهت الحملة."
        action={
          <Link to={href('causes')} go={() => go('causes')} className={a.primary}>
            تصفّح الحملات
          </Link>
        }
      />
    </div>
  );
}

function CausePage({ cause, gifts, go, href }: { cause: Cause; gifts: Donation[] } & Nav) {
  const [view, setView] = useState<'needs' | 'updates'>('needs');
  const raised = raisedFor(cause, gifts);
  const mine = gifts.filter((d) => d.causeId === cause.id);
  const done = raised >= cause.goal;
  const donors = cause.donors + (mine.length > 0 ? 1 : 0);
  let left = raised;
  let unassigned = cause.goal;
  const needs = cause.needs.map((n, i) => {
    // the last item absorbs rounding so the footer matches the goal
    const cost = i === cause.needs.length - 1 ? unassigned : Math.round(cause.goal * n.share);
    unassigned -= cost;
    const funded = Math.max(0, Math.min(cost, left));
    left -= funded;
    return { ...n, cost, funded };
  });
  const updates = [
    ...mine.map((d) => ({ key: d.id, at: d.at, title: `تبرعك بمبلغ ${money(d.amount)}`, text: `يعادل ${impactText(d.amount, cause.unit)}.`, own: true })),
    ...cause.updates.map((u) => ({ key: u.title, at: addDays(t0, -u.daysAgo), title: u.title, text: u.text, own: false })),
  ].sort((x, y) => y.at.localeCompare(x.at));

  return (
    <div className={a.page}>
      <BackLink to={href('causes')} go={() => go('causes')} label="الحملات" />
      <div className={a.causeHero}>
        <h1 className={a.title}>{cause.name}</h1>
        <p className={a.causePlace}>
          {cause.place}، {categories[cause.category]}
        </p>
        {done && <p className={a.ok}>اكتمل المبلغ</p>}
      </div>
      <p className={a.story}>{cause.story}</p>

      <div className={a.panel}>
        <p className={a.raised}>
          <b className={a.money}>{sar(raised)}</b>
          <span>من {sar(cause.goal)}</span>
        </p>
        <Line value={percent(raised, cause.goal)} label="نسبة التمويل" />
        <p className={a.fine}>
          جُمع <span className={a.num}>{percent(raised, cause.goal)}%</span> من <span className={a.num}>{fmt(donors)}</span> {donors % 100 >= 3 && donors % 100 <= 10 ? 'متبرعين' : 'متبرعاً'}
        </p>
      </div>

      <div className={a.toggle} role="group" aria-label="تفاصيل الحملة">
        <button type="button" aria-pressed={view === 'needs'} onClick={() => setView('needs')}>
          تفصيل الاحتياج
        </button>
        <button type="button" aria-pressed={view === 'updates'} onClick={() => setView('updates')}>
          المستجدات
        </button>
      </div>

      {view === 'needs' ? (
        <div className={a.tableWrap}>
          <table className={a.needs}>
            <thead>
              <tr>
                <th scope="col">البند</th>
                <th scope="col">التكلفة</th>
                <th scope="col">المموَّل</th>
              </tr>
            </thead>
            <tbody>
              {needs.map((n) => (
                <tr key={n.label}>
                  <th scope="row">{n.label}</th>
                  <td>{sar(n.cost)}</td>
                  <td className={n.funded >= n.cost ? a.ok : undefined}>{sar(n.funded)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">المجموع</th>
                <td>{sar(cause.goal)}</td>
                <td>{sar(needs.reduce((sum, n) => sum + n.funded, 0))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : updates.length === 0 ? (
        <Blank title="لا مستجدات بعد" />
      ) : (
        <ol className={a.updates}>
          {updates.map((u) => (
            <li key={u.key}>
              <time dateTime={u.at}>{gDate(u.at)}</time>
              <strong className={u.own ? a.own : undefined}>{u.title}</strong>
              <p>{u.text}</p>
            </li>
          ))}
        </ol>
      )}

      <div className={a.dock}>
        {done ? (
          <Link to={href('causes')} go={() => go('causes')} className={`${a.btn} ${a.wide}`}>
            الحملات المفتوحة
          </Link>
        ) : (
          <Link to={href('give', cause.id)} go={() => go('give', cause.id)} className={`${a.primary} ${a.wide}`}>
            تبرع
          </Link>
        )}
      </div>
    </div>
  );
}

const presets = [50, 150, 300, 500];

function GivePage({
  cause,
  gifts,
  zakat,
  clearZakat,
  onGive,
  go,
  href,
}: { cause: Cause; gifts: Donation[]; zakat: number | null; clearZakat: () => void; onGive: (d: Donation) => void } & Nav) {
  const [raw, setRaw] = useState(() => String(zakat ?? cause.unit.price * 3));
  const [monthly, setMonthly] = useState(false);
  const [isGift, setIsGift] = useState(false);
  const [gift, setGift] = useState<Gift>({ to: '', from: '', message: '', pattern: 'sadu' });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const amount = toNumber(raw);
  const left = Math.max(0, cause.goal - raisedFor(cause, gifts));
  const amountError = Number.isNaN(amount) ? 'اكتب المبلغ بالأرقام فقط' : amount < 10 ? 'أقل مبلغ للتبرع 10 ر.س' : amount > 1_000_000 ? 'أقصى مبلغ في النموذج 1,000,000 ر.س' : '';
  const nameError = isGift && !gift.to.trim() ? 'اكتب اسم المستلم' : '';
  const valid = !Number.isNaN(amount) && amount > 0;
  const isZakat = zakat !== null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (amountError || nameError) return;
    run(
      () =>
        onGive({
          id: refNo(todayIso(), 10000 + Math.floor(Math.random() * 90000)),
          causeId: cause.id,
          amount,
          at: todayIso(),
          monthly: monthly && !isZakat,
          zakat: isZakat || undefined,
          gift: isGift ? gift : undefined,
        }),
      900,
    );
  };

  if (left === 0) {
    return (
      <div className={a.page}>
        <BackLink to={href('cause', cause.id)} go={() => go('cause', cause.id)} label={cause.name} />
        <h1 className={a.title}>اكتملت الحملة</h1>
        <Blank
          title={`بلغت «${cause.name}» هدفها`}
          hint="اختر حملة أخرى مفتوحة."
          action={
            <Link to={href('causes')} go={() => go('causes')} className={a.primary}>
              تصفّح الحملات
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <form className={a.page} onSubmit={submit} noValidate>
      <BackLink to={href('cause', cause.id)} go={() => go('cause', cause.id)} label={cause.name} />
      <h1 className={a.title}>{isZakat ? 'إخراج الزكاة' : 'تبرعك'}</h1>

      {isZakat && (
        <div className={a.note}>
          <p>هذا المبلغ مسجَّل زكاةً بحسب حاسبتك.</p>
          <button type="button" className={`${a.btn} ${a.tap}`} onClick={clearZakat}>
            اجعله صدقة
          </button>
        </div>
      )}

      <div className={a.amountBox}>
        <label htmlFor="ataa-amount">المبلغ بالريال</label>
        <AmountCells
          halalas={valid ? halalasOf(amount) : '00'}
          riyals={
            <input
              id="ataa-amount"
              className={a.amountInput}
              inputMode="decimal"
              autoComplete="off"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              aria-invalid={tried && !!amountError}
              aria-describedby="ataa-impact"
            />
          }
        />
        <p id="ataa-impact" className={a.impactLine} aria-live="polite">
          {valid ? (
            <>
              {sar(amount, amount % 1 ? 2 : 0)} = <strong>{impactText(amount, cause.unit)}</strong>
            </>
          ) : (
            'اكتب مبلغاً لترى أثره'
          )}
        </p>
      </div>
      {tried && amountError && (
        <p className={a.error} role="alert">
          {amountError}
        </p>
      )}
      {valid && amount > left && <p className={a.fine}>يزيد على المتبقي بمقدار {sar(amount - left)}، ويُسجَّل كاملاً لهذه الحملة.</p>}

      <div className={a.presets} role="group" aria-label="مبالغ مقترحة">
        {presets.map((p) => (
          <button key={p} type="button" aria-pressed={amount === p} onClick={() => setRaw(String(p))}>
            {sar(p)}
          </button>
        ))}
      </div>

      {!isZakat && (
        <>
          <div className={a.toggle} role="group" aria-label="تكرار التبرع">
            <button type="button" aria-pressed={!monthly} onClick={() => setMonthly(false)}>
              مرة واحدة
            </button>
            <button type="button" aria-pressed={monthly} onClick={() => setMonthly(true)}>
              كل شهر
            </button>
          </div>
          {monthly && <p className={a.fine}>يُكرَّر المبلغ شهرياً، وتوقفه من صفحة «سجلي».</p>}
        </>
      )}

      <label className={a.check}>
        <input type="checkbox" checked={isGift} onChange={(e) => setIsGift(e.target.checked)} />
        <span>تبرع باسم شخص</span>
      </label>

      {isGift && (
        <fieldset className={a.designer}>
          <legend>بطاقة الإهداء</legend>
          <GiftCard gift={gift} amount={valid ? amount : 0} cause={cause} />
          <div className={a.patternPick} role="group" aria-label="نقش البطاقة">
            {(Object.keys(patterns) as Pattern[]).map((p) => (
              <button key={p} type="button" aria-pressed={gift.pattern === p} onClick={() => setGift({ ...gift, pattern: p })}>
                {patterns[p]}
              </button>
            ))}
          </div>
          <label className={a.field}>
            <span>اسم المستلم</span>
            <input className={a.input} value={gift.to} maxLength={30} onChange={(e) => setGift({ ...gift, to: e.target.value })} aria-invalid={tried && !!nameError} />
            {tried && nameError && (
              <small className={a.error} role="alert">
                {nameError}
              </small>
            )}
          </label>
          <label className={a.field}>
            <span>اسمك (اختياري)</span>
            <input className={a.input} value={gift.from} maxLength={30} onChange={(e) => setGift({ ...gift, from: e.target.value })} />
          </label>
          <label className={a.field}>
            <span>
              رسالتك (اختيارية) <span className={a.num}>{gift.message.length}/90</span>
            </span>
            <textarea className={a.input} value={gift.message} maxLength={90} onChange={(e) => setGift({ ...gift, message: e.target.value })} />
          </label>
        </fieldset>
      )}

      <p className={a.note}>
        <Icon name="lock" />
        <span>لا تُطلب بيانات بطاقة ولا يُخصم أي مبلغ.</span>
      </p>

      <div className={a.dock}>
        <button type="submit" className={`${a.primary} ${a.wide}`} disabled={pending}>
          {pending ? 'جارٍ إتمام التبرع' : valid ? `تبرع بمبلغ ${sar(amount, amount % 1 ? 2 : 0)}${monthly && !isZakat ? ' شهرياً' : ''}` : 'تبرع'}
        </button>
      </div>
    </form>
  );
}

interface ZakatForm {
  cash: string;
  gold: string;
  karat: '24' | '22' | '21' | '18';
  trade: string;
  debts: string;
  price: string;
  nisab: string;
  hawl: boolean;
}

const zakatSeed: ZakatForm = { cash: '', gold: '', karat: '21', trade: '', debts: '', price: '480', nisab: '85', hawl: true };

function NumberField({ label, hint, value, error, onChange }: { label: string; hint?: string; value: string; error?: string; onChange: (v: string) => void }) {
  return (
    <label className={a.field}>
      <span>{label}</span>
      <input className={a.input} inputMode="decimal" autoComplete="off" placeholder="0" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} />
      {error ? (
        <small className={a.error} role="alert">
          {error}
        </small>
      ) : (
        hint && <small className={a.fine}>{hint}</small>
      )}
    </label>
  );
}

function ZakatPage({ gifts, onDonate, onEdit, onCopy }: { gifts: Donation[]; onDonate: (amount: number, causeId: string) => void; onEdit: () => void; onCopy: (text: string, done: string) => void }) {
  const [form, setForm] = usePersisted<ZakatForm>('ataa:zakat', zakatSeed);
  const open = causes.filter((c) => raisedFor(c, gifts) < c.goal);
  const [causeId, setCauseId] = useState(open[0]?.id ?? '');
  const set = (patch: Partial<ZakatForm>) => {
    onEdit();
    setForm((f) => ({ ...f, ...patch }));
  };

  const v = { cash: toNumber(form.cash), gold: toNumber(form.gold), trade: toNumber(form.trade), debts: toNumber(form.debts), price: toNumber(form.price), nisab: toNumber(form.nisab) };
  const bad = (n: number) => (Number.isNaN(n) ? 'اكتب رقماً موجباً' : '');
  const priceError = bad(v.price) || (v.price === 0 ? 'أدخل سعر الجرام' : '');
  const nisabError = bad(v.nisab) || (v.nisab === 0 ? 'أدخل وزن النصاب' : '');
  const invalid = !!(priceError || nisabError || [v.cash, v.gold, v.trade, v.debts].some(Number.isNaN));
  const goldValue = invalid ? 0 : v.gold * v.price * (Number(form.karat) / 24);
  const net = invalid ? 0 : Math.max(0, v.cash + goldValue + v.trade - v.debts);
  const nisabValue = invalid ? 0 : v.nisab * v.price;
  const reached = !invalid && net >= nisabValue;
  const due = reached && form.hawl ? Math.round(net * 2.5) / 100 : 0;
  const entered = v.cash > 0 || v.gold > 0 || v.trade > 0;

  const statement = () =>
    [
      `حساب الزكاة بتاريخ ${fullDate(todayIso())}`,
      `النقد والأرصدة: ${money(v.cash)}`,
      `الذهب: ${v.gold} جرام عيار ${form.karat} × ${money(v.price)} لجرام 24 = ${money(Math.round(goldValue * 100) / 100)}`,
      `عروض التجارة: ${money(v.trade)}`,
      `الديون الحالّة: ${money(v.debts)}`,
      `الصافي: ${money(Math.round(net * 100) / 100)}`,
      `النصاب: ${v.nisab} جرام = ${money(nisabValue)}`,
      !reached ? 'لم يبلغ النصاب' : !form.hawl ? 'لم يمضِ الحول' : 'مضى الحول',
      `الواجب (2.5%): ${money(due)}`,
    ].join('\n');

  return (
    <div className={a.page}>
      <h1 className={a.title}>حاسبة الزكاة</h1>
      <p className={a.fine}>النتيجة تقدير للمساعدة وليست فتوى. راجع أهل العلم في حالتك، وحدّث سعر الذهب يوم إخراج الزكاة.</p>

      <div className={a.formStack}>
        <NumberField label="النقد والأرصدة (ر.س)" value={form.cash} error={bad(v.cash)} onChange={(cash) => set({ cash })} />
        <div className={a.pair}>
          <NumberField label="الذهب المدّخر (جرام)" value={form.gold} error={bad(v.gold)} onChange={(gold) => set({ gold })} />
          <label className={a.field}>
            <span>العيار</span>
            <select className={a.input} value={form.karat} onChange={(e) => set({ karat: e.target.value as ZakatForm['karat'] })}>
              {['24', '22', '21', '18'].map((k) => (
                <option key={k} value={k}>
                  عيار {k}
                </option>
              ))}
            </select>
          </label>
        </div>
        <NumberField label="عروض التجارة والأسهم للمتاجرة (ر.س)" value={form.trade} error={bad(v.trade)} onChange={(trade) => set({ trade })} />
        <NumberField label="ديون حالّة عليك (ر.س)" value={form.debts} error={bad(v.debts)} onChange={(debts) => set({ debts })} />
        <div className={a.pair}>
          <NumberField label="سعر جرام 24 (ر.س)" hint="عدّله بسعر اليوم" value={form.price} error={priceError} onChange={(price) => set({ price })} />
          <NumberField label="النصاب (جرام ذهب)" hint="الشائع 85 جراماً" value={form.nisab} error={nisabError} onChange={(nisab) => set({ nisab })} />
        </div>
        <label className={a.check}>
          <input type="checkbox" checked={form.hawl} onChange={(e) => set({ hawl: e.target.checked })} />
          <span>مضى على هذا المال حول كامل</span>
        </label>
      </div>

      <section className={a.statement} aria-live="polite">
        <h2>بيان الحساب</h2>
        <dl>
          {(
            [
              ['النقد والأرصدة', v.cash],
              ['الذهب', goldValue],
              ['عروض التجارة', v.trade],
              ['تُطرح الديون الحالّة', v.debts],
              ['الصافي', net],
              ['النصاب', nisabValue],
            ] as const
          ).map(([label, n]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{invalid ? '' : money(Math.round(n * 100) / 100)}</dd>
            </div>
          ))}
          <div className={a.due}>
            <dt>{invalid ? 'صحّح الحقول المشار إليها' : !entered ? 'أدخل أموالك لنحسب زكاتك' : !reached ? 'مالك لم يبلغ النصاب' : !form.hawl ? 'لم يمضِ الحول بعد' : 'الزكاة الواجبة (2.5%)'}</dt>
            <dd>{sar(due, due % 1 ? 2 : 0)}</dd>
          </div>
        </dl>
        {entered && !invalid && (
          <button type="button" className={a.textBtn} onClick={() => onCopy(statement(), 'نُسخ الحساب')}>
            <Icon name="copy" />
            نسخ الحساب
          </button>
        )}
      </section>

      {due > 0 &&
        (open.length === 0 ? (
          <Blank title="كل الحملات اكتملت" />
        ) : (
          <div className={a.panel}>
            <label className={a.field}>
              <span>وجّه زكاتك إلى</span>
              <select className={a.input} value={causeId} onChange={(e) => setCauseId(e.target.value)}>
                {open.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}، {c.place}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={`${a.primary} ${a.wide}`} disabled={due < 10} onClick={() => onDonate(due, causeId)}>
              تبرع {money(due)}
            </button>
            {due < 10 && <p className={a.fine}>أقل مبلغ يمكن تحويله في النموذج 10 ر.س.</p>}
          </div>
        ))}
    </div>
  );
}

function ExternalForm({ onAdd }: { onAdd: (e: External) => void }) {
  const [to, setTo] = useState('');
  const [raw, setRaw] = useState('');
  const [at, setAt] = useState(() => todayIso());
  const [zakat, setZakat] = useState(false);
  const [tried, setTried] = useState(false);
  const amount = toNumber(raw);
  const toError = to.trim() ? '' : 'اكتب اسم الجهة';
  const amountError = amount > 0 && amount <= 10_000_000 ? '' : 'اكتب مبلغاً أكبر من صفر';
  const dateError = at && at <= todayIso() ? '' : 'اختر تاريخاً لا يتجاوز اليوم';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (toError || amountError || dateError) return;
    onAdd({ id: `EX-${uid().slice(0, 5).toUpperCase()}`, to: to.trim(), amount, at, zakat });
    setTo('');
    setRaw('');
    setTried(false);
  };

  return (
    <form className={`${a.formStack} ${a.externalForm}`} onSubmit={submit} noValidate>
      <label className={a.field}>
        <span>الجهة</span>
        <input className={a.input} value={to} maxLength={60} onChange={(e) => setTo(e.target.value)} aria-invalid={tried && !!toError} />
        {tried && toError && (
          <small className={a.error} role="alert">
            {toError}
          </small>
        )}
      </label>
      <div className={a.pair}>
        <NumberField label="المبلغ (ر.س)" value={raw} error={tried ? amountError : ''} onChange={setRaw} />
        <label className={a.field}>
          <span>التاريخ</span>
          <input className={a.input} type="date" value={at} max={todayIso()} onChange={(e) => setAt(e.target.value)} aria-invalid={tried && !!dateError} />
          {tried && dateError && (
            <small className={a.error} role="alert">
              {dateError}
            </small>
          )}
        </label>
      </div>
      <label className={a.field}>
        <span>النوع</span>
        <select className={a.input} value={zakat ? 'zakat' : 'sadaqa'} onChange={(e) => setZakat(e.target.value === 'zakat')}>
          <option value="sadaqa">صدقة</option>
          <option value="zakat">زكاة</option>
        </select>
      </label>
      <button type="submit" className={`${a.btn} ${a.tap}`}>
        تسجيل
      </button>
    </form>
  );
}

type Filter = 'all' | 'once' | 'monthly' | 'zakat' | 'gift';
const filters: Record<Filter, string> = { all: 'الكل', once: 'مرة واحدة', monthly: 'شهري', zakat: 'زكاة', gift: 'باسم شخص' };

interface ImpactProps extends Nav {
  gifts: Donation[];
  external: External[];
  onReceipt: (id: string) => void;
  onStop: (id: string) => void;
  onResume: (id: string) => void;
  onAdd: (e: External) => void;
  onRemove: (id: string) => void;
}

function ImpactPage({ gifts, external, onReceipt, onStop, onResume, onAdd, onRemove, go, href }: ImpactProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [removed, setRemoved] = useState<External | null>(null);
  const count = gifts.length + external.length;
  const supported = causes.map((c) => ({ c, sum: sumOf(gifts.filter((d) => d.causeId === c.id)) })).filter((x) => x.sum > 0);
  const plans = gifts.filter((d) => d.monthly);
  const list: (Row & { gift?: Donation })[] = [
    ...gifts
      .filter((d) => filter === 'all' || (filter === 'once' ? !d.monthly : filter === 'monthly' ? d.monthly : filter === 'zakat' ? d.zakat : d.gift))
      .map((d) => ({ id: refLabel(d.id), at: d.at, name: causeById(d.causeId)?.name ?? '', type: typeLabel(d), amount: d.amount, zakat: !!d.zakat, gift: d })),
    ...external
      .filter((e) => filter === 'all' || filter === 'once' || (filter === 'zakat' && e.zakat))
      .map((e) => ({ id: e.id, at: e.at, name: e.to, type: e.zakat ? 'زكاة' : 'صدقة', amount: e.amount, zakat: e.zakat })),
  ].sort((x, y) => y.at.localeCompare(x.at));
  const months = new Map<string, typeof list>();
  for (const r of list) months.set(r.at.slice(0, 7), [...(months.get(r.at.slice(0, 7)) ?? []), r]);

  const row = (r: (typeof list)[number]) => {
    const d = r.gift;
    const inner = (
      <>
        <span className={a.grow}>
          <strong>{r.name}</strong>
          <small>
            {gDate(r.at)}، {r.type}
            {d ? '' : '، خارج عطاء'}
            {d?.gift ? `، باسم ${d.gift.to}` : ''}
          </small>
        </span>
        <b className={a.money}>{money(r.amount)}</b>
      </>
    );
    return (
      <li key={r.id}>
        {d ? (
          <button type="button" className={a.receiptRow} onClick={() => onReceipt(d.id)}>
            {inner}
          </button>
        ) : (
          <div className={a.plan}>
            {inner}
            <button type="button" className={a.textBtn} onClick={() => {
                setRemoved(external.find((e) => e.id === r.id) ?? null);
                onRemove(r.id);
              }} aria-label={`حذف تبرع ${r.name}`}>
              حذف
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className={a.page}>
      <h1 className={a.title}>سجلي</h1>
      <section>
        <div className={a.head}>
          <h2>الإيصالات</h2>
          {list.length > 0 && (
            <button type="button" className={a.textBtn} onClick={() => downloadCsv(list)}>
              تصدير CSV
            </button>
          )}
        </div>
        <div className={a.chips} role="group" aria-label="تصفية السجل">
          {(Object.keys(filters) as Filter[]).map((f) => (
            <button key={f} type="button" className={a.chip} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {filters[f]}
            </button>
          ))}
        </div>
        {removed && (
          <p className={a.undo} role="status">
            <span>حُذف تبرع {removed.to}</span>
            <button
              type="button"
              className={a.textBtn}
              onClick={() => {
                onAdd(removed);
                setRemoved(null);
              }}
            >
              تراجع
            </button>
          </p>
        )}
        {list.length === 0 ? (
          <Blank
            title={count === 0 ? 'السجل فارغ' : 'لا تبرعات من هذا النوع'}
            hint={count === 0 ? 'تظهر الإيصالات هنا بعد أول تبرع.' : undefined}
            action={
              count === 0 ? (
                <Link to={href('causes')} go={() => go('causes')} className={a.primary}>
                  الحملات المفتوحة
                </Link>
              ) : (
                <button type="button" className={a.btn} onClick={() => setFilter('all')}>
                  عرض الكل
                </button>
              )
            }
          />
        ) : (
          <>
            {[...months].map(([month, rows]) => (
              <div key={month}>
                <h3 className={a.month}>{gDate(rows[0].at, { month: 'long', year: 'numeric' })}</h3>
                <ul className={a.history}>{rows.map(row)}</ul>
              </div>
            ))}
            <p className={a.logFoot}>
              <span>{donationCount(list.length)}</span>
              <span>المجموع {money(sumOf(list))}</span>
              <span>منها زكاة {money(sumOf(list.filter((r) => r.zakat)))}</span>
            </p>
          </>
        )}
      </section>

      {plans.length > 0 && (
        <section>
          <h2>تبرعاتك الشهرية</h2>
          <ul className={a.history}>
            {plans.map((d) => (
              <li key={d.id} className={a.plan}>
                <span className={a.grow}>
                  <strong>{causeById(d.causeId)?.name}</strong>
                  <small>
                    {money(d.amount)} شهرياً، {d.stoppedAt ? `موقوف منذ ${gDate(d.stoppedAt)}` : `القادمة ${gDate(nextPayment(d.at))}`}
                  </small>
                </span>
                {d.stoppedAt ? (
                  <button type="button" className={`${a.btn} ${a.tap}`} onClick={() => onResume(d.id)}>
                    تراجع
                  </button>
                ) : (
                  <button type="button" className={`${a.dangerBtn} ${a.tap}`} onClick={() => onStop(d.id)}>
                    إيقاف
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {supported.length > 0 && (
        <section>
          <h2>أثر تبرعاتك</h2>
          <ul className={a.made}>
            {supported.map(({ c, sum }) => (
              <li key={c.id}>
                <span className={a.grow}>
                  <strong>{impactText(sum, c.unit)}</strong>
                  <small>{c.name}</small>
                </span>
                <b className={a.money}>{money(sum)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={a.privateLog}>
        <h2>تبرعات خارج عطاء</h2>
        <p className={a.fine}>تبرع دفعته لجهة أخرى يدخل في المجموع وملف CSV، ولا يغيّر تقدم الحملات.</p>
        <h3>تسجيل تبرع خارجي</h3>
        <ExternalForm onAdd={onAdd} />
      </section>
    </div>
  );
}

function Receipt({ donation, onCopy }: { donation: Donation; onCopy: (text: string, done: string) => void }) {
  const cause = causeById(donation.causeId);
  if (!cause) return null;
  const rows: [string, string][] = [
    ['رقم الإيصال', refLabel(donation.id)],
    ['التاريخ', fullDate(donation.at)],
    ['الحملة', cause.name],
    ['النوع', typeLabel(donation)],
    ['المبلغ', money(donation.amount)],
    ['الأثر التقديري', impactText(donation.amount, cause.unit)],
  ];
  const g = donation.gift;
  return (
    <div className={a.receipt}>
      <div className={a.voucher}>
        <p className={a.serial}>
          <b>سند قبض</b>
          <span className={a.num}>{refLabel(donation.id)}</span>
        </p>
        <dl>
          {rows
            .filter(([k]) => k !== 'رقم الإيصال' && k !== 'المبلغ')
            .map(([k, val]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{val}</dd>
              </div>
            ))}
        </dl>
        <AmountCells riyals={<b className={a.num}>{fmt(Math.floor(Math.round(donation.amount * 100) / 100))}</b>} halalas={halalasOf(donation.amount)} />
        <div className={a.stub}>
          <b>الأرومة</b>
          <span className={a.num}>{refLabel(donation.id)}</span>
          <span>{fullDate(donation.at)}</span>
          <span className={a.money}>{money(donation.amount)}</span>
        </div>
      </div>
      {g && (
        <>
          <GiftCard gift={g} amount={donation.amount} cause={cause} />
          <button
            type="button"
            className={`${a.btn} ${a.wide}`}
            onClick={() => onCopy(`إلى ${g.to}: ${g.message || 'تبرعت باسمك في هذه الحملة.'}${g.from ? ` من ${g.from}` : ''}`, 'نُسخ نص الإهداء')}
          >
            <Icon name="copy" />
            نسخ نص الإهداء
          </button>
        </>
      )}
      <button type="button" className={`${a.btn} ${a.wide}`} onClick={() => onCopy(['إيصال من عطاء', ...rows.map(([k, val]) => `${k}: ${val}`)].join('\n'), 'نُسخ الإيصال')}>
        <Icon name="copy" />
        نسخ الإيصال
      </button>
      <p className={a.fine}>لا قيمة مالية أو نظامية لهذا الإيصال.</p>
    </div>
  );
}

export default function Ataa() {
  const { page, param, go, href } = useRoute('ataa', pages, pages[0]);
  const [gifts, setGifts] = usePersisted<Donation[]>('ataa:donations:v2', seed);
  const [external, setExternal] = usePersisted<External[]>('ataa:external', []);
  const [zakat, setZakat] = usePersisted<{ amount: number; causeId: string } | null>('ataa:zakatDue', null);
  const [receipt, setReceipt] = useState<{ id: string; fresh: boolean } | null>(null);
  const [stopping, setStopping] = useState<string | null>(null);
  const [toast, show] = useToast();

  useStartBlank(() => {
    setGifts((all) => all.filter((d) => !d.sample));
    setReceipt(null);
    setStopping(null);
  });

  const cause = causeById(param);
  const titles: Record<Page, string> = {
    causes: 'الحملات',
    cause: cause?.name ?? 'حملة غير موجودة',
    give: cause ? `التبرع لحملة ${cause.name}` : 'حملة غير موجودة',
    zakat: 'حاسبة الزكاة',
    impact: 'سجلي',
  };
  useTitle(`${titles[page]} | عطاء`);

  const nav = { go, href };
  const shown = receipt ? gifts.find((d) => d.id === receipt.id) : undefined;
  const stopTarget = gifts.find((d) => d.id === stopping);

  const give = (d: Donation) => {
    setGifts((all) => [d, ...all]);
    if (d.zakat) setZakat(null);
    setReceipt({ id: d.id, fresh: true });
    go('cause', d.causeId);
  };

  const copy = (text: string, done: string) => {
    const failed = () => show('تعذّر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => show(done), failed);
  };

  const screen = () => {
    if (page === 'cause') return cause ? <CausePage key={cause.id} cause={cause} gifts={gifts} {...nav} /> : <NotFound {...nav} />;
    if (page === 'give')
      return cause ? <GivePage key={cause.id} cause={cause} gifts={gifts} zakat={zakat?.causeId === cause.id ? zakat.amount : null} clearZakat={() => setZakat(null)} onGive={give} {...nav} /> : <NotFound {...nav} />;
    if (page === 'zakat')
      return (
        <ZakatPage
          gifts={gifts}
          onEdit={() => zakat && setZakat(null)}
          onCopy={copy}
          onDonate={(amount, causeId) => {
            setZakat({ amount, causeId });
            go('give', causeId);
          }}
        />
      );
    if (page === 'impact')
      return (
        <ImpactPage
          gifts={gifts}
          external={external}
          onReceipt={(id) => setReceipt({ id, fresh: false })}
          onStop={setStopping}
          onResume={(id) => {
            setGifts((all) => all.map((d) => (d.id === id ? { ...d, stoppedAt: undefined } : d)));
            show('عاد التبرع الشهري');
          }}
          onAdd={(e) => {
            setExternal((all) => [e, ...all]);
            show('سُجّل التبرع');
          }}
          onRemove={(id) => setExternal((all) => all.filter((e) => e.id !== id))}
          {...nav}
        />
      );
    return <CausesPage gifts={gifts} {...nav} />;
  };

  const tab: Page = page === 'cause' || page === 'give' ? 'causes' : page;

  return (
    <PhoneStage
      className={a.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <nav className={a.tabs} aria-label="أقسام التطبيق">
          {(
            [
              ['causes', 'الحملات', 'heart'],
              ['zakat', 'الزكاة', 'money'],
              ['impact', 'سجلي', 'receipt'],
            ] as const
          ).map(([id, label, icon]) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={tab === id} className={a.tab}>
              <Icon name={icon} size={22} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {receipt && shown && (
            <Sheet title={receipt.fresh ? 'تقبّل الله' : 'إيصال التبرع'} onClose={() => setReceipt(null)}>
              <Receipt donation={shown} onCopy={copy} />
              {receipt.fresh && (
                <button
                  type="button"
                  className={`${a.primary} ${a.wide} ${a.gap}`}
                  onClick={() => {
                    setReceipt(null);
                    go('impact');
                  }}
                >
                  عرض السجل
                </button>
              )}
            </Sheet>
          )}
          {stopTarget && (
            <Sheet title="إيقاف التبرع الشهري؟" onClose={() => setStopping(null)}>
              <p>
                لن يتكرر تبرعك بمبلغ {money(stopTarget.amount)} لحملة «{causeById(stopTarget.causeId)?.name}». ما تبرعت به سابقاً يبقى في سجلك.
              </p>
              <div className={`${a.row} ${a.gap}`}>
                <button
                  type="button"
                  className={`${a.dangerBtn} ${a.tap}`}
                  onClick={() => {
                    setGifts((all) => all.map((d) => (d.id === stopTarget.id ? { ...d, stoppedAt: todayIso() } : d)));
                    setStopping(null);
                    show('أُوقف التبرع الشهري');
                  }}
                >
                  إيقاف
                </button>
                <button type="button" className={`${a.btn} ${a.tap}`} onClick={() => setStopping(null)}>
                  إبقاء
                </button>
              </div>
            </Sheet>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {screen()}
    </PhoneStage>
  );
}
