import '@fontsource/reem-kufi/600.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, Toast } from '../ui';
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
  'موقع الشركة': 1150,
  'منصة وظائف': 6785,
  'ترشيح موظف': 2940,
  'معرض توظيف': 5290,
  'استقطاب مباشر': 4312,
};

// company profile: `own` is set once the visitor enters their company
interface Org { company: string; team: string[]; own: boolean; }
const SAMPLE_ORG: Org = { company: 'شركة مدار الخليج للخدمات', team: ['ريم الشهري', 'ماجد العتيبي', 'هند القحطاني', 'سلطان الدوسري'], own: false };
const SLOTS = [540, 600, 660, 780, 840, 900];
const MODES = ['حضوري', 'مرئي', 'هاتفي'] as const;
const CRITERIA = ['الخبرة المهنية', 'حل المشكلات', 'التواصل', 'الملاءمة للفريق'];
const VERDICTS = { yes: 'أوصي بالمتابعة', hold: 'متردد', no: 'لا أوصي' } as const;
type Verdict = keyof typeof VERDICTS;

interface Job { id: string; title: string; dept: string; city: string; openings: number; min: number; max: number; status: 'open' | 'paused' | 'closed'; opened: string; manager: string; ref: string; }
interface Score { id: string; by: string; date: string; marks: number[]; verdict: Verdict; note: string; }
interface Interview { date: string; time: number; by: string; mode: (typeof MODES)[number]; }
interface Offer { salary: number; housing: number; transport: number; start: string; probation: number; valid: number; sent: string; ref: string; }
interface Candidate {
  id: string;
  ref: string;
  jobId: string;
  name: string;
  city: string;
  phone: string;
  source: Source;
  stage: StageId;
  rejected: boolean;
  applied: string;
  years: number | null;
  role: string;
  scores: Score[];
  interview: Interview | null;
  offer: Offer | null;
}

const ago = (n: number) => addDays(todayIso(), -n);
// Friday and Saturday are off
const isWeekend = (iso: string) => [5, 6].includes(new Date(`${iso}T00:00:00`).getDay());
/** The n-th working day after today. */
function workday(n: number) {
  let d = todayIso();
  for (let left = n; left > 0; ) {
    d = addDays(d, 1);
    if (!isWeekend(d)) left -= 1;
  }
  return d;
}

const seedJobs = (): Job[] => [
  { id: 'fe', title: 'مطوّر واجهات أمامية', dept: 'التقنية', city: 'الرياض', openings: 2, min: 13000, max: 19000, status: 'open', opened: ago(41), manager: 'ماجد العتيبي', ref: 'REQ-2611-014' },
  { id: 'acc', title: 'محاسب أول', dept: 'المالية', city: 'جدة', openings: 1, min: 11000, max: 15000, status: 'open', opened: ago(28), manager: 'هند القحطاني', ref: 'REQ-2611-019' },
  { id: 'ops', title: 'منسّق عمليات', dept: 'العمليات', city: 'الدمام', openings: 3, min: 8000, max: 11000, status: 'open', opened: ago(19), manager: 'سلطان الدوسري', ref: 'REQ-2612-003' },
  { id: 'hr', title: 'أخصائي موارد بشرية', dept: 'الموارد البشرية', city: 'الرياض', openings: 1, min: 10000, max: 13500, status: 'paused', opened: ago(55), manager: 'ريم الشهري', ref: 'REQ-2610-008' },
];

type Row = [string, string, string, string, Source, StageId, number, number, string, boolean?];
const ROWS: Row[] = [
  ['c1', 'fe', 'عبدالرحمن بن محمد آل عبدالوهاب', 'الرياض', 'ترشيح موظف', 'interview', 16, 5, 'مطوّر واجهات'],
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
  ['c14', 'ops', 'رغد الخالدي', 'الجبيل', 'موقع الشركة', 'applied', 5, 1, ''],
  ['c15', 'ops', 'ناصر العسيري', 'الدمام', 'منصة وظائف', 'applied', 11, 2, 'مساعد إداري', true],
  ['c16', 'hr', 'شهد المالكي', 'الرياض', 'موقع الشركة', 'screening', 34, 4, 'منسّقة توظيف'],
];
// hand-written per candidate: application number and mobile (one applicant left it out)
const CONTACT: [string, string][] = [
  ['APP-0387', '0504418263'], ['APP-0341', '0556093174'], ['APP-0409', '0538820517'], ['APP-0421', ''],
  ['APP-0312', '0502367948'], ['APP-0412', '0591145802'], ['APP-0394', '0547702391'], ['APP-0402', '0563318470'],
  ['APP-0415', '0509954026'], ['APP-0369', '0555276138'], ['APP-0405', '0533609815'], ['APP-0424', '0598431267'],
  ['APP-0377', '0506182394'], ['APP-0410', '0544957021'], ['APP-0398', '0567024583'], ['APP-0329', '0531786640'],
];
const card = (id: string, by: string, days: number, marks: number[], verdict: Verdict, note: string): Score => ({ id: `${id}-s`, by, date: ago(days), marks, verdict, note });
const SCORES: Record<string, Score[]> = {
  c2: [card('c2', 'ماجد العتيبي', 12, [4, 5, 4, 4], 'yes', 'بنت لوحة تحكم كاملة وشرحت قراراتها بوضوح. فترة الإشعار لدى جهة عملها 30 يوماً.'), { ...card('c2', 'هند القحطاني', 10, [4, 4, 5, 3], 'yes', 'تشرح للفريق غير التقني دون تعقيد. تحتاج وقتاً على الاختبارات الآلية.'), id: 'c2-s2' }],
  c5: [card('c5', 'ماجد العتيبي', 29, [5, 4, 5, 4], 'yes', 'قاد فريقاً من 4 مطورين سنتين. يطلب المباشرة بعد إجازته.')],
  c10: [card('c10', 'هند القحطاني', 13, [4, 3, 3, 2], 'hold', 'خبرتها في الإشراف أكثر من الإقفال الشهري. تتوقع 16,000 وهو أعلى من النطاق.')],
  c13: [card('c13', 'سلطان الدوسري', 12, [4, 3, 3, 5], 'yes', 'أدار ورديتين في مستودع أغذية. راتبه الحالي 8,900 ويقبل العمل بالمناوبة.')],
};
// salary, approved days ago, reference
const OFFERS: Record<string, [number, number, string]> = { c2: [17500, 2, 'OF-2612-07'], c5: [18250, 26, 'OF-2611-18'], c13: [9750, 9, 'OF-2612-02'] };
const seedCandidates = (): Candidate[] =>
  ROWS.map(([id, jobId, name, city, source, stage, days, years, role, rejected], i) => {
    const offer = OFFERS[id];
    return {
      id,
      ref: CONTACT[i][0],
      jobId,
      name,
      city,
      source,
      stage,
      years,
      role,
      rejected: !!rejected,
      applied: ago(days),
      phone: CONTACT[i][1],
      scores: SCORES[id] ?? [],
      interview: id === 'c1' ? { date: workday(1), time: 600, by: 'ماجد العتيبي', mode: 'حضوري' } : id === 'c7' ? { date: workday(3), time: 780, by: 'هند القحطاني', mode: 'مرئي' } : null,
      offer: offer ? { salary: offer[0], housing: 25, transport: 800, start: addDays(todayIso(), id === 'c5' ? 6 : 21), probation: 90, valid: 7, sent: ago(offer[1]), ref: offer[2] } : null,
    };
  });
