import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import x from './iltihaq.module.css';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';

const PAGES = ['programs', 'program', 'calculator', 'apply', 'status'] as const;
type Page = (typeof PAGES)[number];
type Notify = (t: string, tone?: 'ok' | 'err') => void;
const APP = 'التحاق';
const MAX_PREFS = 5;
const MAX_FILE = 5 * 1024 * 1024;

type College = 'computing' | 'engineering' | 'health' | 'business' | 'design';
const COLLEGES: Record<College, string> = {
  computing: 'الحوسبة',
  engineering: 'الهندسة',
  health: 'العلوم الصحية',
  business: 'الأعمال',
  design: 'التصميم والعمارة',
};

interface Program {
  id: string; name: string; college: College;
  cutoff: number; seats: number | null; years: number;
  about: string; careers: string[];
  requires: string[];
  code: string; minSchool: number; gender?: string; interview?: boolean;
}

const PROGRAMS: Program[] = [
  {
    id: 'cs', code: 'CS-101', minSchool: 85, gender: 'طلاب وطالبات', name: 'علوم الحاسب', college: 'computing', cutoff: 88.37, seats: 124, years: 4,
    about: '136 ساعة، تدريب صيفي 8 أسابيع، لغة الدراسة الإنجليزية.',
    careers: ['مطور برمجيات', 'مهندس نظم', 'باحث في الحوسبة'], requires: ['ثانوية عامة مسار علمي أو حاسب', 'معدل ثانوي لا يقل عن 85', 'اختبار تحديد مستوى في الرياضيات'],
  },
  {
    id: 'cyber', code: 'CYB-112', minSchool: 88, name: 'الأمن السيبراني', college: 'computing', cutoff: 90.12, seats: 58, years: 4,
    about: '134 ساعة، مختبرات شبكات وتحقيق رقمي، تدريب صيفي 8 أسابيع.',
    careers: ['محلل أمني', 'مستشار مخاطر', 'محقق رقمي'], requires: ['ثانوية عامة مسار علمي أو حاسب', 'معدل ثانوي لا يقل عن 88', 'مقابلة قصيرة'],
  },
  {
    id: 'data', code: 'DS-121', minSchool: 82, name: 'علم البيانات', college: 'computing', cutoff: 85.64, seats: 76, years: 4,
    about: '132 ساعة، مشروع تخرج مع جهة تدريبية، لغة الدراسة الإنجليزية.',
    careers: ['محلل بيانات', 'مهندس بيانات', 'أخصائي تقارير'], requires: ['ثانوية عامة', 'معدل ثانوي لا يقل عن 82'],
  },
  {
    id: 'civil', code: 'CE-201', minSchool: 80, name: 'الهندسة المدنية', college: 'engineering', cutoff: 81.79, seats: 93, years: 5,
    about: '165 ساعة، تدريب ميداني صيفي 10 أسابيع، لغة الدراسة الإنجليزية.',
    careers: ['مهندس إنشائي', 'مدير مشروع', 'مهندس طرق'], requires: ['ثانوية عامة مسار علمي', 'معدل ثانوي لا يقل عن 80'],
  },
  {
    id: 'energy', code: 'RE-207', minSchool: 78, name: 'هندسة الطاقة المتجددة', college: 'engineering', cutoff: 79.46, seats: 48, years: 5,
    about: '162 ساعة، منظومات شمسية ورياح وتخزين، تدريب صيفي 8 أسابيع.',
    careers: ['مهندس طاقة', 'مصمم منظومات شمسية', 'مستشار كفاءة'], requires: ['ثانوية عامة مسار علمي', 'معدل ثانوي لا يقل عن 78'],
  },
  {
    id: 'nursing', code: 'HLT-214', minSchool: 75, gender: 'طالبات فقط', name: 'التمريض', college: 'health', cutoff: 78.03, seats: 105, years: 4,
    about: '138 ساعة، تدريب سريري من السنة الثانية، سنة امتياز.',
    careers: ['ممرض سريري', 'منسق رعاية', 'مثقف صحي'], requires: ['ثانوية عامة مسار علمي', 'معدل ثانوي لا يقل عن 75', 'لياقة صحية مثبتة'],
  },
  {
    id: 'physio', code: 'HLT-231', minSchool: 90, interview: true, name: 'العلاج الطبيعي', college: 'health', cutoff: 92.58, seats: 36, years: 5,
    about: '170 ساعة، سنة امتياز تدريبية، لغة الدراسة الإنجليزية.',
    careers: ['أخصائي تأهيل', 'أخصائي إصابات رياضية'], requires: ['ثانوية عامة مسار علمي', 'معدل ثانوي لا يقل عن 90', 'مقابلة شخصية'],
  },
  {
    id: 'finance', code: 'FIN-301', minSchool: 74, name: 'المالية', college: 'business', cutoff: 75.91, seats: 112, years: 4,
    about: '129 ساعة، تحليل القوائم والاستثمار، تدريب تعاوني فصل واحد.',
    careers: ['محلل مالي', 'أخصائي ميزانيات', 'مدقق داخلي'], requires: ['ثانوية عامة', 'معدل ثانوي لا يقل عن 74'],
  },
  {
    id: 'mis', code: 'MIS-315', minSchool: 70, name: 'نظم المعلومات الإدارية', college: 'business', cutoff: 71.68, seats: 87, years: 4,
    about: '129 ساعة، تحليل أعمال وقواعد بيانات، تدريب تعاوني فصل واحد.',
    careers: ['محلل أعمال', 'مدير منتج', 'أخصائي أنظمة'], requires: ['ثانوية عامة', 'معدل ثانوي لا يقل عن 70'],
  },
  {
    id: 'arch', code: 'ARC-401', minSchool: 80, name: 'العمارة', college: 'design', cutoff: 84.25, seats: null, years: 5,
    about: '168 ساعة، استوديو تصميم كل فصل، تدريب صيفي 8 أسابيع.',
    careers: ['معماري', 'مصمم عمراني', 'مصمم داخلي'], requires: ['ثانوية عامة', 'معدل ثانوي لا يقل عن 80', 'ملف أعمال أو اختبار رسم'],
  },
];

const byId = (id: string) => PROGRAMS.find((p) => p.id === id);

