import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, type Tone } from '../ui';
import x from './dawr.module.css';

/* ───────── البيانات ───────── */
type ServiceId = 'accounts' | 'cards' | 'finance' | 'help';
type Status = 'waiting' | 'serving' | 'done' | 'noshow' | 'cancelled';

const services: { id: ServiceId; letter: string; name: string; hint: string; minutes: number }[] = [
  { id: 'accounts', letter: 'A', name: 'الحسابات', hint: 'فتح حساب، تحديث الهوية، كشف مختوم', minutes: 6 },
  { id: 'cards', letter: 'B', name: 'البطاقات', hint: 'مدى: إصدار، بدل فاقد، فك إيقاف', minutes: 4 },
  { id: 'finance', letter: 'C', name: 'التمويل', hint: 'تمويل شخصي، سيارة، خطاب مديونية', minutes: 9 },
  { id: 'help', letter: 'D', name: 'الاستفسارات', hint: 'اعتراض على عملية، تفويض، أخرى', minutes: 3 },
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
  /** first call time, kept when a transfer sends the ticket back to the queue */
  firstCalled: number | null;
}
interface Counter {
  id: number;
  agent: string;
  services: ServiceId[];
  open: boolean;
  auto: boolean;
  /** last action on this counter that can still be reverted */
  undo: { prev: Ticket; after: Status } | null;
}
interface Branch {
  clock: number;
  date: string;
  name: string;
  services: Record<ServiceId, { name: string; minutes: number }>;
  /** own-branch mode: real clock, no simulated arrivals */
  live: boolean;
  ended: boolean;
  tickets: Ticket[];
  counters: Counter[];
  lastCall: { ticket: string; n: number } | null;
}

const OPEN = 8 * 60;
const CLOSE = 16 * 60;
const MAX_WAITING = 40;

/** Stable pseudo-random number for a given input */
const noise = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const nowMinutes = () => new Date().getHours() * 60 + new Date().getMinutes();
const isClosed = (b: Branch) => b.ended || (!b.live && b.clock >= CLOSE);
const svc = (b: Branch, id: ServiceId) => ({ ...serviceOf(id), ...b.services[id] });
const newDay = (b: Branch): Branch => ({
  ...b,
  date: localDate(),
  clock: b.live ? nowMinutes() : OPEN,
  ended: false,
  tickets: [],
  lastCall: null,
  counters: b.counters.map((c) => ({ ...c, undo: null })),
});

function issue(tickets: Ticket[], service: ServiceId, clock: number, priority: boolean): Ticket {
  const letter = serviceOf(service).letter;
  const base = (services.findIndex((v) => v.id === service) + 1) * 100 + 1;
  const count = tickets.filter((t) => t.code.startsWith(letter)).length;
  return {
    id: uid(),
    code: `${letter}-${base + count}`,
    service,
    issued: clock,
    status: 'waiting',
    priority,
    recalls: 0,
    counter: null,
    called: null,
    finished: null,
    movedFrom: null,
    firstCalled: null,
  };
}

/* One morning at the branch: [issued, service, status, counter, called, finished] in minutes after midnight */
const morning: [number, ServiceId, Status, number | null, number | null, number | null][] = [
  [482, 'accounts', 'done', 1, 484, 491],
  [487, 'cards', 'done', 2, 488, 492],
  [494, 'finance', 'done', 3, 496, 507],
  [501, 'help', 'done', 4, 503, 506],
  [512, 'accounts', 'done', 1, 513, 520],
  [519, 'cards', 'done', 2, 520, 525],
  [521, 'finance', 'done', 3, 523, 533],
  [532, 'help', 'noshow', 2, 534, 536],
  [543, 'accounts', 'done', 4, 545, 552],
  [554, 'cards', 'done', 2, 555, 559],
  [561, 'finance', 'done', 3, 563, 574],
  [566, 'help', 'done', 1, 581, 588],
  [567, 'cards', 'done', 2, 570, 574],
  [568, 'accounts', 'noshow', 4, 575, 577],
  [569, 'help', 'cancelled', null, null, 585],
  [571, 'cards', 'done', 2, 576, 580],
  [572, 'finance', 'done', 3, 578, 588],
  [574, 'accounts', 'done', 1, 590, 598],
  [579, 'finance', 'serving', 3, 617, null],
  [586, 'help', 'done', 2, 589, 593],
  [595, 'accounts', 'waiting', null, null, null],
  [603, 'accounts', 'serving', 1, 618, null],
  [609, 'cards', 'serving', 2, 616, null],
  [611, 'finance', 'waiting', null, null, null],
  [612, 'accounts', 'waiting', null, null, null],
  [616, 'cards', 'waiting', null, null, null],
];

