import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useState, type FormEvent } from 'react';
import { arCount, Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './dawr.module.css';

/* ───────── البيانات ───────── */
type ServiceId = 'accounts' | 'cards' | 'finance' | 'help';
type Status = 'waiting' | 'serving' | 'done' | 'noshow' | 'cancelled';

const services: { id: ServiceId; letter: string; name: string; hint: string; minutes: number; icon: IconName }[] = [
  { id: 'accounts', letter: 'A', name: 'الحسابات', hint: 'فتح حساب وتحديث البيانات', minutes: 6, icon: 'user' },
  { id: 'cards', letter: 'B', name: 'البطاقات', hint: 'إصدار بطاقة أو استبدالها', minutes: 4, icon: 'card' },
  { id: 'finance', letter: 'C', name: 'التمويل', hint: 'طلب جديد أو متابعة طلب', minutes: 9, icon: 'money' },
  { id: 'help', letter: 'D', name: 'الاستفسارات', hint: 'أسئلة عامة ومستندات', minutes: 3, icon: 'message' },
];
const serviceOf = (id: ServiceId) => services.find((v) => v.id === id) ?? services[0];

interface Ticket {
  id: string;
  code: string;
  service: ServiceId;
  issued: number;
  status: Status;
  priority: boolean;
  recalls: number;
  counter: number | null;
  called: number | null;
  finished: number | null;
  movedFrom: ServiceId | null;
}
interface Counter {
  id: number;
  agent: string;
  services: ServiceId[];
  open: boolean;
  auto: boolean;
}
interface Branch {
  clock: number;
  tickets: Ticket[];
  counters: Counter[];
  lastCall: { ticket: string; n: number } | null;
}

const OPEN = 8 * 60;
const CLOSE = 16 * 60;
const MAX_WAITING = 40;

/** رقم شبه عشوائي ثابت للقيمة نفسها */
const noise = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

function issue(tickets: Ticket[], service: ServiceId, clock: number, priority: boolean): Ticket {
  const count = tickets.filter((t) => t.code.startsWith(serviceOf(service).letter)).length;
  return {
    id: uid(),
    code: `${serviceOf(service).letter}-${String(count + 1).padStart(3, '0')}`,
    service,
    issued: clock,
    status: 'waiting',
    priority,
    recalls: 0,
    counter: null,
    called: null,
    finished: null,
    movedFrom: null,
  };
}

function seed(): Branch {
  const clock = 10 * 60 + 20;
  const tickets: Ticket[] = [];
  for (let i = 0; i < 26; i++) {
    const service = services[Math.floor(noise(i + 3) * 4)].id;
    const t = issue(tickets, service, OPEN + 20 + i * 4, i % 11 === 5);
    tickets.push({ ...t, id: `t${i + 1}` });
  }
  const counters: Counter[] = [
    { id: 1, agent: 'نورة القحطاني', services: ['accounts', 'cards', 'help'], open: true, auto: false },
    { id: 2, agent: 'فهد الدوسري', services: ['cards', 'help'], open: true, auto: true },
    { id: 3, agent: 'ريم العتيبي', services: ['finance', 'accounts'], open: true, auto: true },
    { id: 4, agent: 'سلطان الحربي', services: ['accounts', 'finance', 'help'], open: true, auto: true },
  ];
  for (let i = 0; i < 16; i++) {
    const t = tickets[i];
    const counter = counters.find((c) => c.services.includes(t.service) && c.id === (i % 4) + 1) ?? counters.find((c) => c.services.includes(t.service))!;
    const called = t.issued + 5 + Math.floor(noise(i) * 14);
    tickets[i] = i === 7 ? { ...t, status: 'noshow', counter: counter.id, called, finished: called + 2 } : { ...t, status: 'done', counter: counter.id, called, finished: called + serviceOf(t.service).minutes };
  }
  for (const c of counters) {
    const i = tickets.findIndex((t) => t.status === 'waiting' && c.services.includes(t.service));
    if (i >= 0) tickets[i] = { ...tickets[i], status: 'serving', counter: c.id, called: clock - c.id };
  }
  const first = tickets.find((t) => t.status === 'serving' && t.counter === 1);
  return { clock, tickets, counters, lastCall: first ? { ticket: first.id, n: 1 } : null };
}

/** ترتيب الانتظار: أصحاب الأولوية ثم الأقدم إصداراً */
const queueOrder = (a: Ticket, b: Ticket) => Number(b.priority) - Number(a.priority) || a.issued - b.issued || a.code.localeCompare(b.code);
const waitingList = (tickets: Ticket[], only?: ServiceId[]) => tickets.filter((t) => t.status === 'waiting' && (!only || only.includes(t.service))).sort(queueOrder);

function callNext(b: Branch, counterId: number): Branch {
  const counter = b.counters.find((c) => c.id === counterId);
  if (!counter || !counter.open || b.tickets.some((t) => t.status === 'serving' && t.counter === counterId)) return b;
  const next = waitingList(b.tickets, counter.services)[0];
  if (!next) return b;
  return {
    ...b,
    tickets: b.tickets.map((t) => (t.id === next.id ? { ...t, status: 'serving', counter: counterId, called: b.clock } : t)),
    lastCall: { ticket: next.id, n: (b.lastCall?.n ?? 0) + 1 },
  };
}

/** دقيقة واحدة من المحاكاة: وصول عملاء، وموظفو الشبابيك الآلية ينهون ويستدعون */
function step(b: Branch): Branch {
  if (b.clock >= CLOSE) return b;
  const clock = b.clock + 1;
  let next: Branch = { ...b, clock };
  if (noise(clock) < 0.42 && waitingList(next.tickets).length < MAX_WAITING) {
    const service = services[Math.floor(noise(clock * 7) * 4)].id;
    next = { ...next, tickets: [...next.tickets, issue(next.tickets, service, clock, noise(clock * 13) < 0.08)] };
  }
  for (const c of next.counters) {
    if (!c.auto || !c.open) continue;
    const current = next.tickets.find((t) => t.status === 'serving' && t.counter === c.id);
    if (!current) next = callNext(next, c.id);
    else if (clock - (current.called ?? clock) >= serviceOf(current.service).minutes + (c.id % 3)) {
      next = { ...next, tickets: next.tickets.map((t) => (t.id === current.id ? { ...t, status: 'done', finished: clock } : t)) };
    }
  }
  return next;
}

function estimate(b: Branch, ticket: Ticket) {
  const list = waitingList(b.tickets);
  const ahead = list.filter((t) => t.service === ticket.service && queueOrder(t, ticket) < 0).length;
  const desks = b.counters.filter((c) => c.open && c.services.includes(ticket.service)).length;
  return { ahead, desks, minutes: desks ? Math.ceil(((ahead + 1) * serviceOf(ticket.service).minutes) / desks) : null };
}

const minutesText = (n: number) => arCount(n, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
const peopleText = (n: number) => (n === 0 ? 'لا أحد' : arCount(n, 'عميل واحد', 'عميلان', 'عملاء', 'عميلاً'));

const statusView: Record<Status, { t: Tone; label: string }> = {
  waiting: { t: 'warn', label: 'في الانتظار' },
  serving: { t: 'info', label: 'عند الشباك' },
  done: { t: 'ok', label: 'اكتملت' },
  noshow: { t: 'bad', label: 'لم يحضر' },
  cancelled: { t: 'bad', label: 'ملغاة' },
};

const pages = ['kiosk', 'ticket', 'counter', 'board', 'stats'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { kiosk: 'أخذ تذكرة', ticket: 'تذكرتك', counter: 'شباك الموظف', board: 'شاشة العرض', stats: 'الانتظار' };
const navItems: { id: Page; icon: IconName }[] = [
  { id: 'kiosk', icon: 'printer' },
  { id: 'counter', icon: 'user' },
  { id: 'board', icon: 'grid' },
  { id: 'stats', icon: 'chart' },
];

type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Update = (fn: (b: Branch) => Branch) => void;
type Show = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── التذكرة الورقية ───────── */
function Stub({ code }: { code: string }) {
  let at = 0;
  const bars = [...`${code}${code}${code}`].flatMap((ch, i) => {
    const w = 1 + ((ch.charCodeAt(0) + i) % 3);
    const rect = <rect key={i} x={at} width={w} height="34" />;
    at += w + 2;
    return [rect];
  });
  return (
    <svg className={x.barcode} viewBox={`0 0 ${at} 34`} preserveAspectRatio="none" aria-hidden="true">
      {bars}
    </svg>
  );
}

/* ───────── صفحة الكشك ───────── */
function Kiosk({ branch, update, go, href }: { branch: Branch; update: Update; go: Go; href: Href }) {
  const [service, setService] = useState<ServiceId | ''>('');
  const [priority, setPriority] = useState(false);
  const [mobile, setMobile] = useState('');
  const [errors, setErrors] = useState<{ service?: string; mobile?: string }>({});
  const [pending, run] = usePending();
  const closed = branch.clock >= CLOSE;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!service) next.service = 'اختر الخدمة التي تحتاجها أولاً.';
    if (mobile && !/^05\d{8}$/.test(mobile)) next.mobile = 'رقم الجوال يبدأ بـ 05 ويتكوّن من 10 أرقام.';
    setErrors(next);
    if (!service || next.mobile) return;
    run(() => {
      const ticket = issue(branch.tickets, service, branch.clock, priority);
      update((b) => ({ ...b, tickets: [...b.tickets, { ...issue(b.tickets, service, b.clock, priority), id: ticket.id }] }));
      go('ticket', ticket.id);
    }, 900);
  };

  const mine = branch.tickets.filter((t) => t.status === 'waiting').slice(-4).reverse();

  return (
    <div className={x.kiosk}>
      <form className={`${x.panel} ${x.kioskForm}`} onSubmit={submit} noValidate>
        <h1>مرحباً بك، ما الخدمة التي تحتاجها؟</h1>
        <fieldset className={x.services} aria-describedby={errors.service ? 'dawr-service-err' : undefined}>
          <legend className={x.srOnly}>الخدمة</legend>
          {services.map((v) => {
            const count = branch.tickets.filter((t) => t.status === 'waiting' && t.service === v.id).length;
            return (
              <label key={v.id} className={x.service}>
                <input
                  type="radio"
                  name="service"
                  value={v.id}
                  checked={service === v.id}
                  onChange={() => {
                    setService(v.id);
                    setErrors((p) => ({ ...p, service: undefined }));
                  }}
                />
                <span className={x.letter}>{v.letter}</span>
                <span className={x.serviceText}>
                  <strong>{v.name}</strong>
                  <small>{v.hint}</small>
                  <em>
                    <Icon name="users" size={14} /> ينتظر الآن: {peopleText(count)}
                  </em>
                </span>
                <Icon name="check" size={20} />
              </label>
            );
          })}
        </fieldset>
        {errors.service && (
          <p className={x.error} id="dawr-service-err" role="alert">
            {errors.service}
          </p>
        )}
        <label className={x.check}>
          <input type="checkbox" checked={priority} onChange={(e) => setPriority(e.target.checked)} />
          <span>أولوية لكبار السن وذوي الإعاقة والحوامل</span>
        </label>
        <label className={s.field}>
          <span>رقم الجوال (اختياري، نسخة تجريبية لا ترسل رسائل)</span>
          <input
            className={`${s.input} ${x.ltr}`}
            inputMode="numeric"
            autoComplete="off"
            maxLength={10}
            placeholder="05XXXXXXXX"
            value={mobile}
            aria-invalid={!!errors.mobile}
            onChange={(e) => {
              setMobile(e.target.value.trim());
              setErrors((p) => ({ ...p, mobile: undefined }));
            }}
          />
        </label>
        {errors.mobile && (
          <p className={x.error} role="alert">
            {errors.mobile}
          </p>
        )}
        <button className={`${s.btnPrimary} ${x.big}`} disabled={pending || closed}>
          <Icon name="printer" size={20} />
          {pending ? 'جارٍ طباعة التذكرة…' : 'اطبع التذكرة'}
        </button>
        {closed && <p className={x.error}>انتهى دوام الفرع لهذا اليوم. أعد ضبط البيانات من أعلى الصفحة لبدء يوم جديد.</p>}
      </form>

      <aside className={x.panel}>
        <h2>آخر التذاكر المنتظرة</h2>
        {mine.length === 0 ? (
          <Empty icon="check" title="لا أحد ينتظر" hint="تذكرتك ستُستدعى فوراً." />
        ) : (
          <ul className={x.recent}>
            {mine.map((t) => (
              <li key={t.id}>
                <Link to={href('ticket', t.id)} go={() => go('ticket', t.id)}>
                  <b className={x.code}>{t.code}</b>
                  <span>{serviceOf(t.service).name}</span>
                  <Icon name="chevL" size={16} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

/* ───────── صفحة التذكرة ───────── */
function TicketPage({ branch, id, update, go, href, show }: { branch: Branch; id: string; update: Update; go: Go; href: Href; show: Show }) {
  const [confirm, setConfirm] = useState(false);
  const ticket = branch.tickets.find((t) => t.id === id);

  if (!ticket) {
    return (
      <div className={x.panel}>
        <h1>التذكرة غير موجودة</h1>
        <p className={x.muted}>ربما أُعيد ضبط البيانات أو أن الرابط غير صحيح.</p>
        <Link to={href('kiosk')} go={() => go('kiosk')} className={s.btnPrimary}>
          خذ تذكرة جديدة
        </Link>
      </div>
    );
  }
  const est = estimate(branch, ticket);
  const view = statusView[ticket.status];

  return (
    <div className={x.ticketPage}>
      <h1>تذكرتك</h1>
      <article className={x.ticket} aria-label={`التذكرة ${ticket.code}`}>
        <p>فرع الياسمين</p>
        <strong className={x.huge}>{ticket.code}</strong>
        <p className={x.ticketService}>
          {serviceOf(ticket.service).name}
          {ticket.priority && ' (أولوية)'}
        </p>
        <div className={x.perf} />
        <dl>
          <div>
            <dt>وقت الإصدار</dt>
            <dd>{timeLabel(ticket.issued)}</dd>
          </div>
          <div>
            <dt>الحالة</dt>
            <dd>{view.label}</dd>
          </div>
          {ticket.status === 'waiting' && (
            <>
              <div>
                <dt>قبلك</dt>
                <dd>{peopleText(est.ahead)}</dd>
              </div>
              <div>
                <dt>الانتظار المتوقع</dt>
                <dd>{est.minutes === null ? 'لا شباك متاح حالياً' : `نحو ${minutesText(est.minutes)}`}</dd>
              </div>
            </>
          )}
          {ticket.counter !== null && ticket.status !== 'waiting' && (
            <div>
              <dt>الشباك</dt>
              <dd className={s.num}>{ticket.counter}</dd>
            </div>
          )}
        </dl>
        <Stub code={ticket.code} />
      </article>
      <p className={x.ticketMsg} role="status">
        {ticket.status === 'serving' ? `حان دورك، توجّه إلى الشباك ${ticket.counter}.` : ticket.status === 'waiting' ? 'تابع الشاشة، وسيظهر رقمك عند استدعائك.' : 'أُغلقت هذه التذكرة.'}
      </p>
      <div className={x.actions}>
        <Link to={href('board')} go={() => go('board')} className={s.btnPrimary}>
          شاهد شاشة العرض
        </Link>
        <Link to={href('kiosk')} go={() => go('kiosk')} className={s.btn}>
          تذكرة أخرى
        </Link>
        {ticket.status === 'waiting' && (
          <button type="button" className={s.btnDanger} onClick={() => setConfirm(true)}>
            إلغاء التذكرة
          </button>
        )}
      </div>
      {confirm && ticket.status === 'waiting' && (
        <Dialog title="إلغاء التذكرة" onClose={() => setConfirm(false)}>
          <p>ستفقد دورك في الانتظار. هل تريد إلغاء التذكرة {ticket.code}؟</p>
          <div className={x.actions}>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>
              أبقِ التذكرة
            </button>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                update((b) => ({ ...b, tickets: b.tickets.map((t) => (t.id === ticket.id && t.status === 'waiting' ? { ...t, status: 'cancelled', finished: b.clock } : t)) }));
                setConfirm(false);
                show('أُلغيت التذكرة');
              }}
            >
              ألغِ التذكرة
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── صفحة الشباك ───────── */
function CounterPage({ branch, id, update, go, href, show }: { branch: Branch; id: string; update: Update; go: Go; href: Href; show: Show }) {
  const [transferId, setTransferId] = useState<string | null>(null);
  const [target, setTarget] = useState<ServiceId | ''>('');
  const [error, setError] = useState('');
  const [undo, setUndo] = useState<Ticket | null>(null);
  const counter = branch.counters.find((c) => String(c.id) === (id || '1'));

  if (!counter) {
    return (
      <div className={x.panel}>
        <h1>الشباك غير موجود</h1>
        <p className={x.muted}>في هذا الفرع أربعة شبابيك فقط.</p>
        <Link to={href('counter', '1')} go={() => go('counter', '1')} className={s.btnPrimary}>
          افتح الشباك 1
        </Link>
      </div>
    );
  }

  const current = branch.tickets.find((t) => t.status === 'serving' && t.counter === counter.id);
  const queue = waitingList(branch.tickets, counter.services);
  const handled = branch.tickets.filter((t) => t.counter === counter.id && t.status === 'done').length;

  const patch = (ticketId: string, change: Partial<Ticket>) => update((b) => ({ ...b, tickets: b.tickets.map((t) => (t.id === ticketId ? { ...t, ...change } : t)) }));
  const setCounter = (change: Partial<Counter>) => update((b) => ({ ...b, counters: b.counters.map((c) => (c.id === counter.id ? { ...c, ...change } : c)) }));

  const close = (status: 'done' | 'noshow') => {
    if (!current) return;
    setUndo(status === 'noshow' ? current : null);
    patch(current.id, { status, finished: branch.clock });
    show(status === 'done' ? `اكتملت خدمة ${current.code}` : `سُجّلت ${current.code} كعدم حضور`);
  };

  const doTransfer = (e: FormEvent) => {
    e.preventDefault();
    if (!current) return setTransferId(null);
    if (!target) return setError('اختر الخدمة المحوَّل إليها.');
    patch(current.id, { status: 'waiting', service: target, counter: null, called: null, recalls: 0, movedFrom: current.service });
    setTransferId(null);
    show(`حُوّلت ${current.code} إلى ${serviceOf(target).name}`);
  };

  return (
    <>
      <div className={x.counterHead}>
        <h1>الشباك {counter.id}</h1>
        <div className={s.segmented} role="group" aria-label="اختيار الشباك">
          {branch.counters.map((c) => (
            <button
              type="button"
              key={c.id}
              aria-pressed={c.id === counter.id}
              aria-label={`الشباك ${c.id}`}
              onClick={() => {
                setUndo(null);
                go('counter', String(c.id));
              }}
            >
              {c.id}
            </button>
          ))}
        </div>
        <p className={x.muted}>
          {counter.agent} يخدم: {counter.services.map((v) => serviceOf(v).name).join('، ')}. أنهى اليوم {peopleText(handled)}.
        </p>
      </div>

      <div className={x.counterGrid}>
        <section className={x.now} aria-label="التذكرة الحالية">
          {current ? (
            <>
              <p>{serviceOf(current.service).name}</p>
              <strong className={x.huge}>{current.code}</strong>
              <p>
                استُدعي {timeLabel(current.called ?? branch.clock)}، منذ {minutesText(branch.clock - (current.called ?? branch.clock))}
                {current.recalls > 0 && `، إعادة النداء ${current.recalls}`}
              </p>
              {current.movedFrom && <p>محوَّلة من {serviceOf(current.movedFrom).name}</p>}
              <div className={x.controls}>
                <button type="button" className={x.done} onClick={() => close('done')}>
                  <Icon name="check" /> إنهاء الخدمة
                </button>
                <button
                  type="button"
                  className={x.ghost}
                  onClick={() => {
                    update((b) => ({
                      ...b,
                      tickets: b.tickets.map((t) => (t.id === current.id ? { ...t, recalls: t.recalls + 1 } : t)),
                      lastCall: { ticket: current.id, n: (b.lastCall?.n ?? 0) + 1 },
                    }));
                    show(`أُعيد نداء ${current.code} على الشاشة`);
                  }}
                >
                  <Icon name="bell" /> إعادة النداء
                </button>
                <button
                  type="button"
                  className={x.ghost}
                  onClick={() => {
                    setTarget('');
                    setError('');
                    setTransferId(current.id);
                  }}
                >
                  <Icon name="swap" /> تحويل
                </button>
                <button type="button" className={x.ghost} onClick={() => close('noshow')}>
                  <Icon name="x" /> لم يحضر
                </button>
              </div>
            </>
          ) : (
            <>
              <p>{counter.open ? 'الشباك متفرغ' : 'الشباك مغلق'}</p>
              <strong className={x.huge} aria-label="لا توجد تذكرة">
                ---
              </strong>
              <div className={x.controls}>
                <button
                  type="button"
                  className={x.done}
                  disabled={!counter.open || queue.length === 0}
                  onClick={() => {
                    setUndo(null);
                    update((b) => callNext(b, counter.id));
                  }}
                >
                  <Icon name="bell" /> استدعِ التالي
                </button>
              </div>
              <p>{!counter.open ? 'افتح الشباك لاستقبال العملاء.' : queue.length === 0 ? 'لا أحد ينتظر خدمات هذا الشباك.' : `التالي: ${queue[0].code}`}</p>
            </>
          )}
          {undo && branch.tickets.some((t) => t.id === undo.id && t.status === 'noshow') && (
            <button
              type="button"
              className={x.undo}
              onClick={() => {
                patch(undo.id, { status: 'waiting', counter: null, called: null, finished: null, recalls: 0 });
                setUndo(null);
                show(`أُعيدت ${undo.code} إلى الانتظار`);
              }}
            >
              تراجع: أعد {undo.code} إلى الانتظار
            </button>
          )}
        </section>

        <section className={x.panel}>
          <h2>بانتظار هذا الشباك ({queue.length})</h2>
          {queue.length === 0 ? (
            <Empty icon="check" title="القائمة فارغة" hint="ستظهر هنا التذاكر الجديدة فور إصدارها." />
          ) : (
            <ol className={x.queue}>
              {queue.slice(0, 8).map((t) => (
                <li key={t.id}>
                  <b className={x.code}>{t.code}</b>
                  <span>
                    {serviceOf(t.service).name}
                    <small>ينتظر منذ {minutesText(branch.clock - t.issued)}</small>
                  </span>
                  {t.priority && <Tag t="info">أولوية</Tag>}
                </li>
              ))}
            </ol>
          )}
          <label className={x.check}>
            <input type="checkbox" checked={counter.open} onChange={(e) => setCounter({ open: e.target.checked })} />
            <span>الشباك مفتوح</span>
          </label>
          <label className={x.check}>
            <input type="checkbox" checked={counter.auto} onChange={(e) => setCounter({ auto: e.target.checked })} />
            <span>تشغيل آلي ضمن المحاكاة</span>
          </label>
        </section>
      </div>

      {current && transferId === current.id && (
        <Dialog title={`تحويل ${current.code}`} onClose={() => setTransferId(null)}>
          <form onSubmit={doTransfer} className={s.stack} noValidate>
            <label className={s.field}>
              <span>الخدمة المحوَّل إليها</span>
              <select
                className={s.input}
                value={target}
                aria-invalid={!!error}
                onChange={(e) => {
                  setTarget(e.target.value as ServiceId | '');
                  setError('');
                }}
              >
                <option value="">اختر خدمة</option>
                {services
                  .filter((v) => v.id !== current.service)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
              </select>
            </label>
            {error && (
              <p className={x.error} role="alert">
                {error}
              </p>
            )}
            <p className={x.muted}>تحتفظ التذكرة برقمها ووقت إصدارها.</p>
            <div className={x.actions}>
              <button type="button" className={s.btn} onClick={() => setTransferId(null)}>
                إلغاء
              </button>
              <button className={s.btnPrimary}>حوّل التذكرة</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

/* ───────── شاشة العرض ───────── */
function Board({ branch }: { branch: Branch }) {
  const last = branch.tickets.find((t) => t.id === branch.lastCall?.ticket && t.status === 'serving');
  const next = waitingList(branch.tickets).slice(0, 6);
  return (
    <div className={x.board}>
      <h1>شاشة العرض</h1>
      <section className={x.hero} aria-live="polite">
        {last ? (
          <div key={branch.lastCall?.n} className={x.call}>
            <p>الرقم</p>
            <strong className={x.giant}>{last.code}</strong>
            <p>
              توجّه إلى الشباك <b>{last.counter}</b>
            </p>
          </div>
        ) : (
          <div className={x.call}>
            <p>بانتظار النداء التالي</p>
            <strong className={x.giant}>---</strong>
          </div>
        )}
      </section>
      <ul className={x.desks} aria-label="يخدم الآن">
        {branch.counters.map((c) => {
          const t = branch.tickets.find((v) => v.status === 'serving' && v.counter === c.id);
          return (
            <li key={c.id}>
              <span>شباك {c.id}</span>
              <b className={x.code}>{t?.code ?? '---'}</b>
              <small>{t ? serviceOf(t.service).name : c.open ? 'متفرغ' : 'مغلق'}</small>
            </li>
          );
        })}
      </ul>
      <section className={x.upNext}>
        <h2>التالي في الانتظار</h2>
        {next.length === 0 ? (
          <p>لا توجد تذاكر منتظرة.</p>
        ) : (
          <ol>
            {next.map((t) => (
              <li key={t.id} className={x.code}>
                {t.code}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

/* ───────── الإحصاءات ───────── */
function Stats({ branch, go, href }: { branch: Branch; go: Go; href: Href }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const waiting = waitingList(branch.tickets);
  const called = branch.tickets.filter((t) => t.called !== null);
  const average = called.length ? Math.round(called.reduce((a, t) => a + (t.called! - t.issued), 0) / called.length) : 0;
  const longest = waiting.reduce((a, t) => Math.max(a, branch.clock - t.issued), 0);
  const count = (st: Status) => branch.tickets.filter((t) => t.status === st).length;

  const slots: { from: number; n: number }[] = [];
  for (let from = OPEN; from <= branch.clock && from < CLOSE; from += 30) {
    slots.push({ from, n: branch.tickets.filter((t) => t.issued >= from && t.issued < from + 30).length });
  }
  const peak = Math.max(1, ...slots.map((v) => v.n));
  const q = query.trim().toUpperCase();
  const rows = branch.tickets.filter((t) => (filter === 'all' || t.status === filter) && (!q || t.code.includes(q) || serviceOf(t.service).name.includes(q))).reverse();

  return (
    <>
      <h1>حال الانتظار</h1>
      <section className={x.summary} aria-label="ملخص اليوم">
        <p className={x.lead}>
          <strong className={x.huge}>{waiting.length}</strong>
          <span>ينتظرون الآن</span>
        </p>
        <dl>
          <div>
            <dt>متوسط الانتظار حتى النداء</dt>
            <dd>{minutesText(average)}</dd>
          </div>
          <div>
            <dt>أطول انتظار حالي</dt>
            <dd>{minutesText(longest)}</dd>
          </div>
          <div>
            <dt>خدمات مكتملة</dt>
            <dd>
              <span className={s.num}>{count('done')}</span>
            </dd>
          </div>
          <div>
            <dt>لم يحضروا</dt>
            <dd>
              <span className={s.num}>{count('noshow')}</span>
            </dd>
          </div>
        </dl>
      </section>

      <div className={x.statGrid}>
        <section className={x.panel}>
          <h2>المنتظرون حسب الخدمة</h2>
          <ul className={x.lanes}>
            {services.map((v) => {
              const list = waiting.filter((t) => t.service === v.id);
              return (
                <li key={v.id}>
                  <span>{v.name}</span>
                  <span className={x.dots} aria-hidden="true">
                    {list.slice(0, 16).map((t) => (
                      <i key={t.id} />
                    ))}
                  </span>
                  <b className={s.num}>{list.length}</b>
                </li>
              );
            })}
          </ul>
        </section>
        <section className={x.panel}>
          <h2>التذاكر كل نصف ساعة</h2>
          <svg className={x.chart} viewBox="0 0 320 150" role="img" aria-label={`عدد التذاكر لكل نصف ساعة: ${slots.map((v) => `${timeLabel(v.from)} ${v.n}`).join('، ')}`}>
            {slots.map((v, i) => {
              const w = 320 / Math.max(slots.length, 6);
              const h = (v.n / peak) * 108;
              return (
                <g key={v.from}>
                  <rect x={i * w + 3} y={128 - h} width={w - 6} height={h} rx="3" />
                  <text x={i * w + w / 2} y={122 - h}>
                    {v.n}
                  </text>
                  {(slots.length < 10 || i % 2 === 0) && (
                    <text x={i * w + w / 2} y="144">
                      {`${Math.floor(v.from / 60)}:${String(v.from % 60).padStart(2, '0')}`}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </section>
      </div>

      <section className={x.panel}>
        <h2>سجل تذاكر اليوم</h2>
        <div className={x.filters}>
          <label className={s.field}>
            <span>بحث برقم التذكرة أو الخدمة</span>
            <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label className={s.field}>
            <span>الحالة</span>
            <select className={s.input} value={filter} onChange={(e) => setFilter(e.target.value as Status | 'all')}>
              <option value="all">كل الحالات</option>
              {(Object.keys(statusView) as Status[]).map((st) => (
                <option key={st} value={st}>
                  {statusView[st].label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {rows.length === 0 ? (
          <Empty
            icon="search"
            title="لا توجد تذاكر مطابقة"
            action={
              <button
                type="button"
                className={s.btn}
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
              >
                امسح البحث
              </button>
            }
          />
        ) : (
          <ul className={x.log}>
            {rows.slice(0, 20).map((t) => (
              <li key={t.id}>
                <Link to={href('ticket', t.id)} go={() => go('ticket', t.id)}>
                  <b className={x.code}>{t.code}</b>
                  <span>{serviceOf(t.service).name}</span>
                  <time>{timeLabel(t.issued)}</time>
                  <Tag t={statusView[t.status].t}>{statusView[t.status].label}</Tag>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {rows.length > 20 && <p className={x.muted}>تظهر أحدث 20 تذكرة من أصل {rows.length}.</p>}
      </section>
    </>
  );
}

/* ───────── التطبيق ───────── */
export default function Dawr() {
  const { page, param, go, href } = useRoute('dawr', pages, 'kiosk');
  const [branch, setBranch] = usePersisted<Branch>('dawr:branch', seed);
  const [running, setRunning] = useState(true);
  const [fast, setFast] = useState(false);
  const [toast, show] = useToast();
  const closed = branch.clock >= CLOSE;
  useTitle(`${pageTitle[page]} — دور`);

  useEffect(() => {
    if (!running || closed) return;
    const timer = setInterval(() => setBranch(step), fast ? 700 : 2500);
    return () => clearInterval(timer);
  }, [running, fast, closed, setBranch]);

  const update: Update = (fn) => setBranch(fn);
  const navPage = page === 'ticket' ? 'kiosk' : page;

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>
          <i aria-hidden="true">دور</i>
          <span>
            <b>فرع الياسمين</b>
            <small>{gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })}</small>
          </span>
        </span>
        <nav className={x.nav} aria-label="أقسام النظام">
          {navItems.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={navPage === n.id}>
              <Icon name={n.icon} size={19} />
              <span>{pageTitle[n.id]}</span>
            </Link>
          ))}
        </nav>
        <div className={x.sim}>
          <span className={x.clock}>{closed ? 'انتهى الدوام' : timeLabel(branch.clock)}</span>
          <button type="button" className={x.simBtn} onClick={() => setRunning((v) => !v)} aria-label={running ? 'إيقاف محاكاة الوصول' : 'تشغيل محاكاة الوصول'} disabled={closed}>
            <Icon name={running ? 'pause' : 'play'} size={18} />
          </button>
          <button type="button" className={x.simBtn} onClick={() => setFast((v) => !v)} aria-pressed={fast} aria-label="تسريع المحاكاة">
            <Icon name="zap" size={18} />
          </button>
        </div>
      </header>

      <main className={x.main} key={page}>
        {page === 'kiosk' && <Kiosk branch={branch} update={update} go={go} href={href} />}
        {page === 'ticket' && <TicketPage key={param} branch={branch} id={param} update={update} go={go} href={href} show={show} />}
        {page === 'counter' && <CounterPage key={param || '1'} branch={branch} id={param} update={update} go={go} href={href} show={show} />}
        {page === 'board' && <Board branch={branch} />}
        {page === 'stats' && <Stats branch={branch} go={go} href={href} />}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
