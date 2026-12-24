import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/noto-naskh-arabic/600.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import x from './istibyan.module.css';

/* ───────── النموذج ───────── */
type QType = 'single' | 'multi' | 'rating' | 'scale' | 'text';
interface Opt {
  id: string;
  label: string;
}
interface Rule {
  when: string;
  to: string;
}
interface Question {
  id: string;
  type: QType;
  title: string;
  required: boolean;
  options: Opt[];
  rule: Rule | null;
}
interface Survey {
  id: string;
  title: string;
  intro: string;
  open: boolean;
  draft?: boolean;
  sample?: boolean;
  updated: string;
  questions: Question[];
}
type Answer = string | string[] | number;
type Answers = Record<string, Answer>;
interface Reply {
  id: string;
  survey: string;
  at: string;
  time: number; // minutes after midnight
  serial: number;
  sample?: boolean;
  answers: Answers;
}

const typeMeta: Record<QType, { label: string; icon: IconName }> = {
  single: { label: 'اختيار واحد', icon: 'check' },
  multi: { label: 'اختيار متعدد', icon: 'grid' },
  rating: { label: 'تقييم بالنجوم', icon: 'star' },
  scale: { label: 'مقياس من 0 إلى 10', icon: 'ruler' },
  text: { label: 'إجابة نصية', icon: 'edit' },
};
const types = Object.keys(typeMeta) as QType[];
const hasOptions = (t: QType) => t === 'single' || t === 'multi';
const canBranch = (t: QType) => t === 'single' || t === 'rating' || t === 'scale';

const q = (id: string, type: QType, title: string, required = true, labels: string[] = [], rule: Rule | null = null): Question => ({
  id,
  type,
  title,
  required,
  options: labels.map((label, i) => ({ id: `${id}-o${i + 1}`, label })),
  rule,
});

const seedSurveys = (): Survey[] => [
  {
    id: 'qahwa',
    title: 'رواق النخيل، فرع حي الياسمين: زيارة اليوم',
    intro: '5 أسئلة. لا نطلب اسمك.',
    open: true,
    sample: true,
    updated: addDays(todayIso(), -1),
    questions: [
      q('a1', 'single', 'كيف طلبت اليوم؟', true, ['داخل المقهى', 'طلب خارجي', 'من نافذة السيارة'], { when: 'a1-o3', to: 'a4' }),
      q('a2', 'rating', 'كيف كانت راحة الجلسة؟'),
      q('a3', 'multi', 'وش ناسبك؟', false, ['الهدوء', 'الإضاءة', 'المقاعد', 'مقابس الشحن']),
      q('a4', 'scale', 'هل تنصح صديقك بنا؟'),
      q('a5', 'text', 'وش نغيّر؟', false),
    ],
  },
  {
    id: 'dawra',
    title: 'ورشة التصوير، دفعة 7 (مسائي): استمارة الختام',
    intro: 'عبّئها قبل مغادرة القاعة. 3 أسئلة.',
    open: true,
    sample: true,
    updated: addDays(todayIso(), -9),
    questions: [
      q('b1', 'rating', 'كيف تقيّم أسلوب المدرّب؟', true, [], { when: '3', to: 'b3' }),
      q('b2', 'single', 'هل كانت مدة الورشة مناسبة؟', true, ['قصيرة', 'مناسبة', 'طويلة']),
      q('b3', 'text', 'وش ينقص الورشة؟', false),
    ],
  },
  {
    id: 'liqaa',
    title: 'نادي القراءة: موعد اللقاء الشهري',
    intro: 'سؤالان عن الموعد القادم.',
    open: false,
    sample: true,
    updated: addDays(todayIso(), -20),
    questions: [
      q('c1', 'single', 'أي يوم يناسبك؟', true, ['الثلاثاء', 'الخميس', 'السبت']),
      q('c2', 'single', 'أي وقت؟', true, ['بعد العصر', 'بعد العشاء']),
    ],
  },
  {
    id: 'tawsil',
    title: 'متابعة ما بعد التوصيل للطلبات الخارجية من فرع حي الياسمين في أوقات الذروة نهاية الأسبوع',
    intro: '',
    open: false,
    draft: true,
    sample: true,
    updated: addDays(todayIso(), -2),
    questions: [
      q('d1', 'rating', 'كيف وصل طلبك؟'),
      q('d2', 'text', 'وش نغيّر؟', false),
    ],
  },
  {
    id: 'istilam',
    title: 'استلام الطلبات، فرع حي الملقا',
    intro: '3 أسئلة وأنت تنتظر.',
    open: true,
    sample: true,
    updated: addDays(todayIso(), -5),
    questions: [
      q('e1', 'single', 'كم انتظرت طلبك؟', true, ['أقل من 5 دقائق', 'من 5 إلى 10', 'أكثر من 10']),
      q('e2', 'rating', 'هل وصلك الطلب كما طلبته؟'),
      q('e3', 'text', 'وش نغيّر؟', false),
    ],
  },
  {
    id: 'tareef',
    title: 'يوم التعريف للموظفين الجدد',
    intro: 'سؤالان بعد نهاية الدوام.',
    open: true,
    sample: true,
    updated: addDays(todayIso(), -14),
    questions: [
      q('f1', 'rating', 'هل كان جدول اليوم واضحا؟'),
      q('f2', 'text', 'ما الذي لم يُشرح؟', false),
    ],
  },
];

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a * 48271) % 2147483647;
    return a / 2147483647;
  };
}

/* ───────── منطق التخطي ───────── */
/** فهرس الوجهة إن كانت القاعدة صالحة (إلى سؤال لاحق أو إلى النهاية)، وإلا -1 */
function ruleTarget(list: Question[], i: number): number {
  const { rule, type, options } = list[i];
  if (!rule || !canBranch(type)) return -1;
  if (type === 'single' && !options.some((o) => o.id === rule.when)) return -1;
  if (rule.to === 'end') return list.length;
  const t = list.findIndex((item) => item.id === rule.to);
  return t > i ? t : -1;
}

const matches = (item: Question, a: Answer | undefined) => {
  if (!item.rule || a === undefined) return false;
  return item.type === 'single' ? a === item.rule.when : typeof a === 'number' && a <= Number(item.rule.when);
};

function visible(list: Question[], answers: Answers): Question[] {
  const out: Question[] = [];
  for (let i = 0; i < list.length; ) {
    out.push(list[i]);
    const t = ruleTarget(list, i);
    i = t >= 0 && matches(list[i], answers[list[i].id]) ? t : i + 1;
  }
  return out;
}

