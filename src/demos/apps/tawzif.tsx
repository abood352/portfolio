import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/el-messiri/700.css';
import { useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Avatar, Dialog, Link, s, Toast } from '../ui';
import x from './tawzif.module.css';

const PAGES = ['pipeline', 'jobs', 'candidate', 'offer', 'sources'] as const;
type Page = (typeof PAGES)[number];

const STAGES = [
  { id: 'applied', label: 'تقدّم' },
  { id: 'screening', label: 'فرز أولي' },
  { id: 'interview', label: 'مقابلة' },
  { id: 'offer', label: 'عرض' },
  { id: 'hired', label: 'تعيين' },
] as const;
type StageId = (typeof STAGES)[number]['id'];
const stageIndex = (id: StageId) => STAGES.findIndex((st) => st.id === id);

const SOURCES = ['موقع الشركة', 'منصة وظائف', 'ترشيح موظف', 'معرض توظيف', 'استقطاب مباشر'] as const;
type Source = (typeof SOURCES)[number];
const SOURCE_COST: Record<Source, number> = {
  'موقع الشركة': 1800,
  'منصة وظائف': 6400,
  'ترشيح موظف': 3000,
  'معرض توظيف': 5200,
  'استقطاب مباشر': 4100,
};

const INTERVIEWERS = ['ريم الشهري', 'ماجد العتيبي', 'هند القحطاني', 'سلطان الدوسري'];
const SLOTS = [540, 600, 660, 780, 840, 900];
const MODES = ['حضوري', 'مرئي', 'هاتفي'] as const;
const CRITERIA = ['الخبرة المهنية', 'حل المشكلات', 'التواصل', 'الملاءمة للفريق'];
const VERDICTS = { yes: 'أوصي بالمتابعة', hold: 'متردد', no: 'لا أوصي' } as const;
type Verdict = keyof typeof VERDICTS;

interface Job { id: string; title: string; dept: string; city: string; openings: number; min: number; max: number; status: 'open' | 'paused' | 'closed'; opened: string; manager: string; }
interface Score { id: string; by: string; date: string; marks: number[]; verdict: Verdict; note: string; }
interface Interview { date: string; time: number; by: string; mode: (typeof MODES)[number]; }
interface Offer { salary: number; housing: number; transport: number; start: string; probation: number; valid: number; sent: string; }
interface Candidate {
  id: string;
  jobId: string;
  name: string;
  city: string;
  phone: string;
  source: Source;
  stage: StageId;
  rejected: boolean;
  applied: string;
  years: number;
  role: string;
  scores: Score[];
  interview: Interview | null;
  offer: Offer | null;
}

const ago = (n: number) => addDays(todayIso(), -n);

const seedJobs = (): Job[] => [
  { id: 'fe', title: 'مطوّر واجهات أمامية', dept: 'التقنية', city: 'الرياض', openings: 2, min: 13000, max: 19000, status: 'open', opened: ago(41), manager: 'ماجد العتيبي' },
  { id: 'acc', title: 'محاسب أول', dept: 'المالية', city: 'جدة', openings: 1, min: 11000, max: 15000, status: 'open', opened: ago(28), manager: 'هند القحطاني' },
  { id: 'ops', title: 'منسّق عمليات', dept: 'العمليات', city: 'الدمام', openings: 3, min: 8000, max: 11000, status: 'open', opened: ago(19), manager: 'سلطان الدوسري' },
  { id: 'hr', title: 'أخصائي موارد بشرية', dept: 'الموارد البشرية', city: 'الرياض', openings: 1, min: 10000, max: 13500, status: 'paused', opened: ago(55), manager: 'ريم الشهري' },
];

type Row = [string, string, string, string, Source, StageId, number, number, string, boolean?];
const ROWS: Row[] = [
  ['c1', 'fe', 'عبدالله الحربي', 'الرياض', 'ترشيح موظف', 'interview', 16, 5, 'مطوّر واجهات'],
  ['c2', 'fe', 'نورة السبيعي', 'الرياض', 'منصة وظائف', 'offer', 30, 6, 'مطوّرة تطبيقات ويب'],
  ['c3', 'fe', 'فيصل الغامدي', 'جدة', 'موقع الشركة', 'screening', 6, 3, 'مطوّر مبتدئ'],
  ['c4', 'fe', 'لمى الزهراني', 'الخبر', 'منصة وظائف', 'applied', 2, 4, 'مصممة ومطوّرة واجهات'],
  ['c5', 'fe', 'تركي المطيري', 'الرياض', 'استقطاب مباشر', 'hired', 38, 7, 'قائد فريق واجهات'],
  ['c6', 'fe', 'سارة العنزي', 'القصيم', 'معرض توظيف', 'applied', 4, 1, 'خريجة علوم حاسب'],
  ['c7', 'acc', 'خالد الشمري', 'جدة', 'موقع الشركة', 'interview', 14, 8, 'محاسب'],
  ['c8', 'acc', 'أمل البقمي', 'مكة المكرمة', 'منصة وظائف', 'screening', 9, 5, 'محاسبة تكاليف'],
  ['c9', 'acc', 'يزيد الرشيدي', 'جدة', 'ترشيح موظف', 'applied', 3, 4, 'مدقق داخلي'],
  ['c10', 'acc', 'دانة الفيفي', 'جدة', 'استقطاب مباشر', 'interview', 20, 9, 'مشرفة حسابات', true],
  ['c11', 'ops', 'مشعل القرني', 'الدمام', 'معرض توظيف', 'screening', 8, 2, 'منسّق لوجستي'],
  ['c12', 'ops', 'غادة اليامي', 'الأحساء', 'منصة وظائف', 'applied', 1, 3, 'خدمة عملاء'],
  ['c13', 'ops', 'بندر السلمي', 'الدمام', 'ترشيح موظف', 'offer', 17, 6, 'مشرف مستودع'],
  ['c14', 'ops', 'رغد الخالدي', 'الجبيل', 'موقع الشركة', 'applied', 5, 1, 'خريجة إدارة أعمال'],
  ['c15', 'ops', 'ناصر العسيري', 'الدمام', 'منصة وظائف', 'applied', 11, 2, 'مساعد إداري', true],
  ['c16', 'hr', 'شهد المالكي', 'الرياض', 'موقع الشركة', 'screening', 34, 4, 'منسّقة توظيف'],
];
const seedCandidates = (): Candidate[] =>
  ROWS.map(([id, jobId, name, city, source, stage, days, years, role, rejected], i) => {
    const at = stageIndex(stage);
    return {
      id,
      jobId,
      name,
      city,
      source,
      stage,
      years,
      role,
      rejected: !!rejected,
      applied: ago(days),
      phone: `05${String(31204578 + i * 7310917).slice(0, 8)}`,
      scores:
        at >= 2
          ? [{ id: `${id}-s`, by: INTERVIEWERS[i % INTERVIEWERS.length], date: ago(Math.max(1, days - 9)), marks: [4, 3 + (i % 3), 4, 3 + (i % 2)], verdict: rejected ? 'no' : 'yes', note: rejected ? 'الخبرة قوية لكنها لا تطابق متطلبات المنصب.' : 'إجابات منظمة وأمثلة واقعية من عمل سابق.' }]
          : [],
      interview: stage === 'interview' && !rejected ? { date: addDays(todayIso(), 1 + (i % 4)), time: SLOTS[i % SLOTS.length], by: INTERVIEWERS[(i + 1) % 4], mode: MODES[i % 3] } : null,
      offer:
        at >= 3
          ? { salary: jobId === 'fe' ? 17000 : 9800, housing: 25, transport: 800, start: addDays(todayIso(), 21), probation: 3, valid: 7, sent: ago(3) }
          : null,
    };
  });
