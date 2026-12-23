import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { arCount, Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './siyana.module.css';

const pages = ['orders', 'order', 'plan', 'assets', 'tech'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── البيانات الثابتة ───────── */
type Status = 'new' | 'assigned' | 'progress' | 'done';
type Priority = 'urgent' | 'high' | 'normal';
const STATUS: Record<Status, string> = { new: 'طلب جديد', assigned: 'مسند', progress: 'قيد التنفيذ', done: 'منجز' };
const STATUSES = Object.keys(STATUS) as Status[];
const PRIORITY: Record<Priority, { label: string; hours: number }> = {
  urgent: { label: 'عاجل', hours: 4 },
  high: { label: 'مرتفع', hours: 24 },
  normal: { label: 'عادي', hours: 72 },
};
const PRIORITIES = Object.keys(PRIORITY) as Priority[];

const techs = [
  { id: 't1', name: 'فهد العتيبي', trade: 'تكييف وتبريد', phone: '0501234718' },
  { id: 't2', name: 'ماجد الدوسري', trade: 'كهرباء', phone: '0557719204' },
  { id: 't3', name: 'سعيد القحطاني', trade: 'سباكة ومضخات', phone: '0543308861' },
  { id: 't4', name: 'ناصر الشهري', trade: 'مصاعد وأبواب', phone: '0569920137' },
];
const techName = (id: string) => techs.find((t) => t.id === id)?.name ?? 'بلا فني';

interface Asset {
  id: string;
  name: string;
  code: string;
  site: string;
  zone: string;
  installed: number;
}
const assets: Asset[] = [
  { id: 'chl-1', name: 'مبرد المياه الرئيسي', code: 'HV-101', site: 'برج الواحة، الرياض', zone: 'السطح', installed: 2019 },
  { id: 'ahu-3', name: 'وحدة مناولة الهواء 3', code: 'HV-214', site: 'برج الواحة، الرياض', zone: 'الدور الثالث', installed: 2020 },
  { id: 'lift-a', name: 'المصعد أ', code: 'LF-001', site: 'برج الواحة، الرياض', zone: 'بهو المدخل', installed: 2018 },
  { id: 'pmp-2', name: 'مضخة التغذية 2', code: 'PL-032', site: 'برج الواحة، الرياض', zone: 'القبو', installed: 2021 },
  { id: 'gen-1', name: 'المولد الاحتياطي', code: 'EL-007', site: 'مجمع النخيل، جدة', zone: 'غرفة الكهرباء', installed: 2017 },
  { id: 'mdb-1', name: 'لوحة التوزيع الرئيسية', code: 'EL-011', site: 'مجمع النخيل، جدة', zone: 'غرفة الكهرباء', installed: 2017 },
  { id: 'gate-1', name: 'بوابة المواقف', code: 'DR-004', site: 'مجمع النخيل، جدة', zone: 'المواقف', installed: 2022 },
  { id: 'tank-1', name: 'خزان المياه العلوي', code: 'PL-050', site: 'مجمع النخيل، جدة', zone: 'السطح', installed: 2017 },
];
const assetOf = (id: string) => assets.find((a) => a.id === id);
const sites = [...new Set(assets.map((a) => a.site))];

const parts = [
  { id: 'p1', name: 'فلتر هواء 60×60', base: 24, min: 8 },
  { id: 'p2', name: 'سير مروحة', base: 10, min: 4 },
  { id: 'p3', name: 'قاطع كهربائي 63 أمبير', base: 6, min: 3 },
  { id: 'p4', name: 'طقم حشوات مضخة', base: 5, min: 3 },
  { id: 'p5', name: 'غاز تبريد (أسطوانة)', base: 7, min: 2 },
  { id: 'p6', name: 'حساس باب مصعد', base: 4, min: 2 },
];

interface Order {
  id: string;
  title: string;
  note: string;
  asset: string;
  priority: Priority;
  status: Status;
  tech: string;
  created: number;
  done: number | null;
  report: string;
  used: Record<string, number>;
}

const H = 3_600_000;
function seedOrders(): Order[] {
  const now = Date.now();
  const make = (n: number, title: string, asset: string, priority: Priority, status: Status, tech: string, ago: number, extra: Partial<Order> = {}): Order => ({
    id: `WO-${n}`,
    title,
    asset,
    priority,
    status,
    tech,
    created: now - ago * H,
    done: null,
    report: '',
    note: 'ورد البلاغ من مشرف الموقع، ويلزم المعاينة وتوثيق ما تم.',
    used: {},
    ...extra,
  });
  return [
    make(1048, 'ارتفاع حرارة الدور الثالث', 'ahu-3', 'urgent', 'progress', 't1', 3.2, { used: { p1: 4 } }),
    make(1051, 'المصعد يتوقف بين الأدوار', 'lift-a', 'urgent', 'new', '', 2.4),
    make(1047, 'تسرب ماء من المضخة', 'pmp-2', 'high', 'assigned', 't3', 26),
    make(1052, 'البوابة لا تغلق بالكامل', 'gate-1', 'high', 'new', '', 5),
    make(1045, 'صوت اهتزاز في المبرد', 'chl-1', 'normal', 'assigned', 't1', 40),
    make(1050, 'فصل متكرر في قاطع الإنارة', 'mdb-1', 'high', 'progress', 't2', 9),
    make(1053, 'فحص مؤشر مستوى الخزان', 'tank-1', 'normal', 'new', '', 1),
    make(1039, 'المولد لا يبدأ تلقائياً', 'gen-1', 'high', 'done', 't2', 75, { done: now - 60 * H, report: 'استُبدل القاطع واختُبر التشغيل التلقائي مرتين.', used: { p3: 1 } }),
    make(1036, 'تغيير سيور وحدة المناولة', 'ahu-3', 'normal', 'done', 't1', 190, { done: now - 100 * H, report: 'استُبدل السيران وضُبط الشد.', used: { p2: 2, p1: 2 } }),
  ];
}

interface Plan {
  id: string;
  asset: string;
  title: string;
  every: number;
  next: string;
}
function seedPlans(): Plan[] {
  const t = todayIso();
  const make = (id: string, asset: string, title: string, every: number, off: number): Plan => ({ id, asset, title, every, next: addDays(t, off) });
  return [
    make('m1', 'chl-1', 'تنظيف مكثف المبرد', 30, 2),
    make('m2', 'ahu-3', 'استبدال فلاتر الهواء', 14, -1),
    make('m3', 'lift-a', 'فحص دوري للمصعد', 30, 6),
    make('m4', 'gen-1', 'تشغيل تجريبي للمولد', 7, 0),
    make('m5', 'pmp-2', 'تشحيم المضخة', 21, 11),
    make('m6', 'tank-1', 'تعقيم الخزان', 90, 17),
    make('m7', 'mdb-1', 'تصوير حراري للوحة', 60, 9),
  ];
}

/* ───────── المهلة ───────── */
const dueAt = (o: Order) => o.created + PRIORITY[o.priority].hours * H;
const partName = (id: string) => parts.find((p) => p.id === id)?.name ?? id;

function span(ms: number) {
  const total = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const sec = String(total % 60).padStart(2, '0');
  return { days: d > 0 ? arCount(d, 'يوم واحد', 'يومان', 'أيام', 'يوماً') : '', clock: `${h}:${m}:${sec}` };
}

function sla(o: Order, now: number) {
  const total = PRIORITY[o.priority].hours * H;
  const left = dueAt(o) - (o.done ?? now);
  const ratio = Math.max(0, Math.min(1, left / total));
  if (o.done) return { tone: left >= 0 ? 'met' : 'late', label: left >= 0 ? 'ضمن المهلة' : 'تجاوز المهلة', time: span(left), ratio: 1 } as const;
  if (left < 0) return { tone: 'late', label: 'متأخر', time: span(left), ratio: 1 } as const;
  return { tone: ratio <= 0.35 ? 'soon' : 'safe', label: ratio <= 0.35 ? 'يوشك' : 'متبقي', time: span(left), ratio } as const;
}

function SlaChip({ order, now, big }: { order: Order; now: number; big?: boolean }) {
  const v = sla(order, now);
  const icon: IconName = v.tone === 'late' ? 'alert' : v.tone === 'met' ? 'check' : 'clock';
  return (
    <span className={`${x.chip} ${x[v.tone]} ${big ? x.chipBig : ''}`}>
      <span className={x.ring} style={{ '--r': v.ratio } as CSSProperties} aria-hidden="true">
        <span>
          <Icon name={icon} size={big ? 20 : 12} />
        </span>
      </span>
      <span className={x.chipText}>
        <small>{v.label}</small>
        <b>
          {v.time.days && `${v.time.days} `}
          <bdi dir="ltr">{v.time.clock}</bdi>
        </b>
      </span>
    </span>
  );
}

function useNow(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);
  return now;
}

/* ───────── نموذج طلب جديد ───────── */
function NewOrder({ asset, onClose, onSave }: { asset: string; onClose: () => void; onSave: (d: { title: string; asset: string; priority: Priority; note: string }) => void }) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [assetId, setAsset] = useState(asset);
  const [priority, setPriority] = useState<Priority>('high');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const titleErr = title.trim().length < 6 ? 'اكتب عنواناً من 6 أحرف على الأقل' : '';
  const assetErr = assetId ? '' : 'اختر الأصل المتعطل';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (titleErr || assetErr) return;
    run(() => onSave({ title: title.trim(), asset: assetId, priority, note: note.trim() || 'لا توجد تفاصيل إضافية.' }));
  };
  return (
    <Dialog title="طلب صيانة جديد" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>ما المشكلة؟</span>
          <input className={s.input} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={tried && !!titleErr} />
          {tried && titleErr && <em className={x.error}>{titleErr}</em>}
        </label>
        <label className={s.field}>
          <span>الأصل</span>
          <select className={s.input} value={assetId} onChange={(e) => setAsset(e.target.value)} aria-invalid={tried && !!assetErr}>
            <option value="">اختر أصلاً</option>
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.site})
              </option>
            ))}
          </select>
          {tried && assetErr && <em className={x.error}>{assetErr}</em>}
        </label>
        <fieldset className={x.choices}>
          <legend>الأولوية ومهلة الإنجاز</legend>
          {PRIORITIES.map((p) => (
            <button type="button" key={p} aria-pressed={priority === p} onClick={() => setPriority(p)}>
              <strong>{PRIORITY[p].label}</strong>
              <small>
                <span className={s.num}>{PRIORITY[p].hours}</span> ساعة
              </small>
            </button>
          ))}
        </fieldset>
        <label className={s.field}>
          <span>تفاصيل (اختياري)</span>
          <textarea className={`${s.input} ${x.area}`} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary} disabled={pending}>
            {pending ? 'جارٍ الإرسال…' : 'أرسل الطلب'}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── لوحة الأوامر ───────── */