interface Scores { school: string; qudrat: string; tahsili: string }
type ScoreKey = keyof Scores;
const SCORE_FIELDS: { key: ScoreKey; label: string; weight: number }[] = [
  { key: 'school', label: 'المعدل الثانوي', weight: 30 },
  { key: 'qudrat', label: 'اختبار القدرات', weight: 30 },
  { key: 'tahsili', label: 'الاختبار التحصيلي', weight: 40 },
];
const EMPTY_SCORES: Scores = { school: '', qudrat: '', tahsili: '' };

/** Accept Arabic-Indic and Persian digits and the Arabic decimal separator. */
const norm = (v: string) =>
  v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) % 16)).replace(/[٫,]/g, '.');

type Weights = Record<ScoreKey, string>;
const OFFICIAL: Weights = { school: '30', qudrat: '30', tahsili: '40' };
const weightError = (w: Weights) => {
  const all = SCORE_FIELDS.map((f) => Number(w[f.key]));
  if (all.some((n) => !Number.isFinite(n) || n < 0)) return 'كل وزن رقم بين 0 و100';
  const total = all.reduce((a, b) => a + b, 0);
  return Math.abs(total - 100) < 0.001 ? '' : `مجموع الأوزان ${total}، عدلها ليصبح 100`;
};

const scoreError = (v: string) => {
  if (v.trim() === '') return 'أدخل الدرجة';
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? '' : 'الدرجة رقم بين 0 و100';
};
const weighted = (sc: Scores, w: Weights = OFFICIAL): number | null =>
  weightError(w) || SCORE_FIELDS.some((f) => scoreError(sc[f.key]))
    ? null
    : Math.round(SCORE_FIELDS.reduce((sum, f) => sum + Number(sc[f.key]) * Number(w[f.key]), 0)) / 100;
const schoolOf = (sc: Scores) => (scoreError(sc.school) ? null : Number(sc.school));

/** Tahsili score needed to reach a cutoff with the given weights. */
const neededTahsili = (p: Program, sc: Scores, w: Weights) => {
  const school = schoolOf(sc);
  if (school !== null && school < p.minSchool) return 'لا تستوفي شرط المعدل';
  if (school === null || scoreError(sc.qudrat) || weightError(w) || !Number(w.tahsili)) return '';
  const rest = (school * Number(w.school) + Number(sc.qudrat) * Number(w.qudrat)) / 100;
  const need = Math.ceil(((p.cutoff - rest) / (Number(w.tahsili) / 100)) * 10 - 1e-6) / 10;
  return need > 100 ? 'غير ممكن' : `تحتاج في التحصيلي: ${fmt(Math.max(0, need), 1)}`;
};

type Chance = 'high' | 'close' | 'low' | 'min';
const chanceOf = (score: number, school: number | null, p: Program): Chance =>
  school !== null && school < p.minSchool ? 'min' : score >= p.cutoff ? 'high' : score >= p.cutoff - 3 ? 'close' : 'low';
const DOCS = [
  { id: 'id', label: 'الهوية الوطنية', hint: 'صورة واضحة للوجهين' },
  { id: 'cert', label: 'شهادة الثانوية', hint: 'مع كشف الدرجات' },
  { id: 'tests', label: 'نتيجة اختباري القدرات والتحصيلي', hint: 'أحدث نتيجة' },
  { id: 'photo', label: 'صورة شخصية', hint: 'خلفية فاتحة' },
];

interface Draft {
  name: string; nid: string; mobile: string;
  city: string; docs: Record<string, string>; step: number;
}
const EMPTY_DRAFT: Draft = { name: '', nid: '', mobile: '', city: '', docs: {}, step: 0 };
const CITIES = ['الرياض', 'جدة', 'الدمام', 'أبها', 'تبوك', 'بريدة', 'حائل', 'المدينة المنورة'];

interface Application {
  ref: string; date: string; applicant: Draft;
  score: number; school: number; prefs: string[]; stage: number;
  declined: string[]; accepted: string;
}

const STAGES = [
  { title: 'استلام الطلب', text: 'وصل طلبك وحُفظ برقم مرجعي.' },
  { title: 'تدقيق المستندات', text: 'تراجع لجنة القبول المرفقات.' },
  { title: 'المفاضلة', text: 'تُرتب الطلبات حسب النسبة الموزونة والرغبات.' },
  { title: 'إعلان العرض', text: 'يصلك عرض على أعلى رغبة تستوفي شروطها.' },
];
const STEPS = ['بياناتك', 'الدرجات', 'المستندات', 'الرغبات', 'المراجعة'];

const offerFor = (a: Application) =>
  a.prefs.map(byId).find((p): p is Program => !!p && a.score >= p.cutoff && a.school >= p.minSchool && !a.declined.includes(p.id));

/* ───────── shared pieces ───────── */