const avg = (marks: number[]) => marks.reduce((a, b) => a + b, 0) / marks.length;
const scoreOf = (c: Candidate) => (c.scores.length ? avg(c.scores.flatMap((sc) => sc.marks)) : null);
const waited = (iso: string) => Math.max(0, Math.round((Date.parse(todayIso()) - Date.parse(iso)) / 86_400_000));
const days = (n: number) => arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوماً');
const since = (iso: string) => (waited(iso) ? `منذ ${days(waited(iso))}` : 'اليوم');
const experience = (n: number | null) => (n === null ? '' : n === 0 ? 'دون خبرة سابقة' : `خبرة ${arCount(n, 'سنة واحدة', 'سنتين', 'سنوات', 'سنة')}`);
const isExpired = (o: Offer) => waited(o.sent) > o.valid;
const monthlyTotal = (o: Offer) => o.salary + Math.round((o.salary * o.housing) / 100) + o.transport;
/** Date recorded against a stage on the file, if any. */
const stampDate = (c: Candidate, stage: StageId) =>
  ({ applied: c.applied, screening: c.scores[0]?.date, interview: c.interview?.date, offer: c.offer?.sent, hired: undefined })[stage];
const filledSeats = (people: Candidate[], jobId: string) => people.filter((c) => c.jobId === jobId && !c.rejected && c.stage === 'hired').length;
/** Arabic digits, spaces and +966 to the local 05xxxxxxxx form. */
const normalizePhone = (raw: string) =>
  raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/\D/g, '')
    .replace(/^(00966|966)0?/, '0')
    .replace(/^5/, '05');
function copyText(text: string, ok: string, say: Say) {
  const fail = () => say('تعذر النسخ، انسخ النص يدوياً', 'err');
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => say(ok), fail);
  else fail();
}
type Nav = { go: (p: Page, param?: string) => void; href: (p: Page, param?: string) => string };
type Say = (text: string, tone?: 'ok' | 'err') => void;
interface Store extends Nav {
  jobs: Job[];
  people: Candidate[];
  patch: (id: string, change: Partial<Candidate>) => void;
  move: (c: Candidate, stage: StageId) => void;
  say: Say;
  org: Org;
}

function NotFound({ what, go, href, back }: Nav & { what: string; back: Page }) {
  return (
    <section className={x.blank}><h1>{what} غير موجود</h1><p>ربما حُذف أو أن الرابط غير صحيح.</p><Link className={`${x.btn} ${x.primary}`} to={href(back)} go={() => go(back)}>العودة</Link></section>
  );
}

/* ───────── سجل المرشحين ───────── */
interface Drag { id: string; px: number; py: number; over: StageId | null; }

function Entry({ c, job, store, onGrab, lifted }: { c: Candidate; job?: Job; store: Store; onGrab: (e: ReactPointerEvent<HTMLButtonElement>) => void; lifted: boolean }) {
  const score = scoreOf(c);
  return (
    <tr className={`${x.entry} ${lifted ? x.lifted : ''}`}>
      <td className={x.cGrip}><button type="button" className={x.grip} aria-label={`اسحب ${c.name} إلى مرحلة أخرى، أو استخدم قائمة النقل`} onPointerDown={onGrab}><span aria-hidden="true" /></button></td>
      <th scope="row" className={x.cName}>
        <Link to={store.href('candidate', c.id)} go={() => store.go('candidate', c.id)}>{c.name}</Link>
        <small>{c.role || 'المسمى لم يُسجّل'}</small>
        {c.interview && c.interview.date < todayIso() && <small className={x.pending}>بانتظار التقييم</small>}
        {c.stage === 'offer' && c.offer && isExpired(c.offer) && <small className={x.pending}>انتهت الصلاحية</small>}
      </th>
      <td className={x.cJob}>{job?.title}</td>
      <td className={x.cSource}>{c.source}</td>
      <td className={x.cDays}>{since(c.applied)}</td>
      <td className={x.cScore}>{score === null ? <span className={x.none}>دون تقييم</span> : <><span className={x.scoreWord}>التقييم </span><span className={x.num}>{score.toFixed(1)}</span></>}</td>
      <td className={x.cStage}><select className={x.input} aria-label={`نقل ${c.name} إلى مرحلة`} value={c.stage} onChange={(e) => store.move(c, e.target.value as StageId)}>{STAGES.map((st) => (<option key={st.id} value={st.id}>{st.label}</option>))}</select></td>
    </tr>
  );
}