function Board({ orders, now, go, href, onNew, onAssign }: { orders: Order[]; now: number; go: Go; href: Href; onNew: () => void; onAssign: (id: string, tech: string) => void }) {
  const [q, setQ] = useState('');
  const [pr, setPr] = useState<Priority | 'all'>('all');
  const [col, setCol] = useState<Status>('new');
  const urgent = orders
    .filter((o) => o.status !== 'done')
    .sort((a, b) => dueAt(a) - dueAt(b))
    .slice(0, 3);
  const shown = orders.filter((o) => (pr === 'all' || o.priority === pr) && `${o.id} ${o.title} ${assetOf(o.asset)?.name} ${techName(o.tech)}`.toLowerCase().includes(q.trim().toLowerCase()));
  const late = orders.filter((o) => o.status !== 'done' && dueAt(o) < now).length;
  const openCount = orders.filter((o) => o.status !== 'done').length;
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>أوامر العمل</h1>
          <p>
            {openCount === 0 ? 'لا أوامر مفتوحة' : arCount(openCount, 'أمر مفتوح واحد', 'أمران مفتوحان', 'أوامر مفتوحة', 'أمراً مفتوحاً')}
            {late > 0 && `، منها ${arCount(late, 'أمر واحد تجاوز المهلة', 'أمران تجاوزا المهلة', 'أوامر تجاوزت المهلة', 'أمراً تجاوز المهلة')}`}
          </p>
        </div>
        <button type="button" className={s.btnPrimary} onClick={onNew}>
          <Icon name="plus" size={18} /> طلب جديد
        </button>
      </div>

      <section className={x.queue} aria-label="الأقرب إلى انتهاء المهلة">
        <h2>الأقرب إلى انتهاء المهلة</h2>
        {urgent.length === 0 ? (
          <p className={x.queueEmpty}>لا أوامر مفتوحة الآن.</p>
        ) : (
          <ol>
            {urgent.map((o) => (
              <li key={o.id}>
                <Link to={href('order', o.id)} go={() => go('order', o.id)} className={x.queueItem}>
                  <SlaChip order={o} now={now} big />
                  <span className={s.grow}>
                    <strong>{o.title}</strong>
                    <small>
                      {assetOf(o.asset)?.name}، {techName(o.tech)}
                    </small>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className={x.filters}>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث برقم الأمر أو الأصل أو الفني" aria-label="بحث في الأوامر" />
        </label>
        <select className={`${s.input} ${x.auto}`} value={pr} onChange={(e) => setPr(e.target.value as Priority | 'all')} aria-label="تصفية بالأولوية">
          <option value="all">كل الأولويات</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY[p].label}
            </option>
          ))}
        </select>
      </div>

      {shown.length === 0 ? (
        <Empty
          icon="search"
          title="لا أوامر تطابق بحثك"
          action={
            <button type="button" className={s.btn} onClick={() => { setQ(''); setPr('all'); }}>
              امسح البحث والتصفية
            </button>
          }
        />
      ) : (
        <>
          <div className={x.colSwitch} role="group" aria-label="حالة الأوامر">
            {STATUSES.map((st) => (
              <button type="button" key={st} aria-pressed={col === st} onClick={() => setCol(st)}>
                {STATUS[st]} <span className={s.num}>{shown.filter((o) => o.status === st).length}</span>
              </button>
            ))}
          </div>
          <div className={x.board}>
            {STATUSES.map((st) => {
              const list = shown.filter((o) => o.status === st).sort((a, b) => (st === 'done' ? (b.done ?? 0) - (a.done ?? 0) : dueAt(a) - dueAt(b)));
              return (
                <section key={st} className={`${x.column} ${col === st ? x.current : ''}`} aria-label={STATUS[st]}>
                  <h2>
                    {STATUS[st]} <span className={s.num}>{list.length}</span>
                  </h2>
                  {list.length === 0 && <p className={x.none}>لا شيء هنا</p>}
                  {list.map((o) => (
                    <article key={o.id} className={`${x.card} ${x[`p_${o.priority}`]}`}>
                      <div className={s.spread}>
                        <span className={s.num}>{o.id}</span>
                        <span className={x.prio}>{PRIORITY[o.priority].label}</span>
                      </div>
                      <h3>
                        <Link to={href('order', o.id)} go={() => go('order', o.id)}>
                          {o.title}
                        </Link>
                      </h3>
                      <p>{assetOf(o.asset)?.name}</p>
                      <SlaChip order={o} now={now} />
                      {o.status === 'new' ? (
                        <select className={s.input} value="" onChange={(e) => onAssign(o.id, e.target.value)} aria-label={`أسند الأمر ${o.id} إلى فني`}>
                          <option value="">أسند إلى فني…</option>
                          {techs.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}، {t.trade}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className={x.who}>
                          <Icon name="user" size={14} /> {techName(o.tech)}
                        </p>
                      )}
                    </article>
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

/* ───────── أمر العمل ───────── */
interface Actions {
  assign: (id: string, tech: string) => void;
  start: (id: string) => void;
  finish: (id: string, report: string) => void;
  part: (id: string, part: string, delta: number) => void;
}

function PartsBox({ order, stock, act }: { order: Order; stock: Record<string, number>; act: Actions }) {
  const [pick, setPick] = useState('');
  const locked = order.status === 'done';
  const used = Object.entries(order.used);
  return (
    <section className={x.panel}>
      <h2>قطع الغيار المصروفة</h2>
      {used.length === 0 && <p className={x.none}>لم تُصرف قطع لهذا الأمر.</p>}
      <ul className={x.used}>
        {used.map(([id, qty]) => (
          <li key={id}>
            <span className={s.grow}>{partName(id)}</span>
            {!locked && (
              <button type="button" className={x.icon} onClick={() => act.part(order.id, id, -1)} aria-label={`أعد قطعة ${partName(id)} إلى المخزن`}>
                <Icon name="minus" size={16} />
              </button>
            )}
            <b className={s.num}>{qty}</b>
            {!locked && (
              <button type="button" className={x.icon} disabled={stock[id] <= 0} onClick={() => act.part(order.id, id, 1)} aria-label={`اصرف قطعة أخرى من ${partName(id)}`}>
                <Icon name="plus" size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!locked && (
        <div className={x.addPart}>
          <select className={s.input} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="قطعة من المخزن">
            <option value="">اختر قطعة من المخزن</option>
            {parts.map((p) => (
              <option key={p.id} value={p.id} disabled={stock[p.id] <= 0}>
                {p.name} (المتاح {stock[p.id]})
              </option>
            ))}
          </select>
          <button type="button" className={s.btn} disabled={!pick} onClick={() => { act.part(order.id, pick, 1); setPick(''); }}>
            اصرف
          </button>
        </div>
      )}
    </section>
  );
}

function FinishForm({ onFinish }: { onFinish: (report: string) => void }) {
  const [report, setReport] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const bad = report.trim().length < 10;
  return (
    <form
      className={s.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!bad) run(() => onFinish(report.trim()));
      }}
    >
      <label className={s.field}>
        <span>تقرير الإنجاز</span>
        <textarea className={`${s.input} ${x.area}`} value={report} onChange={(e) => setReport(e.target.value)} placeholder="ماذا أصلحت؟ وكيف تحققت من ذلك؟" aria-invalid={tried && bad} />
        {tried && bad && <em className={x.error}>اكتب 10 أحرف على الأقل ليُعرف ما تم</em>}
      </label>
      <button type="submit" className={s.btnPrimary} disabled={pending}>
        <Icon name="check" size={18} /> {pending ? 'جارٍ الإغلاق…' : 'أغلق الأمر كمنجز'}
      </button>
    </form>
  );
}

function Detail({ order, now, stock, act, go, href, onDelete }: { order: Order; now: number; stock: Record<string, number>; act: Actions; go: Go; href: Href; onDelete: () => void }) {
  const a = assetOf(order.asset);
  const step = STATUSES.indexOf(order.status);
  const due = new Date(dueAt(order));
  return (
    <>
      <Link to={href('orders')} go={() => go('orders')} className={x.back}>
        <Icon name="arrowR" size={16} /> كل الأوامر
      </Link>
      <div className={x.head}>
        <div>
          <h1>{order.title}</h1>
          <p>
            <span className={s.num}>{order.id}</span>، أولوية {PRIORITY[order.priority].label}
          </p>
        </div>
        <SlaChip order={order} now={now} big />
      </div>
      <ol className={x.steps} aria-label="مراحل الأمر">
        {STATUSES.map((st, i) => (
          <li key={st} className={i <= step ? x.reached : ''} aria-current={i === step ? 'step' : undefined}>
            <span>{i < step || order.status === 'done' ? <Icon name="check" size={14} /> : <b className={s.num}>{i + 1}</b>}</span>
            {STATUS[st]}
          </li>
        ))}
      </ol>
      <div className={x.two}>
        <div className={s.stack}>
          <section className={x.panel}>
            <h2>الخطوة التالية</h2>
            {order.status === 'new' && (
              <div className={x.techPick}>
                {techs.map((t) => (
                  <button type="button" key={t.id} onClick={() => act.assign(order.id, t.id)}>
                    <strong>{t.name}</strong>
                    <small>{t.trade}</small>
                  </button>
                ))}
              </div>
            )}
            {order.status === 'assigned' && (
              <>
                <p>
                  الأمر عند <strong>{techName(order.tech)}</strong> ولم يبدأ بعد.
                </p>
                <button type="button" className={s.btnPrimary} onClick={() => act.start(order.id)}>
                  <Icon name="play" size={16} /> ابدأ التنفيذ
                </button>
              </>
            )}
            {order.status === 'progress' && <FinishForm onFinish={(r) => act.finish(order.id, r)} />}
            {order.status === 'done' && (
              <p className={x.report}>
                <strong>{techName(order.tech)}:</strong> {order.report}
              </p>
            )}
          </section>
          <PartsBox order={order} stock={stock} act={act} />
        </div>
        <section className={x.panel}>
          <h2>بيانات البلاغ</h2>
          <p>{order.note}</p>
          <dl className={x.facts}>
            <div>
              <dt>الأصل</dt>
              <dd>
                <Link to={href('assets', order.asset)} go={() => go('assets', order.asset)}>
                  {a?.name}
                </Link>
              </dd>
            </div>
            <div>
              <dt>الموقع</dt>
              <dd>
                {a?.site}، {a?.zone}
              </dd>
            </div>
            <div>
              <dt>ينتهي الإنجاز</dt>
              <dd>
                {gDate(due.toLocaleDateString('en-CA'))}، {timeLabel(due.getHours() * 60 + due.getMinutes())}
              </dd>
            </div>
            <div>
              <dt>الفني</dt>
              <dd>{techName(order.tech)}</dd>
            </div>
          </dl>
          {order.status === 'new' && (
            <button type="button" className={s.btnDanger} onClick={onDelete}>
              <Icon name="trash" size={16} /> ألغِ الطلب
            </button>
          )}
        </section>
      </div>
    </>
  );
}

/* ───────── الصيانة الوقائية ───────── */
const WEEK = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

function occurs(p: Plan, iso: string) {
  const diff = daysBetween(p.next, iso);
  return diff >= 0 && diff % p.every === 0;
}

function Calendar({ plans, onGenerate }: { plans: Plan[]; onGenerate: (p: Plan) => void }) {
  const today = todayIso();
  const [offset, setOffset] = useState(0);
  const [day, setDay] = useState(today);
  const [y, m] = today.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + offset, 1));
  const start = first.toISOString().slice(0, 10);
  const count = new Date(Date.UTC(y, m + offset, 0)).getUTCDate();
  const days = Array.from({ length: count }, (_, i) => addDays(start, i));
  const dayPlans = plans.filter((p) => occurs(p, day));
  const overdue = plans.filter((p) => p.next < today);
  const move = (n: number) => {
    setOffset(offset + n);
    setDay(n + offset === 0 ? today : new Date(Date.UTC(y, m - 1 + offset + n, 1)).toISOString().slice(0, 10));
  };
  const row = (p: Plan, late: boolean) => (
    <li key={p.id} className={late ? x.lateRow : ''}>
      <Icon name={late ? 'alert' : 'refresh'} size={18} />
      <span className={s.grow}>
        <strong>{p.title}</strong>
        <small>
          {assetOf(p.asset)?.name}، كل <span className={s.num}>{p.every}</span> يوماً{late && `، تأخرت منذ ${gDate(p.next)}`}
        </small>
      </span>
      <button type="button" className={s.btn} onClick={() => onGenerate(p)}>
        أنشئ أمر عمل
      </button>
    </li>
  );
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>الصيانة الوقائية</h1>
          <p>اختر يوماً لترى أعماله، وحوّل أي عمل منها إلى أمر</p>
        </div>
      </div>
      <div className={x.two}>
        <section className={x.panel}>
          <div className={s.spread}>
            <button type="button" className={x.icon} onClick={() => move(-1)} aria-label="الشهر السابق">
              <Icon name="chevR" />
            </button>
            <h2>{gDate(start, { month: 'long', year: 'numeric' })}</h2>
            <button type="button" className={x.icon} onClick={() => move(1)} aria-label="الشهر التالي">
              <Icon name="chevL" />
            </button>
          </div>
          <div className={x.cal}>
            {WEEK.map((w) => (
              <span key={w} className={x.weekday}>
                {w}
              </span>
            ))}
            {days.map((d, i) => {
              const n = plans.filter((p) => occurs(p, d)).length;
              return (
                <button
                  type="button"
                  key={d}
                  style={i === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined}
                  className={d === today ? x.today : ''}
                  aria-pressed={d === day}
                  aria-label={`${gDate(d)}، ${n} أعمال مجدولة`}
                  onClick={() => setDay(d)}
                >
                  <span className={s.num}>{i + 1}</span>
                  {n > 0 && <b className={s.num}>{n}</b>}
                </button>
              );
            })}
          </div>
        </section>
        <div className={s.stack}>
          {overdue.length > 0 && (
            <section className={x.panel}>
              <h2>أعمال فات موعدها</h2>
              <ul className={x.planList}>{overdue.map((p) => row(p, true))}</ul>
            </section>
          )}
          <section className={x.panel}>
            <h2>{day === today ? 'اليوم' : gDate(day)}</h2>
            {dayPlans.length === 0 ? <Empty icon="calendar" title="لا أعمال مجدولة في هذا اليوم" /> : <ul className={x.planList}>{dayPlans.map((p) => row(p, false))}</ul>}
          </section>
        </div>
      </div>
    </>
  );
}

/* ───────── شجرة الأصول ───────── */
function Assets({ id, orders, plans, stock, now, go, href, onReport }: { id: string; orders: Order[]; plans: Plan[]; stock: Record<string, number>; now: number; go: Go; href: Href; onReport: (asset: string) => void }) {
  const [closed, setClosed] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const chosen = id ? assetOf(id) : assets[0];
  const match = assets.filter((a) => `${a.name} ${a.code} ${a.zone}`.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (k: string) => setClosed((c) => (c.includes(k) ? c.filter((v) => v !== k) : [...c, k]));
  const history = chosen ? orders.filter((o) => o.asset === chosen.id).sort((a, b) => b.created - a.created) : [];
  const open = history.filter((o) => o.status !== 'done').length;
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>الأصول والمرافق</h1>
          <p>الموقع، ثم المنطقة، ثم الأصل</p>
        </div>
      </div>
      <div className={x.tree2}>
        <nav className={x.panel} aria-label="شجرة الأصول">
          <label className={x.search}>
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الأصل أو رمزه" aria-label="بحث في الأصول" />
          </label>
          {match.length === 0 && (
            <Empty icon="search" title="لا أصل بهذا الاسم" action={<button type="button" className={s.btn} onClick={() => setQ('')}>امسح البحث</button>} />
          )}
          <ul className={x.tree}>
            {sites.map((site) => {
              const inSite = match.filter((a) => a.site === site);
              if (!inSite.length) return null;
              return (
                <li key={site}>
                  <button type="button" className={x.node} aria-expanded={!closed.includes(site)} onClick={() => toggle(site)}>
                    <Icon name={closed.includes(site) ? 'chevL' : 'chevD'} size={16} /> <strong>{site}</strong>
                  </button>
                  {!closed.includes(site) && (
                    <ul>
                      {[...new Set(inSite.map((a) => a.zone))].map((zone) => (
                        <li key={zone}>
                          <span className={x.zone}>{zone}</span>
                          <ul>
                            {inSite.filter((a) => a.zone === zone).map((a) => {
                              const n = orders.filter((o) => o.asset === a.id && o.status !== 'done').length;
                              return (
                                <li key={a.id}>
                                  <Link to={href('assets', a.id)} go={() => go('assets', a.id)} current={a.id === chosen?.id} className={x.leaf}>
                                    <span className={s.grow}>{a.name}</span>
                                    {n > 0 && (
                                      <span className={x.faults}>
                                        <Icon name="alert" size={12} /> <span className={s.num}>{n}</span>
                                      </span>
                                    )}
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
        {!chosen ? (
          <Empty icon="alert" title="هذا الأصل غير موجود" action={<button type="button" className={s.btn} onClick={() => go('assets')}>عد إلى الأصول</button>} />
        ) : (
          <div className={s.stack}>
            <section className={x.panel}>
              <div className={x.head}>
                <div>
                  <h2>{chosen.name}</h2>
                  <p>
                    <span className={s.num}>{chosen.code}</span>، رُكّب عام <span className={s.num}>{chosen.installed}</span>
                  </p>
                </div>
                <button type="button" className={s.btnPrimary} onClick={() => onReport(chosen.id)}>
                  بلّغ عن عطل
                </button>
              </div>
              <p className={`${x.state} ${open ? x.stateBad : ''}`}>
                <Icon name={open ? 'alert' : 'check'} size={18} />
                {open ? `عليه ${arCount(open, 'أمر مفتوح واحد', 'أمران مفتوحان', 'أوامر مفتوحة', 'أمراً مفتوحاً')}` : 'لا أعطال مفتوحة'}
              </p>
              {plans.filter((p) => p.asset === chosen.id).map((p) => (
                <p key={p.id} className={x.who}>
                  <Icon name="refresh" size={14} /> {p.title}: الموعد {gDate(p.next)}
                </p>
              ))}
              <h3>سجل الأوامر</h3>
              {history.length === 0 && <p className={x.none}>لا أوامر سابقة لهذا الأصل.</p>}
              <ul className={x.history}>
                {history.map((o) => (
                  <li key={o.id}>
                    <Link to={href('order', o.id)} go={() => go('order', o.id)} className={s.grow}>
                      <strong>{o.title}</strong>
                      <small>{STATUS[o.status]}</small>
                    </Link>
                    <SlaChip order={o} now={now} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
      <section className={x.panel}>
        <h2>مخزن قطع الغيار</h2>
        <ul className={x.shelf}>
          {parts.map((p) => (
            <li key={p.id} className={stock[p.id] <= p.min ? x.low : ''}>
              <span>{p.name}</span>
              <strong className={s.num}>{stock[p.id]}</strong>
              <small>{stock[p.id] <= p.min ? 'اطلب من المورد' : 'متوفر'}</small>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/* ───────── شاشة الفني ───────── */
function Tech({ orders, now, stock, act, go, href }: { orders: Order[]; now: number; stock: Record<string, number>; act: Actions; go: Go; href: Href }) {
  const [me, setMe] = useState('t1');
  const [openId, setOpen] = useState('');
  const mine = orders.filter((o) => o.tech === me && o.status !== 'done').sort((a, b) => dueAt(a) - dueAt(b));
  const doneCount = orders.filter((o) => o.tech === me && o.status === 'done').length;
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>شاشة الفني</h1>
          <p>ما يراه الفني على هاتفه في الموقع</p>
        </div>
        <label className={s.field}>
          <span>الفني</span>
          <select className={s.input} value={me} onChange={(e) => { setMe(e.target.value); setOpen(''); }}>
            {techs.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={x.phone}>
        <div className={x.phoneHead}>
          <strong>{techName(me)}</strong>
          <small>
            {mine.length === 0 ? 'لا مهام مفتوحة' : arCount(mine.length, 'مهمة واحدة مفتوحة', 'مهمتان مفتوحتان', 'مهام مفتوحة', 'مهمة مفتوحة')}، <span className={s.num}>{doneCount}</span> منجزة
          </small>
        </div>
        {mine.length === 0 && <Empty icon="check" title="لا مهام مفتوحة" hint="أسند أمراً إلى هذا الفني من لوحة الأوامر." />}
        {mine.map((o) => {
          const a = assetOf(o.asset);
          return (
            <article key={o.id} className={x.job}>
              <SlaChip order={o} now={now} big />
              <h2>{o.title}</h2>
              <p>
                <Icon name="pin" size={14} /> {a?.site}، {a?.zone}
              </p>
              {o.status === 'assigned' ? (
                <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={() => { act.start(o.id); setOpen(o.id); }}>
                  <Icon name="play" size={16} /> وصلت، أبدأ العمل
                </button>
              ) : (
                <button type="button" className={`${s.btn} ${x.wide}`} aria-expanded={openId === o.id} onClick={() => setOpen(openId === o.id ? '' : o.id)}>
                  {openId === o.id ? 'أخفِ القطع والتقرير' : 'القطع والتقرير'}
                </button>
              )}
              {openId === o.id && o.status === 'progress' && (
                <div className={s.stack}>
                  <PartsBox order={o} stock={stock} act={act} />
                  <FinishForm onFinish={(r) => act.finish(o.id, r)} />
                </div>
              )}
              <Link to={href('order', o.id)} go={() => go('order', o.id)} className={x.back}>
                تفاصيل الأمر <span className={s.num}>{o.id}</span>
              </Link>
            </article>
          );
        })}
      </div>
    </>
  );
}

/* ───────── التطبيق ───────── */
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'orders', label: 'الأوامر', icon: 'wrench' },
  { id: 'plan', label: 'الوقائية', icon: 'calendar' },
  { id: 'assets', label: 'الأصول', icon: 'layers' },
  { id: 'tech', label: 'الفني', icon: 'phone' },
];
const titles: Record<Page, string> = { orders: 'أوامر العمل', order: 'أمر عمل', plan: 'الصيانة الوقائية', assets: 'الأصول', tech: 'شاشة الفني' };

export default function Siyana() {
  const { page, param, go, href } = useRoute('siyana', pages, pages[0]);
  const [orders, setOrders] = usePersisted<Order[]>('siyana:orders', seedOrders);
  const [plans, setPlans] = usePersisted<Plan[]>('siyana:plans', seedPlans);
  const [live, setLive] = useState(true);
  const [form, setForm] = useState<string | null>(null);
  const [confirm, setConfirm] = useState('');
  const [toast, show] = useToast();
  const now = useNow(live);
  useTitle(`${titles[page]} — صيانة`);

  const stock: Record<string, number> = Object.fromEntries(parts.map((p) => [p.id, p.base - orders.reduce((n, o) => n + (o.used[p.id] ?? 0), 0)]));
  const patch = (id: string, f: (o: Order) => Order) => setOrders((list) => list.map((o) => (o.id === id ? f(o) : o)));
  const act: Actions = {
    assign: (id, tech) => {
      if (!tech) return;
      patch(id, (o) => ({ ...o, tech, status: 'assigned' }));
      show(`أُسند ${id} إلى ${techName(tech)}`);
    },
    start: (id) => {
      patch(id, (o) => ({ ...o, status: 'progress' }));
      show(`بدأ تنفيذ ${id}`);
    },
    finish: (id, report) => {
      patch(id, (o) => ({ ...o, status: 'done', done: Date.now(), report }));
      show(`أُنجز ${id}`);
    },
    part: (id, part, delta) => {
      if (delta > 0 && stock[part] <= 0) {
        show('نفدت هذه القطعة من المخزن', 'err');
        return;
      }
      patch(id, (o) => {
        const used = { ...o.used, [part]: (o.used[part] ?? 0) + delta };
        if (used[part] <= 0) delete used[part];
        return { ...o, used };
      });
    },
  };
  const create = (data: { title: string; asset: string; priority: Priority; note: string }) => {
    const n = Math.max(1000, ...orders.map((o) => Number(o.id.slice(3)) || 0)) + 1;
    const id = `WO-${n}`;
    setOrders((list) => [...list, { ...data, id, status: 'new', tech: '', created: Date.now(), done: null, report: '', used: {} }]);
    setForm(null);
    show(`أُرسل الطلب ${id}`);
    go('order', id);
  };
  const generate = (p: Plan) => {
    let next = addDays(p.next, p.every);
    while (next <= todayIso()) next = addDays(next, p.every);
    setPlans((list) => list.map((v) => (v.id === p.id ? { ...v, next } : v)));
    create({ title: p.title, asset: p.asset, priority: 'normal', note: `عمل وقائي مجدول (${uid().toUpperCase()}). الموعد التالي ${gDate(next)}.` });
  };
  const remove = () => {
    setOrders((list) => list.filter((o) => o.id !== confirm));
    show(`أُلغي الطلب ${confirm}`);
    setConfirm('');
    go('orders');
  };

  const order = orders.find((o) => o.id === param);
  const section: Page = page === 'order' ? 'orders' : page;

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>
          <Icon name="wrench" size={22} /> صيانة
        </span>
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={section === n.id}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <button type="button" className={x.live} aria-pressed={!live} onClick={() => setLive(!live)}>
          <Icon name={live ? 'pause' : 'play'} size={16} />
          <span>{live ? 'أوقف العدّاد' : 'العدّاد متوقف'}</span>
        </button>
      </header>
      <main className={x.main} key={page}>
        {page === 'orders' && <Board orders={orders} now={now} go={go} href={href} onNew={() => setForm('')} onAssign={act.assign} />}
        {page === 'order' &&
          (order ? (
            <Detail key={order.id} order={order} now={now} stock={stock} act={act} go={go} href={href} onDelete={() => setConfirm(order.id)} />
          ) : (
            <Empty icon="search" title="هذا الأمر غير موجود" action={<button type="button" className={s.btn} onClick={() => go('orders')}>عد إلى الأوامر</button>} />
          ))}
        {page === 'plan' && <Calendar plans={plans} onGenerate={generate} />}
        {page === 'assets' && <Assets id={param} orders={orders} plans={plans} stock={stock} now={now} go={go} href={href} onReport={setForm} />}
        {page === 'tech' && <Tech orders={orders} now={now} stock={stock} act={act} go={go} href={href} />}
      </main>
      {form !== null && <NewOrder asset={form} onClose={() => setForm(null)} onSave={create} />}
      {confirm && (
        <Dialog title={`إلغاء الطلب ${confirm}؟`} onClose={() => setConfirm('')}>
          <p>سيُحذف الطلب من اللوحة ولا يمكن استرجاعه.</p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={remove}>
              نعم، ألغِه
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirm('')}>
              أبقِه
            </button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