function seed(): Branch {
  const tickets: Ticket[] = [];
  morning.forEach(([issued, service, status, counter, called, finished], i) => {
    const t = issue(tickets, service, issued, i === 4 || i === 21);
    tickets.push({ ...t, id: `t${i + 1}`, status, counter, called, finished, recalls: i === 22 ? 2 : 0 });
  });
  // one ticket was moved from enquiries to accounts after its first call
  tickets[11] = { ...tickets[11], service: 'accounts', movedFrom: 'help', firstCalled: 568 };
  const counters: Counter[] = [
    { id: 1, agent: 'نورة القحطاني', services: ['accounts', 'cards', 'help'], open: true, auto: false, undo: null },
    { id: 2, agent: 'فهد بن عبدالرحمن آل الشيخ', services: ['cards', 'help'], open: true, auto: true, undo: null },
    { id: 3, agent: 'ريم العتيبي', services: ['finance', 'accounts'], open: true, auto: true, undo: null },
    { id: 4, agent: 'محمد أنور صديقي', services: ['accounts', 'finance', 'help'], open: false, auto: true, undo: null },
  ];
  return {
    clock: 620,
    date: localDate(),
    name: 'فرع الياسمين، طريق أنس بن مالك (112)',
    services: {
      accounts: { name: 'الحسابات', minutes: 6 },
      cards: { name: 'البطاقات', minutes: 4 },
      finance: { name: 'التمويل', minutes: 9 },
      help: { name: 'الاستفسارات', minutes: 3 },
    },
    live: false,
    ended: false,
    tickets,
    counters,
    lastCall: { ticket: 't22', n: 1 },
  };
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
  if (b.live) return { ...b, clock: nowMinutes() };
  if (isClosed(b)) return b;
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
    else if (clock - (current.called ?? clock) >= svc(next, current.service).minutes + (c.id % 3)) {
      next = { ...next, tickets: next.tickets.map((t) => (t.id === current.id ? { ...t, status: 'done', finished: clock } : t)) };
    }
  }
  return next;
}

/** Waiting tickets ahead that the same open desks can take, plus what is left of their current tickets */
function estimate(b: Branch, ticket: Ticket) {
  const desks = b.counters.filter((c) => c.open && c.services.includes(ticket.service));
  const shared = desks.length ? desks.flatMap((c) => c.services) : [ticket.service];
  const ahead = waitingList(b.tickets, shared).filter((t) => queueOrder(t, ticket) < 0);
  if (!desks.length) return { ahead: ahead.length, minutes: null };
  const busy = b.tickets
    .filter((t) => t.status === 'serving' && desks.some((c) => c.id === t.counter))
    .reduce((a, t) => a + Math.max(1, svc(b, t.service).minutes - (b.clock - (t.called ?? b.clock))), 0);
  const queued = ahead.reduce((a, t) => a + svc(b, t.service).minutes, 0);
  return { ahead: ahead.length, minutes: Math.max(1, Math.ceil((busy + queued) / desks.length)) };
}

