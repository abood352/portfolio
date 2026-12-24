import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/almarai/800.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './hasala.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['circles', 'circle', 'create', 'timeline', 'jars'] as const;
type Page = (typeof PAGES)[number];
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

const ME = 'me';
const MIN_SEATS = 3;
const MAX_SEATS = 12;
const MIN_AMOUNT = 100;
const MAX_AMOUNT = 20000;

/* ───────── model ───────── */
interface Member {
  id: string;
  name: string;
  phone: string;
}
interface Circle {
  id: string;
  name: string;
  amount: number;
  /** date of the first payout */
  start: string;
  /** in turn order */
  members: Member[];
  /** turns already handed over */
  done: number;
  /** member ids who paid the current month */
  paid: string[];
  reminded: Record<string, string>;
}
interface Entry {
  id: string;
  amount: number;
  date: string;
}
interface Jar {
  id: string;
  name: string;
  goal: number;
  entries: Entry[];
}

const PEOPLE: Member[] = [
  { id: ME, name: 'أنا', phone: '0504471236' },
  { id: 'p1', name: 'نورة القحطاني', phone: '0553018842' },
  { id: 'p2', name: 'فيصل الدوسري', phone: '0547720193' },
  { id: 'p3', name: 'ريم العتيبي', phone: '0568841200' },
  { id: 'p4', name: 'عبدالرحمن بن عبدالعزيز آل الشيخ', phone: '0539904417' },
  { id: 'p5', name: 'هند الشمري', phone: '0502216638' },
  { id: 'p6', name: 'ماجد الغامدي', phone: '' },
  { id: 'p7', name: 'لمى الزهراني', phone: '0556630981' },
];

const pick = (...ids: string[]) => ids.map((id) => PEOPLE.find((p) => p.id === id) ?? PEOPLE[0]);

function seedCircles(): Circle[] {
  const today = todayIso();
  return [
    { id: 'family', name: 'جمعية أم فهد', amount: 1500, start: addDays(today, -84), done: 3, members: pick('p1', 'p4', 'p3', 'p2', ME, 'p5', 'p6', 'p7'), paid: ['p1', 'p4', 'p3', 'p6', 'p5'], reminded: {} },
    { id: 'office', name: 'قسم المحاسبة', amount: 750, start: addDays(today, -34), done: 1, members: pick('p6', ME, 'p2', 'p7', 'p5'), paid: ['p6', ME, 'p2', 'p5'], reminded: {} },
    { id: 'trip', name: 'استراحة الخميس', amount: 350, start: addDays(today, -125), done: 4, members: pick('p3', ME, 'p1', 'p7'), paid: [], reminded: {} },
  ];
}

function seedJars(): Jar[] {
  const today = todayIso();
  return [
    { id: 'umrah', name: 'تذاكر جورجيا', goal: 9200, entries: [{ id: 'e1', amount: 1284.5, date: addDays(today, -61) }, { id: 'e2', amount: 2000, date: addDays(today, -30) }, { id: 'e7', amount: -350, date: addDays(today, -17) }, { id: 'e3', amount: 615.25, date: addDays(today, -2) }] },
    { id: 'laptop', name: 'كفرات وصيانة الكامري', goal: 2350, entries: [{ id: 'e4', amount: 700, date: addDays(today, -40) }, { id: 'e5', amount: 450, date: addDays(today, -9) }] },
    { id: 'gift', name: 'أضحية', goal: 1800, entries: [{ id: 'e6', amount: 1765, date: addDays(today, -12) }] },
  ];
}

/* ───────── derived ───────── */
function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.split('-').map(Number);
  // keep the chosen day, clamped to the length of the target month
  const lastDay = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  const next = new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
  return next.toISOString().slice(0, 10);
}
const potOf = (c: Circle) => c.amount * c.members.length;
const isOver = (c: Circle) => c.done >= c.members.length;
const dueOf = (c: Circle, turn: number) => addMonths(c.start, turn);
const unpaidOf = (c: Circle) => (isOver(c) ? [] : c.members.filter((m) => !c.paid.includes(m.id)));
const isLate = (c: Circle) => !isOver(c) && dueOf(c, c.done) < todayIso();
const savedOf = (j: Jar) => Math.round(j.entries.reduce((a, e) => a + e.amount, 0) * 100) / 100;
/** riyals, with halalas only when there are any */
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const days = (n: number) => arCount(n, 'يومًا واحدًا', 'يومين', 'أيام', 'يومًا');
const installments = (n: number) => arCount(n, 'قسط واحد', 'قسطان', 'أقساط', 'قسطًا');
const firstName = (name: string) => name.split(' ')[0];
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
const months = (n: number) => arCount(n, 'شهر واحد', 'شهران', 'أشهر', 'شهرًا');
const latinDigits = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
// accepts Arabic digits, thousands separators and the Arabic decimal mark
const toNumber = (v: string) => Number(latinDigits(v).replace(/٫/g, '.').replace(/[,،٬\s]/g, ''));
const toPhone = (v: string) => latinDigits(v).replace(/[\s-]/g, '');
const validPhone = (v: string) => v === '' || /^05\d{8}$/.test(v);

