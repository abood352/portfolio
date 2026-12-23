import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import '@fontsource/lalezar/400.css';
import { useState, type CSSProperties, type FormEvent } from 'react';
import x from './hasala.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
  { id: ME, name: 'أنا', phone: '0501234567' },
  { id: 'p1', name: 'نورة القحطاني', phone: '0553018842' },
  { id: 'p2', name: 'فيصل الدوسري', phone: '0547720193' },
  { id: 'p3', name: 'ريم العتيبي', phone: '0568841200' },
  { id: 'p4', name: 'سلطان الحربي', phone: '0539904417' },
  { id: 'p5', name: 'هند الشمري', phone: '0502216638' },
  { id: 'p6', name: 'ماجد الغامدي', phone: '0591147025' },
  { id: 'p7', name: 'لمى الزهراني', phone: '0556630981' },
];

const pick = (...ids: string[]) => ids.map((id) => PEOPLE.find((p) => p.id === id) ?? PEOPLE[0]);

function seedCircles(): Circle[] {
  const today = todayIso();
  return [
    { id: 'family', name: 'جمعية العائلة', amount: 1000, start: addDays(today, -84), done: 3, members: pick('p1', 'p4', 'p3', 'p2', ME, 'p5', 'p6', 'p7'), paid: ['p1', 'p4', 'p3', 'p6', 'p5'], reminded: {} },
    { id: 'office', name: 'زملاء الدوام', amount: 500, start: addDays(today, -34), done: 1, members: pick('p6', ME, 'p2', 'p7', 'p5'), paid: ['p6', ME, 'p2', 'p7', 'p5'], reminded: {} },
    { id: 'trip', name: 'رحلة أبها', amount: 300, start: addDays(today, -125), done: 4, members: pick('p3', ME, 'p1', 'p7'), paid: [], reminded: {} },
  ];
}

function seedJars(): Jar[] {
  const today = todayIso();
  return [
    { id: 'umrah', name: 'إجازة الصيف', goal: 8000, entries: [{ id: 'e1', amount: 1500, date: addDays(today, -61) }, { id: 'e2', amount: 1200, date: addDays(today, -30) }, { id: 'e3', amount: 900, date: addDays(today, -2) }] },
    { id: 'laptop', name: 'حاسوب جديد', goal: 4500, entries: [{ id: 'e4', amount: 700, date: addDays(today, -40) }, { id: 'e5', amount: 450, date: addDays(today, -9) }] },
    { id: 'gift', name: 'هدية التخرج', goal: 600, entries: [{ id: 'e6', amount: 600, date: addDays(today, -12) }] },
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
const savedOf = (j: Jar) => j.entries.reduce((a, e) => a + e.amount, 0);
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
const months = (n: number) => arCount(n, 'شهر واحد', 'شهران', 'أشهر', 'شهرًا');
const initial = (name: string) => name.trim()[0] ?? '';
const toNumber = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim());

function Money({ n }: { n: number }) {
  return <span className={s.num}>{sar(n)}</span>;
}

/* ───────── turn wheel ───────── */
interface Spot {
  i: number;
  rot: number;
}

/** angle 0 is the top; turns run counter-clockwise, the reading direction */
const point = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return { sin: 50 + r * Math.sin(a), cos: 50 - r * Math.cos(a) };
};

function arc(from: number, to: number, r: number) {
  const a = point(from, r);
  const b = point(to, r);
  return `M ${100 - a.sin} ${a.cos} A ${r} ${r} 0 0 0 ${100 - b.sin} ${b.cos}`;
}