const avg = (marks: number[]) => marks.reduce((a, b) => a + b, 0) / marks.length;
const scoreOf = (c: Candidate) => (c.scores.length ? avg(c.scores.flatMap((sc) => sc.marks)) : null);
const waited = (iso: string) => Math.max(0, Math.round((Date.parse(todayIso()) - Date.parse(iso)) / 86_400_000));
type Nav = { go: (p: Page, param?: string) => void; href: (p: Page, param?: string) => string };
type Say = (text: string, tone?: 'ok' | 'err') => void;
interface Store extends Nav {
  jobs: Job[];
  people: Candidate[];
  patch: (id: string, change: Partial<Candidate>) => void;
  move: (c: Candidate, stage: StageId) => void;
  say: Say;
}

function NotFound({ what, go, href, back }: Nav & { what: string; back: Page }) {
  return (
    <section className={x.blank}><Icon name="search" size={30} /><h1>{what} غير موجود</h1><p>ربما حُذف أو أن الرابط غير صحيح.</p><Link className={`${s.btn} ${s.btnPrimary}`} to={href(back)} go={() => go(back)}>العودة</Link></section>
  );
}

/* ───────── القمع: توقيع النظام ───────── */
function Funnel({ pool, focus, onFocus }: { pool: Candidate[]; focus: StageId | null; onFocus: (s: StageId | null) => void }) {
  const reached = STAGES.map((_, i) => pool.filter((c) => stageIndex(c.stage) >= i).length);
  const top = Math.max(1, reached[0]);
  const height = (n: number) => 16 + (n / top) * 84;
  return (
    <ol className={x.funnel} aria-label="قمع التوظيف: اختر مرحلة لعرضها وحدها">
      {STAGES.map((st, i) => {
        const a = height(reached[i]);
        const b = height(reached[i + 1] ?? reached[i]);
        const now = pool.filter((c) => c.stage === st.id && !c.rejected).length;
        const rate = i ? Math.round((reached[i] / Math.max(1, reached[i - 1])) * 100) : 100;
        const clip = `polygon(100% ${50 - a / 2}%, 0 ${50 - b / 2}%, 0 ${50 + b / 2}%, 100% ${50 + a / 2}%)`;
        return (
          <li key={st.id}>
            <button type="button" aria-pressed={focus === st.id} onClick={() => onFocus(focus === st.id ? null : st.id)}>
              <span className={x.funnelName}>{st.label}</span>
              <span className={x.funnelShape} aria-hidden="true"><i style={{ clipPath: clip, '--step': i } as CSSProperties} /></span>
              <strong className={s.num}>{reached[i]}</strong>
              <small>الآن <span className={s.num}>{now}</span></small>
              <small className={x.rate}>{i ? <span className={s.num}>{rate}%</span> : 'الكل'}</small>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/* ───────── لوحة المرشحين ───────── */
interface Drag { id: string; px: number; py: number; over: StageId | null; }

function Card({ c, job, store, onGrab, lifted }: { c: Candidate; job?: Job; store: Store; onGrab: (e: ReactPointerEvent<HTMLButtonElement>) => void; lifted: boolean }) {
  const score = scoreOf(c);
  return (
    <li className={`${x.card} ${lifted ? x.lifted : ''}`}>
      <div className={x.cardHead}>
        <Avatar name={c.name} />
        <div className={x.cardName}><Link to={store.href('candidate', c.id)} go={() => store.go('candidate', c.id)}>{c.name}</Link><small>{job?.title}</small></div>
        <button type="button" className={x.grip} aria-label={`اسحب ${c.name} إلى مرحلة أخرى، أو استخدم قائمة النقل`} onPointerDown={onGrab}><span aria-hidden="true" /></button>
      </div>
      <p className={x.meta}>
        <span>{c.source}</span>
        <span>منذ <span className={s.num}>{waited(c.applied)}</span> يوم</span>
        {score !== null && (<span className={x.scorePill}>التقييم <span className={s.num}>{score.toFixed(1)}</span></span>)}
      </p>
      <select className={x.move} aria-label={`نقل ${c.name} إلى مرحلة`} value={c.stage} onChange={(e) => store.move(c, e.target.value as StageId)}>{STAGES.map((st) => (<option key={st.id} value={st.id}>{st.label}</option>))}</select>
    </li>
  );
}

function Pipeline({ store, jobId, onAdd }: { store: Store; jobId: string; onAdd: () => void }) {
  const { jobs, people, go, href } = store;
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState<StageId | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const job = jobs.find((j) => j.id === jobId);
  if (jobId && !job) return <NotFound what="المنصب" go={go} href={href} back="jobs" />;

  const pool = people.filter((c) => !jobId || c.jobId === jobId);
  const q = query.trim();
  const shown = pool.filter((c) => !c.rejected && (!q || c.name.includes(q) || c.role.includes(q) || c.city.includes(q)));
  const rejected = pool.filter((c) => c.rejected);
  const upcoming = pool
    .filter((c) => c.interview && !c.rejected && c.interview.date >= todayIso())
    .sort((a, b) => `${a.interview!.date}${a.interview!.time}`.localeCompare(`${b.interview!.date}${b.interview!.time}`));
  const dragged = drag && people.find((c) => c.id === drag.id);

  const stageAt = (cx: number, cy: number) => (document.elementFromPoint(cx, cy)?.closest<HTMLElement>('[data-stage]')?.dataset.stage as StageId | undefined) ?? null;

  const grab = (c: Candidate) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id: c.id, px: e.clientX, py: e.clientY, over: c.stage });
  };
  const moveDrag = (e: ReactPointerEvent) => {
    if (drag) setDrag({ ...drag, px: e.clientX, py: e.clientY, over: stageAt(e.clientX, e.clientY) });
  };
  const drop = () => {
    if (drag?.over && dragged && drag.over !== dragged.stage) store.move(dragged, drag.over);
    setDrag(null);
  };

  return (
    <div onPointerMove={moveDrag} onPointerUp={drop} onPointerCancel={() => setDrag(null)}>
      <section className={x.hero}>
        <div className={x.heroHead}>
          <div><h1>{job ? job.title : 'كل المرشحين'}</h1><p><span className={s.num}>{pool.length - rejected.length}</span> مرشحاً نشطاً. اضغط مرحلة في القمع لعرضها وحدها.</p></div>
          <button type="button" className={x.amberBtn} onClick={onAdd}>
            <Icon name="plus" size={18} />
            إضافة مرشح
          </button>
        </div>
        <Funnel pool={pool} focus={focus} onFocus={setFocus} />
      </section>

      <div className={x.filters}>
        <label className={x.search}><Icon name="search" size={18} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالاسم أو المسمى أو المدينة" aria-label="بحث في المرشحين" /></label>
        <select className={s.input} value={jobId} aria-label="تصفية حسب المنصب" onChange={(e) => go('pipeline', e.target.value || undefined)}>
          <option value="">كل المناصب</option>
          {jobs.map((j) => (<option key={j.id} value={j.id}>{j.title}</option>))}
        </select>
        {focus && (<button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setFocus(null)}>عرض كل المراحل</button>)}
      </div>

      {q && !shown.length ? (
        <div className={x.blank}><p>لا يوجد مرشح يطابق «{q}».</p><button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button></div>
      ) : (
        <div className={`${x.board} ${focus ? x.boardOne : ''}`}>
          {STAGES.filter((st) => !focus || st.id === focus).map((st) => {
            const list = shown.filter((c) => c.stage === st.id);
            return (
              <section key={st.id} data-stage={st.id} className={`${x.column} ${drag?.over === st.id ? x.over : ''}`} aria-label={st.label}>
                <h2>
                  {st.label}
                  <span className={s.num}>{list.length}</span>
                </h2>
                {list.length ? (
                  <ul>{list.map((c) => (<Card key={c.id} c={c} job={jobs.find((j) => j.id === c.jobId)} store={store} onGrab={grab(c)} lifted={drag?.id === c.id} />))}</ul>
                ) : (
                  <p className={x.hollow}>لا أحد هنا. اسحب بطاقة إلى هذه المرحلة.</p>
                )}
              </section>
            );
          })}
        </div>
      )}

      <div className={x.under}>
        <section className={x.panel}>
          <h2>المقابلات القادمة</h2>
          {upcoming.length ? (
            <ul className={x.agenda}>
              {upcoming.map((c) => (
                <li key={c.id}>
                  <time>{gDate(c.interview!.date, { weekday: 'short', day: 'numeric', month: 'short' })}<b className={s.num}>{timeLabel(c.interview!.time)}</b></time>
                  <div><Link to={href('candidate', c.id)} go={() => go('candidate', c.id)}>{c.name}</Link><small>{c.interview!.mode} مع {c.interview!.by}</small></div>
                </li>
              ))}
            </ul>
          ) : (
            <p className={x.hollow}>لا مقابلات مجدولة. افتح ملف مرشح لتحديد موعد.</p>
          )}
        </section>
        <section className={x.panel}>
          <h2>مستبعدون</h2>
          {rejected.length ? (
            <ul className={x.plain}>
              {rejected.map((c) => (
                <li key={c.id}>
                  <Link to={href('candidate', c.id)} go={() => go('candidate', c.id)}>{c.name}</Link>
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => store.patch(c.id, { rejected: false })}>إعادة للمسار</button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={x.hollow}>لم يُستبعد أحد.</p>
          )}
        </section>
      </div>

      {drag && dragged && (<div className={x.ghost} style={{ transform: `translate(${drag.px}px, ${drag.py}px)` }} aria-hidden="true"><div>{dragged.name}</div></div>)}
    </div>
  );
}

/* ───────── ملف المرشح ───────── */
function Scorecard({ onSave }: { onSave: (sc: Score) => void }) {
  const [by, setBy] = useState('');
  const [marks, setMarks] = useState<number[]>(() => CRITERIA.map(() => 0));
  const [verdict, setVerdict] = useState<Verdict | ''>('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors = {
    by: by ? '' : 'اختر اسم المقيّم.',
    marks: marks.every(Boolean) ? '' : 'قيّم المعايير الأربعة.',
    verdict: verdict ? '' : 'اختر التوصية.',
    note: note.trim().length >= 10 ? '' : 'اكتب ملاحظة من 10 أحرف على الأقل.',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!verdict || Object.values(errors).some(Boolean)) return;
    run(() => onSave({ id: uid(), by, date: todayIso(), marks, verdict, note: note.trim() }));
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>المقيّم</span>
        <select className={s.input} value={by} onChange={(e) => setBy(e.target.value)} aria-invalid={tried && !!errors.by}><option value="">اختر</option>{INTERVIEWERS.map((n) => (<option key={n}>{n}</option>))}</select>
        {tried && errors.by && <em className={x.err}>{errors.by}</em>}
      </label>
      {CRITERIA.map((name, i) => (
        <fieldset key={name} className={x.rating}>
          <legend>{name}</legend>
          {[1, 2, 3, 4, 5].map((v) => (<button key={v} type="button" aria-pressed={marks[i] === v} aria-label={`${name}: ${v} من 5`} onClick={() => setMarks(marks.map((m, k) => (k === i ? v : m)))}>{v}</button>))}
        </fieldset>
      ))}
      {tried && errors.marks && <em className={x.err}>{errors.marks}</em>}
      <fieldset className={x.choices}>
        <legend>التوصية</legend>
        {(Object.keys(VERDICTS) as Verdict[]).map((v) => (<button key={v} type="button" aria-pressed={verdict === v} onClick={() => setVerdict(v)}>{VERDICTS[v]}</button>))}
      </fieldset>
      {tried && errors.verdict && <em className={x.err}>{errors.verdict}</em>}
      <label className={s.field}>
        <span>ملاحظات المقابلة</span>
        <textarea className={s.input} rows={3} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={tried && !!errors.note} />
        {tried && errors.note && <em className={x.err}>{errors.note}</em>}
      </label>
      <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ التقييم'}</button>
    </form>
  );
}

function Scheduler({ c, store }: { c: Candidate; store: Store }) {
  const [date, setDate] = useState(c.interview?.date ?? addDays(todayIso(), 2));
  const [by, setBy] = useState(c.interview?.by ?? INTERVIEWERS[0]);
  const [mode, setMode] = useState<Interview['mode']>(c.interview?.mode ?? 'حضوري');
  const [time, setTime] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const taken = (t: number) => store.people.some((p) => p.id !== c.id && !p.rejected && p.interview?.date === date && p.interview.by === by && p.interview.time === t);
  const dateError = !date ? 'حدّد التاريخ.' : date <= todayIso() ? 'اختر يوماً بعد اليوم.' : [5, 6].includes(new Date(`${date}T00:00:00`).getDay()) ? 'الجمعة والسبت عطلة.' : '';
  const free = time !== null && !taken(time);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (dateError || time === null || taken(time)) return;
    run(() => {
      store.patch(c.id, { interview: { date, time, by, mode }, stage: stageIndex(c.stage) < 2 ? 'interview' : c.stage });
      store.say('حُدّد موعد المقابلة');
      setTime(null);
      setTried(false);
    });
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <div className={s.formGrid}>
        <label className={s.field}><span>التاريخ</span><input className={s.input} type="date" min={addDays(todayIso(), 1)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className={s.field}><span>المقابِل</span><select className={s.input} value={by} onChange={(e) => setBy(e.target.value)}>{INTERVIEWERS.map((n) => (<option key={n}>{n}</option>))}</select></label>
      </div>
      {dateError && <em className={x.err}>{dateError}</em>}
      <fieldset className={x.choices}><legend>طريقة المقابلة</legend>{MODES.map((m) => (<button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>))}</fieldset>
      <fieldset className={x.slots}>
        <legend>الأوقات المتاحة</legend>
        {SLOTS.map((t) => (<button key={t} type="button" disabled={taken(t)} aria-pressed={time === t} onClick={() => setTime(t)}><span className={s.num}>{timeLabel(t)}</span>{taken(t) && <small>محجوز</small>}</button>))}
      </fieldset>
      {tried && !free && <em className={x.err}>اختر وقتاً متاحاً.</em>}
      <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending || !!dateError}>{pending ? 'جارٍ الحجز' : c.interview ? 'تغيير الموعد' : 'تحديد الموعد'}</button>
    </form>
  );
}

function Profile({ store, id }: { store: Store; id: string }) {
  const { go, href } = store;
  const [ask, setAsk] = useState<'reject' | 'cancel' | null>(null);
  const [tab, setTab] = useState<'score' | 'schedule'>('score');
  const c = store.people.find((p) => p.id === id);
  if (!c) return <NotFound what="المرشح" go={go} href={href} back="pipeline" />;
  const job = store.jobs.find((j) => j.id === c.jobId);
  const score = scoreOf(c);
  const at = stageIndex(c.stage);
  return (
    <>
      <Link className={x.back} to={href('pipeline')} go={() => go('pipeline')}>
        <Icon name="arrowR" size={18} />
        لوحة المرشحين
      </Link>
      <header className={x.profile}>
        <div className={x.profileWho}><Avatar name={c.name} /><div><h1>{c.name}</h1><p>{c.role}، خبرة <span className={s.num}>{c.years}</span> سنوات، {c.city}</p></div></div>
        <div className={x.bigScore}><strong className={s.num}>{score === null ? '–' : score.toFixed(1)}</strong><span>من 5 في <span className={s.num}>{c.scores.length}</span> تقييم</span></div>
        <ol className={x.track} aria-label={`المرحلة الحالية: ${STAGES[at].label}`}>{STAGES.map((st, i) => (<li key={st.id} className={i <= at ? x.done : ''} aria-current={i === at ? 'step' : undefined}>{st.label}</li>))}</ol>
      </header>

      {c.rejected && (
        <div className={x.warning} role="status"><span>هذا المرشح مستبعد من المسار.</span><button type="button" className={`${s.btn} ${s.sm}`} onClick={() => store.patch(c.id, { rejected: false })}>إعادة للمسار</button></div>
      )}

      <div className={x.split}>
        <div className={x.stackCol}>
          <section className={x.panel}>
            <h2>بيانات الطلب</h2>
            <dl className={x.facts}>
              <div><dt>المنصب</dt><dd>{job?.title}</dd></div>
              <div><dt>الجوال</dt><dd className={s.num}>{c.phone}</dd></div>
              <div><dt>المصدر</dt><dd>{c.source}</dd></div>
              <div><dt>تاريخ التقديم</dt><dd>{gDate(c.applied)}</dd></div>
            </dl>
            {!c.rejected && (
              <div className={x.actions}>
                <label className={s.field}>
                  <span>المرحلة</span>
                  <select className={s.input} value={c.stage} onChange={(e) => store.move(c, e.target.value as StageId)}>{STAGES.map((st) => (<option key={st.id} value={st.id}>{st.label}</option>))}</select>
                </label>
                <Link className={`${s.btn} ${s.btnPrimary}`} to={href('offer', c.id)} go={() => go('offer', c.id)}>{c.offer ? 'عرض الخطاب' : 'إعداد خطاب العرض'}</Link>
                {c.stage !== 'hired' && (<button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => setAsk('reject')}>استبعاد</button>)}
              </div>
            )}
          </section>

          <section className={x.panel}>
            <h2>بطاقات التقييم</h2>
            {c.scores.length ? (
              <ul className={x.scores}>
                {c.scores.map((sc) => (
                  <li key={sc.id}>
                    <div className={x.scoreTop}><b>{sc.by}</b><span className={`${x.verdict} ${x[sc.verdict]}`}>{VERDICTS[sc.verdict]}</span></div>
                    {CRITERIA.map((name, i) => (
                      <div key={name} className={x.meter}><span>{name}</span><i aria-hidden="true"><b style={{ inlineSize: `${sc.marks[i] * 20}%` }} /></i><span className={s.num}>{sc.marks[i]}/5</span></div>
                    ))}
                    <p>{sc.note}</p>
                    <small>{gDate(sc.date)}</small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={x.hollow}>لا تقييمات بعد. أضف أول بطاقة بعد المقابلة.</p>
            )}
          </section>
        </div>

        <section className={x.panel}>
          {c.interview && !c.rejected && (
            <div className={x.booked}>
              <Icon name="calendar" />
              <div><b>{gDate(c.interview.date, { weekday: 'long', day: 'numeric', month: 'long' })} <span className={s.num}>{timeLabel(c.interview.time)}</span></b><small>مقابلة {c.interview.mode} مع {c.interview.by}</small></div>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setAsk('cancel')}>إلغاء الموعد</button>
            </div>
          )}
          <div className={s.segmented} role="group" aria-label="إجراء على المرشح">
            <button type="button" aria-pressed={tab === 'score'} onClick={() => setTab('score')}>تقييم جديد</button>
            <button type="button" aria-pressed={tab === 'schedule'} onClick={() => setTab('schedule')}>جدولة مقابلة</button>
          </div>
          {c.rejected ? (
            <p className={x.hollow}>أعد المرشح إلى المسار لإضافة تقييم أو موعد.</p>
          ) : tab === 'score' ? (
            <Scorecard
              key={`${c.id}-${c.scores.length}`}
              onSave={(sc) => {
                store.patch(c.id, { scores: [sc, ...c.scores] });
                store.say('حُفظ التقييم');
              }}
            />
          ) : (
            <Scheduler key={c.id} c={c} store={store} />
          )}
        </section>
      </div>

      {ask && (
        <Dialog title={ask === 'reject' ? 'استبعاد المرشح' : 'إلغاء المقابلة'} onClose={() => setAsk(null)}>
          <p>{ask === 'reject' ? `سيخرج ${c.name} من المسار ويُلغى موعده. يمكنك إعادته لاحقاً.` : 'سيُحذف الموعد ويصبح الوقت متاحاً لمرشح آخر.'}</p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btn} onClick={() => setAsk(null)}>تراجع</button>
            <button
              type="button"
              className={`${s.btn} ${s.btnDanger}`}
              onClick={() => {
                store.patch(c.id, ask === 'reject' ? { rejected: true, interview: null } : { interview: null });
                store.say(ask === 'reject' ? 'استُبعد المرشح' : 'أُلغي الموعد');
                setAsk(null);
              }}
            >
              {ask === 'reject' ? 'استبعاد' : 'إلغاء الموعد'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── خطاب العرض ───────── */
function OfferEditor({ c, job, store }: { c: Candidate; job: Job; store: Store }) {
  const [salary, setSalary] = useState(String(c.offer?.salary ?? Math.round((job.min + job.max) / 2)));
  const [housing, setHousing] = useState(c.offer?.housing ?? 25);
  const [transport, setTransport] = useState(String(c.offer?.transport ?? 800));
  const [start, setStart] = useState(c.offer?.start ?? addDays(todayIso(), 30));
  const [probation, setProbation] = useState(c.offer?.probation ?? 3);
  const [valid, setValid] = useState(c.offer?.valid ?? 7);
  const [pending, run] = usePending();
  const base = Number(salary) || 0;
  const move = Number(transport);
  const allowance = Math.round((base * housing) / 100);
  const total = base + allowance + (move || 0);
  const locked = c.stage === 'hired';
  const errors = {
    salary: base < job.min || base > job.max ? `النطاق المعتمد للمنصب من ${sar(job.min)} إلى ${sar(job.max)}.` : '',
    transport: transport.trim() === '' || !(move >= 0) || move > 3000 ? 'أدخل بدلاً بين 0 و3000.' : '',
    start: !locked && (!start || start < addDays(todayIso(), 7)) ? 'المباشرة بعد 7 أيام على الأقل.' : '',
  };
  const invalid = Object.values(errors).some(Boolean);
  const offer: Offer = { salary: base, housing, transport: move || 0, start, probation, valid, sent: todayIso() };
  const letter = [
    `السادة المحترمون، ${c.name}`,
    `يسرنا أن نعرض عليك وظيفة ${job.title} في قسم ${job.dept} بمدينة ${job.city}.`,
    `الراتب الأساسي ${sar(base)}، وبدل السكن ${sar(allowance)}، وبدل النقل ${sar(move || 0)}، بإجمالي شهري ${sar(total)}.`,
    `تاريخ المباشرة ${start ? gDate(start, { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}، وفترة التجربة ${probation} أشهر.`,
    `هذا العرض صالح لمدة ${valid} أيام من تاريخ إرساله.`,
  ];
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    run(() => {
      store.patch(c.id, { offer, stage: 'offer' });
      store.say('أُرسل العرض وانتقل المرشح إلى مرحلة العرض');
    }, 900);
  };
  const copy = () => {
    const done = () => store.say('نُسخ نص العرض');
    const fail = () => store.say('تعذر النسخ من هذا المتصفح', 'err');
    if (navigator.clipboard) navigator.clipboard.writeText(letter.join('\n')).then(done, fail);
    else fail();
  };
  return (
    <div className={x.split}>
      <form className={`${x.panel} ${x.form}`} onSubmit={send} noValidate>
        <h2>شروط العرض</h2>
        <label className={s.field}>
          <span>الراتب الأساسي الشهري</span>
          <input className={s.input} inputMode="numeric" value={salary} disabled={locked} onChange={(e) => setSalary(e.target.value.replace(/\D/g, ''))} aria-invalid={!!errors.salary} />
          {errors.salary && <em className={x.err}>{errors.salary}</em>}
        </label>
        <label className={s.field}>
          <span>بدل السكن <b className={s.num}>{housing}%</b></span>
          <input className={x.range} type="range" min={0} max={35} step={5} value={housing} disabled={locked} onChange={(e) => setHousing(Number(e.target.value))} />
        </label>
        <label className={s.field}>
          <span>بدل النقل</span>
          <input className={s.input} inputMode="numeric" value={transport} disabled={locked} onChange={(e) => setTransport(e.target.value.replace(/\D/g, ''))} aria-invalid={!!errors.transport} />
          {errors.transport && <em className={x.err}>{errors.transport}</em>}
        </label>
        <label className={s.field}>
          <span>تاريخ المباشرة</span>
          <input className={s.input} type="date" value={start} disabled={locked} onChange={(e) => setStart(e.target.value)} aria-invalid={!!errors.start} />
          {errors.start && <em className={x.err}>{errors.start}</em>}
        </label>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>فترة التجربة</span>
            <select className={s.input} value={probation} disabled={locked} onChange={(e) => setProbation(Number(e.target.value))}><option value={3}>3 أشهر</option><option value={6}>6 أشهر</option></select>
          </label>
          <label className={s.field}>
            <span>صلاحية العرض</span>
            <select className={s.input} value={valid} disabled={locked} onChange={(e) => setValid(Number(e.target.value))}><option value={5}>5 أيام</option><option value={7}>7 أيام</option><option value={10}>10 أيام</option></select>
          </label>
        </div>
        {!locked && (<button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={invalid || pending || c.rejected}>{pending ? 'جارٍ الإرسال' : c.offer ? 'إرسال العرض المحدّث' : 'إرسال العرض'}</button>)}
        {c.offer && c.stage === 'offer' && !c.rejected && (
          <button type="button" className={x.amberBtn} onClick={() => store.move(c, 'hired')}>
            <Icon name="check" size={18} />
            تسجيل قبول العرض
          </button>
        )}
        {c.rejected && <em className={x.err}>المرشح مستبعد، أعده للمسار قبل الإرسال.</em>}
      </form>

      <article className={x.paper} aria-label="معاينة خطاب العرض">
        <header><b>خطاب عرض وظيفي</b><span>{gDate(c.offer?.sent ?? todayIso(), { day: 'numeric', month: 'long', year: 'numeric' })}</span></header>
        {letter.map((line, i) => (<p key={i}>{line}</p>))}
        <table>
          <tbody>
            <tr><th scope="row">الأساسي</th><td>{sar(base)}</td></tr>
            <tr><th scope="row">السكن</th><td>{sar(allowance)}</td></tr>
            <tr><th scope="row">النقل</th><td>{sar(move || 0)}</td></tr>
            <tr><th scope="row">الإجمالي الشهري</th><td>{sar(total)}</td></tr>
          </tbody>
        </table>
        <footer>
          <span>
            مدير التوظيف
            <b>{job.manager}</b>
          </span>
          <span>
            توقيع المرشح
            <b>{c.stage === 'hired' ? c.name : ' '}</b>
          </span>
        </footer>
        {c.offer && <span className={x.stamp}>{c.stage === 'hired' ? 'مقبول' : 'مُرسل'}</span>}
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={copy}>
          <Icon name="copy" size={16} />
          نسخ النص
        </button>
      </article>
    </div>
  );
}

function OfferPage({ store, id }: { store: Store; id: string }) {
  const { go, href, jobs, people } = store;
  if (id) {
    const c = people.find((p) => p.id === id);
    const job = jobs.find((j) => j.id === c?.jobId);
    if (!c || !job) return <NotFound what="المرشح" go={go} href={href} back="offer" />;
    return (
      <>
        <Link className={x.back} to={href('candidate', c.id)} go={() => go('candidate', c.id)}>
          <Icon name="arrowR" size={18} />
          ملف المرشح
        </Link>
        <h1 className={x.title}>عرض {c.name}</h1>
        <OfferEditor key={c.id} c={c} job={job} store={store} />
      </>
    );
  }
  const ready = people.filter((c) => !c.rejected && stageIndex(c.stage) >= 2);
  return (
    <>
      <h1 className={x.title}>خطابات العرض</h1>
      <p className={x.lead}>اختر مرشحاً وصل إلى المقابلة لإعداد خطابه.</p>
      {ready.length ? (
        <ul className={x.picker}>
          {ready.map((c) => (
            <li key={c.id}>
              <Link to={href('offer', c.id)} go={() => go('offer', c.id)}>
                <Avatar name={c.name} />
                <span><b>{c.name}</b><small>{jobs.find((j) => j.id === c.jobId)?.title}</small></span>
                <em className={c.offer ? x.sent : ''}>{c.stage === 'hired' ? 'مقبول' : c.offer ? 'أُرسل العرض' : 'لم يُعد بعد'}</em>
                <Icon name="chevL" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className={x.blank}><p>لا يوجد مرشح في مرحلة المقابلة أو بعدها.</p><Link className={s.btn} to={href('pipeline')} go={() => go('pipeline')}>فتح لوحة المرشحين</Link></div>
      )}
    </>
  );
}

/* ───────── المناصب ───────── */
const JOB_STATUS = { open: 'مفتوح', paused: 'متوقف مؤقتاً', closed: 'مغلق' } as const;

function JobForm({ onSave, onClose }: { onSave: (j: Job) => void; onClose: () => void }) {
  const [f, setF] = useState({ title: '', dept: '', city: 'الرياض', openings: '1', min: '', max: '', manager: INTERVIEWERS[0] });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const errors = {
    title: f.title.trim().length >= 3 ? '' : 'اكتب مسمى المنصب.',
    dept: f.dept.trim() ? '' : 'اكتب القسم.',
    openings: Number(f.openings) >= 1 && Number(f.openings) <= 20 ? '' : 'العدد بين 1 و20.',
    min: Number(f.min) >= 4000 ? '' : 'أقل راتب 4000.',
    max: Number(f.max) > Number(f.min) ? '' : 'يجب أن يزيد على الحد الأدنى.',
  };
  const field = (k: keyof typeof errors, label: string, numeric = false) => (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} inputMode={numeric ? 'numeric' : 'text'} value={f[k]} onChange={set(k)} aria-invalid={tried && !!errors[k]} />
      {tried && errors[k] && <em className={x.err}>{errors[k]}</em>}
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onSave({ id: uid(), title: f.title.trim(), dept: f.dept.trim(), city: f.city, openings: Number(f.openings), min: Number(f.min), max: Number(f.max), status: 'open', opened: todayIso(), manager: f.manager }));
  };
  return (
    <Dialog title="طلب توظيف جديد" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        {field('title', 'المسمى الوظيفي')}
        <div className={s.formGrid}>
          {field('dept', 'القسم')}
          <label className={s.field}>
            <span>المدينة</span>
            <select className={s.input} value={f.city} onChange={set('city')}>{['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها'].map((n) => (<option key={n}>{n}</option>))}</select>
          </label>
          {field('min', 'أدنى راتب', true)}
          {field('max', 'أعلى راتب', true)}
          {field('openings', 'عدد الشواغر', true)}
          <label className={s.field}><span>مدير التوظيف</span><select className={s.input} value={f.manager} onChange={set('manager')}>{INTERVIEWERS.map((n) => (<option key={n}>{n}</option>))}</select></label>
        </div>
        <div className={x.dialogActions}>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الإنشاء' : 'فتح المنصب'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function Jobs({ store, setJobs }: { store: Store; setJobs: (fn: (j: Job[]) => Job[]) => void }) {
  const { jobs, people, go, href } = store;
  const [filter, setFilter] = useState<'all' | Job['status']>('all');
  const [creating, setCreating] = useState(false);
  const [closing, setClosing] = useState<Job | null>(null);
  const list = jobs.filter((j) => filter === 'all' || j.status === filter);
  const setStatus = (id: string, status: Job['status']) => setJobs((all) => all.map((j) => (j.id === id ? { ...j, status } : j)));
  return (
    <>
      <div className={x.pageTop}>
        <h1 className={x.title}>طلبات التوظيف</h1>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setCreating(true)}>
          <Icon name="plus" size={18} />
          منصب جديد
        </button>
      </div>
      <div className={s.segmented} role="group" aria-label="تصفية حسب الحالة">
        {(['all', 'open', 'paused', 'closed'] as const).map((k) => (<button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{k === 'all' ? 'الكل' : JOB_STATUS[k]}</button>))}
      </div>
      {list.length ? (
        <ul className={x.jobs}>
          {list.map((j) => {
            const mine = people.filter((c) => c.jobId === j.id && !c.rejected);
            const filled = mine.filter((c) => c.stage === 'hired').length;
            return (
              <li key={j.id} className={x[j.status]}>
                <div className={x.jobMain}><h2>{j.title}</h2><p>{j.dept}، {j.city}. مدير التوظيف {j.manager}</p><p>من {sar(j.min)} إلى {sar(j.max)}</p></div>
                <div className={x.seats}>
                  <span>شُغل <span className={s.num}>{filled}</span> من <span className={s.num}>{j.openings}</span></span>
                  <div aria-hidden="true">
                    {Array.from({ length: j.openings }, (_, i) => (
                      <i key={i} className={i < filled ? x.seatOn : ''} />
                    ))}
                  </div>
                  <small><span className={s.num}>{mine.length}</span> مرشحاً، مفتوح منذ <span className={s.num}>{waited(j.opened)}</span> يوم</small>
                </div>
                <div className={x.jobActions}>
                  <b>{JOB_STATUS[j.status]}</b>
                  <Link className={`${s.btn} ${s.sm}`} to={href('pipeline', j.id)} go={() => go('pipeline', j.id)}>عرض المسار</Link>
                  {j.status !== 'closed' && (
                    <>
                      <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setStatus(j.id, j.status === 'open' ? 'paused' : 'open')}>{j.status === 'open' ? 'إيقاف مؤقت' : 'استئناف'}</button>
                      <button type="button" className={`${s.btn} ${s.sm} ${s.btnDanger}`} onClick={() => setClosing(j)}>إغلاق</button>
                    </>
                  )}
                  {j.status === 'closed' && (<button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setStatus(j.id, 'open')}>إعادة فتح</button>)}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={x.blank}><p>لا توجد مناصب بهذه الحالة.</p><button type="button" className={s.btn} onClick={() => setFilter('all')}>عرض الكل</button></div>
      )}
      {creating && (
        <JobForm
          onClose={() => setCreating(false)}
          onSave={(j) => {
            setJobs((all) => [j, ...all]);
            setCreating(false);
            setFilter('all');
            store.say('فُتح المنصب الجديد');
          }}
        />
      )}
      {closing && (
        <Dialog title="إغلاق المنصب" onClose={() => setClosing(null)}>
          <p>لن يقبل منصب «{closing.title}» مرشحين جدداً. يبقى المرشحون الحاليون في المسار.</p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btn} onClick={() => setClosing(null)}>تراجع</button>
            <button
              type="button"
              className={`${s.btn} ${s.btnDanger}`}
              onClick={() => {
                setStatus(closing.id, 'closed');
                setClosing(null);
                store.say('أُغلق المنصب');
              }}
            >
              إغلاق المنصب
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── تحليل المصادر ───────── */
function Sources({ store }: { store: Store }) {
  const [days, setDays] = useState(0);
  const pool = store.people.filter((c) => !days || waited(c.applied) <= days);
  const rows = SOURCES.map((name) => {
    const mine = pool.filter((c) => c.source === name);
    const interviews = mine.filter((c) => stageIndex(c.stage) >= 2).length;
    const hired = mine.filter((c) => c.stage === 'hired').length;
    return { name, total: mine.length, interviews, hired, quality: mine.length ? Math.round((interviews / mine.length) * 100) : 0 };
  }).sort((a, b) => b.total - a.total);
  const max = Math.max(1, ...rows.map((r) => r.total));
  const best = [...rows].filter((r) => r.total >= 2).sort((a, b) => b.quality - a.quality)[0];
  return (
    <>
      <h1 className={x.title}>مصادر المرشحين</h1>
      <p className={x.lead}>{best ? `أعلى نسبة وصول إلى المقابلة من ${best.name}: ${best.quality}%.` : 'لا تكفي البيانات للمقارنة في هذه الفترة.'}</p>
      <div className={s.segmented} role="group" aria-label="الفترة">
        {[
          [14, 'آخر 14 يوماً'],
          [30, 'آخر 30 يوماً'],
          [0, 'كل الفترة'],
        ].map(([v, label]) => (<button key={v} type="button" aria-pressed={days === v} onClick={() => setDays(v as number)}>{label}</button>))}
      </div>
      {pool.length ? (
        <>
          <section className={x.panel}>
            <h2>من المتقدم إلى التعيين</h2>
            <div className={x.chart} role="img" aria-label={rows.map((r) => `${r.name}: ${r.total} متقدم، ${r.interviews} مقابلة، ${r.hired} تعيين`).join('. ')}>
              {rows.map((r) => (
                <div key={r.name} className={x.chartRow}>
                  <span>{r.name}</span>
                  <div>
                    <i className={x.barAll} style={{ inlineSize: `${(r.total / max) * 100}%` }} />
                    <i className={x.barMid} style={{ inlineSize: `${(r.interviews / max) * 100}%` }} />
                    <i className={x.barWin} style={{ inlineSize: `${(r.hired / max) * 100}%` }} />
                  </div>
                  <b className={s.num}>{r.total}</b>
                </div>
              ))}
            </div>
            <ul className={x.legend}><li className={x.keyAll}>متقدمون</li><li className={x.keyMid}>بلغوا المقابلة</li><li className={x.keyWin}>عُيّنوا</li></ul>
          </section>
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead><tr><th scope="col">المصدر</th><th scope="col">وصول للمقابلة</th><th scope="col">تعيينات</th><th scope="col">تكلفة الربع</th><th scope="col">تكلفة المقابلة الواحدة</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">{r.name}</th>
                    <td className={s.num}>{r.quality}%</td>
                    <td className={s.num}>{r.hired}</td>
                    <td>{sar(SOURCE_COST[r.name])}</td>
                    <td>{r.interviews ? sar(Math.round(SOURCE_COST[r.name] / r.interviews)) : 'لا مقابلات'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className={x.blank}><p>لا متقدمين في هذه الفترة.</p><button type="button" className={s.btn} onClick={() => setDays(0)}>عرض كل الفترة</button></div>
      )}
    </>
  );
}

/* ───────── إضافة مرشح ───────── */
function AddCandidate({ jobs, initialJob, onSave, onClose }: { jobs: Job[]; initialJob: string; onSave: (c: Candidate) => void; onClose: () => void }) {
  const open = jobs.filter((j) => j.status === 'open');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [jobId, setJobId] = useState(open.some((j) => j.id === initialJob) ? initialJob : (open[0]?.id ?? ''));
  const [source, setSource] = useState<Source>('موقع الشركة');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors = {
    name: name.trim().split(/\s+/).length >= 2 ? '' : 'اكتب الاسم الأول واسم العائلة.',
    phone: /^05\d{8}$/.test(phone) ? '' : 'رقم من 10 خانات يبدأ بـ 05.',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.phone || !jobId) return;
    run(() => onSave({ id: uid(), jobId, name: name.trim(), city: jobs.find((j) => j.id === jobId)?.city ?? 'الرياض', phone, source, stage: 'applied', rejected: false, applied: todayIso(), years: 2, role: 'متقدم جديد', scores: [], interview: null, offer: null }));
  };
  return (
    <Dialog title="إضافة مرشح" onClose={onClose}>
      {open.length ? (
        <form className={x.form} onSubmit={submit} noValidate>
          <label className={s.field}>
            <span>الاسم الكامل</span>
            <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} />
            {tried && errors.name && <em className={x.err}>{errors.name}</em>}
          </label>
          <label className={s.field}>
            <span>رقم الجوال</span>
            <input className={s.input} inputMode="tel" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!errors.phone} />
            {tried && errors.phone && <em className={x.err}>{errors.phone}</em>}
          </label>
          <label className={s.field}><span>المنصب</span><select className={s.input} value={jobId} onChange={(e) => setJobId(e.target.value)}>{open.map((j) => (<option key={j.id} value={j.id}>{j.title}</option>))}</select></label>
          <label className={s.field}><span>المصدر</span><select className={s.input} value={source} onChange={(e) => setSource(e.target.value as Source)}>{SOURCES.map((n) => (<option key={n}>{n}</option>))}</select></label>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'إضافة إلى المسار'}</button>
        </form>
      ) : (
        <p>لا يوجد منصب مفتوح. افتح منصباً من صفحة المناصب أولاً.</p>
      )}
    </Dialog>
  );
}

/* ───────── الهيكل ───────── */
const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'pipeline', label: 'المرشحون', icon: 'users' },
  { id: 'jobs', label: 'المناصب', icon: 'briefcase' },
  { id: 'offer', label: 'العروض', icon: 'doc' },
  { id: 'sources', label: 'المصادر', icon: 'pie' },
];
const TITLES: Record<Page, string> = { pipeline: 'المرشحون', jobs: 'المناصب', candidate: 'ملف مرشح', offer: 'خطاب العرض', sources: 'المصادر' };

export default function Tawzif() {
  const { page, param, go, href } = useRoute<Page>('tawzif', PAGES, 'pipeline');
  useTitle(`${TITLES[page]} — توظيف`);
  const [jobs, setJobs] = usePersisted<Job[]>('tawzif:jobs', seedJobs);
  const [people, setPeople] = usePersisted<Candidate[]>('tawzif:people', seedCandidates);
  const [toast, say] = useToast();
  const [adding, setAdding] = useState(false);
  const [undo, setUndo] = useState<{ id: string; name: string; from: StageId; to: StageId } | null>(null);

  const patch = (id: string, change: Partial<Candidate>) => setPeople((all) => all.map((c) => (c.id === id ? { ...c, ...change } : c)));
  const move = (c: Candidate, stage: StageId) => {
    if (stage === c.stage) return;
    if (stage === 'hired' && !c.offer) {
      say('أرسل خطاب العرض قبل تسجيل التعيين', 'err');
      return;
    }
    patch(c.id, { stage });
    setUndo({ id: c.id, name: c.name, from: c.stage, to: stage });
  };
  const store: Store = { jobs, people, patch, move, say, go, href };
  const active = page === 'candidate' ? 'pipeline' : page;

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>
          <span aria-hidden="true"><i /><i /><i /></span>
          توظيف
        </span>
        <nav className={x.nav} aria-label="أقسام النظام">{NAV.map((n) => (<Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id}><Icon name={n.icon} size={20} /><span>{n.label}</span></Link>))}</nav>
        <span className={x.who}>ريم الشهري، مسؤولة الاستقطاب</span>
      </header>

      <main className={x.main} key={page}>
        {page === 'pipeline' && <Pipeline store={store} jobId={param} onAdd={() => setAdding(true)} />}
        {page === 'jobs' && <Jobs store={store} setJobs={setJobs} />}
        {page === 'candidate' && <Profile key={param} store={store} id={param} />}
        {page === 'offer' && <OfferPage store={store} id={param} />}
        {page === 'sources' && <Sources store={store} />}
      </main>

      {undo && (
        <div className={x.undo} role="status">
          <span>نُقل {undo.name} إلى {STAGES[stageIndex(undo.to)].label}</span>
          <button
            type="button"
            onClick={() => {
              patch(undo.id, { stage: undo.from });
              setUndo(null);
            }}
          >
            تراجع
          </button>
          <button type="button" onClick={() => setUndo(null)} aria-label="إخفاء"><Icon name="x" size={16} /></button>
        </div>
      )}
      {adding && (
        <AddCandidate
          jobs={jobs}
          initialJob={param}
          onClose={() => setAdding(false)}
          onSave={(c) => {
            setPeople((all) => [c, ...all]);
            setAdding(false);
            say('أُضيف المرشح إلى مرحلة التقديم');
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}