function Ribbon({ steps, current, onPick, label }: { steps: string[]; current: number; onPick: (i: number) => void; label: string }) {
  return (
    <nav className={x.ribbon} aria-label={label}>
      <p>الخطوة <span className={s.num}>{current + 1}</span> من <span className={s.num}>{steps.length}</span></p>
      <ol>
        {steps.map((t, i) => (
          <li key={t} aria-current={i === current ? 'step' : undefined} className={i < current ? x.stepDone : undefined}>
            {i < current ? (
              <button type="button" onClick={() => onPick(i)} aria-label={`العودة إلى خطوة ${t}`}>{t}</button>
            ) : (
              <span>{t}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function copyShare(score: number | null, prefs: string[], closes: string, notify: Notify) {
  const lines = [
    `${APP}، جامعة روافد`,
    score === null ? '' : `النسبة الموزونة: ${fmt(score, 2)}`,
    prefs.length ? 'الرغبات بالترتيب:' : '',
    ...prefs.map(byId).flatMap((p, i) => (p ? [`${i + 1}. ${p.code} ${p.name}، الحد الأدنى ${fmt(p.cutoff, 2)}`] : [])),
    `آخر موعد للتقديم: ${gDate(closes)}`,
  ].filter(Boolean);
  const fail = () => notify('تعذر النسخ، اسمح للمتصفح بالوصول إلى الحافظة', 'err');
  if (!navigator.clipboard) return fail();
  navigator.clipboard.writeText(lines.join('\n')).then(() => notify('نُسخ الملخص، الصقه في واتساب'), fail);
}

function ChanceChip({ score, school, program }: { score: number; school: number | null; program: Program }) {
  const c = chanceOf(score, school, program);
  return (
    <span className={`${x.chip} ${x[c]}`}>
      {c === 'min' ? 'لا تستوفي شرط المعدل' : c === 'high' ? `أعلى من الحد بـ ${fmt(score - program.cutoff, 2)}` : `ينقصك ${fmt(program.cutoff - score, 2)}`}
    </span>
  );
}

function ScoreInputs({ scores, onChange, showErrors }: { scores: Scores; onChange: (s: Scores) => void; showErrors: boolean }) {
  return (
    <div className={x.scoreInputs}>
      {SCORE_FIELDS.map((f) => {
        const err = showErrors || scores[f.key] !== '' ? scoreError(scores[f.key]) : '';
        return (
          <label key={f.key} className={x.field}>
            <span>{f.label}</span>
            <input
              className={`${x.input} ${s.num}`}
              inputMode="decimal"
              value={scores[f.key]}
              aria-invalid={!!err}
              placeholder="من 100"
              onChange={(e) => onChange({ ...scores, [f.key]: norm(e.target.value) })}
            />
            {err && <em className={x.error} role="alert">{err}</em>}
          </label>
        );
      })}
    </div>
  );
}

function PrefList({ prefs, onChange, score, school }: { prefs: string[]; onChange: (p: string[]) => void; score: number | null; school: number | null }) {
  const [drag, setDrag] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const latest = useRef(prefs);
  latest.current = prefs;
  const change = useRef(onChange);
  change.current = onChange;

  const move = (from: number, to: number) => {
    if (to < 0 || to >= latest.current.length || from === to) return;
    const next = [...latest.current];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    latest.current = next;
    change.current(next);
  };
  const moveRef = useRef(move);
  moveRef.current = move;

  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      const rows = [...(list.current?.querySelectorAll('li') ?? [])];
      const to = rows.findIndex((li) => {
        const r = li.getBoundingClientRect();
        return e.clientY >= r.top && e.clientY <= r.bottom;
      });
      if (to >= 0) moveRef.current(latest.current.indexOf(drag), to);
    };
    const end = () => setDrag(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [drag]);

  return (
    <ol className={x.prefs} ref={list}>
      {prefs.map((id, i) => {
        const p = byId(id);
        if (!p) return null;
        return (
          <li key={id} className={`${x.pref} ${drag === id ? x.dragging : ''}`}>
            <span
              className={x.handle}
              aria-hidden="true"
              onPointerDown={(e) => { e.preventDefault(); setDrag(id); }}
            >
              <span /><span /><span />
            </span>
            <span className={`${x.rank} ${s.num}`}>{i + 1}</span>
            <span className={x.prefName}>
              <strong>{p.name}</strong>
              {score !== null && <ChanceChip score={score} school={school} program={p} />}
            </span>
            <span className={x.prefActions}>
              <button type="button" className={x.iconBtn} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`رفع ${p.name}`}>
                <Icon name="chevD" size={18} className={x.up} />
              </button>
              <button type="button" className={x.iconBtn} disabled={i === prefs.length - 1} onClick={() => move(i, i + 1)} aria-label={`خفض ${p.name}`}>
                <Icon name="chevD" size={18} />
              </button>
              <button type="button" className={x.iconBtn} onClick={() => onChange(prefs.filter((v) => v !== id))} aria-label={`إزالة ${p.name}`}>
                <Icon name="x" size={18} />
              </button>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function EmptyBox({ title, page, children }: { title: string; page?: boolean; children?: ReactNode }) {
  const Title = page ? 'h1' : 'strong';
  return (
    <div className={x.emptyBox}>
      <Title>{title}</Title>
      {children}
    </div>
  );
}

/* ───────── app ───────── */

export default function Iltihaq() {
  const { page, param, go, href } = useRoute<Page>('iltihaq', PAGES, 'programs');
  const [scores, setScores] = usePersisted<Scores>('iltihaq:scores', EMPTY_SCORES);
  const [prefs, setPrefs] = usePersisted<string[]>('iltihaq:prefs', []);
  const [draft, setDraft] = usePersisted<Draft>('iltihaq:draft', EMPTY_DRAFT);
  const [app, setApp] = usePersisted<Application | null>('iltihaq:application', null);
  const [weights, setWeights] = usePersisted<Weights>('iltihaq:weights', OFFICIAL);
  const [closes, setCloses] = usePersisted<string>('iltihaq:closes', () => addDays(todayIso(), 18));
  const [tools, setTools] = useState(false);
  // usePersisted skips the initial value, so the first closing date is stored here
  useEffect(() => {
    try {
      localStorage.setItem('pf-demo:iltihaq:closes', JSON.stringify(closes));
    } catch {
      /* storage unavailable: the date lasts for this session */
    }
  }, [closes]);
  const closed = todayIso() > closes;
  const daysLeft = daysBetween(todayIso(), closes);
  const school = schoolOf(scores);
  const [toast, show] = useToast();
  const score = weighted(scores);

  const current = page === 'program' ? byId(param) : undefined;
  const titles: Record<Page, string> = {
    programs: 'البرامج', program: current?.name ?? 'برنامج غير موجود', calculator: 'حاسبة النسبة', apply: 'طلب الالتحاق', status: 'متابعة الطلب',
  };
  useTitle(`${titles[page]} | ${APP}`);

  const togglePref = (id: string) => {
    if (app) {
      show(app.accepted ? 'ألغ القبول ثم اسحب الطلب لتعديل الرغبات' : 'اسحب الطلب أولاً لتعديل الرغبات', 'err');
    } else if (prefs.includes(id)) {
      setPrefs(prefs.filter((v) => v !== id));
      show('أزيل البرنامج من رغباتك');
    } else if (prefs.length >= MAX_PREFS) {
      show('الحد الأقصى خمس رغبات، أزل واحدة أولاً', 'err');
    } else {
      setPrefs([...prefs, id]);
      show('أضيف البرنامج إلى رغباتك');
    }
  };

  const nav: { id: Page; label: string }[] = [
    { id: 'programs', label: 'البرامج' },
    { id: 'calculator', label: 'الحاسبة' },
    { id: 'apply', label: 'التقديم' },
    { id: 'status', label: 'طلبي' },
  ];
  const active: Page = page === 'program' ? 'programs' : page;
  const shared = { score, school, prefs, togglePref, href, go, closes, applied: !!app, notify: show };
  const sampleDocs = () => Object.fromEntries(DOCS.map((d) => [d.id, draft.docs[d.id] || `${d.id}.pdf`]));

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <Link to={href('programs')} go={() => go('programs')} className={x.brand}>
          التحاق
        </Link>
        <nav className={x.nav} aria-label="أقسام البوابة">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id} className={x.navLink}>
              <span>{n.label}</span>
              {n.id === 'apply' && prefs.length > 0 && !app && <span className={`${x.count} ${s.num}`}>{prefs.length}</span>}
            </Link>
          ))}
        </nav>
      </header>

      {!(page === 'status' && app) && (
      <main className={x.main} key={`${page}-${param}`}>
        {page === 'programs' && (
          <>
            <h1>البرامج</h1>
            <div className={x.strip}>
              <p>
                القبول للعام 1448هـ، الفصل الأول.{' '}
                {closed
                  ? `أغلق التقديم ${gDate(closes)}.`
                  : `يغلق التقديم ${gDate(closes)}، ${daysLeft === 0 ? 'اليوم آخر يوم' : `باقي ${arCount(daysLeft, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}`}.`}
              </p>
              {(app || !closed) && (
                <Link to={href(app ? 'status' : 'apply')} go={() => go(app ? 'status' : 'apply')} className={x.btnPrimary}>
                  {app ? 'متابعة الطلب' : 'تقديم طلب'}
                </Link>
              )}
            </div>
            <Programs {...shared} />
          </>
        )}
        {page === 'program' &&
          (current ? (
            <ProgramPage program={current} {...shared} />
          ) : (
            <EmptyBox page title="لا يوجد برنامج بهذا الرمز">
              <Link to={href('programs')} go={() => go('programs')} className={x.btnPrimary}>العودة إلى البرامج</Link>
            </EmptyBox>
          ))}
        {page === 'calculator' && <Calculator scores={scores} setScores={setScores} weights={weights} setWeights={setWeights} {...shared} />}
        {page === 'apply' &&
          (app ? (
            <EmptyBox page title="قدمت طلبك بالفعل">
              <p>رقم الطلب <span className={s.num}>{app.ref}</span>. تابع مراحله من صفحة طلبي.</p>
              <Link to={href('status')} go={() => go('status')} className={x.btnPrimary}>متابعة الطلب</Link>
            </EmptyBox>
          ) : (
            <Wizard
              draft={draft}
              setDraft={setDraft}
              scores={scores}
              setScores={setScores}
              prefs={prefs}
              setPrefs={setPrefs}
              score={score}
              closes={closes}
              notify={show}
              href={href}
              go={go}
              onSubmit={(a) => {
                setApp(a);
                setDraft(EMPTY_DRAFT);
                show('أُرسل طلبك');
                go('status');
              }}
            />
          ))}
        {page === 'status' && (
          <EmptyBox page title="لم تقدم طلباً بعد">
            <p>{closed ? `أغلق التقديم ${gDate(closes)}.` : `أكمل خطوات التقديم الخمس قبل ${gDate(closes)}.`}</p>
            {!closed && <Link to={href('apply')} go={() => go('apply')} className={x.btnPrimary}>بدء الطلب</Link>}
          </EmptyBox>
        )}
      </main>
      )}

      {page === 'status' && app && (
        <Status
          app={app}
          setApp={setApp}
          notify={show}
          closes={closes}
          onWithdraw={() => {
            setPrefs(app.prefs);
            setDraft({ ...app.applicant, step: STEPS.length - 1 });
            setApp(null);
            show('سُحب الطلب، وبقيت بياناتك ومستنداتك ورغباتك');
          }}
        />
      )}

      <footer className={x.footer}>
        <p>جامعة روافد افتراضية</p>
        <button type="button" className={x.toolsLink} onClick={() => setTools(true)}>أدوات العرض</button>
      </footer>
      {tools && (
        <Dialog title="أدوات العرض" onClose={() => setTools(false)}>
          <div className={x.tools}>
            <button type="button" className={x.btn} onClick={() => { setScores({ school: '93.6', qudrat: '81', tahsili: '84' }); show('عُبئت الدرجات'); }}>تعبئة درجات</button>
            <button type="button" className={x.btn} disabled={!!app} onClick={() => { setDraft({ ...draft, docs: sampleDocs() }); show('أُرفقت الملفات'); }}>إرفاق ملفات</button>
            <button type="button" className={x.btn} disabled={!app || app.stage >= STAGES.length - 1} onClick={() => { if (app) setApp({ ...app, stage: app.stage + 1 }); show('انتقل الطلب إلى المرحلة التالية'); }}>تقديم مرحلة الطلب</button>
            <button type="button" className={x.btn} onClick={() => { setCloses(addDays(todayIso(), 18)); show('مُدد موعد التقديم 18 يوماً'); }}>تمديد موعد التقديم</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}

interface Shared {
  score: number | null;
  school: number | null;
  closes: string;
  applied: boolean;
  notify: Notify;
  prefs: string[];
  togglePref: (id: string) => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

/* ───────── programs ───────── */

function AddButton({ program: p, on, disabled, onClick }: { program: Program; on: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`${x.add} ${on ? x.added : ''}`} aria-pressed={on} aria-label={`${on ? 'إزالة' : 'إضافة'} ${p.name}`} disabled={disabled} onClick={onClick}>
      <Icon name={on ? 'check' : 'plus'} size={20} />
    </button>
  );
}

const yearsText = (n: number) => arCount(n, 'سنة', 'سنتان', 'سنوات', 'سنة');
const seatsText = (n: number | null) => (n === null ? 'لم تُعلن المقاعد' : arCount(n, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعداً'));

function Programs({ score, school, prefs, togglePref, href, go, applied }: Shared) {
  const [query, setQuery] = useState('');
  const [college, setCollege] = useState<College | 'all'>('all');
  const [fitOnly, setFitOnly] = useState(false);
  const q = query.trim().toLowerCase();
  const fit = fitOnly && score !== null;
  const list = PROGRAMS.filter(
    (p) =>
      (college === 'all' || p.college === college) &&
      (!q || `${p.code} ${p.name} ${COLLEGES[p.college]} ${p.careers.join(' ')}`.toLowerCase().includes(q)) &&
      (!fit || chanceOf(score, school, p) === 'high'),
  ).sort((a, b) => b.cutoff - a.cutoff);
  const clear = () => { setQuery(''); setCollege('all'); setFitOnly(false); };

  const row = (p: Program) => (
    <li key={p.id} className={x.row}>
      <div className={x.rowText}>
        <Link to={href('program', p.id)} go={() => go('program', p.id)} className={x.pName}>{p.name}</Link>
        <span className={x.meta}>
          <bdi>{p.code}</bdi>، {yearsText(p.years)}، {seatsText(p.seats)}، المعدل {p.minSchool} فأعلى{p.interview ? '، مقابلة' : ''}{p.gender ? `، ${p.gender}` : ''}
        </span>
        {score !== null && <ChanceChip score={score} school={school} program={p} />}
      </div>
      <span className={`${x.cut} ${s.num}`} aria-label={`الحد الأدنى ${fmt(p.cutoff, 2)}`}>{fmt(p.cutoff, 2)}</span>
      <AddButton program={p} on={prefs.includes(p.id)} disabled={applied} onClick={() => togglePref(p.id)} />
    </li>
  );

  const rows = () => {
    const items = list.map(row);
    if (score !== null) {
      const at = list.findIndex((p) => p.cutoff <= score);
      items.splice(at < 0 ? items.length : at, 0, (
        <li key="you" className={x.cutLine}>نسبتك <span className={s.num}>{fmt(score, 2)}</span></li>
      ));
    }
    return items;
  };

  return (
    <>
      <section className={x.filters} aria-label="تصفية البرامج">
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="البرنامج أو رمزه أو المهنة" aria-label="بحث في البرامج" />
        </label>
        <select className={`${x.input} ${x.collegeSelect}`} value={college} onChange={(e) => setCollege(e.target.value as College | 'all')} aria-label="الكلية">
          <option value="all">كل الكليات</option>
          {(Object.keys(COLLEGES) as College[]).map((c) => <option key={c} value={c}>{COLLEGES[c]}</option>)}
        </select>
        <label className={x.check}>
          <input type="checkbox" checked={fit} disabled={score === null} onChange={(e) => setFitOnly(e.target.checked)} />
          ما ضمن نسبتي
        </label>
      </section>
      {score === null && (
        <p className={x.muted}>
          <Link to={href('calculator')} go={() => go('calculator')} className={x.textLink}>احسب نسبتك</Link> لترتيب البرامج حول حدها.
        </p>
      )}

      {list.length === 0 ? (
        <EmptyBox title="لا توجد برامج مطابقة">
          <button type="button" className={x.btn} onClick={clear}>مسح البحث والتصفية</button>
        </EmptyBox>
      ) : score !== null ? (
        <ul className={x.list}>{rows()}</ul>
      ) : (
        (Object.keys(COLLEGES) as College[]).map((c) => {
          const group = list.filter((p) => p.college === c);
          return group.length === 0 ? null : (
            <section key={c} className={x.group}>
              <h2>كلية {COLLEGES[c]}</h2>
              <ul className={x.list}>{group.map(row)}</ul>
            </section>
          );
        })
      )}
    </>
  );
}

function ProgramPage({ program: p, score, school, closes, applied, prefs, togglePref, href, go }: Shared & { program: Program }) {
  const on = prefs.includes(p.id);
  return (
    <>
      <Link to={href('programs')} go={() => go('programs')} className={x.back}>
        <Icon name="arrowR" size={16} />
        كل البرامج
      </Link>
      <header className={x.pageHead}>
        <h1>{p.name}</h1>
        <p><bdi>{p.code}</bdi>، كلية {COLLEGES[p.college]}{p.gender ? `، ${p.gender}` : ''}</p>
        <p>{p.about}</p>
      </header>
      <section className={x.group}>
        <h2>القبول</h2>
        <dl className={x.facts}>
          <div><dt>نسبتك</dt><dd>{score === null ? <Link to={href('calculator')} go={() => go('calculator')} className={x.textLink}>احسبها</Link> : <span className={s.num}>{fmt(score, 2)}</span>}</dd></div>
          <div><dt>حد العام السابق</dt><dd className={s.num}>{fmt(p.cutoff, 2)}</dd></div>
          <div><dt>الفرق</dt><dd>{score === null ? '--' : <ChanceChip score={score} school={school} program={p} />}</dd></div>
          <div><dt>المدة</dt><dd>{yearsText(p.years)}</dd></div>
          <div><dt>المقاعد</dt><dd>{p.seats === null ? 'لم تُعلن المقاعد' : <span className={s.num}>{p.seats}</span>}</dd></div>
        </dl>
      </section>
      <section className={x.group}>
        <h2>متطلبات القبول</h2>
        <ul className={x.reqs}>
          {p.requires.map((r) => <li key={r}>{r}</li>)}
          {p.interview && <li>موعد المقابلة {gDate(addDays(closes, 10))}</li>}
        </ul>
      </section>
      <section className={x.group}>
        <h2>مجالات العمل</h2>
        <p>{p.careers.join('، ')}</p>
      </section>
      <button type="button" className={on ? x.btn : x.btnPrimary} disabled={applied} onClick={() => togglePref(p.id)}>
        {on ? 'إزالة من الرغبات' : 'إضافة إلى الرغبات'}
      </button>
      {applied && <p className={x.muted}>قُدم طلبك. لتعديل الرغبات اسحبه من صفحة طلبي.</p>}
    </>
  );
}

/* ───────── calculator ───────── */

interface CalcProps extends Shared {
  scores: Scores;
  setScores: (s: Scores) => void;
  weights: Weights;
  setWeights: (w: Weights) => void;
}

function Calculator({ scores, setScores, weights, setWeights, school, closes, applied, notify, prefs, togglePref, href, go }: CalcProps) {
  const score = weighted(scores, weights);
  const wErr = weightError(weights);
  const official = SCORE_FIELDS.every((f) => Number(weights[f.key]) === f.weight);
  const partOf = (k: ScoreKey) => (wErr || scoreError(scores[k]) ? null : (Number(scores[k]) * Number(weights[k])) / 100);
  const list = [...PROGRAMS].sort((a, b) => b.cutoff - a.cutoff);
  return (
    <>
      <header className={x.pageHead}>
        <h1>حاسبة النسبة الموزونة</h1>
        <p>يُحسب طلبك في روافد بالأوزان 30 و30 و40.</p>
      </header>
      <div className={x.calc}>
        {SCORE_FIELDS.map((f) => {
          const err = scores[f.key] !== '' ? scoreError(scores[f.key]) : '';
          const part = partOf(f.key);
          return (
            <div key={f.key} className={x.calcRow}>
              <div className={x.calcLabel}>
                <label htmlFor={`sc-${f.key}`}>{f.label}</label>
                <label className={x.weight}>
                  الوزن %
                  <input className={`${x.input} ${s.num}`} inputMode="decimal" aria-label={`وزن ${f.label}`} value={weights[f.key]} aria-invalid={!!wErr} onChange={(e) => setWeights({ ...weights, [f.key]: norm(e.target.value) })} />
                </label>
              </div>
              <input id={`sc-${f.key}`} className={`${x.input} ${x.scoreBox} ${s.num}`} inputMode="decimal" placeholder="من 100" value={scores[f.key]} aria-invalid={!!err} onChange={(e) => setScores({ ...scores, [f.key]: norm(e.target.value) })} />
              <span className={`${x.part} ${s.num}`}>{part === null ? '--' : fmt(part, 2)}</span>
              {err && <em className={x.error} role="alert">{err}</em>}
            </div>
          );
        })}
        <div className={x.calcTotal} aria-live="polite">
          <span>النسبة الموزونة</span>
          <b className={s.num}>{score === null ? '--' : fmt(score, 2)}</b>
        </div>
      </div>
      {wErr && <p className={x.error} role="alert">{wErr}</p>}
      <div className={x.actions}>
        <button type="button" className={x.btn} disabled={official} onClick={() => setWeights(OFFICIAL)}>استعادة 30 / 30 / 40</button>
        <button type="button" className={x.btn} disabled={Object.values(scores).every((v) => v === '')} onClick={() => setScores(EMPTY_SCORES)}>مسح الدرجات</button>
        <button type="button" className={x.btn} disabled={score === null} onClick={() => copyShare(score, prefs, closes, notify)}>نسخ للواتساب</button>
      </div>
      <section className={x.group}>
        <h2>المطلوب لكل برنامج</h2>
        {(school === null || scoreError(scores.qudrat) !== '') && <p className={x.muted}>أدخل المعدل الثانوي والقدرات ليظهر التحصيلي المطلوب.</p>}
        <ul className={x.list}>
          {list.map((p) => (
            <li key={p.id} className={x.row}>
              <div className={x.rowText}>
                <Link to={href('program', p.id)} go={() => go('program', p.id)} className={x.pName}>{p.name}</Link>
                <span className={x.meta}>{neededTahsili(p, scores, weights)}</span>
                {score !== null && <ChanceChip score={score} school={school} program={p} />}
              </div>
              <span className={`${x.cut} ${s.num}`} aria-label={`الحد الأدنى ${fmt(p.cutoff, 2)}`}>{fmt(p.cutoff, 2)}</span>
              <AddButton program={p} on={prefs.includes(p.id)} disabled={applied} onClick={() => togglePref(p.id)} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/* ───────── wizard ───────── */

interface WizardProps {
  draft: Draft;
  setDraft: (d: Draft) => void;
  scores: Scores;
  setScores: (s: Scores) => void;
  prefs: string[];
  setPrefs: (p: string[]) => void;
  score: number | null;
  closes: string;
  notify: Notify;
  href: Shared['href'];
  go: Shared['go'];
  onSubmit: (a: Application) => void;
}

function stepErrors(step: number, d: Draft, score: number | null, prefs: string[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (step === 0) {
    if (d.name.trim().split(/\s+/).length < 3) e.name = 'اكتب الاسم الأول واسم الأب والعائلة';
    if (!/^[12]\d{9}$/.test(d.nid)) e.nid = 'رقم الهوية 10 أرقام يبدأ بـ1 أو 2';
    if (!/^05\d{8}$/.test(d.mobile)) e.mobile = 'رقم الجوال 10 أرقام يبدأ بـ05';
    if (!d.city) e.city = 'اختر المدينة';
  }
  if (step === 1 && score === null) e.scores = 'أكمل الدرجات الثلاث';
  if (step === 2 && DOCS.some((doc) => !d.docs[doc.id])) e.docs = 'أرفق المستندات الأربعة للمتابعة';
  if (step === 3 && prefs.length === 0) e.prefs = 'أضف رغبة واحدة على الأقل';
  return e;
}

function Wizard({ draft, setDraft, scores, setScores, prefs, setPrefs, score, closes, notify, href, go, onSubmit }: WizardProps) {
  const closed = todayIso() > closes;
  const school = schoolOf(scores);
  const [tried, setTried] = useState(false);
  const [agree, setAgree] = useState(false);
  const [fileErr, setFileErr] = useState('');
  const [pending, run] = usePending();
  const step = draft.step;
  const errors = stepErrors(step, draft, score, prefs);
  const shown = tried ? errors : {};
  const attached = DOCS.filter((d) => draft.docs[d.id]).length;

  const setStep = (n: number) => {
    setTried(false);
    setDraft({ ...draft, step: n });
    document.querySelectorAll('[data-demo-scroll]').forEach((el) => el.scrollTo({ top: 0 }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (Object.keys(errors).length) {
      setTried(true);
      return;
    }
    if (step === STEPS.length - 1 && closed) return;
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      return;
    }
    const broken = [0, 1, 2, 3].find((i) => Object.keys(stepErrors(i, draft, score, prefs)).length);
    if (broken !== undefined) {
      setDraft({ ...draft, step: broken });
      setTried(true);
      return;
    }
    if (!agree) {
      setTried(true);
      return;
    }
    run(() =>
      onSubmit({
        ref: `RW-1448-${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
        date: todayIso(),
        applicant: { ...draft, name: draft.name.trim() },
        score: score ?? 0,
        school: school ?? 0,
        prefs,
        stage: 0,
        declined: [],
        accepted: '',
      }),
    );
  };

  const pickFile = (id: string, e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) return setFileErr('الملف يجب أن يكون PDF أو صورة JPG أو PNG');
    if (f.size > MAX_FILE) return setFileErr('حجم الملف أكبر من 5 ميجابايت');
    setFileErr('');
    setDraft({ ...draft, docs: { ...draft.docs, [id]: f.name } });
  };

  const textField = (key: 'name' | 'nid' | 'mobile', label: string, placeholder: string, numeric: boolean) => (
    <label className={x.field}>
      <span>{label}</span>
      <input
        className={x.input}
        value={draft[key]}
        inputMode={numeric ? 'numeric' : 'text'}
        dir={numeric ? 'ltr' : undefined}
        maxLength={numeric ? 10 : 60}
        placeholder={placeholder}
        aria-invalid={!!shown[key]}
        onChange={(e) => setDraft({ ...draft, [key]: numeric ? norm(e.target.value).replace(/\D/g, '') : e.target.value })}
      />
      {shown[key] && <em className={x.error} role="alert">{shown[key]}</em>}
    </label>
  );

  return (
    <>
      <header className={x.pageHead}>
        <h1>طلب الالتحاق</h1>
        <p>تُحفظ مسودتك تلقائياً في هذا المتصفح.</p>
      </header>
      <Ribbon label="خطوات الطلب" steps={STEPS} current={step} onPick={setStep} />

      <form className={x.form} onSubmit={submit} noValidate>
        <h2>{STEPS[step]}</h2>
        {step === 0 && (
          <div className={x.formGrid}>
            {textField('name', 'الاسم الثلاثي', 'سارة محمد العتيبي', false)}
            {textField('nid', 'رقم الهوية', '10XXXXXXXX', true)}
            {textField('mobile', 'رقم الجوال', '05XXXXXXXX', true)}
            <label className={x.field}>
              <span>مدينة الإقامة</span>
              <select className={x.input} value={draft.city} aria-invalid={!!shown.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })}>
                <option value="">اختر</option>
                {CITIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              {shown.city && <em className={x.error} role="alert">{shown.city}</em>}
            </label>
          </div>
        )}

        {step === 1 && (
          <>
            <ScoreInputs scores={scores} onChange={setScores} showErrors={tried} />
            <p className={x.scoreLine}>النسبة الموزونة <b className={s.num}>{score === null ? '--' : fmt(score, 2)}</b></p>
          </>
        )}

        {step === 2 && (
          <>
            <p className={x.muted}>
              {attached === DOCS.length ? 'اكتملت المستندات.' : `تبقى ${arCount(DOCS.length - attached, 'مستند واحد', 'مستندان', 'مستندات', 'مستنداً')}.`} يُحفظ اسم الملف فقط ولا يُرفع.
            </p>
            <ul className={x.docs}>
              {DOCS.map((d) => {
                const file = draft.docs[d.id];
                return (
                  <li key={d.id} className={file ? x.docDone : ''}>
                    <span className={x.docMark} aria-hidden="true"><Icon name={file ? 'check' : 'doc'} size={18} /></span>
                    <span className={x.docText}>
                      <strong>{d.label}</strong>
                      <small>{file ? <>مرفق: <bdi>{file}</bdi></> : `ناقص. ${d.hint}`}</small>
                    </span>
                    {file ? (
                      <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => setDraft({ ...draft, docs: { ...draft.docs, [d.id]: '' } })} aria-label={`إزالة ${d.label}`}>إزالة</button>
                    ) : (
                      <label className={x.upload}>
                        إرفاق
                        <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => pickFile(d.id, e)} aria-label={`إرفاق ${d.label}`} />
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
            {fileErr && <p className={x.error} role="alert">{fileErr}</p>}
          </>
        )}

        {step === 3 && (
          <>
            <p className={x.muted}>اسحب من المقبض أو استخدم الأسهم. الرغبة الأولى هي الأعلى أولوية، والحد الأقصى خمس.</p>
            {prefs.length === 0 ? (
              <EmptyBox title="قائمة رغباتك فارغة">
                <Link to={href('programs')} go={() => go('programs')} className={x.btn}>تصفح البرامج</Link>
              </EmptyBox>
            ) : (
              <>
                <PrefList prefs={prefs} onChange={setPrefs} score={score} school={school} />
                <button type="button" className={`${x.btn} ${x.copy}`} onClick={() => copyShare(score, prefs, closes, notify)}>نسخ للواتساب</button>
              </>
            )}
            {prefs.length < MAX_PREFS && (
              <label className={x.field}>
                <span>إضافة رغبة</span>
                <select className={x.input} value="" onChange={(e) => e.target.value && setPrefs([...prefs, e.target.value])}>
                  <option value="">اختر برنامجاً</option>
                  {PROGRAMS.filter((p) => !prefs.includes(p.id)).map((p) => (
                    <option key={p.id} value={p.id}>{p.code} {p.name} (الحد الأدنى {fmt(p.cutoff, 2)})</option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}

        {step === 4 && (
          <>
            <dl className={x.review}>
              <div><dt>الاسم</dt><dd>{draft.name}</dd></div>
              <div><dt>رقم الجوال</dt><dd className={s.num}>{draft.mobile}</dd></div>
              <div><dt>المدينة</dt><dd>{draft.city}</dd></div>
              <div><dt>النسبة الموزونة</dt><dd className={s.num}>{score === null ? '--' : fmt(score, 2)}</dd></div>
              <div><dt>المستندات</dt><dd className={s.num}>{attached} / {DOCS.length}</dd></div>
              <div><dt>الرغبات</dt><dd>{prefs.map((id) => byId(id)?.name).join('، ')}</dd></div>
            </dl>
            <label className={x.check}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              أقر بصحة البيانات ومطابقتها للأصول
            </label>
            {tried && !agree && <p className={x.error} role="alert">ضع علامة على الإقرار قبل الإرسال</p>}
          </>
        )}

        {(shown.scores || shown.docs || shown.prefs) && <p className={x.error} role="alert">{shown.scores || shown.docs || shown.prefs}</p>}

        {closed && <p className={x.error} role="alert">أغلق التقديم في {gDate(closes)}، ولا يمكن إرسال الطلب.</p>}

        <div className={x.wizardNav}>
          <button type="button" className={x.btn} disabled={step === 0 || pending} onClick={() => setStep(step - 1)}>
            <Icon name="arrowR" size={16} />
            السابق
          </button>
          <button type="submit" className={`${x.btnPrimary} ${step === STEPS.length - 1 ? x.go : ''}`} disabled={pending || (closed && step === STEPS.length - 1)}>
            {step === STEPS.length - 1 ? (pending ? 'جارٍ الإرسال' : 'إرسال الطلب') : 'التالي'}
            {step < STEPS.length - 1 && <Icon name="arrowL" size={16} />}
          </button>
        </div>
      </form>
    </>
  );
}

/* ───────── status ───────── */

type Ask = 'accept' | 'decline' | 'withdraw' | 'cancel' | null;
const ASK_TITLE = { accept: 'تأكيد قبول العرض', decline: 'الاعتذار عن العرض', withdraw: 'سحب الطلب', cancel: 'إلغاء القبول' };

function Status({ app, setApp, notify, closes, onWithdraw }: { app: Application; setApp: (a: Application) => void; notify: Notify; closes: string; onWithdraw: () => void }) {
  const [ask, setAsk] = useState<Ask>(null);
  const last = STAGES.length - 1;
  const offered = app.stage === last ? offerFor(app) : undefined;
  const accepted = byId(app.accepted);
  const deadline = addDays(app.date, 7);
  const expired = todayIso() > deadline;

  const confirm = () => {
    if (ask === 'withdraw') onWithdraw();
    if (ask === 'cancel') {
      setApp({ ...app, accepted: '' });
      notify('أُلغي القبول');
    }
    if (ask === 'accept' && offered && !expired) {
      setApp({ ...app, accepted: offered.id });
      notify('قبلت العرض');
    }
    if (ask === 'decline' && offered) {
      setApp({ ...app, declined: [...app.declined, offered.id] });
      notify('اعتذرت عن العرض');
    }
    setAsk(null);
  };

  return (
    <>
      <main className={x.main}>
        <header className={x.pageHead}>
          <div>
            <h1>متابعة الطلب</h1>
            <p>{app.applicant.name}، رقم الطلب <bdi className={s.num}>{app.ref}</bdi>، قُدم في {gDate(app.date)}.</p>
          </div>
        </header>
        <button type="button" className={`${x.btn} ${x.copy}`} onClick={() => window.print()}>طباعة إشعار الطلب</button>
        <ol className={x.stages} aria-label="مراحل الطلب">
          {STAGES.map((st, i) => {
            const done = !!accepted || i < app.stage;
            const now = !accepted && i === app.stage;
            return (
              <li key={st.title} aria-current={now ? 'step' : undefined} className={done ? x.stageDone : now ? x.stageNow : undefined}>
                <strong>{st.title}</strong>
                <span className={x.stageState}>{done ? 'تمت' : now ? 'المرحلة الحالية' : 'لاحقاً'}</span>
                {now && <p>{st.text}</p>}
              </li>
            );
          })}
        </ol>

        {accepted ? (
          <div className={`${x.offer} ${x.offerDone}`} role="status">
            <h2>تأكد قبولك في {accepted.name}</h2>
            <p>كلية {COLLEGES[accepted.college]}. تبدأ إجراءات التسجيل بعد إغلاق التقديم في {gDate(closes)}.</p>
            <button type="button" className={x.btnDanger} onClick={() => setAsk('cancel')}>إلغاء القبول</button>
          </div>
        ) : app.stage < last ? null : offered && expired ? (
          <div className={x.group}>
            <h2>انتهت مهلة الرد</h2>
            <p>كان آخر موعد للرد على عرض {offered.name} هو {gDate(deadline)}. اسحب الطلب وقدمه من جديد إن كان التقديم مفتوحاً.</p>
          </div>
        ) : offered ? (
          <div className={x.offer}>
            <h2>لديك عرض قبول في {offered.name}</h2>
            <p>
              رغبتك رقم <span className={s.num}>{app.prefs.indexOf(offered.id) + 1}</span>. نسبتك <span className={s.num}>{fmt(app.score, 2)}</span> والحد الأدنى <span className={s.num}>{fmt(offered.cutoff, 2)}</span>.
              آخر موعد للرد {gDate(deadline)}.
            </p>
            <div className={x.actions}>
              <button type="button" className={`${x.btnPrimary} ${x.go}`} onClick={() => setAsk('accept')}>قبول العرض</button>
              <button type="button" className={x.btn} onClick={() => setAsk('decline')}>الاعتذار عن العرض</button>
            </div>
          </div>
        ) : (
          <div className={x.group}>
            <h2>لا يوجد عرض متاح</h2>
            <p>لا توجد رغبة تستوفي الحد الأدنى وشرط المعدل. اسحب الطلب وعدل الرغبات ثم قدمه.</p>
          </div>
        )}

        <div className={x.group}>
          <h2>رغباتك بالترتيب</h2>
          <ol className={`${x.list} ${x.statusPrefs}`}>
            {app.prefs.map((id, i) => {
              const p = byId(id);
              if (!p) return null;
              const state = app.accepted === id ? 'مقبول' : app.declined.includes(id) ? 'اعتذرت عنه' : offered?.id === id ? (expired ? 'انتهت مهلة الرد' : 'عرض بانتظار ردك') : app.school < p.minSchool ? 'لا تستوفي شرط المعدل' : app.stage === last && app.score < p.cutoff ? 'دون الحد الأدنى' : 'قيد الانتظار';
              return (
                <li key={id}>
                  <span className={`${x.rank} ${s.num}`}>{i + 1}</span>
                  <strong>{p.name}</strong>
                  <span className={x.muted}>{state}</span>
                </li>
              );
            })}
          </ol>
          <button type="button" className={x.btn} onClick={() => copyShare(app.score, app.prefs, closes, notify)}>نسخ للواتساب</button>
          {!accepted && (
            <button type="button" className={x.btnDanger} onClick={() => setAsk('withdraw')}>سحب الطلب</button>
          )}
        </div>
      </main>

      <section className={x.notice}>
        <h2>إشعار طلب التحاق، جامعة روافد</h2>
        <p>رقم الطلب: <bdi>{app.ref}</bdi></p>
        <p>الاسم: {app.applicant.name}</p>
        <p>تاريخ التقديم: {gDate(app.date, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <p>النسبة الموزونة: {fmt(app.score, 2)}</p>
        <h3>الرغبات بالترتيب</h3>
        <ol>{app.prefs.map((id) => <li key={id}><bdi>{byId(id)?.code}</bdi> {byId(id)?.name}</li>)}</ol>
        <h3>المستندات</h3>
        <ul>{DOCS.map((d) => <li key={d.id}>{d.label}: <bdi>{app.applicant.docs[d.id]}</bdi></li>)}</ul>
      </section>

      {ask && (
        <Dialog title={ASK_TITLE[ask]} onClose={() => setAsk(null)}>
          <p>
            {ask === 'accept' && `سيُثبت قبولك في ${offered?.name} وتُغلق بقية الرغبات.`}
            {ask === 'decline' && `لن يُعرض عليك ${offered?.name} مرة أخرى، وننتقل إلى الرغبة المؤهلة التالية إن وُجدت.`}
            {ask === 'withdraw' && 'يُلغى الطلب ومرحلته الحالية، وتبقى بياناتك ومستنداتك ورغباتك.'}
            {ask === 'cancel' && `يُلغى قبولك في ${accepted?.name}، ويمكنك بعدها سحب الطلب.`}
          </p>
          <div className={`${x.actions} ${x.dialogActions}`}>
            <button type="button" className={ask === 'accept' ? x.btnPrimary : x.btnDanger} onClick={confirm}>تأكيد</button>
            <button type="button" className={x.btn} onClick={() => setAsk(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