const notePools: Record<string, string[]> = {
  qahwa: [
    'انتظرت 25 دقيقة على V60', 'المكيف فوق طاولة 4 قوي', 'ما في موقف بعد المغرب', 'اوك', 'الكرواسون خلص قبل 10 الصبح',
    'مقبس واحد بس جنب الشباك', 'الموسيقى عالية يوم الخميس، ما قدرنا نسمع بعض', 'كل شي تمام', 'الطاولات قريبة من بعض',
    'ياليت حليب شوفان بدون زيادة سعر', 'دورة المياه تحتاج متابعة آخر الليل', 'طلبت من السيارة ونسوا المناديل',
    'الإضاءة خافتة للقراءة', 'القهوة وصلت فاترة', 'افتحوا بدري شوي', 'الباريستا شرح لي الفرق بين المحاصيل بدون استعجال',
    'كرسي الزاوية يهتز', 'سعر الماء مرتفع',
  ],
  dawra: [
    'العدسات المعارة ما تكفي، كنا 3 على كاميرا', 'نبغى تطبيق خارج القاعة', 'جزء الإضاءة مر بسرعة', 'تمام', 'الشرائح ما ترسل بعدها',
    'ساعة زيادة للتعريض', 'البروجكتر ألوانه باهتة', 'لو فيه مراجعة لصورنا واحد واحد', 'المواقف بعيدة عن القاعة', 'مثلث التعريض ما وضح لي من أول مرة',
    'استراحة قصيرة بالنص', 'الوقت 6:30 صعب بعد الدوام', 'أمثلة بورتريه أكثر', 'ملف ملخص للإعدادات', 'القاعة حارة',
  ],
  istilam: [
    'نادوا رقمي مرتين', 'الكيس انفتح من تحت', 'ناقص سكر', 'الانتظار برا حر', 'ما في كراسي انتظار', 'الطلب جاهز قبل ما أوصل',
    'غطاء الكوب ما كان محكم', 'ممتاز', 'موقف الاستلام مشغول دايم',
  ],
  tareef: ['نظام الورديات', 'طريقة طلب الإجازة', 'من أراجع إذا تأخرت؟', 'صلاحيات الكاشير'],
};

function pickDay(r: number) {
  const days = Array.from({ length: 35 }, (_, i) => addDays(todayIso(), -i));
  // Thursday and Friday are the busy days
  const weight = days.map((d) => ([4, 5].includes(new Date(d).getUTCDay()) ? 3 : 1));
  let left = r * weight.reduce((a, b) => a + b, 0);
  return days.find((_, i) => (left -= weight[i]) <= 0) ?? days[0];
}

function seedReplies(): Reply[] {
  const out: Reply[] = [];
  const counts: Record<string, number> = { qahwa: 143, dawra: 19, liqaa: 31, istilam: 64, tareef: 9 };
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  seedSurveys().forEach((survey, si) => {
    const next = rng(9137 + si * 311);
    const pool = [...(notePools[survey.id] ?? [])];
    const rows: Reply[] = [];
    for (let n = 0; n < (counts[survey.id] ?? 0); n++) {
      const answers: Answers = {};
      for (let i = 0; i < survey.questions.length; ) {
        const item = survey.questions[i];
        const r = next();
        if (item.type === 'single') answers[item.id] = item.options[Math.floor(r * r * item.options.length)].id;
        if (item.type === 'multi') {
          const picked = item.options.filter((_, k) => next() < 0.65 - k * 0.12).map((o) => o.id);
          if (picked.length) answers[item.id] = picked;
        }
        if (item.type === 'rating') answers[item.id] = 5 - Math.floor(r * r * 4.4);
        if (item.type === 'scale') answers[item.id] = 10 - Math.floor(r * r * 9);
        if (item.type === 'text' && pool.length && r < (survey.id === 'dawra' ? 0.8 : survey.id === 'tareef' ? 0.6 : 0.14)) answers[item.id] = pool.splice(Math.floor(next() * pool.length), 1)[0];
        const t = ruleTarget(survey.questions, i);
        i = t >= 0 && matches(item, answers[item.id]) ? t : i + 1;
      }
      // the workshop fills in on two evenings, the reading club closed three weeks ago
      const evening = survey.id === 'dawra';
      let at = evening
        ? addDays(todayIso(), n < 11 ? -10 : -9)
        : survey.id === 'liqaa'
          ? addDays(todayIso(), -21 - Math.floor(next() * 6))
          : survey.id === 'tareef'
            ? addDays(todayIso(), -12 - Math.floor(next() * 3))
            : survey.id === 'istilam'
              ? addDays(pickDay(next()), -2)
              : pickDay(next());
      const time = evening ? 1255 + Math.floor(next() * 35) : 420 + Math.floor(next() * 960);
      // no reply can be later than the current time
      if (at === todayIso() && time > nowMinutes) at = addDays(at, -1);
      rows.push({ id: `${survey.id}-${n}`, survey: survey.id, at, time, serial: 0, sample: true, answers });
    }
    rows.sort((a, b) => a.at.localeCompare(b.at) || a.time - b.time);
    rows.forEach((r, i) => {
      r.serial = i + (survey.id === 'qahwa' ? 5 : 1);
    });
    out.push(...rows);
  });
  return out;
}

const serialLabel = (n: number) => `#${String(n).padStart(4, '0')}`;
const byTime = (a: Reply, b: Reply) => b.at.localeCompare(a.at) || b.time - a.time;
const status = (v: Survey) => (v.open ? 'يستقبل الردود' : v.draft ? 'مسودة' : 'متوقف');
const npsOf = (nums: number[]) => Math.round(((nums.filter((n) => n >= 9).length - nums.filter((n) => n <= 6).length) / nums.length) * 100);

function answerText(item: Question, a: Answer | undefined): string {
  if (a === undefined) return '';
  const label = (id: string) => item.options.find((o) => o.id === id)?.label ?? 'خيار محذوف';
  if (Array.isArray(a)) return a.map(label).join('، ');
  return item.type === 'single' ? label(String(a)) : String(a);
}

