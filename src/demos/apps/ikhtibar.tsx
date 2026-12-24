import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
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
const TRANSIT = 'حين وسّعت إحدى المدن طرقها الرئيسة انخفض زمن التنقل في الأشهر الأولى، ثم عاد إلى ما كان عليه بعد عامين. يفسر المختصون ذلك بأن الطريق الأوسع يغري من كان يتجنب القيادة وقت الذروة بالعودة إليها، ومن كان يركب الحافلة بشراء سيارة. لذلك يرون أن توسعة الطرق وحدها لا تكفي ما لم يصاحبها نقل عام منتظم يقدم بديلا مقنعا.';
const CONTEXT = 'حدد الكلمة التي لا يستقيم معها معنى الجملة: ';

const RAW: Record<SkillId, Raw[]> = {
  arith: [
    ['ما ناتج 48 ÷ 6 + 7 × 3؟', '29', '45', '15', '33', 'نبدأ بالقسمة والضرب: 8 ثم 21، ومجموعهما 29.'],
    ['اشترى سالم 4 دفاتر، سعر الواحد 6 ريالات، ودفع 50 ريالا. كم يبقى له؟', '26', '24', '44', '30', 'ثمن الدفاتر 4 × 6 = 24، والباقي 50 − 24 = 26.'],
    ['ما العدد الذي إذا أضيف إليه ربعه صار 60؟', '48', '45', '50', '52', 'العدد مع ربعه يساوي خمسة أرباعه، فالعدد = 60 × 4 ÷ 5 = 48.'],
    ['أي الكسور التالية هو الأكبر؟', '5/8', '3/5', '4/7', '7/12', 'بالتحويل إلى عشري: 0.625 أكبر من 0.6 و0.583 و0.571.'],
    ['قطعت سيارة 240 كم في 3 ساعات. كم ساعة تحتاج لقطع 400 كم بالسرعة نفسها؟', '5', '4', '6', '4.5', 'السرعة 240 ÷ 3 = 80 كم في الساعة، و400 ÷ 80 = 5.'],
    ['انطلقت سيارتان من نقطة واحدة في اتجاهين متعاكسين بسرعتي 90 و110 كم/س. بعد كم دقيقة تصبح المسافة بينهما 150 كم؟', '45', '90', '50', '40', 'المسافة تزيد 200 كم كل ساعة، و150 ÷ 200 = 0.75 ساعة، أي 45 دقيقة.'],
    ['متوسط 5 أعداد يساوي 18، ومتوسط 4 منها يساوي 16. ما العدد الخامس؟', '26', '20', '24', '34', 'مجموع الخمسة 90 ومجموع الأربعة 64، فالخامس 26.'],
  ],
  ratio: [
    ['نسبة المشاركين في نادي الرياضيات إلى نادي العلوم 3 : 5، ومجموعهم 40. كم عدد مشاركي العلوم؟', '25', '15', '24', '30', 'مجموع الأجزاء 8، وقيمة الجزء 40 ÷ 8 = 5، فالعلوم 5 × 5 = 25.'],
    ['تطبع آلة 120 صفحة في 5 دقائق. كم صفحة تطبع في 12 دقيقة؟', '288', '240', '300', '264', 'معدلها 24 صفحة في الدقيقة، و24 × 12 = 288.'],
    ['حقيبة ثمنها 150 ريالا عليها خصم 20%. كم ثمنها بعد الخصم؟', '120', '130', '125', '110', 'الخصم 150 × 0.2 = 30، والثمن بعده 120.'],
    ['ارتفع عدد المسجلين من 80 إلى 100. ما نسبة الزيادة؟', '25%', '20%', '18%', '30%', 'الزيادة 20 من أصل 80، أي الربع.'],
    ['سلعة ثمنها 200 ريال خُصم منها 25% ثم أضيفت ضريبة 15% على الناتج. كم الثمن النهائي؟', '172.5', '180', '170', '165', 'بعد الخصم 150، والضريبة 22.5، فالمجموع 172.5.'],
    ['اشترى تاجر جهازا بمبلغ 800 ريال وعرضه بربح 30% ثم خصم 10% من سعر العرض. كم ربحه بالريال؟', '136', '160', '240', '104', 'سعر العرض 1040، وبعد الخصم 936، فالربح 136.'],
  ],
  algebra: [
    ['إذا كان 3س − 7 = 20 فما قيمة س؟', '9', '7', '11', '13', 'نضيف 7 للطرفين: 3س = 27، إذن س = 9.'],
    ['إذا كان س + ص = 12 و س − ص = 4، فما قيمة س × ص؟', '32', '35', '27', '48', 'بجمع المعادلتين: س = 8، ومنها ص = 4، وحاصل ضربهما 32.'],
    ['ما الحد التالي: 2 ، 6 ، 12 ، 20 ، 30 ، ...؟', '42', '40', '36', '44', 'الفروق 4 ثم 6 ثم 8 ثم 10، فالفرق التالي 12.'],
    ['إذا كان 2^س = 32، فما قيمة س + 1؟', '6', '5', '17', '4', '32 = 2^5، إذن س = 5 وس + 1 = 6.'],
    ['إذا كان 3^س = 81، فما قيمة 2^س؟', '16', '8', '27', '32', '81 = 3^4، إذن س = 4 و2^4 = 16.'],
  ],
  geometry: [
    ['ما محيط مستطيل طوله 9 سم وعرضه 5 سم؟', '28 سم', '45 سم', '14 سم', '32 سم', 'المحيط = 2 × (9 + 5) = 28.'],
    ['ما مساحة مثلث طول قاعدته 10 م وارتفاعه 6 م؟', '30 م²', '60 م²', '16 م²', '36 م²', 'المساحة = نصف القاعدة × الارتفاع = 30.'],
    ['زاويتان في مثلث قياسهما 50° و60°. ما قياس الثالثة؟', '70°', '80°', '110°', '60°', 'مجموع زوايا المثلث 180°، والباقي 70°.'],
    ['ما حجم مكعب طول ضلعه 4 سم؟', '64 سم³', '16 سم³', '48 سم³', '96 سم³', 'الحجم = 4 × 4 × 4 = 64.'],
  ],
  analogy: [
    ['قلم : كتابة', 'مقص : قص', 'ورقة : شجرة', 'كرسي : خشب', 'باب : نافذة', 'العلاقة أداة ووظيفتها.'],
    ['طبيب : مستشفى', 'معلم : مدرسة', 'مزارع : محراث', 'كتاب : مؤلف', 'سفينة : شراع', 'العلاقة صاحب مهنة ومكان عمله.'],
    ['بذرة : شجرة', 'بيضة : طائر', 'غصن : ورقة', 'سمكة : بحر', 'ليل : نجوم', 'العلاقة أصل وما ينمو منه.'],
    ['ميزان : وزن', 'ساعة : وقت', 'مسطرة : خشب', 'مصباح : سقف', 'خريطة : ورق', 'العلاقة أداة قياس وما تقيسه.'],
    ['غيث : خصب', 'جفاف : قحط', 'مطر : سحاب', 'نهر : جسر', 'حقل : محراث', 'العلاقة سبب ونتيجته: الغيث يعقبه الخصب، والجفاف يعقبه القحط.'],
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
    ['لماذا عاد زمن التنقل إلى ما كان عليه؟', 'لأن التوسعة جذبت مزيدا من السيارات', 'لأن الطرق ضاقت من جديد', 'لأن الحافلات زادت', 'لأن المدينة أغلقت طرقا أخرى', 'الطريق الأوسع أغرى سائقين جددا فامتلأ.', TRANSIT],
    ['أي مما يلي يوافق رأي المختصين؟', 'التوسعة تحتاج إلى نقل عام يساندها', 'التوسعة لا أثر لها أبدا', 'الحل منع شراء السيارات', 'الحافلات سبب الزحام', 'الجملة الأخيرة تشترط بديلا مقنعا مع التوسعة.', TRANSIT],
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
const MODELS = ['أ', 'ب', 'ج', 'د'];
const rich = (text: string) => text.split(/\^(\S)/).map((part, i) => (i % 2 ? <sup key={i}>{part}</sup> : part));
const normalize = (v: string) =>
  v.replace(/[\u064B-\u065F\u0670\u0640^]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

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
  sample?: boolean;
}
interface Goal {
  target: number;
  date: string;
}

/** Two questions per skill: wrong ones first, then the least seen, ties shuffled; then paper order is shuffled within each section */
function examIds(attempts: Attempt[], log: Log): string[] {
  const seen = new Map<string, number>();
  attempts.forEach((a) => a.ids.forEach((id) => seen.set(id, (seen.get(id) ?? 0) + 1)));
  const weight = (id: string) => (log[id] === false ? -1 : (seen.get(id) ?? 0)) + Math.random() * 0.5;
  return (Object.keys(SECTIONS) as SectionId[]).flatMap((sec) =>
    SKILLS.filter((k) => k.section === sec)
      .flatMap((k) =>
        BANK.filter((q) => q.skill === k.id)
          .map((q) => [q.id, weight(q.id)] as const)
          .sort((m, n) => m[1] - n[1])
          .slice(0, 2)
          .map(([id]) => id),
      )
      .map((id) => [id, Math.random()] as const)
      .sort((m, n) => m[1] - n[1])
      .map(([id]) => id),
  );
}
const PAPER_SIZE = SKILLS.length * 2;

/** Seeded history: [days ago, correct, blank, seconds, paper offset] */
const SEEDS = [
  [3, 10, 0, 901, 1],
  [8, 8, 0, 947, 0],
  [12, 9, 0, 812, 1],
  [19, 7, 7, 604, 0],
] as const;

function seedAttempts(): Attempt[] {
  return SEEDS.map(([ago, right, blank, used, round], n) => {
    const ids = SKILLS.flatMap((k) => {
      const all = BANK.filter((q) => q.skill === k.id);
      return [0, 1].map((i) => all[(round * 2 + i) % all.length].id);
    });
    const order = ids.map((_, i) => (i * 7 + n * 3) % ids.length);
    const answers: Answers = {};
    order.forEach((slot, rank) => {
      const q = Q.get(ids[slot]) as Question;
      if (rank >= ids.length - blank) return;
      answers[q.id] = rank < right ? q.answer : (q.answer + 1) % 4;
    });
    return { id: `m-${n + 1}`, date: addDays(todayIso(), -ago), ids, answers, flags: [ids[order[right]]], used, sample: true };
  });
}
/** Blank questions are left out of the log, so they keep reading as unsolved */
const logFrom = (ids: string[], answers: Answers): Log => Object.fromEntries(ids.filter((id) => id in answers).map((id) => [id, answers[id] === Q.get(id)?.answer]));
const seedLog = (): Log => Object.assign({}, ...seedAttempts().reverse().map((a) => logFrom(a.ids, a.answers)));

const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
const scoreOf = (ids: string[], answers: Answers) => ids.filter((id) => answers[id] === Q.get(id)?.answer).length;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** إتقان المهارة: الصحيح من آخر إجابة لكل سؤال جُرّب */
function mastery(log: Log, skill: SkillId) {
  const tried = BANK.filter((q) => q.skill === skill && q.id in log);
  const right = tried.filter((q) => log[q.id]).length;
  return { tried: tried.length, right, value: tried.length ? pct(right, tried.length) : null };
}
const level = (v: number | null) => (v === null ? 'لم يُحل' : v >= 75 ? 'متقن' : v >= 50 ? 'مراجعة' : 'ضعيف');
const weakest = (log: Log) => [...SKILLS].sort((a, b) => (mastery(log, a.id).value ?? 60) - (mastery(log, b.id).value ?? 60));

/* ───────── مكوّنات مشتركة ───────── */
function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

interface SheetRowProps {
  n: number;
  picked?: number;
  /** Set only on a marked paper: the correct option */
  answer?: number;
  flagged: boolean;
  current?: boolean;
  disabled?: boolean;
  onPick?: (i: number) => void;
  onGo?: () => void;
  onFlag?: () => void;
}

/** One line of the optical answer sheet. Without handlers it is a read-only marked row. */
function SheetRow({ n, picked, answer, flagged, current, disabled, onPick, onGo, onFlag }: SheetRowProps) {
  const marked = answer !== undefined;
  const summary = `السؤال ${n}: ${picked === undefined ? 'متروك' : `اخترت ${LETTERS[picked]}`}${marked ? `، الصحيح ${LETTERS[answer]}` : ''}${flagged ? '، معلّم' : ''}`;
  return (
    <div className={`${x.row} ${current ? x.rowNow : ''}`} role={onPick ? 'group' : 'img'} aria-label={onPick ? `السؤال ${n}` : summary}>
      <i className={x.tick} aria-hidden="true" />
      {onGo ? (
        <button type="button" className={x.rowNum} aria-current={current ? 'step' : undefined} aria-label={`انتقل إلى السؤال ${n}`} onClick={onGo}>
          {n}
        </button>
      ) : (
        <span className={x.rowNum}>{n}</span>
      )}
      {LETTERS.map((l, i) => {
        const cls = `${x.bubble} ${picked === i ? (marked && i !== answer ? x.bubbleBad : x.bubbleOn) : ''} ${marked && i === answer ? x.bubbleKey : ''}`;
        const face = <span className={cls}>{marked && picked === i && i !== answer ? '×' : l}</span>;
        return onPick ? (
          <button key={l} type="button" className={x.slot} disabled={disabled} aria-pressed={picked === i} aria-label={`السؤال ${n}، ${l}`} onClick={() => onPick(i)}>
            {face}
          </button>
        ) : (
          <span key={l} className={x.slot}>
            {face}
          </span>
        );
      })}
      {onFlag ? (
        <button type="button" className={x.flagCell} disabled={disabled} aria-pressed={flagged} aria-label={`علامة مراجعة للسؤال ${n}`} onClick={onFlag}>
          <Icon name="flag" size={14} />
        </button>
      ) : (
        <span className={x.flagCell}>{picked === undefined && marked ? <small>متروك</small> : flagged ? <Icon name="flag" size={14} /> : null}</span>
      )}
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
              <span className={x.optionText}>{rich(o)}</span>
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
      <p className={x.stem}>{rich(q.skill === 'analogy' ? `اختر الزوج الذي يشبه علاقة: ${q.text}` : q.text)}</p>
    </>
  );
}

function NotFound({ href, go }: { href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1 className={x.title}>الصفحة غير موجودة</h1>
      <Blank
        title="لا يوجد محتوى بهذا الرابط"
        action={
          <Link className={x.btnPrimary} to={href('home')} go={() => go('home')}>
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
      <label className={x.goalRow}>
        <span>الدرجة المستهدفة</span>
        <input className={x.input} inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} aria-invalid={tried && !!targetError} />
        {tried && targetError && <small className={x.error}>{targetError}</small>}
      </label>
      <label className={x.goalRow}>
        <span>موعد اختبارك</span>
        {/* The native date text follows the browser locale, so Latin digits are drawn over it until the field is focused */}
        <span className={x.dateBox}>
          <input className={`${x.input} ${date ? x.dateInput : ''}`} type="date" value={date} min={addDays(todayIso(), 1)} onChange={(e) => setDate(e.target.value)} aria-invalid={tried && !!dateError} />
          {date && (
            <span className={x.dateText} aria-hidden="true">
              <bdi dir="ltr">{date.split('-').reverse().join('/')}</bdi>
            </span>
          )}
        </span>
        {tried && dateError && <small className={x.error}>{dateError}</small>}
      </label>
      <button type="submit" className={x.btn} disabled={pending}>
        {pending ? 'يجري الحفظ...' : 'حفظ الهدف'}
      </button>
    </form>
  );
}

function Home({ exam, attempts, log, goal, saveGoal, start, href, go }: HomeProps) {
  const days = daysBetween(todayIso(), goal.date);
  const best = Math.max(0, ...attempts.map((a) => pct(scoreOf(a.ids, a.answers), a.ids.length)));
  const weak = Object.keys(log).length ? weakest(log).find((k) => mastery(log, k.id).tried > 0) : undefined;
  const rows = SKILLS.map((k) => ({ ...k, ...mastery(log, k.id) }));
  const triedAll = rows.reduce((n, r) => n + r.tried, 0);
  const rightAll = rows.reduce((n, r) => n + r.right, 0);
  return (
    <div className={x.page}>
      <div className={x.toolbar}>
        <h1 className={x.title}>اختبار تجريبي: قدرات</h1>
        <span className={x.muted}>
          {PAPER_SIZE} سؤالا، {EXAM_SECONDS / 60} دقيقة، كمي 8 ولفظي 8
        </span>
        <div className={x.tools}>
          {exam ? (
            <Link className={x.btnPrimary} to={href('exam')} go={() => go('exam')}>
              <Icon name="play" /> أكمل النموذج، بقي {clock(exam.left)}
            </Link>
          ) : (
            <button type="button" className={x.btnPrimary} onClick={start}>
              <Icon name="play" /> ابدأ النموذج
            </button>
          )}
          {weak && (
            <Link className={x.btn} to={href('practice', weak.id)} go={() => go('practice', weak.id)}>
              راجع أولا: {weak.name} ({mastery(log, weak.id).right} من {mastery(log, weak.id).tried})
            </Link>
          )}
        </div>
      </div>

      <div className={x.split}>
        <section className={x.block}>
          <h2 className={x.h2}>المهارات</h2>
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">المهارة</th>
                  <th scope="col">القسم</th>
                  <th scope="col">جُرّب</th>
                  <th scope="col">صحيح</th>
                  <th scope="col">النسبة</th>
                  <th scope="col">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <Link className={x.cellLink} to={href('practice', r.id)} go={() => go('practice', r.id)}>
                        {r.name}
                      </Link>
                    </th>
                    <td>
                      <Link className={x.cellLink} to={href('bank', r.section)} go={() => go('bank', r.section)}>
                        {r.section === 'quant' ? 'كمي' : 'لفظي'}
                      </Link>
                    </td>
                    <td className={x.num}>{r.tried}</td>
                    <td className={x.num}>{r.right}</td>
                    <td className={x.num}>{r.value === null ? '' : `${r.value}%`}</td>
                    <td className={r.value === null ? x.muted : r.value >= 75 ? x.ok : r.value >= 50 ? x.warn : x.bad}>{level(r.value)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>المجموع</th>
                  <td className={x.num}>{triedAll}</td>
                  <td className={x.num}>{rightAll}</td>
                  <td className={x.num}>{triedAll ? `${pct(rightAll, triedAll)}%` : ''}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <aside className={x.goal}>
          <h2 className={x.h2}>موعد الاختبار</h2>
          {days < 0 ? (
            <p className={x.error}>انتهى الموعد، حدد موعدا جديدا</p>
          ) : days === 0 ? (
            <p>اختبارك اليوم</p>
          ) : (
            <p>
              بقي {arCount(days, 'يوم واحد', 'يومان', 'أيام', 'يوما')} حتى {gDate(goal.date)}
            </p>
          )}
          <p className={x.muted}>
            هدفك {goal.target}
            {attempts.length > 0 && `، وأعلى تجريبي ${best}`}
          </p>
          <GoalForm goal={goal} saveGoal={saveGoal} />
        </aside>
      </div>

      <section className={x.block}>
        <h2 className={x.h2}>النماذج السابقة</h2>
        {attempts.length === 0 ? (
          <Blank title="لم تحل أي نموذج بعد" />
        ) : (
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">النموذج</th>
                  <th scope="col">التاريخ</th>
                  <th scope="col">الوقت</th>
                  <th scope="col">متروكة</th>
                  <th scope="col">النسبة</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a, i) => (
                  <tr key={a.id}>
                    <th scope="row">
                      <Link className={x.cellLink} to={href('result', a.id)} go={() => go('result', a.id)}>
                        نموذج {MODELS[(attempts.length - i - 1) % 4]}
                      </Link>
                    </th>
                    <td>{gDate(a.date)}</td>
                    <td className={x.num}>{clock(a.used)}</td>
                    <td className={x.num}>{a.ids.filter((id) => !(id in a.answers)).length}</td>
                    <td className={x.num}>{pct(scoreOf(a.ids, a.answers), a.ids.length)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/* ───────── بنك الأسئلة ───────── */
function BankItem({ n, q, result, onAnswer }: { n: number; q: Question; result?: boolean; onAnswer: (q: Question, ok: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number>();
  const answered = picked !== undefined;
  return (
    <>
      <tr>
        <td className={x.num}>{n}</td>
        <td>
          <button type="button" className={x.bankHead} aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className={x.bankText}>{q.passage ? `${q.text} (نص مرافق)` : q.skill === 'context' ? q.text.replace(CONTEXT, '') : rich(q.text)}</span>
            <Icon name="chevD" size={16} className={open ? x.flip : undefined} />
          </button>
        </td>
        <td>{skillOf(q.skill).name}</td>
        <td className={result === undefined ? x.muted : result ? x.ok : x.bad}>{result === undefined ? 'لم يُحل' : result ? 'صح' : 'خطأ'}</td>
      </tr>
      {open && (
        <tr>
          <td className={x.bankBody} colSpan={4}>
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
                <p>{rich(q.why)}</p>
                <button type="button" className={x.btn} onClick={() => setPicked(undefined)}>
                  أعد الحل
                </button>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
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
      normalize(`${q.text} ${q.passage ?? ''} ${q.options.join(' ')}`).includes(normalize(query)),
  );
  const clear = () => {
    setSkill('all');
    setStatus('all');
    setQuery('');
  };
  return (
    <div className={x.page}>
      <h1 className={x.title}>بنك الأسئلة</h1>
      <div className={x.toolbar}>
        <div className={x.tabs}>
          {(Object.keys(SECTIONS) as SectionId[]).map((sec) => (
            <Link key={sec} className={x.tab} current={sec === section} to={href('bank', sec)} go={() => go('bank', sec)}>
              {SECTIONS[sec]}
            </Link>
          ))}
        </div>
        <label className={`${x.field} ${x.grow}`}>
          <span>ابحث في الأسئلة</span>
          <input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="مثال: مثلث" />
        </label>
        <label className={x.field}>
          <span>المهارة</span>
          <select className={x.input} value={skill} onChange={(e) => setSkill(e.target.value as SkillId | 'all')}>
            <option value="all">كل المهارات</option>
            {SKILLS.filter((k) => k.section === section).map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>الحالة</span>
          <select className={x.input} value={status} onChange={(e) => { setStatus(e.target.value as 'all' | 'new' | 'wrong'); setSeen(log); }}>
            <option value="all">الكل</option>
            <option value="new">لم يُحل</option>
            <option value="wrong">خطأ</option>
          </select>
        </label>
      </div>
      {list.length === 0 ? (
        <Blank
          title="لا توجد أسئلة مطابقة"
          hint="غيّر البحث أو المرشحات."
          action={
            <button type="button" className={x.btn} onClick={clear}>
              مسح المرشحات
            </button>
          }
        />
      ) : (
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.bankTable}`}>
            <thead>
              <tr>
                <th scope="col">م</th>
                <th scope="col">السؤال</th>
                <th scope="col">المهارة</th>
                <th scope="col">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {list.map((q, i) => (
                <BankItem key={q.id} n={i + 1} q={q} result={log[q.id]} onAnswer={onAnswer} />
              ))}
            </tbody>
          </table>
        </div>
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
  const locked = paused || pending || over;
  const toggleFlag = (qid: string) => update((e) => ({ ...e, flags: e.flags.includes(qid) ? e.flags.filter((f) => f !== qid) : [...e.flags, qid] }));

  return (
    <div className={x.page}>
      <h1 className={x.srOnly}>الاختبار التجريبي</h1>
      <div className={x.room}>
        <section className={x.pane} aria-label={`السؤال ${exam.current + 1}`}>
          {paused ? (
            <Blank
              title="المؤقت متوقف"
              hint="الأسئلة مخفية حتى تستأنف."
              action={
                <button type="button" className={x.btnPrimary} onClick={() => setPaused(false)}>
                  استئناف الاختبار
                </button>
              }
            />
          ) : (
            <>
              <header className={x.qHead}>
                <span className={x.qNumber}>
                  السؤال <b className={x.num}>{exam.current + 1}</b> من {exam.ids.length}
                </span>
                <span className={x.muted}>{SECTIONS[skillOf(q.skill).section]}</span>
                <button type="button" className={`${x.btn} ${x.flag}`} aria-pressed={flagged} disabled={pending} onClick={() => toggleFlag(id)}>
                  <Icon name="flag" /> {flagged ? 'معلّم للمراجعة' : 'علّم للمراجعة'}
                </button>
              </header>
              <Stem q={q} />
              <Options q={q} picked={exam.answers[id]} onPick={over || pending ? undefined : (i) => update((e) => ({ ...e, answers: { ...e.answers, [id]: i } }))} />
              <footer className={x.qFoot}>
                <button type="button" className={x.btn} disabled={exam.current === 0} onClick={() => jump(exam.current - 1)}>
                  <Icon name="arrowR" /> السابق
                </button>
                <button type="button" className={x.btn} disabled={exam.current === exam.ids.length - 1} onClick={() => jump(exam.current + 1)}>
                  التالي <Icon name="arrowL" />
                </button>
              </footer>
            </>
          )}
        </section>

        <aside className={x.navigator} aria-label="ورقة الإجابة">
          <div className={x.sheetHead}>
            <div className={`${x.timer} ${low ? x.timerLow : ''}`}>
              <small>{low ? 'أوشك الوقت على النفاد' : 'الوقت المتبقي'}</small>
              <strong className={x.num} role="timer">
                {clock(exam.left)}
              </strong>
            </div>
            <button type="button" className={x.btn} onClick={() => setPaused(!paused)} aria-label={paused ? 'استئناف المؤقت' : 'إيقاف المؤقت'} aria-pressed={paused}>
              <Icon name={paused ? 'play' : 'pause'} />
            </button>
            <button type="button" className={x.btnPrimary} disabled={pending} onClick={() => setDialog('submit')}>
              {pending ? 'يجري التصحيح...' : 'إنهاء الاختبار'}
            </button>
          </div>
          <div className={x.sheet}>
            {(Object.keys(SECTIONS) as SectionId[]).map((sec) => (
              <div key={sec}>
                <h2 className={x.gridTitle}>{SECTIONS[sec]}</h2>
                <ol>
                  {exam.ids.map((qid, i) =>
                    skillOf((Q.get(qid) as Question).skill).section !== sec ? null : (
                      <li key={qid}>
                        <SheetRow
                          n={i + 1}
                          picked={exam.answers[qid]}
                          flagged={exam.flags.includes(qid)}
                          current={i === exam.current}
                          disabled={locked}
                          onPick={(o) => update((e) => ({ ...e, current: i, answers: { ...e.answers, [qid]: o } }))}
                          onGo={() => {
                            setPaused(false);
                            jump(i);
                          }}
                          onFlag={() => toggleFlag(qid)}
                        />
                      </li>
                    ),
                  )}
                </ol>
              </div>
            ))}
          </div>
          <div className={x.sheetFoot}>
            <p>
              مجاب <b>{answered}</b>، بلا إجابة <b>{blank}</b>، معلّم <b>{exam.flags.length}</b>
            </p>
            <p className={x.muted}>يتوقف المؤقت أيضا عند مغادرة هذه الصفحة.</p>
            <button type="button" className={x.textBtn} disabled={pending} onClick={() => setDialog('abandon')}>
              إلغاء المحاولة
            </button>
          </div>
        </aside>
      </div>

      {dialog && (
        <dialog
          className={x.dialog}
          ref={(el) => el?.showModal()}
          aria-labelledby="ikhtibar-dialog"
          onClose={() => setDialog(null)}
          onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        >
          <div className={x.dialogBody}>
          <h2 id="ikhtibar-dialog" className={x.title}>
            {dialog === 'submit' ? 'إنهاء الاختبار وتصحيحه؟' : 'إلغاء هذه المحاولة؟'}
          </h2>
          <p className={x.dialogText}>
            {dialog === 'abandon'
              ? 'ستُحذف إجاباتك ولن تُحتسب المحاولة.'
              : `${blank ? `بقي ${arCount(blank, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالا')} بلا إجابة.` : 'أجبت عن كل الأسئلة.'}${exam.flags.length ? ` المعلّم للمراجعة: ${exam.flags.length}.` : ''}`}
          </p>
          <div className={x.actions}>
            <button
              type="button"
              className={dialog === 'submit' ? x.btnPrimary : x.btnDanger}
              onClick={(e) => {
                e.currentTarget.closest('dialog')?.close();
                if (dialog === 'submit') run(submit);
                else abandon();
              }}
            >
              {dialog === 'submit' ? 'أنه وصحّح' : 'ألغ المحاولة'}
            </button>
            <button type="button" className={x.btn} onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
              متابعة الاختبار
            </button>
          </div>
          </div>
        </dialog>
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

interface ResultProps {
  a: Attempt;
  attempts: Attempt[];
  goal: Goal;
  notify: (text: string, tone?: 'ok' | 'err') => void;
  href: Href;
  go: Go;
}

function Result({ a, attempts, goal, notify, href, go }: ResultProps) {
  const target = goal.target;
  const [filter, setFilter] = useState<Filter>('all');
  const right = scoreOf(a.ids, a.answers);
  const score = pct(right, a.ids.length);
  const status = (id: string) => (!(id in a.answers) ? 'blank' : a.answers[id] === Q.get(id)?.answer ? 'ok' : 'wrong');
  const shown = a.ids.filter((id) => (filter === 'all' ? true : filter === 'flag' ? a.flags.includes(id) : status(id) === filter));
  const skills = SKILLS.map((k) => {
    const ids = a.ids.filter((id) => Q.get(id)?.skill === k.id);
    return { ...k, total: ids.length, right: scoreOf(ids, a.answers) };
  }).sort((m, n) => m.right / m.total - n.right / n.total);
  const nameOf = (t: Attempt) => `نموذج ${MODELS[(attempts.length - attempts.indexOf(t) - 1) % 4]}`;
  const mistakes = a.ids.filter((id) => status(id) !== 'ok');
  const blanks = a.ids.filter((id) => status(id) === 'blank').length;
  const copy = () => {
    const days = daysBetween(todayIso(), goal.date);
    const numbers = a.ids.flatMap((id, i) => (status(id) === 'wrong' ? [i + 1] : []));
    const text = [
      `${nameOf(a)} · ${gDate(a.date)}`,
      `درجة تجريبية: ${score}%`,
      `صح ${right} · خطأ ${numbers.length} · متروك ${blanks}`,
      `الوقت: ${clock(a.used)}`,
      ...SKILLS.map((k) => {
        const m = skills.find((r) => r.id === k.id);
        return `${k.name}: ${m?.right ?? 0}/${m?.total ?? 0}`;
      }),
      `أرقام الخطأ: ${numbers.join('، ') || 'لا يوجد'}`,
      days >= 0 ? `الأيام الباقية للاختبار: ${days}` : 'انتهى موعد الاختبار',
    ].join('\n');
    const failed = () => notify('تعذر النسخ', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => notify('نُسخت النتيجة'), failed);
  };
  const gap = target - score;
  const sections = (Object.keys(SECTIONS) as SectionId[]).map((sec) => {
    const ids = a.ids.filter((id) => skillOf((Q.get(id) as Question).skill).section === sec);
    return { sec, total: ids.length, right: scoreOf(ids, a.answers) };
  });
  return (
    <div className={`${x.page} ${x.resultPage}`}>
      <h1 className={x.title}>
        نتيجة {nameOf(a)}، {gDate(a.date)}
      </h1>
      <p className={x.summary}>
        <span>
          الدرجة <b className={x.num}>{score}%</b>
        </span>
        <span>
          {right} من {a.ids.length}
        </span>
        <span>
          الوقت <b className={x.num}>{clock(a.used)}</b>
        </span>
        <span>
          {gap > 0 ? `ينقصك ${arCount(gap, 'نقطة واحدة', 'نقطتان', 'نقاط', 'نقطة')} عن هدفك ${target}` : `بلغت هدفك ${target}`}
        </span>
      </p>
      <div className={`${x.toolbar} ${x.noPrint}`}>
        <label className={x.field}>
          <span>النموذج</span>
          <select className={x.input} value={a.id} onChange={(e) => go('result', e.target.value)}>
            {attempts.map((t) => (
              <option key={t.id} value={t.id}>
                {nameOf(t)} · {pct(scoreOf(t.ids, t.answers), t.ids.length)}% · {clock(t.used)}
              </option>
            ))}
          </select>
        </label>
        <div className={x.resultTools}>
          <button type="button" className={x.btn} onClick={copy}>
            انسخ النتيجة
          </button>
          <button type="button" className={x.btn} disabled={mistakes.length === 0} onClick={() => window.print()}>
            اطبع دفتر الأخطاء
          </button>
        </div>
      </div>

      <section className={x.printSheet}>
        <h2 className={x.h2}>دفتر الأخطاء</h2>
        <ol>
          {mistakes.map((id) => {
            const q = Q.get(id) as Question;
            return (
              <li key={id}>
                {q.passage && <p>{q.passage}</p>}
                <p>
                  <strong>
                    {a.ids.indexOf(id) + 1}. {rich(q.text)}
                  </strong>
                </p>
                <p>
                  {q.options.map((o, i) => (
                    <span key={o}>
                      {LETTERS[i]}) {rich(o)}{' '}
                    </span>
                  ))}
                </p>
                <p>
                  الصحيح: {LETTERS[q.answer]}) {rich(q.options[q.answer])}
                </p>
                <p>الشرح: {rich(q.why)}</p>
              </li>
            );
          })}
        </ol>
      </section>
      <section className={x.block}>
        <h2 className={x.h2}>حسب المهارة، الأضعف أولا</h2>
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">المهارة</th>
                <th scope="col">صحيح</th>
                <th scope="col">من</th>
                <th scope="col">النسبة</th>
              </tr>
            </thead>
            <tbody>
              {skills.map((k) => (
                <tr key={k.id}>
                  <th scope="row">
                    <Link className={x.cellLink} to={href('practice', k.id)} go={() => go('practice', k.id)}>
                      {k.name}
                    </Link>
                  </th>
                  <td className={x.num}>{k.right}</td>
                  <td className={x.num}>{k.total}</td>
                  <td className={x.num}>{pct(k.right, k.total)}%</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {sections.map((r) => (
                <tr key={r.sec}>
                  <th scope="row">{SECTIONS[r.sec]}</th>
                  <td className={x.num}>{r.right}</td>
                  <td className={x.num}>{r.total}</td>
                  <td className={x.num}>{pct(r.right, r.total)}%</td>
                </tr>
              ))}
            </tfoot>
          </table>
        </div>
        <div className={x.tools}>
          <Link className={x.btnPrimary} to={href('practice')} go={() => go('practice')}>
            حل أخطاءك
          </Link>
          <Link className={x.btn} to={href('home')} go={() => go('home')}>
            العودة إلى الرئيسية
          </Link>
        </div>
      </section>

      <section className={x.block}>
        <h2 className={x.h2}>مراجعة الإجابات والشرح</h2>
        <div className={x.filters} role="group" aria-label="تصفية الأسئلة">
          {FILTERS.map(([f, label]) => (
            <button key={f} type="button" className={x.tab} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {label}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <Blank
            title="لا توجد أسئلة في هذا التصنيف"
            action={
              <button type="button" className={x.btn} onClick={() => setFilter('all')}>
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
                    <SheetRow n={a.ids.indexOf(id) + 1} picked={a.answers[id]} answer={q.answer} flagged={a.flags.includes(id)} />
                    <span className={x.muted}>{skillOf(q.skill).name}</span>
                    <span className={st === 'ok' ? x.ok : st === 'wrong' ? x.bad : x.muted}>{st === 'ok' ? 'صحيحة' : st === 'wrong' ? 'خاطئة' : 'متروكة'}</span>
                  </header>
                  <Stem q={q} />
                  <Options q={q} picked={a.answers[id]} reveal />
                  <div className={x.why}>
                    <strong>الشرح</strong>
                    <p>{rich(q.why)}</p>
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
      <div className={x.toolbar}>
        <label className={x.field}>
          <span>التدريب على</span>
          <select className={x.input} value={skill ?? ''} onChange={(e) => go('practice', e.target.value || undefined)}>
            <option value="">أضعف مهارتين</option>
            {SKILLS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {q ? (
        <section className={x.pane}>
          <header className={x.qHead}>
            <span className={x.qNumber}>
              السؤال <b className={x.num}>{index + 1}</b> من {set.length}
            </span>
            <span className={x.muted}>{skillOf(q.skill).name}</span>
          </header>
          <Stem q={q} />
          <Options q={q} picked={picked} reveal={checked} onPick={checked ? undefined : setPicked} />
          {checked && (
            <div className={x.why} role="status">
              <strong>{picked === q.answer ? 'إجابة صحيحة' : 'إجابة خاطئة'}</strong>
              <p>{rich(q.why)}</p>
            </div>
          )}
          <footer className={x.qFoot}>
            {checked ? (
              <button
                type="button"
                className={x.btnPrimary}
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
                className={x.btnPrimary}
                disabled={picked === undefined}
                onClick={() => {
                  setChecked(true);
                  const ok = picked === q.answer;
                  if (ok) setScore(score + 1);
                  onAnswer(q, ok);
                }}
              >
                صحّح
              </button>
            )}
          </footer>
        </section>
      ) : (
        <Blank
          title={`أنهيت الجلسة: ${score} من ${set.length}`}
          hint="حُدّثت المهارات في الرئيسية."
          action={
            <div className={x.tools}>
              <button type="button" className={x.btnPrimary} onClick={restart}>
                جلسة جديدة
              </button>
              <Link className={x.btn} to={href('home')} go={() => go('home')}>
                المهارات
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
  const [exam, setExam] = usePersisted<Exam | null>('ikhtibar:exam:v2', null);
  const [attempts, setAttempts] = usePersisted<Attempt[]>('ikhtibar:attempts:v3', seedAttempts);
  const [log, setLog] = usePersisted<Log>('ikhtibar:log:v3', seedLog);
  const [goal, setGoal] = usePersisted<Goal>('ikhtibar:goal', () => ({ target: 85, date: addDays(todayIso(), 24) }));
  const [toast, show] = useToast();
  useStartBlank(() => {
    const seeded = seedLog();
    const own = attempts.filter((a) => !a.sample);
    setAttempts(own);
    // Keep what the visitor answered: practice answers that differ from the seed, then their own attempts
    setLog((l) => Object.assign(Object.fromEntries(Object.entries(l).filter(([id, ok]) => seeded[id] !== ok)), ...[...own].reverse().map((a) => logFrom(a.ids, a.answers))));
  });
  useTitle(`${NAV.find((n) => n.id === page)?.label} | اختبار`);

  const [update] = useState(() => (fn: (e: Exam) => Exam) => setExam((e) => (e ? fn(e) : e)));
  const answerOne = (q: Question, ok: boolean) => setLog((l) => ({ ...l, [q.id]: ok }));
  const start = () => {
    setExam({ ids: examIds(attempts, log), answers: {}, flags: [], current: 0, left: EXAM_SECONDS });
    go('exam');
  };
  const submit = () => {
    if (!exam) return;
    const a: Attempt = { id: `m-${uid()}`, date: todayIso(), ids: exam.ids, answers: exam.answers, flags: exam.flags, used: EXAM_SECONDS - exam.left };
    setAttempts((list) => [a, ...list]);
    setLog((l) => ({ ...l, ...logFrom(a.ids, a.answers) }));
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
          <Blank
            title="لا يوجد نموذج جار"
            hint={`${PAPER_SIZE} سؤالا · ${EXAM_SECONDS / 60} دقيقة`}
            action={
              <button type="button" className={x.btnPrimary} onClick={start}>
                ابدأ النموذج
              </button>
            }
          />
        </div>
      );
    }
    if (page === 'result') {
      const a = param ? attempts.find((t) => t.id === param) : attempts[0];
      if (!a && param) return <NotFound href={href} go={go} />;
      if (!a)
        return (
          <div className={`${x.page} ${x.narrow}`}>
            <h1 className={x.title}>النتائج</h1>
            <Blank
              title="لم تحل أي نموذج بعد"
              action={
                <button type="button" className={x.btnPrimary} onClick={start}>
                  ابدأ النموذج
                </button>
              }
            />
          </div>
        );
      return <Result key={a.id} a={a} attempts={attempts} goal={goal} notify={show} href={href} go={go} />;
    }
    const skill = SKILLS.find((k) => k.id === param)?.id;
    if (param && !skill) return <NotFound href={href} go={go} />;
    return <Practice key={param} skill={skill} log={log} onAnswer={answerOne} href={href} go={go} />;
  };

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link className={x.brand} to={href('home')} go={() => go('home')}>
          <span className={x.mark} aria-hidden="true" />
          اختبار
        </Link>
        <span className={x.examDate}>موعد الاختبار {gDate(goal.date)}</span>
      </header>
      <main className={x.main}>{body()}</main>
      <nav aria-label="أقسام الموقع" className={x.nav}>
        {NAV.map((n) => (
          <Link key={n.id} current={page === n.id} to={href(n.id, n.param)} go={() => go(n.id, n.param)}>
            {n.label}
            {n.id === 'exam' && exam && <span className={x.live}>{clock(exam.left)}</span>}
          </Link>
        ))}
      </nav>
      <Toast toast={toast} />
    </div>
  );
}
