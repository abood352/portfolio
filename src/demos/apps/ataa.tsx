import '@fontsource/el-messiri/600.css';
import '@fontsource/el-messiri/700.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useId, useState, type FormEvent } from 'react';
import { Empty, gDate, PhoneStage, sar, Sheet, TabBar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, Dialog, Link, s, Tag, Toast } from '../ui';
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
  art: IconName | 'drop';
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
}

type Pattern = 'sadu' | 'olive' | 'pomegranate';
const patterns: Record<Pattern, string> = { sadu: 'سدو', olive: 'زيتون', pomegranate: 'رمان' };

const causes: Cause[] = [
  {
    id: 'salal',
    name: 'سلال الخير',
    place: 'أحياء جنوب الرياض',
    category: 'food',
    art: 'bag',
    goal: 60_000,
    base: 38_400,
    donors: 412,
    story: 'سلة غذائية تكفي أسرة من خمسة أفراد قرابة شهر: أرز ودقيق وزيت وتمر وبقوليات، تُسلَّم للبيت دون طابور.',
    unit: { price: 50, one: 'سلة غذائية واحدة', two: 'سلتان غذائيتان', few: 'سلال غذائية', many: 'سلة غذائية', part: 'سلة غذائية' },
    needs: [
      { label: 'الأرز والدقيق', share: 0.4 },
      { label: 'الزيت والبقوليات', share: 0.3 },
      { label: 'التمر والحليب', share: 0.2 },
      { label: 'النقل والتغليف', share: 0.1 },
    ],
    updates: [
      { daysAgo: 4, title: 'وصلت 180 سلة', text: 'سلّم المتطوعون الدفعة الثانية إلى الأسر المسجلة في ثلاثة أحياء.' },
      { daysAgo: 19, title: 'اكتملت قوائم الأسر', text: 'راجع الفريق الميداني بيانات الأسر وحدّد موعد التسليم الأسبوعي.' },
    ],
  },
  {
    id: 'suqya',
    name: 'سقيا الوادي',
    place: 'قرى غرب عسير',
    category: 'water',
    art: 'drop',
    goal: 45_000,
    base: 44_150,
    donors: 689,
    story: 'خزانات وصهاريج ماء للبيوت البعيدة عن الشبكة، مع صيانة المضخة المشتركة في القرية.',
    unit: { price: 25, one: 'ألف لتر ماء', two: 'ألفا لتر ماء', few: 'آلاف لتر ماء', many: 'ألف لتر ماء', part: 'ألف لتر ماء' },
    needs: [
      { label: 'خزانات منزلية', share: 0.55 },
      { label: 'رحلات الصهاريج', share: 0.3 },
      { label: 'صيانة المضخة', share: 0.15 },
    ],
    updates: [{ daysAgo: 6, title: 'رُكّبت 22 خزاناً', text: 'بقي القليل لصيانة المضخة قبل بدء الصيف.' }],
  },
  {
    id: 'kiswa',
    name: 'دفء الشتاء',
    place: 'مرتفعات تبوك',
    category: 'family',
    art: 'snow',
    goal: 36_000,
    base: 11_280,
    donors: 147,
    story: 'كسوة شتوية وبطانيات لأطفال الأسر المتعففة قبل أشد أسابيع البرد.',
    unit: { price: 120, one: 'كسوة طفل واحد', two: 'كسوتا طفلين', few: 'كسوات أطفال', many: 'كسوة طفل', part: 'كسوة طفل' },
    needs: [
      { label: 'معاطف وأحذية', share: 0.5 },
      { label: 'بطانيات', share: 0.3 },
      { label: 'مدافئ آمنة', share: 0.2 },
    ],
    updates: [{ daysAgo: 2, title: 'انخفاض الحرارة هذا الأسبوع', text: 'قدّم الفريق توزيع البطانيات على المعاطف ليصل الدفء أولاً.' }],
  },
  {
    id: 'haqiba',
    name: 'حقيبة العلم',
    place: 'مدارس أطراف جازان',
    category: 'education',
    art: 'book',
    goal: 27_000,
    base: 16_920,
    donors: 205,
    story: 'حقيبة مدرسية كاملة بدفاترها وأدواتها لكل طالب يبدأ الفصل الثاني دون نواقص.',
    unit: { price: 90, one: 'حقيبة مدرسية واحدة', two: 'حقيبتان مدرسيتان', few: 'حقائب مدرسية', many: 'حقيبة مدرسية', part: 'حقيبة مدرسية' },
    needs: [
      { label: 'الحقائب', share: 0.35 },
      { label: 'الدفاتر والأدوات', share: 0.4 },
      { label: 'الزي المدرسي', share: 0.25 },
    ],
    updates: [{ daysAgo: 11, title: 'قوائم ست مدارس جاهزة', text: 'أرسل المرشدون الطلابيون أعداد المستحقين دون ذكر أسمائهم.' }],
  },
  {
    id: 'balsam',
    name: 'بلسم',
    place: 'القصيم',
    category: 'health',
    art: 'heart',
    goal: 80_000,
    base: 29_600,
    donors: 173,
    story: 'جلسات علاج طبيعي وأجهزة مساندة لكبار السن الذين لا يقدرون على تكلفتها.',
    unit: { price: 200, one: 'جلسة علاج واحدة', two: 'جلستا علاج', few: 'جلسات علاج', many: 'جلسة علاج', part: 'جلسة علاج' },
    needs: [
      { label: 'الجلسات العلاجية', share: 0.55 },
      { label: 'الكراسي المتحركة', share: 0.3 },
      { label: 'نقل المرضى', share: 0.15 },
    ],
    updates: [{ daysAgo: 8, title: 'بدأ 14 مستفيداً علاجهم', text: 'تُجدول الجلسات مرتين أسبوعياً مع توفير النقل.' }],
  },
  {
    id: 'sakan',
    name: 'ترميم البيوت',
    place: 'الأحساء',
    category: 'family',
    art: 'home',
    goal: 120_000,
    base: 120_000,
    donors: 903,
    story: 'ترميم أسقف وتمديدات كهرباء في بيوت متهالكة تسكنها أرامل وأيتام.',
    unit: { price: 500, one: 'متر مربع مرمَّم', two: 'متران مربعان مرمَّمان', few: 'أمتار مربعة مرمَّمة', many: 'متراً مربعاً مرمَّماً', part: 'متر مربع' },
    needs: [
      { label: 'الأسقف والعزل', share: 0.6 },
      { label: 'الكهرباء والسباكة', share: 0.4 },
    ],
    updates: [{ daysAgo: 15, title: 'اكتمل جمع المبلغ', text: 'بدأت أعمال العزل في أربعة بيوت، وتنتهي خلال شهرين.' }],
  },
];