function downloadCsv(survey: Survey, rows: Reply[]) {
  // Prefix formula-like cells so spreadsheets keep them as text
  const cell = (v: string) => `"${(/^[=+@-]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const table = [
    ['الرقم', 'التاريخ', 'الوقت', ...survey.questions.map((i) => i.title)],
    ...rows.map((r) => [serialLabel(r.serial), r.at, timeLabel(r.time), ...survey.questions.map((i) => answerText(i, r.answers[i.id]))]),
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + table.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `istibyan-${survey.id}-${todayIso()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function summaryText(survey: Survey, rows: Reply[]) {
  const lines = [survey.title, `الردود: n=${rows.length}`];
  survey.questions.forEach((item, i) => {
    const values = rows.map((r) => r.answers[item.id]).filter((v): v is Answer => v !== undefined);
    if (!values.length || item.type === 'text') return;
    lines.push('', `${i + 1}. ${item.title}`);
    if (hasOptions(item.type)) {
      const top = item.options
        .map((o) => ({ label: o.label, n: values.filter((v) => (Array.isArray(v) ? v.includes(o.id) : v === o.id)).length }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 2);
      lines.push(`${top.map((t) => `${t.label}: ${t.n}`).join('، ')} (n=${values.length})`);
    } else {
      const nums = values.filter((v): v is number => typeof v === 'number');
      if (!nums.length) return;
      lines.push(`المتوسط ${fmt(nums.reduce((a, b) => a + b, 0) / nums.length, 1)} من ${item.type === 'rating' ? 5 : 10} (n=${nums.length})`);
      if (item.type === 'scale') lines.push(`مؤشر التوصية (NPS): ${npsOf(nums)}`);
    }
  });
  return lines.join('\n');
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

/** Modal on the native dialog element: it traps focus and closes on Escape by itself. */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    el?.showModal();
    el?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    return () => {
      el?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={x.modal}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={x.modalBody}>
        <h3>{title}</h3>
        {children}
      </div>
    </dialog>
  );
}

/* ───────── التعبئة (معاينة وصفحة المشارك) ───────── */
function Field({ item, value, set }: { item: Question; value: Answer | undefined; set: (a: Answer | undefined) => void }) {
  if (item.type === 'text')
    return <textarea className={x.input} rows={3} aria-label={item.title} value={typeof value === 'string' ? value : ''} onChange={(e) => set(e.target.value || undefined)} placeholder="اكتب هنا" />;
  if (item.type === 'rating')
    return (
      <div className={x.stars} role="group" aria-label={item.title}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} aria-label={`${n} من 5`} aria-pressed={value === n} className={typeof value === 'number' && n <= value ? x.lit : ''} onClick={() => set(n)}>
            <Icon name="star" size={26} />
          </button>
        ))}
        {typeof value === 'number' && <span className={x.num}>{value}/5</span>}
      </div>
    );
  if (item.type === 'scale')
    return (
      <div>
        <div className={x.scale} role="group" aria-label={item.title}>
          {Array.from({ length: 11 }, (_, n) => (
            <button type="button" key={n} aria-pressed={value === n} onClick={() => set(n)}>
              {n}
            </button>
          ))}
        </div>
        <div className={x.ends}>
          <span>0 مستحيل</span>
          <span>10 أكيد</span>
        </div>
      </div>
    );
  const picked = Array.isArray(value) ? value : [];
  return (
    <div className={x.choices}>
      {item.options.map((o) => {
        const on = item.type === 'single' ? value === o.id : picked.includes(o.id);
        return (
          <label key={o.id} className={on ? x.chosen : ''}>
            <input
              type={item.type === 'single' ? 'radio' : 'checkbox'}
              name={item.id}
              checked={on}
              onChange={() => {
                if (item.type === 'single') return set(o.id);
                const nextList = on ? picked.filter((p) => p !== o.id) : [...picked, o.id];
                set(nextList.length ? nextList : undefined);
              }}
            />
            {o.label || 'خيار بلا نص'}
          </label>
        );
      })}
    </div>
  );
}

function Form({ survey, activeId, onSubmit }: { survey: Survey; activeId?: string; onSubmit: (a: Answers) => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const list = visible(survey.questions, answers);
  const missing = list.filter((item) => item.required && (answers[item.id] === undefined || String(answers[item.id]).trim() === ''));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (missing.length || !list.length) return;
    run(() => {
      const clean: Answers = {};
      list.forEach((item) => {
        if (answers[item.id] !== undefined) clean[item.id] = answers[item.id];
      });
      onSubmit(clean);
      setAnswers({});
      setTried(false);
    });
  };
  if (!survey.questions.length) return <Blank title="لا أسئلة بعد" />;
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <ol>
        {list.map((item) => {
          const bad = tried && missing.includes(item);
          return (
            <li key={item.id} className={`${x.fq} ${activeId === item.id ? x.active : ''}`}>
              <p>
                <span className={x.qn}>{survey.questions.indexOf(item) + 1}</span>
                <span>
                  {item.title || 'سؤال بلا عنوان'}
                  {item.required && <small> (مطلوب)</small>}
                </span>
              </p>
              <Field item={item} value={answers[item.id]} set={(a) => setAnswers((prev) => {
                const copy = { ...prev };
                if (a === undefined) delete copy[item.id];
                else copy[item.id] = a;
                return copy;
              })} />
              {bad && <em className={x.error} role="alert">السؤال {survey.questions.indexOf(item) + 1} بلا إجابة</em>}
            </li>
          );
        })}
      </ol>
      {tried && missing.length > 0 && <p className={x.error}>أسئلة مطلوبة بلا إجابة: <span className={x.num}>{missing.length}</span></p>}
      <button type="submit" className={`${x.primary} ${x.send}`} disabled={pending}>
        {pending ? 'جارٍ الإرسال' : 'أرسل'}
      </button>
    </form>
  );
}

function nextOption(options: Opt[]) {
  let n = options.length + 1;
  while (options.some((o) => o.label === `خيار ${n}`)) n++;
  return `خيار ${n}`;
}