function Wheel({ circle, spot, onSpot }: { circle: Circle; spot: Spot; onSpot: (s: Spot) => void }) {
  const n = circle.members.length;
  const step = 360 / n;
  const choose = (i: number) => {
    const diff = ((((i * step - spot.rot) % 360) + 540) % 360) - 180;
    onSpot({ i, rot: spot.rot + diff });
  };
  const chosen = circle.members[spot.i];
  return (
    <div className={x.wheel} role="group" aria-label={`عجلة الأدوار في ${circle.name}`}>
      <span className={x.pointer} aria-hidden="true" />
      <div className={x.disc} style={{ transform: `rotate(${spot.rot}deg)` }}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          {circle.members.map((m, i) => (
            <path key={m.id} d={arc(i * step - step / 2 + 1.5, i * step + step / 2 - 1.5, 38)} className={i < circle.done ? x.arcDone : i === circle.done ? x.arcNow : x.arcNext} />
          ))}
        </svg>
        {circle.members.map((m, i) => {
          const at = point(i * step, 38);
          const state = i < circle.done ? 'استلم' : i === circle.done ? 'دور هذا الشهر' : 'ينتظر';
          return (
            <button
              key={m.id}
              type="button"
              className={`${x.seat} ${m.id === ME ? x.seatMe : ''} ${i < circle.done ? x.seatDone : ''}`}
              style={{ insetInlineStart: `${at.sin}%`, insetBlockStart: `${at.cos}%`, transform: `translate(50%, -50%) rotate(${-spot.rot}deg)` }}
              aria-pressed={spot.i === i}
              aria-label={`الدور ${i + 1}: ${m.name}، ${state}`}
              onClick={() => choose(i)}
            >
              {m.id === ME ? 'أنا' : initial(m.name)}
              {i < circle.done && (
                <span className={x.seatTick}><Icon name="check" size={10} /></span>
              )}
            </button>
          );
        })}
      </div>
      <div className={x.hub} aria-live="polite">
        <small>الدور {spot.i + 1}</small>
        <strong>{chosen.id === ME ? 'دوري' : chosen.name}</strong>
        <b className={s.num}>{sar(potOf(circle))}</b>
        <small>{gDate(dueOf(circle, spot.i), { month: 'long', year: 'numeric' })}</small>
      </div>
    </div>
  );
}