const t0 = todayIso();
const seed: Donation[] = [
  { id: 'ata-7k2m', causeId: 'salal', amount: 150, at: addDays(t0, -41), monthly: false },
  { id: 'ata-3p9d', causeId: 'haqiba', amount: 90, at: addDays(t0, -23), monthly: true },
  { id: 'ata-5w4q', causeId: 'suqya', amount: 200, at: addDays(t0, -9), monthly: false },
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

/* ───────── رسومات ───────── */
function CauseArt({ cause, big }: { cause: Cause; big?: boolean }) {
  return (
    <span className={`${a.arch} ${a[cause.category]} ${big ? a.archBig : ''}`} aria-hidden="true">
      {cause.art === 'drop' ? (
        <svg viewBox="0 0 24 24" width={big ? 44 : 26} height={big ? 44 : 26} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round">
          <path d="M12 3c4 5 6.5 8 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 11 8 8 12 3zM9 15a3 3 0 0 0 3 3" />
        </svg>
      ) : (
        <Icon name={cause.art} size={big ? 44 : 26} />
      )}
    </span>
  );
}

function Progress({ cause, raised }: { cause: Cause; raised: number }) {
  const p = percent(raised, cause.goal);
  return (
    <div className={a.progress}>
      <Bar value={p} />
      <span className={a.progressText}>
        <span>
          جُمع <b className={s.num}>{p}%</b>
        </span>
        <span>{raised >= cause.goal ? 'اكتملت' : `المتبقي ${sar(cause.goal - raised)}`}</span>
      </span>
    </div>
  );
}

const leaves = Array.from({ length: 64 }, (_, i) => {
  const r = Math.sqrt((i + 0.6) / 64) * 82;
  const t = i * 2.39996;
  return { x: 160 + r * Math.cos(t) * 1.45, y: 108 + r * Math.sin(t) * 0.95, turn: (i * 47) % 180 };
});
const fruitSpots = [3, 11, 7, 19, 15, 28, 23, 36, 32, 45, 52, 58];
const stages = [
  { from: 0, name: 'بذرة طيبة' },
  { from: 100, name: 'غرسة' },
  { from: 500, name: 'شجيرة' },
  { from: 2000, name: 'شجرة وارفة' },
  { from: 5000, name: 'شجرة مثمرة' },
];

function GivingTree({ total, count }: { total: number; count: number }) {
  const stage = stages.reduce((found, st, i) => (total >= st.from ? i : found), 0);
  const next = stages[stage + 1];
  const shown = total > 0 ? Math.min(leaves.length, 4 + Math.floor(total / 40)) : 0;
  const fruits = Math.min(fruitSpots.length, count);
  const scale = 0.45 + stage * 0.1375;
  return (
    <figure className={a.tree}>
      <svg viewBox="0 0 320 250" role="img" aria-label={`شجرة عطائك: ${stages[stage].name}، ${shown} ورقة و${fruits} ثمرة`}>
        <path className={a.ground} d="M20 236q140-22 280 0v14H20z" />
        <g className={a.grow} style={{ transform: `scale(${scale})` }}>
          <path className={a.trunk} d="M148 232c10-26 8-52 4-70l-34-34 6-5 32 26-4-46h12l2 34 30-32 7 6-32 42c-3 24-1 52 9 79z" />
          {leaves.slice(0, shown).map((l, i) => (
            <ellipse key={i} className={`${a.leaf} ${i % 3 === 0 ? a.leafDark : ''}`} cx={l.x} cy={l.y} rx={13} ry={6} transform={`rotate(${l.turn} ${l.x} ${l.y})`} />
          ))}
          {fruitSpots.slice(0, fruits).map((spot) =>
            spot < shown ? (
              <g key={spot} className={a.fruit} transform={`translate(${leaves[spot].x} ${leaves[spot].y})`}>
                <circle r={8} />
                <path d="M-3.5-7-4.5-12 0-9.5 4.5-12 3.5-7z" />
              </g>
            ) : null,
          )}
        </g>
      </svg>
      <figcaption>
        <b>{stages[stage].name}</b>
        <span>{next ? `${sar(next.from - total)} لتبلغ مرحلة «${next.name}»` : 'بلغت شجرتك أتمّ مراحلها'}</span>
      </figcaption>
    </figure>
  );
}

function GiftCard({ gift, amount, cause }: { gift: Gift; amount: number; cause: Cause }) {
  const id = `p${useId().replace(/\W/g, '')}`;
  return (
    <div className={`${a.giftCard} ${a[gift.pattern]}`}>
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
        <p className={a.giftTo}>إلى {gift.to.trim() || 'اسم من تحب'}</p>
        <p>{gift.message.trim() || 'تبرعت باسمك، لعله يصلك أجره ويصلهم أثره.'}</p>
        <p className={a.giftImpact}>
          {impactText(amount || cause.unit.price, cause.unit)} ضمن «{cause.name}»
        </p>
        <p className={a.giftFrom}>من {gift.from.trim() || 'محبّ لك'}</p>
      </div>
    </div>
  );
}

/* ───────── الصفحات ───────── */
function CausesPage({ gifts, go, href }: { gifts: Donation[] } & Nav) {
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const [query, setQuery] = useState('');
  const total = gifts.reduce((sum, d) => sum + d.amount, 0);
  const list = causes.filter((c) => (filter === 'all' || c.category === filter) && `${c.name} ${c.place} ${c.story}`.includes(query.trim()));

  return (
    <div className={a.page}>
      <header className={a.masthead}>
        <div className={s.spread}>
          <h1>عطاء</h1>
          <Link to={href('impact')} go={() => go('impact')} className={a.mine}>
            <Icon name="leaf" size={16} />
            <span>عطاؤك {sar(total)}</span>
          </Link>
        </div>
        <p>اختر باباً من أبواب الخير، وسترى ما يصنعه مبلغك قبل أن تعطيه.</p>
      </header>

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
        <Empty
          icon="search"
          title="لا توجد حملة بهذا الوصف"
          hint="جرّب كلمة أخرى أو تصنيفاً مختلفاً."
          action={
            <button
              type="button"
              className={s.btn}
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
                  <CauseArt cause={c} />
                  <div className={s.grow}>
                    <span className={a.causeName}>{c.name}</span>
                    <span className={a.causePlace}>{c.place}</span>
                    <Progress cause={c} raised={raised} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className={a.fine}>نموذج عرض: الحملات والأسماء خيالية، ولا يُخصم أي مبلغ.</p>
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
      <Empty
        icon="compass"
        title="لم نجد هذه الحملة"
        hint="ربما تغيّر الرابط أو انتهت الحملة."
        action={
          <Link to={href('causes')} go={() => go('causes')} className={s.btnPrimary}>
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
  let left = raised;
  const needs = cause.needs.map((n) => {
    const cost = Math.round(cause.goal * n.share);
    const funded = Math.max(0, Math.min(cost, left));
    left -= funded;
    return { ...n, cost, funded };
  });
  const updates = [
    ...mine.map((d) => ({ key: d.id, at: d.at, title: `تبرعك بمبلغ ${sar(d.amount)}`, text: `يعادل ${impactText(d.amount, cause.unit)}. جزاك الله خيراً.`, own: true })),
    ...cause.updates.map((u) => ({ key: u.title, at: addDays(t0, -u.daysAgo), title: u.title, text: u.text, own: false })),
  ].sort((x, y) => y.at.localeCompare(x.at));

  return (
    <div className={a.page}>
      <BackLink to={href('causes')} go={() => go('causes')} label="الحملات" />
      <div className={a.causeHero}>
        <CauseArt cause={cause} big />
        <h1 className={a.title}>{cause.name}</h1>
        <p className={a.causePlace}>
          {cause.place}، {categories[cause.category]}
        </p>
        {done && <Tag t="ok">اكتمل المبلغ</Tag>}
      </div>
      <p className={a.story}>{cause.story}</p>

      <div className={a.panel}>
        <p className={a.raised}>
          <b>{sar(raised)}</b>
          <span>من {sar(cause.goal)}</span>
        </p>
        <Progress cause={cause} raised={raised} />
        <p className={a.fine}>
          <span className={s.num}>{fmt(cause.donors + mine.length)}</span>{' '}
          {(cause.donors + mine.length) % 100 >= 3 && (cause.donors + mine.length) % 100 <= 10 ? 'متبرعين ومتبرعات' : 'متبرعاً ومتبرعة'}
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
        <ul className={a.needs}>
          {needs.map((n) => (
            <li key={n.label}>
              <div className={s.spread}>
                <strong>{n.label}</strong>
                <span>{sar(n.cost)}</span>
              </div>
              <Bar value={(n.funded / n.cost) * 100} />
              <small>{n.funded >= n.cost ? 'ممول بالكامل' : n.funded > 0 ? `بقي ${sar(n.cost - n.funded)}` : 'بانتظار التمويل'}</small>
            </li>
          ))}
        </ul>
      ) : updates.length === 0 ? (
        <Empty icon="message" title="لا مستجدات بعد" />
      ) : (
        <ol className={a.timeline}>
          {updates.map((u) => (
            <li key={u.key} className={u.own ? a.own : undefined}>
              <time dateTime={u.at}>{gDate(u.at)}</time>
              <strong>{u.title}</strong>
              <p>{u.text}</p>
            </li>
          ))}
        </ol>
      )}

      <div className={a.dock}>
        {done ? (
          <Link to={href('causes')} go={() => go('causes')} className={`${s.btn} ${a.wide}`}>
            اختر حملة ما زالت تحتاجك
          </Link>
        ) : (
          <Link to={href('give', cause.id)} go={() => go('give', cause.id)} className={`${s.btnPrimary} ${a.wide}`}>
            تبرع لهذه الحملة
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
  const nameError = isGift && !gift.to.trim() ? 'اكتب اسم من تهدي إليه' : '';
  const valid = !Number.isNaN(amount) && amount > 0;
  const isZakat = zakat !== null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (amountError || nameError) return;
    run(
      () =>
        onGive({
          id: `ata-${uid().slice(0, 5)}`,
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
        <Empty
          icon="check"
          title={`بلغت «${cause.name}» هدفها`}
          hint="يمكنك توجيه عطائك إلى حملة أخرى."
          action={
            <Link to={href('causes')} go={() => go('causes')} className={s.btnPrimary}>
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
          <button type="button" className={`${s.btn} ${a.tap}`} onClick={clearZakat}>
            اجعله صدقة
          </button>
        </div>
      )}

      <div className={a.amountBox}>
        <label htmlFor="ataa-amount">المبلغ بالريال</label>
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
          <button key={p} type="button" className={a.chip} aria-pressed={amount === p} onClick={() => setRaw(String(p))}>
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
          {monthly && <p className={a.fine}>يُكرَّر المبلغ شهرياً، وتستطيع إيقافه متى شئت من صفحة «أثري».</p>}
        </>
      )}

      <button type="button" className={a.giftSwitch} aria-pressed={isGift} onClick={() => setIsGift((v) => !v)}>
        <Icon name="gift" size={20} />
        <span className={s.grow}>أهدِ هذا التبرع لمن تحب</span>
        <span className={a.switchMark}>{isGift ? 'مفعّل' : 'غير مفعّل'}</span>
      </button>

      {isGift && (
        <fieldset className={a.designer}>
          <legend>بطاقة الإهداء</legend>
          <GiftCard gift={gift} amount={valid ? amount : 0} cause={cause} />
          <div className={a.patternPick} role="group" aria-label="نقش البطاقة">
            {(Object.keys(patterns) as Pattern[]).map((p) => (
              <button key={p} type="button" className={a.chip} aria-pressed={gift.pattern === p} onClick={() => setGift({ ...gift, pattern: p })}>
                <span className={`${a.swatch} ${a[p]}`} aria-hidden="true" />
                {patterns[p]}
              </button>
            ))}
          </div>
          <label className={s.field}>
            <span>اسم المُهدى إليه</span>
            <input className={s.input} value={gift.to} maxLength={30} onChange={(e) => setGift({ ...gift, to: e.target.value })} aria-invalid={tried && !!nameError} />
            {tried && nameError && (
              <small className={a.error} role="alert">
                {nameError}
              </small>
            )}
          </label>
          <label className={s.field}>
            <span>اسمك (اختياري)</span>
            <input className={s.input} value={gift.from} maxLength={30} onChange={(e) => setGift({ ...gift, from: e.target.value })} />
          </label>
          <label className={s.field}>
            <span>
              رسالتك (اختيارية) <span className={s.num}>{gift.message.length}/90</span>
            </span>
            <textarea className={s.input} value={gift.message} maxLength={90} onChange={(e) => setGift({ ...gift, message: e.target.value })} />
          </label>
        </fieldset>
      )}

      <p className={a.note}>
        <Icon name="lock" />
        <span>الدفع هنا محاكاة ببطاقة تجريبية، ولا يُطلب منك أي بيانات ولا يُخصم أي مبلغ.</span>
      </p>

      <div className={a.dock}>
        <button type="submit" className={`${s.btnPrimary} ${a.wide}`} disabled={pending}>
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
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} inputMode="decimal" autoComplete="off" placeholder="0" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} />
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

function ZakatPage({ gifts, onDonate }: { gifts: Donation[]; onDonate: (amount: number, causeId: string) => void }) {
  const [form, setForm] = usePersisted<ZakatForm>('ataa:zakat', zakatSeed);
  const open = causes.filter((c) => raisedFor(c, gifts) < c.goal);
  const [causeId, setCauseId] = useState(open[0]?.id ?? '');
  const set = (patch: Partial<ZakatForm>) => setForm((f) => ({ ...f, ...patch }));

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

  return (
    <div className={a.page}>
      <h1 className={a.title}>حاسبة الزكاة</h1>
      <div className={a.note}>
        <Icon name="alert" />
        <span>النتيجة تقدير للمساعدة وليست فتوى. راجع أهل العلم في حالتك، وحدّث سعر الذهب يوم إخراج الزكاة.</span>
      </div>

      <div className={a.verdict} aria-live="polite">
        <span>{invalid ? 'صحّح الحقول المشار إليها' : !entered ? 'أدخل أموالك لنحسب زكاتك' : !reached ? 'مالك لم يبلغ النصاب' : !form.hawl ? 'لم يمضِ الحول بعد' : 'زكاتك التقديرية'}</span>
        <strong>{sar(due, due % 1 ? 2 : 0)}</strong>
        <small>
          صافي مالك {sar(Math.round(net))}، والنصاب {sar(Math.round(nisabValue))}
        </small>
      </div>

      <div className={a.formStack}>
        <NumberField label="النقد والأرصدة (ر.س)" value={form.cash} error={bad(v.cash)} onChange={(cash) => set({ cash })} />
        <div className={a.pair}>
          <NumberField label="الذهب المدّخر (جرام)" value={form.gold} error={bad(v.gold)} onChange={(gold) => set({ gold })} />
          <label className={s.field}>
            <span>العيار</span>
            <select className={s.input} value={form.karat} onChange={(e) => set({ karat: e.target.value as ZakatForm['karat'] })}>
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
          <NumberField label="سعر جرام 24 (ر.س)" hint="سعر افتراضي، عدّله" value={form.price} error={priceError} onChange={(price) => set({ price })} />
          <NumberField label="النصاب (جرام ذهب)" hint="الشائع 85 جراماً" value={form.nisab} error={nisabError} onChange={(nisab) => set({ nisab })} />
        </div>
        <label className={a.check}>
          <input type="checkbox" checked={form.hawl} onChange={(e) => set({ hawl: e.target.checked })} />
          <span>مضى على هذا المال حول كامل</span>
        </label>
      </div>

      {due > 0 &&
        (open.length === 0 ? (
          <Empty icon="check" title="كل الحملات اكتملت" />
        ) : (
          <div className={a.panel}>
            <label className={s.field}>
              <span>وجّه زكاتك إلى</span>
              <select className={s.input} value={causeId} onChange={(e) => setCauseId(e.target.value)}>
                {open.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}، {c.place}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={`${s.btnPrimary} ${a.wide}`} disabled={due < 10} onClick={() => onDonate(due, causeId)}>
              أخرج {sar(due, due % 1 ? 2 : 0)} الآن
            </button>
            {due < 10 && <p className={a.fine}>أقل مبلغ يمكن تحويله في النموذج 10 ر.س.</p>}
          </div>
        ))}
    </div>
  );
}

type Filter = 'all' | 'once' | 'monthly' | 'zakat' | 'gift';
const filters: Record<Filter, string> = { all: 'الكل', once: 'مرة واحدة', monthly: 'شهري', zakat: 'زكاة', gift: 'إهداء' };

function ImpactPage({ gifts, onReceipt, onStop, go, href }: { gifts: Donation[]; onReceipt: (id: string) => void; onStop: (id: string) => void } & Nav) {
  const [filter, setFilter] = useState<Filter>('all');
  const total = gifts.reduce((sum, d) => sum + d.amount, 0);
  const supported = causes.map((c) => ({ c, sum: gifts.reduce((n, d) => n + (d.causeId === c.id ? d.amount : 0), 0) })).filter((x) => x.sum > 0);
  const plans = gifts.filter((d) => d.monthly && !d.stoppedAt);
  const list = gifts
    .filter((d) => filter === 'all' || (filter === 'once' ? !d.monthly : filter === 'monthly' ? d.monthly : filter === 'zakat' ? d.zakat : d.gift))
    .sort((x, y) => y.at.localeCompare(x.at));

  return (
    <div className={a.page}>
      <h1 className={a.title}>أثري</h1>
      <p className={a.total}>
        <span>مجموع عطائك</span>
        <strong>{sar(total, total % 1 ? 2 : 0)}</strong>
      </p>
      <GivingTree total={total} count={gifts.length} />

      {supported.length > 0 && (
        <section>
          <h2>ما صنعه عطاؤك</h2>
          <ul className={a.made}>
            {supported.map(({ c, sum }) => (
              <li key={c.id}>
                <CauseArt cause={c} />
                <span className={s.grow}>
                  <strong>{impactText(sum, c.unit)}</strong>
                  <small>
                    {c.name}، {sar(sum, sum % 1 ? 2 : 0)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {plans.length > 0 && (
        <section>
          <h2>تبرعاتك الشهرية</h2>
          <ul className={a.history}>
            {plans.map((d) => (
              <li key={d.id} className={a.plan}>
                <span className={s.grow}>
                  <strong>{causeById(d.causeId)?.name}</strong>
                  <small>
                    {sar(d.amount)} شهرياً، القادمة {gDate(nextPayment(d.at))}
                  </small>
                </span>
                <button type="button" className={`${s.btnDanger} ${a.tap}`} onClick={() => onStop(d.id)}>
                  إيقاف
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>السجل والإيصالات</h2>
        <div className={a.chips} role="group" aria-label="تصفية السجل">
          {(Object.keys(filters) as Filter[]).map((f) => (
            <button key={f} type="button" className={a.chip} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {filters[f]}
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <Empty
            icon="receipt"
            title={gifts.length === 0 ? 'لم تتبرع بعد' : 'لا إيصالات من هذا النوع'}
            hint={gifts.length === 0 ? 'أول تبرع يزرع أول ورقة في شجرتك.' : undefined}
            action={
              gifts.length === 0 ? (
                <Link to={href('causes')} go={() => go('causes')} className={s.btnPrimary}>
                  تصفّح الحملات
                </Link>
              ) : (
                <button type="button" className={s.btn} onClick={() => setFilter('all')}>
                  عرض الكل
                </button>
              )
            }
          />
        ) : (
          <ul className={a.history}>
            {list.map((d) => (
              <li key={d.id}>
                <button type="button" className={a.receiptRow} onClick={() => onReceipt(d.id)}>
                  <Icon name={d.gift ? 'gift' : 'receipt'} />
                  <span className={s.grow}>
                    <strong>{causeById(d.causeId)?.name}</strong>
                    <small>
                      {gDate(d.at)}
                      {d.zakat ? '، زكاة' : d.monthly ? (d.stoppedAt ? '، شهري موقوف' : '، شهري') : ''}
                      {d.gift ? `، إهداء إلى ${d.gift.to}` : ''}
                    </small>
                  </span>
                  <b>{sar(d.amount, d.amount % 1 ? 2 : 0)}</b>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Receipt({ donation, onCopy }: { donation: Donation; onCopy: (text: string) => void }) {
  const cause = causeById(donation.causeId);
  if (!cause) return null;
  const rows: [string, string][] = [
    ['رقم الإيصال', refLabel(donation.id)],
    ['التاريخ', gDate(donation.at, { day: 'numeric', month: 'long', year: 'numeric' })],
    ['الحملة', cause.name],
    ['النوع', donation.zakat ? 'زكاة' : donation.monthly ? 'تبرع شهري' : 'تبرع لمرة واحدة'],
    ['المبلغ', sar(donation.amount, donation.amount % 1 ? 2 : 0)],
    ['الأثر التقديري', impactText(donation.amount, cause.unit)],
  ];
  const g = donation.gift;
  return (
    <div className={a.receipt}>
      <dl>
        {rows.map(([k, val]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{val}</dd>
          </div>
        ))}
      </dl>
      {g && (
        <>
          <GiftCard gift={g} amount={donation.amount} cause={cause} />
          <button
            type="button"
            className={`${s.btn} ${a.wide}`}
            onClick={() => onCopy(`إلى ${g.to}: ${g.message || 'تبرعت باسمك، لعله يصلك أجره ويصلهم أثره.'} من ${g.from || 'محبّ لك'}`)}
          >
            <Icon name="copy" />
            انسخ نص الإهداء
          </button>
        </>
      )}
      <p className={a.fine}>إيصال تجريبي من نموذج عرض، ولا قيمة مالية أو نظامية له.</p>
    </div>
  );
}

export default function Ataa() {
  const { page, param, go, href } = useRoute('ataa', pages, pages[0]);
  const [gifts, setGifts] = usePersisted<Donation[]>('ataa:donations', seed);
  const [zakat, setZakat] = usePersisted<{ amount: number; causeId: string } | null>('ataa:zakatDue', null);
  const [receipt, setReceipt] = useState<{ id: string; fresh: boolean } | null>(null);
  const [stopping, setStopping] = useState<string | null>(null);
  const [toast, show] = useToast();

  const cause = causeById(param);
  const titles: Record<Page, string> = {
    causes: 'الحملات',
    cause: cause?.name ?? 'حملة غير موجودة',
    give: cause ? `التبرع لحملة ${cause.name}` : 'حملة غير موجودة',
    zakat: 'حاسبة الزكاة',
    impact: 'أثري',
  };
  useTitle(`${titles[page]} — عطاء`);

  const nav = { go, href };
  const shown = receipt ? gifts.find((d) => d.id === receipt.id) : undefined;
  const stopTarget = gifts.find((d) => d.id === stopping);

  const give = (d: Donation) => {
    setGifts((all) => [d, ...all]);
    if (d.zakat) setZakat(null);
    setReceipt({ id: d.id, fresh: true });
    go('cause', d.causeId);
  };

  const copy = (text: string) => {
    const failed = () => show('تعذّر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => show('نُسخ نص الإهداء'), failed);
  };

  const screen = () => {
    if (page === 'cause') return cause ? <CausePage key={cause.id} cause={cause} gifts={gifts} {...nav} /> : <NotFound {...nav} />;
    if (page === 'give')
      return cause ? <GivePage key={cause.id} cause={cause} gifts={gifts} zakat={zakat?.causeId === cause.id ? zakat.amount : null} clearZakat={() => setZakat(null)} onGive={give} {...nav} /> : <NotFound {...nav} />;
    if (page === 'zakat')
      return (
        <ZakatPage
          gifts={gifts}
          onDonate={(amount, causeId) => {
            setZakat({ amount, causeId });
            go('give', causeId);
          }}
        />
      );
    if (page === 'impact') return <ImpactPage gifts={gifts} onReceipt={(id) => setReceipt({ id, fresh: false })} onStop={setStopping} {...nav} />;
    return <CausesPage gifts={gifts} {...nav} />;
  };

  const tab: Page = page === 'cause' || page === 'give' ? 'causes' : page;

  return (
    <PhoneStage
      className={a.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={a.brand}>
          <p className={a.brandName}>عطاء</p>
          <p className={a.brandLead}>ترى أثر الريال قبل أن تعطيه، وتتابعه بعد أن يصل.</p>
          <ul>
            <li>تبرع لمرة أو كل شهر، أو أهده لمن تحب</li>
            <li>حاسبة زكاة بسعر ذهب تضبطه بنفسك</li>
            <li>شجرة تنمو مع كل تبرع</li>
          </ul>
          <p className={a.brandNote}>نموذج واجهات ببيانات خيالية. لا جهة خيرية حقيقية خلفه ولا يُخصم أي مبلغ.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'causes', label: 'الحملات', icon: 'heart' },
            { id: 'zakat', label: 'الزكاة', icon: 'money' },
            { id: 'impact', label: 'أثري', icon: 'leaf' },
          ]}
          current={tab}
          href={(id) => href(id)}
          go={(id) => go(id)}
        />
      }
      overlay={
        <>
          {receipt && shown && (
            <Sheet title={receipt.fresh ? 'تقبّل الله منك' : 'إيصال التبرع'} onClose={() => setReceipt(null)}>
              <Receipt donation={shown} onCopy={copy} />
              {receipt.fresh && (
                <button
                  type="button"
                  className={`${s.btnPrimary} ${a.wide} ${a.gap}`}
                  onClick={() => {
                    setReceipt(null);
                    go('impact');
                  }}
                >
                  شاهد شجرتك تنمو
                </button>
              )}
            </Sheet>
          )}
          {stopTarget && (
            <Dialog title="إيقاف التبرع الشهري؟" onClose={() => setStopping(null)}>
              <p>
                لن يتكرر تبرعك بمبلغ {sar(stopTarget.amount)} لحملة «{causeById(stopTarget.causeId)?.name}». ما تبرعت به سابقاً يبقى في سجلك.
              </p>
              <div className={`${s.row} ${a.gap}`}>
                <button
                  type="button"
                  className={`${s.btnDanger} ${a.tap}`}
                  onClick={() => {
                    setGifts((all) => all.map((d) => (d.id === stopTarget.id ? { ...d, stoppedAt: todayIso() } : d)));
                    setStopping(null);
                    show('أُوقف التبرع الشهري');
                  }}
                >
                  أوقف التبرع
                </button>
                <button type="button" className={`${s.btn} ${a.tap}`} onClick={() => setStopping(null)}>
                  أبقِه
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {screen()}
    </PhoneStage>
  );
}