/* ───────── محرر السؤال ───────── */
function Editor({
  item,
  index,
  list,
  active,
  onFocus,
  change,
  move,
  remove,
  row,
}: {
  item: Question;
  index: number;
  list: Question[];
  active: boolean;
  onFocus: () => void;
  change: (next: Question) => void;
  move: (dir: -1 | 1) => void;
  remove: () => void;
  row: number;
}) {
  const later = list.slice(index + 1);
  const target = ruleTarget(list, index);
  const whenChoices: Opt[] =
    item.type === 'single' ? item.options : (item.type === 'rating' ? [1, 2, 3, 4] : [3, 5, 6, 8]).map((n) => ({ id: String(n), label: `${n} أو أقل` }));
  return (
    <li className={`${x.card} ${active ? x.cardOn : ''}`} style={{ gridRow: row }} onFocus={onFocus} onClick={onFocus}>
      <div className={x.cardTop}>
        <span className={x.qn}>{index + 1}</span>
        <span className={x.kind}>
          <Icon name={typeMeta[item.type].icon} size={15} />
          {typeMeta[item.type].label}
        </span>
        <div className={x.tools}>
          <button type="button" aria-label={`نقل السؤال ${index + 1} إلى الأعلى`} disabled={index === 0} onClick={() => move(-1)}>
            <span className={x.up}><Icon name="chevD" size={18} /></span>
          </button>
          <button type="button" aria-label={`نقل السؤال ${index + 1} إلى الأسفل`} disabled={index === list.length - 1} onClick={() => move(1)}>
            <Icon name="chevD" size={18} />
          </button>
          <button type="button" aria-label={`حذف السؤال ${index + 1}`} onClick={remove}>
            <Icon name="trash" size={17} />
          </button>
        </div>
      </div>
      <input className={`${x.input} ${x.qTitle}`} aria-label={`نص السؤال ${index + 1}`} value={item.title} placeholder="اكتب السؤال" onChange={(e) => change({ ...item, title: e.target.value })} />
      {!item.title.trim() && <em className={x.error}>نص السؤال فارغ.</em>}
      {hasOptions(item.type) && (
        <ul className={x.opts}>
          {item.options.map((o, i) => (
            <li key={o.id}>
              <span className={item.type === 'single' ? x.dotRound : x.dotSquare} aria-hidden="true" />
              <input
                className={x.input}
                aria-label={`الخيار ${i + 1}`}
                value={o.label}
                onChange={(e) => change({ ...item, options: item.options.map((p) => (p.id === o.id ? { ...p, label: e.target.value } : p)) })}
              />
              <button type="button" className={x.iconBtn} aria-label={`حذف الخيار ${i + 1}`} disabled={item.options.length <= 2} onClick={() => change({ ...item, options: item.options.filter((p) => p.id !== o.id), rule: item.rule?.when === o.id ? null : item.rule })}>
                <Icon name="x" size={15} />
              </button>
            </li>
          ))}
          <li>
            <button type="button" className={`${x.btn} ${x.sm}`} disabled={item.options.length >= 8} onClick={() => change({ ...item, options: [...item.options, { id: uid(), label: nextOption(item.options) }] })}>
              <Icon name="plus" size={14} /> خيار جديد
            </button>
          </li>
        </ul>
      )}
      <div className={x.cardFoot}>
        {target >= 0 && <span className={x.skipText}>{target === list.length ? 'تخطٍّ إلى النهاية' : `تخطٍّ إلى ${target + 1}`}</span>}
        <button type="button" role="switch" aria-checked={item.required} className={x.switch} onClick={() => change({ ...item, required: !item.required })}>
          <i aria-hidden="true" />
          {item.required ? 'مطلوب' : 'اختياري'}
        </button>
        {canBranch(item.type) && !item.rule && (
          <button type="button" className={x.linkBtn} onClick={() => change({ ...item, rule: { when: whenChoices[0].id, to: 'end' } })}>
            <Icon name="swap" size={15} /> إضافة قاعدة تخطٍّ
          </button>
        )}
      </div>
      {canBranch(item.type) && item.rule && (
        <div className={x.rule}>
          <label>
            إذا كانت الإجابة
            <select className={x.input} value={item.rule.when} onChange={(e) => change({ ...item, rule: { to: item.rule!.to, when: e.target.value } })}>
              {whenChoices.map((o) => (
                <option key={o.id} value={o.id}>{o.label || 'خيار بلا نص'}</option>
              ))}
            </select>
          </label>
          <label>
            انتقل إلى
            <select className={x.input} value={item.rule.to} onChange={(e) => change({ ...item, rule: { when: item.rule!.when, to: e.target.value } })}>
              {later.map((n, i) => (
                <option key={n.id} value={n.id}>السؤال {index + i + 2}</option>
              ))}
              <option value="end">نهاية الاستبيان</option>
              {item.rule.to !== 'end' && !later.some((n) => n.id === item.rule!.to) && <option value={item.rule.to}>وجهة لم تعد لاحقة</option>}
            </select>
          </label>
          <button type="button" className={x.iconBtn} aria-label="حذف قاعدة التخطي" onClick={() => change({ ...item, rule: null })}>
            <Icon name="x" size={16} />
          </button>
          {target < 0 && <em className={x.error}>القاعدة متوقفة: اختر سؤالاً يأتي بعد هذا السؤال.</em>}
        </div>
      )}
    </li>
  );
}

/** Skip brackets drawn beside the question list; overlapping routes move 6px apart. */
function Routes({ list }: { list: Question[] }) {
  const routes = list.map((_, i) => ({ from: i, to: ruleTarget(list, i) })).filter((r) => r.to >= 0);
  return (
    <>
      {routes.map((r, k) => {
        const lane = routes.slice(0, k).filter((o) => o.to > r.from).length;
        return (
          <li key={list[r.from].id} className={x.route} aria-hidden="true" style={{ gridRow: `${r.from + 1} / ${r.to + 1}`, marginInlineStart: lane * 6 }}>
            <span>{r.to === list.length ? 'تخطٍّ للنهاية' : `تخطٍّ إلى ${r.to + 1}`}</span>
          </li>
        );
      })}
      {routes.some((r) => r.to === list.length) && (
        <li className={x.endRow} style={{ gridRow: list.length + 1 }}>النهاية</li>
      )}
    </>
  );
}

/* ───────── مشاركة ───────── */
function Share({ survey, onClose, onToggle, onOpen, onKiosk }: { survey: Survey; onClose: () => void; onToggle: () => void; onOpen: () => void; onKiosk: () => void }) {
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const link = `${location.origin}${location.pathname}#demo/istibyan/fill/${survey.id}`;
  const copy = () => {
    if (!navigator.clipboard) return setCopied('fail');
    navigator.clipboard.writeText(link).then(() => setCopied('ok'), () => setCopied('fail'));
  };
  return (
    <Modal title="مشاركة الاستبيان" onClose={onClose}>
      <div className={x.stack}>
        <label className={x.field}>
          <span>رابط التعبئة (على هذا الجهاز)</span>
          <input className={`${x.input} ${x.ltr}`} readOnly value={link} onFocus={(e) => e.target.select()} />
        </label>
        <p className={x.muted}>الرابط لا يفتح على جهاز آخر. لجمع ردود الزبائن استخدم وضع الجهاز.</p>
        <div className={x.row}>
          <button type="button" className={x.primary} onClick={copy}>
            <Icon name="copy" size={16} /> انسخ الرابط
          </button>
          <button type="button" className={x.btn} onClick={onOpen}>صفحة المشارك</button>
          <button type="button" className={x.btn} onClick={onKiosk}>وضع الجهاز</button>
        </div>
        <p role="status" className={x.muted}>{copied === 'ok' ? 'نُسخ الرابط.' : copied === 'fail' ? 'تعذّر النسخ. حدّد الرابط وانسخه يدويا.' : ''}</p>
        <button type="button" role="switch" aria-checked={survey.open} className={x.switch} onClick={onToggle}>
          <i aria-hidden="true" />
          {survey.open ? 'يستقبل الردود' : 'استقبال الردود متوقف'}
        </button>
        <button type="button" className={x.btn} onClick={onClose}>إغلاق</button>
      </div>
    </Modal>
  );
}