function Pipeline({ store, jobId, onAdd, onPaste }: { store: Store; jobId: string; onAdd: () => void; onPaste: () => void }) {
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
  const active = pool.filter((c) => !c.rejected && c.stage !== 'hired').length;
  const thisWeek = upcoming.filter((c) => c.interview!.date <= addDays(todayIso(), 7)).length;
  const waiting = pool.filter((c) => c.interview && !c.rejected && c.interview.date < todayIso());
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
      {!jobs.length ? (
        <div className={x.blank}><h1>أضف أول منصب</h1><Link className={`${x.btn} ${x.primary}`} to={href('jobs')} go={() => go('jobs')}>افتح المناصب</Link></div>
      ) : (
      <>
      <div className={x.pageTop}>
        <div>
          <h1>{job ? job.title : 'سجل المرشحين'}</h1>
          <p className={x.summary}>{active ? arCount(active, 'طلب نشط واحد', 'طلبان نشطان', 'طلبات نشطة', 'طلباً نشطاً') : 'لا طلبات نشطة'}، {thisWeek ? arCount(thisWeek, 'مقابلة واحدة', 'مقابلتان', 'مقابلات', 'مقابلة') : 'لا مقابلات'} هذا الأسبوع</p>
        </div>
        <div className={x.topActions}>
          <button type="button" className={x.btn} onClick={onPaste}>لصق قائمة</button>
          <button type="button" className={`${x.btn} ${x.primary}`} onClick={onAdd}>
            <Icon name="plus" size={18} />
            إضافة مرشح
          </button>
        </div>
      </div>

      <div className={x.filters}>
        <label className={x.search}><Icon name="search" size={18} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالاسم أو المسمى أو المدينة" aria-label="بحث في المرشحين" /></label>
        <select className={x.input} value={jobId} aria-label="تصفية حسب المنصب" onChange={(e) => go('pipeline', e.target.value || undefined)}>
          <option value="">كل المناصب</option>
          {jobs.map((j) => (<option key={j.id} value={j.id}>{j.title}</option>))}
        </select>
        {focus && (<button type="button" className={x.btn} onClick={() => setFocus(null)}>عرض كل المراحل</button>)}
      </div>

      <div className={x.strip} role="group" aria-label="مراحل التوظيف">
        {STAGES.map((st) => (
          <button key={st.id} type="button" aria-pressed={focus === st.id} onClick={() => setFocus(focus === st.id ? null : st.id)}>
            <span>{st.label}</span>
            <b className={x.num}>{shown.filter((c) => c.stage === st.id).length}</b>
          </button>
        ))}
      </div>

      {q && !shown.length ? (
        <div className={x.blank}><p>لا يوجد مرشح يطابق «{q}».</p><button type="button" className={x.btn} onClick={() => setQuery('')}>مسح البحث</button></div>
      ) : (
        <div className={x.sheet}>
          <table className={x.register}>
            <thead>
              <tr><th scope="col"><span className={x.srOnly}>سحب</span></th><th scope="col">الاسم والمسمى</th><th scope="col">المنصب</th><th scope="col">المصدر</th><th scope="col">التقديم</th><th scope="col">التقييم</th><th scope="col">المرحلة</th></tr>
            </thead>
            {STAGES.filter((st) => !focus || st.id === focus).map((st) => {
              const list = shown.filter((c) => c.stage === st.id);
              return (
                <tbody key={st.id} data-stage={st.id} className={drag?.over === st.id ? x.over : undefined}>
                  <tr className={x.stageRow}><th colSpan={7} scope="rowgroup">{st.label} <span className={x.num}>{list.length}</span></th></tr>
                  {list.length ? (
                    list.map((c) => (<Entry key={c.id} c={c} job={jobs.find((j) => j.id === c.jobId)} store={store} onGrab={grab(c)} lifted={drag?.id === c.id} />))
                  ) : (
                    <tr className={x.dropRow}><td colSpan={7}>لا أحد في هذه المرحلة</td></tr>
                  )}
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      <div className={x.under}>
        <section>
          <h2>المقابلات القادمة</h2>
          {waiting.length > 0 && (
            <ul className={x.plain}>
              {waiting.map((c) => (
                <li key={c.id}><Link to={href('candidate', c.id)} go={() => go('candidate', c.id)}>{c.name}</Link><span className={x.pending}>بانتظار التقييم</span></li>
              ))}
            </ul>
          )}
          {upcoming.length ? (
            <ul className={x.agenda}>
              {upcoming.map((c) => (
                <li key={c.id}>
                  <time>{gDate(c.interview!.date, { weekday: 'short', day: 'numeric', month: 'short' })}<b className={x.num}>{timeLabel(c.interview!.time)}</b></time>
                  <div><Link to={href('candidate', c.id)} go={() => go('candidate', c.id)}>{c.name}</Link><small>{c.interview!.mode} مع {c.interview!.by}</small></div>
                </li>
              ))}
            </ul>
          ) : (
            <p className={x.hollow}>لا مقابلات مجدولة</p>
          )}
        </section>
        <section>
          <h2>مستبعدون</h2>
          {rejected.length ? (
            <ul className={x.plain}>
              {rejected.map((c) => (
                <li key={c.id}>
                  <Link to={href('candidate', c.id)} go={() => go('candidate', c.id)}>{c.name}</Link>
                  <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => store.patch(c.id, { rejected: false })}>أعد للمسار</button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={x.hollow}>لم يُستبعد أحد.</p>
          )}
        </section>
      </div>

      </>
      )}

      {drag && dragged && (<div className={x.ghost} style={{ transform: `translate(${drag.px}px, ${drag.py}px)` }} aria-hidden="true"><div>{dragged.name}</div></div>)}
    </div>
  );
}

/* ───────── ملف المرشح ───────── */
function Scorecard({ team, onSave }: { team: string[]; onSave: (sc: Score) => void }) {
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
      <label className={x.field}>
        <span>المقيّم</span>
        <select className={x.input} value={by} onChange={(e) => setBy(e.target.value)} aria-invalid={tried && !!errors.by}><option value="">اختر</option>{team.map((n) => (<option key={n}>{n}</option>))}</select>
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
      <label className={x.field}>
        <span>ملاحظات المقابلة</span>
        <textarea className={x.input} rows={3} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={tried && !!errors.note} />
        {tried && errors.note && <em className={x.err}>{errors.note}</em>}
      </label>
      <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'احفظ التقييم'}</button>
    </form>
  );
}

function Scheduler({ c, store }: { c: Candidate; store: Store }) {
  const [date, setDate] = useState(c.interview && c.interview.date > todayIso() ? c.interview.date : workday(1));
  const [by, setBy] = useState(c.interview?.by ?? store.org.team[0]);
  const [mode, setMode] = useState<Interview['mode']>(c.interview?.mode ?? 'حضوري');
  const [time, setTime] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const taken = (t: number) => store.people.some((p) => p.id !== c.id && !p.rejected && p.interview?.date === date && p.interview.by === by && p.interview.time === t);
  const dateError = !date ? 'حدّد التاريخ.' : date <= todayIso() ? 'اختر يوماً بعد اليوم.' : isWeekend(date) ? 'الجمعة والسبت عطلة، اختر من الأحد إلى الخميس.' : '';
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
      <div className={x.formGrid}>
        <label className={x.field}><span>التاريخ</span><input className={x.input} type="date" min={addDays(todayIso(), 1)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className={x.field}><span>المقابِل</span><select className={x.input} value={by} onChange={(e) => setBy(e.target.value)}>{store.org.team.map((n) => (<option key={n}>{n}</option>))}</select></label>
      </div>
      {dateError && <em className={x.err}>{dateError}</em>}
      <fieldset className={x.choices}><legend>طريقة المقابلة</legend>{MODES.map((m) => (<button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>))}</fieldset>
      <fieldset className={x.slots}>
        <legend>الأوقات المتاحة</legend>
        {SLOTS.map((t) => (<button key={t} type="button" disabled={taken(t)} aria-pressed={time === t} onClick={() => setTime(t)}><span className={x.num}>{timeLabel(t)}</span>{taken(t) && <small>محجوز</small>}</button>))}
      </fieldset>
      {tried && !free && <em className={x.err}>اختر وقتاً متاحاً.</em>}
      <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending || !!dateError}>{pending ? 'جارٍ الحجز' : c.interview ? 'غيّر الموعد' : 'جدول'}</button>
    </form>
  );
}

function Profile({ store, id }: { store: Store; id: string }) {
  const { go, href } = store;
  const [ask, setAsk] = useState<'reject' | 'cancel' | null>(null);
  const [editing, setEditing] = useState(false);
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
        سجل المرشحين
      </Link>
      <header className={x.fileHead}>
        <h1>{c.name}</h1>
        <p>{[c.role, experience(c.years), c.city].filter(Boolean).join('، ')}</p>
        <p className={x.ref}>ملف <span className={x.num}>{c.ref}</span>، طلب التوظيف <span className={x.num}>{job?.ref}</span></p>
      </header>
      <ol className={x.slip} aria-label={`خانات التأشير، المرحلة الحالية: ${STAGES[at].label}`}>
        {STAGES.map((st, i) => {
          const current = i === at;
          const reached = i <= at;
          const date = stampDate(c, st.id);
          return (
            <li key={st.id} className={current ? x.now : reached ? x.signed : x.blankBox} aria-current={current ? 'step' : undefined}>
              <span>{st.label}</span>
              {current && c.rejected ? (
                <b className={x.no}>مستبعد</b>
              ) : reached ? (
                <>
                  <Icon name="check" size={18} />
                  <small>{date ? gDate(date, { day: 'numeric', month: 'short' }) : 'دون تاريخ'}</small>
                </>
              ) : null}
            </li>
          );
        })}
      </ol>

      {c.rejected && (
        <div className={x.warning} role="status"><span>هذا المرشح مستبعد من المسار.</span><button type="button" className={`${x.btn} ${x.sm}`} onClick={() => store.patch(c.id, { rejected: false })}>أعد للمسار</button></div>
      )}

      <div className={x.split}>
        <div className={x.stackCol}>
          <section>
            <h2>بيانات الطلب</h2>
            <dl className={x.facts}>
              <div><dt>المنصب</dt><dd>{job?.title}</dd></div>
              <div><dt>الجوال</dt><dd className={x.num}>{c.phone || 'لم يُسجّل'}</dd></div>
              <div><dt>المسمى الحالي</dt><dd>{c.role || 'لم يُسجّل'}</dd></div>
              <div><dt>المصدر</dt><dd>{c.source}</dd></div>
              <div><dt>تاريخ التقديم</dt><dd>{gDate(c.applied)}</dd></div>
            </dl>
            <button type="button" className={`${x.btn} ${x.sm} ${x.editBtn}`} onClick={() => setEditing(true)}>تعديل البيانات</button>
            {!c.rejected && (
              <div className={x.actions}>
                <label className={x.field}>
                  <span>المرحلة</span>
                  <select className={x.input} value={c.stage} onChange={(e) => store.move(c, e.target.value as StageId)}>{STAGES.map((st) => (<option key={st.id} value={st.id}>{st.label}</option>))}</select>
                </label>
                {at >= 2 && <Link className={`${x.btn} ${x.primary}`} to={href('offer', c.id)} go={() => go('offer', c.id)}>{c.offer ? 'خطاب العرض' : 'جهّز العرض'}</Link>}
                {c.stage !== 'hired' && (<button type="button" className={`${x.btn} ${x.danger}`} onClick={() => setAsk('reject')}>استبعد</button>)}
              </div>
            )}
          </section>

          <section>
            <h2>بطاقات التقييم</h2>
            {score !== null ? (
              <>
                <div className={x.sheet}>
                  <table className={x.marks}>
                    <thead><tr><th scope="col">المعيار (من 5)</th>{c.scores.map((sc) => (<th key={sc.id} scope="col">{sc.by}<small>{gDate(sc.date)}</small></th>))}</tr></thead>
                    <tbody>
                      {CRITERIA.map((name, i) => (
                        <tr key={name}><th scope="row">{name}</th>{c.scores.map((sc) => (<td key={sc.id} className={x.num}>{sc.marks[i]}</td>))}</tr>
                      ))}
                      <tr><th scope="row">التوصية</th>{c.scores.map((sc) => (<td key={sc.id} className={x[sc.verdict]}>{VERDICTS[sc.verdict]}</td>))}</tr>
                    </tbody>
                    <tfoot>
                      <tr><th scope="row">المتوسط</th>{c.scores.map((sc) => (<td key={sc.id} className={x.num}>{avg(sc.marks).toFixed(1)}</td>))}</tr>
                    </tfoot>
                  </table>
                </div>
                <p className={x.summary}>متوسط الملف <span className={x.num}>{score.toFixed(1)}</span> من 5، {arCount(c.scores.length, 'تقييم واحد', 'تقييمان', 'تقييمات', 'تقييماً')}</p>
                <ul className={x.notes}>{c.scores.map((sc) => (<li key={sc.id}><b>{sc.by}</b><p>{sc.note}</p></li>))}</ul>
              </>
            ) : (
              <p className={x.hollow}>لا تقييمات بعد</p>
            )}
          </section>
        </div>

        <section className={x.panel}>
          {c.interview && !c.rejected && (
            <div className={x.booked}>
              <Icon name="calendar" />
              <div><b>{gDate(c.interview.date, { weekday: 'long', day: 'numeric', month: 'long' })} <span className={x.num}>{timeLabel(c.interview.time)}</span></b><small>مقابلة {c.interview.mode} مع {c.interview.by}</small>{c.interview.date < todayIso() && <small className={x.pending}>بانتظار التقييم</small>}</div>
              {c.interview.date >= todayIso() && (
                <button
                  type="button"
                  className={`${x.btn} ${x.sm}`}
                  onClick={() => copyText([`الأستاذ/ة ${c.name}`, `موعد مقابلتك لوظيفة ${job?.title} في ${store.org.company}`, `اليوم: ${gDate(c.interview!.date, { weekday: 'long', day: 'numeric', month: 'long' })}`, `الوقت: ${timeLabel(c.interview!.time)}`, `طريقة المقابلة: ${c.interview!.mode}، مع ${c.interview!.by}`].join('\n'), 'نُسخت الدعوة', store.say)}
                >
                  نسخ الدعوة
                </button>
              )}
              <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => setAsk('cancel')}>ألغ الموعد</button>
            </div>
          )}
          <div className={x.seg} role="group" aria-label="إجراء على المرشح">
            <button type="button" aria-pressed={tab === 'score'} onClick={() => setTab('score')}>تقييم جديد</button>
            <button type="button" aria-pressed={tab === 'schedule'} onClick={() => setTab('schedule')}>جدولة مقابلة</button>
          </div>
          {c.rejected ? (
            <p className={x.hollow}>أعد المرشح إلى المسار لإضافة تقييم أو موعد.</p>
          ) : job?.status === 'closed' ? (
            <p className={x.hollow}>المنصب مغلق، أعد فتحه من صفحة المناصب.</p>
          ) : tab === 'score' && c.interview && c.interview.date > todayIso() ? (
            <p className={x.hollow}>يُفتح التقييم يوم المقابلة.</p>
          ) : tab === 'score' ? (
            <Scorecard
              team={store.org.team}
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

      {editing && (
        <EditDetails c={c} onClose={() => setEditing(false)} onSave={(change) => { store.patch(c.id, change); setEditing(false); store.say('حُفظت البيانات'); }} />
      )}
      {ask && (
        <Dialog title={ask === 'reject' ? 'استبعاد المرشح' : 'إلغاء المقابلة'} onClose={() => setAsk(null)}>
          <p>{ask === 'reject' ? `سيخرج ${c.name} من المسار ويُلغى موعده. يمكنك إعادته لاحقاً.` : 'سيُحذف الموعد ويصبح الوقت متاحاً لمرشح آخر.'}</p>
          <div className={x.dialogActions}>
            <button type="button" className={x.btn} onClick={() => setAsk(null)}>تراجع</button>
            <button
              type="button"
              className={`${x.btn} ${x.danger}`}
              onClick={() => {
                store.patch(c.id, ask === 'reject' ? { rejected: true, interview: null } : { interview: null });
                store.say(ask === 'reject' ? 'استُبعد المرشح' : 'أُلغي الموعد');
                setAsk(null);
              }}
            >
              {ask === 'reject' ? 'استبعد' : 'ألغ الموعد'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function EditDetails({ c, onSave, onClose }: { c: Candidate; onSave: (change: Partial<Candidate>) => void; onClose: () => void }) {
  const [phone, setPhone] = useState(c.phone);
  const [city, setCity] = useState(c.city);
  const [years, setYears] = useState(c.years === null ? '' : String(c.years));
  const [role, setRole] = useState(c.role);
  const clean = phone.trim() ? normalizePhone(phone) : '';
  const phoneError = !phone.trim() || /^05\d{8}$/.test(clean) ? '' : 'الجوال 10 أرقام يبدأ بـ05.';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!phoneError) onSave({ phone: clean, city: city.trim(), years: years === '' ? null : Number(years), role: role.trim() });
  };
  return (
    <Dialog title="تعديل البيانات" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.field}><span>الجوال</span><input className={x.input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!phoneError} />{phoneError && <em className={x.err}>{phoneError}</em>}</label>
        <label className={x.field}><span>المدينة</span><input className={x.input} value={city} onChange={(e) => setCity(e.target.value)} /></label>
        <label className={x.field}><span>سنوات الخبرة</span><input className={x.input} inputMode="numeric" maxLength={2} value={years} onChange={(e) => setYears(e.target.value.replace(/\D/g, ''))} /></label>
        <label className={x.field}><span>المسمى الحالي</span><input className={x.input} value={role} onChange={(e) => setRole(e.target.value)} /></label>
        <div className={x.dialogActions}><button type="button" className={x.btn} onClick={onClose}>إلغاء</button><button type="submit" className={`${x.btn} ${x.primary}`}>احفظ</button></div>
      </form>
    </Dialog>
  );
}

/* ───────── خطاب العرض ───────── */
function OfferEditor({ c, job, store }: { c: Candidate; job: Job; store: Store }) {
  const [salary, setSalary] = useState(String(c.offer?.salary ?? Math.round((job.min + job.max) / 2)));
  const [housing, setHousing] = useState(c.offer?.housing ?? 25);
  const [transport, setTransport] = useState(String(c.offer?.transport ?? 800));
  const [start, setStart] = useState(c.offer?.start ?? addDays(todayIso(), 30));
  const [probation, setProbation] = useState(c.offer?.probation ?? 90);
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
  // unsaved edits (or a lapsed offer) must not carry the old date and stamp
  const o = c.offer;
  const dirty = !o || o.salary !== base || o.housing !== housing || o.transport !== move || o.start !== start || o.probation !== probation || o.valid !== valid;
  const expired = !locked && !!o && isExpired(o);
  const ready = !!o && !dirty && !expired && !c.rejected;
  const issued = o && !dirty && !expired ? o.sent : todayIso();
  const offerRef = o?.ref ?? `OF-${todayIso().slice(2, 4)}${todayIso().slice(5, 7)}-${c.ref.slice(-2)}`;
  const offer: Offer = { salary: base, housing, transport: move || 0, start, probation, valid, sent: todayIso(), ref: offerRef };
  const letter = [
    `الأستاذ/ة ${c.name}`,
    `يسرنا في ${store.org.company} أن نعرض عليك وظيفة ${job.title} في قسم ${job.dept} بمدينة ${job.city}.`,
    `الراتب الأساسي ${sar(base)}، وبدل السكن ${sar(allowance)}، وبدل النقل ${sar(move || 0)}، بإجمالي ${sar(total)} شهرياً.`,
    `تاريخ المباشرة ${start ? gDate(start, { day: 'numeric', month: 'long', year: 'numeric' }) : 'يحدد لاحقاً'}، وفترة التجربة ${probation} يوماً.`,
    `هذا العرض صالح لمدة ${days(valid)} من تاريخ إصداره.`,
  ];
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    run(() => {
      store.patch(c.id, { offer, stage: 'offer' });
      store.say('اعتُمد العرض وانتقل المرشح إلى مرحلة العرض');
    }, 900);
  };
  const message = [`الأستاذ/ة ${c.name}`, `عرض وظيفة ${job.title} في ${store.org.company}`, `الإجمالي: ${sar(total)} شهرياً`, `المباشرة: ${start ? gDate(start) : 'تحدد لاحقاً'}`, `صالح حتى ${gDate(addDays(issued, valid))}`, `المرجع: ${offerRef}`].join('\n');
  return (
    <div className={x.split}>
      <form className={`${x.panel} ${x.form}`} onSubmit={send} noValidate>
        <h2>شروط العرض</h2>
        <label className={x.field}>
          <span>الراتب الأساسي الشهري</span>
          <input className={x.input} inputMode="numeric" value={salary} disabled={locked} onChange={(e) => setSalary(e.target.value.replace(/\D/g, ''))} aria-invalid={!!errors.salary} />
          {errors.salary && <em className={x.err}>{errors.salary}</em>}
        </label>
        <label className={x.field}>
          <span>بدل السكن <b className={x.num}>{housing}%</b></span>
          <input className={x.range} type="range" min={0} max={35} step={5} value={housing} disabled={locked} onChange={(e) => setHousing(Number(e.target.value))} />
        </label>
        <label className={x.field}>
          <span>بدل النقل</span>
          <input className={x.input} inputMode="numeric" value={transport} disabled={locked} onChange={(e) => setTransport(e.target.value.replace(/\D/g, ''))} aria-invalid={!!errors.transport} />
          {errors.transport && <em className={x.err}>{errors.transport}</em>}
        </label>
        <label className={x.field}>
          <span>تاريخ المباشرة</span>
          <input className={x.input} type="date" value={start} disabled={locked} onChange={(e) => setStart(e.target.value)} aria-invalid={!!errors.start} />
          {errors.start && <em className={x.err}>{errors.start}</em>}
        </label>
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>فترة التجربة</span>
            <select className={x.input} value={probation} disabled={locked} onChange={(e) => setProbation(Number(e.target.value))}><option value={90}>90 يوماً</option><option value={180}>180 يوماً</option></select>
          </label>
          <label className={x.field}>
            <span>صلاحية العرض</span>
            <select className={x.input} value={valid} disabled={locked} onChange={(e) => setValid(Number(e.target.value))}><option value={5}>5 أيام</option><option value={7}>7 أيام</option><option value={10}>10 أيام</option></select>
          </label>
        </div>
        {!locked && (<button type="submit" className={`${x.btn} ${x.primary}`} disabled={invalid || pending || c.rejected || ready || job.status === 'closed'}>{pending ? 'جارٍ الاعتماد' : ready ? 'العرض معتمد' : c.offer ? 'اعتمد التعديل' : 'اعتمد العرض'}</button>)}
        {ready && c.stage === 'offer' && (
          <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => store.move(c, 'hired')}>
            <Icon name="check" size={18} />
            سجّل القبول
          </button>
        )}
        {c.rejected && <em className={x.err}>المرشح مستبعد، أعده للمسار قبل اعتماد العرض.</em>}
      </form>

      <article className={x.paper} aria-label="معاينة خطاب العرض">
        <header><b>{store.org.company}</b><span>{gDate(issued, { day: 'numeric', month: 'long', year: 'numeric' })}</span></header>
        <p>خطاب عرض وظيفي، المرجع: <span className={x.num}>{offerRef}</span></p>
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
        {o && <span className={x.stamp}>{locked ? 'مقبول' : expired ? 'انتهت الصلاحية' : dirty ? 'غير معتمد' : 'معتمد'}</span>}
        <div className={x.paperActions}>
          <button type="button" className={`${x.btn} ${x.sm}`} disabled={!ready} onClick={() => window.print()}>
            <Icon name="doc" size={16} />
            طباعة / PDF
          </button>
          <button type="button" className={`${x.btn} ${x.sm}`} disabled={!ready} onClick={() => copyText(message, 'نُسخت رسالة واتساب', store.say)}>
            <Icon name="copy" size={16} />
            نسخ رسالة واتساب
          </button>
        </div>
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
    if (stageIndex(c.stage) < 2)
      return (
        <div className={x.blank}><h1>يُعدّ العرض بعد المقابلة</h1><Link className={x.btn} to={href('candidate', c.id)} go={() => go('candidate', c.id)}>ملف {c.name}</Link></div>
      );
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
      {ready.length ? (
        <div className={x.sheet}>
          <table className={`${x.table} ${x.stackable}`}>
            <thead><tr><th scope="col">المرشح</th><th scope="col">المنصب</th><th scope="col">الإجمالي الشهري</th><th scope="col">تاريخ الاعتماد</th><th scope="col">الحالة</th></tr></thead>
            <tbody>
              {ready.map((c) => (
                <tr key={c.id}>
                  <th scope="row"><Link className={x.rowLink} to={href('offer', c.id)} go={() => go('offer', c.id)}>{c.name}</Link></th>
                  <td data-label="المنصب">{jobs.find((j) => j.id === c.jobId)?.title}</td>
                  <td data-label="الإجمالي الشهري">{c.offer ? sar(monthlyTotal(c.offer)) : 'لم يُحدد'}</td>
                  <td data-label="تاريخ الاعتماد">{c.offer ? gDate(c.offer.sent) : 'لم يُعتمد'}</td>
                  <td data-label="الحالة" className={c.stage === 'hired' ? x.yes : c.offer && isExpired(c.offer) ? x.no : undefined}>{c.stage === 'hired' ? 'مقبول' : !c.offer ? 'لم يُعدّ بعد' : isExpired(c.offer) ? 'انتهت الصلاحية' : 'بانتظار الرد'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={x.blank}><p>لا يوجد مرشح في مرحلة المقابلة أو بعدها.</p><Link className={x.btn} to={href('pipeline')} go={() => go('pipeline')}>فتح سجل المرشحين</Link></div>
      )}
    </>
  );
}

/* ───────── المناصب ───────── */
const JOB_STATUS = { open: 'مفتوح', paused: 'متوقف مؤقتاً', closed: 'مغلق' } as const;

function JobForm({ team, onSave, onClose }: { team: string[]; onSave: (j: Job) => void; onClose: () => void }) {
  const [f, setF] = useState({ title: '', dept: '', city: 'الرياض', openings: '1', min: '', max: '', manager: team[0] });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const errors = {
    title: f.title.trim().length >= 3 ? '' : 'اكتب مسمى المنصب.',
    dept: f.dept.trim() ? '' : 'اكتب القسم.',
    openings: Number(f.openings) >= 1 && Number(f.openings) <= 20 ? '' : 'العدد بين 1 و20.',
    min: Number(f.min) >= 4000 ? '' : 'اكتب 4000 ر.س أو أكثر.',
    max: Number(f.max) > Number(f.min) ? '' : 'يجب أن يزيد على الحد الأدنى.',
  };
  const field = (k: keyof typeof errors, label: string, numeric = false) => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} inputMode={numeric ? 'numeric' : 'text'} value={f[k]} onChange={set(k)} aria-invalid={tried && !!errors[k]} />
      {tried && errors[k] && <em className={x.err}>{errors[k]}</em>}
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onSave({ id: uid(), title: f.title.trim(), dept: f.dept.trim(), city: f.city, openings: Number(f.openings), min: Number(f.min), max: Number(f.max), status: 'open', opened: todayIso(), manager: f.manager, ref: `REQ-${todayIso().slice(2, 4)}${todayIso().slice(5, 7)}-${uid().slice(0, 3).toUpperCase()}` }));
  };
  return (
    <Dialog title="طلب توظيف جديد" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        {field('title', 'المسمى الوظيفي')}
        <div className={x.formGrid}>
          {field('dept', 'القسم')}
          <label className={x.field}>
            <span>المدينة</span>
            <select className={x.input} value={f.city} onChange={set('city')}>{['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها'].map((n) => (<option key={n}>{n}</option>))}</select>
          </label>
          {field('min', 'أدنى راتب', true)}
          {field('max', 'أعلى راتب', true)}
          {field('openings', 'عدد الشواغر', true)}
          <label className={x.field}><span>مدير التوظيف</span><select className={x.input} value={f.manager} onChange={set('manager')}>{team.map((n) => (<option key={n}>{n}</option>))}</select></label>
        </div>
        <div className={x.dialogActions}>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
          <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>{pending ? 'جارٍ الإنشاء' : 'افتح المنصب'}</button>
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
        <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => setCreating(true)}>
          <Icon name="plus" size={18} />
          منصب جديد
        </button>
      </div>
      <div className={x.seg} role="group" aria-label="تصفية حسب الحالة">
        {(['all', 'open', 'paused', 'closed'] as const).map((k) => (<button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{k === 'all' ? 'الكل' : JOB_STATUS[k]}</button>))}
      </div>
      {list.length ? (
        <div className={x.sheet}>
          <table className={`${x.table} ${x.stackable}`}>
            <thead><tr><th scope="col">المنصب</th><th scope="col">نطاق الراتب</th><th scope="col">الشواغر المشغولة</th><th scope="col">المرشحون</th><th scope="col">مفتوح منذ</th><th scope="col">الحالة</th><th scope="col">إجراءات</th></tr></thead>
            <tbody>
              {list.map((j) => {
                const mine = people.filter((c) => c.jobId === j.id && !c.rejected);
                const filled = mine.filter((c) => c.stage === 'hired').length;
                return (
                  <tr key={j.id}>
                    <th scope="row">{j.title}<small>{j.dept}، {j.city}. مدير التوظيف {j.manager}</small><small className={x.num}>{j.ref}</small></th>
                    <td data-label="نطاق الراتب">{sar(j.min)} إلى {sar(j.max)}</td>
                    <td data-label="الشواغر المشغولة"><span><span className={x.num}>{filled}</span> من <span className={x.num}>{j.openings}</span></span></td>
                    <td data-label="المرشحون" className={x.num}>{mine.length}</td>
                    <td data-label="مفتوح منذ">{waited(j.opened) ? days(waited(j.opened)) : 'اليوم'}</td>
                    <td data-label="الحالة" className={j.status === 'paused' ? x.hold : undefined}>{JOB_STATUS[j.status]}</td>
                    <td className={x.rowActions}>
                      <Link className={x.btn} to={href('pipeline', j.id)} go={() => go('pipeline', j.id)}>عرض المسار</Link>
                      {j.status !== 'closed' && (
                        <>
                          <button type="button" className={x.btn} onClick={() => setStatus(j.id, j.status === 'open' ? 'paused' : 'open')}>{j.status === 'open' ? 'إيقاف مؤقت' : 'استئناف'}</button>
                          <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => setClosing(j)}>إغلاق</button>
                        </>
                      )}
                      {j.status === 'closed' && (<button type="button" className={x.btn} onClick={() => setStatus(j.id, 'open')}>إعادة فتح</button>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={x.blank}>{jobs.length ? (<><p>لا توجد مناصب بهذه الحالة.</p><button type="button" className={x.btn} onClick={() => setFilter('all')}>عرض الكل</button></>) : (<><p>أضف أول منصب</p><button type="button" className={x.btn} onClick={() => setCreating(true)}>منصب جديد</button></>)}</div>
      )}
      {creating && (
        <JobForm
          team={store.org.team}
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
            <button type="button" className={x.btn} onClick={() => setClosing(null)}>تراجع</button>
            <button
              type="button"
              className={`${x.btn} ${x.danger}`}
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
  const [period, setDays] = useState(0);
  const costOf = (name: Source) => Math.round((SOURCE_COST[name] * (period || 90)) / 90);
  const pool = store.people.filter((c) => !period || waited(c.applied) <= period);
  const rows = SOURCES.map((name) => {
    const mine = pool.filter((c) => c.source === name);
    const interviews = mine.filter((c) => stageIndex(c.stage) >= 2).length;
    const hired = mine.filter((c) => c.stage === 'hired').length;
    return { name, total: mine.length, interviews, hired };
  }).sort((a, b) => b.total - a.total);
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + pick(r), 0);
  const interviewsAll = sum((r) => r.interviews);
  const costAll = sum((r) => costOf(r.name));
  return (
    <>
      <h1 className={x.title}>مصادر المرشحين</h1>
      <div className={x.seg} role="group" aria-label="الفترة">
        {[
          [14, 'آخر 14 يوماً'],
          [30, 'آخر 30 يوماً'],
          [0, 'هذا الربع'],
        ].map(([v, label]) => (<button key={v} type="button" aria-pressed={period === v} onClick={() => setDays(v as number)}>{label}</button>))}
      </div>
      {pool.length ? (
        <div className={x.sheet}>
          <table className={`${x.table} ${x.totals}`}>
            <thead><tr><th scope="col">المصدر</th><th scope="col">متقدمون</th><th scope="col">مقابلات</th><th scope="col">تعيينات</th>{!store.org.own && <><th scope="col">تكلفة الفترة</th><th scope="col">تكلفة المقابلة</th></>}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <th scope="row">{r.name}</th>
                  <td className={x.num}>{r.total}</td>
                  <td className={x.num}>{r.interviews}</td>
                  <td className={x.num}>{r.hired}</td>
                  {!store.org.own && <><td>{sar(costOf(r.name))}</td>
                  <td>{r.interviews ? sar(Math.round(costOf(r.name) / r.interviews)) : 'لا مقابلات'}</td></>}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">المجموع</th>
                <td className={x.num}>{pool.length}</td>
                <td className={x.num}>{interviewsAll}</td>
                <td className={x.num}>{sum((r) => r.hired)}</td>
                {!store.org.own && <><td>{sar(costAll)}</td><td>{interviewsAll ? sar(Math.round(costAll / interviewsAll)) : 'لا مقابلات'}</td></>}
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className={x.blank}><p>لا متقدمين في هذه الفترة.</p><button type="button" className={x.btn} onClick={() => setDays(0)}>عرض الربع كاملاً</button></div>
      )}
    </>
  );
}

/* ───────── إضافة مرشح ───────── */
const newCandidate = (name: string, phone: string, job: Job, source: Source): Candidate => ({ id: uid(), ref: `APP-${uid().slice(0, 4).toUpperCase()}`, jobId: job.id, name, city: job.city, phone, source, stage: 'applied', rejected: false, applied: todayIso(), years: null, role: '', scores: [], interview: null, offer: null });

const ROW_STATE = { add: 'يضاف', dup: 'مكرر', bad: 'غير صالح: الاسم ثم جوال يبدأ بـ05' } as const;

function PasteList({ jobs, people, initialJob, onSave, onClose }: { jobs: Job[]; people: Candidate[]; initialJob: string; onSave: (list: Candidate[]) => void; onClose: () => void }) {
  const open = jobs.filter((j) => j.status === 'open');
  const [text, setText] = useState('');
  const [jobId, setJobId] = useState(open.some((j) => j.id === initialJob) ? initialJob : (open[0]?.id ?? ''));
  const [source, setSource] = useState<Source>('منصة وظائف');
  const seen = new Set(people.filter((p) => p.jobId === jobId).map((p) => p.phone));
  const rows = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', raw = ''] = line.split(/\t|،|,/).map((part) => part.trim());
      const phone = normalizePhone(raw);
      let state: keyof typeof ROW_STATE = 'bad';
      if (name && /^05\d{8}$/.test(phone)) {
        state = seen.has(phone) ? 'dup' : 'add';
        seen.add(phone);
      }
      return { line, name, phone, state };
    });
  const added = rows.filter((r) => r.state === 'add');
  const job = open.find((j) => j.id === jobId);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (job && added.length) onSave(added.map((r) => newCandidate(r.name, r.phone, job, source)));
  };
  return (
    <Dialog title="لصق قائمة" onClose={onClose}>
      {job ? (
        <form className={x.form} onSubmit={submit} noValidate>
          <label className={x.field}><span>الاسم، الجوال (سطر لكل مرشح)</span><textarea className={x.input} rows={5} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <label className={x.field}><span>المنصب</span><select className={x.input} value={jobId} onChange={(e) => setJobId(e.target.value)}>{open.map((j) => (<option key={j.id} value={j.id}>{j.title}</option>))}</select></label>
          <label className={x.field}><span>المصدر</span><select className={x.input} value={source} onChange={(e) => setSource(e.target.value as Source)}>{SOURCES.map((n) => (<option key={n}>{n}</option>))}</select></label>
          {rows.length > 0 && (
            <ul className={x.preview} aria-live="polite">
              {rows.map((r, i) => (<li key={i}><span>{r.state === 'bad' ? r.line : `${r.name} ${r.phone}`}</span><em className={r.state === 'add' ? x.yes : r.state === 'dup' ? x.hold : x.no}>{ROW_STATE[r.state]}</em></li>))}
            </ul>
          )}
          <button type="submit" className={`${x.btn} ${x.primary}`} disabled={!added.length}>{added.length ? `أضف ${arCount(added.length, 'مرشحاً واحداً', 'مرشحين', 'مرشحين', 'مرشحاً')}` : 'أضف'}</button>
        </form>
      ) : (
        <p>لا يوجد منصب مفتوح. افتح منصباً من صفحة المناصب أولاً.</p>
      )}
    </Dialog>
  );
}

function CompanySetup({ onSave }: { onSave: (org: Org) => void }) {
  const [company, setCompany] = useState('');
  const [names, setNames] = useState('');
  const [tried, setTried] = useState(false);
  const team = [...new Set(names.split(/\n|،|,/).map((n) => n.trim()).filter(Boolean))];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (company.trim() && team.length) onSave({ company: company.trim(), team, own: true });
  };
  return (
    <form className={`${x.form} ${x.setup}`} onSubmit={submit} noValidate>
      <h1>أعدّ شركتك</h1>
      <p>تظهر هذه البيانات في دعوات المقابلات وخطابات العرض، وتبقى في هذا المتصفح.</p>
      <label className={x.field}><span>اسم الشركة</span><input className={x.input} value={company} onChange={(e) => setCompany(e.target.value)} />{tried && !company.trim() && <em className={x.err}>اكتب اسم الشركة.</em>}</label>
      <label className={x.field}><span>أسماء المقابلين (اسم في كل سطر)</span><textarea className={x.input} rows={3} value={names} onChange={(e) => setNames(e.target.value)} />{tried && !team.length && <em className={x.err}>اكتب اسماً واحداً على الأقل.</em>}</label>
      <button type="submit" className={`${x.btn} ${x.primary}`}>ابدأ</button>
    </form>
  );
}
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
    phone: /^05\d{8}$/.test(normalizePhone(phone)) ? '' : 'الجوال 10 أرقام يبدأ بـ05.',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.phone || !jobId) return;
    run(() => onSave(newCandidate(name.trim(), normalizePhone(phone), jobs.find((j) => j.id === jobId)!, source)));
  };
  return (
    <Dialog title="إضافة مرشح" onClose={onClose}>
      {open.length ? (
        <form className={x.form} onSubmit={submit} noValidate>
          <label className={x.field}>
            <span>الاسم الكامل</span>
            <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} />
            {tried && errors.name && <em className={x.err}>{errors.name}</em>}
          </label>
          <label className={x.field}>
            <span>رقم الجوال</span>
            <input className={x.input} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !!errors.phone} />
            {tried && errors.phone && <em className={x.err}>{errors.phone}</em>}
          </label>
          <label className={x.field}><span>المنصب</span><select className={x.input} value={jobId} onChange={(e) => setJobId(e.target.value)}>{open.map((j) => (<option key={j.id} value={j.id}>{j.title}</option>))}</select></label>
          <label className={x.field}><span>المصدر</span><select className={x.input} value={source} onChange={(e) => setSource(e.target.value as Source)}>{SOURCES.map((n) => (<option key={n}>{n}</option>))}</select></label>
          <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'أضف'}</button>
        </form>
      ) : (
        <p>لا يوجد منصب مفتوح. افتح منصباً من صفحة المناصب أولاً.</p>
      )}
    </Dialog>
  );
}

/* ───────── الهيكل ───────── */
const NAV: { id: Page; label: string }[] = [
  { id: 'pipeline', label: 'المرشحون' },
  { id: 'jobs', label: 'المناصب' },
  { id: 'offer', label: 'العروض' },
  { id: 'sources', label: 'المصادر' },
];
const TITLES: Record<Page, string> = { pipeline: 'المرشحون', jobs: 'المناصب', candidate: 'ملف مرشح', offer: 'خطاب العرض', sources: 'المصادر' };

export default function Tawzif() {
  const { page, param, go, href } = useRoute<Page>('tawzif', PAGES, 'pipeline');
  useTitle(`${TITLES[page]} | توظيف`);
  const [jobs, setJobs] = usePersisted<Job[]>('tawzif:jobs-v2', seedJobs);
  const [people, setPeople] = usePersisted<Candidate[]>('tawzif:people-v2', seedCandidates);
  const [org, setOrg] = usePersisted<Org>('tawzif:org', SAMPLE_ORG);
  const [pasting, setPasting] = useState(false);
  const [toast, say] = useToast();
  const [adding, setAdding] = useState(false);
  const [undo, setUndo] = useState<{ id: string; name: string; from: StageId; to: StageId } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  useStartBlank(() => {
    // keep the visitor's candidates, along with the jobs they applied to
    const seeded = new Set(seedCandidates().map((c) => c.id));
    const seededJobs = new Set(seedJobs().map((j) => j.id));
    const kept = people.filter((c) => !seeded.has(c.id));
    setPeople(kept);
    setJobs((all) => all.filter((j) => !seededJobs.has(j.id) || kept.some((c) => c.jobId === j.id)));
    setOrg((o) => (o.own ? o : { company: '', team: [], own: true }));
    setUndo(null);
    setAdding(false);
    setPasting(false);
    go('pipeline');
  });

  const patch = (id: string, change: Partial<Candidate>) => setPeople((all) => all.map((c) => (c.id === id ? { ...c, ...change } : c)));
  const move = (c: Candidate, stage: StageId) => {
    if (stage === c.stage) return;
    const job = jobs.find((j) => j.id === c.jobId);
    const blocked =
      job?.status === 'closed' ? 'المنصب مغلق، أعد فتحه أولاً'
      : stage === 'offer' && stageIndex(c.stage) < 2 ? 'انقل المرشح إلى المقابلة قبل العرض'
      : stage === 'hired' && !c.offer ? 'اعتمد خطاب العرض قبل التعيين'
      : stage === 'hired' && c.offer && isExpired(c.offer) ? 'انتهت صلاحية العرض، اعتمده من جديد قبل التعيين'
      : stage === 'hired' && job && filledSeats(people, job.id) >= job.openings ? 'شُغلت كل الشواغر، افتح طلب توظيف جديداً'
      : '';
    if (blocked) {
      say(blocked, 'err');
      return;
    }
    patch(c.id, { stage });
    setUndo({ id: c.id, name: c.name, from: c.stage, to: stage });
  };
  const store: Store = { jobs, people, patch, move, say, go, href, org };
  const active = page === 'candidate' ? 'pipeline' : page;

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>توظيف</span>
        <nav className={x.nav} aria-label="أقسام النظام">{NAV.map((n) => (<Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id}>{n.label}</Link>))}</nav>
        <span className={x.who}>{org.own ? org.company : 'ريم الشهري، مسؤولة الاستقطاب'}</span>
      </header>

      <main className={x.main} key={page}>
        {!org.company ? (
          <CompanySetup onSave={setOrg} />
        ) : (
          <>
            {page === 'pipeline' && <Pipeline store={store} jobId={param} onAdd={() => setAdding(true)} onPaste={() => setPasting(true)} />}
            {page === 'jobs' && <Jobs store={store} setJobs={setJobs} />}
            {page === 'candidate' && <Profile key={param} store={store} id={param} />}
            {page === 'offer' && <OfferPage store={store} id={param} />}
            {page === 'sources' && <Sources store={store} />}
          </>
        )}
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
      {pasting && (
        <PasteList
          jobs={jobs}
          people={people}
          initialJob={param}
          onClose={() => setPasting(false)}
          onSave={(list) => {
            setPeople((all) => [...list, ...all]);
            setPasting(false);
            say(`أُضيف ${arCount(list.length, 'مرشح واحد', 'مرشحان', 'مرشحين', 'مرشحاً')}`);
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}
