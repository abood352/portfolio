import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-naskh-arabic/500.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import { arCount, Empty, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './qadiya.module.css';

/* ───────── الأنواع والبيانات ───────── */
const stages = ['الدراسة', 'قيد الدعوى', 'المرافعة', 'الحكم', 'التنفيذ'] as const;
const caseKinds = ['تجارية', 'عمالية', 'عقارية', 'إدارية'] as const;
const lawyers = ['نورة الدوسري', 'فيصل العتيبي', 'ريم الشهري'] as const;
const VAT = 0.15;

interface Session {
  id: string;
  date: string;
  note: string;
}
interface CaseDoc {
  id: string;
  name: string;
  kind: string;
  date: string;
}
interface Hearing {
  date: string;
  time: number;
  room: string;
}
interface Deadline {
  id: string;
  label: string;
  date: string;
  done: boolean;
}
interface Case {
  id: string;
  number: string;
  title: string;
  kind: string;
  court: string;
  stage: number;
  lawyer: string;
  client: string;
  opponent: string;
  opened: string;
  next: Hearing | null;
  sessions: Session[];
  docs: CaseDoc[];
  deadlines: Deadline[];
}
interface Entry {
  id: string;
  caseId: string;
  date: string;
  minutes: number;
  note: string;
  rate: number;
  invoice: string | null;
}
interface Invoice {
  id: string;
  number: string;
  client: string;
  date: string;
  paid: boolean;
}
interface Task {
  id: string;
  title: string;
  caseId: string;
  owner: string;
  due: string;
  done: boolean;
}

const rel = (n: number) => addDays(todayIso(), n);

const seedCases = (): Case[] => [
  {
    id: 'c-101', number: '4471/ت/231', title: 'مطالبة بقيمة توريد مواد بناء', kind: 'تجارية', court: 'المحكمة التجارية بالرياض', stage: 2, lawyer: lawyers[0],
    client: 'مؤسسة سارية للمقاولات', opponent: 'شركة روافد المتقدمة', opened: rel(-120), next: { date: rel(3), time: 570, room: 'القاعة 4' },
    sessions: [
      { id: 's1', date: rel(-44), note: 'حضر الطرفان، وطلب وكيل المدعى عليه مهلة لتقديم رده.' },
      { id: 's2', date: rel(-16), note: 'قدمنا كشف الحساب وسندات الاستلام، وحُدد موعد لمناقشة الرد.' },
    ],
    docs: [
      { id: 'd1', name: 'صحيفة الدعوى', kind: 'مذكرة', date: rel(-118) },
      { id: 'd2', name: 'أوامر التوريد الموقعة', kind: 'مستند إثبات', date: rel(-100) },
      { id: 'd3', name: 'وكالة العميل', kind: 'وكالة', date: rel(-121) },
    ],
    deadlines: [{ id: 'l1', label: 'إيداع المذكرة التعقيبية', date: rel(2), done: false }],
  },
  {
    id: 'c-102', number: '4472/ع/087', title: 'مستحقات نهاية خدمة', kind: 'عمالية', court: 'المحكمة العمالية بجدة', stage: 1, lawyer: lawyers[1],
    client: 'ماجد الحربي', opponent: 'مؤسسة الأفق للتشغيل', opened: rel(-38), next: { date: rel(1), time: 630, room: 'جلسة عن بعد' },
    sessions: [{ id: 's3', date: rel(-9), note: 'جلسة صلح أولى لم تنتهِ باتفاق.' }],
    docs: [
      { id: 'd4', name: 'عقد العمل', kind: 'عقد', date: rel(-37) },
      { id: 'd5', name: 'كشوف الرواتب', kind: 'مستند إثبات', date: rel(-30) },
    ],
    deadlines: [{ id: 'l2', label: 'إرفاق شهادة الخبرة', date: rel(5), done: false }],
  },
  {
    id: 'c-103', number: '4468/ق/519', title: 'فسخ عقد إيجار محل تجاري', kind: 'عقارية', court: 'المحكمة العامة بالدمام', stage: 3, lawyer: lawyers[2],
    client: 'هند القحطاني', opponent: 'سلطان المطيري', opened: rel(-210), next: { date: rel(9), time: 540, room: 'القاعة 11' },
    sessions: [{ id: 's4', date: rel(-21), note: 'أقفلت المرافعة وحُجزت القضية للحكم.' }],
    docs: [{ id: 'd6', name: 'عقد الإيجار', kind: 'عقد', date: rel(-208) }],
    deadlines: [{ id: 'l3', label: 'آخر موعد للاعتراض على الحكم', date: rel(18), done: false }],
  },
  {
    id: 'c-104', number: '4470/إ/044', title: 'التظلم من قرار استبعاد منافسة', kind: 'إدارية', court: 'المحكمة الإدارية بالرياض', stage: 0, lawyer: lawyers[0],
    client: 'شركة مدار النخيل', opponent: 'جهة طارحة للمنافسة', opened: rel(-12), next: null, sessions: [],
    docs: [{ id: 'd7', name: 'خطاب الاستبعاد', kind: 'خطاب', date: rel(-11) }],
    deadlines: [{ id: 'l4', label: 'رفع التظلم', date: rel(11), done: false }],
  },
];

const seedEntries = (): Entry[] => [
  { id: 't1', caseId: 'c-101', date: rel(-16), minutes: 150, note: 'حضور جلسة المرافعة', rate: 700, invoice: null },
  { id: 't2', caseId: 'c-101', date: rel(-14), minutes: 210, note: 'صياغة المذكرة التعقيبية', rate: 700, invoice: null },
  { id: 't3', caseId: 'c-102', date: rel(-9), minutes: 90, note: 'جلسة الصلح', rate: 550, invoice: null },
  { id: 't4', caseId: 'c-103', date: rel(-40), minutes: 240, note: 'إعداد المرافعة الختامية', rate: 600, invoice: 'inv-2041' },
];
const seedInvoices = (): Invoice[] => [{ id: 'inv-2041', number: 'QD-2041', client: 'هند القحطاني', date: rel(-35), paid: true }];
const seedTasks = (): Task[] => [
  { id: 'k1', title: 'مراجعة سندات الاستلام قبل الجلسة', caseId: 'c-101', owner: lawyers[0], due: rel(1), done: false },
  { id: 'k2', title: 'تأكيد حضور العميل للجلسة', caseId: 'c-102', owner: lawyers[1], due: rel(0), done: false },
  { id: 'k3', title: 'جمع المراسلات السابقة', caseId: 'c-104', owner: lawyers[2], due: rel(-2), done: false },
  { id: 'k4', title: 'فتح ملف القضية وترقيم المستندات', caseId: 'c-104', owner: lawyers[2], due: rel(-8), done: true },
];

const amountOf = (e: Entry) => (e.minutes / 60) * e.rate;
const hoursLabel = (min: number) => `${fmt(min / 60, min % 60 ? 2 : 0)} س`;

/** عدّ تنازلي بصيغة مقروءة ولون يرافقه نص دائماً */
function countdown(date: string): { text: string; tone: Tone; days: number } {
  const days = daysBetween(todayIso(), date);
  if (days < 0) return { text: `متأخر ${arCount(-days, 'يوماً', 'يومين', 'أيام', 'يوماً')}`, tone: 'bad', days };
  if (days === 0) return { text: 'اليوم', tone: 'bad', days };
  if (days === 1) return { text: 'غداً', tone: 'warn', days };
  return { text: `بعد ${arCount(days, 'يوم', 'يومين', 'أيام', 'يوماً')}`, tone: days <= 3 ? 'warn' : 'info', days };
}

const pages = ['agenda', 'cases', 'case', 'billing', 'tasks'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { agenda: 'الجلسات', cases: 'القضايا', case: 'ملف القضية', billing: 'الفوترة', tasks: 'المهام' };
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'agenda', label: 'الجلسات', icon: 'calendar' },
  { id: 'cases', label: 'القضايا', icon: 'briefcase' },
  { id: 'billing', label: 'الفوترة', icon: 'receipt' },
  { id: 'tasks', label: 'المهام', icon: 'check' },
];

