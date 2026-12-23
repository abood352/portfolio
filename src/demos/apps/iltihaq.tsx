import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/el-messiri/700.css';
import x from './iltihaq.module.css';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';

const PAGES = ['programs', 'program', 'calculator', 'apply', 'status'] as const;
type Page = (typeof PAGES)[number];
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
  cutoff: number; seats: number; years: number;
  icon: IconName; about: string; careers: string[];
  requires: string[];
}

const PROGRAMS: Program[] = [
  {
    id: 'cs', name: 'علوم الحاسب', college: 'computing', cutoff: 88, seats: 120, years: 4, icon: 'layers',
    about: 'أساس متين في البرمجة والخوارزميات ونظم التشغيل، ثم مسارات في الذكاء الحسابي وهندسة البرمجيات.',
    careers: ['مطور برمجيات', 'مهندس نظم', 'باحث في الحوسبة'], requires: ['ثانوية عامة مسار علمي أو حاسب', 'معدل ثانوي لا يقل عن 85', 'اختبار تحديد مستوى في الرياضيات'],
  },
  {
    id: 'cyber', name: 'الأمن السيبراني', college: 'computing', cutoff: 90, seats: 60, years: 4, icon: 'shield',
    about: 'حماية الشبكات والأنظمة، والتحقيق الرقمي، وإدارة المخاطر من خلال مختبرات عملية.',
    careers: ['محلل أمني', 'مستشار مخاطر', 'محقق رقمي'], requires: ['ثانوية عامة مسار علمي أو حاسب', 'معدل ثانوي لا يقل عن 88', 'مقابلة قصيرة'],
  },
  {
    id: 'data', name: 'علم البيانات', college: 'computing', cutoff: 85, seats: 80, years: 4, icon: 'chart',
    about: 'الإحصاء والبرمجة وتحويل البيانات إلى قرارات، مع مشروع تخرج مع جهة تدريبية.',
    careers: ['محلل بيانات', 'مهندس بيانات', 'أخصائي تقارير'], requires: ['ثانوية عامة', 'معدل ثانوي لا يقل عن 82'],
  },
  {
    id: 'civil', name: 'الهندسة المدنية', college: 'engineering', cutoff: 82, seats: 90, years: 5, icon: 'ruler',
    about: 'تصميم المنشآت والطرق وإدارة المشاريع، مع تدريب ميداني صيفي.',
    careers: ['مهندس إنشائي', 'مدير مشروع', 'مهندس طرق'], requires: ['ثانوية عامة مسار علمي', 'معدل ثانوي لا يقل عن 80'],
  },
  {
    id: 'energy', name: 'هندسة الطاقة المتجددة', college: 'engineering', cutoff: 80, seats: 50, years: 5, icon: 'sun',
    about: 'منظومات الطاقة الشمسية والرياح والتخزين، وربطها بشبكات الكهرباء.',
    careers: ['مهندس طاقة', 'مصمم منظومات شمسية', 'مستشار كفاءة'], requires: ['ثانوية عامة مسار علمي', 'معدل ثانوي لا يقل عن 78'],
  },
  {
    id: 'nursing', name: 'التمريض', college: 'health', cutoff: 78, seats: 100, years: 4, icon: 'heart',
    about: 'رعاية المرضى وصحة المجتمع مع ساعات تدريب سريري منذ السنة الثانية.',
    careers: ['ممرض سريري', 'منسق رعاية', 'مثقف صحي'], requires: ['ثانوية عامة مسار علمي', 'معدل ثانوي لا يقل عن 75', 'لياقة صحية مثبتة'],
  },
  {
    id: 'physio', name: 'العلاج الطبيعي', college: 'health', cutoff: 92, seats: 40, years: 5, icon: 'activity',
    about: 'تقييم الحركة وبرامج التأهيل بعد الإصابات، وسنة امتياز تدريبية.',
    careers: ['أخصائي تأهيل', 'أخصائي إصابات رياضية'], requires: ['ثانوية عامة مسار علمي', 'معدل ثانوي لا يقل عن 90', 'مقابلة شخصية'],
  },
  {
    id: 'finance', name: 'المالية', college: 'business', cutoff: 76, seats: 110, years: 4, icon: 'money',
    about: 'تحليل القوائم والاستثمار وإدارة المخاطر، مع محاكاة لقاعة تداول تعليمية.',
    careers: ['محلل مالي', 'أخصائي ميزانيات', 'مدقق داخلي'], requires: ['ثانوية عامة', 'معدل ثانوي لا يقل عن 74'],
  },
  {
    id: 'mis', name: 'نظم المعلومات الإدارية', college: 'business', cutoff: 72, seats: 90, years: 4, icon: 'briefcase',
    about: 'حلقة الوصل بين الإدارة والتقنية: تحليل الأعمال وقواعد البيانات وإدارة المنتجات.',
    careers: ['محلل أعمال', 'مدير منتج', 'أخصائي أنظمة'], requires: ['ثانوية عامة', 'معدل ثانوي لا يقل عن 70'],
  },
  {
    id: 'arch', name: 'العمارة', college: 'design', cutoff: 84, seats: 45, years: 5, icon: 'home',
    about: 'استوديوهات تصميم مكثفة، وعمارة تراعي المناخ المحلي، ومعرض أعمال سنوي.',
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

const scoreError = (v: string) => {
  if (v.trim() === '') return 'أدخل الدرجة';
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? '' : 'الدرجة رقم بين 0 و100';
};
const weighted = (sc: Scores): number | null =>
  SCORE_FIELDS.some((f) => scoreError(sc[f.key]))
    ? null
    : Math.round(SCORE_FIELDS.reduce((sum, f) => sum + Number(sc[f.key]) * f.weight, 0)) / 100;

type Chance = 'high' | 'close' | 'low';
const chanceOf = (score: number, cutoff: number): Chance => (score >= cutoff ? 'high' : score >= cutoff - 3 ? 'close' : 'low');
const CHANCE: Record<Chance, { text: string; icon: IconName }> = {
  high: { text: 'ضمن حد القبول', icon: 'check' },
  close: { text: 'قريب من الحد', icon: 'alert' },
  low: { text: 'دون الحد', icon: 'down' },
};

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
  ref: string; date: string; name: string;
  score: number; prefs: string[]; stage: number;
  declined: string[]; accepted: string;
}

const STAGES = [
  { title: 'استلام الطلب', text: 'وصل طلبك وحُفظ برقم مرجعي.' },
  { title: 'تدقيق المستندات', text: 'تراجع لجنة القبول المرفقات.' },
  { title: 'المفاضلة', text: 'تُرتب الطلبات حسب النسبة الموزونة والرغبات.' },
  { title: 'إعلان العرض', text: 'يصلك عرض على أعلى رغبة مؤهلة.' },
];
const STEPS = ['بياناتك', 'الدرجات', 'المستندات', 'الرغبات', 'المراجعة'];

const offerFor = (a: Application) =>
  a.prefs.map(byId).find((p): p is Program => !!p && a.score >= p.cutoff && !a.declined.includes(p.id));

/* ───────── shared pieces ───────── */

function Ribbon({ steps, current, onPick, label }: { steps: string[]; current: number; onPick?: (i: number) => void; label: string }) {
  const done = Math.min(1, current / Math.max(1, steps.length - 1));
  return (
    <nav className={x.ribbon} aria-label={label}>
      <div className={x.track} style={{ insetInline: `${50 / steps.length}%` }} aria-hidden="true">
        <span className={x.fill} style={{ transform: `scaleX(${done})` }} />
      </div>
      <ol style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }}>
        {steps.map((t, i) => {
          const state = i < current ? 'done' : i === current ? 'now' : 'next';
          const inner = (
            <>
              <span className={`${x.node} ${state === 'done' ? x.nodeDone : state === 'now' ? x.nodeNow : ''}`}>
                {state === 'done' ? <Icon name="check" size={16} /> : <span className={s.num}>{i + 1}</span>}
              </span>
              <span className={x.stepName}>{t}</span>
            </>
          );
          return (
            <li key={t} aria-current={state === 'now' ? 'step' : undefined}>
              {onPick && i < current ? (
                <button type="button" className={x.step} onClick={() => onPick(i)} aria-label={`العودة إلى خطوة ${t}`}>{inner}</button>
              ) : (
                <span className={x.step}>{inner}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function ChanceChip({ score, cutoff }: { score: number; cutoff: number }) {
  const c = chanceOf(score, cutoff);
  return (
    <span className={`${x.chip} ${x[c]}`}>
      <Icon name={CHANCE[c].icon} size={14} />
      {CHANCE[c].text}
    </span>
  );
}

function ScoreInputs({ scores, onChange, showErrors }: { scores: Scores; onChange: (s: Scores) => void; showErrors: boolean }) {
  return (
    <div className={x.scoreInputs}>
      {SCORE_FIELDS.map((f) => {
        const err = showErrors || scores[f.key] !== '' ? scoreError(scores[f.key]) : '';
        return (
          <label key={f.key} className={s.field}>
            <span>{f.label} (وزنه <b className={s.num}>{f.weight}%</b>)</span>
            <input
              className={`${s.input} ${s.num}`}
              inputMode="decimal"
              value={scores[f.key]}
              aria-invalid={!!err}
              placeholder="من 100"
              onChange={(e) => onChange({ ...scores, [f.key]: e.target.value })}
            />
            {err && <em className={x.error} role="alert">{err}</em>}
          </label>
        );
      })}
    </div>
  );
}

function PrefList({ prefs, onChange, score }: { prefs: string[]; onChange: (p: string[]) => void; score: number | null }) {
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
              {score !== null && <ChanceChip score={score} cutoff={p.cutoff} />}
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

function EmptyBox({ icon, title, page, children }: { icon: IconName; title: string; page?: boolean; children?: ReactNode }) {
  const Title = page ? 'h1' : 'strong';
  return (
    <div className={x.emptyBox}>
      <Icon name={icon} size={34} />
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
  const [app, setApp] = usePersisted<Application | null>('iltihaq:app', null);
  const [toast, show] = useToast();
  const score = weighted(scores);

  const current = page === 'program' ? byId(param) : undefined;
  const titles: Record<Page, string> = {
    programs: 'البرامج', program: current?.name ?? 'برنامج غير موجود', calculator: 'حاسبة النسبة', apply: 'طلب الالتحاق', status: 'متابعة الطلب',
  };
  useTitle(`${titles[page]} — ${APP}`);

  const togglePref = (id: string) => {
    if (app) {
      show('قدمت طلبك، اسحبه أولاً لتعديل الرغبات', 'err');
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

  const nav: { id: Page; label: string; icon: IconName }[] = [
    { id: 'programs', label: 'البرامج', icon: 'grid' },
    { id: 'calculator', label: 'الحاسبة', icon: 'sliders' },
    { id: 'apply', label: 'التقديم', icon: 'doc' },
    { id: 'status', label: 'طلبي', icon: 'clock' },
  ];
  const active: Page = page === 'program' ? 'programs' : page;
  const shared = { score, prefs, togglePref, href, go };

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <Link to={href('programs')} go={() => go('programs')} className={x.brand}>
          <span className={x.mark} aria-hidden="true"><Icon name="book" size={20} /></span>
          <span>
            <b>التحاق</b>
            <small>بوابة القبول في جامعة روافد</small>
          </span>
        </Link>
        <nav className={x.nav} aria-label="أقسام البوابة">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id} className={x.navLink}>
              <Icon name={n.icon} size={18} />
              <span>{n.label}</span>
              {n.id === 'apply' && prefs.length > 0 && !app && <span className={`${x.count} ${s.num}`}>{prefs.length}</span>}
            </Link>
          ))}
        </nav>
      </header>

      {!(page === 'status' && app) && (
      <main className={`${x.main} ${s.enter}`} key={`${page}-${param}`}>
        {page === 'programs' && <Programs {...shared} applied={!!app} />}
        {page === 'program' &&
          (current ? (
            <ProgramPage program={current} {...shared} />
          ) : (
            <EmptyBox page icon="search" title="لا يوجد برنامج بهذا الرمز">
              <Link to={href('programs')} go={() => go('programs')} className={s.btnPrimary}>العودة إلى البرامج</Link>
            </EmptyBox>
          ))}
        {page === 'calculator' && <Calculator scores={scores} setScores={setScores} {...shared} />}
        {page === 'apply' &&
          (app ? (
            <EmptyBox page icon="check" title="قدمت طلبك بالفعل">
              <p>رقم الطلب <span className={s.num}>{app.ref}</span>. يمكنك متابعة مراحله أو سحبه من صفحة طلبي.</p>
              <Link to={href('status')} go={() => go('status')} className={s.btnPrimary}>متابعة الطلب</Link>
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
          <EmptyBox page icon="inbox" title="لم تقدم طلباً بعد">
            <p>اختر رغباتك ثم أكمل خطوات التقديم الخمس.</p>
            <Link to={href('apply')} go={() => go('apply')} className={s.btnPrimary}>بدء الطلب</Link>
          </EmptyBox>
        )}
      </main>
      )}

      {page === 'status' && app && (
        <Status
          app={app}
          setApp={setApp}
          notify={show}
          onWithdraw={() => {
            setPrefs(app.prefs);
            setApp(null);
            show('سُحب الطلب وبقيت رغباتك محفوظة');
          }}
        />
      )}

      <footer className={x.footer}>
        <p>جامعة روافد جهة خيالية، والبرامج وحدود القبول أرقام تجريبية. ينتهي التقديم التجريبي في {gDate(addDays(todayIso(), 18))}.</p>
      </footer>
      <Toast toast={toast} />
    </div>
  );
}

interface Shared {
  score: number | null;
  prefs: string[];
  togglePref: (id: string) => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

/* ───────── programs ───────── */

function Programs({ score, prefs, togglePref, href, go, applied }: Shared & { applied: boolean }) {
  const [query, setQuery] = useState('');
  const [college, setCollege] = useState<College | 'all'>('all');
  const [fitOnly, setFitOnly] = useState(false);
  const q = query.trim();
  const list = PROGRAMS.filter(
    (p) =>
      (college === 'all' || p.college === college) &&
      (!q || `${p.name} ${COLLEGES[p.college]} ${p.careers.join(' ')}`.includes(q)) &&
      (!fitOnly || score === null || score >= p.cutoff),
  );
  const clear = () => { setQuery(''); setCollege('all'); setFitOnly(false); };

  return (
    <>
      <section className={x.hero}>
        <div>
          <h1>من البرنامج إلى العرض، خطوة تقود إلى خطوة</h1>
          <p>استكشف البرامج، احسب نسبتك الموزونة، ورتب رغباتك قبل إغلاق التقديم.</p>
          <div className={s.row}>
            <Link to={href(applied ? 'status' : 'apply')} go={() => go(applied ? 'status' : 'apply')} className={`${s.btnPrimary} ${x.go}`}>
              {applied ? 'متابعة طلبك' : 'ابدأ طلب الالتحاق'}
            </Link>
            <Link to={href('calculator')} go={() => go('calculator')} className={x.ghost}>احسب نسبتك</Link>
          </div>
        </div>
        <div className={x.heroRibbon}>
          <Ribbon
            label="رحلة القبول"
            steps={['استكشف', 'احسب', 'قدم', 'استلم العرض']}
            current={applied ? 3 : score !== null ? 2 : prefs.length ? 1 : 0}
          />
          <p>
            {score === null ? 'لم تحسب نسبتك بعد' : <>نسبتك الموزونة <b className={s.num}>{fmt(score, 2)}</b></>}
            {prefs.length > 0 && <>، وفي قائمتك {arCount(prefs.length, 'رغبة واحدة', 'رغبتان', 'رغبات', 'رغبة')}</>}
          </p>
        </div>
      </section>

      <section className={x.filters} aria-label="تصفية البرامج">
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم البرنامج أو المهنة" aria-label="بحث في البرامج" />
        </label>
        <div className={x.colleges}>
          {(['all', ...Object.keys(COLLEGES)] as (College | 'all')[]).map((c) => (
            <button key={c} type="button" className={x.pill} aria-pressed={college === c} onClick={() => setCollege(c)}>
              {c === 'all' ? 'كل الكليات' : COLLEGES[c]}
            </button>
          ))}
        </div>
        <label className={x.check}>
          <input type="checkbox" checked={fitOnly} disabled={score === null} onChange={(e) => setFitOnly(e.target.checked)} />
          {score === null ? 'احسب نسبتك لعرض المناسب لك فقط' : 'اعرض ما ضمن نسبتي فقط'}
        </label>
      </section>

      {list.length === 0 ? (
        <EmptyBox icon="search" title="لا توجد برامج مطابقة">
          <button type="button" className={s.btn} onClick={clear}>مسح البحث والتصفية</button>
        </EmptyBox>
      ) : (
        <ul className={x.programs}>
          {list.map((p) => {
            const on = prefs.includes(p.id);
            return (
              <li key={p.id} className={x.program}>
                <span className={x.pIcon} aria-hidden="true"><Icon name={p.icon} size={22} /></span>
                <div className={x.pBody}>
                  <Link to={href('program', p.id)} go={() => go('program', p.id)} className={x.pName}>{p.name}</Link>
                  <span className={x.muted}>
                    كلية {COLLEGES[p.college]}، {arCount(p.years, 'سنة', 'سنتان', 'سنوات', 'سنة')}، <span className={s.num}>{p.seats}</span> مقعداً
                  </span>
                  {score !== null && <ChanceChip score={score} cutoff={p.cutoff} />}
                </div>
                <div className={x.cut}>
                  <b className={s.num}>{p.cutoff}</b>
                  <span>حد العام السابق</span>
                </div>
                <button type="button" className={`${x.add} ${on ? x.added : ''}`} aria-pressed={on} disabled={applied} onClick={() => togglePref(p.id)}>
                  <Icon name={on ? 'check' : 'plus'} size={16} />
                  {on ? 'في رغباتك' : 'أضف رغبة'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function ProgramPage({ program: p, score, prefs, togglePref, href, go }: Shared & { program: Program }) {
  const on = prefs.includes(p.id);
  return (
    <>
      <Link to={href('programs')} go={() => go('programs')} className={x.back}>
        <Icon name="arrowR" size={16} />
        كل البرامج
      </Link>
      <header className={x.pageHead}>
        <span className={x.pIconLg} aria-hidden="true"><Icon name={p.icon} size={30} /></span>
        <div>
          <h1>{p.name}</h1>
          <p>كلية {COLLEGES[p.college]}</p>
        </div>
      </header>
      <div className={x.split}>
        <div className={x.panel}>
          <p>{p.about}</p>
          <h2>متطلبات القبول</h2>
          <ul className={x.reqs}>
            {p.requires.map((r) => (
              <li key={r}><Icon name="check" size={16} />{r}</li>
            ))}
          </ul>
          <h2>مجالات العمل</h2>
          <ul className={x.careers}>
            {p.careers.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </div>
        <aside className={x.panel}>
          <h2>موقعك من حد القبول</h2>
          <div className={x.gauge} role="img" aria-label={`حد القبول ${p.cutoff}${score !== null ? `، ونسبتك ${fmt(score, 2)}` : ''}`}>
            <span className={x.gaugeLine} />
            <span className={x.gaugeZone} style={{ insetInlineStart: 0, width: `${p.cutoff}%` }} />
            <span className={x.markCut} style={{ insetInlineStart: `${p.cutoff}%` }}><i />الحد {p.cutoff}</span>
            {score !== null && <span className={x.markMe} style={{ insetInlineStart: `${score}%` }}><i />أنت {fmt(score, 1)}</span>}
          </div>
          {score !== null ? (
            <ChanceChip score={score} cutoff={p.cutoff} />
          ) : (
            <Link to={href('calculator')} go={() => go('calculator')} className={s.btn}>احسب نسبتك لمقارنتها</Link>
          )}
          <dl className={x.facts}>
            <div><dt>المدة</dt><dd>{arCount(p.years, 'سنة', 'سنتان', 'سنوات', 'سنة')}</dd></div>
            <div><dt>المقاعد</dt><dd className={s.num}>{p.seats}</dd></div>
          </dl>
          <button type="button" className={on ? s.btn : s.btnPrimary} onClick={() => togglePref(p.id)}>
            {on ? 'إزالة من رغباتي' : 'أضف إلى رغباتي'}
          </button>
        </aside>
      </div>
    </>
  );
}

/* ───────── calculator ───────── */

function Calculator({ scores, setScores, score, prefs, togglePref, href, go }: Shared & { scores: Scores; setScores: (s: Scores) => void }) {
  const fit = score === null ? [] : PROGRAMS.filter((p) => score >= p.cutoff - 3).sort((a, b) => b.cutoff - a.cutoff);
  return (
    <>
      <header className={x.pageHead}>
        <div>
          <h1>حاسبة النسبة الموزونة</h1>
          <p>تتحدث النتيجة أثناء الكتابة، وتُستخدم في طلبك.</p>
        </div>
      </header>
      <div className={x.split}>
        <div className={x.panel}>
          <ScoreInputs scores={scores} onChange={setScores} showErrors={false} />
          <div className={s.row}>
            <button type="button" className={s.btn} onClick={() => setScores({ school: '94', qudrat: '82', tahsili: '86' })}>جرب بدرجات مثال</button>
            <button type="button" className={s.btn} disabled={Object.values(scores).every((v) => v === '')} onClick={() => setScores(EMPTY_SCORES)}>مسح الدرجات</button>
          </div>
        </div>
        <aside className={`${x.panel} ${x.result}`} aria-live="polite">
          <span>نسبتك الموزونة</span>
          <b className={s.num}>{score === null ? '--' : fmt(score, 2)}</b>
          <div className={x.stack} role="img" aria-label="مساهمة كل درجة في النسبة">
            {SCORE_FIELDS.map((f, i) => {
              const part = scoreError(scores[f.key]) ? 0 : (Number(scores[f.key]) * f.weight) / 100;
              return <span key={f.key} className={x[`part${i}`]} style={{ width: `${part}%` }} />;
            })}
          </div>
          <ul className={x.legend}>
            {SCORE_FIELDS.map((f, i) => (
              <li key={f.key}>
                <i className={x[`part${i}`]} />
                {f.label}
                <span className={s.num}>{scoreError(scores[f.key]) ? '--' : fmt((Number(scores[f.key]) * f.weight) / 100, 2)}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      <section className={x.panel}>
        <h2>برامج تناسب نسبتك</h2>
        {score === null ? (
          <p className={x.muted}>أدخل الدرجات الثلاث لتظهر البرامج المناسبة.</p>
        ) : fit.length === 0 ? (
          <p className={x.muted}>لا يوجد برنامج ضمن ثلاث درجات من نسبتك. تصفح كل البرامج لمعرفة الحدود.</p>
        ) : (
          <ul className={x.fitList}>
            {fit.map((p) => (
              <li key={p.id}>
                <Link to={href('program', p.id)} go={() => go('program', p.id)} className={x.pName}>{p.name}</Link>
                <ChanceChip score={score} cutoff={p.cutoff} />
                <button type="button" className={`${x.add} ${prefs.includes(p.id) ? x.added : ''}`} aria-pressed={prefs.includes(p.id)} onClick={() => togglePref(p.id)}>
                  {prefs.includes(p.id) ? 'في رغباتك' : 'أضف رغبة'}
                </button>
              </li>
            ))}
          </ul>
        )}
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
  href: Shared['href'];
  go: Shared['go'];
  onSubmit: (a: Application) => void;
}

function stepErrors(step: number, d: Draft, score: number | null, prefs: string[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (step === 0) {
    if (d.name.trim().split(/\s+/).length < 3) e.name = 'اكتب الاسم الثلاثي';
    if (!/^[12]\d{9}$/.test(d.nid)) e.nid = 'رقم الهوية عشرة أرقام يبدأ بـ 1 أو 2';
    if (!/^05\d{8}$/.test(d.mobile)) e.mobile = 'رقم الجوال عشرة أرقام يبدأ بـ 05';
    if (!d.city) e.city = 'اختر المدينة';
  }
  if (step === 1 && score === null) e.scores = 'أكمل الدرجات الثلاث';
  if (step === 2 && DOCS.some((doc) => !d.docs[doc.id])) e.docs = 'أرفق المستندات الأربعة للمتابعة';
  if (step === 3 && prefs.length === 0) e.prefs = 'أضف رغبة واحدة على الأقل';
  return e;
}

function Wizard({ draft, setDraft, scores, setScores, prefs, setPrefs, score, href, go, onSubmit }: WizardProps) {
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
        ref: `RW-${todayIso().slice(2, 4)}-${draft.nid.slice(-4)}`,
        date: todayIso(),
        name: draft.name.trim(),
        score: score ?? 0,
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
    <label className={s.field}>
      <span>{label}</span>
      <input
        className={s.input}
        value={draft[key]}
        inputMode={numeric ? 'numeric' : 'text'}
        dir={numeric ? 'ltr' : undefined}
        maxLength={numeric ? 10 : 60}
        placeholder={placeholder}
        aria-invalid={!!shown[key]}
        onChange={(e) => setDraft({ ...draft, [key]: numeric ? e.target.value.replace(/\D/g, '') : e.target.value })}
      />
      {shown[key] && <em className={x.error} role="alert">{shown[key]}</em>}
    </label>
  );

  return (
    <>
      <header className={x.pageHead}>
        <div>
          <h1>طلب الالتحاق</h1>
          <p>تُحفظ مسودتك تلقائياً في هذا المتصفح.</p>
        </div>
      </header>
      <Ribbon label="خطوات الطلب" steps={STEPS} current={step} onPick={setStep} />

      <form className={x.panel} onSubmit={submit} noValidate>
        <h2>{STEPS[step]}</h2>
        {step === 0 && (
          <div className={s.formGrid}>
            {textField('name', 'الاسم الثلاثي', 'سارة محمد العتيبي', false)}
            {textField('nid', 'رقم الهوية (تجريبي)', '10XXXXXXXX', true)}
            {textField('mobile', 'رقم الجوال', '05XXXXXXXX', true)}
            <label className={s.field}>
              <span>مدينة الإقامة</span>
              <select className={s.input} value={draft.city} aria-invalid={!!shown.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })}>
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
            <div className={s.spread}>
              <span className={x.muted}>أرفقت <span className={s.num}>{attached} / {DOCS.length}</span>. يُحفظ اسم الملف فقط ولا يُرفع.</span>
              <button
                type="button"
                className={`${s.btn} ${s.sm}`}
                disabled={attached === DOCS.length}
                onClick={() => setDraft({ ...draft, docs: Object.fromEntries(DOCS.map((d) => [d.id, draft.docs[d.id] || `sample-${d.id}.pdf`])) })}
              >
                أرفق ملفات تجريبية
              </button>
            </div>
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
                      <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setDraft({ ...draft, docs: { ...draft.docs, [d.id]: '' } })} aria-label={`إزالة ${d.label}`}>إزالة</button>
                    ) : (
                      <label className={x.upload}>
                        اختر ملفاً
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
              <EmptyBox icon="layers" title="قائمة رغباتك فارغة">
                <Link to={href('programs')} go={() => go('programs')} className={s.btn}>تصفح البرامج</Link>
              </EmptyBox>
            ) : (
              <PrefList prefs={prefs} onChange={setPrefs} score={score} />
            )}
            {prefs.length < MAX_PREFS && (
              <label className={s.field}>
                <span>إضافة رغبة</span>
                <select className={s.input} value="" onChange={(e) => e.target.value && setPrefs([...prefs, e.target.value])}>
                  <option value="">اختر برنامجاً</option>
                  {PROGRAMS.filter((p) => !prefs.includes(p.id)).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} (الحد {p.cutoff})</option>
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
              أقر بأن البيانات المدخلة تجريبية وصحيحة لغرض العرض
            </label>
            {tried && !agree && <p className={x.error} role="alert">ضع علامة على الإقرار قبل الإرسال</p>}
          </>
        )}

        {(shown.scores || shown.docs || shown.prefs) && <p className={x.error} role="alert">{shown.scores || shown.docs || shown.prefs}</p>}

        <div className={x.wizardNav}>
          <button type="button" className={s.btn} disabled={step === 0 || pending} onClick={() => setStep(step - 1)}>
            <Icon name="arrowR" size={16} />
            السابق
          </button>
          <button type="submit" className={`${s.btnPrimary} ${step === STEPS.length - 1 ? x.go : ''}`} disabled={pending}>
            {step === STEPS.length - 1 ? (pending ? 'جارٍ الإرسال' : 'إرسال الطلب') : 'التالي'}
            {step < STEPS.length - 1 && <Icon name="arrowL" size={16} />}
          </button>
        </div>
      </form>
    </>
  );
}

/* ───────── status ───────── */

type Ask = 'accept' | 'decline' | 'withdraw' | null;

function Status({ app, setApp, notify, onWithdraw }: { app: Application; setApp: (a: Application) => void; notify: (t: string, tone?: 'ok' | 'err') => void; onWithdraw: () => void }) {
  const [ask, setAsk] = useState<Ask>(null);
  const [pending, run] = usePending();
  const last = STAGES.length - 1;
  const offered = app.stage === last ? offerFor(app) : undefined;
  const accepted = byId(app.accepted);

  const confirm = () => {
    if (ask === 'withdraw') onWithdraw();
    if (ask === 'accept' && offered) {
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
            <p>{app.name}، رقم الطلب <span className={s.num}>{app.ref}</span>، قُدم في {gDate(app.date)}.</p>
          </div>
        </header>
        <Ribbon label="مراحل الطلب" steps={STAGES.map((t) => t.title)} current={accepted ? STAGES.length : app.stage} />

        {accepted ? (
          <div className={`${x.offer} ${x.offerDone}`} role="status">
            <Icon name="award" size={40} />
            <h2>أنت الآن مقبول في {accepted.name}</h2>
            <p>كلية {COLLEGES[accepted.college]}. ستظهر تعليمات التسجيل بعد إغلاق فترة القبول التجريبية.</p>
          </div>
        ) : app.stage < last ? (
          <div className={x.panel}>
            <h2>{STAGES[app.stage].title}</h2>
            <p>{STAGES[app.stage].text}</p>
            <p className={x.muted}>هذا عرض تجريبي، حرك المرحلة بنفسك لترى ما يحدث.</p>
            <button type="button" className={s.btnPrimary} disabled={pending} onClick={() => run(() => setApp({ ...app, stage: app.stage + 1 }))}>
              {pending ? 'جارٍ التحديث' : 'محاكاة المرحلة التالية'}
            </button>
          </div>
        ) : offered ? (
          <div className={x.offer}>
            <h2>لديك عرض قبول في {offered.name}</h2>
            <p>
              رغبتك رقم <span className={s.num}>{app.prefs.indexOf(offered.id) + 1}</span>. نسبتك <span className={s.num}>{fmt(app.score, 2)}</span> وحد القبول <span className={s.num}>{offered.cutoff}</span>.
              آخر موعد للرد {gDate(addDays(app.date, 7))}.
            </p>
            <div className={s.row}>
              <button type="button" className={`${s.btnPrimary} ${x.go}`} onClick={() => setAsk('accept')}>قبول العرض</button>
              <button type="button" className={s.btn} onClick={() => setAsk('decline')}>الاعتذار عن العرض</button>
            </div>
          </div>
        ) : (
          <div className={x.panel}>
            <h2>لا يوجد عرض متاح</h2>
            <p>لم تبق رغبة ضمن نسبتك. يمكنك سحب الطلب وتعديل الرغبات ثم تقديمه من جديد.</p>
          </div>
        )}

        <div className={x.panel}>
          <h2>رغباتك بالترتيب</h2>
          <ol className={x.statusPrefs}>
            {app.prefs.map((id, i) => {
              const p = byId(id);
              if (!p) return null;
              const state = app.accepted === id ? 'مقبول' : app.declined.includes(id) ? 'اعتذرت عنه' : offered?.id === id ? 'عرض بانتظار ردك' : app.stage === last && app.score < p.cutoff ? 'دون حد القبول' : 'قيد الانتظار';
              return (
                <li key={id}>
                  <span className={`${x.rank} ${s.num}`}>{i + 1}</span>
                  <strong>{p.name}</strong>
                  <span className={x.muted}>{state}</span>
                </li>
              );
            })}
          </ol>
          {!accepted && (
            <button type="button" className={s.btnDanger} onClick={() => setAsk('withdraw')}>سحب الطلب</button>
          )}
        </div>
      </main>

      {ask && (
        <Dialog title={ask === 'accept' ? 'تأكيد قبول العرض' : ask === 'decline' ? 'الاعتذار عن العرض' : 'سحب الطلب'} onClose={() => setAsk(null)}>
          <p>
            {ask === 'accept' && `سيُثبت قبولك في ${offered?.name} وتُغلق بقية الرغبات.`}
            {ask === 'decline' && `لن يُعرض عليك ${offered?.name} مرة أخرى، وننتقل إلى الرغبة المؤهلة التالية إن وُجدت.`}
            {ask === 'withdraw' && 'يُلغى الطلب ومرحلته الحالية، وتبقى رغباتك محفوظة.'}
          </p>
          <div className={`${s.row} ${x.dialogActions}`}>
            <button type="button" className={ask === 'accept' ? s.btnPrimary : s.btnDanger} onClick={confirm}>تأكيد</button>
            <button type="button" className={s.btn} onClick={() => setAsk(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