const minutesText = (n: number) => arCount(n, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
/** genitive form, after words such as «نحو» and «منذ» */
const minutesAfter = (n: number) => arCount(n, 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة');

const statusView: Record<Status, { t: Tone; label: string }> = {
  waiting: { t: 'warn', label: 'في الانتظار' },
  serving: { t: 'info', label: 'عند الشباك' },
  done: { t: 'ok', label: 'اكتملت' },
  noshow: { t: 'bad', label: 'لم يحضر' },
  cancelled: { t: 'bad', label: 'ملغاة' },
};

const pages = ['kiosk', 'ticket', 'counter', 'board', 'stats'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { kiosk: 'أخذ تذكرة', ticket: 'تذكرتك', counter: 'شباك الموظف', board: 'شاشة العرض', stats: 'تقرير اليوم' };
const navItems: Page[] = ['kiosk', 'counter', 'board', 'stats'];

type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Update = (fn: (b: Branch) => Branch) => void;
type Show = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── صفحة الكشك ───────── */
function Kiosk({ branch, update, go }: { branch: Branch; update: Update; go: Go }) {
  const [service, setService] = useState<ServiceId | ''>('');
  const [priority, setPriority] = useState(false);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const closed = isClosed(branch);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!service) return setError('اختر الخدمة');
    run(() => {
      const ticket = issue(branch.tickets, service, branch.clock, priority);
      update((b) => ({ ...b, tickets: [...b.tickets, { ...issue(b.tickets, service, b.clock, priority), id: ticket.id }] }));
      go('ticket', ticket.id);
    }, 900);
  };

  const mine = branch.tickets.filter((t) => t.status === 'waiting').slice(-4).reverse();

  return (
    <div className={x.kiosk}>
      <form className={x.kioskForm} onSubmit={submit} noValidate>
        <h1>اختر الخدمة</h1>
        <fieldset className={x.choices} aria-describedby={error ? 'dawr-service-err' : undefined}>
          <legend className={x.srOnly}>الخدمة</legend>
          <div className={x.choiceHead} aria-hidden="true">
            <span>الحرف</span>
            <span>الخدمة</span>
            <span>ينتظر</span>
            <span>دقائق تقريباً</span>
          </div>
          {services.map((base) => {
            const v = svc(branch, base.id);
            const count = branch.tickets.filter((t) => t.status === 'waiting' && t.service === v.id).length;
            const wait = estimate(branch, issue(branch.tickets, v.id, branch.clock, false)).minutes;
            return (
              <label key={v.id} className={x.choice}>
                <span className={x.letter}>
                  <input
                    type="radio"
                    name="service"
                    value={v.id}
                    checked={service === v.id}
                    onChange={() => {
                      setService(v.id);
                      setError('');
                    }}
                  />
                  <b>{v.letter}</b>
                </span>
                <span className={x.choiceName}>
                  <strong>{v.name}</strong>
                  <small>{v.hint}</small>
                </span>
                <span className={x.num}>
                  <span className={x.srOnly}>ينتظر </span>
                  {count}
                </span>
                <span className={x.num}>
                  <span className={x.srOnly}>دقائق الانتظار </span>
                  {wait ?? <span className={x.muted}>مغلق</span>}
                </span>
              </label>
            );
          })}
        </fieldset>
        {error && (
          <p className={x.error} id="dawr-service-err" role="alert">
            {error}
          </p>
        )}
        <label className={x.check}>
          <input type="checkbox" checked={priority} onChange={(e) => setPriority(e.target.checked)} />
          <span>أولوية لكبار السن وذوي الإعاقة والحوامل</span>
        </label>
        <button className={`${x.primary} ${x.big}`} disabled={pending || closed}>
          {pending ? 'تُطبع التذكرة…' : 'اطبع التذكرة'}
        </button>
        {closed && <p className={x.error}>أُغلق استقبال اليوم</p>}
      </form>

      <aside className={x.aside}>
        <h2>صدرت قبل قليل</h2>
        {mine.length === 0 ? (
          <p className={x.empty}>لا أحد ينتظر</p>
        ) : (
          <ul className={x.recent}>
            {mine.map((t) => (
              <li key={t.id}>
                <b className={x.code}>{t.code}</b>
                <span>{svc(branch, t.service).name}</span>
                <time>{timeLabel(t.issued)}</time>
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
      <div className={x.notice}>
        <h1>التذكرة غير موجودة</h1>
        <p className={x.muted}>الرابط لا يطابق تذكرة اليوم</p>
        <Link to={href('kiosk')} go={() => go('kiosk')} className={x.primary}>
          خذ تذكرة جديدة
        </Link>
      </div>
    );
  }
  const est = estimate(branch, ticket);
  const view = statusView[ticket.status];

  const copy = () => {
    const wait = est.minutes === null ? '' : `، الانتظار نحو ${minutesAfter(est.minutes)}`;
    const text = `${branch.name}، تذكرتك ${ticket.code}، قبلك ${est.ahead}${wait}`;
    Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'))).then(
      () => show('نُسخ النص'),
      () => show('تعذّر النسخ', 'err'),
    );
  };

  return (
    <div className={x.ticketPage}>
      <h1>تذكرتك</h1>
      <article className={x.ticket} aria-label={`التذكرة ${ticket.code}`} data-dawr-print>
        <p>{branch.name}</p>
        <p>{gDate(branch.date, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <strong className={x.slipNo}>{ticket.code}</strong>
        <p className={x.ticketService}>
          {svc(branch, ticket.service).name}
          {ticket.priority && ' (أولوية)'}
        </p>
        <dl>
          <div>
            <dt>الحالة</dt>
            <dd>{view.label}</dd>
          </div>
          {ticket.status === 'waiting' && (
            <>
              <div>
                <dt>قبلك</dt>
                <dd>{est.ahead}</dd>
              </div>
              <div>
                <dt>الانتظار المتوقع</dt>
                <dd>{est.minutes === null ? 'لا شباك مفتوح' : `نحو ${minutesAfter(est.minutes)}`}</dd>
              </div>
            </>
          )}
        </dl>
        <div className={x.perf} />
        <dl className={x.stub}>
          <div>
            <dt>رقم التذكرة</dt>
            <dd className={x.num}>{ticket.code}</dd>
          </div>
          <div>
            <dt>وقت الإصدار</dt>
            <dd>{timeLabel(ticket.issued)}</dd>
          </div>
          <div>
            <dt>الشباك</dt>
            <dd className={x.num}>{ticket.counter ?? ''}</dd>
          </div>
        </dl>
        {ticket.finished !== null && (
          <p className={x.stamp}>
            {view.label} <span>{timeLabel(ticket.finished)}</span>
          </p>
        )}
      </article>
      <p className={x.ticketMsg} role="status">
        {ticket.status === 'serving' ? `توجّه إلى الشباك ${ticket.counter}` : ticket.status === 'waiting' ? 'انتظر ظهور رقمك على الشاشة' : 'أُغلقت التذكرة'}
      </p>
      <div className={x.actions}>
        <button type="button" className={x.btn} onClick={() => window.print()}>
          طباعة
        </button>
        {ticket.status === 'waiting' && (
          <button type="button" className={x.btn} onClick={copy}>
            نسخ للواتساب
          </button>
        )}
        <Link to={href('board')} go={() => go('board')} className={x.primary}>
          شاشة العرض
        </Link>
        <Link to={href('kiosk')} go={() => go('kiosk')} className={x.btn}>
          تذكرة أخرى
        </Link>
        {ticket.status === 'waiting' && (
          <button type="button" className={x.danger} onClick={() => setConfirm(true)}>
            إلغاء التذكرة
          </button>
        )}
      </div>
      {confirm && ticket.status === 'waiting' && (
        <Dialog title="إلغاء التذكرة" onClose={() => setConfirm(false)}>
          <p>يسقط دور التذكرة {ticket.code}</p>
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>
              أبقِ التذكرة
            </button>
            <button
              type="button"
              className={x.danger}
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
  const counter = branch.counters.find((c) => String(c.id) === (id || '1'));

  if (!counter) {
    return (
      <div className={x.notice}>
        <h1>الشباك غير موجود</h1>
        <p className={x.muted}>الشبابيك من 1 إلى 4</p>
        <Link to={href('counter', '1')} go={() => go('counter', '1')} className={x.primary}>
          افتح الشباك 1
        </Link>
      </div>
    );
  }

  const current = branch.tickets.find((t) => t.status === 'serving' && t.counter === counter.id);
  const queue = waitingList(branch.tickets, counter.services);
  const handled = branch.tickets.filter((t) => t.counter === counter.id && t.status === 'done').length;

  const setCounter = (change: Partial<Counter>) => update((b) => ({ ...b, counters: b.counters.map((c) => (c.id === counter.id ? { ...c, ...change } : c)) }));
  /** apply a change to a ticket and remember how it looked before */
  const act = (ticket: Ticket, change: Partial<Ticket> & { status: Status }) =>
    update((b) => ({
      ...b,
      tickets: b.tickets.map((t) => (t.id === ticket.id ? { ...t, ...change } : t)),
      counters: b.counters.map((c) => (c.id === counter.id ? { ...c, undo: { prev: ticket, after: change.status } } : c)),
    }));

  const close = (status: 'done' | 'noshow') => {
    if (!current) return;
    act(current, { status, finished: branch.clock });
    show(status === 'done' ? `اكتملت ${current.code}` : `${current.code}: لم يحضر`);
  };

  const doTransfer = (e: FormEvent) => {
    e.preventDefault();
    if (!current) return setTransferId(null);
    if (!target) return setError('اختر الخدمة');
    act(current, { status: 'waiting', service: target, counter: null, called: null, recalls: 0, movedFrom: current.service, firstCalled: current.firstCalled ?? current.called });
    setTransferId(null);
    show(`حُوّلت ${current.code} إلى ${svc(branch, target).name}`);
  };

  const last = counter.undo;
  const canUndo = !!last && branch.tickets.some((t) => t.id === last.prev.id && t.status === last.after);
  const revert = () => {
    if (!last) return;
    // back to this counter if it is still free, otherwise back to the queue
    const restored: Ticket = current ? { ...last.prev, status: 'waiting', counter: null, called: null, finished: null, firstCalled: last.prev.firstCalled ?? last.prev.called } : last.prev;
    update((b) => ({
      ...b,
      tickets: b.tickets.map((t) => (t.id === last.prev.id ? restored : t)),
      counters: b.counters.map((c) => (c.id === counter.id ? { ...c, undo: null } : c)),
    }));
    show(`أُعيدت ${last.prev.code}`);
  };

  return (
    <>
      <div className={x.counterHead}>
        <h1>الشباك {counter.id}</h1>
        <div className={x.squares} role="group" aria-label="اختيار الشباك">
          {branch.counters.map((c) => (
            <button type="button" key={c.id} aria-pressed={c.id === counter.id} aria-label={`الشباك ${c.id}`} onClick={() => go('counter', String(c.id))}>
              {c.id}
            </button>
          ))}
        </div>
        <p className={x.muted}>
          {counter.agent} | {counter.services.map((v) => svc(branch, v).name).join('، ')} | أنهى اليوم: {handled}
        </p>
      </div>

      <div className={x.toolbar} role="group" aria-label="إجراءات الشباك">
        {current ? (
          <>
            <button type="button" className={x.primary} onClick={() => close('done')}>
              إنهاء
            </button>
            <button
              type="button"
              className={x.btn}
              onClick={() => {
                update((b) => ({
                  ...b,
                  tickets: b.tickets.map((t) => (t.id === current.id ? { ...t, recalls: t.recalls + 1 } : t)),
                  lastCall: { ticket: current.id, n: (b.lastCall?.n ?? 0) + 1 },
                }));
                show(`أُعيد نداء ${current.code} على الشاشة`);
              }}
            >
              إعادة النداء
            </button>
            <button
              type="button"
              className={x.btn}
              onClick={() => {
                setTarget('');
                setError('');
                setTransferId(current.id);
              }}
            >
              تحويل
            </button>
            <button type="button" className={x.btn} onClick={() => close('noshow')}>
              لم يحضر
            </button>
          </>
        ) : (
          <button
            type="button"
            className={x.primary}
            disabled={!counter.open || queue.length === 0}
            onClick={() => update((b) => callNext({ ...b, counters: b.counters.map((c) => (c.id === counter.id ? { ...c, undo: null } : c)) }, counter.id))}
          >
            استدعِ التالي
          </button>
        )}
        {canUndo && last && (
          <button type="button" className={x.undo} onClick={revert}>
            تراجع عن {last.prev.code}
          </button>
        )}
        <label className={`${x.check} ${x.push}`}>
          <input type="checkbox" checked={counter.open} onChange={(e) => setCounter({ open: e.target.checked })} />
          <span>الشباك مفتوح</span>
        </label>
        {!branch.live && (
          <label className={x.check}>
            <input type="checkbox" checked={counter.auto} onChange={(e) => setCounter({ auto: e.target.checked })} />
            <span>استدعاء تلقائي</span>
          </label>
        )}
      </div>

      <div className={x.scroll}>
        <table className={x.grid}>
          <caption className={x.srOnly}>التذكرة الحالية وقائمة الشباك</caption>
          <thead>
            <tr>
              <th scope="col" className={x.stick}>التذكرة</th>
              <th scope="col">الخدمة</th>
              <th scope="col">الإصدار</th>
              <th scope="col">الانتظار</th>
              <th scope="col">ملاحظة</th>
            </tr>
          </thead>
          <tbody>
            {current ? (
              <tr className={x.current}>
                <td className={`${x.code} ${x.stick}`}>{current.code}</td>
                <td>{svc(branch, current.service).name}</td>
                <td>{timeLabel(current.issued)}</td>
                <td>
                  استُدعي {timeLabel(current.called ?? branch.clock)}، منذ {minutesAfter(branch.clock - (current.called ?? branch.clock))}
                </td>
                <td>
                  {[current.recalls > 0 ? `أُعيد النداء: ${current.recalls}` : '', current.movedFrom ? `محوَّلة من ${svc(branch, current.movedFrom).name}` : ''].filter(Boolean).join('، ')}
                </td>
              </tr>
            ) : (
              <tr className={x.current}>
                <td colSpan={5}>{!counter.open ? 'الشباك مغلق للنداء' : queue.length === 0 ? 'الشباك متفرغ، لا تذاكر له' : `الشباك متفرغ، التالي ${queue[0].code}`}</td>
              </tr>
            )}
            {queue.map((t) => (
              <tr key={t.id}>
                <td className={`${x.code} ${x.stick}`}>{t.code}</td>
                <td>{svc(branch, t.service).name}</td>
                <td>{timeLabel(t.issued)}</td>
                <td>{minutesText(branch.clock - t.issued)}</td>
                <td>{[t.priority ? 'أولوية' : '', t.movedFrom ? `محوَّلة من ${svc(branch, t.movedFrom).name}` : ''].filter(Boolean).join('، ')}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5}>بانتظار هذا الشباك: {queue.length}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {current && transferId === current.id && (
        <Dialog title={`تحويل ${current.code}`} onClose={() => setTransferId(null)}>
          <form onSubmit={doTransfer} className={x.stack} noValidate>
            <label className={x.field}>
              <span>حوّل إلى</span>
              <select
                className={x.input}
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
                      {svc(branch, v.id).name}
                    </option>
                  ))}
              </select>
            </label>
            {error && (
              <p className={x.error} role="alert">
                {error}
              </p>
            )}
            <p className={x.muted}>الرقم ووقت الإصدار ثابتان</p>
            <div className={x.actions}>
              <button type="button" className={x.btn} onClick={() => setTransferId(null)}>
                إلغاء
              </button>
              <button className={x.primary}>حوّل</button>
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
      <h1 className={x.srOnly}>شاشة العرض</h1>
      <section className={x.hero} aria-live="polite">
        {last ? (
          <>
            <p>
              الرقم
              <strong className={x.giant}>{last.code}</strong>
            </p>
            <p>
              الشباك
              <strong className={x.giant}>{last.counter}</strong>
            </p>
          </>
        ) : (
          <p>بانتظار النداء التالي</p>
        )}
      </section>
      <table className={`${x.grid} ${x.desks}`}>
        <caption className={x.srOnly}>يخدم الآن</caption>
        <thead>
          <tr>
            <th scope="col">الشباك</th>
            <th scope="col">التذكرة</th>
            <th scope="col">الخدمة</th>
          </tr>
        </thead>
        <tbody>
          {branch.counters.map((c) => {
            const t = branch.tickets.find((v) => v.status === 'serving' && v.counter === c.id);
            return (
              <tr key={c.id}>
                <td className={x.num}>{c.id}</td>
                <td className={x.code}>{t?.code}</td>
                <td>{t ? svc(branch, t.service).name : c.open ? 'متفرغ' : 'مغلق'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <section className={x.upNext}>
        <h2>التالي</h2>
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
function Stats({ branch, update, go, href }: { branch: Branch; update: Update; go: Go; href: Href }) {
  const [ending, setEnding] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [sel, setSel] = useState({ id: '', col: 1 });
  const waiting = waitingList(branch.tickets);
  const called = branch.tickets.filter((t) => (t.firstCalled ?? t.called) !== null);
  const average = called.length ? Math.round(called.reduce((a, t) => a + ((t.firstCalled ?? t.called)! - t.issued), 0) / called.length) : 0;
  const longest = waiting.reduce((a, t) => Math.max(a, branch.clock - t.issued), 0);
  const count = (st: Status) => branch.tickets.filter((t) => t.status === st).length;

  const slots: number[] = [];
  const start = branch.live ? Math.floor((branch.tickets[0]?.issued ?? branch.clock) / 30) * 30 : OPEN;
  for (let from = start; branch.tickets.length > 0 && from <= branch.clock && (branch.live || from < CLOSE); from += 30) slots.push(from);
  const inSlot = (from: number, id?: ServiceId) => branch.tickets.filter((t) => t.issued >= from && t.issued < from + 30 && (!id || t.service === id)).length;
  const q = query.trim().toUpperCase();
  const rows = branch.tickets.filter((t) => (filter === 'all' || t.status === filter) && (!q || t.code.includes(q) || svc(branch, t.service).name.includes(q))).reverse();

  /* spreadsheet cursor: kept by ticket id so new arrivals do not move it */
  const selRow = Math.max(0, rows.findIndex((t) => t.id === sel.id));
  const cell = (row: number, col: number) => ({
    'data-cell': `${row}-${col}`,
    tabIndex: row === selRow && col === sel.col ? 0 : -1,
    'aria-selected': rows[row].id === sel.id && col === sel.col,
    onFocus: () => setSel({ id: rows[row].id, col }),
  });
  const onKeys = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    const el = e.target as HTMLElement;
    const at = el.dataset.cell;
    if (!at) {
      if (e.key === 'Escape') el.closest<HTMLElement>('td')?.focus();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      el.querySelector<HTMLElement>('a, select')?.focus();
      return;
    }
    // right-to-left sheet: the left arrow goes to the next column
    const move: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, 1], ArrowRight: [0, -1] };
    const step = move[e.key];
    if (!step) return;
    e.preventDefault();
    const [row, col] = at.split('-').map(Number);
    e.currentTarget.querySelector<HTMLElement>(`[data-cell="${row + step[0]}-${col + step[1]}"]`)?.focus();
  };

  const exportCsv = () => {
    const at = (m: number | null) => (m === null ? '' : timeLabel(m));
    const head = ['التاريخ', 'التذكرة', 'الخدمة', 'الإصدار', 'النداء', 'الانتهاء', 'الانتظار بالدقائق', 'الشباك', 'الموظف', 'الحالة'];
    const lines = [...rows].reverse().map((t) => {
      const first = t.firstCalled ?? t.called;
      const agent = branch.counters.find((c) => c.id === t.counter)?.agent ?? '';
      return [branch.date, t.code, svc(branch, t.service).name, at(t.issued), at(first), at(t.finished), first === null ? '' : first - t.issued, t.counter ?? '', agent, statusView[t.status].label];
    });
    // leading apostrophe stops spreadsheets from reading typed names as formulas
    const quote = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const csv = [head, ...lines].map((r) => r.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `dawr-${branch.date}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <div className={x.reportHead}>
        <h1>سجل تذاكر اليوم</h1>
        {!branch.ended && (
          <button type="button" className={x.danger} onClick={() => setEnding(true)}>
            إغلاق اليوم
          </button>
        )}
      </div>
      {ending && (
        <Dialog title="إغلاق اليوم" onClose={() => setEnding(false)}>
          <p>تُلغى التذاكر المنتظرة: {waiting.length}</p>
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={() => setEnding(false)}>
              تراجع
            </button>
            <button
              type="button"
              className={x.danger}
              onClick={() => {
                update((b) => ({ ...b, ended: true, tickets: b.tickets.map((t) => (t.status === 'waiting' ? { ...t, status: 'cancelled', finished: b.clock } : t)) }));
                setEnding(false);
              }}
            >
              أغلق
            </button>
          </div>
        </Dialog>
      )}

      <div className={x.filters}>
        <label className={x.field}>
          <span>بحث</span>
          <input className={x.input} type="search" placeholder="رقم التذكرة أو الخدمة" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>الحالة</span>
          <select className={x.input} value={filter} onChange={(e) => setFilter(e.target.value as Status | 'all')}>
            <option value="all">كل الحالات</option>
            {(Object.keys(statusView) as Status[]).map((st) => (
              <option key={st} value={st}>
                {statusView[st].label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={`${x.btn} ${x.push}`} onClick={exportCsv} disabled={rows.length === 0}>
          تصدير CSV
        </button>
      </div>

      <div className={`${x.scroll} ${x.register}`}>
        <table className={x.grid} role="grid">
          <caption className={x.srOnly}>سجل تذاكر اليوم</caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col" className={x.stick}>التذكرة</th>
              <th scope="col">الخدمة</th>
              <th scope="col">الإصدار</th>
              <th scope="col">النداء</th>
              <th scope="col">الشباك</th>
              <th scope="col">الانتظار (د)</th>
              <th scope="col">الحالة</th>
            </tr>
          </thead>
          <tbody onKeyDown={onKeys}>
            {rows.map((t, r) => {
              const first = t.firstCalled ?? t.called;
              const wait = first !== null ? first - t.issued : t.status === 'waiting' ? branch.clock - t.issued : null;
              return (
                <tr key={t.id}>
                  <td {...cell(r, 0)} className={x.rowNo}>{branch.tickets.indexOf(t) + 1}</td>
                  <td {...cell(r, 1)} className={x.stick}>
                    <Link to={href('ticket', t.id)} go={() => go('ticket', t.id)} className={x.code}>
                      {t.code}
                    </Link>
                  </td>
                  <td {...cell(r, 2)}>
                    {t.status === 'waiting' ? (
                      <select
                        className={x.cellSelect}
                        aria-label={`خدمة التذكرة ${t.code}`}
                        value={t.service}
                        onChange={(e) => {
                          const target = e.target.value as ServiceId;
                          update((b) => ({ ...b, tickets: b.tickets.map((v) => (v.id === t.id && v.status === 'waiting' ? { ...v, service: target, movedFrom: v.service } : v)) }));
                        }}
                      >
                        {services.map((v) => (
                          <option key={v.id} value={v.id}>
                            {svc(branch, v.id).name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      svc(branch, t.service).name
                    )}
                  </td>
                  <td {...cell(r, 3)}>{timeLabel(t.issued)}</td>
                  <td {...cell(r, 4)}>{first === null ? '' : timeLabel(first)}</td>
                  <td {...cell(r, 5)} className={x.num}>{t.counter}</td>
                  <td {...cell(r, 6)} className={x.num}>{wait}</td>
                  <td {...cell(r, 7)} className={x[statusView[t.status].t]}>{statusView[t.status].label}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8}>
                  {branch.tickets.length ? 'لا تذاكر مطابقة ' : 'لا تذاكر بعد'}
                  {branch.tickets.length > 0 && (
                    <button
                      type="button"
                      className={x.btn}
                      onClick={() => {
                        setQuery('');
                        setFilter('all');
                      }}
                    >
                      امسح البحث
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={8}>
                <span className={x.totals}>
                  ينتظرون {waiting.length} | متوسط الانتظار حتى النداء {minutesText(average)} | أطول انتظار حالي {minutesText(longest)} | اكتملت {count('done')} | لم يحضر {count('noshow')}
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h2>التذاكر الصادرة كل نصف ساعة</h2>
      {slots.length === 0 ? (
        <p className={x.empty}>لا تذاكر بعد</p>
      ) : (
        <div className={x.scroll}>
          <table className={`${x.grid} ${x.counts}`}>
            <thead>
              <tr>
                <th scope="col" className={x.stick}>الخدمة</th>
                {slots.map((from) => (
                  <th scope="col" key={from} className={x.num}>
                    {`${Math.floor(from / 60)}:${String(from % 60).padStart(2, '0')}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {services.map((v) => (
                <tr key={v.id}>
                  <th scope="row" className={x.stick}>{svc(branch, v.id).name}</th>
                  {slots.map((from) => (
                    <td key={from} className={x.num}>
                      {inSlot(from, v.id) || ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className={x.stick}>المجموع</th>
                {slots.map((from) => (
                  <td key={from} className={x.num}>
                    {inSlot(from)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── إعداد الفرع ───────── */
function Setup({ branch, onSave, onClose }: { branch: Branch; onSave: (b: Branch) => void; onClose: () => void }) {
  const [name, setName] = useState(branch.name);
  const [list, setList] = useState(() => services.map((v) => ({ id: v.id, name: branch.services[v.id].name, minutes: String(branch.services[v.id].minutes) })));
  const [agents, setAgents] = useState(() => branch.counters.map((c) => c.agent));
  const [error, setError] = useState('');

  const build = (): Branch | null => {
    const blank = !name.trim() || list.some((v) => !v.name.trim()) || agents.some((a) => !a.trim());
    const badTime = list.some((v) => !(Number.isInteger(Number(v.minutes)) && Number(v.minutes) >= 1 && Number(v.minutes) <= 60));
    if (blank || badTime) {
      setError(blank ? 'املأ كل الأسماء' : 'المدة من 1 إلى 60 دقيقة');
      return null;
    }
    return {
      ...branch,
      name: name.trim(),
      services: Object.fromEntries(list.map((v) => [v.id, { name: v.name.trim(), minutes: Number(v.minutes) }])) as Branch['services'],
      counters: branch.counters.map((c, i) => ({ ...c, agent: agents[i].trim() })),
    };
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = build();
    if (next) onSave(next);
  };
  const edit = (i: number, change: { name?: string; minutes?: string }) => setList((p) => p.map((v, j) => (j === i ? { ...v, ...change } : v)));

  return (
    <Dialog title="إعداد الفرع" onClose={onClose}>
      <form className={`${x.stack} ${x.setup}`} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>اسم الفرع</span>
          <input className={x.input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        {list.map((v, i) => (
          <div key={v.id} className={x.setupRow}>
            <label className={x.field}>
              <span>الخدمة {serviceOf(v.id).letter}</span>
              <input className={x.input} value={v.name} maxLength={24} onChange={(e) => edit(i, { name: e.target.value })} />
            </label>
            <label className={x.field}>
              <span>الدقائق</span>
              <input className={x.input} type="number" min={1} max={60} value={v.minutes} onChange={(e) => edit(i, { minutes: e.target.value })} />
            </label>
          </div>
        ))}
        {agents.map((a, i) => (
          <label key={i} className={x.field}>
            <span>موظف الشباك {i + 1}</span>
            <input className={x.input} value={a} maxLength={40} onChange={(e) => setAgents((p) => p.map((v, j) => (j === i ? e.target.value : v)))} />
          </label>
        ))}
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <div className={x.actions}>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
          <button className={x.primary}>احفظ</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── التطبيق ───────── */
export default function Dawr() {
  const { page, param, go, href } = useRoute('dawr', pages, 'kiosk');
  const [branch, setBranch] = usePersisted<Branch>('dawr:branch:v2', seed);
  const [running, setRunning] = useState(true);
  const [fast, setFast] = useState(false);
  const [toast, show] = useToast();
  const [setup, setSetup] = useState(false);
  const closed = isClosed(branch);
  const live = branch.live;
  const stale = branch.date !== localDate();
  useTitle(`${pageTitle[page]} | دور`);

  useEffect(() => {
    if (!live && (!running || closed)) return;
    if (live) setBranch(step);
    const timer = setInterval(() => setBranch(step), live ? 5000 : fast ? 700 : 2500);
    return () => clearInterval(timer);
  }, [running, fast, closed, live, setBranch]);

  const update: Update = (fn) => setBranch(fn);

  // A live branch holds only the visitor's own tickets, so there is nothing left to remove.
  useStartBlank(() => {
    setSetup(false);
    go('kiosk');
    if (live) return;
    setBranch((b) => newDay({ ...b, live: true, counters: b.counters.map((c) => ({ ...c, open: true, auto: false })) }));
    show('بدأ يوم فارغ');
  });
  const navPage = page === 'ticket' ? 'kiosk' : page;

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>
          <b>دور</b>
          <span>{branch.name}</span>
          <small>{gDate(branch.date, { weekday: 'long', day: 'numeric', month: 'long' })}</small>
        </span>
        <div className={x.sim}>
          <span className={x.clock}>{closed ? 'انتهى الدوام' : timeLabel(branch.clock)}</span>
          {!live && (
            <>
              <button type="button" className={x.simBtn} onClick={() => setRunning((v) => !v)} aria-label={running ? 'إيقاف الوقت' : 'تشغيل الوقت'} disabled={closed}>
                <Icon name={running ? 'pause' : 'play'} size={18} />
              </button>
              <button type="button" className={x.simBtn} onClick={() => setFast((v) => !v)} aria-pressed={fast} aria-label="تسريع الوقت">
                <Icon name="zap" size={18} />
              </button>
            </>
          )}
          <button type="button" className={x.setupBtn} onClick={() => setSetup(true)}>
            إعداد الفرع
          </button>
        </div>
      </header>
      <nav className={x.nav} aria-label="أقسام النظام">
        {navItems.map((id) => (
          <Link key={id} to={href(id)} go={() => go(id)} current={navPage === id}>
            {pageTitle[id]}
          </Link>
        ))}
      </nav>

      <main className={x.main} key={page}>
        {(stale || closed) && (
          <div className={x.dayBar} role="status">
            <span>{stale ? `السجل ليوم ${gDate(branch.date)}` : 'أُغلق اليوم'}</span>
            <button type="button" className={x.btn} onClick={() => setBranch(newDay)}>
              يوم جديد
            </button>
          </div>
        )}
        {page === 'kiosk' && <Kiosk branch={branch} update={update} go={go} />}
        {page === 'ticket' && <TicketPage key={param} branch={branch} id={param} update={update} go={go} href={href} show={show} />}
        {page === 'counter' && <CounterPage key={param || '1'} branch={branch} id={param} update={update} go={go} href={href} show={show} />}
        {page === 'board' && <Board branch={branch} />}
        {page === 'stats' && <Stats branch={branch} update={update} go={go} href={href} />}
      </main>
      {setup && (
        <Setup
          branch={branch}
          onClose={() => setSetup(false)}
          onSave={(next) => {
            setBranch(next);
            setSetup(false);
            show('حُفظ الإعداد');
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}