type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;
type Update<T> = (fn: (prev: T) => T) => void;
interface Ctx {
  cases: Case[];
  setCases: Update<Case[]>;
  entries: Entry[];
  setEntries: Update<Entry[]>;
  invoices: Invoice[];
  setInvoices: Update<Invoice[]>;
  tasks: Task[];
  setTasks: Update<Task[]>;
  go: Go;
  href: Href;
  show: Show;
}

/* ───────── عناصر مشتركة ───────── */
function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={s.field}>
      <span>{label}</span>
      {children}
      {error && <em className={x.err} role="alert">{error}</em>}
    </label>
  );
}

function Head({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <header className={x.head}>
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {children}
    </header>
  );
}

function Missing({ label, to, go }: { label: string; to: string; go: () => void }) {
  return (
    <>
      <h1 className={x.srTitle}>غير موجود</h1>
      <Empty icon="search" title={label} hint="ربما حُذف أو أن الرابط غير صحيح." action={<Link to={to} go={go} className={`${s.btn} ${s.btnPrimary}`}>العودة إلى القائمة</Link>} />
    </>
  );
}

/* ───────── الأجندة ───────── */
function Agenda({ cases, setCases, go, href, show }: Ctx) {
  const [day, setDay] = useState<string | null>(null);
  const today = todayIso();
  const hearings = cases
    .filter((c) => c.next && c.next.date >= today)
    .sort((a, b) => a.next!.date.localeCompare(b.next!.date) || a.next!.time - b.next!.time);
  const shown = day ? hearings.filter((c) => c.next!.date === day) : hearings;
  const deadlines = cases
    .flatMap((c) => c.deadlines.filter((d) => !d.done).map((d) => ({ ...d, c })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const strip = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const finish = (caseId: string, id: string) => {
    setCases((list) => list.map((c) => (c.id === caseId ? { ...c, deadlines: c.deadlines.map((d) => (d.id === id ? { ...d, done: true } : d)) } : c)));
    show('أُنجز الموعد النظامي');
  };
  return (
    <>
      <Head title="أجندة الجلسات" sub={`${gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}، الموافق ${hijri(today)}`} />
      <div className={x.strip} role="group" aria-label="أيام الأسبوعين القادمين">
        {strip.map((d) => {
          const n = hearings.filter((c) => c.next!.date === d).length;
          return (
            <button key={d} className={x.day} aria-pressed={day === d} onClick={() => setDay(day === d ? null : d)} aria-label={`${gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}، ${n ? arCount(n, 'جلسة', 'جلستان', 'جلسات', 'جلسة') : 'لا جلسات'}`}>
              <small>{gDate(d, { weekday: 'short' })}</small>
              <b className={s.num}>{gDate(d, { day: 'numeric' })}</b>
              <span>{n ? arCount(n, 'جلسة', 'جلستان', 'جلسات', 'جلسة') : ''}</span>
            </button>
          );
        })}
      </div>
      <div className={x.split}>
        <section aria-labelledby="q-hear">
          <div className={s.spread}>
            <h2 id="q-hear" className={x.h2}>{day ? `جلسات ${gDate(day)}` : 'الجلسات القادمة'}</h2>
            {day && <button className={`${s.btn} ${s.sm}`} onClick={() => setDay(null)}>عرض الكل</button>}
          </div>
          {shown.length === 0 ? (
            <Empty icon="calendar" title="لا جلسات في هذا اليوم" hint="اختر يوماً آخر أو سجّل موعد الجلسة من ملف القضية." />
          ) : (
            <ol className={x.roll}>
              {shown.map((c) => {
                const left = countdown(c.next!.date);
                return (
                  <li key={c.id}>
                    <div className={x.when}>
                      <b>{timeLabel(c.next!.time)}</b>
                      <small>{gDate(c.next!.date)}</small>
                    </div>
                    <Link to={href('case', c.id)} go={() => go('case', c.id)} className={x.rollMain}>
                      <strong>{c.title}</strong>
                      <span>{c.client} ضد {c.opponent}</span>
                      <span>{c.court}، {c.next!.room}</span>
                    </Link>
                    <Tag t={left.tone}>{left.text}</Tag>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
        <section aria-labelledby="q-dead" className={x.deadBox}>
          <h2 id="q-dead" className={x.h2}>المهل النظامية</h2>
          {deadlines.length === 0 ? (
            <Empty icon="check" title="لا مهل مفتوحة" />
          ) : (
            <ul className={x.deads}>
              {deadlines.map((d) => {
                const left = countdown(d.date);
                return (
                  <li key={d.id}>
                    <div className={`${x.count} ${left.days <= 3 ? x.urgent : ''}`}>
                      <b className={s.num}>{Math.abs(left.days)}</b>
                      <small>{left.days < 0 ? 'تأخير' : 'يوم'}</small>
                    </div>
                    <div className={s.grow}>
                      <strong>{d.label}</strong>
                      <Link to={href('case', d.c.id)} go={() => go('case', d.c.id)} className={x.inline}>{d.c.client}</Link>
                      <small>{left.text}، {gDate(d.date)}</small>
                    </div>
                    <button className={x.iconBtn} onClick={() => finish(d.c.id, d.id)} aria-label={`تعليم «${d.label}» منجزاً`}>
                      <Icon name="check" size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/* ───────── سجل القضايا ───────── */
function NewCase({ count, onClose, onSave }: { count: number; onClose: () => void; onSave: (c: Case) => void }) {
  const [f, setF] = useState({ title: '', client: '', opponent: '', kind: caseKinds[0] as string, court: '', lawyer: lawyers[0] as string });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const bad = (v: string) => (tried && v.trim().length < 3 ? 'اكتب ثلاثة أحرف على الأقل' : undefined);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if ([f.title, f.client, f.opponent, f.court].some((v) => v.trim().length < 3)) return;
    run(() =>
      onSave({
        ...f,
        id: `c-${uid()}`,
        number: `4473/م/${String(count + 101).padStart(3, '0')}`,
        stage: 0,
        opened: todayIso(),
        next: null,
        sessions: [],
        docs: [],
        deadlines: [],
      }),
    );
  };
  return (
    <Dialog title="قضية جديدة" onClose={onClose}>
      <form onSubmit={submit} noValidate className={s.stack}>
        <Field label="موضوع القضية" error={bad(f.title)}>
          <input className={s.input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <div className={s.formGrid}>
          <Field label="العميل" error={bad(f.client)}>
            <input className={s.input} value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} />
          </Field>
          <Field label="الطرف الآخر" error={bad(f.opponent)}>
            <input className={s.input} value={f.opponent} onChange={(e) => setF({ ...f, opponent: e.target.value })} />
          </Field>
          <Field label="التصنيف">
            <select className={s.input} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              {caseKinds.map((k) => <option key={k}>{k}</option>)}
            </select>
          </Field>
          <Field label="المحامي المسؤول">
            <select className={s.input} value={f.lawyer} onChange={(e) => setF({ ...f, lawyer: e.target.value })}>
              {lawyers.map((k) => <option key={k}>{k}</option>)}
            </select>
          </Field>
        </div>
        <Field label="المحكمة" error={bad(f.court)}>
          <input className={s.input} value={f.court} onChange={(e) => setF({ ...f, court: e.target.value })} />
        </Field>
        <div className={s.row}>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الفتح…' : 'فتح الملف'}</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function Cases({ cases, setCases, go, href, show }: Ctx) {
  const [q, setQ] = useState('');
  const [stage, setStage] = useState(-1);
  const [adding, setAdding] = useState(false);
  const term = q.trim();
  const list = cases.filter((c) => (stage < 0 || c.stage === stage) && (!term || [c.title, c.client, c.opponent, c.number].some((v) => v.includes(term))));
  return (
    <>
      <Head title="سجل القضايا" sub={arCount(cases.length, 'قضية واحدة', 'قضيتان', 'قضايا', 'قضية')}>
        <button className={`${s.btn} ${s.btnPrimary}`} onClick={() => setAdding(true)}>قضية جديدة</button>
      </Head>
      <div className={x.tools}>
        <input className={s.input} type="search" placeholder="ابحث بالموضوع أو العميل أو رقم القضية" aria-label="بحث في القضايا" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className={x.chips} role="group" aria-label="تصفية حسب المرحلة">
          {['كل المراحل', ...stages].map((label, i) => (
            <button key={label} className={x.chip} aria-pressed={stage === i - 1} onClick={() => setStage(i - 1)}>
              {label}
              <span className={s.num}>{i === 0 ? cases.length : cases.filter((c) => c.stage === i - 1).length}</span>
            </button>
          ))}
        </div>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا قضايا مطابقة"
          hint="جرّب كلمة أخرى أو مرحلة مختلفة."
          action={<button className={s.btn} onClick={() => { setQ(''); setStage(-1); }}>مسح البحث</button>}
        />
      ) : (
        <ul className={x.register}>
          {list.map((c) => (
            <li key={c.id}>
              <Link to={href('case', c.id)} go={() => go('case', c.id)} className={x.file}>
                <span className={x.fileNo}>
                  <b className={s.num}>{c.number}</b>
                  <small>{c.kind}</small>
                </span>
                <span className={x.fileMain}>
                  <strong>{c.title}</strong>
                  <span>{c.client} ضد {c.opponent}</span>
                  <span>{c.lawyer}</span>
                </span>
                <span className={x.fileSide}>
                  <span>{stages[c.stage]}</span>
                  <span className={x.ticks} aria-hidden="true">
                    {stages.map((st, i) => <i key={st} className={i <= c.stage ? x.tickOn : ''} />)}
                  </span>
                  <small>{c.next ? `الجلسة ${gDate(c.next.date)}` : 'بلا موعد جلسة'}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <NewCase
          count={cases.length}
          onClose={() => setAdding(false)}
          onSave={(c) => {
            setCases((prev) => [c, ...prev]);
            setAdding(false);
            show('فُتح ملف القضية');
            go('case', c.id);
          }}
        />
      )}
    </>
  );
}

/* ───────── ملف القضية ───────── */
function SessionPanel({ c, patch, show }: { c: Case; patch: (p: Partial<Case>) => void; show: Show }) {
  const [f, setF] = useState({ date: todayIso(), note: '', next: '', time: '09:00', room: c.next?.room ?? 'القاعة 1' });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errDate = !f.date || f.date > todayIso() ? 'تاريخ الجلسة اليوم أو قبله' : undefined;
  const errNote = f.note.trim().length < 8 ? 'دوّن ما جرى في الجلسة' : undefined;
  const errNext = f.next && f.next <= todayIso() ? 'الموعد القادم يجب أن يكون بعد اليوم' : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errDate || errNote || errNext) return;
    run(() => {
      const [h, m] = (f.time || '09:00').split(':').map(Number);
      const p: Partial<Case> = { sessions: [...c.sessions, { id: uid(), date: f.date, note: f.note.trim() }] };
      if (f.next) p.next = { date: f.next, time: h * 60 + m, room: f.room.trim() || 'تحدد لاحقاً' };
      else if (c.next && c.next.date <= f.date) p.next = null;
      patch(p);
      setF({ ...f, note: '', next: '' });
      setTried(false);
      show(f.next ? 'سُجلت الجلسة وأضيف الموعد القادم إلى الأجندة' : 'سُجلت الجلسة');
    });
  };
  return (
    <div className={x.split}>
      <section aria-label="محضر الجلسات">
        {c.sessions.length === 0 ? (
          <Empty icon="calendar" title="لم تعقد جلسات بعد" hint="سجّل أول جلسة من النموذج المجاور." />
        ) : (
          <ol className={x.log}>
            {[...c.sessions].sort((a, b) => b.date.localeCompare(a.date)).map((se) => (
              <li key={se.id}>
                <b>{gDate(se.date, { day: 'numeric', month: 'long', year: 'numeric' })}</b>
                <small>{hijri(se.date)}</small>
                <p>{se.note}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
      <form onSubmit={submit} noValidate className={x.panel}>
        <h2 className={x.h2}>تسجيل جلسة</h2>
        <Field label="تاريخ الجلسة" error={tried ? errDate : undefined}>
          <input type="date" className={s.input} value={f.date} max={todayIso()} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </Field>
        <Field label="ما جرى" error={tried ? errNote : undefined}>
          <textarea className={s.input} rows={3} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
        <div className={s.formGrid}>
          <Field label="الموعد القادم (اختياري)" error={tried ? errNext : undefined}>
            <input type="date" className={s.input} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
          </Field>
          <Field label="الساعة">
            <input type="time" className={s.input} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
          </Field>
        </div>
        <Field label="مكان الانعقاد">
          <input className={s.input} value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} />
        </Field>
        <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الحفظ…' : 'حفظ الجلسة'}</button>
      </form>
    </div>
  );
}

function DocsPanel({ c, patch, show }: { c: Case; patch: (p: Partial<Case>) => void; show: Show }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('مذكرة');
  const [error, setError] = useState('');
  const [doomed, setDoomed] = useState<CaseDoc | null>(null);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) return setError('اكتب اسم المستند');
    patch({ docs: [...c.docs, { id: uid(), name: name.trim(), kind, date: todayIso() }] });
    setName('');
    setError('');
    show('أضيف المستند إلى الملف');
  };
  return (
    <>
    <div className={x.split}>
      <section aria-label="مستندات القضية">
        {c.docs.length === 0 ? (
          <Empty icon="doc" title="الملف خالٍ من المستندات" hint="أضف أول مستند من النموذج المجاور." />
        ) : (
          <ul className={x.lines}>
            {c.docs.map((d) => (
              <li key={d.id}>
                <Icon name="doc" size={20} />
                <div className={s.grow}>
                  <strong>{d.name}</strong>
                  <small>{d.kind}، أضيف {gDate(d.date)}</small>
                </div>
                <button className={x.iconBtn} aria-label={`حذف ${d.name}`} onClick={() => setDoomed(d)}><Icon name="trash" size={18} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <form onSubmit={add} noValidate className={x.panel}>
        <h2 className={x.h2}>إضافة مستند</h2>
        <Field label="اسم المستند" error={error}>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="نوعه">
          <select className={s.input} value={kind} onChange={(e) => setKind(e.target.value)}>
            {['مذكرة', 'عقد', 'مستند إثبات', 'وكالة', 'خطاب'].map((k) => <option key={k}>{k}</option>)}
          </select>
        </Field>
        <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>إضافة المستند</button>
      </form>
    </div>
      {doomed && (
        <Dialog title="حذف المستند" onClose={() => setDoomed(null)}>
          <p>سيُزال «{doomed.name}» من ملف القضية.</p>
          <div className={s.row}>
            <button className={`${s.btn} ${s.btnDanger}`} onClick={() => { patch({ docs: c.docs.filter((d) => d.id !== doomed.id) }); setDoomed(null); show('حُذف المستند'); }}>حذف</button>
            <button className={s.btn} onClick={() => setDoomed(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function TimePanel({ c, entries, setEntries, go, href, show }: Ctx & { c: Case }) {
  const [f, setF] = useState({ note: '', hours: '1', rate: '600' });
  const [tried, setTried] = useState(false);
  const mine = entries.filter((e) => e.caseId === c.id);
  const hours = Number(f.hours);
  const rate = Number(f.rate);
  const errNote = f.note.trim().length < 3 ? 'صف العمل المنجز' : undefined;
  const errHours = !(hours > 0 && hours <= 16) ? 'من 0.25 إلى 16 ساعة' : undefined;
  const errRate = !(rate >= 100) ? 'الحد الأدنى للأجر 100' : undefined;
  const unbilled = mine.filter((e) => !e.invoice).reduce((a, e) => a + amountOf(e), 0);
  const add = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errNote || errHours || errRate) return;
    setEntries((p) => [...p, { id: uid(), caseId: c.id, date: todayIso(), minutes: Math.round(hours * 60), note: f.note.trim(), rate, invoice: null }]);
    setF({ ...f, note: '', hours: '1' });
    setTried(false);
    show('سُجل وقت العمل');
  };
  return (
    <div className={x.split}>
      <section aria-label="سجل الوقت">
        {mine.length === 0 ? (
          <Empty icon="clock" title="لا وقت مسجلاً على هذه القضية" />
        ) : (
          <ul className={x.lines}>
            {mine.map((e) => (
              <li key={e.id}>
                <b className={x.hrs}>{hoursLabel(e.minutes)}</b>
                <div className={s.grow}>
                  <strong>{e.note}</strong>
                  <small>{gDate(e.date)}، {sar(amountOf(e))}</small>
                </div>
                <Tag t={e.invoice ? 'ok' : 'warn'}>{e.invoice ? 'مفوتر' : 'غير مفوتر'}</Tag>
              </li>
            ))}
          </ul>
        )}
        {unbilled > 0 && (
          <p className={x.owed}>
            غير المفوتر: <b>{sar(unbilled)}</b>
            <Link to={href('billing')} go={() => go('billing')} className={`${s.btn} ${s.sm}`}>إلى الفوترة</Link>
          </p>
        )}
      </section>
      <form onSubmit={add} noValidate className={x.panel}>
        <h2 className={x.h2}>تسجيل وقت</h2>
        <Field label="العمل المنجز" error={tried ? errNote : undefined}>
          <input className={s.input} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
        <div className={s.formGrid}>
          <Field label="الساعات" error={tried ? errHours : undefined}>
            <input className={s.input} type="number" inputMode="decimal" step="0.25" min="0.25" max="16" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} />
          </Field>
          <Field label="أجر الساعة (ر.س)" error={tried ? errRate : undefined}>
            <input className={s.input} type="number" inputMode="numeric" step="50" min="100" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} />
          </Field>
        </div>
        <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>إضافة إلى السجل</button>
      </form>
    </div>
  );
}

const tabs = [
  ['sessions', 'الجلسات'],
  ['docs', 'المستندات'],
  ['parties', 'الأطراف'],
  ['time', 'الوقت'],
] as const;

function CaseFile(ctx: Ctx & { c: Case }) {
  const { c, setCases, show, go, href, tasks } = ctx;
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('sessions');
  const [confirming, setConfirming] = useState(false);
  const patch = (p: Partial<Case>) => setCases((list) => list.map((k) => (k.id === c.id ? { ...k, ...p } : k)));
  const left = c.next && c.next.date >= todayIso() ? countdown(c.next.date) : null;
  const open = tasks.filter((t) => t.caseId === c.id && !t.done);
  return (
    <>
      <Link to={href('cases')} go={() => go('cases')} className={x.back}><Icon name="arrowR" size={16} />سجل القضايا</Link>
      <header className={x.docket}>
        <div className={x.docketNo}>
          <small>قيد رقم</small>
          <b className={s.num}>{c.number}</b>
          <span>{c.kind}</span>
        </div>
        <div className={x.docketBody}>
          <h1>{c.title}</h1>
          <p className={x.versus}>
            <span>{c.client}</span>
            <em>ضد</em>
            <span>{c.opponent}</span>
          </p>
          <p>{c.court}، {c.lawyer}</p>
        </div>
        <div className={x.docketNext}>
          {left && c.next ? (
            <>
              <b>{left.text}</b>
              <span>{gDate(c.next.date)}، {timeLabel(c.next.time)}</span>
              <span>{c.next.room}</span>
            </>
          ) : (
            <span>لا موعد جلسة محدد</span>
          )}
        </div>
        <ol className={x.stages} aria-label="مراحل القضية">
          {stages.map((st, i) => (
            <li key={st} className={i < c.stage ? x.done : i === c.stage ? x.now : ''} aria-current={i === c.stage ? 'step' : undefined}>
              <i aria-hidden="true">{i < c.stage ? <Icon name="check" size={12} /> : null}</i>
              {st}
            </li>
          ))}
        </ol>
      </header>
      <div className={`${s.spread} ${x.tabRow}`}>
        <div className={x.tabs} role="group" aria-label="أقسام الملف">
          {tabs.map(([id, label]) => (
            <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        {c.stage < stages.length - 1 && <button className={s.btn} onClick={() => setConfirming(true)}>نقل إلى مرحلة {stages[c.stage + 1]}</button>}
      </div>
      {tab === 'sessions' && <SessionPanel c={c} patch={patch} show={show} />}
      {tab === 'docs' && <DocsPanel c={c} patch={patch} show={show} />}
      {tab === 'time' && <TimePanel {...ctx} />}
      {tab === 'parties' && (
        <div className={x.parties}>
          {[
            { role: 'موكلنا', name: c.client, note: `يمثله: ${c.lawyer}` },
            { role: 'الطرف الآخر', name: c.opponent, note: 'بيانات الوكيل غير مسجلة' },
            { role: 'الجهة القضائية', name: c.court, note: `فتح الملف ${gDate(c.opened, { day: 'numeric', month: 'long', year: 'numeric' })}` },
          ].map((p) => (
            <div key={p.role}>
              <small>{p.role}</small>
              <strong>{p.name}</strong>
              <span>{p.note}</span>
            </div>
          ))}
        </div>
      )}
      <p className={x.openTasks}>
        {open.length ? `على هذا الملف ${arCount(open.length, 'مهمة مفتوحة', 'مهمتان مفتوحتان', 'مهام مفتوحة', 'مهمة مفتوحة')}.` : 'لا مهام مفتوحة على هذا الملف.'}
        <Link to={href('tasks')} go={() => go('tasks')} className={x.inline}>عرض المهام</Link>
      </p>
      {confirming && (
        <Dialog title="نقل مرحلة القضية" onClose={() => setConfirming(false)}>
          <p>ستنتقل القضية من «{stages[c.stage]}» إلى «{stages[c.stage + 1]}».</p>
          <div className={s.row}>
            <button className={`${s.btn} ${s.btnPrimary}`} onClick={() => { patch({ stage: c.stage + 1 }); setConfirming(false); show(`القضية الآن في مرحلة ${stages[c.stage + 1]}`); }}>نقل المرحلة</button>
            <button className={s.btn} onClick={() => setConfirming(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── الفوترة ───────── */
function Totals({ net }: { net: number }) {
  return (
    <dl className={x.totals}>
      <div><dt>المجموع قبل الضريبة</dt><dd>{sar(net, 2)}</dd></div>
      <div><dt>ضريبة القيمة المضافة <span className={s.num}>15%</span></dt><dd>{sar(net * VAT, 2)}</dd></div>
      <div className={x.grand}><dt>الإجمالي المستحق</dt><dd>{sar(net * (1 + VAT), 2)}</dd></div>
    </dl>
  );
}

function InvoiceSheet({ inv, cases, entries, setInvoices, go, href, show }: Ctx & { inv: Invoice }) {
  const lines = entries.filter((e) => e.invoice === inv.id);
  return (
    <>
      <Link to={href('billing')} go={() => go('billing')} className={x.back}><Icon name="arrowR" size={16} />كل الفواتير</Link>
      <article className={x.sheet}>
        <div className={s.spread}>
          <div>
            <h1>فاتورة أتعاب <span className={s.num}>{inv.number}</span></h1>
            <p>إلى {inv.client}، صدرت {gDate(inv.date, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
          <span className={`${x.stamp} ${inv.paid ? x.stampPaid : ''}`}>{inv.paid ? 'مسددة' : 'بانتظار السداد'}</span>
        </div>
        <ul className={x.lines}>
          {lines.map((e) => (
            <li key={e.id}>
              <div className={s.grow}>
                <strong>{e.note}</strong>
                <small>{cases.find((c) => c.id === e.caseId)?.title}، {hoursLabel(e.minutes)} × {sar(e.rate)}</small>
              </div>
              <b>{sar(amountOf(e), 2)}</b>
            </li>
          ))}
        </ul>
        <Totals net={lines.reduce((a, e) => a + amountOf(e), 0)} />
        {!inv.paid && (
          <button
            className={`${s.btn} ${s.btnPrimary}`}
            onClick={() => { setInvoices((p) => p.map((i) => (i.id === inv.id ? { ...i, paid: true } : i))); show('سُجل السداد'); }}
          >
            تسجيل السداد
          </button>
        )}
      </article>
    </>
  );
}

function Billing(ctx: Ctx) {
  const { cases, entries, setEntries, invoices, setInvoices, go, href, show } = ctx;
  const [client, setClient] = useState('');
  const [skipped, setSkipped] = useState<string[]>([]);
  const [pending, run] = usePending();
  const unbilled = entries.filter((e) => !e.invoice);
  const clientOf = (e: Entry) => cases.find((c) => c.id === e.caseId)?.client ?? '';
  const clients = [...new Set(unbilled.map(clientOf))];
  const current = clients.includes(client) ? client : (clients[0] ?? '');
  const mine = unbilled.filter((e) => clientOf(e) === current);
  const picked = mine.filter((e) => !skipped.includes(e.id));
  const net = picked.reduce((a, e) => a + amountOf(e), 0);
  const create = () =>
    run(() => {
      const n = 2042 + invoices.length - 1;
      const id = `inv-${n}`;
      const ids = picked.map((e) => e.id);
      setInvoices((p) => [{ id, number: `QD-${n}`, client: current, date: todayIso(), paid: false }, ...p]);
      setEntries((p) => p.map((e) => (ids.includes(e.id) ? { ...e, invoice: id } : e)));
      show('صدرت الفاتورة');
      go('billing', id);
    });
  return (
    <>
      <Head title="الفوترة" sub="حوّل ساعات العمل المسجلة إلى فاتورة أتعاب" />
      <div className={x.split}>
        <section className={x.panel} aria-labelledby="q-new-inv">
          <h2 id="q-new-inv" className={x.h2}>فاتورة جديدة</h2>
          {clients.length === 0 ? (
            <Empty icon="clock" title="لا وقت غير مفوتر" hint="سجّل وقتاً من ملف أي قضية ليظهر هنا." action={<Link to={href('cases')} go={() => go('cases')} className={s.btn}>إلى القضايا</Link>} />
          ) : (
            <>
              <Field label="العميل">
                <select className={s.input} value={current} onChange={(e) => setClient(e.target.value)}>
                  {clients.map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <ul className={x.lines}>
                {mine.map((e) => (
                  <li key={e.id}>
                    <label className={x.pick}>
                      <input type="checkbox" checked={!skipped.includes(e.id)} onChange={() => setSkipped((p) => (p.includes(e.id) ? p.filter((i) => i !== e.id) : [...p, e.id]))} />
                      <span className={s.grow}>
                        <strong>{e.note}</strong>
                        <small>{gDate(e.date)}، {hoursLabel(e.minutes)}</small>
                      </span>
                      <b>{sar(amountOf(e))}</b>
                    </label>
                  </li>
                ))}
              </ul>
              <Totals net={net} />
              {picked.length === 0 && <p className={x.err} role="alert">اختر بنداً واحداً على الأقل.</p>}
              <button className={`${s.btn} ${s.btnPrimary}`} disabled={pending || picked.length === 0} onClick={create}>{pending ? 'جارٍ الإصدار…' : 'إصدار الفاتورة'}</button>
            </>
          )}
        </section>
        <section aria-labelledby="q-inv">
          <h2 id="q-inv" className={x.h2}>الفواتير الصادرة</h2>
          {invoices.length === 0 ? (
            <Empty icon="receipt" title="لم تصدر أي فاتورة" />
          ) : (
            <ul className={x.invoices}>
              {invoices.map((i) => (
                <li key={i.id}>
                  <Link to={href('billing', i.id)} go={() => go('billing', i.id)}>
                    <span className={s.grow}>
                      <strong>{i.client}</strong>
                      <small><span className={s.num}>{i.number}</span>، {gDate(i.date)}</small>
                    </span>
                    <b>{sar(entries.filter((e) => e.invoice === i.id).reduce((a, e) => a + amountOf(e), 0) * (1 + VAT))}</b>
                    <Tag t={i.paid ? 'ok' : 'warn'}>{i.paid ? 'مسددة' : 'معلقة'}</Tag>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/* ───────── المهام ───────── */
function Tasks({ cases, tasks, setTasks, go, href, show }: Ctx) {
  const [view, setView] = useState<'open' | 'done'>('open');
  const [f, setF] = useState({ title: '', caseId: cases[0]?.id ?? '', owner: lawyers[0] as string, due: rel(3) });
  const [tried, setTried] = useState(false);
  const [doomed, setDoomed] = useState<Task | null>(null);
  const errTitle = f.title.trim().length < 4 ? 'اكتب وصف المهمة' : undefined;
  const errDue = !f.due || f.due < todayIso() ? 'اختر اليوم أو تاريخاً بعده' : undefined;
  const list = tasks.filter((t) => t.done === (view === 'done')).sort((a, b) => a.due.localeCompare(b.due));
  const add = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errTitle || errDue) return;
    setTasks((p) => [...p, { ...f, title: f.title.trim(), id: uid(), done: false }]);
    setF({ ...f, title: '' });
    setTried(false);
    setView('open');
    show('أضيفت المهمة');
  };
  return (
    <>
      <Head title="مهام المكتب" sub="ما ينتظر كل محامٍ قبل موعده">
        <div className={x.tabs} role="group" aria-label="حالة المهام">
          <button aria-pressed={view === 'open'} onClick={() => setView('open')}>المفتوحة</button>
          <button aria-pressed={view === 'done'} onClick={() => setView('done')}>المنجزة</button>
        </div>
      </Head>
      <div className={x.split}>
        <section aria-label="قائمة المهام">
          {list.length === 0 ? (
            <Empty icon="check" title={view === 'open' ? 'لا مهام مفتوحة' : 'لم تنجز مهام بعد'} />
          ) : (
            <ul className={x.lines}>
              {list.map((t) => {
                const c = cases.find((k) => k.id === t.caseId);
                const left = countdown(t.due);
                return (
                  <li key={t.id}>
                    <label className={x.check}>
                      <input type="checkbox" checked={t.done} aria-label={`إنجاز ${t.title}`} onChange={() => setTasks((p) => p.map((k) => (k.id === t.id ? { ...k, done: !k.done } : k)))} />
                    </label>
                    <div className={s.grow}>
                      <strong className={t.done ? x.struck : ''}>{t.title}</strong>
                      <small>{t.owner}{c && <>، <Link to={href('case', c.id)} go={() => go('case', c.id)} className={x.inline}>{c.title}</Link></>}</small>
                    </div>
                    <Tag t={t.done ? 'ok' : left.tone}>{t.done ? 'منجزة' : left.text}</Tag>
                    <button className={x.iconBtn} aria-label={`حذف ${t.title}`} onClick={() => setDoomed(t)}><Icon name="trash" size={18} /></button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <form onSubmit={add} noValidate className={x.panel}>
          <h2 className={x.h2}>مهمة جديدة</h2>
          <Field label="المهمة" error={tried ? errTitle : undefined}>
            <input className={s.input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </Field>
          <Field label="القضية">
            <select className={s.input} value={f.caseId} onChange={(e) => setF({ ...f, caseId: e.target.value })}>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </Field>
          <div className={s.formGrid}>
            <Field label="المكلف">
              <select className={s.input} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}>
                {lawyers.map((k) => <option key={k}>{k}</option>)}
              </select>
            </Field>
            <Field label="موعد الإنجاز" error={tried ? errDue : undefined}>
              <input type="date" className={s.input} min={todayIso()} value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
            </Field>
          </div>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>إضافة المهمة</button>
        </form>
      </div>
      {doomed && (
        <Dialog title="حذف المهمة" onClose={() => setDoomed(null)}>
          <p>ستحذف «{doomed.title}» نهائياً.</p>
          <div className={s.row}>
            <button className={`${s.btn} ${s.btnDanger}`} onClick={() => { setTasks((p) => p.filter((k) => k.id !== doomed.id)); setDoomed(null); show('حُذفت المهمة'); }}>حذف</button>
            <button className={s.btn} onClick={() => setDoomed(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── الهيكل ───────── */
export default function Qadiya() {
  const { page, param, go, href } = useRoute('qadiya', pages, 'agenda');
  const [cases, setCases] = usePersisted<Case[]>('qadiya:cases', seedCases);
  const [entries, setEntries] = usePersisted<Entry[]>('qadiya:entries', seedEntries);
  const [invoices, setInvoices] = usePersisted<Invoice[]>('qadiya:invoices', seedInvoices);
  const [tasks, setTasks] = usePersisted<Task[]>('qadiya:tasks', seedTasks);
  const [toast, show] = useToast();
  useTitle(`${pageTitle[page]} — قضية`);
  const ctx: Ctx = { cases, setCases, entries, setEntries, invoices, setInvoices, tasks, setTasks, go, href, show };
  const active = page === 'case' ? 'cases' : page;
  const file = cases.find((c) => c.id === param);
  const inv = invoices.find((i) => i.id === param);
  const openTasks = tasks.filter((t) => !t.done).length;

  return (
    <div className={x.theme}>
      <aside className={x.spine}>
        <div className={x.brand}>
          <strong>قضية</strong>
          <small>مكتب السنبلة للمحاماة</small>
        </div>
        <nav aria-label="أقسام النظام">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id} className={x.navLink}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
              {n.id === 'tasks' && openTasks > 0 && <b className={s.num}>{openTasks}</b>}
            </Link>
          ))}
        </nav>
      </aside>
      <main className={x.main}>
        <div className={`${x.page} ${s.enter}`} key={`${page}/${param}`}>
          {page === 'agenda' && <Agenda {...ctx} />}
          {page === 'cases' && <Cases {...ctx} />}
          {page === 'case' && (file ? <CaseFile {...ctx} c={file} /> : <Missing label="لم نجد هذه القضية" to={href('cases')} go={() => go('cases')} />)}
          {page === 'billing' && !param && <Billing {...ctx} />}
          {page === 'billing' && param && (inv ? <InvoiceSheet {...ctx} inv={inv} /> : <Missing label="لم نجد هذه الفاتورة" to={href('billing')} go={() => go('billing')} />)}
          {page === 'tasks' && <Tasks {...ctx} />}
        </div>
      </main>
      <Toast toast={toast} />
    </div>
  );
}
