import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/700.css';
import { useState, type FormEvent } from 'react';
import { Empty, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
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
  updated: string;
  questions: Question[];
}
type Answer = string | string[] | number;
type Answers = Record<string, Answer>;
interface Reply {
  id: string;
  survey: string;
  at: string;
  mine: boolean;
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
    title: 'تجربة الزبائن في مقهى رواق النخيل',
    intro: 'دقيقتان فقط، ورأيك يصل إلى فريق الفرع مباشرة.',
    open: true,
    updated: addDays(todayIso(), -1),
    questions: [
      q('a1', 'single', 'كيف طلبت اليوم؟', true, ['داخل المقهى', 'طلب خارجي', 'من نافذة السيارة'], { when: 'a1-o3', to: 'a4' }),
      q('a2', 'rating', 'ما تقييمك لراحة الجلسة؟'),
      q('a3', 'multi', 'ما الذي أعجبك في المكان؟', false, ['الهدوء', 'الإضاءة', 'المقاعد', 'مقابس الشحن']),
      q('a4', 'scale', 'ما مدى احتمال أن تنصح صديقاً بنا؟'),
      q('a5', 'text', 'ما الشيء الواحد الذي تتمنى أن نغيّره؟', false),
    ],
  },
  {
    id: 'dawra',
    title: 'تقييم ورشة أساسيات التصوير',
    intro: 'ساعدنا على تحسين الدفعة القادمة من الورشة.',
    open: true,
    updated: addDays(todayIso(), -4),
    questions: [
      q('b1', 'rating', 'كيف تقيّم أسلوب المدرّب؟', true, [], { when: '3', to: 'b3' }),
      q('b2', 'single', 'هل كانت مدة الورشة مناسبة؟', true, ['قصيرة', 'مناسبة', 'طويلة']),
      q('b3', 'text', 'ماذا ينقص الورشة في رأيك؟', false),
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

const notes = ['القهوة ممتازة لكن الانتظار طويل وقت الذروة', 'أتمنى مقابس أكثر قرب الطاولات', 'الموظفون لطفاء جداً', 'الإضاءة خافتة للقراءة', 'مزيد من التطبيق العملي', 'مواقف السيارات ضيقة', 'وقت أطول للأسئلة', 'كل شيء مرتب، شكراً'];

function seedReplies(): Reply[] {
  const out: Reply[] = [];
  seedSurveys().forEach((survey, si) => {
    const next = rng(9137 + si * 311);
    const count = si === 0 ? 64 : 27;
    for (let n = 0; n < count; n++) {
      const answers: Answers = {};
      for (let i = 0; i < survey.questions.length; ) {
        const item = survey.questions[i];
        const r = next();
        if (item.type === 'single') answers[item.id] = item.options[Math.floor(r * r * item.options.length)].id;
        if (item.type === 'multi') answers[item.id] = item.options.filter((_, k) => next() < 0.65 - k * 0.12).map((o) => o.id);
        if (item.type === 'rating') answers[item.id] = 5 - Math.floor(r * r * 4.4);
        if (item.type === 'scale') answers[item.id] = 10 - Math.floor(r * r * 9);
        if (item.type === 'text' && r < 0.35) answers[item.id] = notes[Math.floor(next() * notes.length)];
        const t = ruleTarget(survey.questions, i);
        i = t >= 0 && matches(item, answers[item.id]) ? t : i + 1;
      }
      out.push({ id: `${survey.id}-${n}`, survey: survey.id, at: addDays(todayIso(), -Math.floor(next() * next() * 14)), mine: false, answers });
    }
  });
  return out;
}

/* ───────── التعبئة (معاينة وصفحة المشارك) ───────── */
function Field({ item, value, set }: { item: Question; value: Answer | undefined; set: (a: Answer | undefined) => void }) {
  if (item.type === 'text')
    return <textarea className={s.input} rows={3} aria-label={item.title} value={typeof value === 'string' ? value : ''} onChange={(e) => set(e.target.value || undefined)} placeholder="اكتب إجابتك" />;
  if (item.type === 'rating')
    return (
      <div className={x.stars} role="group" aria-label={item.title}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} aria-label={`${n} من 5`} aria-pressed={value === n} className={typeof value === 'number' && n <= value ? x.lit : ''} onClick={() => set(n)}>
            <Icon name="star" size={26} />
          </button>
        ))}
        {typeof value === 'number' && <span className={s.num}>{value}/5</span>}
      </div>
    );
  if (item.type === 'scale')
    return (
      <div className={x.scale} role="group" aria-label={item.title}>
        {Array.from({ length: 11 }, (_, n) => (
          <button type="button" key={n} aria-pressed={value === n} onClick={() => set(n)}>
            {n}
          </button>
        ))}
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
  if (!survey.questions.length) return <Empty icon="doc" title="لا أسئلة بعد" hint="أضف سؤالاً لتظهر المعاينة هنا." />;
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
              {bad && <em className={x.error} role="alert">أجب عن هذا السؤال قبل الإرسال.</em>}
            </li>
          );
        })}
      </ol>
      {tried && missing.length > 0 && <p className={x.error}>بقي <span className={s.num}>{missing.length}</span> من الأسئلة المطلوبة.</p>}
      <button type="submit" className={`${s.btnPrimary} ${x.send}`} disabled={pending}>
        {pending ? 'جارٍ الإرسال' : 'إرسال الإجابات'}
      </button>
    </form>
  );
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
}: {
  item: Question;
  index: number;
  list: Question[];
  active: boolean;
  onFocus: () => void;
  change: (next: Question) => void;
  move: (dir: -1 | 1) => void;
  remove: () => void;
}) {
  const later = list.slice(index + 1);
  const target = ruleTarget(list, index);
  const whenChoices: Opt[] =
    item.type === 'single' ? item.options : (item.type === 'rating' ? [1, 2, 3, 4] : [3, 5, 6, 8]).map((n) => ({ id: String(n), label: `${n} أو أقل` }));
  return (
    <li className={`${x.card} ${active ? x.cardOn : ''} ${target >= 0 ? x.branching : ''}`} onFocus={onFocus} onClick={onFocus}>
      <span className={x.node} aria-hidden="true">{index + 1}</span>
      <div className={x.cardTop}>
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
      <input className={`${s.input} ${x.qTitle}`} aria-label={`نص السؤال ${index + 1}`} value={item.title} placeholder="اكتب السؤال" onChange={(e) => change({ ...item, title: e.target.value })} />
      {!item.title.trim() && <em className={x.error}>نص السؤال فارغ.</em>}
      {hasOptions(item.type) && (
        <ul className={x.opts}>
          {item.options.map((o, i) => (
            <li key={o.id}>
              <span className={item.type === 'single' ? x.dotRound : x.dotSquare} aria-hidden="true" />
              <input
                className={s.input}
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
            <button type="button" className={`${s.btn} ${s.sm}`} disabled={item.options.length >= 8} onClick={() => change({ ...item, options: [...item.options, { id: uid(), label: `خيار ${item.options.length + 1}` }] })}>
              <Icon name="plus" size={14} /> خيار جديد
            </button>
          </li>
        </ul>
      )}
      <div className={x.cardFoot}>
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
            <select className={s.input} value={item.rule.when} onChange={(e) => change({ ...item, rule: { to: item.rule!.to, when: e.target.value } })}>
              {whenChoices.map((o) => (
                <option key={o.id} value={o.id}>{o.label || 'خيار بلا نص'}</option>
              ))}
            </select>
          </label>
          <label>
            انتقل إلى
            <select className={s.input} value={item.rule.to} onChange={(e) => change({ ...item, rule: { when: item.rule!.when, to: e.target.value } })}>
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

/* ───────── مشاركة ───────── */
function Share({ survey, onClose, onToggle, onOpen }: { survey: Survey; onClose: () => void; onToggle: () => void; onOpen: () => void }) {
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const link = `${location.origin}${location.pathname}#demo/istibyan/fill/${survey.id}`;
  const copy = () => {
    if (!navigator.clipboard) return setCopied('fail');
    navigator.clipboard.writeText(link).then(() => setCopied('ok'), () => setCopied('fail'));
  };
  return (
    <Dialog title="مشاركة الاستبيان" onClose={onClose}>
      <div className={s.stack}>
        <label className={s.field}>
          <span>رابط تجريبي يعمل في هذا المتصفح</span>
          <input className={`${s.input} ${x.ltr}`} readOnly value={link} onFocus={(e) => e.target.select()} />
        </label>
        <div className={s.row}>
          <button type="button" className={s.btnPrimary} onClick={copy}>
            <Icon name="copy" size={16} /> نسخ الرابط
          </button>
          <button type="button" className={s.btn} onClick={onOpen}>فتح صفحة المشارك</button>
        </div>
        <p role="status" className={x.muted}>{copied === 'ok' ? 'نُسخ الرابط.' : copied === 'fail' ? 'تعذّر النسخ، حدّد الرابط وانسخه يدوياً.' : ''}</p>
        <button type="button" role="switch" aria-checked={survey.open} className={x.switch} onClick={onToggle}>
          <i aria-hidden="true" />
          {survey.open ? 'يستقبل الإجابات' : 'متوقف عن استقبال الإجابات'}
        </button>
        <button type="button" className={s.btn} onClick={onClose}>إغلاق</button>
      </div>
    </Dialog>
  );
}

/* ───────── النتائج ───────── */
function Columns({ data, label }: { data: { key: string; n: number }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  return (
    <div className={x.cols} role="img" aria-label={`${label}: ${data.map((d) => `${d.key} ${d.n}`).join('، ')}`}>
      {data.map((d) => (
        <div key={d.key}>
          <b>{d.n}</b>
          <span><i style={{ transform: `scaleY(${d.n / max})` }} /></span>
          <small>{d.key}</small>
        </div>
      ))}
    </div>
  );
}

function Trend({ replies }: { replies: Reply[] }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(todayIso(), i - 13));
  const counts = days.map((d) => replies.filter((r) => r.at === d).length);
  const max = Math.max(1, ...counts);
  const pts = counts.map((n, i) => `${(i / 13) * 600},${110 - (n / max) * 96}`).join(' ');
  return (
    <figure className={x.trend}>
      <figcaption>
        <span>الإجابات خلال 14 يوماً</span>
        <span>الأعلى في يوم واحد <span className={s.num}>{Math.max(...counts)}</span></span>
      </figcaption>
      <svg viewBox="0 0 600 116" preserveAspectRatio="none" role="img" aria-label={`عدد الإجابات اليومي: ${counts.join('، ')}`}>
        <polygon points={`0,110 ${pts} 600,110`} />
        <polyline points={pts} />
      </svg>
      <div>
        <span>{gDate(days[0])}</span>
        <span>{gDate(days[13])}</span>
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
      <input className={s.input} type="search" aria-label="ابحث في الإجابات النصية" placeholder="ابحث في الإجابات" value={term} onChange={(e) => setTerm(e.target.value)} />
      {!found.length ? (
        <div className={s.empty}>
          لا إجابة تطابق بحثك.{' '}
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setTerm('')}>مسح البحث</button>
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
      <p className={x.muted}>أجاب <span className={s.num}>{values.length}</span> من <span className={s.num}>{replies.length}</span></p>
      {!values.length ? (
        <div className={s.empty}>لا إجابات على هذا السؤال بعد.</div>
      ) : hasOptions(item.type) ? (
        <ul className={x.bars}>
          {item.options.map((o) => {
            const n = values.filter((v) => (Array.isArray(v) ? v.includes(o.id) : v === o.id)).length;
            const pct = Math.round((n / values.length) * 100);
            return (
              <li key={o.id}>
                <span>{o.label}</span>
                <span><span className={s.num}>{pct}%</span> ({n})</span>
                <i aria-hidden="true"><b style={{ transform: `scaleX(${pct / 100})` }} /></i>
              </li>
            );
          })}
        </ul>
      ) : item.type === 'text' ? (
        <TextAnswers values={texts} />
      ) : (
        <>
          <div className={x.summary}>
            <div>
              <strong className={s.num}>{fmt(avg, 1)}</strong>
              <span>المتوسط من {item.type === 'rating' ? 5 : 10}</span>
            </div>
            {item.type === 'scale' && (
              <div>
                <strong className={s.num}>{Math.round(((count((n) => n >= 9) - count((n) => n <= 6)) / nums.length) * 100)}</strong>
                <span>مؤشر التوصية (نسبة 9 و10 ناقص نسبة 0 إلى 6)</span>
              </div>
            )}
          </div>
          <Columns label={item.title} data={(item.type === 'rating' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).map((k) => ({ key: String(k), n: count((n) => n === k) }))} />
        </>
      )}
    </section>
  );
}

/* ───────── التطبيق ───────── */
const pages = ['surveys', 'build', 'results', 'fill'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { surveys: 'استبياناتي', build: 'المنشئ', results: 'النتائج', fill: 'تعبئة الاستبيان' };
const navIcon: Record<'surveys' | 'build' | 'results', IconName> = { surveys: 'layers', build: 'edit', results: 'chart' };

export default function Istibyan() {
  const { page, param, go, href } = useRoute('istibyan', pages, 'surveys');
  const [surveys, setSurveys] = usePersisted<Survey[]>('istibyan:surveys', seedSurveys);
  const [replies, setReplies] = usePersisted<Reply[]>('istibyan:replies', seedReplies);
  const [toast, say] = useToast();
  const [activeId, setActiveId] = useState('');
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [share, setShare] = useState(false);
  const [creating, setCreating] = useState(false);
  const [doomed, setDoomed] = useState<Survey | null>(null);
  const [draft, setDraft] = useState({ title: '', template: 'blank', error: '' });
  const [removed, setRemoved] = useState<{ survey: string; item: Question; index: number } | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  const [doneId, setDoneId] = useState('');
  const [previewKey, setPreviewKey] = useState(0);
  const [creatingBusy, runCreate] = usePending();
  useTitle(`${pageTitle[page]} — استبيان`);

  const survey = surveys.find((v) => v.id === param);
  const navId = survey?.id ?? surveys[0]?.id;

  const patch = (id: string, fn: (v: Survey) => Survey) => setSurveys((all) => all.map((v) => (v.id === id ? { ...fn(v), updated: todayIso() } : v)));
  const setQuestions = (fn: (list: Question[]) => Question[]) => survey && patch(survey.id, (v) => ({ ...v, questions: fn(v.questions) }));
  const addQuestion = (type: QType) => {
    const item = q(uid(), type, '', type !== 'text', hasOptions(type) ? ['خيار 1', 'خيار 2'] : []);
    setQuestions((list) => [...list, item]);
    setActiveId(item.id);
  };
  const submit = (id: string, answers: Answers) => {
    setReplies((all) => [...all, { id: uid(), survey: id, at: todayIso(), mine: true, answers }]);
    say('سُجّلت الإجابة وظهرت في النتائج');
  };
  const create = (e: FormEvent) => {
    e.preventDefault();
    const title = draft.title.trim();
    if (title.length < 3) return setDraft({ ...draft, error: 'اكتب عنواناً من 3 أحرف على الأقل.' });
    runCreate(() => {
      const id = uid();
      const questions = draft.template === 'rating' ? [q(uid(), 'rating', 'كيف كانت تجربتك؟'), q(uid(), 'scale', 'ما مدى احتمال أن تنصح بنا؟'), q(uid(), 'text', 'ما الذي يمكن أن نحسّنه؟', false)] : [];
      setSurveys((all) => [{ id, title, intro: 'شاركنا رأيك.', open: true, updated: todayIso(), questions }, ...all]);
      setCreating(false);
      setDraft({ title: '', template: 'blank', error: '' });
      go('build', id);
    }, 500);
  };

  const notFound = (
    <Empty icon="search" title="هذا الاستبيان غير موجود" hint="ربما حُذف أو أن الرابط غير صحيح." action={<Link className={s.btnPrimary} to={href('surveys')} go={() => go('surveys')}>العودة إلى استبياناتي</Link>} />
  );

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
        <h1>{page === 'build' ? 'منشئ الاستبيان' : 'نتائج الاستبيان'}</h1>
        <p>{v.title}</p>
      </div>
      <div className={s.row}>
        {page === 'build' ? (
          <Link className={s.btn} to={href('results', v.id)} go={() => go('results', v.id)}><Icon name="chart" size={16} /> النتائج</Link>
        ) : (
          <Link className={s.btn} to={href('build', v.id)} go={() => go('build', v.id)}><Icon name="edit" size={16} /> تعديل</Link>
        )}
        <button type="button" className={s.btnPrimary} onClick={() => setShare(true)}><Icon name="share" size={16} /> مشاركة</button>
      </div>
    </header>
  );

  const shown = survey ? replies.filter((r) => r.survey === survey.id && (!onlyMine || r.mine)) : [];

  return (
    <div className={x.theme}>
      <div className={x.bar}>
        <span className={x.brand}><i aria-hidden="true" />استبيان</span>
        {page !== 'fill' && nav(x.tabs)}
      </div>

      <main className={x.main} key={`${page}-${param}`}>
        {page === 'surveys' && (
          <>
            <header className={x.head}>
              <div>
                <h1>استبياناتي</h1>
                <p>ابنِ الأسئلة وجرّبها بنفسك ثم تابع الإجابات.</p>
              </div>
              <button type="button" className={s.btnPrimary} onClick={() => setCreating(true)}><Icon name="plus" size={16} /> استبيان جديد</button>
            </header>
            {!surveys.length ? (
              <Empty icon="doc" title="لا استبيانات بعد" hint="ابدأ بإنشاء أول استبيان." action={<button type="button" className={s.btnPrimary} onClick={() => setCreating(true)}>استبيان جديد</button>} />
            ) : (
              <ul className={x.shelf}>
                {surveys.map((v) => (
                  <li key={v.id} className={x.sheet}>
                    <span className={v.open ? x.live : x.paused}>{v.open ? 'يستقبل الإجابات' : 'متوقف'}</span>
                    <h2><Link to={href('build', v.id)} go={() => go('build', v.id)}>{v.title}</Link></h2>
                    <div className={x.shape} role="img" aria-label={`${v.questions.length} من الأسئلة`}>
                      {v.questions.map((item) => (
                        <span key={item.id} title={typeMeta[item.type].label}><Icon name={typeMeta[item.type].icon} size={14} /></span>
                      ))}
                    </div>
                    <p className={x.muted}>
                      <span className={s.num}>{replies.filter((r) => r.survey === v.id).length}</span> إجابة، آخر تعديل {gDate(v.updated)}
                    </p>
                    <div className={s.row}>
                      <Link className={s.btn} to={href('results', v.id)} go={() => go('results', v.id)}>النتائج</Link>
                      <Link className={s.btn} to={href('fill', v.id)} go={() => go('fill', v.id)}>تعبئة</Link>
                      <button type="button" className={`${x.iconBtn} ${x.end}`} aria-label={`حذف ${v.title}`} onClick={() => setDoomed(v)}><Icon name="trash" size={17} /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {page === 'build' && (!survey ? notFound : (
          <>
            {head(survey)}
            <div className={`${s.segmented} ${x.viewSwitch}`}>
              <button type="button" aria-pressed={view === 'edit'} onClick={() => setView('edit')}>التحرير</button>
              <button type="button" aria-pressed={view === 'preview'} onClick={() => setView('preview')}>المعاينة</button>
            </div>
            <div className={x.split}>
              <div className={`${x.builder} ${view === 'preview' ? x.hideSm : ''}`}>
                <div className={x.meta}>
                  <label className={s.field}>
                    <span>عنوان الاستبيان</span>
                    <input className={s.input} value={survey.title} onChange={(e) => patch(survey.id, (v) => ({ ...v, title: e.target.value }))} />
                    {!survey.title.trim() && <em className={x.error}>العنوان مطلوب.</em>}
                  </label>
                  <label className={s.field}>
                    <span>المقدمة</span>
                    <input className={s.input} value={survey.intro} onChange={(e) => patch(survey.id, (v) => ({ ...v, intro: e.target.value }))} />
                  </label>
                </div>
                {!survey.questions.length && <div className={s.empty}>أضف أول سؤال من الأنواع في الأسفل.</div>}
                <ol className={x.thread}>
                  {survey.questions.map((item, i) => (
                    <Editor
                      key={item.id}
                      item={item}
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
                        setRemoved({ survey: survey.id, item, index: i });
                        setQuestions((list) => list.filter((p) => p.id !== item.id));
                      }}
                    />
                  ))}
                </ol>
                {removed?.survey === survey.id && (
                  <div className={x.undo} role="status">
                    <span>حُذف السؤال.</span>
                    <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => {
                      setQuestions((list) => [...list.slice(0, removed.index), removed.item, ...list.slice(removed.index)]);
                      setRemoved(null);
                    }}>تراجع</button>
                  </div>
                )}
                <div className={x.palette}>
                  <span>أضف سؤالاً</span>
                  {types.map((t) => (
                    <button type="button" key={t} onClick={() => addQuestion(t)}>
                      <Icon name={typeMeta[t].icon} size={17} />
                      {typeMeta[t].label}
                    </button>
                  ))}
                </div>
              </div>
              <aside className={`${x.preview} ${view === 'edit' ? x.hideSm : ''}`} aria-label="معاينة حية">
                <div className={x.previewBar}>
                  <span>معاينة حية، جرّب التعبئة</span>
                  <button type="button" className={x.linkBtn} onClick={() => setPreviewKey((k) => k + 1)}>
                    <Icon name="refresh" size={15} /> تفريغ
                  </button>
                </div>
                <div className={x.paper}>
                  <h2>{survey.title || 'بلا عنوان'}</h2>
                  <p className={x.muted}>{survey.intro}</p>
                  <Form key={`${survey.id}-${previewKey}`} survey={survey} activeId={activeId} onSubmit={(a) => submit(survey.id, a)} />
                </div>
              </aside>
            </div>
          </>
        ))}

        {page === 'results' && (!survey ? notFound : (
          <>
            {head(survey)}
            <div className={s.spread}>
              <p className={x.total}><strong className={s.num}>{shown.length}</strong> إجابة</p>
              <div className={s.segmented}>
                <button type="button" aria-pressed={!onlyMine} onClick={() => setOnlyMine(false)}>كل الإجابات</button>
                <button type="button" aria-pressed={onlyMine} onClick={() => setOnlyMine(true)}>من جهازي</button>
              </div>
            </div>
            {!shown.length ? (
              <Empty icon="inbox" title="لا إجابات بعد" hint="عبّئ الاستبيان بنفسك لترى الرسوم تتحدث." action={<Link className={s.btnPrimary} to={href('fill', survey.id)} go={() => go('fill', survey.id)}>تعبئة الاستبيان</Link>} />
            ) : (
              <>
                <Trend replies={shown} />
                <div className={x.results}>
                  {survey.questions.map((item, i) => (
                    <Result key={item.id} item={item} index={i} replies={shown} />
                  ))}
                </div>
              </>
            )}
          </>
        ))}

        {page === 'fill' && (!survey ? notFound : (
          <div className={x.fill}>
            <div className={x.paper}>
              <h1>{survey.title}</h1>
              {!survey.open ? (
                <Empty icon="lock" title="الاستبيان لا يستقبل إجابات الآن" hint="أعد فتحه من نافذة المشاركة." />
              ) : doneId === survey.id ? (
                <Empty icon="check" title="وصلت إجابتك، شكراً لك" action={<button type="button" className={s.btn} onClick={() => setDoneId('')}>إجابة أخرى</button>} />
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
            <div className={s.row}>
              <Link className={s.btn} to={href('build', survey.id)} go={() => go('build', survey.id)}>العودة إلى المنشئ</Link>
              <Link className={s.btn} to={href('results', survey.id)} go={() => go('results', survey.id)}>عرض النتائج</Link>
            </div>
          </div>
        ))}
      </main>

      {page !== 'fill' && nav(x.dock)}

      {share && survey && (
        <Share survey={survey} onClose={() => setShare(false)} onToggle={() => patch(survey.id, (v) => ({ ...v, open: !v.open }))} onOpen={() => {
          setShare(false);
          go('fill', survey.id);
        }} />
      )}
      {creating && (
        <Dialog title="استبيان جديد" onClose={() => setCreating(false)}>
          <form className={s.stack} onSubmit={create} noValidate>
            <label className={s.field}>
              <span>العنوان</span>
              <input className={s.input} value={draft.title} aria-invalid={!!draft.error} onChange={(e) => setDraft({ ...draft, title: e.target.value, error: '' })} />
              {draft.error && <em className={x.error} role="alert">{draft.error}</em>}
            </label>
            <label className={s.field}>
              <span>نقطة البداية</span>
              <select className={s.input} value={draft.template} onChange={(e) => setDraft({ ...draft, template: e.target.value })}>
                <option value="blank">صفحة فارغة</option>
                <option value="rating">رضا العملاء (3 أسئلة)</option>
              </select>
            </label>
            <div className={s.row}>
              <button type="submit" className={s.btnPrimary} disabled={creatingBusy}>{creatingBusy ? 'جارٍ الإنشاء' : 'إنشاء'}</button>
              <button type="button" className={s.btn} onClick={() => setCreating(false)}>إلغاء</button>
            </div>
          </form>
        </Dialog>
      )}
      {doomed && (
        <Dialog title="حذف الاستبيان" onClose={() => setDoomed(null)}>
          <div className={s.stack}>
            <p>سيُحذف «{doomed.title}» مع كل إجاباته.</p>
            <div className={s.row}>
              <button type="button" className={s.btnDanger} onClick={() => {
                setSurveys((all) => all.filter((v) => v.id !== doomed.id));
                setReplies((all) => all.filter((r) => r.survey !== doomed.id));
                setDoomed(null);
                say('حُذف الاستبيان');
              }}>حذف نهائي</button>
              <button type="button" className={s.btn} onClick={() => setDoomed(null)}>إلغاء</button>
            </div>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