/* ───────── النتائج ───────── */
function Columns({ data, label }: { data: { key: string; n: number }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  return (
    <div className={x.cols} role="img" aria-label={`${label}: ${data.map((d) => `${d.key} ${d.n}`).join('، ')}`}>
      {data.map((d) => (
        <div key={d.key}>
          <b className={x.num}>{d.n}</b>
          <span><i style={{ inlineSize: `${(d.n / max) * 100}%` }} /></span>
          <small>{d.key}</small>
        </div>
      ))}
    </div>
  );
}

function Trend({ replies, period }: { replies: Reply[]; period: number }) {
  const oldest = replies.reduce((min, r) => (r.at < min ? r.at : min), todayIso());
  const span = period || Math.max(7, daysBetween(oldest, todayIso()) + 1);
  const last = span - 1;
  const days = Array.from({ length: span }, (_, i) => addDays(todayIso(), i - last));
  const counts = days.map((d) => replies.filter((r) => r.at === d).length);
  const max = Math.max(1, ...counts);
  return (
    <figure className={x.trend}>
      <figcaption>
        <span>الردود اليومية خلال <span className={x.num}>{span}</span> {span <= 10 ? 'أيام' : 'يوما'}</span>
        <span>الأعلى في يوم واحد <span className={x.num}>{Math.max(...counts)}</span></span>
      </figcaption>
      <div className={x.bars} role="img" aria-label={`عدد الردود اليومي: ${counts.join('، ')}`}>
        {counts.map((n, i) => (
          <i key={days[i]} title={`${gDate(days[i])}: ${n}`} style={{ blockSize: `${(n / max) * 100}%` }} />
        ))}
      </div>
      <div>
        <span>{gDate(days[0])}</span>
        <span>{gDate(days[last])}</span>
      </div>
    </figure>
  );
}

function TextAnswers({ values }: { values: string[] }) {
  const [term, setTerm] = useState('');
  const [all, setAll] = useState(false);
  const found = values.filter((v) => v.includes(term.trim()));
  return (
    <>
      <input className={x.input} type="search" aria-label="ابحث في الردود النصية" placeholder="ابحث في الردود" value={term} onChange={(e) => setTerm(e.target.value)} />
      {!found.length ? (
        <div className={x.blank}>
          لا رد يطابق البحث.{' '}
          <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => setTerm('')}>مسح البحث</button>
        </div>
      ) : (
        <ul className={x.quotes}>
          {(all ? found : found.slice(0, 4)).map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>
      )}
      {found.length > 4 && (
        <button type="button" className={x.linkBtn} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'عرض أقل' : `عرض الكل (${found.length})`}
        </button>
      )}
    </>
  );
}

