import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { createContext, useContext, useEffect, useState, type FormEvent } from 'react';
import { arCount, Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './siyana.module.css';

const pages = ['orders', 'order', 'plan', 'assets', 'tech'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── البيانات الثابتة ───────── */
type Status = 'new' | 'assigned' | 'progress' | 'done';
type Priority = 'urgent' | 'high' | 'normal';
const STATUS: Record<Status, string> = { new: 'جديد', assigned: 'مسند', progress: 'قيد التنفيذ', done: 'منجز' };
const STATUSES = Object.keys(STATUS) as Status[];
const PRIORITY: Record<Priority, { label: string; hours: number }> = {
  urgent: { label: 'عاجل', hours: 4 },
  high: { label: 'مرتفع', hours: 24 },
  normal: { label: 'عادي', hours: 72 },
};
const PRIORITIES = Object.keys(PRIORITY) as Priority[];

interface Tech {
  id: string;
  name: string;
  trade: string;
  phone: string;
}
interface Asset {
  id: string;
  name: string;
  code: string;
  site: string;
  zone: string;
  installed?: number;
}
interface Part {
  id: string;
  name: string;
  min: number;
  qty: number;
}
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
  plan?: string;
  cancelled?: boolean;
}
interface Plan {
  id: string;
  asset: string;
  title: string;
  every: number;
  next: string;
}
interface Db {
  orders: Order[];
  plans: Plan[];
  assets: Asset[];
  techs: Tech[];
  parts: Part[];
  day: string;
  touched: boolean;
}

const H = 3_600_000;
const orderId = (n: number) => `WO-${String(new Date().getFullYear() % 100).padStart(2, '0')}-${String(n).padStart(4, '0')}`;

function seed(): Db {
  const now = Date.now();
  const t = todayIso();
  const make = (n: number, title: string, asset: string, priority: Priority, status: Status, tech: string, ago: number, note: string, extra: Partial<Order> = {}): Order => ({
    id: orderId(n),
    title,
    asset,
    priority,
    status,
    tech,
    created: now - ago * H,
    done: null,
    report: '',
    note,
    used: {},
    ...extra,
  });
  const plan = (id: string, asset: string, title: string, every: number, off: number): Plan => ({ id, asset, title, every, next: addDays(t, off) });
  return {
    day: t,
    touched: false,
    techs: [
      { id: 't1', name: 'فهد العتيبي', trade: 'تكييف وتبريد', phone: '0501234718' },
      { id: 't2', name: 'ماجد الدوسري', trade: 'كهرباء', phone: '0557719204' },
      { id: 't3', name: 'سعيد القحطاني', trade: 'سباكة ومضخات', phone: '0543308861' },
      { id: 't4', name: 'ناصر الشهري', trade: 'مصاعد وأبواب', phone: '0569920137' },
      { id: 't5', name: 'محمد أشرف خان', trade: 'تكييف وتبريد', phone: '' },
    ],
    assets: [
      { id: 'chl-1', name: 'شلر 1 (120 طن)', code: 'RWH-RF-CH01', site: 'برج الواحة، الرياض', zone: 'السطح', installed: 2019 },
      { id: 'ahu-3', name: 'وحدة مناولة الهواء 3', code: 'RWH-L3-AH03', site: 'برج الواحة، الرياض', zone: 'الدور 3', installed: 2020 },
      { id: 'lift-a', name: 'المصعد أ', code: 'RWH-LB-LF01', site: 'برج الواحة، الرياض', zone: 'بهو المدخل', installed: 2018 },
      { id: 'pmp-2', name: 'مضخة التغذية 2', code: 'RWH-B1-PU02', site: 'برج الواحة، الرياض', zone: 'القبو', installed: 2021 },
      { id: 'gen-1', name: 'المولد الاحتياطي', code: 'NKJ-ER-GN01', site: 'مجمع النخيل، جدة', zone: 'غرفة الكهرباء', installed: 2017 },
      { id: 'mdb-1', name: 'طبلون التوزيع الرئيسي', code: 'NKJ-ER-DB01', site: 'مجمع النخيل، جدة', zone: 'غرفة الكهرباء', installed: 2017 },
      { id: 'gate-1', name: 'بوابة المواقف', code: 'NKJ-PK-GT01', site: 'مجمع النخيل، جدة', zone: 'المواقف', installed: 2022 },
      { id: 'tank-1', name: 'خزان المياه العلوي', code: 'NKJ-RF-TK01', site: 'مجمع النخيل، جدة', zone: 'السطح', installed: 2017 },
    ],
    parts: [
      { id: 'p1', name: 'فلتر هواء 60×60', min: 8, qty: 17 },
      { id: 'p2', name: 'سير مروحة B-52', min: 4, qty: 3 },
      { id: 'p3', name: 'قاطع 63A', min: 3, qty: 0 },
      { id: 'p4', name: 'طقم حشوات مضخة', min: 3, qty: 5 },
      { id: 'p5', name: 'أسطوانة فريون R410A', min: 2, qty: 6 },
      { id: 'p6', name: 'حساس باب مصعد', min: 2, qty: 4 },
    ],
    orders: [
      make(371, 'لمبات ممر الدور 3 طافية', 'mdb-1', 'normal', 'done', 't2', 611, 'ثلاث لمبات جنب المصلى', { done: now - 566 * H, report: 'بدلت اللمبات ومحول واحد محروق.' }),
      make(377, 'باب المصعد يفتح ويقفل أكثر من مرة', 'lift-a', 'high', 'done', 't4', 498, '', { done: now - 469 * H, report: 'نظفت مجرى الباب وغيرت حساس الحافة.', used: { p6: 1 } }),
      make(384, 'ضعف ضغط الماء في الأدوار العليا', 'pmp-2', 'high', 'done', 't3', 371, 'الشكوى من الدور 10 وفوق، الصبح فقط', { done: now - 358 * H, report: 'ضبطت مفتاح الضغط ونظفت المصفاة.' }),
      make(389, 'ريموت البوابة ما يستجيب', 'gate-1', 'normal', 'done', 't4', 286, 'اثنين من السكان', { done: now - 190 * H, report: 'برمجت الريموتين من جديد وبدلت بطارية المستقبل.' }),
      make(393, 'تنقيط من فتحة التكييف فوق الاستقبال', 'ahu-3', 'high', 'done', 't5', 219, 'على مكتب الموظفة مباشرة', { done: now - 207 * H, report: 'كان مجرى التصريف مسدود، سلكته وصببت ماء للتجربة.' }),
      make(404, 'عوامة الخزان معلقة والماء يطفح', 'tank-1', 'urgent', 'done', 't3', 53, 'الماء نازل على السطح من الفجر', { done: now - 47.5 * H, report: 'غيرت العوامة. يحتاج عزل السطح مراجعة لاحقاً.' }),
      make(398, 'تغيير سيور وحدة المناولة', 'ahu-3', 'normal', 'done', 't1', 190, 'السير مقطوع من الطرف، صوت صفير من غرفة الهواء', { done: now - 175 * H, report: 'غيرت السيرين وضبطت الشد، الأمبير طبيعي.', used: { p2: 2, p1: 2 } }),
      make(402, 'المولد لا يبدأ تلقائياً', 'gen-1', 'high', 'done', 't2', 75, 'انقطعت الكهرباء الفجر وما اشتغل المولد إلا يدوي', { done: now - 60 * H, report: 'غيرت القاطع 63A وجربت التشغيل الأوتوماتيك مرتين، اشتغل خلال 8 ثواني.', used: { p3: 1 } }),
      make(407, 'رجّة في ضاغط الشلر رقم 2 مع صوت عالي عند الإقلاع', 'chl-1', 'normal', 'assigned', 't5', 40, 'الحارس يقول الصوت يوصل للدور 12 وقت التشغيل'),
      make(409, 'البوابة لا تغلق بالكامل', 'gate-1', 'high', 'new', '', 29, 'تقف على ارتفاع نص متر، السكان يقفلونها باليد'),
      make(411, 'تسرب ماء من المضخة', 'pmp-2', 'high', 'assigned', 't3', 26, 'موية تحت المضخة 2 في القبو، حطينا سطل مؤقت'),
      make(412, 'فصل متكرر في قاطع الإنارة', 'mdb-1', 'high', 'progress', 't2', 9, 'يفصل كل ما شغلوا إنارة المواقف'),
      make(415, 'ارتفاع حرارة الدور 3', 'ahu-3', 'urgent', 'progress', 't1', 3.2, 'اتصل أبو تركي من مكتب 304، الحرارة 29 والمكيف يشتغل', { used: { p1: 4 } }),
      make(416, 'المصعد يتوقف بين الأدوار', 'lift-a', 'urgent', 'new', '', 2.4, 'علق بين 2 و3 مرتين من الصبح، ما فيه أحد داخله'),
      make(419, 'فحص مؤشر مستوى الخزان', 'tank-1', 'normal', 'new', '', 1, ''),
    ],
    plans: [
      plan('m1', 'chl-1', 'تنظيف مكثف الشلر', 30, 2),
      plan('m2', 'ahu-3', 'استبدال فلاتر الهواء', 14, -1),
      plan('m3', 'lift-a', 'فحص دوري للمصعد', 30, 6),
      plan('m4', 'gen-1', 'تشغيل تجريبي للمولد', 7, 0),
      plan('m5', 'pmp-2', 'تشحيم المضخة', 21, 11),
      plan('m6', 'tank-1', 'تعقيم الخزان', 90, 17),
      plan('m7', 'mdb-1', 'تصوير حراري للطبلون', 60, 9),
    ],
  };
}

const DbContext = createContext<Db | null>(null);
function useDb() {
  const db = useContext(DbContext)!;
  return {
    ...db,
    assetOf: (id: string) => db.assets.find((a) => a.id === id),
    techName: (id: string) => db.techs.find((v) => v.id === id)?.name ?? 'بلا فني',
    partName: (id: string) => db.parts.find((p) => p.id === id)?.name ?? id,
  };
}
const isOpen = (o: Order) => o.status !== 'done' && !o.cancelled;

/* ───────── المهلة ───────── */
const dueAt = (o: Order) => o.created + PRIORITY[o.priority].hours * H;

function span(ms: number) {
  const total = Math.floor(Math.abs(ms) / 60_000);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h} س ${m} د` : `${m} د`;
}

function sla(o: Order, now: number) {
  const total = PRIORITY[o.priority].hours * H;
  const left = dueAt(o) - (o.done ?? now);
  const soon = left <= total * 0.35;
  if (o.done) return { tone: left >= 0 ? 'met' : 'late', label: 'أُنجز خلال', time: span(o.done - o.created) } as const;
  if (left < 0) return { tone: 'late', label: 'متأخر', time: span(left) } as const;
  return { tone: soon ? 'soon' : 'safe', label: soon ? 'يوشك' : 'متبقي', time: span(left) } as const;
}

function SlaChip({ order, now }: { order: Order; now: number }) {
  const v = sla(order, now);
  return (
    <span className={`${x.sla} ${x[v.tone]}`}>
      {v.label} <b>{v.time}</b>
    </span>
  );
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/* ───────── بطاقة فحص الأصل ───────── */
const dayOf = (ms: number) => gDate(new Date(ms).toLocaleDateString('en-CA'));

function AssetTag({ asset, orders, plans }: { asset: Asset; orders: Order[]; plans: Plan[] }) {
  const own = orders.filter((o) => o.asset === asset.id && !o.cancelled);
  const open = own.filter(isOpen).length;
  const last = Math.max(0, ...own.map((o) => o.done ?? 0));
  const next = plans
    .filter((p) => p.asset === asset.id)
    .map((p) => p.next)
    .sort()[0];
  return (
    <aside className={`${x.assetTag} ${open ? x.tagOpen : ''}`} aria-label={`بطاقة فحص ${asset.name}`}>
      <span className={x.hole} aria-hidden="true" />
      <p className={x.tagCode} dir="ltr">
        {asset.code}
      </p>
      <p>
        {asset.site}، {asset.zone}
      </p>
      <dl>
        <dt>آخر أمر منجز</dt>
        <dd>{last ? dayOf(last) : 'غير مسجل'}</dd>
        <dt>الوقائية القادمة</dt>
        <dd>{next ? gDate(next) : 'غير مسجل'}</dd>
      </dl>
      <p className={x.tagState}>{open ? arCount(open, 'عليه أمر مفتوح واحد', 'عليه أمران مفتوحان', 'أوامر مفتوحة', 'أمراً مفتوحاً') : 'لا أوامر مفتوحة'}</p>
    </aside>
  );
}

/* ───────── نموذج طلب جديد ───────── */
type Draft = { title: string; asset: string; priority: Priority; note: string };
function NewOrder({ asset, order, onClose, onSave }: { asset: string; order?: Order; onClose: () => void; onSave: (d: Draft) => void }) {
  const { assets } = useDb();
  const [title, setTitle] = useState(order?.title ?? '');
  const [note, setNote] = useState(order?.note ?? '');
  const [assetId, setAsset] = useState(asset);
  const [priority, setPriority] = useState<Priority>(order?.priority ?? 'high');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const titleErr = title.trim().length < 6 ? 'اكتب عنواناً من 6 أحرف على الأقل' : '';
  const assetErr = assetId ? '' : 'اختر الأصل';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (titleErr || assetErr) return;
    run(() => onSave({ title: title.trim(), asset: assetId, priority, note: note.trim() }));
  };
  return (
    <Dialog title={order ? `تعديل ${order.id}` : 'بلاغ صيانة جديد'} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>وصف العطل</span>
          <input className={x.input} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={tried && !!titleErr} />
          {tried && titleErr && <em className={x.error}>{titleErr}</em>}
        </label>
        <label className={x.field}>
          <span>الأصل</span>
          <select className={x.input} value={assetId} onChange={(e) => setAsset(e.target.value)} aria-invalid={tried && !!assetErr}>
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
                <span className={x.num}>{PRIORITY[p].hours}</span> ساعة
              </small>
            </button>
          ))}
        </fieldset>
        <label className={x.field}>
          <span>تفاصيل (اختياري)</span>
          <textarea className={`${x.input} ${x.area}`} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className={x.row}>
          <button type="submit" className={x.btnPrimary} disabled={pending}>
            {pending ? 'جارٍ الحفظ…' : order ? 'احفظ' : 'أرسل البلاغ'}
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── لوحة الأوامر ───────── */
function Board({ orders, now, go, href, onNew, onAssign, onImport }: { orders: Order[]; now: number; go: Go; href: Href; onNew: () => void; onImport: () => void; onAssign: (id: string, tech: string) => void }) {
  const { assetOf, techName, techs, assets, partName } = useDb();
  const [q, setQ] = useState('');
  const [pr, setPr] = useState<Priority | 'all'>('all');
  const [col, setCol] = useState<Status | 'all'>('all');
  const shown = orders.filter((o) => !o.cancelled && (pr === 'all' || o.priority === pr) && `${o.id} ${o.title} ${assetOf(o.asset)?.name} ${techName(o.tech)}`.toLowerCase().includes(q.trim().toLowerCase()));
  const exportCsv = () => {
    const when = (ms: number) => new Date(ms).toLocaleString('en-GB');
    const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [
      ['الرقم', 'الأصل', 'الموقع', 'الأولوية', 'الحالة', 'الفني', 'فُتح', 'الاستحقاق', 'أُقفل', 'ساعات التأخير', 'القطع', 'التقرير'],
      ...shown.map((o) => [
        o.id,
        assetOf(o.asset)?.name ?? '',
        assetOf(o.asset)?.site ?? '',
        PRIORITY[o.priority].label,
        STATUS[o.status],
        o.tech ? techName(o.tech) : '',
        when(o.created),
        when(dueAt(o)),
        o.done ? when(o.done) : '',
        (Math.max(0, (o.done ?? now) - dueAt(o)) / H).toFixed(1),
        Object.entries(o.used).map(([id, n]) => `${partName(id)} × ${n}`).join('، '),
        o.report,
      ]),
    ];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `work-orders-${todayIso()}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const rows = shown
    .filter((o) => col === 'all' || o.status === col)
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (a.status === 'done' ? (b.done ?? 0) - (a.done ?? 0) : dueAt(a) - dueAt(b)));
  const openRows = rows.filter(isOpen);
  const lateRows = openRows.filter((o) => dueAt(o) < now).length;
  if (assets.length === 0) return <Empty icon="layers" title="أضف أصولك أولاً" action={<button type="button" className={x.btn} onClick={onImport}>استورد الأصول والفنيين</button>} />;
  return (
    <>
      <div className={x.head}>
        <h1>أوامر العمل</h1>
        <button type="button" className={x.btnPrimary} onClick={onNew}>
          <Icon name="plus" size={16} /> بلاغ جديد
        </button>
      </div>

      <div className={x.filters}>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث برقم الأمر أو الأصل أو الفني" aria-label="بحث في الأوامر" />
        </label>
        <select className={`${x.input} ${x.auto}`} value={pr} onChange={(e) => setPr(e.target.value as Priority | 'all')} aria-label="تصفية بالأولوية">
          <option value="all">كل الأولويات</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY[p].label}
            </option>
          ))}
        </select>
        <button type="button" className={x.textLink} onClick={exportCsv} disabled={shown.length === 0}>
          تصدير CSV
        </button>
      </div>

      {shown.length === 0 ? (
        <Empty
          icon="search"
          title={orders.some((o) => !o.cancelled) ? 'لا أوامر تطابق البحث' : 'لا أوامر بعد'}
          action={
            orders.some((o) => !o.cancelled) ? (
              <button type="button" className={x.btn} onClick={() => { setQ(''); setPr('all'); }}>
                امسح البحث والتصفية
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className={x.tabs} role="group" aria-label="حالة الأوامر">
            {(['all', ...STATUSES] as const).map((st) => (
              <button type="button" key={st} aria-pressed={col === st} onClick={() => setCol(st)}>
                {st === 'all' ? 'الكل' : STATUS[st]} <span className={x.num}>{st === 'all' ? shown.length : shown.filter((o) => o.status === st).length}</span>
              </button>
            ))}
          </div>
          <div className={x.scroll}>
            <table className={`${x.table} ${x.register}`}>
              <thead>
                <tr>
                  {['رقم الأمر', 'العطل', 'الأصل والموقع', 'الأولوية', 'الفني', 'الحالة', 'المهلة'].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className={x.none}>
                      لا أوامر في هذه الحالة
                    </td>
                  </tr>
                )}
                {rows.map((o) => {
                  const a = assetOf(o.asset);
                  return (
                    <tr key={o.id}>
                      <td className={x.num}>{o.id}</td>
                      <td className={x.titleCell}>
                        <Link to={href('order', o.id)} go={() => go('order', o.id)}>
                          {o.title}
                        </Link>
                      </td>
                      <td>
                        {a?.name}
                        <small>{a?.site}</small>
                      </td>
                      <td className={o.priority === 'urgent' ? x.urgent : undefined}>{PRIORITY[o.priority].label}</td>
                      <td>
                        {o.status === 'new' ? (
                          <select className={x.input} value="" onChange={(e) => onAssign(o.id, e.target.value)} aria-label={`أسند الأمر ${o.id} إلى فني`}>
                            <option value="">أسند إلى فني…</option>
                            {techs.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}، {t.trade}
                              </option>
                            ))}
                          </select>
                        ) : (
                          techName(o.tech)
                        )}
                      </td>
                      <td>{STATUS[o.status]}</td>
                      <td>
                        <SlaChip order={o} now={now} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={7}>
                    المفتوح: <span className={x.num}>{openRows.length}</span>، المتأخر: <span className={`${x.num} ${lateRows ? x.late : ''}`}>{lateRows}</span>
                  </td>
                </tr>
              </tfoot>
            </table>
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
  cancel: (id: string, cancelled: boolean) => void;
}

function PartsBox({ order, act }: { order: Order; act: Actions }) {
  const { parts, partName } = useDb();
  const stock: Record<string, number> = Object.fromEntries(parts.map((p) => [p.id, p.qty]));
  const [pick, setPick] = useState('');
  const locked = order.status === 'done' || !!order.cancelled || !order.tech;
  const used = Object.entries(order.used);
  return (
    <section className={x.panel}>
      <h2>قطع الغيار المصروفة</h2>
      {used.length === 0 && <p className={x.none}>{!order.tech && isOpen(order) ? 'أسند الأمر قبل صرف القطع' : 'لا قطع مصروفة'}</p>}
      <ul className={x.used}>
        {used.map(([id, qty]) => (
          <li key={id}>
            <span className={x.grow}>{partName(id)}</span>
            {!locked && (
              <button type="button" className={x.icon} onClick={() => act.part(order.id, id, -1)} aria-label={`أعد قطعة ${partName(id)} إلى المخزن`}>
                <Icon name="minus" size={16} />
              </button>
            )}
            <b className={x.num}>{qty}</b>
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
          <select className={x.input} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="قطعة من المخزن">
            <option value="">اختر قطعة من المخزن</option>
            {parts.map((p) => (
              <option key={p.id} value={p.id} disabled={stock[p.id] <= 0}>
                {p.name} (المتاح {stock[p.id]})
              </option>
            ))}
          </select>
          <button type="button" className={x.btn} disabled={!pick} onClick={() => { act.part(order.id, pick, 1); setPick(''); }}>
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
      className={x.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!bad) run(() => onFinish(report.trim()));
      }}
    >
      <label className={x.field}>
        <span>تقرير الإنجاز</span>
        <textarea className={`${x.input} ${x.area}`} value={report} onChange={(e) => setReport(e.target.value)} placeholder="ماذا أصلحت؟ وكيف تحققت؟" aria-invalid={tried && bad} />
        {tried && bad && <em className={x.error}>اكتب 10 أحرف على الأقل</em>}
      </label>
      <button type="submit" className={x.btnPrimary} disabled={pending}>
        <Icon name="check" size={18} /> {pending ? 'جارٍ الإقفال…' : 'أقفل'}
      </button>
    </form>
  );
}

function SendTech({ order, onCopied }: { order: Order; onCopied: (ok: boolean) => void }) {
  const { assetOf, techs } = useDb();
  const tech = techs.find((v) => v.id === order.tech);
  if (!tech) return null;
  const a = assetOf(order.asset);
  const due = new Date(dueAt(order));
  const text = [
    `أمر عمل ${order.id}`,
    `العطل: ${order.title}`,
    `الموقع: ${a?.site ?? ''}`,
    `الدور/المكان: ${a?.zone ?? ''}`,
    `الأولوية: ${PRIORITY[order.priority].label}`,
    `الاستحقاق: ${gDate(due.toLocaleDateString('en-CA'))}، ${timeLabel(due.getHours() * 60 + due.getMinutes())}`,
  ].join('\n');
  if (tech.phone)
    return (
      <a className={`${x.btn} ${x.send}`} href={`https://wa.me/966${tech.phone.slice(1)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
        <Icon name="phone" size={16} /> أرسل للفني واتساب
      </a>
    );
  return (
    <button type="button" className={x.btn} onClick={() => navigator.clipboard?.writeText(text).then(() => onCopied(true), () => onCopied(false))}>
      انسخ النص
    </button>
  );
}

function Detail({ orders, plans, order, now, act, go, href, onDelete, onEdit, onCopied }: { orders: Order[]; plans: Plan[]; order: Order; now: number; act: Actions; go: Go; href: Href; onDelete: () => void; onEdit: () => void; onCopied: (ok: boolean) => void }) {
  const { assetOf, techName, techs } = useDb();
  const a = assetOf(order.asset);
  const step = STATUSES.indexOf(order.status);
  const due = new Date(dueAt(order));
  const [pick, setPick] = useState('');
  const stamp = (ms: number) => {
    const d = new Date(ms);
    return `${dayOf(ms)}، ${timeLabel(d.getHours() * 60 + d.getMinutes())}`;
  };
  return (
    <>
      <Link to={href('orders')} go={() => go('orders')} className={x.back}>
        <Icon name="arrowR" size={16} /> كل الأوامر
      </Link>
      <div className={x.head}>
        <div>
          <h1>{order.title}</h1>
          <p>
            <span className={x.num}>{order.id}</span>، أولوية {PRIORITY[order.priority].label}
          </p>
        </div>
        {order.cancelled ? <span className={x.cancelled}>ملغي</span> : <SlaChip order={order} now={now} />}
      </div>
      <ol className={x.steps} aria-label="مراحل الأمر">
        {STATUSES.map((st, i) => (
          <li key={st} className={i <= step ? x.reached : ''} aria-current={i === step ? 'step' : undefined}>
            <span>{STATUS[st]}</span>
            {st === 'new' && <small>{stamp(order.created)}</small>}
            {st === 'done' && order.done && <small>{stamp(order.done)}</small>}
          </li>
        ))}
      </ol>
      <div className={x.two}>
        <div className={x.stack}>
          <section className={x.panel}>
            <h2>بيانات البلاغ</h2>
            {order.note && <p>{order.note}</p>}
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
                <dt>موعد الاستحقاق</dt>
                <dd>
                  {gDate(due.toLocaleDateString('en-CA'))}، {timeLabel(due.getHours() * 60 + due.getMinutes())}
                </dd>
              </div>
              <div>
                <dt>الفني</dt>
                <dd>{techName(order.tech)}</dd>
              </div>
            </dl>
            {isOpen(order) && (
              <div className={x.row}>
                <button type="button" className={x.btn} onClick={onEdit}>
                  عدّل
                </button>
                <button type="button" className={x.btnDanger} onClick={onDelete}>
                  <Icon name="trash" size={16} /> ألغِ الأمر
                </button>
              </div>
            )}
          </section>
          <section className={x.panel}>
            <h2>الخطوة التالية</h2>
            {order.cancelled && (
              <button type="button" className={x.btn} onClick={() => act.cancel(order.id, false)}>
                استعد الأمر
              </button>
            )}
            {!order.cancelled && order.status === 'new' && techs.length === 0 && <p className={x.none}>لا فنيين بعد</p>}
            {!order.cancelled && order.status === 'new' && (
              <div className={x.techPick}>
                <select className={x.input} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="الفني">
                  <option value="">اختر الفني</option>
                  {techs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}، {t.trade}
                    </option>
                  ))}
                </select>
                <button type="button" className={x.btnPrimary} disabled={!pick} onClick={() => act.assign(order.id, pick)}>
                  أسند
                </button>
              </div>
            )}
            {!order.cancelled && order.status === 'assigned' && (
              <>
                <p>
                  الأمر عند <strong>{techName(order.tech)}</strong> ولم يبدأ.
                </p>
                <button type="button" className={x.btnPrimary} onClick={() => act.start(order.id)}>
                  <Icon name="play" size={16} /> ابدأ
                </button>
              </>
            )}
            {!order.cancelled && order.status === 'progress' && <FinishForm onFinish={(r) => act.finish(order.id, r)} />}
            {isOpen(order) && order.tech && (
              <>
                <label className={x.field}>
                  <span>أعد الإسناد</span>
                  <select className={x.input} value={order.tech} onChange={(e) => act.assign(order.id, e.target.value)}>
                    {techs.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}، {v.trade}
                      </option>
                    ))}
                  </select>
                </label>
                <SendTech order={order} onCopied={onCopied} />
              </>
            )}
            {order.status === 'done' && (
              <p className={x.report}>
                <strong>{techName(order.tech)}:</strong> {order.report}
              </p>
            )}
          </section>
          <PartsBox order={order} act={act} />
        </div>
        {a && <AssetTag asset={a} orders={orders} plans={plans} />}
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

function PlanForm({ plan, onClose, onSave }: { plan?: Plan; onClose: () => void; onSave: (p: Plan) => void }) {
  const { assets } = useDb();
  const [title, setTitle] = useState(plan?.title ?? '');
  const [asset, setAsset] = useState(plan?.asset ?? assets[0]?.id ?? '');
  const [every, setEvery] = useState(String(plan?.every ?? 30));
  const [next, setNext] = useState(plan?.next ?? todayIso());
  const [tried, setTried] = useState(false);
  const bad = !title.trim() || !asset || !(Number(every) >= 1 && Number.isInteger(Number(every))) || !next;
  return (
    <Dialog title={plan ? 'تعديل خطة' : 'خطة جديدة'} onClose={onClose}>
      <form
        className={x.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!bad) onSave({ id: plan?.id ?? uid(), title: title.trim(), asset, every: Number(every), next });
        }}
      >
        <label className={x.field}>
          <span>العمل</span>
          <input className={x.input} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>الأصل</span>
          <select className={x.input} value={asset} onChange={(e) => setAsset(e.target.value)}>
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.site})
              </option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>كل كم يوم</span>
          <input className={x.input} type="number" min={1} value={every} onChange={(e) => setEvery(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>الموعد القادم</span>
          <input className={x.input} type="date" value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        {tried && bad && <em className={x.error}>أكمل العمل والأصل والمدة والموعد</em>}
        <button type="submit" className={x.btnPrimary}>
          احفظ
        </button>
      </form>
    </Dialog>
  );
}

function Calendar({ plans, orders, onGenerate, onSave, onImport, go, href }: { plans: Plan[]; onImport: () => void; orders: Order[]; onGenerate: (p: Plan) => void; onSave: (p: Plan) => void; go: Go; href: Href }) {
  const { assetOf, assets } = useDb();
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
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
  const generated = (p: Plan) => orders.find((o) => o.plan === p.id && isOpen(o));
  const everyLabel = (n: number) => `كل ${arCount(n, 'يوم', 'يومين', 'أيام', 'يوماً')}`;
  const actions = (p: Plan) => {
    const open = generated(p);
    return (
      <>
        <button type="button" className={x.btn} onClick={() => setEditing(p)}>
          عدّل
        </button>
        {open ? (
          <Link to={href('order', open.id)} go={() => go('order', open.id)} className={x.textLink}>
            {open.id}
          </Link>
        ) : (
          <button type="button" className={x.btn} disabled={p.next > today} onClick={() => onGenerate(p)}>
            {p.next > today ? `يحين ${gDate(p.next)}` : 'أنشئ أمر عمل'}
          </button>
        )}
      </>
    );
  };
  if (assets.length === 0) return <Empty icon="layers" title="أضف أصولك أولاً" action={<button type="button" className={x.btn} onClick={onImport}>استورد الأصول والفنيين</button>} />;
  return (
    <>
      <div className={x.head}>
        <h1>الصيانة الوقائية</h1>
        <button type="button" className={x.btnPrimary} onClick={() => setEditing('new')}>
          <Icon name="plus" size={16} /> خطة جديدة
        </button>
      </div>
      {editing && (
        <PlanForm
          plan={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={(p) => {
            onSave(p);
            setEditing(null);
          }}
        />
      )}
      {overdue.length > 0 && (
        <section className={x.panel}>
          <h2>أعمال فات موعدها</h2>
          <div className={x.scroll}>
            <table className={`${x.table} ${x.entries}`}>
              <thead>
                <tr>
                  <th scope="col">العمل</th>
                  <th scope="col">الأصل</th>
                  <th scope="col">الموعد الفائت</th>
                  <th scope="col">الإجراء</th>
                </tr>
              </thead>
              <tbody>
                {overdue.map((p) => (
                  <tr key={p.id}>
                    <td className={x.titleCell}>
                      {p.title}
                      <small>{everyLabel(p.every)}</small>
                    </td>
                    <td>{assetOf(p.asset)?.name}</td>
                    <td className={x.late}>{gDate(p.next)}</td>
                    <td>
                      <span className={x.row}>{actions(p)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <div className={x.two}>
        <section className={x.panel}>
          <h2 className={x.monthBar}>
            <button type="button" className={x.icon} onClick={() => move(-1)} aria-label="الشهر السابق">
              <Icon name="chevR" />
            </button>
            <span>{gDate(start, { month: 'long', year: 'numeric' })}</span>
            <button type="button" className={x.icon} onClick={() => move(1)} aria-label="الشهر التالي">
              <Icon name="chevL" />
            </button>
          </h2>
          <div className={x.cal}>
            {WEEK.map((w) => (
              <span key={w} className={x.weekday}>
                {w}
              </span>
            ))}
            {days.map((d, i) => {
              const list = plans.filter((p) => occurs(p, d));
              return (
                <button
                  type="button"
                  key={d}
                  style={i === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined}
                  className={d === today ? x.today : ''}
                  aria-pressed={d === day}
                  aria-label={`${gDate(d)}، أعمال مجدولة: ${list.length}`}
                  onClick={() => setDay(d)}
                >
                  <span className={x.num}>{i + 1}</span>
                  {list.map((p) => (
                    <span key={p.id} className={x.task}>
                      {p.title}
                    </span>
                  ))}
                  {list.length > 0 && <b className={x.num}>{list.length}</b>}
                </button>
              );
            })}
          </div>
        </section>
        <section className={x.panel}>
          <h2>{day === today ? 'اليوم' : gDate(day)}</h2>
          {dayPlans.length === 0 ? (
            <p className={x.none}>لا أعمال مجدولة في هذا اليوم</p>
          ) : (
            <ul className={x.planList}>
              {dayPlans.map((p) => (
                <li key={p.id}>
                  <span className={x.grow}>
                    <strong>{p.title}</strong>
                    <small>
                      {assetOf(p.asset)?.name}، {everyLabel(p.every)}
                    </small>
                  </span>
                  {actions(p)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/* ───────── شجرة الأصول ───────── */
function Assets({ id, orders, plans, now, go, href, onReport, onReceive, onImport }: { onImport: () => void; id: string; orders: Order[]; plans: Plan[]; now: number; go: Go; href: Href; onReport: (asset: string) => void; onReceive: (part: string, qty: number) => void }) {
  const { assets, assetOf, parts } = useDb();
  const sites = [...new Set(assets.map((a) => a.site))];
  const [incoming, setIncoming] = useState<Record<string, string>>({});
  const [closed, setClosed] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const chosen = id ? assetOf(id) : assets[0];
  const match = assets.filter((a) => `${a.name} ${a.code} ${a.zone} ${a.site}`.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (k: string) => setClosed((c) => (c.includes(k) ? c.filter((v) => v !== k) : [...c, k]));
  const history = chosen ? orders.filter((o) => o.asset === chosen.id).sort((a, b) => b.created - a.created) : [];
  if (assets.length === 0) return <Empty icon="layers" title="أضف أصولك أولاً" action={<button type="button" className={x.btn} onClick={onImport}>استورد الأصول والفنيين</button>} />;
  return (
    <>
      <div className={x.head}>
        <h1>الأصول والمرافق</h1>
        <button type="button" className={x.btn} onClick={onImport}>
          استورد الأصول والفنيين
        </button>
      </div>
      <div className={x.tree2}>
        <nav className={x.panel} aria-label="شجرة الأصول">
          <label className={x.search}>
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الأصل أو رمزه" aria-label="بحث في الأصول" />
          </label>
          {match.length === 0 && (
            <Empty icon="search" title="لا أصل بهذا الاسم" action={<button type="button" className={x.btn} onClick={() => setQ('')}>امسح البحث</button>} />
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
                              const n = orders.filter((o) => o.asset === a.id && isOpen(o)).length;
                              return (
                                <li key={a.id}>
                                  <Link to={href('assets', a.id)} go={() => go('assets', a.id)} current={a.id === chosen?.id} className={x.leaf}>
                                    <span className={x.grow}>{a.name}</span>
                                    {n > 0 && (
                                      <span className={x.faults}>
                                        <Icon name="alert" size={12} /> <span className={x.num}>{n}</span>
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
          <Empty icon="alert" title="هذا الأصل غير موجود" action={<button type="button" className={x.btn} onClick={() => go('assets')}>عد إلى الأصول</button>} />
        ) : (
          <div className={x.stack}>
            <div className={x.head}>
              <div>
                <h2 className={x.assetName}>{chosen.name}</h2>
                {chosen.installed && (
                  <p>
                    رُكّب عام <span className={x.num}>{chosen.installed}</span>
                  </p>
                )}
              </div>
              <button type="button" className={x.btnPrimary} onClick={() => onReport(chosen.id)}>
                بلّغ عن عطل
              </button>
            </div>
            <AssetTag asset={chosen} orders={orders} plans={plans} />
            {plans.some((p) => p.asset === chosen.id) && (
              <ul className={x.planList}>
                {plans
                  .filter((p) => p.asset === chosen.id)
                  .map((p) => (
                    <li key={p.id}>
                      {p.title}: الموعد {gDate(p.next)}
                    </li>
                  ))}
              </ul>
            )}
            <section className={x.panel}>
              <h2>سجل الأوامر</h2>
              {history.length === 0 ? (
                <p className={x.none}>لا أوامر سابقة لهذا الأصل.</p>
              ) : (
                <div className={x.scroll}>
                  <table className={`${x.table} ${x.entries}`}>
                    <thead>
                      <tr>
                        <th scope="col">رقم الأمر</th>
                        <th scope="col">العطل</th>
                        <th scope="col">الحالة</th>
                        <th scope="col">المهلة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((o) => (
                        <tr key={o.id}>
                          <td className={x.num}>{o.id}</td>
                          <td className={x.titleCell}>
                            <Link to={href('order', o.id)} go={() => go('order', o.id)}>
                              {o.title}
                            </Link>
                          </td>
                          <td>{o.cancelled ? 'ملغي' : STATUS[o.status]}</td>
                          <td>{!o.cancelled && <SlaChip order={o} now={now} />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
      <section className={x.panel}>
        <h2>مخزن قطع الغيار</h2>
        <div className={x.scroll}>
          <table className={`${x.table} ${x.entries}`}>
            <thead>
              <tr>
                <th scope="col">القطعة</th>
                <th scope="col">المتاح</th>
                <th scope="col">حد الطلب</th>
                <th scope="col">الحالة</th>
                <th scope="col">استلام كمية</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p) => (
                <tr key={p.id}>
                  <td className={x.titleCell}>{p.name}</td>
                  <td>
                    <small className={x.cellLabel}>المتاح</small>
                    <b className={x.num}>{p.qty}</b>
                  </td>
                  <td>
                    <small className={x.cellLabel}>حد الطلب</small>
                    <span className={x.num}>{p.min}</span>
                  </td>
                  <td className={p.qty === 0 ? x.late : p.qty <= p.min ? x.soon : undefined}>{p.qty === 0 ? 'نفد' : p.qty <= p.min ? 'بلغ حد الطلب' : 'متوفر'}</td>
                  <td>
                    <form
                      className={x.receive}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const n = Math.floor(Number(incoming[p.id]));
                        if (!(n > 0)) return;
                        onReceive(p.id, n);
                        setIncoming((v) => ({ ...v, [p.id]: '' }));
                      }}
                    >
                      <input className={x.input} type="number" min={1} value={incoming[p.id] ?? ''} onChange={(e) => setIncoming((v) => ({ ...v, [p.id]: e.target.value }))} aria-label={`الكمية المستلمة من ${p.name}`} />
                      <button type="submit" className={x.btn}>
                        استلام
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/* ───────── شاشة الفني ───────── */
function TechView({ orders, now, act, go, href, onImport }: { onImport: () => void; orders: Order[]; now: number; act: Actions; go: Go; href: Href }) {
  const { techs, techName, assetOf } = useDb();
  const [me, setMe] = useState(techs[0]?.id ?? '');
  const [openId, setOpen] = useState('');
  const mine = orders.filter((o) => o.tech === me && isOpen(o)).sort((a, b) => dueAt(a) - dueAt(b));
  const doneCount = orders.filter((o) => o.tech === me && o.status === 'done' && !o.cancelled).length;
  if (techs.length === 0) return <Empty icon="user" title="لا فنيين بعد" action={<button type="button" className={x.btn} onClick={onImport}>استورد الأصول والفنيين</button>} />;
  return (
    <>
      <div className={`${x.head} ${x.narrow}`}>
        <h1>مهام الفني</h1>
        <label className={x.field}>
          <span>الفني</span>
          <select className={x.input} value={me} onChange={(e) => { setMe(e.target.value); setOpen(''); }}>
            {techs.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={x.jobs}>
        <div className={x.jobsHead}>
          <strong>{techName(me)}</strong>
          <small>
            {mine.length === 0 ? 'لا مهام مفتوحة' : arCount(mine.length, 'مهمة واحدة مفتوحة', 'مهمتان مفتوحتان', 'مهام مفتوحة', 'مهمة مفتوحة')}، المنجز: <span className={x.num}>{doneCount}</span>
          </small>
        </div>
        {mine.length === 0 && <Empty icon="check" title="لا مهام مفتوحة" hint="أسند أمراً إلى هذا الفني من لوحة الأوامر." />}
        {mine.map((o) => {
          const a = assetOf(o.asset);
          return (
            <article key={o.id} className={x.job}>
              <SlaChip order={o} now={now} />
              <h2>{o.title}</h2>
              <p>
                <Icon name="pin" size={14} /> {a?.site}، {a?.zone}
              </p>
              {o.status === 'assigned' ? (
                <button type="button" className={`${x.btnPrimary} ${x.wide}`} onClick={() => { act.start(o.id); setOpen(o.id); }}>
                  <Icon name="play" size={16} /> ابدأ
                </button>
              ) : (
                <button type="button" className={`${x.btn} ${x.wide}`} aria-expanded={openId === o.id} onClick={() => setOpen(openId === o.id ? '' : o.id)}>
                  {openId === o.id ? 'أخفِ القطع والتقرير' : 'القطع والتقرير'}
                </button>
              )}
              {openId === o.id && o.status === 'progress' && (
                <div className={x.stack}>
                  <PartsBox order={o} act={act} />
                  <FinishForm onFinish={(r) => act.finish(o.id, r)} />
                </div>
              )}
              <Link to={href('order', o.id)} go={() => go('order', o.id)} className={x.back}>
                تفاصيل الأمر <span className={x.num}>{o.id}</span>
              </Link>
            </article>
          );
        })}
      </div>
    </>
  );
}

/* ───────── استيراد الأصول والفنيين ───────── */
const cells = (line: string) => line.split(/[،,\t]/).map((v) => v.trim());
const lines = (text: string) => text.split('\n').map((v) => v.trim()).filter(Boolean);

function ImportForm({ onClose, onSave }: { onClose: () => void; onSave: (assets: Asset[], techs: Tech[]) => void }) {
  const [assetText, setAssets] = useState('');
  const [techText, setTechs] = useState('');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = lines(assetText).map(cells);
    const t = lines(techText).map(cells);
    const badAsset = a.findIndex((c) => c.length !== 4 || c.some((v) => !v));
    const badTech = t.findIndex((c) => c.length < 2 || c.length > 3 || !c[0] || !c[1] || (!!c[2] && !/^05\d{8}$/.test(c[2])));
    if (a.length === 0 && t.length === 0) return setError('الصق أصلاً أو فنياً واحداً على الأقل');
    if (badAsset >= 0) return setError(`سطر الأصول ${badAsset + 1}: أصل، رمز، موقع، منطقة`);
    if (badTech >= 0) return setError(`سطر الفنيين ${badTech + 1}: فني، تخصص، جوال يبدأ بـ 05`);
    onSave(
      a.map(([name, code, site, zone]) => ({ id: uid(), name, code, site, zone })),
      t.map(([name, trade, phone = '']) => ({ id: uid(), name, trade, phone })),
    );
  };
  return (
    <Dialog title="استيراد الأصول والفنيين" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>الأصول، سطر لكل أصل: أصل، رمز، موقع، منطقة</span>
          <textarea className={`${x.input} ${x.area}`} value={assetText} placeholder={'شلر 2، JED-RF-CH02، مجمع الروضة، السطح'} onChange={(e) => setAssets(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>الفنيون، سطر لكل فني: فني، تخصص، جوال</span>
          <textarea className={`${x.input} ${x.area}`} value={techText} placeholder={'خالد الحربي، تكييف، 0551234567'} onChange={(e) => setTechs(e.target.value)} />
        </label>
        {error && (
          <em className={x.error} role="alert">
            {error}
          </em>
        )}
        <div className={x.row}>
          <button type="submit" className={x.btnPrimary}>
            استورد
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
            رجوع
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── التطبيق ───────── */
const nav: { id: Page; label: string }[] = [
  { id: 'orders', label: 'الأوامر' },
  { id: 'plan', label: 'الوقائية' },
  { id: 'assets', label: 'الأصول' },
  { id: 'tech', label: 'الفني' },
];
const titles: Record<Page, string> = { orders: 'أوامر العمل', order: 'أمر عمل', plan: 'الصيانة الوقائية', assets: 'الأصول', tech: 'مهام الفني' };

export default function Siyana() {
  const { page, param, go, href } = useRoute('siyana', pages, pages[0]);
  const [db, setDb] = usePersisted<Db>('siyana:db:v2', seed);
  const [form, setForm] = useState<string | null>(null);
  const [editing, setEditing] = useState('');
  const [importing, setImporting] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [toast, show] = useToast();
  const now = useNow();
  useTitle(`${titles[page]} | صيانة`);
  // untouched sample data is rebuilt once a day so its deadlines stay current
  useEffect(() => {
    if (!db.touched && db.day !== todayIso()) setDb(seed());
  }, [db, setDb]);

  const { orders, plans, parts, techs, assets } = db;
  const update = (f: (d: Db) => Partial<Db>) => setDb((d) => ({ ...d, ...f(d), touched: true }));
  const patch = (id: string, f: (o: Order) => Order) => update((d) => ({ orders: d.orders.map((o) => (o.id === id ? f(o) : o)) }));
  const act: Actions = {
    assign: (id, tech) => {
      if (!tech) return;
      patch(id, (o) => ({ ...o, tech, status: o.status === 'new' ? 'assigned' : o.status }));
      show(`أُسند ${id} إلى ${techs.find((v) => v.id === tech)?.name}`);
    },
    start: (id) => {
      patch(id, (o) => ({ ...o, status: 'progress' }));
      show(`بدأ العمل على ${id}`);
    },
    finish: (id, report) => {
      patch(id, (o) => ({ ...o, status: 'done', done: Date.now(), report }));
      show(`أُقفل ${id}`);
    },
    part: (id, part, delta) => {
      if (delta > 0 && !parts.some((p) => p.id === part && p.qty > 0)) {
        show('نفدت القطعة من المخزن', 'err');
        return;
      }
      update((d) => ({
        parts: d.parts.map((p) => (p.id === part ? { ...p, qty: p.qty - delta } : p)),
        orders: d.orders.map((o) => {
          if (o.id !== id) return o;
          const used = { ...o.used, [part]: (o.used[part] ?? 0) + delta };
          if (used[part] <= 0) delete used[part];
          return { ...o, used };
        }),
      }));
    },
    cancel: (id, cancelled) => {
      patch(id, (o) => ({ ...o, cancelled }));
      show(cancelled ? `أُلغي ${id}` : `استُعيد ${id}`);
    },
  };
  const create = (data: Draft, planId?: string) => {
    const id = orderId(Math.max(0, ...orders.map((o) => Number(o.id.split('-')[2]) || 0)) + 1);
    update((d) => ({ orders: [...d.orders, { ...data, id, plan: planId, status: 'new', tech: '', created: Date.now(), done: null, report: '', used: {} }] }));
    setForm(null);
    show(`سُجل البلاغ ${id}`);
    go('order', id);
  };
  const generate = (p: Plan) => {
    if (p.next > todayIso() || orders.some((o) => o.plan === p.id && isOpen(o))) return;
    let next = addDays(p.next, p.every);
    while (next <= todayIso()) next = addDays(next, p.every);
    update((d) => ({ plans: d.plans.map((v) => (v.id === p.id ? { ...v, next } : v)) }));
    create({ title: p.title, asset: p.asset, priority: 'normal', note: `وقائي مجدول، القادم ${gDate(next)}` }, p.id);
  };
  const savePlan = (p: Plan) => {
    update((d) => ({ plans: d.plans.some((v) => v.id === p.id) ? d.plans.map((v) => (v.id === p.id ? p : v)) : [...d.plans, p] }));
    show('حُفظت الخطة');
  };
  const receive = (part: string, qty: number) => {
    update((d) => ({ parts: d.parts.map((p) => (p.id === part ? { ...p, qty: p.qty + qty } : p)) }));
    show(`استُلمت ${qty} من ${parts.find((p) => p.id === part)?.name ?? 'القطعة'}`);
  };
  const importRecords = (newAssets: Asset[], newTechs: Tech[]) => {
    update((d) => ({ assets: [...d.assets, ...newAssets], techs: [...d.techs, ...newTechs] }));
    setImporting(false);
    const added = [
      newAssets.length > 0 && arCount(newAssets.length, 'أصل واحد', 'أصلان', 'أصول', 'أصلاً'),
      newTechs.length > 0 && arCount(newTechs.length, 'فني واحد', 'فنيان', 'فنيين', 'فنياً'),
    ].filter(Boolean);
    show(`أُضيف ${added.join(' و')}`);
  };
  useStartBlank(() => {
    // seeded ids are known, so records the visitor added stay, along with whatever they point to
    const sample = seed();
    const seeded = new Set([...sample.orders, ...sample.plans, ...sample.assets, ...sample.techs].map((r) => r.id));
    update((d) => {
      const ownOrders = d.orders.filter((o) => !seeded.has(o.id));
      const ownPlans = d.plans.filter((p) => !seeded.has(p.id));
      const usedAssets = new Set([...ownOrders, ...ownPlans].map((r) => r.asset));
      const usedTechs = new Set(ownOrders.map((o) => o.tech));
      return {
        orders: ownOrders,
        plans: ownPlans,
        assets: d.assets.filter((a) => !seeded.has(a.id) || usedAssets.has(a.id)),
        techs: d.techs.filter((t) => !seeded.has(t.id) || usedTechs.has(t.id)),
        parts: d.parts.map((p) => ({ ...p, qty: 0 })),
      };
    });
    setForm(null);
    setEditing('');
    setConfirm('');
    setImporting(false);
    go('orders');
  });
  const cancel = () => {
    act.cancel(confirm, true);
    setConfirm('');
  };
  const edited = orders.find((o) => o.id === editing);

  const order = orders.find((o) => o.id === param);
  const section: Page = page === 'order' ? 'orders' : page;

  return (
    <DbContext.Provider value={db}>
      <div className={x.theme}>
        <header className={x.top}>
          <span className={x.brand}>صيانة</span>
          <nav className={x.nav} aria-label="أقسام التطبيق">
            {nav.map((n) => (
              <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={section === n.id}>
                {n.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className={x.main} key={`${page}-${assets[0]?.id}`}>
          {page === 'orders' && <Board orders={orders} now={now} go={go} href={href} onNew={() => setForm('')} onAssign={act.assign} onImport={() => setImporting(true)} />}
          {page === 'order' &&
            (order ? (
              <Detail
                key={order.id}
                orders={orders}
                plans={plans}
                order={order}
                now={now}
                act={act}
                go={go}
                href={href}
                onDelete={() => setConfirm(order.id)}
                onEdit={() => setEditing(order.id)}
                onCopied={(ok) => show(ok ? 'نُسخ النص' : 'تعذر النسخ', ok ? 'ok' : 'err')}
              />
            ) : (
              <Empty icon="search" title="هذا الأمر غير موجود" action={<button type="button" className={x.btn} onClick={() => go('orders')}>عد إلى الأوامر</button>} />
            ))}
          {page === 'plan' && <Calendar plans={plans} orders={orders} onGenerate={generate} onSave={savePlan} onImport={() => setImporting(true)} go={go} href={href} />}
          {page === 'assets' && <Assets id={param} orders={orders} plans={plans} now={now} go={go} href={href} onReport={setForm} onReceive={receive} onImport={() => setImporting(true)} />}
          {page === 'tech' && <TechView orders={orders} now={now} act={act} go={go} href={href} onImport={() => setImporting(true)} />}
        </main>
        {form !== null && <NewOrder asset={form} onClose={() => setForm(null)} onSave={(d) => create(d)} />}
        {edited && (
          <NewOrder
            asset={edited.asset}
            order={edited}
            onClose={() => setEditing('')}
            onSave={(d) => {
              patch(edited.id, (o) => ({ ...o, ...d }));
              setEditing('');
              show(`حُفظ ${edited.id}`);
            }}
          />
        )}
        {importing && <ImportForm onClose={() => setImporting(false)} onSave={importRecords} />}
        {confirm && (
          <Dialog title={`إلغاء ${confirm}؟`} onClose={() => setConfirm('')}>
            <p>يخرج الأمر من اللوحة، ويمكن استعادته من صفحته.</p>
            <div className={x.row}>
              <button type="button" className={x.btnDanger} onClick={cancel}>
                ألغِ الأمر
              </button>
              <button type="button" className={x.btn} onClick={() => setConfirm('')}>
                أبقِه
              </button>
            </div>
          </Dialog>
        )}
        <Toast toast={toast} />
      </div>
    </DbContext.Provider>
  );
}