/** small progress ring used in the circle list */
function Ring({ done, total }: { done: number; total: number }) {
  return (
    <span className={x.ring} style={{ '--p': `${(done / total) * 360}deg` } as CSSProperties} aria-hidden="true"><i className={s.num}>{done}/{total}</i></span>
  );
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
    <div className={s.enter}>
      <header className={x.hero}>
        <h1>حصّالة</h1>
        {mine ? (
          <Link to={href('circle', mine.c.id)} go={() => go('circle', mine.c.id)} className={x.next}>
            <span>دورك القادم في {mine.c.name}</span>
            <strong className={s.num}>{sar(potOf(mine.c))}</strong>
            <span>{longDate(mine.date)}</span>
          </Link>
        ) : (
          <p className={x.next}><span>لا يوجد دور قادم لك. أنشئ جمعية جديدة لتبدأ.</span></p>
        )}
        <p className={x.heroNote}>التزامك الشهري <Money n={monthly} /></p>
      </header>

      <section className={x.body}>
        <div className={s.segmented} role="group" aria-label="تصفية الجمعيات">
          <button type="button" aria-pressed={view === 'live'} onClick={() => setView('live')}>القائمة</button>
          <button type="button" aria-pressed={view === 'over'} onClick={() => setView('over')}>المنتهية</button>
        </div>
        {shown.length === 0 ? (
          <Empty
            icon="users"
            title={view === 'live' ? 'لا توجد جمعيات قائمة' : 'لم تنته أي جمعية بعد'}
            hint={view === 'live' ? 'حدد المبلغ والأعضاء ثم رتّب الأدوار.' : 'تظهر هنا الجمعيات التي استلم كل أعضائها.'}
            action={
              view === 'live' ? (
                <Link to={href('create')} go={() => go('create')} className={`${s.btn} ${s.btnPrimary}`}>إنشاء جمعية</Link>
              ) : undefined
            }
          />
        ) : (
          <ul className={x.list}>
            {shown.map((c) => {
              const left = unpaidOf(c).length;
              return (
                <li key={c.id}>
                  <Link to={href('circle', c.id)} go={() => go('circle', c.id)} className={x.card}>
                    <Ring done={c.done} total={c.members.length} />
                    <span className={x.cardText}>
                      <strong>{c.name}</strong>
                      <small><Money n={c.amount} /> شهريًا، {arCount(c.members.length, 'عضو', 'عضوان', 'أعضاء', 'عضوًا')}</small>
                      {isOver(c) ? (
                        <em className={x.ok}>اكتملت كل الأدوار</em>
                      ) : left === 0 ? (
                        <em className={x.ok}>اكتمل التحصيل، جاهزة للتسليم</em>
                      ) : (
                        <em className={isLate(c) ? x.late : x.wait}>{isLate(c) ? 'متأخرة: ' : ''}{arCount(left, 'دفعة واحدة متبقية', 'دفعتان متبقيتان', 'دفعات متبقية', 'دفعة متبقية')}</em>
                      )}
                    </span>
                    <Icon name="chevL" size={18} />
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
}: {
  circle: Circle;
  href: Href;
  go: Go;
  onToggle: (memberId: string) => void;
  onRemind: (members: Member[]) => void;
  onDeliver: () => void;
  onDelete: () => void;
}) {
  const n = circle.members.length;
  const current = Math.min(circle.done, n - 1);
  const [spot, setSpot] = useState<Spot>({ i: current, rot: (current * 360) / n });
  const chosen = circle.members[spot.i];
  const unpaid = unpaidOf(circle);
  const over = isOver(circle);
  const receiver = over ? null : circle.members[circle.done];
  const paidCount = over ? n : n - unpaid.length;

  return (
    <div className={s.enter}>
      <header className={x.topbar}><Link to={href('circles')} go={() => go('circles')} className={x.back}><Icon name="arrowR" size={18} />الجمعيات</Link><h1>{circle.name}</h1></header>

      <div className={x.stageWrap}>
        <Wheel circle={circle} spot={spot} onSpot={setSpot} />
        <p className={x.chosen}>{chosen.id === ME ? 'دورك' : chosen.name}{spot.i < circle.done ? ' استلم المبلغ في ' : ' يستلم في '}{longDate(dueOf(circle, spot.i))}</p>
      </div>

      <section className={x.body}>
        {over ? (
          <p className={x.banner}><Icon name="award" /> انتهت هذه الجمعية واستلم الجميع دوره.</p>
        ) : (
          <>
            <div className={x.collect}>
              <div className={s.spread}><h2>تحصيل الشهر {circle.done + 1}</h2><span>{paidCount} من {n}</span></div>
              <div className={x.meter} role="progressbar" aria-label="نسبة التحصيل" aria-valuemin={0} aria-valuemax={n} aria-valuenow={paidCount}>
                <i style={{ transform: `scaleX(${paidCount / n})` }} />
              </div>
              <p className={isLate(circle) ? x.late : x.muted}>{isLate(circle) ? 'تجاوز التحصيل موعده: ' : 'موعد التسليم: '}{longDate(dueOf(circle, circle.done))}</p>
            </div>

            <ul className={x.people}>
              {circle.members.map((m) => {
                const paid = circle.paid.includes(m.id);
                const reminded = circle.reminded[m.id];
                return (
                  <li key={m.id}>
                    <span className={x.face} aria-hidden="true">{initial(m.name)}</span>
                    <span className={x.who}>
                      <strong>{m.name}</strong>
                      <small className={paid ? x.ok : x.wait}>{paid ? 'دفع' : reminded ? `لم يدفع، ذُكّر في ${gDate(reminded)}` : 'لم يدفع'}</small>
                    </span>
                    {!paid && m.id !== ME && (
                      <button type="button" className={x.iconBtn} aria-label={`تذكير ${m.name}`} onClick={() => onRemind([m])}><Icon name="bell" size={18} /></button>
                    )}
                    <button type="button" className={`${x.pay} ${paid ? x.payOn : ''}`} aria-pressed={paid} aria-label={`دفعة ${m.name}`} onClick={() => onToggle(m.id)}>
                      {paid ? <Icon name="check" size={16} /> : null}
                      {paid ? 'مدفوع' : 'تسجيل'}
                    </button>
                  </li>
                );
              })}
            </ul>

            {unpaid.some((m) => m.id !== ME) && (
              <button type="button" className={`${s.btn} ${x.wide}`} onClick={() => onRemind(unpaid.filter((m) => m.id !== ME))}><Icon name="bell" size={18} /> تذكير كل من لم يدفع</button>
            )}
            <button type="button" className={`${x.gold} ${x.wide}`} disabled={unpaid.length > 0} onClick={onDeliver}>
              <Icon name="money" size={18} /> تسليم <Money n={potOf(circle)} /> إلى {receiver?.id === ME ? 'حسابي' : receiver?.name}
            </button>
            {unpaid.length > 0 && <p className={x.hint}>يتفعل التسليم بعد تسجيل كل الدفعات.</p>}
          </>
        )}
        <button type="button" className={x.textDanger} onClick={onDelete}><Icon name="trash" size={16} /> حذف الجمعية</button>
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
  members: Member[];
}

const freshDraft = (): Draft => ({ name: '', amount: '1000', seats: 5, start: addDays(todayIso(), 10), members: [PEOPLE[0]] });

function Create({ onCreate }: { onCreate: (c: Circle) => void }) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(freshDraft);
  const [person, setPerson] = useState({ name: '', phone: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const amount = toNumber(draft.amount);
  const full = draft.members.length >= draft.seats;
  const suggestions = PEOPLE.filter((p) => !draft.members.some((m) => m.id === p.id));

  const patch = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }));
    setErrors({});
  };

  const toMembers = (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (draft.name.trim().length < 3) found.name = 'اكتب اسمًا من 3 أحرف على الأقل.';
    if (!Number.isInteger(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) found.amount = `أدخل مبلغًا صحيحًا بين ${MIN_AMOUNT} و ${MAX_AMOUNT}.`;
    if (!draft.start || draft.start < todayIso()) found.start = 'اختر تاريخ اليوم أو تاريخًا بعده.';
    setErrors(found);
    if (Object.keys(found).length === 0) setStep(1);
  };

  const addPerson = (e: FormEvent) => {
    e.preventDefault();
    const name = person.name.trim();
    const phone = person.phone.trim();
    const found: Record<string, string> = {};
    if (name.length < 2) found.person = 'اكتب اسم العضو.';
    else if (draft.members.some((m) => m.name === name)) found.person = 'هذا الاسم مضاف بالفعل.';
    if (!/^05\d{8}$/.test(phone)) found.phone = 'رقم الجوال 10 خانات ويبدأ بـ 05.';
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
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    patch({ members: next });
  };

  const save = () =>
    run(() => onCreate({ id: uid(), name: draft.name.trim(), amount, start: draft.start, members: draft.members, done: 0, paid: [], reminded: {} }));

  return (
    <div className={s.enter}>
      <header className={x.topbar}>
        <h1>جمعية جديدة</h1>
        <ol className={x.steps}>
          {['المبلغ', 'الأعضاء', 'الأدوار'].map((label, i) => (
            <li key={label} aria-current={step === i ? 'step' : undefined} className={i < step ? x.stepDone : ''}><b className={s.num}>{i + 1}</b>{label}</li>
          ))}
        </ol>
      </header>

      <section className={x.body}>
        {step === 0 && (
          <form className={x.form} onSubmit={toMembers} noValidate>
            <label className={s.field}>
              <span>اسم الجمعية</span>
              <input className={s.input} value={draft.name} maxLength={30} placeholder="جمعية الجيران" aria-invalid={!!errors.name} onChange={(e) => patch({ name: e.target.value })} />
              {errors.name && <em className={x.error}>{errors.name}</em>}
            </label>
            <label className={s.field}>
              <span>مساهمة كل عضو شهريًا (ر.س)</span>
              <input className={s.input} inputMode="numeric" value={draft.amount} aria-invalid={!!errors.amount} onChange={(e) => patch({ amount: e.target.value })} />
              {errors.amount && <em className={x.error}>{errors.amount}</em>}
            </label>
            <div className={x.stepper}>
              <span>المدة<small>عضو لكل شهر</small></span>
              <button type="button" aria-label="إنقاص شهر" disabled={draft.seats <= Math.max(MIN_SEATS, draft.members.length)} onClick={() => patch({ seats: draft.seats - 1 })}>
                <Icon name="minus" size={18} />
              </button>
              <output>{months(draft.seats)}</output>
              <button type="button" aria-label="زيادة شهر" disabled={draft.seats >= MAX_SEATS} onClick={() => patch({ seats: draft.seats + 1 })}><Icon name="plus" size={18} /></button>
            </div>
            <label className={s.field}>
              <span>تاريخ أول تسليم</span>
              {/* The native date text follows the browser locale; show Latin digits over it until the user types. */}
              <span className={x.date}>
                <input className={s.input} type="date" value={draft.start} min={todayIso()} aria-invalid={!!errors.start} onKeyDown={(e) => e.key !== 'Tab' && (e.currentTarget.dataset.typing = '')} onBlur={(e) => delete e.currentTarget.dataset.typing} onChange={(e) => patch({ start: e.target.value })} />
                {draft.start && <span aria-hidden="true">{longDate(draft.start)}</span>}
              </span>
              {errors.start && <em className={x.error}>{errors.start}</em>}
            </label>
            <p className={x.sum}>يستلم كل عضو <b>{Number.isFinite(amount) && amount > 0 ? sar(amount * draft.seats) : sar(0)}</b> مرة واحدة</p>
            <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`}>التالي: الأعضاء</button>
          </form>
        )}

        {step === 1 && (
          <>
            <div className={s.spread}><h2>الأعضاء</h2><span>{draft.members.length} من {draft.seats}</span></div>
            <ul className={x.people}>
              {draft.members.map((m) => (
                <li key={m.id}>
                  <span className={x.face} aria-hidden="true">{initial(m.name)}</span>
                  <span className={x.who}><strong>{m.name}</strong><small className={s.num}>{m.phone}</small></span>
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
                  <div className={x.chips} role="group" aria-label="من جهات الاتصال التجريبية">
                    {suggestions.map((p) => (
                      <button key={p.id} type="button" onClick={() => patch({ members: [...draft.members, p] })}><Icon name="plus" size={14} />{p.name}</button>
                    ))}
                  </div>
                )}
                <form className={x.form} onSubmit={addPerson} noValidate>
                  <label className={s.field}>
                    <span>اسم عضو آخر</span>
                    <input className={s.input} value={person.name} maxLength={30} aria-invalid={!!errors.person} onChange={(e) => setPerson({ ...person, name: e.target.value })} />
                    {errors.person && <em className={x.error}>{errors.person}</em>}
                  </label>
                  <label className={s.field}>
                    <span>رقم الجوال</span>
                    <input className={s.input} dir="ltr" inputMode="tel" value={person.phone} maxLength={10} placeholder="05XXXXXXXX" aria-invalid={!!errors.phone} onChange={(e) => setPerson({ ...person, phone: e.target.value })} />
                    {errors.phone && <em className={x.error}>{errors.phone}</em>}
                  </label>
                  <button type="submit" className={s.btn}>إضافة العضو</button>
                </form>
              </>
            )}
            <div className={x.pair}>
              <button type="button" className={s.btn} onClick={() => setStep(0)}>السابق</button>
              <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={draft.members.length !== draft.seats} onClick={() => setStep(2)}>التالي: الأدوار</button>
            </div>
            {!full && <p className={x.hint}>أضف {arCount(draft.seats - draft.members.length, 'عضوًا واحدًا', 'عضوين', 'أعضاء', 'عضوًا')} لإكمال المقاعد.</p>}
          </>
        )}

        {step === 2 && (
          <>
            <div className={s.spread}><h2>ترتيب الأدوار</h2><button type="button" className={x.gold} onClick={shuffle}><Icon name="refresh" size={16} /> قرعة</button></div>
            <p className={x.muted}>أجرِ القرعة، أو رتّب الأسماء بالأسهم.</p>
            <ol className={x.order}>
              {draft.members.map((m, i) => (
                <li key={m.id}>
                  <b className={s.num}>{i + 1}</b>
                  <span className={x.who}><strong>{m.name}</strong><small>{gDate(addMonths(draft.start, i), { month: 'long', year: 'numeric' })}</small></span>
                  <button type="button" className={x.iconBtn} aria-label={`تقديم ${m.name}`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevD" size={18} className={x.flip} /></button>
                  <button type="button" className={x.iconBtn} aria-label={`تأخير ${m.name}`} disabled={i === draft.members.length - 1} onClick={() => move(i, 1)}>
                    <Icon name="chevD" size={18} />
                  </button>
                </li>
              ))}
            </ol>
            <div className={x.pair}>
              <button type="button" className={s.btn} disabled={pending} onClick={() => setStep(1)}>السابق</button>
              <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={pending} onClick={save}>{pending ? 'جارٍ الإنشاء…' : 'إنشاء الجمعية'}</button>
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
    <div className={s.enter}>
      <header className={x.topbar}>
        <h1>مواعيد الاستلام</h1>
        <div className={s.segmented} role="group" aria-label="تصفية المواعيد">
          <button type="button" aria-pressed={!onlyMine} onClick={() => setOnlyMine(false)}>كل الأعضاء</button>
          <button type="button" aria-pressed={onlyMine} onClick={() => setOnlyMine(true)}>دوري فقط</button>
        </div>
      </header>
      <section className={x.body}>
        {rows.length === 0 ? (
          <Empty
            icon="calendar"
            title="لا توجد مواعيد قادمة"
            hint={onlyMine ? 'استلمت كل أدوارك في الجمعيات الحالية.' : 'أنشئ جمعية لتظهر مواعيدها هنا.'}
            action={
              onlyMine ? (
                <button type="button" className={s.btn} onClick={() => setOnlyMine(false)}>عرض كل الأعضاء</button>
              ) : undefined
            }
          />
        ) : (
          [...groups].map(([month, list]) => (
            <div key={month} className={x.month}>
              <h2>{month}</h2>
              <ul>
                {list.map((r) => (
                  <li key={`${r.c.id}-${r.m.id}`} className={r.m.id === ME ? x.mine : ''}>
                    <Link to={href('circle', r.c.id)} go={() => go('circle', r.c.id)}>
                      <span className={x.day}><b className={s.num}>{Number(r.date.slice(8))}</b></span>
                      <span className={x.who}><strong>{r.m.id === ME ? 'تستلم أنت' : r.m.name}</strong><small>{r.c.name}</small></span>
                      <Money n={potOf(r.c)} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

/* ───────── jars ───────── */
function JarArt({ ratio }: { ratio: number }) {
  const level = Math.min(1, ratio);
  return (
    <svg className={x.jar} viewBox="0 0 60 76" aria-hidden="true">
      <rect x="17" y="2" width="26" height="10" rx="3" className={x.lid} />
      <path d="M18 14h24c0 6 12 7 12 18v32a9 9 0 0 1-9 9H15a9 9 0 0 1-9-9V32c0-11 12-12 12-18z" className={x.glass} />
      <rect x="9" y="30" width="42" height="40" rx="7" className={x.fill} style={{ transform: `scaleY(${level})` }} />
      {level >= 1 && <path d="M20 49l7 7 14-15" className={x.fullMark} />}
    </svg>
  );
}

function Jars({ jars, onMove, onNew, onDelete }: { jars: Jar[]; onMove: (id: string) => void; onNew: () => void; onDelete: (id: string) => void }) {
  const total = jars.reduce((a, j) => a + savedOf(j), 0);
  return (
    <div className={s.enter}>
      <header className={x.topbar}><h1>حصّالاتي</h1><p className={x.muted}>مجموع المدخر <Money n={total} /></p></header>
      <section className={x.body}>
        {jars.length === 0 ? (
          <Empty icon="wallet" title="لا توجد حصّالات" hint="أنشئ حصّالة لهدف تريد الادخار له." />
        ) : (
          <ul className={x.shelf}>
            {jars.map((j) => {
              const saved = savedOf(j);
              const last = j.entries[j.entries.length - 1];
              return (
                <li key={j.id}>
                  <JarArt ratio={saved / j.goal} />
                  <h2>{j.name}</h2>
                  <p><Money n={saved} /><small>من <Money n={j.goal} /></small></p>
                  <small className={saved >= j.goal ? x.ok : x.muted}>{saved >= j.goal ? 'اكتمل الهدف' : `${Math.floor((saved / j.goal) * 100)}% من الهدف`}</small>
                  {last && (
                    <small className={x.muted}>آخر حركة {gDate(last.date)}</small>
                  )}
                  <div className={x.jarActions}>
                    <button type="button" className={x.gold} onClick={() => onMove(j.id)}>إيداع أو سحب</button>
                    <button type="button" className={x.iconBtn} aria-label={`حذف حصّالة ${j.name}`} onClick={() => onDelete(j.id)}><Icon name="trash" size={17} /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} onClick={onNew}><Icon name="plus" size={18} /> حصّالة جديدة</button>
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
    if (!Number.isInteger(n) || n <= 0 || n > 100000) return setError('أدخل مبلغًا صحيحًا بين 1 و 100,000.');
    if (kind === 'out' && n > saved) return setError(`المتاح للسحب ${sar(saved)} فقط.`);
    onSave(kind === 'in' ? n : -n);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <div className={s.segmented} role="group" aria-label="نوع الحركة">
        <button type="button" aria-pressed={kind === 'in'} onClick={() => setKind('in')}>إيداع</button>
        <button type="button" aria-pressed={kind === 'out'} onClick={() => setKind('out')}>سحب</button>
      </div>
      <label className={s.field}>
        <span>المبلغ (ر.س)</span>
        <input
          className={s.input}
          inputMode="numeric"
          value={value}
          aria-invalid={!!error}
          onChange={(e) => {
            setValue(e.target.value);
            setError('');
          }}
        />
        {error && <em className={x.error}>{error}</em>}
      </label>
      <div className={x.chips}>{[50, 100, 500].map((n) => (<button key={n} type="button" onClick={() => setValue(String(n))}>{sar(n)}</button>))}</div>
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`}>حفظ الحركة</button>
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
      <label className={s.field}>
        <span>الهدف</span>
        <input className={s.input} value={name} maxLength={24} placeholder="أثاث المجلس" aria-invalid={!!errors.name} onChange={(e) => setName(e.target.value)} />
        {errors.name && <em className={x.error}>{errors.name}</em>}
      </label>
      <label className={s.field}>
        <span>المبلغ المطلوب (ر.س)</span>
        <input className={s.input} inputMode="numeric" value={goal} aria-invalid={!!errors.goal} onChange={(e) => setGoal(e.target.value)} />
        {errors.goal && <em className={x.error}>{errors.goal}</em>}
      </label>
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`}>إنشاء الحصّالة</button>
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
  | null;

const TITLES: Record<Page, string> = { circles: 'الجمعيات', circle: 'تفاصيل الجمعية', create: 'جمعية جديدة', timeline: 'المواعيد', jars: 'الحصّالات' };

export default function Hasala() {
  const { page, param, go, href } = useRoute('hasala', PAGES, PAGES[0]);
  const [circles, setCircles] = usePersisted<Circle[]>('hasala:circles', seedCircles);
  const [jars, setJars] = usePersisted<Jar[]>('hasala:jars', seedJars);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, notify] = useToast();
  useTitle(`${TITLES[page]} — حصّالة`);

  const circle = circles.find((c) => c.id === param);
  const close = () => setOverlay(null);
  const update = (id: string, fn: (c: Circle) => Circle) => setCircles((list) => list.map((c) => (c.id === id ? fn(c) : c)));
  const say: Notify = notify;

  const message = (c: Circle, members: Member[]) =>
    `${members.length === 1 ? `أهلًا ${members[0].name}` : 'أهلًا بالجميع'}، تذكير بمساهمة ${c.name} لهذا الشهر وقدرها ${sar(c.amount)}. موعد التسليم ${longDate(dueOf(c, c.done))}.`;

  const overlayNode = () => {
    if (!overlay) return null;
    if (overlay.kind === 'new-jar')
      return (
        <Sheet title="حصّالة جديدة" onClose={close}>
          <JarForm
            onSave={(name, goal) => {
              setJars((list) => [...list, { id: uid(), name, goal, entries: [] }]);
              close();
              say('أُنشئت الحصّالة');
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
                setJars((list) => list.map((j) => (j.id === jar.id ? { ...j, entries: [...j.entries, { id: uid(), amount, date: todayIso() }] } : j)));
                close();
                say(amount > 0 ? `أُودع ${sar(amount)}` : `سُحب ${sar(-amount)}`);
              }}
            />
          </Sheet>
        );
      return (
        <Dialog title={`حذف حصّالة ${jar.name}؟`} onClose={close}>
          <p>سيُحذف الهدف وسجل حركاته، والمدخر فيه {sar(savedOf(jar))}.</p>
          <div className={x.pair}>
            <button type="button" className={s.btn} onClick={close}>إلغاء</button>
            <button
              type="button"
              className={`${s.btn} ${s.btnDanger}`}
              onClick={() => {
                setJars((list) => list.filter((j) => j.id !== jar.id));
                close();
                say('حُذفت الحصّالة');
              }}
            >
              حذف الحصّالة
            </button>
          </div>
        </Dialog>
      );
    }
    const c = circles.find((o) => o.id === overlay.circle);
    if (!c) return null;
    if (overlay.kind === 'remind') {
      const { members } = overlay;
      const text = message(c, members);
      return (
        <Sheet title={members.length === 1 ? `تذكير ${members[0].name}` : 'تذكير جماعي'} onClose={close}>
          <p className={x.bubble}>{text}</p>
          <p className={x.hint}>لا يُرسل النموذج أي رسالة. انسخ النص وأرسله بنفسك.</p>
          <div className={x.pair}>
            <button
              type="button"
              className={s.btn}
              onClick={() => {
                if (!navigator.clipboard) return say('تعذر النسخ، حدد النص يدويًا.', 'err');
                navigator.clipboard.writeText(text).then(
                  () => say('نُسخ النص'),
                  () => say('تعذر النسخ، حدد النص يدويًا.', 'err'),
                );
              }}
            >
              <Icon name="copy" size={16} /> نسخ النص
            </button>
            <button
              type="button"
              className={`${s.btn} ${s.btnPrimary}`}
              onClick={() => {
                update(c.id, (o) => ({ ...o, reminded: { ...o.reminded, ...Object.fromEntries(members.map((m) => [m.id, todayIso()])) } }));
                close();
                say('سُجّل التذكير');
              }}
            >
              سجّل أنني ذكّرت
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
          <p>هل استلم {to.id === ME ? 'حسابك' : to.name} مبلغ {sar(potOf(c))}؟ سيبدأ تحصيل الدور التالي.</p>
          <div className={x.pair}>
            <button type="button" className={s.btn} onClick={close}>إلغاء</button>
            <button
              type="button"
              className={`${s.btn} ${s.btnPrimary}`}
              onClick={() => {
                update(c.id, (o) => ({ ...o, done: o.done + 1, paid: [], reminded: {} }));
                close();
                say('سُجّل التسليم');
              }}
            >
              تأكيد التسليم
            </button>
          </div>
        </Dialog>
      );
    }
    return (
      <Dialog title={`حذف ${c.name}؟`} onClose={close}>
        <p>ستُحذف الأدوار وسجل الدفعات. لا يمكن التراجع عن ذلك.</p>
        <div className={x.pair}>
          <button type="button" className={s.btn} onClick={close}>إلغاء</button>
          <button
            type="button"
            className={`${s.btn} ${s.btnDanger}`}
            onClick={() => {
              setCircles((list) => list.filter((o) => o.id !== c.id));
              close();
              go('circles');
              say('حُذفت الجمعية');
            }}
          >
            حذف الجمعية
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
        <div className={x.aside}><p>حصّالة</p><span>دوائر ادخار بين من تثق بهم: كل شهر يساهم الجميع ويستلم واحد.</span></div>
      }
      tabs={
        <TabBar
          current={tab}
          href={(id) => href(id)}
          go={(id) => go(id)}
          items={[
            { id: 'circles', label: 'الجمعيات', icon: 'users' },
            { id: 'create', label: 'إنشاء', icon: 'plus' },
            { id: 'timeline', label: 'المواعيد', icon: 'calendar' },
            { id: 'jars', label: 'حصّالاتي', icon: 'wallet' },
          ]}
        />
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
          />
        ) : (
          <div className={x.body}>
            <h1>الجمعية غير موجودة</h1>
            <Empty
              icon="search"
              title="ربما حُذفت أو تغير الرابط"
              action={
                <Link to={href('circles')} go={() => go('circles')} className={`${s.btn} ${s.btnPrimary}`}>العودة إلى الجمعيات</Link>
              }
            />
          </div>
        ))}
      {page === 'create' && (
        <Create
          onCreate={(c) => {
            setCircles((list) => [c, ...list]);
            go('circle', c.id);
            say('أُنشئت الجمعية');
          }}
        />
      )}
      {page === 'timeline' && <Timeline circles={circles} href={href} go={go} />}
      {page === 'jars' && (
        <Jars jars={jars} onMove={(id) => setOverlay({ kind: 'move', jar: id })} onNew={() => setOverlay({ kind: 'new-jar' })} onDelete={(id) => setOverlay({ kind: 'drop-jar', jar: id })} />
      )}
    </PhoneStage>
  );
}