function statement(c: Circle) {
  const to = c.members[c.done];
  const unpaid = unpaidOf(c);
  return [
    `كشف ${c.name}، الدور ${c.done + 1}`,
    `المستلم: ${to.id === ME ? 'أنا' : to.name}`,
    `المبلغ: ${sar(potOf(c))}`,
    `التسليم: ${longDate(dueOf(c, c.done))}`,
    '',
    ...c.members.map((m) => `${m.name}: ${c.paid.includes(m.id) ? 'وصل' : 'لم يصل'}`),
    '',
    unpaid.length ? `الباقي: ${installments(unpaid.length)}، ${sar(unpaid.length * c.amount)}` : 'كل الأقساط وصلت',
    ...(c.done + 1 < c.members.length ? ['', 'الأدوار الباقية:', ...c.members.slice(c.done + 1).map((m, i) => `${c.done + 2 + i}. ${m.name}، ${gDate(dueOf(c, c.done + 1 + i), { month: 'long' })}`)] : []),
  ].join('\n');
}

function Money({ n }: { n: number }) {
  return <span className={x.num}>{sar(n)}</span>;
}

/* ───────── circles list ───────── */
function Circles({ circles, href, go }: { circles: Circle[]; href: Href; go: Go }) {
  const [view, setView] = useState<'live' | 'over'>('live');
  const live = circles.filter((c) => !isOver(c));
  const shown = circles.filter((c) => (view === 'over' ? isOver(c) : !isOver(c)));
  const mine = live
    .map((c) => ({ c, turn: c.members.findIndex((m) => m.id === ME) }))
    .filter(({ c, turn }) => turn >= c.done)
    .map(({ c, turn }) => ({ c, turn, date: dueOf(c, turn) }))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const monthly = live.reduce((a, c) => a + c.amount, 0);

  return (
    <div>
      <header className={x.hero}>
        <h1>حصّالة</h1>
        {mine ? (
          <Link to={href('circle', mine.c.id)} go={() => go('circle', mine.c.id)} className={x.next}>
            <span>{mine.date < todayIso() ? `دورك متأخر، ${unpaidOf(mine.c).length ? `باقي ${arCount(unpaidOf(mine.c).length, 'دفعة', 'دفعتين', 'دفعات', 'دفعة')}` : 'جاهز للتسليم'} في ${mine.c.name}` : `دورك القادم في ${mine.c.name}`}</span>
            <strong className={x.num}>{sar(potOf(mine.c))}</strong>
            <span>{longDate(mine.date)}</span>
          </Link>
        ) : (
          <p className={x.next}><span>لا يوجد دور قادم لك.</span></p>
        )}
        <p className={x.muted}>أقساطك الشهرية <Money n={monthly} /></p>
      </header>

      <section>
        <div className={x.filter} role="group" aria-label="تصفية الجمعيات">
          <button type="button" aria-pressed={view === 'live'} onClick={() => setView('live')}>الجارية</button>
          <button type="button" aria-pressed={view === 'over'} onClick={() => setView('over')}>المنتهية</button>
        </div>
        {shown.length === 0 ? (
          <div className={x.empty}>
            <p>{view === 'live' ? 'لا توجد جمعيات قائمة.' : 'لم تنته أي جمعية بعد. تظهر هنا بعد أن يستلم كل أعضائها.'}</p>
            {view === 'live' && <Link to={href('create')} go={() => go('create')} className={x.btnPrimary}>إنشاء جمعية</Link>}
          </div>
        ) : (
          <ul className={x.rows}>
            {shown.map((c) => {
              const left = unpaidOf(c).length;
              return (
                <li key={c.id}>
                  <Link to={href('circle', c.id)} go={() => go('circle', c.id)} className={x.row}>
                    <span className={x.who}>
                      <strong>{c.name}</strong>
                      <small>الدور {Math.min(c.done + 1, c.members.length)} من {c.members.length}</small>
                      {isOver(c) ? (
                        <small className={x.ok}>اكتملت كل الأدوار</small>
                      ) : left === 0 ? (
                        <small className={x.ok}>وصلت كل الأقساط، جاهزة للتسليم</small>
                      ) : (
                        <small className={isLate(c) ? x.late : x.wait}>{isLate(c) ? `متأخر ${days(daysBetween(dueOf(c, c.done), todayIso()))}، ` : ''}باقي {installments(left)}، <Money n={left * c.amount} /></small>
                      )}
                    </span>
                    <span className={x.amount}>
                      <b><Money n={c.amount} /></b>
                      <small>شهريًا</small>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── one circle ───────── */
function CircleView({
  circle,
  href,
  go,
  onToggle,
  onRemind,
  onDeliver,
  onDelete,
  onEdit,
  onStatement,
}: {
  circle: Circle;
  href: Href;
  go: Go;
  onToggle: (memberId: string) => void;
  onRemind: (members: Member[]) => void;
  onDeliver: () => void;
  onDelete: () => void;
  onEdit: (memberId: string) => void;
  onStatement: () => void;
}) {
  const n = circle.members.length;
  const unpaid = unpaidOf(circle);
  const over = isOver(circle);
  const receiver = over ? null : circle.members[circle.done];
  const collected = (n - unpaid.length) * circle.amount;

  return (
    <div>
      <header className={x.topbar}>
        <Link to={href('circles')} go={() => go('circles')} className={x.back}><Icon name="arrowR" size={18} />الجمعيات</Link>
        <h1>{circle.name}</h1>
        {over ? (
          <p>انتهت هذه الجمعية واستلم الجميع دوره.</p>
        ) : (
          <>
            <p className={isLate(circle) ? x.late : x.muted}>{isLate(circle) ? `متأخر ${days(daysBetween(dueOf(circle, circle.done), todayIso()))}، موعد التسليم كان ` : 'موعد التسليم: '}{longDate(dueOf(circle, circle.done))}</p>
            <button type="button" className={`${x.btn} ${x.statement}`} onClick={onStatement}><Icon name="copy" size={16} /> نسخ كشف الشهر</button>
          </>
        )}
      </header>

      <ol className={`${x.rows} ${x.ledger}`}>
        {circle.members.map((m, i) => {
          const paid = circle.paid.includes(m.id);
          const reminded = circle.reminded[m.id];
          const now = !over && i === circle.done;
          const date = longDate(dueOf(circle, i));
          return (
            <li key={m.id} className={now ? x.now : undefined} aria-current={now ? 'step' : undefined}>
              <b className={x.turn}>{i + 1}</b>
              <button type="button" className={`${x.who} ${x.edit}`} aria-label={`تعديل ${m.name}`} onClick={() => onEdit(m.id)}>
                {now && <small className={x.nowLabel}>الدور الحالي</small>}
                <strong>{m.name}</strong>
                <small>{i < circle.done ? 'سُلّم ' : 'موعده '}{date}</small>
                {!over && <small className={paid ? x.ok : x.wait}>{paid ? 'وصل القسط' : reminded ? `لم يصل القسط، تذكير ${gDate(reminded)}` : 'لم يصل القسط'}</small>}
              </button>
              {!over && !paid && m.id !== ME && (
                <button type="button" className={x.iconBtn} aria-label={`تذكير ${m.name}`} onClick={() => onRemind([m])}><Icon name="bell" size={18} /></button>
              )}
              {!over && (
                <button type="button" className={`${x.pay} ${paid ? x.payOn : ''}`} aria-pressed={paid} aria-label={`دفعة ${m.name}`} onClick={() => onToggle(m.id)}>
                  {paid ? 'مدفوع' : 'سجّل'}
                </button>
              )}
            </li>
          );
        })}
      </ol>

      <section className={x.body}>
        {!over && (
          <>
            <p className={x.total}>
              <span>المحصّل</span>
              <b className={x.num}>{collected.toLocaleString('en-US')} من {sar(potOf(circle))}</b>
            </p>
            <button type="button" className={x.btnPrimary} disabled={unpaid.length > 0} onClick={onDeliver}>
              {receiver?.id === ME ? 'استلمت' : 'سلّم'} <Money n={potOf(circle)} />{receiver?.id === ME ? '' : ` إلى ${receiver?.name}`}
            </button>
            {unpaid.length > 0 && <p className={x.hint}>يتفعّل التسليم بعد تسجيل كل الأقساط.</p>}
            {unpaid.some((m) => m.id !== ME) && (
              <button type="button" className={x.btn} onClick={() => onRemind(unpaid.filter((m) => m.id !== ME))}>ذكّر من لم يدفع</button>
            )}
          </>
        )}
        <button type="button" className={x.textDanger} onClick={onDelete}>احذف الجمعية</button>
      </section>
    </div>
  );
}

/* ───────── create ───────── */
interface Draft {
  name: string;
  amount: string;
  seats: number;
  start: string;
  /** turns already handed over before the circle was entered here */
  done: number;
  members: Member[];
}

const freshDraft = (): Draft => ({ name: '', amount: '1000', seats: 5, start: addDays(todayIso(), 10), done: 0, members: [PEOPLE[0]] });

function Create({ contacts, onCreate }: { contacts: Member[]; onCreate: (c: Circle) => void }) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(freshDraft);
  const [person, setPerson] = useState({ name: '', phone: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const amount = toNumber(draft.amount);
  const full = draft.members.length >= draft.seats;
  const suggestions = contacts.filter((p) => p.id !== ME && !draft.members.some((m) => m.id === p.id));

  const patch = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }));
    setErrors({});
  };

  const toMembers = (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (draft.name.trim().length < 3) found.name = 'اكتب اسمًا من 3 أحرف على الأقل.';
    if (!Number.isInteger(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) found.amount = `أدخل مبلغًا صحيحًا بين ${MIN_AMOUNT} و ${MAX_AMOUNT}.`;
    if (!draft.start) found.start = 'اختر تاريخ أول تسليم.';
    else if (draft.done === 0 && draft.start < todayIso()) found.start = 'اختر تاريخ اليوم أو بعده، أو حدد الأدوار المنتهية.';
    else if (draft.done > 0 && addMonths(draft.start, draft.done - 1) > todayIso()) found.start = 'التاريخ لا يتفق مع عدد الأدوار المنتهية.';
    setErrors(found);
    if (Object.keys(found).length === 0) setStep(1);
  };

  const addPerson = (e: FormEvent) => {
    e.preventDefault();
    const name = person.name.trim();
    const phone = toPhone(person.phone);
    const found: Record<string, string> = {};
    if (name.length < 2) found.person = 'اكتب اسم العضو.';
    else if (draft.members.some((m) => m.name === name)) found.person = 'هذا الاسم مضاف بالفعل.';
    if (!validPhone(phone)) found.phone = 'رقم الجوال 10 خانات ويبدأ بـ 05.';
    setErrors(found);
    if (Object.keys(found).length) return;
    setDraft((d) => ({ ...d, members: [...d.members, { id: uid(), name, phone }] }));
    setPerson({ name: '', phone: '' });
  };

  const move = (i: number, by: number) => {
    const next = [...draft.members];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    patch({ members: next });
  };

  const shuffle = () => {
    const next = [...draft.members];
    // turns already handed over stay where they are
    for (let i = next.length - 1; i > draft.done; i--) {
      const j = draft.done + Math.floor(Math.random() * (i - draft.done + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    patch({ members: next });
  };

  const save = () =>
    run(() => onCreate({ id: uid(), name: draft.name.trim(), amount, start: draft.start, members: draft.members, done: draft.done, paid: [], reminded: {} }));

  return (
    <div>
      <header className={x.topbar}>
        <h1>جمعية جديدة</h1>
        <p className={x.muted} aria-live="polite">الخطوة {step + 1} من 3: {['المبلغ', 'الأعضاء', 'الأدوار'][step]}</p>
      </header>

      <section className={x.body}>
        {step === 0 && (
          <form className={x.form} onSubmit={toMembers} noValidate>
            <label className={x.field}>
              <span>اسم الجمعية</span>
              <input className={x.input} value={draft.name} maxLength={30} placeholder="جمعية الجيران" aria-invalid={!!errors.name} onChange={(e) => patch({ name: e.target.value })} />
              {errors.name && <em className={x.error}>{errors.name}</em>}
            </label>
            <label className={x.field}>
              <span>قسط كل عضو شهريًا (ر.س)</span>
              <input className={x.input} inputMode="numeric" value={draft.amount} aria-invalid={!!errors.amount} onChange={(e) => patch({ amount: e.target.value })} />
              {errors.amount && <em className={x.error}>{errors.amount}</em>}
            </label>
            <div className={x.stepper}>
              <span>المدة<small>عضو لكل شهر</small></span>
              <button type="button" aria-label="إنقاص شهر" disabled={draft.seats <= Math.max(MIN_SEATS, draft.members.length)} onClick={() => patch({ seats: draft.seats - 1, done: Math.min(draft.done, draft.seats - 2) })}>
                <Icon name="minus" size={18} />
              </button>
              <output>{months(draft.seats)}</output>
              <button type="button" aria-label="زيادة شهر" disabled={draft.seats >= MAX_SEATS} onClick={() => patch({ seats: draft.seats + 1 })}><Icon name="plus" size={18} /></button>
            </div>
            <div className={x.stepper}>
              <span>أدوار انتهت<small>لجمعية بدأت من قبل</small></span>
              <button type="button" aria-label="إنقاص دور منتهٍ" disabled={draft.done <= 0} onClick={() => patch({ done: draft.done - 1 })}><Icon name="minus" size={18} /></button>
              <output>{draft.done}</output>
              <button type="button" aria-label="زيادة دور منتهٍ" disabled={draft.done >= draft.seats - 1} onClick={() => patch({ done: draft.done + 1 })}><Icon name="plus" size={18} /></button>
            </div>
            <label className={x.field}>
              <span>تاريخ أول تسليم</span>
              {/* The native date text follows the browser locale; show Latin digits over it until the user types. */}
              <span className={x.date}>
                <input className={x.input} type="date" value={draft.start} min={draft.done > 0 ? undefined : todayIso()} aria-invalid={!!errors.start} onKeyDown={(e) => e.key !== 'Tab' && (e.currentTarget.dataset.typing = '')} onBlur={(e) => delete e.currentTarget.dataset.typing} onChange={(e) => patch({ start: e.target.value })} />
                {draft.start && <span aria-hidden="true">{longDate(draft.start)}</span>}
              </span>
              {errors.start && <em className={x.error}>{errors.start}</em>}
            </label>
            <p className={x.sum}>يستلم كل عضو <b>{Number.isFinite(amount) && amount > 0 ? sar(amount * draft.seats) : sar(0)}</b> مرة واحدة</p>
            <button type="submit" className={x.btnPrimary}>التالي: الأعضاء</button>
          </form>
        )}

        {step === 1 && (
          <>
            <div className={x.spread}><h2>الأعضاء</h2><span>{draft.members.length} من {draft.seats}</span></div>
            <ul className={x.rows}>
              {draft.members.map((m) => (
                <li key={m.id}>
                  <span className={x.who}><strong>{m.name}</strong><small className={x.num}>{m.phone || 'بلا رقم'}</small></span>
                  {m.id !== ME && (
                    <button type="button" className={x.iconBtn} aria-label={`إزالة ${m.name}`} onClick={() => patch({ members: draft.members.filter((o) => o.id !== m.id) })}>
                      <Icon name="x" size={18} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {!full && (
              <>
                {suggestions.length > 0 && (
                  <ul className={x.adds} aria-label="أعضاء سابقون">
                    {suggestions.map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => patch({ members: [...draft.members, p] })}><span>{p.name}</span><Icon name="plus" size={16} /></button>
                      </li>
                    ))}
                  </ul>
                )}
                <form className={x.form} onSubmit={addPerson} noValidate>
                  <label className={x.field}>
                    <span>اسم عضو آخر</span>
                    <input className={x.input} value={person.name} maxLength={30} aria-invalid={!!errors.person} onChange={(e) => setPerson({ ...person, name: e.target.value })} />
                    {errors.person && <em className={x.error}>{errors.person}</em>}
                  </label>
                  <label className={x.field}>
                    <span>رقم الجوال (اختياري)</span>
                    <input className={x.input} dir="ltr" inputMode="tel" value={person.phone} maxLength={14} placeholder="05XXXXXXXX" aria-invalid={!!errors.phone} onChange={(e) => setPerson({ ...person, phone: e.target.value })} />
                    {errors.phone && <em className={x.error}>{errors.phone}</em>}
                  </label>
                  <button type="submit" className={x.btn}>أضف العضو</button>
                </form>
              </>
            )}
            <div className={x.pair}>
              <button type="button" className={x.btn} onClick={() => setStep(0)}>السابق</button>
              <button type="button" className={x.btnPrimary} disabled={draft.members.length !== draft.seats} onClick={() => setStep(2)}>التالي: الأدوار</button>
            </div>
            {!full && <p className={x.hint}>أضف {arCount(draft.seats - draft.members.length, 'عضوًا واحدًا', 'عضوين', 'أعضاء', 'عضوًا')} لإكمال المقاعد.</p>}
          </>
        )}

        {step === 2 && (
          <>
            <div className={x.spread}><h2>ترتيب الأدوار</h2><button type="button" className={x.btn} onClick={shuffle}>قرعة</button></div>
            <ol className={x.rows}>
              {draft.members.map((m, i) => (
                <li key={m.id}>
                  <b className={x.turn}>{i + 1}</b>
                  <span className={x.who}><strong>{m.name}</strong><small>{i < draft.done ? 'سُلّم، ' : ''}{gDate(addMonths(draft.start, i), { month: 'long', year: 'numeric' })}</small></span>
                  <button type="button" className={x.iconBtn} aria-label={`تقديم ${m.name}`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevD" size={18} className={x.flip} /></button>
                  <button type="button" className={x.iconBtn} aria-label={`تأخير ${m.name}`} disabled={i === draft.members.length - 1} onClick={() => move(i, 1)}>
                    <Icon name="chevD" size={18} />
                  </button>
                </li>
              ))}
            </ol>
            <div className={x.pair}>
              <button type="button" className={x.btn} disabled={pending} onClick={() => setStep(1)}>السابق</button>
              <button type="button" className={x.btnPrimary} disabled={pending} onClick={save}>{pending ? 'جارٍ الإنشاء…' : 'إنشاء الجمعية'}</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/* ───────── timeline ───────── */
function Timeline({ circles, href, go }: { circles: Circle[]; href: Href; go: Go }) {
  const [onlyMine, setOnlyMine] = useState(false);
  const rows = circles
    .flatMap((c) => c.members.map((m, turn) => ({ c, m, turn, date: dueOf(c, turn) })))
    .filter((r) => r.turn >= r.c.done && (!onlyMine || r.m.id === ME))
    .sort((a, b) => a.date.localeCompare(b.date));
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = gDate(r.date, { month: 'long', year: 'numeric' });
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }

  return (
    <div>
      <header className={x.topbar}>
        <h1>مواعيد الاستلام</h1>
      </header>
      <div className={x.filter} role="group" aria-label="تصفية المواعيد">
        <button type="button" aria-pressed={!onlyMine} onClick={() => setOnlyMine(false)}>كل الأعضاء</button>
        <button type="button" aria-pressed={onlyMine} onClick={() => setOnlyMine(true)}>دوري فقط</button>
      </div>
      {rows.length === 0 ? (
        <div className={x.empty}>
          <p>{onlyMine ? 'استلمت كل أدوارك في الجمعيات الحالية.' : 'لا توجد مواعيد قادمة. أنشئ جمعية لتظهر مواعيدها هنا.'}</p>
          {onlyMine && <button type="button" className={x.btn} onClick={() => setOnlyMine(false)}>عرض كل الأعضاء</button>}
        </div>
      ) : (
        [...groups].map(([month, list]) => (
          <section key={month} className={x.month}>
            <h2>{month}</h2>
            <ul className={x.rows}>
              {list.map((r) => (
                <li key={`${r.c.id}-${r.m.id}`} className={r.m.id === ME ? x.mine : undefined}>
                  <Link to={href('circle', r.c.id)} go={() => go('circle', r.c.id)} className={x.row}>
                    <b className={x.turn}>{Number(r.date.slice(8))}</b>
                    <span className={x.who}><strong>{r.m.id === ME ? 'دورك' : r.m.name}</strong><small>{r.c.name}</small></span>
                    <span className={x.amount}><b><Money n={potOf(r.c)} /></b></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

/* ───────── jars ───────── */
function Jars({ jars, onMove, onNew, onDelete }: { jars: Jar[]; onMove: (id: string) => void; onNew: () => void; onDelete: (id: string) => void }) {
  const total = jars.reduce((a, j) => a + savedOf(j), 0);
  return (
    <div>
      <header className={x.topbar}><h1>الأهداف</h1></header>
      {jars.length === 0 ? (
        <div className={x.empty}><p>لا توجد أهداف. أضف هدفًا لتبدأ تسجيل الإيداعات.</p></div>
      ) : (
        <ul className={x.rows}>
          {jars.map((j) => {
            const saved = savedOf(j);
            const last = j.entries[j.entries.length - 1];
            return (
              <li key={j.id} className={x.goal}>
                <div className={x.spread}>
                  <h2>{j.name}</h2>
                  <span className={x.amount}><b className={x.num}>{money(saved)}</b></span>
                </div>
                <div className={x.spread}>
                  <small>من <Money n={j.goal} /></small>
                  <small className={saved >= j.goal ? x.ok : x.muted}>{saved >= j.goal ? 'اكتمل الهدف' : `${Math.floor((saved / j.goal) * 100)}% من الهدف`}</small>
                </div>
                <div className={x.line} aria-hidden="true"><i style={{ inlineSize: `${Math.max(0, Math.min(100, (saved / j.goal) * 100))}%` }} /></div>
                <small className={x.muted}>{last ? `آخر حركة: ${last.amount > 0 ? 'إيداع' : 'سحب'} ${money(Math.abs(last.amount))} في ${gDate(last.date)}` : 'لا حركات بعد'}</small>
                <div className={x.actions}>
                  <button type="button" className={x.btn} onClick={() => onMove(j.id)}>أودع أو اسحب</button>
                  <button type="button" className={x.iconBtn} aria-label={`حذف هدف ${j.name}`} onClick={() => onDelete(j.id)}><Icon name="trash" size={17} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <section className={x.body}>
        {jars.length > 0 && (
          <p className={x.total}><span>مجموع المدخر</span><b className={x.num}>{money(total)}</b></p>
        )}
        <button type="button" className={x.btnPrimary} onClick={onNew}>هدف جديد</button>
      </section>
    </div>
  );
}

function MoveForm({ jar, onSave }: { jar: Jar; onSave: (amount: number) => void }) {
  const [kind, setKind] = useState<'in' | 'out'>('in');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const saved = savedOf(jar);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = toNumber(value);
    if (!(n > 0 && n <= 100000) || Math.round(n * 100) / 100 !== n) return setError('أدخل مبلغًا حتى 100,000، بخانتين عشريتين على الأكثر.');
    if (kind === 'out' && n > saved) return setError(`المتاح للسحب ${money(saved)} فقط.`);
    onSave(kind === 'in' ? n : -n);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <div className={x.filter} role="group" aria-label="نوع الحركة">
        <button type="button" aria-pressed={kind === 'in'} onClick={() => setKind('in')}>إيداع</button>
        <button type="button" aria-pressed={kind === 'out'} onClick={() => setKind('out')}>سحب</button>
      </div>
      <label className={x.field}>
        <span>المبلغ (ر.س)</span>
        <input
          className={x.input}
          inputMode="decimal"
          value={value}
          aria-invalid={!!error}
          onChange={(e) => {
            setValue(e.target.value);
            setError('');
          }}
        />
        {error && <em className={x.error}>{error}</em>}
      </label>
      <div className={x.quick}>{[50, 100, 500].map((n) => (<button key={n} type="button" onClick={() => setValue(String(n))}>{sar(n)}</button>))}</div>
      <button type="submit" className={x.btnPrimary}>احفظ</button>
      {jar.entries.length > 0 && (
        <div className={x.moves}>
          <h4>آخر الحركات</h4>
          <ul>
            {jar.entries.slice(-5).reverse().map((e) => (
              <li key={e.id}>
                <span>{e.amount > 0 ? 'إيداع' : 'سحب'}، {gDate(e.date)}</span>
                <b className={x.num}>{money(Math.abs(e.amount))}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}

function JarForm({ onSave }: { onSave: (name: string, goal: number) => void }) {
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [errors, setErrors] = useState<{ name?: string; goal?: string }>({});
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = toNumber(goal);
    const found: typeof errors = {};
    if (name.trim().length < 2) found.name = 'اكتب اسم الهدف.';
    if (!Number.isInteger(n) || n < 50 || n > 500000) found.goal = 'أدخل هدفًا بين 50 و 500,000.';
    setErrors(found);
    if (!found.name && !found.goal) onSave(name.trim(), n);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>الهدف</span>
        <input className={x.input} value={name} maxLength={24} placeholder="أثاث المجلس" aria-invalid={!!errors.name} onChange={(e) => setName(e.target.value)} />
        {errors.name && <em className={x.error}>{errors.name}</em>}
      </label>
      <label className={x.field}>
        <span>المبلغ المطلوب (ر.س)</span>
        <input className={x.input} inputMode="numeric" value={goal} aria-invalid={!!errors.goal} onChange={(e) => setGoal(e.target.value)} />
        {errors.goal && <em className={x.error}>{errors.goal}</em>}
      </label>
      <button type="submit" className={x.btnPrimary}>أنشئ الهدف</button>
    </form>
  );
}

/* ───────── member editor ───────── */
function MemberForm({ circle, member, onSave }: { circle: Circle; member: Member; onSave: (next: Member, turn: number) => void }) {
  const at = circle.members.findIndex((m) => m.id === member.id);
  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(member.phone);
  const [turn, setTurn] = useState(at);
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {};
    if (name.trim().length < 2) found.name = 'اكتب اسم العضو.';
    else if (circle.members.some((m) => m.id !== member.id && m.name === name.trim())) found.name = 'هذا الاسم مضاف بالفعل.';
    if (!validPhone(toPhone(phone))) found.phone = 'رقم الجوال 10 خانات ويبدأ بـ 05.';
    setErrors(found);
    if (!found.name && !found.phone) onSave({ ...member, name: name.trim(), phone: toPhone(phone) }, turn);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      {member.id !== ME && (
        <label className={x.field}>
          <span>الاسم</span>
          <input className={x.input} value={name} maxLength={40} aria-invalid={!!errors.name} onChange={(e) => setName(e.target.value)} />
          {errors.name && <em className={x.error}>{errors.name}</em>}
        </label>
      )}
      <label className={x.field}>
        <span>رقم الجوال (اختياري)</span>
        <input className={x.input} dir="ltr" inputMode="tel" value={phone} maxLength={14} aria-invalid={!!errors.phone} onChange={(e) => setPhone(e.target.value)} />
        {errors.phone && <em className={x.error}>{errors.phone}</em>}
      </label>
      {at >= circle.done && (
        <label className={x.field}>
          <span>الدور (يتبادل مع صاحبه)</span>
          <select className={x.input} value={turn} onChange={(e) => setTurn(Number(e.target.value))}>
            {circle.members.map((m, i) => (i < circle.done ? null : <option key={m.id} value={i}>{i + 1}. {m.name}</option>))}
          </select>
        </label>
      )}
      <button type="submit" className={x.btnPrimary}>احفظ</button>
    </form>
  );
}

/* ───────── app ───────── */
type Overlay =
  | { kind: 'remind'; circle: string; members: Member[] }
  | { kind: 'deliver'; circle: string }
  | { kind: 'drop-circle'; circle: string }
  | { kind: 'move'; jar: string }
  | { kind: 'new-jar' }
  | { kind: 'drop-jar'; jar: string }
  | { kind: 'member'; circle: string; member: string }
  | null;

const TITLES: Record<Page, string> = { circles: 'الجمعيات', circle: 'تفاصيل الجمعية', create: 'جمعية جديدة', timeline: 'المواعيد', jars: 'الأهداف' };

const NAV = [
  { id: 'circles', label: 'الجمعيات', icon: 'users' },
  { id: 'create', label: 'إنشاء', icon: 'plus' },
  { id: 'timeline', label: 'المواعيد', icon: 'calendar' },
  { id: 'jars', label: 'الأهداف', icon: 'wallet' },
] as const;

export default function Hasala() {
  const { page, param, go, href } = useRoute('hasala', PAGES, PAGES[0]);
  const [circles, setCircles] = usePersisted<Circle[]>('hasala:circles:v2', seedCircles);
  const [jars, setJars] = usePersisted<Jar[]>('hasala:jars:v2', seedJars);
  const [contacts, setContacts] = usePersisted<Member[]>('hasala:contacts:v2', PEOPLE);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 10000);
    return () => clearTimeout(t);
  }, [undo]);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, notify] = useToast();
  useTitle(`${TITLES[page]} | حصّالة`);

  // drop the seeded circles, goals and suggested members; the visitor's own stay
  useStartBlank(() => {
    const seededCircles = new Set(seedCircles().map((c) => c.id));
    const seededJars = new Set(seedJars().map((j) => j.id));
    setCircles((list) => list.filter((c) => !seededCircles.has(c.id)));
    setJars((list) => list.filter((j) => !seededJars.has(j.id)));
    setContacts((list) => list.filter((m) => m.id === ME || !PEOPLE.some((p) => p.id === m.id)));
    setUndo(null);
    setOverlay(null);
  });

  const circle = circles.find((c) => c.id === param);
  const close = () => setOverlay(null);
  // any later change makes a pending undo stale, so drop it
  const update = (id: string, fn: (c: Circle) => Circle) => {
    setUndo(null);
    setCircles((list) => list.map((c) => (c.id === id ? fn(c) : c)));
  };
  const say: Notify = notify;

  const copy = (text: string, after: () => void) => {
    const fail = () => say('تعذر النسخ، حدد النص يدويًا.', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(after, fail);
  };
  const message = (c: Circle, members: Member[]) => {
    const to = c.members[c.done];
    return `${members.length === 1 ? `هلا ${firstName(members[0].name)}` : 'هلا بالجميع'}، قسط ${c.name} (${sar(c.amount)}) للدور ${c.done + 1} ما وصل. التسليم ${longDate(dueOf(c, c.done))} ${to.id === ME ? 'لي' : `لـ${to.name}`}.`;
  };

  const overlayNode = () => {
    if (!overlay) return null;
    if (overlay.kind === 'new-jar')
      return (
        <Sheet title="هدف جديد" onClose={close}>
          <JarForm
            onSave={(name, goal) => {
              setJars((list) => [...list, { id: uid(), name, goal, entries: [] }]);
              close();
              say('أُنشئ الهدف');
            }}
          />
        </Sheet>
      );
    if (overlay.kind === 'move' || overlay.kind === 'drop-jar') {
      const jar = jars.find((j) => j.id === overlay.jar);
      if (!jar) return null;
      if (overlay.kind === 'move')
        return (
          <Sheet title={jar.name} onClose={close}>
            <MoveForm
              jar={jar}
              onSave={(amount) => {
                setUndo(null);
                setJars((list) => list.map((j) => (j.id === jar.id ? { ...j, entries: [...j.entries, { id: uid(), amount, date: todayIso() }] } : j)));
                close();
                say(amount > 0 ? `أُودع ${money(amount)}` : `سُحب ${money(-amount)}`);
              }}
            />
          </Sheet>
        );
      return (
        <Dialog title={`حذف هدف ${jar.name}؟`} onClose={close}>
          <p>يُحذف الهدف وسجل حركاته، والمدخر فيه {money(savedOf(jar))}.</p>
          <div className={x.pair}>
            <button type="button" className={x.btn} onClick={close}>إلغاء</button>
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                const at = jars.indexOf(jar);
                setJars((list) => list.filter((j) => j.id !== jar.id));
                close();
                setUndo({ text: 'حُذف الهدف', restore: () => setJars((list) => [...list.slice(0, at), jar, ...list.slice(at)]) });
              }}
            >
              احذف
            </button>
          </div>
        </Dialog>
      );
    }
    const c = circles.find((o) => o.id === overlay.circle);
    if (!c) return null;
    if (overlay.kind === 'member') {
      const member = c.members.find((m) => m.id === overlay.member);
      if (!member) return null;
      return (
        <Sheet title="تعديل العضو" onClose={close}>
          <MemberForm
            circle={c}
            member={member}
            onSave={(next, turn) => {
              update(c.id, (o) => {
                const members = o.members.map((m) => (m.id === next.id ? next : m));
                const from = members.findIndex((m) => m.id === next.id);
                [members[from], members[turn]] = [members[turn], members[from]];
                return { ...o, members };
              });
              close();
              say('حُفظ التعديل');
            }}
          />
        </Sheet>
      );
    }
    if (overlay.kind === 'remind') {
      const { members } = overlay;
      const text = message(c, members);
      return (
        <Sheet title={members.length === 1 ? `تذكير ${members[0].name}` : 'تذكير جماعي'} onClose={close}>
          <p className={x.bubble}>{text}</p>
          <div className={x.pair}>
            <button type="button" className={x.btn} onClick={close}>إلغاء</button>
            <button
              type="button"
              className={x.btnPrimary}
              onClick={() =>
                copy(text, () => {
                  update(c.id, (o) => ({ ...o, reminded: { ...o.reminded, ...Object.fromEntries(members.map((m) => [m.id, todayIso()])) } }));
                  close();
                  say('نُسخ النص وسُجّل التذكير');
                })
              }
            >
              <Icon name="copy" size={16} /> انسخ النص
            </button>
          </div>
        </Sheet>
      );
    }
    if (overlay.kind === 'deliver') {
      const to = c.members[c.done];
      if (!to) return null;
      return (
        <Dialog title="تأكيد التسليم" onClose={close}>
          <p>{to.id === ME ? `تأكد أنك استلمت ${sar(potOf(c))}.` : `تأكد من وصول ${sar(potOf(c))} إلى ${to.name}.`} يبدأ بعدها تحصيل الدور التالي.</p>
          <div className={x.pair}>
            <button type="button" className={x.btn} onClick={close}>إلغاء</button>
            <button
              type="button"
              className={x.btnPrimary}
              onClick={() => {
                update(c.id, (o) => ({ ...o, done: o.done + 1, paid: [], reminded: {} }));
                close();
                setUndo({ text: 'سُجّل التسليم', restore: () => setCircles((list) => list.map((o) => (o.id === c.id ? c : o))) });
              }}
            >
              {to.id === ME ? 'استلمت' : 'سلّم'}
            </button>
          </div>
        </Dialog>
      );
    }
    return (
      <Dialog title={`حذف ${c.name}؟`} onClose={close}>
        <p>تُحذف الأدوار وسجل الأقساط.</p>
        <div className={x.pair}>
          <button type="button" className={x.btn} onClick={close}>إلغاء</button>
          <button
            type="button"
            className={x.btnDanger}
            onClick={() => {
              const at = circles.indexOf(c);
              setCircles((list) => list.filter((o) => o.id !== c.id));
              close();
              go('circles');
              setUndo({ text: 'حُذفت الجمعية', restore: () => setCircles((list) => [...list.slice(0, at), c, ...list.slice(at)]) });
            }}
          >
            احذف
          </button>
        </div>
      </Dialog>
    );
  };

  const tab: Page = page === 'circle' ? 'circles' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}><p>حصّالة</p><span>سجل الجمعيات والادخار</span></div>
      }
      tabs={
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {NAV.map((item) => (
            <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={tab === item.id}>
              <Icon name={item.icon} size={20} />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {overlayNode()}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'circles' && <Circles circles={circles} href={href} go={go} />}
      {page === 'circle' &&
        (circle ? (
          <CircleView
            key={`${circle.id}-${circle.done}`}
            circle={circle}
            href={href}
            go={go}
            onToggle={(memberId) =>
              update(circle.id, (c) => ({ ...c, paid: c.paid.includes(memberId) ? c.paid.filter((p) => p !== memberId) : [...c.paid, memberId] }))
            }
            onRemind={(members) => setOverlay({ kind: 'remind', circle: circle.id, members })}
            onDeliver={() => setOverlay({ kind: 'deliver', circle: circle.id })}
            onDelete={() => setOverlay({ kind: 'drop-circle', circle: circle.id })}
            onEdit={(member) => setOverlay({ kind: 'member', circle: circle.id, member })}
            onStatement={() => copy(statement(circle), () => say('نُسخ الكشف'))}
          />
        ) : (
          <div className={x.body}>
            <h1>الجمعية غير موجودة</h1>
            <p>ربما حُذفت أو تغير الرابط.</p>
            <Link to={href('circles')} go={() => go('circles')} className={x.btnPrimary}>العودة إلى الجمعيات</Link>
          </div>
        ))}
      {page === 'create' && (
        <Create
          contacts={contacts}
          onCreate={(c) => {
            setCircles((list) => [c, ...list]);
            setContacts((list) => [...list, ...c.members.filter((m) => m.id !== ME && !list.some((o) => o.name === m.name))]);
            go('circle', c.id);
            say('أُنشئت الجمعية');
          }}
        />
      )}
      {page === 'timeline' && <Timeline circles={circles} href={href} go={go} />}
      {page === 'jars' && (
        <Jars jars={jars} onMove={(id) => setOverlay({ kind: 'move', jar: id })} onNew={() => setOverlay({ kind: 'new-jar' })} onDelete={(id) => setOverlay({ kind: 'drop-jar', jar: id })} />
      )}
      {undo && (
        <div className={x.undo} role="status">
          <span>{undo.text}</span>
          <button
            type="button"
            onClick={() => {
              undo.restore();
              setUndo(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
    </PhoneStage>
  );
}