function Result({ item, index, replies }: { item: Question; index: number; replies: Reply[] }) {
  const values = replies.map((r) => r.answers[item.id]).filter((v): v is Answer => v !== undefined);
  const nums = values.filter((v): v is number => typeof v === 'number');
  const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
  const texts = item.type === 'text' ? values.filter((v): v is string => typeof v === 'string') : [];
  const count = (f: (n: number) => boolean) => nums.filter(f).length;
  return (
    <section className={x.result}>
      <h2>
        <span className={x.qn}>{index + 1}</span>
        {item.title || 'سؤال بلا عنوان'}
      </h2>
      <p className={x.muted}><span className={x.num}>n={values.length}</span> من <span className={x.num}>{replies.length}</span></p>
      {!values.length ? (
        <div className={x.blank}>لا ردود على هذا السؤال.</div>
      ) : hasOptions(item.type) ? (
        <table className={x.report}>
          <thead>
            <tr><th>الخيار</th><th>العدد</th><th>النسبة</th><th className={x.barCol} aria-hidden="true" /></tr>
          </thead>
          <tbody>
            {item.options.map((o) => {
              const n = values.filter((v) => (Array.isArray(v) ? v.includes(o.id) : v === o.id)).length;
              return (
                <tr key={o.id}>
                  <td>{o.label}</td>
                  <td className={x.num}>{n}</td>
                  <td className={x.num}>{Math.round((n / values.length) * 100)}%</td>
                  <td className={x.barCol} aria-hidden="true"><i style={{ inlineSize: `${(n / values.length) * 100}%` }} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : item.type === 'text' ? (
        <TextAnswers values={texts} />
      ) : (
        <>
          <div className={x.summary}>
            <div>
              <strong className={x.num}>{fmt(avg, 1)}</strong>
              <span>من {item.type === 'rating' ? 5 : 10} (n={nums.length})</span>
            </div>
            {item.type === 'scale' && (
              <div>
                <strong className={x.num}>{npsOf(nums)}</strong>
                <span>مؤشر التوصية NPS (نسبة 9 و10 ناقص نسبة 0 إلى 6)</span>
              </div>
            )}
          </div>
          <Columns label={item.title} data={(item.type === 'rating' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).map((k) => ({ key: String(k), n: count((n) => n === k) }))} />
        </>
      )}
    </section>
  );
}

/* ───────── وضع الجهاز ───────── */
function Kiosk({ survey, onSubmit, onExit }: { survey: Survey; onSubmit: (a: Answers) => void; onExit: () => void }) {
  const [done, setDone] = useState(false);
  const [round, setRound] = useState(0);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const release = () => {
    if (hold.current) clearTimeout(hold.current);
    hold.current = null;
  };
  const press = () => {
    if (!hold.current) hold.current = setTimeout(onExit, 1500);
  };
  useEffect(() => release, []);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => {
      setDone(false);
      setRound((r) => r + 1);
    }, 5000);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <div className={x.kiosk}>
      <div className={x.paper}>
        <h1>{survey.title}</h1>
        {!survey.open ? (
          <Blank title="انتهى استقبال الردود" />
        ) : done ? (
          <div role="status"><Blank title="وصل ردك" /></div>
        ) : (
          <>
            <p className={x.muted}>{survey.intro}</p>
            <Form key={round} survey={survey} onSubmit={(a) => {
              onSubmit(a);
              setDone(true);
            }} />
          </>
        )}
      </div>
      <button
        type="button"
        className={x.exit}
        onPointerDown={press}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && press()}
        onKeyUp={release}
        onContextMenu={(e) => e.preventDefault()}
      >
        اضغط مطولا للخروج
      </button>
    </div>
  );
}

/* ───────── التطبيق ───────── */
const pages = ['surveys', 'build', 'results', 'fill', 'kiosk'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { surveys: 'استبياناتي', build: 'المنشئ', results: 'النتائج', fill: 'تعبئة الاستبيان', kiosk: 'وضع الجهاز' };
const navIcon: Record<'surveys' | 'build' | 'results', IconName> = { surveys: 'layers', build: 'edit', results: 'chart' };

export default function Istibyan() {
  const { page, param, go, href } = useRoute('istibyan', pages, 'surveys');
  const [surveys, setSurveys] = usePersisted<Survey[]>('istibyan:surveys-v2', seedSurveys);
  const [replies, setReplies] = usePersisted<Reply[]>('istibyan:replies-v2', seedReplies);
  const [toast, say] = useToast();
  const [activeId, setActiveId] = useState('');
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [share, setShare] = useState(false);
  const [creating, setCreating] = useState(false);
  const [doomed, setDoomed] = useState<Survey | null>(null);
  const [draft, setDraft] = useState({ title: '', template: 'blank', error: '' });
  const [undos, setUndos] = useState<{ text: string; run: () => void }[]>([]);
  const [period, setPeriod] = useState(0);
  const [openReply, setOpenReply] = useState('');
  const [allRows, setAllRows] = useState(false);
  const [doneId, setDoneId] = useState('');
  const [previewKey, setPreviewKey] = useState(0);
  const [creatingBusy, runCreate] = usePending();
  useTitle(`${pageTitle[page]} | استبيان`);

  const survey = param ? surveys.find((v) => v.id === param) : surveys[0];
  // e.code keeps the shortcut working on an Arabic keyboard layout
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (page === 'fill' || page === 'kiosk' || document.querySelector('dialog[open]')) return;
      if (page === 'build' && survey && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const i = survey.questions.findIndex((item) => item.id === activeId);
        const j = i + (e.key === 'ArrowUp' ? -1 : 1);
        if (i < 0 || j < 0 || j >= survey.questions.length) return;
        e.preventDefault();
        setSurveys((all) => all.map((v) => {
          if (v.id !== survey.id) return v;
          const questions = [...v.questions];
          [questions[i], questions[j]] = [questions[j], questions[i]];
          return { ...v, questions, updated: todayIso() };
        }));
        return;
      }
      const typing = e.target instanceof HTMLElement && !!e.target.closest('input, textarea, select, [contenteditable]');
      if (e.code === 'KeyN' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setCreating(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const navId = survey?.id ?? surveys[0]?.id;

  const patch = (id: string, fn: (v: Survey) => Survey) => setSurveys((all) => all.map((v) => (v.id === id ? { ...fn(v), updated: todayIso() } : v)));
  const setQuestions = (fn: (list: Question[]) => Question[]) => survey && patch(survey.id, (v) => ({ ...v, questions: fn(v.questions) }));
  const addQuestion = (type: QType) => {
    const item = q(uid(), type, '', type !== 'text', hasOptions(type) ? ['خيار 1', 'خيار 2'] : []);
    setQuestions((list) => [...list, item]);
    setActiveId(item.id);
  };
  const submit = (id: string, answers: Answers) => {
    const now = new Date();
    setReplies((all) => [...all, { id: uid(), survey: id, at: todayIso(), time: now.getHours() * 60 + now.getMinutes(), serial: Math.max(0, ...all.filter((r) => r.survey === id).map((r) => r.serial)) + 1, answers }]);
  };
  const pushUndo = (text: string, run: () => void) => setUndos((u) => [...u, { text, run }]);
  const removeReplies = (gone: Reply[], text: string) => {
    const ids = new Set(gone.map((r) => r.id));
    setReplies((all) => all.filter((r) => !ids.has(r.id)));
    pushUndo(text, () => setReplies((all) => [...all, ...gone]));
  };
  const removeSurveys = (gone: Survey[], text: string) => {
    const ids = new Set(gone.map((v) => v.id));
    const rows = replies.filter((r) => ids.has(r.survey));
    setSurveys((all) => all.filter((v) => !ids.has(v.id)));
    setReplies((all) => all.filter((r) => !ids.has(r.survey)));
    pushUndo(text, () => {
      setSurveys((all) => [...all, ...gone]);
      setReplies((all) => [...all, ...rows]);
    });
  };
  useStartBlank(() => {
    const gone = new Set(surveys.filter((v) => v.sample).map((v) => v.id));
    setSurveys((all) => all.filter((v) => !v.sample));
    setReplies((all) => all.filter((r) => !r.sample && !gone.has(r.survey)));
    // Earlier undo steps could bring seeded rows back
    setUndos([]);
    go('surveys');
  });
  const copySummary = (v: Survey, rows: Reply[]) => {
    const fail = () => say('تعذّر النسخ. استخدم تصدير CSV.', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(summaryText(v, rows)).then(() => say('نُسخ الملخص'), fail);
  };
  const create = (e: FormEvent) => {
    e.preventDefault();
    const title = draft.title.trim();
    if (title.length < 3) return setDraft({ ...draft, error: 'العنوان أقصر من 3 أحرف.' });
    runCreate(() => {
      const id = uid();
      const questions = draft.template === 'rating' ? [q(uid(), 'rating', 'كيف كانت تجربتك؟'), q(uid(), 'scale', 'هل تنصح بنا؟'), q(uid(), 'text', 'وش نغيّر؟', false)] : [];
      setSurveys((all) => [{ id, title, intro: '', open: true, updated: todayIso(), questions }, ...all]);
      setCreating(false);
      setDraft({ title: '', template: 'blank', error: '' });
      go('build', id);
    }, 500);
  };

  const notFound = !surveys.length ? (
    <Blank title="لا استبيانات بعد" action={<button type="button" className={x.primary} onClick={() => setCreating(true)}>استبيان جديد</button>} />
  ) : (
    <Blank title="هذا الاستبيان غير موجود" action={<Link className={x.primary} to={href('surveys')} go={() => go('surveys')}>استبياناتي</Link>} />
  );
  const elsewhere = <Blank title="الرابط لا يعمل على هذا الجهاز" hint="الاستبيان محفوظ في المتصفح الذي أنشئ فيه، أو حُذف." />;
  const respondent = page === 'fill' || page === 'kiosk';

  const nav = (cls: string) => (
    <nav className={cls} aria-label="أقسام التطبيق">
      {(['surveys', 'build', 'results'] as const).map((p) => {
        const id = p === 'surveys' ? undefined : navId;
        return (
          <Link key={p} to={href(p, id)} go={() => go(p, id)} current={page === p}>
            <Icon name={navIcon[p]} size={18} />
            {pageTitle[p]}
          </Link>
        );
      })}
    </nav>
  );

  const head = (v: Survey) => (
    <header className={x.head}>
      <div>
        <h1>{v.title || 'بلا عنوان'}</h1>
      </div>
      <div className={x.row}>
        {page === 'build' ? (
          <Link className={x.btn} to={href('results', v.id)} go={() => go('results', v.id)}><Icon name="chart" size={16} /> النتائج</Link>
        ) : (
          <Link className={x.btn} to={href('build', v.id)} go={() => go('build', v.id)}><Icon name="edit" size={16} /> تعديل</Link>
        )}
        <button type="button" className={x.primary} onClick={() => setShare(true)}><Icon name="share" size={16} /> مشاركة</button>
      </div>
    </header>
  );

  const mine = survey ? replies.filter((r) => r.survey === survey.id) : [];
  const since = period ? addDays(todayIso(), 1 - period) : '';
  const shown = mine.filter((r) => r.at >= since).sort(byTime);
  const reply = mine.find((r) => r.id === openReply);

  return (
    <div className={x.theme}>
      {!respondent && (
        <aside className={x.side}>
          <span className={x.brand}>استبيان</span>
          {nav(x.tabs)}
          <ul className={x.sideList}>
            {surveys.map((v) => (
              <li key={v.id}>
                <Link to={href('build', v.id)} go={() => go('build', v.id)} current={page !== 'surveys' && v.id === survey?.id}>{v.title || 'بلا عنوان'}</Link>
              </li>
            ))}
          </ul>
        </aside>
      )}

      <main className={x.main} key={`${page}-${param}`}>
        {page === 'surveys' && (
          <>
            <header className={x.head}>
              <div>
                <h1>استبياناتي</h1>
              </div>
              <div className={x.row}>
                <button type="button" className={x.primary} onClick={() => setCreating(true)}><Icon name="plus" size={16} /> استبيان جديد <kbd className={x.kbdOn}>N</kbd></button>
              </div>
            </header>
            {!surveys.length ? (
              notFound
            ) : (
              <table className={x.shelf}>
                <thead>
                  <tr><th>الاستبيان</th><th>الحالة</th><th>الأسئلة</th><th>الردود</th><th>آخر تعديل</th><th>إجراءات</th></tr>
                </thead>
                <tbody>
                  {surveys.map((v) => {
                    const rows = replies.filter((r) => r.survey === v.id);
                    return (
                      <tr key={v.id}>
                        <td><Link to={href('build', v.id)} go={() => go('build', v.id)}>{v.title}</Link></td>
                        <td data-label="الحالة"><span className={v.open ? x.live : x.paused}>{status(v)}</span></td>
                        <td data-label="الأسئلة"><span className={x.num}>{v.questions.length}</span></td>
                        <td data-label="الردود"><span className={x.num}>{rows.length}</span></td>
                        <td data-label="آخر تعديل">{gDate(v.updated)}</td>
                        <td>
                          <div className={x.row}>
                            <Link className={x.btn} to={href('results', v.id)} go={() => go('results', v.id)}>النتائج</Link>
                            <Link className={x.btn} to={href('kiosk', v.id)} go={() => go('kiosk', v.id)}>وضع الجهاز</Link>
                            <button type="button" className={x.iconBtn} aria-label={`حذف ${v.title}`} onClick={() => setDoomed(v)}><Icon name="trash" size={17} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>مجموع الردود</td>
                    <td colSpan={3}><span className={x.num}>{replies.filter((r) => surveys.some((v) => v.id === r.survey)).length}</span></td>
                  </tr>
                </tfoot>
              </table>
            )}
          </>
        )}

        {page === 'build' && (!survey ? notFound : (
          <>
            {head(survey)}
            <div className={`${x.seg} ${x.viewSwitch}`}>
              <button type="button" aria-pressed={view === 'edit'} onClick={() => setView('edit')}>التحرير</button>
              <button type="button" aria-pressed={view === 'preview'} onClick={() => setView('preview')}>المعاينة</button>
            </div>
            <div className={x.split}>
              <div className={`${x.builder} ${view === 'preview' ? x.hideSm : ''}`}>
                <div className={x.meta}>
                  <label className={x.field}>
                    <span>عنوان الاستبيان</span>
                    <input className={x.input} value={survey.title} onChange={(e) => patch(survey.id, (v) => ({ ...v, title: e.target.value }))} />
                    {!survey.title.trim() && <em className={x.error}>العنوان مطلوب.</em>}
                  </label>
                  <label className={x.field}>
                    <span>المقدمة</span>
                    <input className={x.input} value={survey.intro} onChange={(e) => patch(survey.id, (v) => ({ ...v, intro: e.target.value }))} />
                  </label>
                </div>
                {!survey.questions.length && <div className={x.blank}>أضف أول سؤال من الأنواع في الأسفل.</div>}
                <ol className={`${x.thread} ${survey.questions.some((_, i) => ruleTarget(survey.questions, i) >= 0) ? x.routed : ''}`}>
                  {survey.questions.map((item, i) => (
                    <Editor
                      key={item.id}
                      item={item}
                      row={i + 1}
                      index={i}
                      list={survey.questions}
                      active={activeId === item.id}
                      onFocus={() => setActiveId(item.id)}
                      change={(next) => setQuestions((list) => list.map((p) => (p.id === next.id ? next : p)))}
                      move={(dir) => setQuestions((list) => {
                        const copy = [...list];
                        [copy[i], copy[i + dir]] = [copy[i + dir], copy[i]];
                        return copy;
                      })}
                      remove={() => {
                        const id = survey.id;
                        setQuestions((list) => list.filter((p) => p.id !== item.id));
                        pushUndo('حُذف السؤال', () => patch(id, (v) => ({ ...v, questions: [...v.questions.slice(0, i), item, ...v.questions.slice(i)] })));
                      }}
                    />
                  ))}
                  <Routes list={survey.questions} />
                </ol>
                <div className={x.palette}>
                  <span>أضف سؤالاً</span>
                  <span className={x.hint}><kbd>Alt</kbd><kbd>↑</kbd><kbd>↓</kbd> لنقل السؤال</span>
                  {types.map((t) => (
                    <button type="button" key={t} onClick={() => addQuestion(t)}>
                      <Icon name={typeMeta[t].icon} size={17} />
                      {typeMeta[t].label}
                    </button>
                  ))}
                </div>
              </div>
              <aside className={`${x.preview} ${view === 'edit' ? x.hideSm : ''}`} aria-label="معاينة">
                <div className={x.previewBar}>
                  <span>معاينة</span>
                  <button type="button" className={x.linkBtn} onClick={() => setPreviewKey((k) => k + 1)}>
                    <Icon name="refresh" size={15} /> تفريغ
                  </button>
                </div>
                <div className={x.paper}>
                  <h2>{survey.title || 'بلا عنوان'}</h2>
                  <p className={x.muted}>{survey.intro}</p>
                  <Form key={`${survey.id}-${previewKey}`} survey={survey} activeId={activeId} onSubmit={() => say('معاينة: لم يُسجل الرد')} />
                </div>
              </aside>
            </div>
          </>
        ))}

        {page === 'results' && (!survey ? notFound : (
          <>
            {head(survey)}
            <div className={x.spread}>
              <p className={x.total}>الردود: <span className={x.num}>{shown.length}</span>{shown.length > 0 && `، آخرها ${gDate(shown[0].at)}`}</p>
              <div className={x.seg} role="group" aria-label="الفترة">
                {[[7, '7 أيام'], [30, '30 يوما'], [0, 'الكل']].map(([days, label]) => (
                  <button type="button" key={days} aria-pressed={period === days} onClick={() => setPeriod(Number(days))}>{label}</button>
                ))}
              </div>
              {shown.length > 0 && (
                <div className={x.row}>
                  <button type="button" className={x.primary} onClick={() => downloadCsv(survey, [...shown].reverse())}>صدّر CSV</button>
                  <button type="button" className={x.linkBtn} onClick={() => copySummary(survey, shown)}>انسخ الملخص</button>
                </div>
              )}
            </div>
            {!shown.length ? (
              <Blank title={mine.length ? 'لا ردود في هذه الفترة' : 'لا ردود بعد'} hint={mine.length ? 'اختر فترة أطول.' : 'انسخ الرابط أو افتح وضع الجهاز.'} action={<Link className={x.primary} to={href('kiosk', survey.id)} go={() => go('kiosk', survey.id)}>وضع الجهاز</Link>} />
            ) : (
              <>
                <Trend replies={shown} period={period} />
                <div className={x.results}>
                  {survey.questions.map((item, i) => (
                    <Result key={item.id} item={item} index={i} replies={shown} />
                  ))}
                </div>
                <section className={x.result}>
                  <h2>سجل الردود</h2>
                  <table className={x.report}>
                    <thead>
                      <tr><th>الرقم</th><th>التاريخ</th><th>الوقت</th><th>الرد</th></tr>
                    </thead>
                    <tbody>
                      {(allRows ? shown : shown.slice(0, 8)).map((r) => (
                        <tr key={r.id}>
                          <td className={x.num}>{serialLabel(r.serial)}</td>
                          <td>{gDate(r.at)}</td>
                          <td>{timeLabel(r.time)}</td>
                          <td><button type="button" className={x.linkBtn} aria-label={`عرض الرد ${serialLabel(r.serial)}`} onClick={() => setOpenReply(r.id)}>عرض</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {shown.length > 8 && (
                    <button type="button" className={x.linkBtn} aria-expanded={allRows} onClick={() => setAllRows(!allRows)}>{allRows ? 'عرض أقل' : `عرض الكل (${shown.length})`}</button>
                  )}
                </section>
              </>
            )}
          </>
        ))}

        {page === 'fill' && (!survey ? elsewhere : (
          <div className={x.fill}>
            <div className={x.paper}>
              <h1>{survey.title}</h1>
              {!survey.open ? (
                <Blank title="انتهى استقبال الردود" />
              ) : doneId === survey.id ? (
                <Blank title="وصل ردك" action={<button type="button" className={x.btn} onClick={() => setDoneId('')}>رد آخر</button>} />
              ) : (
                <>
                  <p className={x.muted}>{survey.intro}</p>
                  <Form survey={survey} onSubmit={(a) => {
                    submit(survey.id, a);
                    setDoneId(survey.id);
                  }} />
                </>
              )}
            </div>
          </div>
        ))}

        {page === 'kiosk' && (!survey ? elsewhere : (
          <Kiosk key={survey.id} survey={survey} onSubmit={(a) => submit(survey.id, a)} onExit={() => go('surveys')} />
        ))}
      </main>

      {!respondent && undos.length > 0 && (
        <div className={x.undo} role="status">
          <span>{undos[undos.length - 1].text}</span>
          <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => {
            undos[undos.length - 1].run();
            setUndos((u) => u.slice(0, -1));
          }}>تراجع</button>
          <button type="button" className={x.iconBtn} aria-label="إغلاق" onClick={() => setUndos([])}><Icon name="x" size={15} /></button>
        </div>
      )}
      {!respondent && nav(x.dock)}
      {reply && survey && (
        <Modal title={`الرد ${serialLabel(reply.serial)}`} onClose={() => setOpenReply('')}>
          <div className={x.stack}>
            <p className={x.muted}>{gDate(reply.at)}، {timeLabel(reply.time)}</p>
            <dl className={x.answers}>
              {survey.questions.map((item) => (
                <div key={item.id}>
                  <dt>{item.title}</dt>
                  <dd>{answerText(item, reply.answers[item.id]) || 'بلا إجابة'}</dd>
                </div>
              ))}
            </dl>
            <div className={x.row}>
              <button type="button" className={x.danger} onClick={() => {
                removeReplies([reply], `حُذف الرد ${serialLabel(reply.serial)}`);
                setOpenReply('');
              }}>حذف الرد</button>
              <button type="button" className={x.btn} onClick={() => setOpenReply('')}>إغلاق</button>
            </div>
          </div>
        </Modal>
      )}

      {share && survey && (
        <Share survey={survey} onClose={() => setShare(false)} onToggle={() => patch(survey.id, (v) => ({ ...v, open: !v.open, draft: false }))} onOpen={() => {
          setShare(false);
          go('fill', survey.id);
        }} onKiosk={() => {
          setShare(false);
          go('kiosk', survey.id);
        }} />
      )}
      {creating && (
        <Modal title="استبيان جديد" onClose={() => setCreating(false)}>
          <form className={x.stack} onSubmit={create} noValidate>
            <label className={x.field}>
              <span>العنوان</span>
              <input className={x.input} value={draft.title} aria-invalid={!!draft.error} onChange={(e) => setDraft({ ...draft, title: e.target.value, error: '' })} />
              {draft.error && <em className={x.error} role="alert">{draft.error}</em>}
            </label>
            <label className={x.field}>
              <span>نقطة البداية</span>
              <select className={x.input} value={draft.template} onChange={(e) => setDraft({ ...draft, template: e.target.value })}>
                <option value="blank">صفحة فارغة</option>
                <option value="rating">رضا العملاء (3 أسئلة)</option>
              </select>
            </label>
            <div className={x.row}>
              <button type="submit" className={x.primary} disabled={creatingBusy}>{creatingBusy ? 'جارٍ الإنشاء' : 'إنشاء'}</button>
              <button type="button" className={x.btn} onClick={() => setCreating(false)}>إلغاء</button>
            </div>
          </form>
        </Modal>
      )}
      {doomed && (
        <Modal title="حذف الاستبيان" onClose={() => setDoomed(null)}>
          <div className={x.stack}>
            <p>سيُحذف «{doomed.title}» مع ردوده.</p>
            <div className={x.row}>
              <button type="button" className={x.danger} onClick={() => {
                removeSurveys([doomed], 'حُذف الاستبيان');
                setDoomed(null);
              }}>حذف</button>
              <button type="button" className={x.btn} onClick={() => setDoomed(null)}>إلغاء</button>
            </div>
          </div>
        </Modal>
      )}
      <Toast toast={toast} />
    </div>
  );
}
