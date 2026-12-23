import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useState, type FormEvent } from 'react';
import { arCount, Empty, gDate, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './ikhtibar.module.css';

/* ───────── بنك الأسئلة (أسئلة أصلية مؤلفة للنموذج) ───────── */
const PAGES = ['home', 'bank', 'exam', 'result', 'practice'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

type SectionId = 'quant' | 'verbal';
const SECTIONS: Record<SectionId, string> = { quant: 'القسم الكمي', verbal: 'القسم اللفظي' };

const SKILLS = [
  { id: 'arith', section: 'quant', name: 'الحساب' },
  { id: 'ratio', section: 'quant', name: 'النسب والتناسب' },
  { id: 'algebra', section: 'quant', name: 'الجبر والأنماط' },
  { id: 'geometry', section: 'quant', name: 'الهندسة' },
  { id: 'analogy', section: 'verbal', name: 'التناظر اللفظي' },
  { id: 'complete', section: 'verbal', name: 'إكمال الجمل' },
  { id: 'context', section: 'verbal', name: 'الخطأ السياقي' },
  { id: 'reading', section: 'verbal', name: 'استيعاب المقروء' },
] as const;
type Skill = (typeof SKILLS)[number];
type SkillId = Skill['id'];

interface Question {
  id: string;
  skill: SkillId;
  text: string;
  passage?: string;
  options: string[];
  answer: number;
  why: string;
}

/** [السؤال، الإجابة الصحيحة، ثلاثة مشتتات، الشرح، النص المرافق] */
type Raw = [string, string, string, string, string, string, string?];

const DRIP = 'استبدل صاحب مزرعة نخيل الري بالغمر بالري بالتنقيط، فانخفض استهلاكه للماء إلى النصف، وبقي محصوله من التمر كما كان.';
const SLEEP = 'يثبّت الدماغ أثناء النوم كثيرا مما تعلمه المرء في نهاره، ولذلك قد ينسى من يسهر ليلة الاختبار جزءا مما راجعه.';
const CONTEXT = 'حدد الكلمة التي لا يستقيم معها معنى الجملة: ';

const RAW: Record<SkillId, Raw[]> = {
  arith: [
    ['ما ناتج 48 ÷ 6 + 7 × 3؟', '29', '45', '15', '33', 'نبدأ بالقسمة والضرب: 8 ثم 21، ومجموعهما 29.'],
    ['اشترى سالم 4 دفاتر، سعر الواحد 6 ريالات، ودفع 50 ريالا. كم يبقى له؟', '26', '24', '44', '30', 'ثمن الدفاتر 4 × 6 = 24، والباقي 50 − 24 = 26.'],
    ['ما العدد الذي إذا أضيف إليه ربعه صار 60؟', '48', '45', '50', '52', 'العدد مع ربعه يساوي خمسة أرباعه، فالعدد = 60 × 4 ÷ 5 = 48.'],
    ['أي الكسور التالية هو الأكبر؟', '5/8', '3/5', '4/7', '7/12', 'بالتحويل إلى عشري: 0.625 أكبر من 0.6 و0.583 و0.571.'],
  ],
  ratio: [
    ['نسبة المشاركين في نادي الرياضيات إلى نادي العلوم 3 : 5، ومجموعهم 40. كم عدد مشاركي العلوم؟', '25', '15', '24', '30', 'مجموع الأجزاء 8، وقيمة الجزء 40 ÷ 8 = 5، فالعلوم 5 × 5 = 25.'],
    ['تطبع آلة 120 صفحة في 5 دقائق. كم صفحة تطبع في 12 دقيقة؟', '288', '240', '300', '264', 'معدلها 24 صفحة في الدقيقة، و24 × 12 = 288.'],
    ['حقيبة ثمنها 150 ريالا عليها خصم 20%. كم ثمنها بعد الخصم؟', '120', '130', '125', '110', 'الخصم 150 × 0.2 = 30، والثمن بعده 120.'],
    ['ارتفع عدد المسجلين من 80 إلى 100. ما نسبة الزيادة؟', '25%', '20%', '18%', '30%', 'الزيادة 20 من أصل 80، أي الربع.'],
  ],
  algebra: [
    ['إذا كان 3س − 7 = 20 فما قيمة س؟', '9', '7', '11', '13', 'نضيف 7 للطرفين: 3س = 27، إذن س = 9.'],
    ['إذا كان س + ص = 12 و س − ص = 4، فما قيمة س × ص؟', '32', '35', '27', '48', 'بجمع المعادلتين: س = 8، ومنها ص = 4، وحاصل ضربهما 32.'],
    ['ما الحد التالي: 2 ، 6 ، 12 ، 20 ، 30 ، ...؟', '42', '40', '36', '44', 'الفروق 4 ثم 6 ثم 8 ثم 10، فالفرق التالي 12.'],
    ['إذا كان 2 أس س = 32، فما قيمة س + 1؟', '6', '5', '17', '4', '32 = 2 أس 5، إذن س = 5 وس + 1 = 6.'],
  ],
  geometry: [
    ['ما محيط مستطيل طوله 9 سم وعرضه 5 سم؟', '28 سم', '45 سم', '14 سم', '32 سم', 'المحيط = 2 × (9 + 5) = 28.'],
    ['ما مساحة مثلث طول قاعدته 10 م وارتفاعه 6 م؟', '30 م²', '60 م²', '16 م²', '36 م²', 'المساحة = نصف القاعدة × الارتفاع = 30.'],
    ['زاويتان في مثلث قياسهما 50 و60 درجة. ما قياس الثالثة؟', '70', '80', '110', '60', 'مجموع زوايا المثلث 180، والباقي 70.'],
    ['ما حجم مكعب طول ضلعه 4 سم؟', '64 سم³', '16 سم³', '48 سم³', '96 سم³', 'الحجم = 4 × 4 × 4 = 64.'],
  ],
  analogy: [
    ['قلم : كتابة', 'مقص : قص', 'ورقة : شجرة', 'كرسي : خشب', 'باب : نافذة', 'العلاقة أداة ووظيفتها.'],
    ['طبيب : مستشفى', 'معلم : مدرسة', 'مزارع : محراث', 'كتاب : مؤلف', 'سفينة : شراع', 'العلاقة صاحب مهنة ومكان عمله.'],
    ['بذرة : شجرة', 'بيضة : طائر', 'غصن : ورقة', 'سمكة : بحر', 'ليل : نجوم', 'العلاقة أصل وما ينمو منه.'],
    ['ميزان : وزن', 'ساعة : وقت', 'مسطرة : خشب', 'مصباح : سقف', 'خريطة : ورق', 'العلاقة أداة قياس وما تقيسه.'],
  ],
  complete: [
    ['من أتقن عمله ...... ثقة الناس.', 'نال', 'فقد', 'أخّر', 'جهل', 'الإتقان سبب لكسب الثقة، فالمناسب «نال».'],
    ['كلما زادت القراءة ...... المفردات وقلّ ...... في التعبير.', 'اتسعت / التعثر', 'ضاقت / الوضوح', 'تراجعت / الخطأ', 'اتسعت / الإبداع', 'القراءة توسع المفردات وتقلل التعثر.'],
    ['لم يمنعه التعب من ...... العمل حتى نهايته.', 'مواصلة', 'تأجيل', 'إهمال', 'ترك', 'عبارة «حتى نهايته» تدل على الاستمرار.'],
    ['التخطيط الجيد يوفر الوقت، أما العشوائية فـ......', 'تهدره', 'تحفظه', 'تنظمه', 'تطيله', '«أما» تفيد المقابلة، وضد التوفير الهدر.'],
  ],
  context: [
    [`${CONTEXT}«الرياضة المنتظمة تضعف الجسم وتحسن المزاج وتساعد على النوم».`, 'تضعف', 'المنتظمة', 'تحسن', 'النوم', 'الصواب «تقوي»؛ فالسياق يعدد منافع.'],
    [`${CONTEXT}«ادخر خالد من راتبه كل شهر حتى تراكم لديه دين يكفي لشراء سيارة».`, 'دين', 'ادخر', 'راتبه', 'يكفي', 'الادخار يجمع مالا لا دينا.'],
    [`${CONTEXT}«أغلقت المكتبة أبوابها صباحا لتستقبل روادها طوال اليوم».`, 'أغلقت', 'صباحا', 'تستقبل', 'روادها', 'استقبال الرواد يقتضي «فتحت».'],
    [`${CONTEXT}«ازدحمت الطرق فوصلنا إلى موعدنا مبكرين».`, 'مبكرين', 'ازدحمت', 'الطرق', 'موعدنا', 'الازدحام يؤدي إلى التأخر، فالصواب «متأخرين».'],
  ],
  reading: [
    ['ما الفكرة الرئيسة للنص؟', 'التنقيط وفّر الماء دون أن ينقص المحصول', 'الغمر أفضل لأشجار النخيل', 'محصول التمر تضاعف', 'تكلفة المزارع ارتفعت', 'النص يقارن بين الماء المستهلك والمحصول.', DRIP],
    ['كيف أصبح المحصول بعد تغيير طريقة الري؟', 'لم يتغير', 'زاد إلى الضعف', 'انخفض إلى النصف', 'انعدم', 'قال النص: بقي المحصول كما كان. النصف يخص الماء.', DRIP],
    ['ماذا يستنتج من النص؟', 'النوم الكافي جزء من الاستعداد للاختبار', 'المراجعة غير مفيدة', 'السهر يقوي الذاكرة', 'التعلم لا يكون إلا ليلا', 'إذا كان النوم يثبّت المعلومات فالحرص عليه من الاستعداد.', SLEEP],
    ['ما معنى «يثبّت» كما وردت في النص؟', 'يرسّخ', 'يوقف', 'يمحو', 'يؤجل', 'المقصود ترسيخ ما تعلمه المرء في الذاكرة.', SLEEP],
  ],
};

const BANK: Question[] = SKILLS.flatMap((sk, si) =>
  RAW[sk.id].map(([text, right, w1, w2, w3, why, passage], i) => {
    const answer = (si * 3 + i * 3 + 1) % 4;
    const options = [w1, w2, w3];
    options.splice(answer, 0, right);
    return { id: `${sk.id}-${i + 1}`, skill: sk.id, text, passage, options, answer, why };
  }),
);
const Q = new Map(BANK.map((q) => [q.id, q]));
const skillOf = (id: SkillId) => SKILLS.find((k) => k.id === id) as Skill;
const LETTERS = ['أ', 'ب', 'ج', 'د'];
const EXAM_SECONDS = 16 * 60;

/* ───────── الحالة المحفوظة ───────── */
type Answers = Record<string, number>;
type Log = Record<string, boolean>;
interface Exam {
  ids: string[];
  answers: Answers;
  flags: string[];
  current: number;
  left: number;
}
interface Attempt {
  id: string;
  date: string;
  ids: string[];
  answers: Answers;
  flags: string[];
  used: number;
}
interface Goal {
  target: number;
  date: string;
}

/** سؤالان من كل مهارة، مع تبديل الزوج في كل محاولة */
const examIds = (round: number) => SKILLS.flatMap((k) => [0, 1].map((i) => `${k.id}-${((round * 2 + i) % 4) + 1}`));

function seedAttempt(): Attempt {
  const ids = examIds(1);
  const answers: Answers = {};
  ids.forEach((id, i) => {
    const q = Q.get(id) as Question;
    if (i === 15) return;
    answers[id] = [2, 3, 5, 7, 12].includes(i) ? (q.answer + 1) % 4 : q.answer;
  });
  return { id: 'm-1', date: addDays(todayIso(), -3), ids, answers, flags: [ids[3], ids[12]], used: 812 };
}
const seedLog = (): Log => {
  const a = seedAttempt();
  return Object.fromEntries(a.ids.map((id) => [id, a.answers[id] === Q.get(id)?.answer]));
};

const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
const scoreOf = (ids: string[], answers: Answers) => ids.filter((id) => answers[id] === Q.get(id)?.answer).length;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** إتقان المهارة: الصحيح من آخر إجابة لكل سؤال جُرّب */
function mastery(log: Log, skill: SkillId) {
  const tried = BANK.filter((q) => q.skill === skill && q.id in log);
  const right = tried.filter((q) => log[q.id]).length;
  return { tried: tried.length, right, value: tried.length ? pct(right, tried.length) : null };
}
const level = (v: number | null) => (v === null ? 'لم تُجرّب' : v >= 75 ? 'متقن' : v >= 50 ? 'يحتاج مراجعة' : 'نقطة ضعف');
const weakest = (log: Log) => [...SKILLS].sort((a, b) => (mastery(log, a.id).value ?? 60) - (mastery(log, b.id).value ?? 60));

/* ───────── مكوّنات مشتركة ───────── */
function Meter({ label, value, note }: { label: string; value: number | null; note: string }) {
  const v = value ?? 0;
  return (
    <div className={x.meter}>
      <div className={x.meterHead}>
        <span>{label}</span>
        <small>{note}</small>
      </div>
      <div className={x.track} role="img" aria-label={`${label}: ${value === null ? 'لم تُجرّب' : `${v} بالمئة`}`}>
        <i className={v >= 75 ? x.fillOk : v >= 50 ? x.fillMid : x.fillLow} style={{ transform: `scaleX(${v / 100})` }} />
      </div>
    </div>
  );
}

function Options({ q, picked, reveal, onPick }: { q: Question; picked?: number; reveal?: boolean; onPick?: (i: number) => void }) {
  return (
    <ul className={x.options}>
      {q.options.map((o, i) => {
        const right = reveal && i === q.answer;
        const wrong = reveal && picked === i && i !== q.answer;
        return (
          <li key={o}>
            <button
              type="button"
              className={`${x.option} ${picked === i ? x.picked : ''} ${right ? x.right : ''} ${wrong ? x.wrong : ''}`}
              aria-pressed={picked === i}
              disabled={!onPick}
              onClick={() => onPick?.(i)}
            >
              <span className={x.bubble}>{LETTERS[i]}</span>
              <span className={x.optionText}>{o}</span>
              {right && <em>الإجابة الصحيحة</em>}
              {wrong && <em>اختيارك</em>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Stem({ q }: { q: Question }) {
  return (
    <>
      {q.passage && <blockquote className={x.passage}>{q.passage}</blockquote>}
      <p className={x.stem}>{q.skill === 'analogy' ? `اختر الزوج الذي يشبه علاقة: ${q.text}` : q.text}</p>
    </>
  );
}

function NotFound({ href, go }: { href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1 className={x.title}>الصفحة غير موجودة</h1>
      <Empty
        icon="search"
        title="لا يوجد محتوى بهذا الرابط"
        action={
          <Link className={s.btnPrimary} to={href('home')} go={() => go('home')}>
            العودة إلى الرئيسية
          </Link>
        }
      />
    </div>
  );
}

/* ───────── الرئيسية ───────── */
interface HomeProps {
  exam: Exam | null;
  attempts: Attempt[];
  log: Log;
  goal: Goal;
  saveGoal: (g: Goal) => void;
  start: () => void;
  href: Href;
  go: Go;
}

function GoalForm({ goal, saveGoal }: { goal: Goal; saveGoal: (g: Goal) => void }) {
  const [target, setTarget] = useState(String(goal.target));
  const [date, setDate] = useState(goal.date);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const n = Number(target);
  const targetError = !Number.isInteger(n) || n < 50 || n > 100 ? 'اكتب درجة صحيحة بين 50 و100' : '';
  const dateError = !date || date <= todayIso() ? 'اختر تاريخا بعد اليوم' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (targetError || dateError) return;
    run(() => saveGoal({ target: n, date }));
  };
  return (
    <form className={x.goalForm} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>الدرجة المستهدفة</span>
        <input className={s.input} inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} aria-invalid={tried && !!targetError} />
        {tried && targetError && <small className={x.error}>{targetError}</small>}
      </label>
      <label className={s.field}>
        <span>موعد اختبارك</span>
        {/* The native date text follows the browser locale, so Latin digits are drawn over it until the field is focused */}
        <span className={x.dateBox}>
          <input className={`${s.input} ${date ? x.dateInput : ''}`} type="date" value={date} min={addDays(todayIso(), 1)} onChange={(e) => setDate(e.target.value)} aria-invalid={tried && !!dateError} />
          {date && (
            <span className={x.dateText} aria-hidden="true">
              <bdi dir="ltr">{date.split('-').reverse().join('/')}</bdi>
            </span>
          )}
        </span>
        {tried && dateError && <small className={x.error}>{dateError}</small>}
      </label>
      <button type="submit" className={s.btn} disabled={pending}>
        {pending ? 'يجري الحفظ...' : 'حفظ الهدف'}
      </button>
    </form>
  );
}

function Home({ exam, attempts, log, goal, saveGoal, start, href, go }: HomeProps) {
  const last = attempts[0];
  const sheet = exam ?? last;
  const days = Math.max(0, daysBetween(todayIso(), goal.date));
  const best = Math.max(0, ...attempts.map((a) => pct(scoreOf(a.ids, a.answers), a.ids.length)));
  const weak = weakest(log).slice(0, 2);
  return (
    <div className={x.page}>
      <section className={x.hero}>
        <div className={x.heroText}>
          <h1 className={x.heroTitle}>تدرّب على ورقة الإجابة قبل يوم الاختبار</h1>
          <p>اختبار تجريبي من {examIds(0).length} سؤالا في {EXAM_SECONDS / 60} دقيقة، تعلّم فيه ما تشك فيه وترجع إليه، ثم ترى أين ضاعت درجاتك مهارة مهارة.</p>
          <div className={x.actions}>
            {exam ? (
              <Link className={x.cta} to={href('exam')} go={() => go('exam')}>
                <Icon name="play" /> أكمل اختبارك، بقي {clock(exam.left)}
              </Link>
            ) : (
              <button type="button" className={x.cta} onClick={start}>
                <Icon name="play" /> ابدأ اختبارا تجريبيا
              </button>
            )}
            <Link className={s.btn} to={href('bank', 'quant')} go={() => go('bank', 'quant')}>
              تصفح بنك الأسئلة
            </Link>
          </div>
        </div>
        <div className={x.paper}>
          <div className={x.paperHead}>
            <span>{exam ? 'ورقتك الحالية' : 'ورقة آخر محاولة'}</span>
            <strong className={s.num}>{exam ? clock(exam.left) : last ? `${scoreOf(last.ids, last.answers)} / ${last.ids.length}` : clock(EXAM_SECONDS)}</strong>
          </div>
          <ol className={x.miniSheet}>
            {(sheet?.ids ?? examIds(0)).map((id, i) => (
              <li key={id}>
                <span className={s.num}>{i + 1}</span>
                {LETTERS.map((l, j) => (
                  <i key={l} className={sheet?.answers[id] === j ? x.dotOn : x.dot} />
                ))}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={x.split}>
        <div>
          <h2 className={x.h2}>إتقانك لكل مهارة</h2>
          <div className={x.skillCols}>
            {(Object.keys(SECTIONS) as SectionId[]).map((sec) => (
              <div key={sec}>
                <Link className={x.sectionLink} to={href('bank', sec)} go={() => go('bank', sec)}>
                  {SECTIONS[sec]} <Icon name="chevL" size={16} />
                </Link>
                {SKILLS.filter((k) => k.section === sec).map((k) => {
                  const m = mastery(log, k.id);
                  return <Meter key={k.id} label={k.name} value={m.value} note={m.value === null ? level(null) : `${level(m.value)} ${m.value}%`} />;
                })}
              </div>
            ))}
          </div>
          <div className={x.weakBox}>
            <p>
              أضعف مهارتين الآن: <strong>{weak[0].name}</strong> و<strong>{weak[1].name}</strong>
            </p>
            <Link className={s.btnPrimary} to={href('practice')} go={() => go('practice')}>
              تدرّب على نقاط ضعفك
            </Link>
          </div>
        </div>

        <aside className={x.goal}>
          <h2 className={x.h2}>هدفك</h2>
          <p className={x.countdown}>
            <strong className={s.num}>{days}</strong>
            <span>يوما حتى {gDate(goal.date)}</span>
          </p>
          <p className={x.muted}>
            المستهدف {goal.target}%، وأفضل محاولة لك {best}%.
          </p>
          <GoalForm goal={goal} saveGoal={saveGoal} />
        </aside>
      </section>

      <section>
        <h2 className={x.h2}>محاولاتك السابقة</h2>
        {attempts.length === 0 ? (
          <Empty icon="doc" title="لا توجد محاولات بعد" hint="أنه اختبارا تجريبيا ليظهر هنا." />
        ) : (
          <ul className={x.history}>
            {attempts.map((a, i) => (
              <li key={a.id}>
                <Link to={href('result', a.id)} go={() => go('result', a.id)}>
                  <span>المحاولة {attempts.length - i}</span>
                  <small>{gDate(a.date)}</small>
                  <small>المدة {clock(a.used)}</small>
                  <strong className={s.num}>{pct(scoreOf(a.ids, a.answers), a.ids.length)}%</strong>
                  <Icon name="chevL" size={16} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── بنك الأسئلة ───────── */
function BankItem({ q, result, onAnswer }: { q: Question; result?: boolean; onAnswer: (q: Question, ok: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number>();
  const answered = picked !== undefined;
  return (
    <li className={x.bankItem}>
      <button type="button" className={x.bankHead} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={x.bankText}>{q.passage ? `${q.text} (نص مرافق)` : q.skill === 'context' ? q.text.replace(CONTEXT, '') : q.text}</span>
        <span className={x.chip}>{skillOf(q.skill).name}</span>
        <span className={`${x.state} ${result === undefined ? '' : result ? x.stateOk : x.stateBad}`}>
          {result === undefined ? 'لم يُحل' : result ? 'حللته صحيحا' : 'أخطأت فيه'}
        </span>
        <Icon name="chevD" size={18} className={open ? x.flip : undefined} />
      </button>
      {open && (
        <div className={x.bankBody}>
          <Stem q={q} />
          <Options
            q={q}
            picked={picked}
            reveal={answered}
            onPick={
              answered
                ? undefined
                : (i) => {
                    setPicked(i);
                    onAnswer(q, i === q.answer);
                  }
            }
          />
          {answered && (
            <div className={x.why} role="status">
              <strong>{picked === q.answer ? 'إجابة صحيحة' : 'إجابة خاطئة'}</strong>
              <p>{q.why}</p>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setPicked(undefined)}>
                أعد المحاولة
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Bank({ section, log, onAnswer, href, go }: { section: SectionId; log: Log; onAnswer: (q: Question, ok: boolean) => void; href: Href; go: Go }) {
  const [skill, setSkill] = useState<SkillId | 'all'>('all');
  const [status, setStatus] = useState<'all' | 'new' | 'wrong'>('all');
  const [query, setQuery] = useState('');
  // لقطة السجل عند اختيار الحالة، كي لا يختفي السؤال وشرحه فور حلّه
  const [seen, setSeen] = useState(log);
  const list = BANK.filter(
    (q) =>
      skillOf(q.skill).section === section &&
      (skill === 'all' || q.skill === skill) &&
      (status === 'all' || (status === 'new' ? !(q.id in seen) : seen[q.id] === false)) &&
      `${q.text} ${q.passage ?? ''} ${q.options.join(' ')}`.includes(query.trim()),
  );
  const clear = () => {
    setSkill('all');
    setStatus('all');
    setQuery('');
  };
  return (
    <div className={x.page}>
      <h1 className={x.title}>بنك الأسئلة</h1>
      <div className={x.tabs}>
        {(Object.keys(SECTIONS) as SectionId[]).map((sec) => (
          <Link key={sec} className={x.tab} current={sec === section} to={href('bank', sec)} go={() => go('bank', sec)}>
            {SECTIONS[sec]}
          </Link>
        ))}
      </div>
      <div className={x.filters}>
        <label className={s.field}>
          <span>ابحث في الأسئلة</span>
          <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="مثال: مثلث" />
        </label>
        <label className={s.field}>
          <span>المهارة</span>
          <select className={s.input} value={skill} onChange={(e) => setSkill(e.target.value as SkillId | 'all')}>
            <option value="all">كل المهارات</option>
            {SKILLS.filter((k) => k.section === section).map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>الحالة</span>
          <select className={s.input} value={status} onChange={(e) => { setStatus(e.target.value as 'all' | 'new' | 'wrong'); setSeen(log); }}>
            <option value="all">الكل</option>
            <option value="new">لم يُحل</option>
            <option value="wrong">أخطأت فيه</option>
          </select>
        </label>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا توجد أسئلة مطابقة"
          hint="غيّر البحث أو المرشحات."
          action={
            <button type="button" className={s.btn} onClick={clear}>
              مسح المرشحات
            </button>
          }
        />
      ) : (
        <ul className={x.bankList}>
          {list.map((q) => (
            <BankItem key={q.id} q={q} result={log[q.id]} onAnswer={onAnswer} />
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── الاختبار التجريبي ───────── */
interface ExamProps {
  exam: Exam;
  update: (fn: (e: Exam) => Exam) => void;
  submit: () => void;
  abandon: () => void;
}

function ExamRoom({ exam, update, submit, abandon }: ExamProps) {
  const [paused, setPaused] = useState(false);
  const [dialog, setDialog] = useState<'submit' | 'abandon' | null>(null);
  const [pending, run] = usePending();
  const over = exam.left <= 0;

  useEffect(() => {
    if (paused || over || pending) return;
    const t = setInterval(() => update((e) => ({ ...e, left: Math.max(0, e.left - 1) })), 1000);
    return () => clearInterval(t);
  }, [paused, over, pending, update]);

  useEffect(() => {
    if (over) run(submit);
  }, [over, run, submit]);

  const id = exam.ids[exam.current];
  const q = Q.get(id) as Question;
  const flagged = exam.flags.includes(id);
  const answered = exam.ids.filter((i) => i in exam.answers).length;
  const blank = exam.ids.length - answered;
  const jump = (i: number) => update((e) => ({ ...e, current: i }));
  const low = exam.left <= 120;

  return (
    <div className={x.page}>
      <h1 className={x.srOnly}>الاختبار التجريبي</h1>
      <div className={x.room}>
        <section className={x.questionCard} aria-label={`السؤال ${exam.current + 1}`}>
          {paused ? (
            <Empty
              icon="pause"
              title="المؤقت متوقف"
              hint="الأسئلة مخفية حتى تستأنف."
              action={
                <button type="button" className={s.btnPrimary} onClick={() => setPaused(false)}>
                  استئناف الاختبار
                </button>
              }
            />
          ) : (
            <>
              <header className={x.qHead}>
                <span className={x.qNumber}>
                  السؤال <b className={s.num}>{exam.current + 1}</b> من {exam.ids.length}
                </span>
                <span className={x.chip}>{SECTIONS[skillOf(q.skill).section]}</span>
                <button
                  type="button"
                  className={`${x.flag} ${flagged ? x.flagOn : ''}`}
                  aria-pressed={flagged}
                  disabled={pending}
                  onClick={() => update((e) => ({ ...e, flags: flagged ? e.flags.filter((f) => f !== id) : [...e.flags, id] }))}
                >
                  <Icon name="flag" /> {flagged ? 'معلّم للمراجعة' : 'علّم للمراجعة'}
                </button>
              </header>
              <Stem q={q} />
              <Options q={q} picked={exam.answers[id]} onPick={over || pending ? undefined : (i) => update((e) => ({ ...e, answers: { ...e.answers, [id]: i } }))} />
              <footer className={x.qFoot}>
                <button type="button" className={s.btn} disabled={exam.current === 0} onClick={() => jump(exam.current - 1)}>
                  <Icon name="arrowR" /> السابق
                </button>
                <button type="button" className={s.btnPrimary} disabled={exam.current === exam.ids.length - 1} onClick={() => jump(exam.current + 1)}>
                  التالي <Icon name="arrowL" />
                </button>
              </footer>
            </>
          )}
        </section>

        <aside className={x.navigator} aria-label="متنقل الأسئلة">
          <div className={`${x.timer} ${low ? x.timerLow : ''}`}>
            <div>
              <small>{low ? 'أوشك الوقت على النفاد' : 'الوقت المتبقي'}</small>
              <strong className={s.num} role="timer">
                {clock(exam.left)}
              </strong>
            </div>
            <button type="button" className={x.pause} onClick={() => setPaused(!paused)} aria-label={paused ? 'استئناف المؤقت' : 'إيقاف المؤقت'} aria-pressed={paused}>
              <Icon name={paused ? 'play' : 'pause'} />
            </button>
            <span className={x.timeBar}>
              <i style={{ transform: `scaleX(${exam.left / EXAM_SECONDS})` }} />
            </span>
          </div>
          {(Object.keys(SECTIONS) as SectionId[]).map((sec) => (
            <div key={sec}>
              <h2 className={x.gridTitle}>{SECTIONS[sec]}</h2>
              <ol className={x.grid}>
                {exam.ids.map((qid, i) => {
                  if (skillOf((Q.get(qid) as Question).skill).section !== sec) return null;
                  const a = exam.answers[qid];
                  const f = exam.flags.includes(qid);
                  return (
                    <li key={qid}>
                      <button
                        type="button"
                        className={`${x.cell} ${a !== undefined ? x.cellDone : ''} ${f ? x.cellFlag : ''} ${i === exam.current ? x.cellNow : ''}`}
                        aria-current={i === exam.current ? 'step' : undefined}
                        aria-label={`السؤال ${i + 1}، ${a === undefined ? 'بلا إجابة' : 'مجاب'}${f ? '، معلّم للمراجعة' : ''}`}
                        onClick={() => {
                          setPaused(false);
                          jump(i);
                        }}
                      >
                        <span className={s.num}>{i + 1}</span>
                        <small>{a === undefined ? '' : LETTERS[a]}</small>
                        {f && <Icon name="flag" size={11} className={x.cellIcon} />}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
          <p className={x.legend}>
            مجاب <b>{answered}</b>، بلا إجابة <b>{blank}</b>، معلّم <b>{exam.flags.length}</b>
          </p>
          <button type="button" className={x.cta} disabled={pending} onClick={() => setDialog('submit')}>
            {pending ? 'يجري التصحيح...' : 'إنهاء الاختبار'}
          </button>
          <button type="button" className={x.textBtn} disabled={pending} onClick={() => setDialog('abandon')}>
            إلغاء المحاولة
          </button>
          <p className={x.muted}>يتوقف المؤقت أيضا عند مغادرة هذه الصفحة.</p>
        </aside>
      </div>

      {dialog && (
        <Dialog title={dialog === 'submit' ? 'إنهاء الاختبار وتصحيحه؟' : 'إلغاء هذه المحاولة؟'} onClose={() => setDialog(null)}>
          <p className={x.dialogText}>
            {dialog === 'abandon'
              ? 'ستُحذف إجاباتك ولن تُحتسب المحاولة.'
              : blank || exam.flags.length
                ? `بقي ${arCount(blank, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالا')} بلا إجابة، وعدد المعلّم للمراجعة ${exam.flags.length}.`
                : 'أجبت عن كل الأسئلة.'}
          </p>
          <div className={x.actions}>
            <button
              type="button"
              className={dialog === 'submit' ? s.btnPrimary : s.btnDanger}
              onClick={() => {
                setDialog(null);
                if (dialog === 'submit') run(submit);
                else abandon();
              }}
            >
              {dialog === 'submit' ? 'أنه وصحّح' : 'ألغ المحاولة'}
            </button>
            <button type="button" className={s.btn} onClick={() => setDialog(null)}>
              متابعة الاختبار
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── النتيجة ───────── */
type Filter = 'all' | 'wrong' | 'blank' | 'flag';
const FILTERS: [Filter, string][] = [
  ['all', 'الكل'],
  ['wrong', 'الخاطئة'],
  ['blank', 'المتروكة'],
  ['flag', 'المعلّمة'],
];

function Result({ a, target, href, go }: { a: Attempt; target: number; href: Href; go: Go }) {
  const [filter, setFilter] = useState<Filter>('all');
  const right = scoreOf(a.ids, a.answers);
  const score = pct(right, a.ids.length);
  const status = (id: string) => (!(id in a.answers) ? 'blank' : a.answers[id] === Q.get(id)?.answer ? 'ok' : 'wrong');
  const shown = a.ids.filter((id) => (filter === 'all' ? true : filter === 'flag' ? a.flags.includes(id) : status(id) === filter));
  const skills = SKILLS.map((k) => {
    const ids = a.ids.filter((id) => Q.get(id)?.skill === k.id);
    return { ...k, total: ids.length, right: scoreOf(ids, a.answers) };
  }).sort((m, n) => m.right / m.total - n.right / n.total);
  return (
    <div className={x.page}>
      <h1 className={x.title}>نتيجة محاولة {gDate(a.date)}</h1>
      <section className={x.scoreCard}>
        <div className={x.stamp}>
          <strong className={s.num}>{score}%</strong>
          <span>
            {right} من {a.ids.length}
          </span>
        </div>
        <div className={x.scoreText}>
          <p>{score >= target ? `تجاوزت هدفك ${target}%.` : `ينقصك ${target - score} نقطة مئوية لبلوغ هدفك ${target}%.`}</p>
          {(Object.keys(SECTIONS) as SectionId[]).map((sec) => {
            const ids = a.ids.filter((id) => skillOf((Q.get(id) as Question).skill).section === sec);
            const r = scoreOf(ids, a.answers);
            return <Meter key={sec} label={SECTIONS[sec]} value={pct(r, ids.length)} note={`${r} من ${ids.length}`} />;
          })}
          <small>الوقت المستغرق {clock(a.used)}</small>
        </div>
      </section>

      <section>
        <h2 className={x.h2}>حسب المهارة، الأضعف أولا</h2>
        <div className={x.breakdown}>
          {skills.map((k) => (
            <Meter key={k.id} label={k.name} value={pct(k.right, k.total)} note={`${k.right} من ${k.total}`} />
          ))}
        </div>
        <div className={x.actions}>
          <Link className={s.btnPrimary} to={href('practice')} go={() => go('practice')}>
            تدرّب على نقاط ضعفك
          </Link>
          <Link className={s.btn} to={href('home')} go={() => go('home')}>
            العودة إلى الرئيسية
          </Link>
        </div>
      </section>

      <section>
        <h2 className={x.h2}>مراجعة الإجابات والشرح</h2>
        <div className={s.segmented} role="group" aria-label="تصفية الأسئلة">
          {FILTERS.map(([f, label]) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {label}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <Empty
            icon="check"
            title="لا توجد أسئلة في هذا التصنيف"
            action={
              <button type="button" className={s.btn} onClick={() => setFilter('all')}>
                عرض كل الأسئلة
              </button>
            }
          />
        ) : (
          <ol className={x.review}>
            {shown.map((id) => {
              const q = Q.get(id) as Question;
              const st = status(id);
              return (
                <li key={id} className={x.reviewItem}>
                  <header className={x.qHead}>
                    <span className={x.qNumber}>
                      السؤال <b className={s.num}>{a.ids.indexOf(id) + 1}</b>
                    </span>
                    <span className={x.chip}>{skillOf(q.skill).name}</span>
                    <span className={`${x.state} ${st === 'ok' ? x.stateOk : st === 'wrong' ? x.stateBad : ''}`}>
                      {st === 'ok' ? 'صحيحة' : st === 'wrong' ? 'خاطئة' : 'متروكة'}
                      {a.flags.includes(id) ? '، معلّمة' : ''}
                    </span>
                  </header>
                  <Stem q={q} />
                  <Options q={q} picked={a.answers[id]} reveal />
                  <div className={x.why}>
                    <strong>الشرح</strong>
                    <p>{q.why}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

/* ───────── تدريب نقاط الضعف ───────── */
function Practice({ skill, log, onAnswer, href, go }: { skill?: SkillId; log: Log; onAnswer: (q: Question, ok: boolean) => void; href: Href; go: Go }) {
  const build = () => {
    const skills = skill ? [skill] : weakest(log).slice(0, 2).map((k) => k.id);
    // الأخطاء أولا ثم ما لم يُجرّب ثم الصحيح
    const rank = (q: Question) => (log[q.id] === false ? 0 : q.id in log ? 2 : 1);
    return BANK.filter((q) => skills.includes(q.skill)).sort((a, b) => rank(a) - rank(b));
  };
  const [set, setSet] = useState(build);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number>();
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const q = set[index];
  const restart = () => {
    setSet(build());
    setIndex(0);
    setPicked(undefined);
    setChecked(false);
    setScore(0);
  };
  return (
    <div className={`${x.page} ${x.narrow}`}>
      <h1 className={x.title}>{skill ? `تدريب: ${skillOf(skill).name}` : 'تدريب نقاط الضعف'}</h1>
      <div className={x.tabs}>
        <Link className={x.tab} current={!skill} to={href('practice')} go={() => go('practice')}>
          أضعف مهارتين
        </Link>
        {weakest(log)
          .slice(0, 4)
          .map((k) => (
            <Link key={k.id} className={x.tab} current={skill === k.id} to={href('practice', k.id)} go={() => go('practice', k.id)}>
              {k.name}
            </Link>
          ))}
      </div>
      {q ? (
        <section className={x.questionCard}>
          <header className={x.qHead}>
            <span className={x.qNumber}>
              السؤال <b className={s.num}>{index + 1}</b> من {set.length}
            </span>
            <span className={x.chip}>{skillOf(q.skill).name}</span>
          </header>
          <Stem q={q} />
          <Options q={q} picked={picked} reveal={checked} onPick={checked ? undefined : setPicked} />
          {checked && (
            <div className={x.why} role="status">
              <strong>{picked === q.answer ? 'إجابة صحيحة' : 'إجابة خاطئة'}</strong>
              <p>{q.why}</p>
            </div>
          )}
          <footer className={x.qFoot}>
            {checked ? (
              <button
                type="button"
                className={s.btnPrimary}
                onClick={() => {
                  setIndex(index + 1);
                  setPicked(undefined);
                  setChecked(false);
                }}
              >
                {index + 1 === set.length ? 'عرض حصيلة الجلسة' : 'السؤال التالي'} <Icon name="arrowL" />
              </button>
            ) : (
              <button
                type="button"
                className={s.btnPrimary}
                disabled={picked === undefined}
                onClick={() => {
                  setChecked(true);
                  const ok = picked === q.answer;
                  if (ok) setScore(score + 1);
                  onAnswer(q, ok);
                }}
              >
                تحقق من إجابتي
              </button>
            )}
          </footer>
        </section>
      ) : (
        <Empty
          icon="award"
          title={`أنهيت الجلسة: ${score} من ${set.length}`}
          hint="تحدّث إتقان المهارات في الصفحة الرئيسية."
          action={
            <div className={x.actions}>
              <button type="button" className={s.btnPrimary} onClick={restart}>
                جلسة جديدة
              </button>
              <Link className={s.btn} to={href('home')} go={() => go('home')}>
                عرض إتقاني
              </Link>
            </div>
          }
        />
      )}
    </div>
  );
}

/* ───────── الجذر ───────── */
const NAV: { id: Page; label: string; param?: string }[] = [
  { id: 'home', label: 'الرئيسية' },
  { id: 'bank', label: 'بنك الأسئلة', param: 'quant' },
  { id: 'exam', label: 'الاختبار' },
  { id: 'result', label: 'النتائج' },
  { id: 'practice', label: 'نقاط الضعف' },
];

export default function Ikhtibar() {
  const { page, param, go, href } = useRoute('ikhtibar', PAGES, PAGES[0]);
  const [exam, setExam] = usePersisted<Exam | null>('ikhtibar:exam', null);
  const [attempts, setAttempts] = usePersisted<Attempt[]>('ikhtibar:attempts', () => [seedAttempt()]);
  const [log, setLog] = usePersisted<Log>('ikhtibar:log', seedLog);
  const [goal, setGoal] = usePersisted<Goal>('ikhtibar:goal', () => ({ target: 85, date: addDays(todayIso(), 24) }));
  const [toast, show] = useToast();
  useTitle(`${NAV.find((n) => n.id === page)?.label} — اختبار`);

  const [update] = useState(() => (fn: (e: Exam) => Exam) => setExam((e) => (e ? fn(e) : e)));
  const answerOne = (q: Question, ok: boolean) => setLog((l) => ({ ...l, [q.id]: ok }));
  const start = () => {
    setExam({ ids: examIds(attempts.length + 1), answers: {}, flags: [], current: 0, left: EXAM_SECONDS });
    go('exam');
  };
  const submit = () => {
    if (!exam) return;
    const a: Attempt = { id: `m-${uid()}`, date: todayIso(), ids: exam.ids, answers: exam.answers, flags: exam.flags, used: EXAM_SECONDS - exam.left };
    setAttempts((list) => [a, ...list]);
    setLog((l) => ({ ...l, ...Object.fromEntries(a.ids.map((id) => [id, a.answers[id] === Q.get(id)?.answer])) }));
    setExam(null);
    show(exam.left <= 0 ? 'انتهى الوقت وصُحّحت ورقتك' : 'صُحّحت ورقتك');
    go('result', a.id);
  };

  const body = () => {
    if (page === 'home') return <Home exam={exam} attempts={attempts} log={log} goal={goal} saveGoal={(g) => { setGoal(g); show('حُفظ هدفك'); }} start={start} href={href} go={go} />;
    if (page === 'bank') {
      const section = param || 'quant';
      if (section !== 'quant' && section !== 'verbal') return <NotFound href={href} go={go} />;
      return <Bank key={section} section={section} log={log} onAnswer={answerOne} href={href} go={go} />;
    }
    if (page === 'exam') {
      if (exam)
        return (
          <ExamRoom
            exam={exam}
            update={update}
            submit={submit}
            abandon={() => {
              setExam(null);
              show('أُلغيت المحاولة');
              go('home');
            }}
          />
        );
      return (
        <div className={`${x.page} ${x.narrow}`}>
          <h1 className={x.title}>الاختبار التجريبي</h1>
          <Empty
            icon="clock"
            title="لا يوجد اختبار جار"
            hint={`${examIds(0).length} سؤالا، ${EXAM_SECONDS / 60} دقيقة، وتستطيع تعليم أي سؤال للمراجعة.`}
            action={
              <button type="button" className={x.cta} onClick={start}>
                ابدأ الآن
              </button>
            }
          />
        </div>
      );
    }
    if (page === 'result') {
      const a = param ? attempts.find((t) => t.id === param) : attempts[0];
      if (!a) return <NotFound href={href} go={go} />;
      return <Result key={a.id} a={a} target={goal.target} href={href} go={go} />;
    }
    const skill = SKILLS.find((k) => k.id === param)?.id;
    if (param && !skill) return <NotFound href={href} go={go} />;
    return <Practice key={param} skill={skill} log={log} onAnswer={answerOne} href={href} go={go} />;
  };

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link className={x.brand} to={href('home')} go={() => go('home')}>
          <span className={x.mark} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          اختبار
        </Link>
        <nav aria-label="أقسام الموقع" className={x.nav}>
          {NAV.map((n) => (
            <Link key={n.id} current={page === n.id} to={href(n.id, n.param)} go={() => go(n.id, n.param)}>
              {n.label}
              {n.id === 'exam' && exam && <span className={x.live}>جار</span>}
            </Link>
          ))}
        </nav>
      </header>
      <main>{body()}</main>
      <Toast toast={toast} />
    </div>
  );
}
