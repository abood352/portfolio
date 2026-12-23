import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/el-messiri/600.css';
import '@fontsource/el-messiri/700.css';
import { useId, useState, type CSSProperties, type FormEvent } from 'react';
import { gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Link, s, Toast } from '../ui';
import x from './itr.module.css';

const PAGES = ['home', 'quiz', 'perfume', 'samples', 'cart'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── البيانات ───────── */
type FamilyId = 'floral' | 'woody' | 'amber' | 'citrus' | 'aqua';
const FAMILIES: Record<FamilyId, { name: string; fem: string; color: string; line: string }> = {
  floral: { name: 'زهري', fem: 'الزهرية', color: '#d9698f', line: 'ورد وياسمين وزهر البرتقال' },
  woody: { name: 'خشبي', fem: 'الخشبية', color: '#a8713f', line: 'أرز وصندل ونجيل' },
  amber: { name: 'شرقي', fem: 'الشرقية', color: '#d08a2e', line: 'عنبر وبخور وتوابل دافئة' },
  citrus: { name: 'حمضي', fem: 'الحمضية', color: '#c9c43a', line: 'برغموت ويوسفي وليمون' },
  aqua: { name: 'منعش', fem: 'المنعشة', color: '#4fa7b5', line: 'نسيم بحري وأعشاب خضراء' },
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
  blurb: string;
  top: string[];
  heart: string[];
  base: string[];
  occasions: Occasion[];
  season: Season;
  strength: Strength;
  hours: number;
}

const PERFUMES: Perfume[] = [
  { id: 'wardat-taif', name: 'وردة السحر', family: 'floral', price50: 290, price100: 440, blurb: 'ورد طازج قطف قبل الشروق، تلفّه لمسة مسك ناعمة.', top: ['برغموت', 'توت وردي'], heart: ['ورد جوري', 'فاوانيا'], base: ['مسك أبيض', 'صندل'], occasions: ['daily', 'wedding'], season: 'any', strength: 'medium', hours: 7 },
  { id: 'yasmin-layl', name: 'ياسمين الليل', family: 'floral', price50: 320, price100: 490, blurb: 'ياسمين كثيف لا يظهر إلا حين يبرد المساء.', top: ['كمثرى', 'فلفل وردي'], heart: ['ياسمين', 'مسك الروم'], base: ['فانيلا', 'عنبر'], occasions: ['evening', 'wedding'], season: 'winter', strength: 'strong', hours: 9 },
  { id: 'arz-qadim', name: 'ظل الأرز', family: 'woody', price50: 340, price100: 520, blurb: 'خشب جاف وهادئ يشبه مكتبة قديمة في يوم ممطر.', top: ['هيل', 'جريب فروت'], heart: ['أرز', 'إيريس'], base: ['نجيل الهند', 'جلد'], occasions: ['work', 'daily'], season: 'any', strength: 'medium', hours: 8 },
  { id: 'sandal-fajr', name: 'صندل الفجر', family: 'woody', price50: 310, price100: 470, blurb: 'صندل كريمي قريب من الجلد، حاضر دون ضجيج.', top: ['زنجبيل'], heart: ['خشب الصندل', 'بنفسج'], base: ['مسك', 'تونكا'], occasions: ['work', 'daily'], season: 'winter', strength: 'soft', hours: 6 },
  { id: 'anbar-majlis', name: 'عنبر المجلس', family: 'amber', price50: 420, price100: 640, blurb: 'عنبر وبخور يملآن المكان ويبقيان على الثياب حتى الغد.', top: ['زعفران', 'قرفة'], heart: ['بخور', 'ورد داكن'], base: ['عنبر', 'عود'], occasions: ['evening', 'wedding'], season: 'winter', strength: 'strong', hours: 12 },
  { id: 'layali-najd', name: 'ليالي الكثبان', family: 'amber', price50: 360, price100: 550, blurb: 'دفء رمال ما بعد الغروب بتوابل ناعمة وحلاوة خفيفة.', top: ['هيل', 'تمر'], heart: ['قرنفل', 'لبان'], base: ['باتشولي', 'فانيلا'], occasions: ['evening', 'daily'], season: 'winter', strength: 'medium', hours: 9 },
  { id: 'limon-sabah', name: 'صباح اليوسفي', family: 'citrus', price50: 230, price100: 350, blurb: 'دفعة حمضيات مشرقة تناسب بداية يوم طويل.', top: ['يوسفي', 'ليمون'], heart: ['زهر البرتقال', 'ريحان'], base: ['مسك خفيف'], occasions: ['work', 'daily'], season: 'summer', strength: 'soft', hours: 5 },
  { id: 'bergamot-mirage', name: 'سراب البرغموت', family: 'citrus', price50: 270, price100: 410, blurb: 'برغموت مر قليلاً يستقر على قاعدة خشبية نظيفة.', top: ['برغموت', 'نعناع'], heart: ['شاي أخضر', 'لافندر'], base: ['أرز', 'عنبر رمادي'], occasions: ['work', 'evening'], season: 'summer', strength: 'medium', hours: 7 },
  { id: 'mawj-ahmar', name: 'موج الساحل', family: 'aqua', price50: 260, price100: 400, blurb: 'ملح ونسيم وأعشاب ساحلية بعد سباحة الصباح.', top: ['نسيم بحري', 'ليمون أخضر'], heart: ['مريمية', 'إكليل الجبل'], base: ['خشب طافٍ', 'مسك'], occasions: ['daily', 'work'], season: 'summer', strength: 'soft', hours: 6 },
  { id: 'ghaym-asir', name: 'غيم الجبال', family: 'aqua', price50: 300, price100: 460, blurb: 'برودة المرتفعات: أوراق خضراء وتراب مبلل.', top: ['أوراق التين', 'خيار'], heart: ['خزامى', 'زنبق الماء'], base: ['طحلب', 'صندل'], occasions: ['daily', 'evening'], season: 'summer', strength: 'medium', hours: 7 },
];
const byId = (id: string) => PERFUMES.find((p) => p.id === id);

interface Question<K extends string = string> {
  key: K;
  title: string;
  options: { value: string; label: string; hint: string }[];
}
type AnswerKey = 'occasion' | 'family' | 'season' | 'strength';
type Answers = Partial<Record<AnswerKey, string>>;
const QUESTIONS: Question<AnswerKey>[] = [
  { key: 'occasion', title: 'متى تريد أن تتعطّر به؟', options: [
    { value: 'work', label: 'في العمل', hint: 'قريب وغير مزعج' },
    { value: 'daily', label: 'كل يوم', hint: 'مريح لساعات طويلة' },
    { value: 'evening', label: 'في المساء', hint: 'للعشاء والسهرات' },
    { value: 'wedding', label: 'في المناسبات', hint: 'أعراس وأعياد' },
  ] },
  { key: 'family', title: 'أي رائحة تشدّك أولاً؟', options: FAMILY_IDS.map((f) => ({ value: f, label: FAMILIES[f].name, hint: FAMILIES[f].line })) },
  { key: 'season', title: 'في أي جو ستستعمله غالباً؟', options: [
    { value: 'summer', label: 'حرّ الصيف', hint: 'خفيف ومنعش' },
    { value: 'winter', label: 'برد الشتاء', hint: 'دافئ وعميق' },
    { value: 'any', label: 'طوال السنة', hint: 'متوازن' },
  ] },
  { key: 'strength', title: 'كم تريده أن يُلاحَظ؟', options: [
    { value: 'soft', label: 'همس', hint: 'لمن يقترب فقط' },
    { value: 'medium', label: 'حضور', hint: 'واضح دون مبالغة' },
    { value: 'strong', label: 'أثر', hint: 'يبقى بعد خروجك' },
  ] },
];

const OCCASION_NAMES: Record<Occasion, string> = { work: 'العمل', evening: 'المساء', daily: 'الاستعمال اليومي', wedding: 'المناسبات' };
const STRENGTH_NAMES: Record<Strength, string> = { soft: 'هادئ', medium: 'متوسط', strong: 'قوي' };

function matchPerfumes(a: Answers) {
  return PERFUMES.map((p) => {
    let score = 0;
    const reasons: string[] = [];
    if (a.family === p.family) {
      score += 40;
      reasons.push(`من العائلة ${FAMILIES[p.family].fem} التي اخترتها، وقلبه ${p.heart.join(' و')}.`);
    }
    if (a.occasion && p.occasions.includes(a.occasion as Occasion)) {
      score += 28;
      reasons.push(`مركّب ليناسب ${OCCASION_NAMES[a.occasion as Occasion]}.`);
    }
    if (a.season === p.season || a.season === 'any' || p.season === 'any') {
      score += a.season === p.season ? 18 : 10;
      reasons.push(a.season === 'summer' ? 'يبقى مريحاً في الحر.' : a.season === 'winter' ? 'يدفأ ويتفتح في البرد.' : 'يصلح لتغيّر الفصول.');
    }
    if (a.strength === p.strength) {
      score += 14;
      reasons.push(`ثباته ${STRENGTH_NAMES[p.strength]} كما تحب، نحو ${p.hours} ساعات.`);
    }
    return { p, score, reasons };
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
}
const SET_PRICE = 95;
const FREE_SHIPPING = 300;
const linePrice = (l: CartLine) => {
  if (l.kind === 'set') return SET_PRICE;
  const p = byId(l.id);
  return p ? (l.size === 50 ? p.price50 : p.price100) : 0;
};
const lineTitle = (l: CartLine) => (l.kind === 'set' ? 'طقم العينات (5 × 2 مل)' : `${byId(l.id)?.name ?? ''}، ${l.size} مل`);

/* ───────── القارورة ───────── */
function Bottle({ color, level = 0.72, label, className }: { color: string; level?: number; label: string; className?: string }) {
  const id = useId().replace(/:/g, '');
  const top = 232 - 140 * level;
  return (
    <svg className={`${x.bottle} ${className ?? ''}`} viewBox="0 0 160 250" role="img" aria-label={label}>
      <defs>
        <clipPath id={`c${id}`}>
          <path d="M62 62 C62 80 18 86 18 124 L18 212 Q18 236 42 236 L118 236 Q142 236 142 212 L142 124 C142 86 98 80 98 62 Z" />
        </clipPath>
        <linearGradient id={`g${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.25" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#c${id})`}>
        <rect width="160" height="250" fill="#ffffff" opacity="0.06" />
        <g className={x.liquid} style={{ transform: `translateY(${top}px)` }}>
          <path className={x.wave} style={{ fill: color }} d="M-160 6 q40 -12 80 0 t80 0 t80 0 t80 0 t80 0 V260 H-160 Z" />
        </g>
        <rect width="160" height="250" fill={`url(#g${id})`} />
      </g>
      <path className={x.glass} d="M62 62 C62 80 18 86 18 124 L18 212 Q18 236 42 236 L118 236 Q142 236 142 212 L142 124 C142 86 98 80 98 62 Z" />
      <rect x="58" y="46" width="44" height="16" rx="3" className={x.collar} />
      <path d="M66 46 V20 Q66 8 80 8 Q94 8 94 20 V46 Z" className={x.cap} />
      <rect x="48" y="148" width="64" height="44" rx="4" className={x.labelBox} />
      <text x="80" y="177" textAnchor="middle" className={x.labelText}>عطر</text>
    </svg>
  );
}

/* ───────── الرئيسية ───────── */
function PerfumeCard({ p, href, go }: { p: Perfume; href: Href; go: Go }) {
  return (
    <li>
      <Link to={href('perfume', p.id)} go={() => go('perfume', p.id)} className={x.card} style={{ '--fam': FAMILIES[p.family].color } as CSSProperties}>
        <Bottle color={FAMILIES[p.family].color} label={`قارورة ${p.name}`} className={x.mini} />
        <strong>{p.name}</strong>
        <small>{FAMILIES[p.family].name}، {p.top[0]} و{p.heart[0]}</small>
        <span className={x.price}>{sar(p.price50)}</span>
      </Link>
    </li>
  );
}

function Home({ href, go }: { href: Href; go: Go }) {
  const [shown, setShown] = useState<FamilyId>('amber');
  const [filter, setFilter] = useState<FamilyId | 'all'>('all');
  const [query, setQuery] = useState('');
  const q = query.trim();
  const list = PERFUMES.filter((p) => (filter === 'all' || p.family === filter) && (!q || [p.name, ...p.top, ...p.heart, ...p.base].some((t) => t.includes(q))));
  return (
    <>
      <section className={x.hero} style={{ '--fam': FAMILIES[shown].color } as CSSProperties}>
        <div className={x.heroText}>
          <h1>اعرف عطرك من أربعة أسئلة</h1>
          <p>نرشّح لك ثلاثة عطور ونشرح سبب كل ترشيح، ثم تجرّب خمسة منها في عبوات صغيرة قبل أن تشتري القارورة.</p>
          <div className={x.actions}>
            <Link to={href('quiz')} go={() => go('quiz')} className={s.btnPrimary}>ابدأ الاختبار</Link>
            <Link to={href('samples')} go={() => go('samples')} className={s.btn}>جهّز طقم عينات</Link>
          </div>
          <div className={x.families} role="group" aria-label="استعرض ألوان العائلات">
            {FAMILY_IDS.map((f) => (
              <button key={f} type="button" aria-pressed={shown === f} onClick={() => { setShown(f); setFilter(f); }}>
                <i style={{ background: FAMILIES[f].color }} />
                {FAMILIES[f].name}
              </button>
            ))}
          </div>
        </div>
        <div className={x.heroBottle}>
          <Bottle color={FAMILIES[shown].color} label={`قارورة بلون العائلة ${FAMILIES[shown].fem}`} />
          <p aria-live="polite">{FAMILIES[shown].line}</p>
        </div>
      </section>

      <section className={x.section}>
        <div className={x.sectionHead}>
          <h2>{filter === 'all' ? 'كل العطور' : `العطور ${FAMILIES[filter].fem}`}</h2>
          <div className={x.tools}>
            {filter !== 'all' && <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setFilter('all')}>عرض الكل</button>}
            <label className={x.search}>
              <Icon name="search" size={16} />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم أو مكوّن، مثل: عنبر" aria-label="ابحث باسم العطر أو المكوّن" />
            </label>
          </div>
        </div>
        {list.length === 0 ? (
          <div className={s.empty}>
            <p>لا يوجد عطر يطابق بحثك.</p>
            <button type="button" className={s.btn} onClick={() => { setQuery(''); setFilter('all'); }}>امسح البحث</button>
          </div>
        ) : (
          <ul className={x.grid}>
            {list.map((p) => <PerfumeCard key={p.id} p={p} href={href} go={go} />)}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── الاختبار ───────── */
function Quiz({ href, go }: { href: Href; go: Go }) {
  const [answers, setAnswers] = usePersisted<Answers>('itr:answers', {});
  const firstOpen = QUESTIONS.findIndex((q) => !answers[q.key]);
  const [step, setStep] = useState(() => (firstOpen === -1 ? QUESTIONS.length : firstOpen));
  const family = (answers.family as FamilyId | undefined) ?? 'amber';
  const answered = QUESTIONS.filter((q) => answers[q.key]).length;

  if (step >= QUESTIONS.length) {
    const results = matchPerfumes(answers);
    return (
      <section className={x.section}>
        <div className={x.sectionHead}>
          <h1>ثلاثة عطور تشبهك</h1>
          <button type="button" className={s.btn} onClick={() => { setAnswers({}); setStep(0); }}>أعد الاختبار</button>
        </div>
        <ol className={x.results}>
          {results.map(({ p, score, reasons }, i) => (
            <li key={p.id} className={i === 0 ? x.best : undefined} style={{ '--fam': FAMILIES[p.family].color } as CSSProperties}>
              <Bottle color={FAMILIES[p.family].color} label={`قارورة ${p.name}`} className={x.mid} />
              <div>
                {i === 0 && <span className={x.badge}>الأقرب إليك</span>}
                <h2>{p.name}</h2>
                <p className={x.score}>توافق <span className={s.num}>{score}%</span></p>
                <ul>
                  {reasons.length ? reasons.map((r) => <li key={r}>{r}</li>) : <li>خيار مختلف عن إجاباتك يستحق التجربة.</li>}
                </ul>
                <Link to={href('perfume', p.id)} go={() => go('perfume', p.id)} className={i === 0 ? s.btnPrimary : s.btn}>تفاصيل العطر</Link>
              </div>
            </li>
          ))}
        </ol>
        <p className={x.note}>تريد أن تشمّها أولاً؟ <Link to={href('samples')} go={() => go('samples')}>أضفها إلى طقم العينات</Link></p>
      </section>
    );
  }

  const q = QUESTIONS[step];
  return (
    <section className={x.quiz}>
      <div className={x.quizBottle}>
        <Bottle color={FAMILIES[family].color} level={0.12 + answered * 0.2} label={`القارورة ممتلئة بقدر إجاباتك: ${answered} من 4`} />
      </div>
      <div className={x.quizBody}>
        <p className={x.note}>السؤال <span className={s.num}>{step + 1}</span> من <span className={s.num}>4</span></p>
        <h1 id="itr-q">{q.title}</h1>
        <div className={x.options} role="group" aria-labelledby="itr-q">
          {q.options.map((o) => (
            <button key={o.value} type="button" aria-pressed={answers[q.key] === o.value} onClick={() => setAnswers({ ...answers, [q.key]: o.value })}>
              <span>
                <strong>{o.label}</strong>
                <small>{o.hint}</small>
              </span>
              {answers[q.key] === o.value && <Icon name="check" size={18} />}
            </button>
          ))}
        </div>
        <div className={x.actions}>
          <button type="button" className={s.btn} disabled={step === 0} onClick={() => setStep(step - 1)}>
            <Icon name="arrowR" size={16} /> السابق
          </button>
          <button type="button" className={s.btnPrimary} disabled={!answers[q.key]} onClick={() => setStep(step + 1)}>
            {step === QUESTIONS.length - 1 ? 'اعرض ترشيحاتي' : 'التالي'} <Icon name="arrowL" size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}

/* ───────── صفحة العطر ───────── */
const LAYERS = [
  { key: 'top', name: 'القمة', when: 'أول ما تشمه، ويتلاشى خلال ربع ساعة تقريباً.' },
  { key: 'heart', name: 'القلب', when: 'شخصية العطر، تظهر بعد دقائق وتبقى ساعات.' },
  { key: 'base', name: 'القاعدة', when: 'ما يبقى على الجلد والثياب آخر اليوم.' },
] as const;

function Product({ p, href, go, onAdd }: { p: Perfume; href: Href; go: Go; onAdd: (id: string, size: 50 | 100) => void }) {
  const [size, setSize] = useState<50 | 100>(50);
  const [layer, setLayer] = useState<'top' | 'heart' | 'base'>('heart');
  const fam = FAMILIES[p.family];
  const current = LAYERS.find((l) => l.key === layer) ?? LAYERS[1];
  const similar = PERFUMES.filter((o) => o.family === p.family && o.id !== p.id);
  return (
    <div style={{ '--fam': fam.color } as CSSProperties}>
      <section className={x.product}>
        <div className={x.stage}>
          <Bottle color={fam.color} level={size === 50 ? 0.55 : 0.85} label={`قارورة ${p.name} بحجم ${size} مل`} />
        </div>
        <div className={x.info}>
          <Link to={href('home')} go={() => go('home')} className={x.back}><Icon name="arrowR" size={16} /> كل العطور</Link>
          <h1>{p.name}</h1>
          <p className={x.lead}>{p.blurb}</p>
          <dl className={x.facts}>
            <div><dt>العائلة</dt><dd>{fam.name}</dd></div>
            <div><dt>الثبات</dt><dd>نحو <span className={s.num}>{p.hours}</span> ساعات</dd></div>
            <div><dt>الانتشار</dt><dd>{STRENGTH_NAMES[p.strength]}</dd></div>
          </dl>
          <div className={x.sizes} role="group" aria-label="حجم القارورة">
            {([50, 100] as const).map((v) => (
              <button key={v} type="button" aria-pressed={size === v} onClick={() => setSize(v)}>
                <strong><span className={s.num}>{v}</span> مل</strong>
                <span className={x.price}>{sar(v === 50 ? p.price50 : p.price100)}</span>
              </button>
            ))}
          </div>
          <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={() => onAdd(p.id, size)}>
            <Icon name="bag" size={18} /> أضف إلى السلة
          </button>
        </div>
      </section>

      <section className={x.section}>
        <h2>هرم المكونات</h2>
        <div className={x.notes}>
          <div className={x.pyramid} role="group" aria-label="طبقات العطر">
            {LAYERS.map((l) => (
              <button key={l.key} type="button" className={x[l.key]} aria-pressed={layer === l.key} onClick={() => setLayer(l.key)}>
                <strong>{l.name}</strong>
                <span>{p[l.key].join('، ')}</span>
              </button>
            ))}
          </div>
          <div className={x.layerInfo} aria-live="polite">
            <h3>{current.name}</h3>
            <p>{current.when}</p>
            <ul>
              {p[current.key].map((n) => <li key={n}>{n}</li>)}
            </ul>
          </div>
        </div>
      </section>

      {similar.length > 0 && (
        <section className={x.section}>
          <h2>من العائلة نفسها</h2>
          <ul className={x.grid}>
            {similar.map((o) => <PerfumeCard key={o.id} p={o} href={href} go={go} />)}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ───────── طقم العينات ───────── */
function Samples({ onAdd }: { onAdd: (ids: string[]) => void }) {
  const [picked, setPicked] = usePersisted<string[]>('itr:samples', []);
  const full = picked.length === 5;
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((i) => i !== id) : full ? picked : [...picked, id]);
  return (
    <section className={x.section}>
      <h1>اختر خمس عينات</h1>
      <p className={x.lead}>خمس عبوات بحجم 2 مل بسعر <span className={x.price}>{sar(SET_PRICE)}</span>، تكفي كل واحدة لنحو عشرين رشة.</p>
      <div className={x.tray}>
        <ol aria-label="خانات الطقم">
          {Array.from({ length: 5 }, (_, i) => {
            const p = picked[i] ? byId(picked[i]) : undefined;
            return (
              <li key={p?.id ?? `empty-${i}`}>
                {p ? (
                  <button type="button" onClick={() => toggle(p.id)} aria-label={`أزل ${p.name} من الطقم`}>
                    <i className={x.vial} style={{ '--fam': FAMILIES[p.family].color } as CSSProperties} />
                    <span>{p.name}</span>
                    <Icon name="x" size={14} />
                  </button>
                ) : (
                  <span className={x.slot}>
                    <i className={x.vial} />
                    <span>فارغة</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <div className={x.trayFoot}>
          <p aria-live="polite">{full ? 'اكتمل الطقم.' : <>اخترت <span className={s.num}>{picked.length}</span> من <span className={s.num}>5</span></>}</p>
          <button type="button" className={s.btnPrimary} disabled={!full} onClick={() => { onAdd(picked); setPicked([]); }}>أضف الطقم إلى السلة</button>
        </div>
      </div>
      <ul className={x.pickList}>
        {PERFUMES.map((p) => {
          const on = picked.includes(p.id);
          return (
            <li key={p.id}>
              <button type="button" aria-pressed={on} disabled={!on && full} onClick={() => toggle(p.id)}>
                <i style={{ background: FAMILIES[p.family].color }} />
                <span>
                  <strong>{p.name}</strong>
                  <small>{FAMILIES[p.family].name}، {p.heart.join(' و')}</small>
                </span>
                <Icon name={on ? 'check' : 'plus'} size={18} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────── السلة والدفع ───────── */
const CITIES = ['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها', 'تبوك'];
const PAYMENTS = ['الدفع عند الاستلام', 'بطاقة عند الاستلام', 'تحويل بعد التأكيد'];

function Checkout({ total, onPlace }: { total: number; onPlace: (name: string, city: string) => void }) {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [street, setStreet] = useState('');
  const [pay, setPay] = useState(PAYMENTS[0]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors = {
    name: name.trim().length < 3 ? 'اكتب اسمك الكامل.' : '',
    mobile: /^05\d{8}$/.test(mobile) ? '' : 'رقم الجوال 10 خانات ويبدأ بـ 05.',
    city: city ? '' : 'اختر المدينة.',
    street: street.trim().length < 5 ? 'اكتب الحي والشارع.' : '',
  };
  const err = (k: keyof typeof errors) => (tried && errors[k] ? <em id={`itr-err-${k}`} className={x.error}>{errors[k]}</em> : null);
  const aria = (k: keyof typeof errors) => ({ 'aria-invalid': tried && !!errors[k], 'aria-describedby': tried && errors[k] ? `itr-err-${k}` : undefined });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onPlace(name.trim(), city), 900);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <h2>التوصيل والدفع</h2>
      <label className={s.field}>
        <span>الاسم</span>
        <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" placeholder="مثال: نورة العتيبي" {...aria('name')} />
        {err('name')}
      </label>
      <label className={s.field}>
        <span>الجوال</span>
        <input className={s.input} dir="ltr" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} autoComplete="off" placeholder="05xxxxxxxx" {...aria('mobile')} />
        {err('mobile')}
      </label>
      <label className={s.field}>
        <span>المدينة</span>
        <select className={s.input} value={city} onChange={(e) => setCity(e.target.value)} {...aria('city')}>
          <option value="">اختر</option>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        {err('city')}
      </label>
      <label className={s.field}>
        <span>الحي والشارع</span>
        <input className={s.input} value={street} onChange={(e) => setStreet(e.target.value)} autoComplete="off" {...aria('street')} />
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
      <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>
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
  onPlace: (name: string, city: string, total: number) => void;
}) {
  const [removed, setRemoved] = useState<{ line: CartLine; at: number } | null>(null);
  if (order) {
    const o = orders.find((i) => i.id === order);
    return (
      <section className={x.done}>
        {o ? (
          <>
            <Bottle color={FAMILIES.amber.color} level={0.95} label="قارورة ممتلئة" className={x.mid} />
            <h1>تم تأكيد طلبك</h1>
            <p>شكراً {o.name}. طلبك رقم <bdi className={s.num}>{o.id}</bdi> إلى {o.city} بتاريخ {gDate(o.date)}.</p>
            <ul>
              {o.lines.map((l) => <li key={l.key}><span>{lineTitle(l)} × <span className={s.num}>{l.qty}</span></span><span className={x.price}>{sar(linePrice(l) * l.qty)}</span></li>)}
              <li><strong>الإجمالي</strong><strong className={x.price}>{sar(o.total)}</strong></li>
            </ul>
          </>
        ) : (
          <>
            <h1>لم نجد هذا الطلب</h1>
            <p>ربما أُعيدت بيانات النموذج.</p>
          </>
        )}
        <Link to={href('home')} go={() => go('home')} className={s.btnPrimary}>العودة إلى العطور</Link>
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
      <h1>سلتك</h1>
      {removed && (
        <p className={x.undo} role="status">
          حذفت {lineTitle(removed.line)}.
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={undo}>تراجع</button>
        </p>
      )}
      {cart.length === 0 ? (
        <div className={s.empty}>
          <p>السلة فارغة. ابدأ بعطر أو بطقم عينات.</p>
          <div className={x.actions}>
            <Link to={href('home')} go={() => go('home')} className={s.btnPrimary}>تصفّح العطور</Link>
            <Link to={href('samples')} go={() => go('samples')} className={s.btn}>طقم العينات</Link>
          </div>
        </div>
      ) : (
        <div className={x.cart}>
          <div>
            <ul className={x.lines}>
              {cart.map((l, at) => {
                const p = l.kind === 'bottle' ? byId(l.id) : undefined;
                return (
                  <li key={l.key}>
                    <Bottle color={p ? FAMILIES[p.family].color : '#d4af7a'} label={lineTitle(l)} className={x.thumb} />
                    <div className={x.lineText}>
                      <strong>{lineTitle(l)}</strong>
                      {l.kind === 'set' && <small>{l.ids.map((i) => byId(i)?.name).join('، ')}</small>}
                      <span className={x.price}>{sar(linePrice(l) * l.qty)}</span>
                    </div>
                    <div className={x.qty}>
                      <button type="button" onClick={() => setQty(l.key, l.qty - 1)} disabled={l.qty <= 1} aria-label={`أنقص كمية ${lineTitle(l)}`}><Icon name="minus" size={16} /></button>
                      <span className={s.num}>{l.qty}</span>
                      <button type="button" onClick={() => setQty(l.key, l.qty + 1)} disabled={l.qty >= 9} aria-label={`زد كمية ${lineTitle(l)}`}><Icon name="plus" size={16} /></button>
                      <button type="button" onClick={() => remove(l, at)} aria-label={`احذف ${lineTitle(l)}`}><Icon name="trash" size={16} /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <dl className={x.totals}>
              <div><dt>المنتجات</dt><dd className={x.price}>{sar(subtotal)}</dd></div>
              <div><dt>التوصيل</dt><dd>{shipping ? <span className={x.price}>{sar(shipping)}</span> : 'مجاني'}</dd></div>
              <div><dt>منها ضريبة القيمة المضافة 15%</dt><dd className={x.price}>{sar((total * 15) / 115, 2)}</dd></div>
              <div className={x.grand}><dt>الإجمالي</dt><dd className={x.price}>{sar(total)}</dd></div>
            </dl>
            {shipping > 0 && <p className={x.note}>أضف بقيمة <span className={x.price}>{sar(FREE_SHIPPING - subtotal)}</span> ليصبح التوصيل مجانياً.</p>}
          </div>
          <Checkout total={total} onPlace={(n, c) => onPlace(n, c, total)} />
        </div>
      )}
      {orders.length > 0 && (
        <div className={x.history}>
          <h2>طلباتك السابقة</h2>
          <ul>
            {orders.map((o) => (
              <li key={o.id}>
                <Link to={href('cart', o.id)} go={() => go('cart', o.id)}>
                  <bdi className={s.num}>{o.id}</bdi>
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

/* ───────── التطبيق ───────── */
const TITLES: Record<Page, string> = { home: 'المتجر', quiz: 'اختبار الرائحة', perfume: 'العطر', samples: 'طقم العينات', cart: 'السلة' };

export default function Itr() {
  const { page, param, go, href } = useRoute<Page>('itr', PAGES, 'home');
  const [cart, setCart] = usePersisted<CartLine[]>('itr:cart', []);
  const [orders, setOrders] = usePersisted<Order[]>('itr:orders', []);
  const [toast, show] = useToast();
  const perfume = page === 'perfume' ? byId(param) : undefined;
  useTitle(`${perfume?.name ?? TITLES[page]} — عطر`);
  const count = cart.reduce((a, l) => a + l.qty, 0);

  const addBottle = (id: string, size: 50 | 100) => {
    const key = `${id}-${size}`;
    setCart((c) => (c.some((l) => l.key === key) ? c.map((l) => (l.key === key ? { ...l, qty: Math.min(9, l.qty + 1) } : l)) : [...c, { key, kind: 'bottle', id, size, qty: 1 }]));
    show('أضيف العطر إلى السلة');
  };
  const addSet = (ids: string[]) => {
    setCart((c) => [...c, { key: `set-${uid()}`, kind: 'set', ids, qty: 1 }]);
    show('أضيف طقم العينات إلى السلة');
    go('cart');
  };
  const place = (name: string, city: string, total: number) => {
    const id = `ITR-${1041 + orders.length}`;
    setOrders((o) => [{ id, date: todayIso(), lines: cart, total, name, city }, ...o]);
    setCart([]);
    go('cart', id);
  };

  const nav: { id: Page; label: string }[] = [
    { id: 'home', label: 'العطور' },
    { id: 'quiz', label: 'اختبار الرائحة' },
    { id: 'samples', label: 'طقم العينات' },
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
          <Icon name="bag" size={20} />
          <span>السلة</span>
          <b className={s.num}>{count}</b>
        </Link>
      </header>

      <main className={x.main} key={`${page}/${param}`}>
        {page === 'home' && <Home href={href} go={go} />}
        {page === 'quiz' && <Quiz href={href} go={go} />}
        {page === 'perfume' && (perfume ? (
          <Product p={perfume} href={href} go={go} onAdd={addBottle} />
        ) : (
          <section className={x.done}>
            <h1>هذا العطر غير موجود</h1>
            <p>قد يكون الرابط ناقصاً.</p>
            <Link to={href('home')} go={() => go('home')} className={s.btnPrimary}>العودة إلى العطور</Link>
          </section>
        ))}
        {page === 'samples' && <Samples onAdd={addSet} />}
        {page === 'cart' && <CartPage cart={cart} setCart={setCart} orders={orders} order={param} href={href} go={go} onPlace={place} />}
      </main>

      <footer className={x.footer}>متجر تجريبي: العطور والأسعار والطلبات غير حقيقية.</footer>
      <Toast toast={toast} />
    </div>
  );
}
