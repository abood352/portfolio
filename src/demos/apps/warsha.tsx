import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/reem-kufi/700.css';
import { useState, type FormEvent, type PointerEvent } from 'react';
import { Empty, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './warsha.module.css';

const pages = ['board', 'checkin', 'job', 'invoice', 'parts'] as const;
type Page = (typeof pages)[number];
type Route = { go: (p: Page, param?: string) => void; href: (p: Page, param?: string) => string };
type Notify = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── النموذج ───────── */
const stages = [
  { id: 'received', label: 'الاستلام' },
  { id: 'diagnosis', label: 'الفحص' },
  { id: 'waiting', label: 'انتظار القطع' },
  { id: 'repair', label: 'الإصلاح' },
  { id: 'ready', label: 'جاهزة' },
] as const;
type Stage = (typeof stages)[number]['id'];
type Status = Stage | 'delivered';
const stageLabel = (id: Status) => stages.find((t) => t.id === id)?.label ?? 'سُلّمت';

type DamageType = 'scratch' | 'dent' | 'crack';
const damageLabel: Record<DamageType, string> = { scratch: 'خدش', dent: 'انبعاج', crack: 'كسر' };
interface Mark {
  id: string;
  x: number;
  y: number;
  type: DamageType;
}

interface Line {
  id: string;
  kind: 'labor' | 'part';
  name: string;
  qty: number;
  price: number;
  partId?: string;
  issued?: boolean;
}
type Approval = 'draft' | 'sent' | 'approved' | 'rejected';
const approvalInfo: Record<Approval, { t: Tone; label: string }> = {
  draft: { t: 'info', label: 'مسودة' },
  sent: { t: 'warn', label: 'بانتظار العميل' },
  approved: { t: 'ok', label: 'وافق العميل' },
  rejected: { t: 'bad', label: 'رفض العميل' },
};

interface Job {
  id: string;
  plate: string;
  car: string;
  color: string;
  owner: string;
  phone: string;
  km: number;
  fuel: number;
  complaint: string;
  tech: string;
  status: Status;
  arrived: string;
  promised: string;
  marks: Mark[];
  lines: Line[];
  approval: Approval;
  invoice?: { no: string; date: string; paid?: string };
  delivered?: { date: string; to: string };
}

interface Part {
  id: string;
  name: string;
  code: string;
  stock: number;
  min: number;
  price: number;
}

const techs = ['ماجد الحربي', 'سليم القحطاني', 'رائد العتيبي'];
const carKinds = ['سيدان', 'دفع رباعي', 'هاتشباك', 'بيك أب'];
const VAT = 0.15;

const seedParts = (): Part[] => [
  { id: 'p1', name: 'فحمات فرامل أمامية', code: 'BR-204', stock: 6, min: 3, price: 240 },
  { id: 'p2', name: 'فلتر زيت', code: 'FL-011', stock: 18, min: 6, price: 35 },
  { id: 'p3', name: 'زيت محرك 4 لتر', code: 'OL-540', stock: 11, min: 5, price: 165 },
  { id: 'p4', name: 'رادياتير', code: 'CL-118', stock: 0, min: 1, price: 690 },
  { id: 'p5', name: 'بطارية 70 أمبير', code: 'EL-070', stock: 4, min: 2, price: 420 },
  { id: 'p6', name: 'مساعد تعليق خلفي', code: 'SU-332', stock: 2, min: 2, price: 310 },
  { id: 'p7', name: 'مصباح أمامي', code: 'LT-021', stock: 1, min: 2, price: 540 },
  { id: 'p8', name: 'سير المولد', code: 'BT-087', stock: 7, min: 3, price: 95 },
];

const labor = (name: string, price: number): Line => ({ id: uid(), kind: 'labor', name, qty: 1, price });
const partLine = (p: Part, qty: number, issued = false): Line => ({ id: uid(), kind: 'part', name: p.name, qty, price: p.price, partId: p.id, issued });
const mark = (mx: number, my: number, type: DamageType): Mark => ({ id: uid(), x: mx, y: my, type });

function seedJobs(): Job[] {
  const t = todayIso();
  const p = seedParts();
  const base = (n: number, days: number) => ({ id: `wo-${n}`, arrived: addDays(t, -days), promised: addDays(t, 3 - days), marks: [] as Mark[], lines: [] as Line[], approval: 'draft' as Approval });
  return [
    { ...base(1041, 5), plate: 'ر ب ك 4821', car: 'سيدان 2021', color: 'أبيض', owner: 'فهد الدوسري', phone: '0551234870', km: 84200, fuel: 50, complaint: 'صوت صرير عند الفرملة', tech: techs[0], status: 'ready', marks: [mark(58, 196, 'scratch')], lines: [labor('تغيير فحمات وخرط الأقراص', 180), partLine(p[0], 1, true)], approval: 'approved' },
    { ...base(1042, 3), plate: 'ح ط م 1930', car: 'دفع رباعي 2019', color: 'رمادي', owner: 'نورة الشهري', phone: '0509876213', km: 132500, fuel: 25, complaint: 'ارتفاع حرارة المحرك في الزحام', tech: techs[1], status: 'waiting', marks: [mark(110, 62, 'dent'), mark(162, 250, 'scratch')], lines: [labor('فك وتركيب دائرة التبريد', 260), partLine(p[3], 1)], approval: 'approved' },
    { ...base(1043, 2), plate: 'س ن ل 7754', car: 'بيك أب 2022', color: 'أسود', owner: 'عبدالله المطيري', phone: '0533301947', km: 61800, fuel: 75, complaint: 'صيانة دورية مع اهتزاز خلفي', tech: techs[2], status: 'repair', marks: [mark(110, 392, 'dent')], lines: [labor('صيانة دورية', 150), partLine(p[2], 1, true), partLine(p[1], 1, true), partLine(p[5], 2)], approval: 'approved' },
    { ...base(1044, 1), plate: 'د ق و 3062', car: 'هاتشباك 2020', color: 'أحمر', owner: 'ريم العنزي', phone: '0567712045', km: 47100, fuel: 50, complaint: 'المصباح الأمامي مكسور', tech: techs[0], status: 'diagnosis', marks: [mark(66, 40, 'crack')], lines: [labor('تركيب وضبط المصباح', 90), partLine(p[6], 1)], approval: 'sent' },
    { ...base(1045, 0), plate: 'أ ه ر 5518', car: 'سيدان 2018', color: 'فضي', owner: 'تركي السبيعي', phone: '0544098126', km: 176300, fuel: 25, complaint: 'السيارة لا تعمل صباحا', tech: techs[1], status: 'received' },
    { ...base(1046, 1), plate: 'م ي ص 2207', car: 'دفع رباعي 2023', color: 'أزرق', owner: 'هند الزهراني', phone: '0558820364', km: 22400, fuel: 100, complaint: 'فحص قبل السفر', tech: techs[2], status: 'diagnosis' },
  ];
}

const subtotal = (lines: Line[]) => lines.reduce((a, l) => a + l.qty * l.price, 0);
const total = (lines: Line[]) => subtotal(lines) * (1 + VAT);

/** سبب منع النقل إلى مرحلة، أو null إن كان مسموحا */
function blocker(j: Job, to: Stage): string | null {
  if (j.invoice) return 'صدرت الفاتورة، فالبطاقة مقفلة';
  if ((to === 'waiting' || to === 'repair' || to === 'ready') && j.approval !== 'approved') return 'يلزم موافقة العميل على التقدير أولا';
  if (to === 'ready' && j.lines.some((l) => l.kind === 'part' && !l.issued)) return 'توجد قطع لم تُصرف بعد';
  return null;
}

/* ───────── مخطط الأضرار ───────── */
const zones = [
  { name: 'الصدام الأمامي', x: 110, y: 24 },
  { name: 'غطاء المحرك', x: 110, y: 82 },
  { name: 'الزجاج الأمامي', x: 110, y: 138 },
  { name: 'السقف', x: 110, y: 222 },
  { name: 'باب السائق', x: 52, y: 220 },
  { name: 'باب الراكب', x: 168, y: 220 },
  { name: 'غطاء الصندوق', x: 110, y: 352 },
  { name: 'الصدام الخلفي', x: 110, y: 396 },
];
const zoneOf = (m: Mark) => zones.reduce((best, z) => (Math.hypot(z.x - m.x, z.y - m.y) < Math.hypot(best.x - m.x, best.y - m.y) ? z : best)).name;

function CarDiagram({ marks, onAdd, onRemove }: { marks: Mark[]; onAdd?: (mx: number, my: number, type: DamageType) => void; onRemove?: (id: string) => void }) {
  const [type, setType] = useState<DamageType>('scratch');
  const [zone, setZone] = useState(0);
  const tap = (e: PointerEvent<SVGSVGElement>) => {
    if (!onAdd) return;
    const m = e.currentTarget.getScreenCTM();
    if (!m) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    if (pt.x < 26 || pt.x > 194 || pt.y < 6 || pt.y > 414) return;
    onAdd(Math.round(pt.x), Math.round(pt.y), type);
  };
  return (
    <div className={x.damage}>
      <figure className={x.carFrame}>
        <span>المقدمة</span>
        <svg viewBox="0 0 220 420" className={onAdd ? x.carLive : x.car} onPointerUp={tap} role="img" aria-label={`مخطط السيارة من الأعلى وعليه ${marks.length} علامة ضرر`}>
          <g className={x.wheels}>
            <rect x="24" y="78" width="18" height="62" rx="7" />
            <rect x="178" y="78" width="18" height="62" rx="7" />
            <rect x="24" y="286" width="18" height="62" rx="7" />
            <rect x="178" y="286" width="18" height="62" rx="7" />
          </g>
          <path className={x.shell} d="M110 8c42 0 66 10 70 40l6 70v220l-6 46c-5 22-28 28-70 28s-65-6-70-28l-6-46V118l6-70C44 18 68 8 110 8z" />
          <path className={x.glass} d="M52 128q58-30 116 0l-10 46q-48-14-96 0zM62 290q48 12 96 0l8 34q-56 22-112 0z" />
          <path className={x.seam} d="M50 118c10-36 14-60 20-82M170 118c-10-36-14-60-20-82M62 174v116M158 174v116M36 208h26M158 208h26M44 362q66 14 132 0" />
          <path className={x.lamps} d="M52 30l28-12 2 12-28 10zM168 30l-28-12-2 12 28 10zM48 392l30 8v10l-28-8zM172 392l-30 8v10l28-8z" />
          {marks.map((m, i) => (
            <g key={m.id} className={x.pin} data-type={m.type} transform={`translate(${m.x} ${m.y})`}>
              {m.type === 'scratch' && <circle r="12" />}
              {m.type === 'dent' && <rect x="-11" y="-11" width="22" height="22" rx="3" />}
              {m.type === 'crack' && <path d="M0-15 14 10H-14z" />}
              <text textAnchor="middle" dy="4">{i + 1}</text>
            </g>
          ))}
        </svg>
        <span>المؤخرة</span>
      </figure>
      <div className={x.damageSide}>
        {onAdd && (
          <>
            <div className={s.segmented} role="group" aria-label="نوع الضرر">
              {(Object.keys(damageLabel) as DamageType[]).map((k) => (
                <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)}>
                  {damageLabel[k]}
                </button>
              ))}
            </div>
            <p className={x.hint}>المس موضع الضرر على الرسم، أو اختر الموضع من القائمة.</p>
            <div className={x.inline}>
              <select className={s.input} aria-label="موضع الضرر" value={zone} onChange={(e) => setZone(Number(e.target.value))}>
                {zones.map((z, i) => (
                  <option key={z.name} value={i}>{z.name}</option>
                ))}
              </select>
              <button type="button" className={s.btn} onClick={() => onAdd(zones[zone].x, zones[zone].y, type)}>أضف علامة</button>
            </div>
          </>
        )}
        {marks.length === 0 ? (
          <p className={x.hint}>لا توجد أضرار مسجلة على الهيكل.</p>
        ) : (
          <ol className={x.markList}>
            {marks.map((m, i) => (
              <li key={m.id}>
                <b data-type={m.type}>{i + 1}</b>
                <span>{damageLabel[m.type]} في {zoneOf(m)}</span>
                {onRemove && (
                  <button type="button" className={x.iconBtn} aria-label={`حذف العلامة ${i + 1}`} onClick={() => onRemove(m.id)}>
                    <Icon name="x" size={16} />
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function Plate({ value }: { value: string }) {
  return <span className={x.plate}>{value}</span>;
}

function Missing({ route }: { route: Route }) {
  return (
    <div className={x.panel}>
      <h1>البطاقة غير موجودة</h1>
      <Empty icon="search" title="لا توجد بطاقة عمل بهذا الرقم" hint="ربما أُعيدت بيانات النموذج أو الرابط غير صحيح." action={<Link className={s.btnPrimary} to={route.href('board')} go={() => route.go('board')}>العودة إلى اللوحة</Link>} />
    </div>
  );
}

/* ───────── لوحة البطاقات ───────── */
function Board({ jobs, move, route }: { jobs: Job[]; move: (j: Job, to: Stage) => void; route: Route }) {
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState<Stage>('received');
  const needle = q.trim();
  const active = jobs.filter((j) => j.status !== 'delivered');
  const shown = active.filter((j) => !needle || `${j.plate} ${j.owner} ${j.car} ${j.id}`.includes(needle));
  const today = todayIso();
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>بطاقات العمل</h1>
          <p><span className={s.num}>{active.length}</span> سيارات داخل الورشة، <span className={s.num}>{active.filter((j) => j.promised < today && j.status !== 'ready').length}</span> تجاوزت موعدها</p>
        </div>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="لوحة أو اسم العميل" aria-label="بحث في البطاقات" />
        </label>
      </header>
      {needle && shown.length === 0 ? (
        <div className={x.panel}>
          <Empty icon="search" title="لا توجد نتائج" hint="جرّب رقم لوحة أو اسما آخر." action={<button type="button" className={s.btn} onClick={() => setQ('')}>مسح البحث</button>} />
        </div>
      ) : (
        <>
          <div className={x.laneTabs} role="group" aria-label="المرحلة المعروضة">
            {stages.map((t) => (
              <button key={t.id} type="button" aria-pressed={focus === t.id} onClick={() => setFocus(t.id)}>
                {t.label} <span className={s.num}>{shown.filter((j) => j.status === t.id).length}</span>
              </button>
            ))}
          </div>
          <div className={x.lanes}>
            {stages.map((t, i) => {
              const list = shown.filter((j) => j.status === t.id);
              return (
                <section key={t.id} className={x.lane} data-focus={focus === t.id} aria-label={t.label}>
                  <h2>{t.label}<span className={s.num}>{list.length}</span></h2>
                  {list.length === 0 && <p className={x.laneEmpty}>لا سيارات في هذه المرحلة</p>}
                  {list.map((j) => (
                    <article key={j.id} className={x.card}>
                      <Link className={x.cardLink} to={route.href('job', j.id)} go={() => route.go('job', j.id)}>
                        <Plate value={j.plate} />
                        <strong>{j.car}، {j.color}</strong>
                        <span>{j.complaint}</span>
                      </Link>
                      <div className={x.cardMeta}>
                        <span><Icon name="user" size={14} /> {j.tech}</span>
                        {j.promised < today && j.status !== 'ready' ? <Tag t="bad">متأخرة</Tag> : j.approval === 'sent' ? <Tag t="warn">بانتظار الموافقة</Tag> : <span>{gDate(j.promised)}</span>}
                      </div>
                      <div className={x.moves}>
                        <button type="button" className={x.iconBtn} disabled={i === 0 || !!j.invoice} aria-label={`إرجاع ${j.plate} مرحلة`} onClick={() => move(j, stages[i - 1].id)}>
                          <Icon name="chevR" size={18} />
                        </button>
                        <select value={j.status} disabled={!!j.invoice} aria-label={`مرحلة السيارة ${j.plate}`} onChange={(e) => move(j, e.target.value as Stage)}>
                          {stages.map((o) => (
                            <option key={o.id} value={o.id}>{o.label}</option>
                          ))}
                        </select>
                        <button type="button" className={x.iconBtn} disabled={i === stages.length - 1 || !!j.invoice} aria-label={`تقديم ${j.plate} مرحلة`} onClick={() => move(j, stages[i + 1].id)}>
                          <Icon name="chevL" size={18} />
                        </button>
                      </div>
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

/* ───────── استلام سيارة ───────── */
const blank = { plate: '', kind: carKinds[0], year: '2022', color: '', owner: '', phone: '', km: '', fuel: 50, complaint: '', tech: techs[0] };

function CheckIn({ onCreate }: { onCreate: (j: Omit<Job, 'id'>) => void }) {
  const [f, setF] = useState(blank);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = (k: keyof typeof blank, v: string | number) => setF((p) => ({ ...p, [k]: v }));
  const errors: Partial<Record<keyof typeof blank, string>> = {};
  if (f.plate.trim().length < 4) errors.plate = 'اكتب رقم اللوحة كاملا';
  if (!/^(19|20)\d\d$/.test(f.year)) errors.year = 'سنة من 4 أرقام';
  if (!f.color.trim()) errors.color = 'اكتب لون السيارة';
  if (f.owner.trim().length < 3) errors.owner = 'اكتب اسم العميل';
  if (!/^05\d{8}$/.test(f.phone)) errors.phone = 'رقم جوال من 10 أرقام يبدأ بـ 05';
  if (!/^\d{1,7}$/.test(f.km)) errors.km = 'اكتب قراءة العداد بالأرقام';
  if (f.complaint.trim().length < 5) errors.complaint = 'صف شكوى العميل باختصار';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length) return;
    run(() => onCreate({ plate: f.plate.trim(), car: `${f.kind} ${f.year}`, color: f.color.trim(), owner: f.owner.trim(), phone: f.phone, km: Number(f.km), fuel: f.fuel, complaint: f.complaint.trim(), tech: f.tech, status: 'received', arrived: todayIso(), promised: addDays(todayIso(), 2), marks, lines: [], approval: 'draft' }));
  };
  const field = (k: 'plate' | 'year' | 'color' | 'owner' | 'phone' | 'km', label: string, mode: 'text' | 'numeric' | 'tel' = 'text') => (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} inputMode={mode} value={f[k]} aria-invalid={tried && !!errors[k]} onChange={(e) => set(k, e.target.value)} />
      {tried && errors[k] && <em className={x.error}>{errors[k]}</em>}
    </label>
  );
  return (
    <form onSubmit={submit} noValidate>
      <header className={x.head}>
        <div>
          <h1>استلام سيارة</h1>
          <p>سجّل حالة الهيكل أمام العميل قبل دخول السيارة.</p>
        </div>
      </header>
      <div className={x.split}>
        <section className={x.panel}>
          <h2>حالة الهيكل عند الاستلام</h2>
          <CarDiagram marks={marks} onAdd={(mx, my, type) => setMarks((m) => [...m, { id: uid(), x: mx, y: my, type }])} onRemove={(id) => setMarks((m) => m.filter((k) => k.id !== id))} />
        </section>
        <section className={x.panel}>
          <h2>بيانات السيارة والعميل</h2>
          <div className={s.formGrid}>
            {field('plate', 'رقم اللوحة')}
            <label className={s.field}>
              <span>نوع السيارة</span>
              <select className={s.input} value={f.kind} onChange={(e) => set('kind', e.target.value)}>
                {carKinds.map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
            {field('year', 'سنة الصنع', 'numeric')}
            {field('color', 'اللون')}
            {field('owner', 'اسم العميل')}
            {field('phone', 'رقم الجوال', 'tel')}
            {field('km', 'قراءة العداد (كم)', 'numeric')}
            <label className={s.field}>
              <span>الفني المسؤول</span>
              <select className={s.input} value={f.tech} onChange={(e) => set('tech', e.target.value)}>
                {techs.map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
          </div>
          <label className={x.fuel}>
            <span>مستوى الوقود <b className={s.num}>{f.fuel}%</b></span>
            <input type="range" min={0} max={100} step={25} value={f.fuel} onChange={(e) => set('fuel', Number(e.target.value))} />
          </label>
          <label className={s.field}>
            <span>شكوى العميل</span>
            <textarea className={s.input} rows={3} value={f.complaint} aria-invalid={tried && !!errors.complaint} onChange={(e) => set('complaint', e.target.value)} />
            {tried && errors.complaint && <em className={x.error}>{errors.complaint}</em>}
          </label>
          <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جار فتح البطاقة…' : 'افتح بطاقة العمل'}</button>
        </section>
      </div>
    </form>
  );
}

/* ───────── بطاقة العمل والتقدير ───────── */
function Estimate({ job, parts, update, setParts, notify }: { job: Job; parts: Part[]; update: (patch: Partial<Job>) => void; setParts: (fn: (p: Part[]) => Part[]) => void; notify: Notify }) {
  const [kind, setKind] = useState<'part' | 'labor'>('part');
  const [partId, setPartId] = useState(parts[0].id);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [qty, setQty] = useState('1');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<Line | null>(null);
  const [asking, setAsking] = useState(false);
  const locked = !!job.invoice;

  const add = (e: FormEvent) => {
    e.preventDefault();
    let line: Line;
    if (kind === 'part') {
      const p = parts.find((i) => i.id === partId);
      const n = Number(qty);
      if (!p || !Number.isInteger(n) || n < 1 || n > 20) return setError('الكمية من 1 إلى 20');
      line = partLine(p, n);
    } else {
      const price = Number(amount);
      if (name.trim().length < 3) return setError('اكتب وصف العمل');
      if (!(price > 0)) return setError('اكتب أجرة أكبر من صفر');
      line = labor(name.trim(), price);
    }
    setError('');
    setName('');
    setAmount('');
    update({ lines: [...job.lines, line], approval: 'draft' });
    if (job.approval !== 'draft') notify('تغيّر التقدير، أرسله للعميل من جديد');
  };
  const shift = (l: Line, delta: number) => setParts((list) => list.map((p) => (p.id === l.partId ? { ...p, stock: p.stock + delta } : p)));
  const issue = (l: Line) => {
    const p = parts.find((i) => i.id === l.partId);
    if (!p || p.stock < l.qty) return notify(`الرصيد لا يكفي من ${l.name}، استلم كمية من المخزون`, 'err');
    shift(l, -l.qty);
    update({ lines: job.lines.map((k) => (k.id === l.id ? { ...k, issued: true } : k)) });
    notify(`صُرفت ${l.name} من المخزون`);
  };
  const remove = (l: Line) => {
    if (l.issued) shift(l, l.qty);
    update({ lines: job.lines.filter((k) => k.id !== l.id), approval: 'draft' });
    setRemoving(null);
    notify('حُذف البند من التقدير');
  };
  const answer = (approval: 'approved' | 'rejected') => {
    update({ approval });
    setAsking(false);
    notify(approval === 'approved' ? 'سُجّلت موافقة العميل' : 'سُجّل رفض العميل', approval === 'approved' ? 'ok' : 'err');
  };

  return (
    <section className={x.panel}>
      <div className={x.panelHead}>
        <h2>التقدير والقطع</h2>
        <Tag t={approvalInfo[job.approval].t}>{approvalInfo[job.approval].label}</Tag>
      </div>
      {job.lines.length === 0 ? (
        <Empty icon="receipt" title="التقدير فارغ" hint="أضف أجرة العمل والقطع المطلوبة بعد الفحص." />
      ) : (
        <ul className={x.lines}>
          {job.lines.map((l) => {
            const stock = parts.find((p) => p.id === l.partId)?.stock ?? 0;
            return (
              <li key={l.id}>
                <span className={x.lineName}>
                  <strong>{l.name}</strong>
                  <small>
                    {l.kind === 'labor' ? 'أجرة عمل' : <><span className={s.num}>{l.qty}</span> × {sar(l.price)}{l.issued ? '، صُرفت' : stock < l.qty ? '، غير متوفرة بالمخزون' : ''}</>}
                  </small>
                </span>
                <b>{sar(l.qty * l.price)}</b>
                {l.kind === 'part' && !l.issued && job.approval === 'approved' && !locked && (
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => issue(l)}>صرف</button>
                )}
                {!locked && (
                  <button type="button" className={x.iconBtn} aria-label={`حذف ${l.name}`} onClick={() => setRemoving(l)}>
                    <Icon name="trash" size={16} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <dl className={x.sums}>
        <div><dt>المجموع قبل الضريبة</dt><dd>{sar(subtotal(job.lines), 2)}</dd></div>
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(subtotal(job.lines) * VAT, 2)}</dd></div>
        <div><dt>الإجمالي</dt><dd>{sar(total(job.lines), 2)}</dd></div>
      </dl>
      {!locked && (
        <>
          <form className={x.addLine} onSubmit={add} noValidate>
            <div className={s.segmented} role="group" aria-label="نوع البند">
              <button type="button" aria-pressed={kind === 'part'} onClick={() => setKind('part')}>قطعة</button>
              <button type="button" aria-pressed={kind === 'labor'} onClick={() => setKind('labor')}>أجرة عمل</button>
            </div>
            <div className={x.inline}>
              {kind === 'part' ? (
                <>
                  <select className={s.input} aria-label="القطعة" value={partId} onChange={(e) => setPartId(e.target.value)}>
                    {parts.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.stock} متوفرة)</option>)}
                  </select>
                  <input className={`${s.input} ${x.short}`} inputMode="numeric" aria-label="الكمية" value={qty} onChange={(e) => setQty(e.target.value)} />
                </>
              ) : (
                <>
                  <input className={s.input} aria-label="وصف العمل" placeholder="وصف العمل" value={name} onChange={(e) => setName(e.target.value)} />
                  <input className={`${s.input} ${x.short}`} inputMode="decimal" aria-label="الأجرة بالريال" placeholder="الأجرة" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </>
              )}
              <button type="submit" className={s.btn}>أضف</button>
            </div>
            {error && <em className={x.error} role="alert">{error}</em>}
          </form>
          {job.approval !== 'approved' && (
            <button
              type="button"
              className={`${s.btnPrimary} ${x.wide}`}
              disabled={job.lines.length === 0}
              onClick={() => {
                if (job.approval !== 'sent') update({ approval: 'sent' });
                setAsking(true);
              }}
            >
              <Icon name="send" size={18} /> {job.approval === 'sent' ? 'اعرض شاشة موافقة العميل' : 'أرسل التقدير للعميل'}
            </button>
          )}
        </>
      )}
      {asking && (
        <Dialog title="شاشة العميل (محاكاة)" onClose={() => setAsking(false)}>
          <p>مرحبا {job.owner}، هذا تقدير إصلاح سيارتك ({job.car}).</p>
          <ul className={x.quote}>
            {job.lines.map((l) => <li key={l.id}><span>{l.name}</span><b>{sar(l.qty * l.price)}</b></li>)}
          </ul>
          <p className={x.quoteTotal}>الإجمالي شامل الضريبة <strong>{sar(total(job.lines), 2)}</strong></p>
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} onClick={() => answer('approved')}>أوافق على الإصلاح</button>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => answer('rejected')}>لا أوافق</button>
          </div>
        </Dialog>
      )}
      {removing && (
        <Dialog title="حذف بند من التقدير" onClose={() => setRemoving(null)}>
          <p>سيُحذف «{removing.name}» وتلزم موافقة العميل من جديد.{removing.issued ? ' وتعود القطعة إلى المخزون.' : ''}</p>
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => remove(removing)}>احذف البند</button>
            <button type="button" className={s.btn} onClick={() => setRemoving(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

/* ───────── الفاتورة والتسليم ───────── */
function Invoice({ job, update, notify, route }: { job: Job; update: (patch: Partial<Job>) => void; notify: Notify; route: Route }) {
  const [to, setTo] = useState(job.owner);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const inv = job.invoice;
  if (!inv) {
    return (
      <div className={x.panel}>
        <h1>لا توجد فاتورة بعد</h1>
        <Empty icon="receipt" title={`السيارة ${job.plate} لم تُفوتر`} hint="تصدر الفاتورة من بطاقة العمل عندما تصبح السيارة جاهزة." action={<Link className={s.btnPrimary} to={route.href('job', job.id)} go={() => route.go('job', job.id)}>افتح بطاقة العمل</Link>} />
      </div>
    );
  }
  const deliver = (e: FormEvent) => {
    e.preventDefault();
    if (to.trim().length < 3) return setError('اكتب اسم مستلم السيارة');
    setError('');
    run(() => {
      update({ status: 'delivered', delivered: { date: todayIso(), to: to.trim() } });
      notify('سُلّمت السيارة وأُغلقت البطاقة');
    });
  };
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>فاتورة {inv.no}</h1>
          <p>{gDate(inv.date, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <Tag t={inv.paid ? 'ok' : 'warn'}>{inv.paid ? `مدفوعة: ${inv.paid}` : 'غير مدفوعة'}</Tag>
      </header>
      <div className={x.split}>
        <article className={`${x.panel} ${x.paper}`}>
          <div className={x.paperHead}>
            <strong>ورشة</strong>
            <Plate value={job.plate} />
          </div>
          <p>{job.owner}، <span className={s.num}>{job.phone}</span></p>
          <p>{job.car}، {job.color}</p>
          <ul className={x.quote}>
            {job.lines.map((l) => <li key={l.id}><span>{l.name}{l.qty > 1 ? ` (${l.qty})` : ''}</span><b>{sar(l.qty * l.price, 2)}</b></li>)}
          </ul>
          <dl className={x.sums}>
            <div><dt>المجموع قبل الضريبة</dt><dd>{sar(subtotal(job.lines), 2)}</dd></div>
            <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(subtotal(job.lines) * VAT, 2)}</dd></div>
            <div><dt>المطلوب</dt><dd>{sar(total(job.lines), 2)}</dd></div>
          </dl>
          <small>فاتورة تجريبية ضمن نموذج واجهة.</small>
        </article>
        <section className={x.panel}>
          {!inv.paid ? (
            <>
              <h2>تسجيل الدفع</h2>
              <p className={x.hint}>اختر طريقة الدفع التي استلمت بها المبلغ.</p>
              <div className={x.pay}>
                {['شبكة', 'نقدا', 'تحويل'].map((m) => (
                  <button key={m} type="button" className={s.btn} onClick={() => { update({ invoice: { ...inv, paid: m } }); notify('سُجّل الدفع'); }}>{m}</button>
                ))}
              </div>
            </>
          ) : job.delivered ? (
            <>
              <h2>تم التسليم</h2>
              <p>استلمها {job.delivered.to} بتاريخ {gDate(job.delivered.date)}.</p>
              <Link className={s.btn} to={route.href('board')} go={() => route.go('board')}>العودة إلى اللوحة</Link>
            </>
          ) : (
            <form onSubmit={deliver} noValidate>
              <h2>تسليم السيارة</h2>
              <p className={x.hint}>راجع الأضرار المسجلة مع المستلم قبل التوقيع.</p>
              <CarDiagram marks={job.marks} />
              <label className={s.field}>
                <span>اسم المستلم</span>
                <input className={s.input} value={to} aria-invalid={!!error} onChange={(e) => setTo(e.target.value)} />
                {error && <em className={x.error}>{error}</em>}
              </label>
              <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جار التسليم…' : 'سلّم السيارة'}</button>
            </form>
          )}
        </section>
      </div>
    </>
  );
}

function InvoiceList({ jobs, route }: { jobs: Job[]; route: Route }) {
  const list = jobs.filter((j) => j.invoice);
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>الفواتير والتسليم</h1>
          <p>المحصّل حتى الآن {sar(list.filter((j) => j.invoice?.paid).reduce((a, j) => a + total(j.lines), 0))}</p>
        </div>
      </header>
      <div className={x.panel}>
        {list.length === 0 ? (
          <Empty icon="receipt" title="لم تصدر أي فاتورة" hint="أصدر فاتورة من بطاقة سيارة جاهزة." action={<Link className={s.btnPrimary} to={route.href('board')} go={() => route.go('board')}>اذهب إلى اللوحة</Link>} />
        ) : (
          <ul className={x.invList}>
            {list.map((j) => (
              <li key={j.id}>
                <Link to={route.href('invoice', j.id)} go={() => route.go('invoice', j.id)}>
                  <Plate value={j.plate} />
                  <span><strong>{j.owner}</strong><small>{j.invoice?.no}</small></span>
                  <b>{sar(total(j.lines))}</b>
                  <Tag t={j.delivered ? 'ok' : j.invoice?.paid ? 'info' : 'warn'}>{j.delivered ? 'سُلّمت' : j.invoice?.paid ? 'بانتظار التسليم' : 'غير مدفوعة'}</Tag>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/* ───────── المخزون ───────── */
function Parts({ parts, jobs, receive }: { parts: Part[]; jobs: Job[]; receive: (p: Part) => void }) {
  const [q, setQ] = useState('');
  const [low, setLow] = useState(false);
  const needed = (id: string) => jobs.filter((j) => !j.delivered && j.approval === 'approved').flatMap((j) => j.lines).filter((l) => l.partId === id && !l.issued).reduce((a, l) => a + l.qty, 0);
  const shown = parts.filter((p) => `${p.name} ${p.code}`.toLowerCase().includes(q.trim().toLowerCase()) && (!low || p.stock < Math.max(p.min, needed(p.id))));
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>مخزون القطع</h1>
          <p>المطلوب للبطاقات المعتمدة يظهر بجانب كل قطعة.</p>
        </div>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم القطعة أو رمزها" aria-label="بحث في القطع" />
        </label>
      </header>
      <button type="button" className={x.toggle} aria-pressed={low} onClick={() => setLow(!low)}>
        <Icon name={low ? 'check' : 'filter'} size={16} /> الناقصة فقط
      </button>
      <div className={x.panel}>
        {shown.length === 0 ? (
          <Empty icon="search" title="لا توجد قطع مطابقة" action={<button type="button" className={s.btn} onClick={() => { setQ(''); setLow(false); }}>مسح البحث والتصفية</button>} />
        ) : (
          <ul className={x.stock}>
            {shown.map((p) => {
              const n = needed(p.id);
              const short = p.stock < Math.max(p.min, n);
              return (
                <li key={p.id}>
                  <span><strong>{p.name}</strong><small><span className={s.num}>{p.code}</span>، {sar(p.price)}</small></span>
                  <span className={x.gauge} data-short={short}>
                    <b className={s.num}>{p.stock}</b>
                    <small>{short ? 'ناقص' : 'متوفر'}{n ? `، مطلوب ${n}` : ''}</small>
                  </span>
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => receive(p)}>استلم 5</button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'board', label: 'اللوحة', icon: 'grid' },
  { id: 'checkin', label: 'استلام', icon: 'car' },
  { id: 'invoice', label: 'الفواتير', icon: 'receipt' },
  { id: 'parts', label: 'القطع', icon: 'layers' },
];
const titles: Record<Page, string> = { board: 'بطاقات العمل', checkin: 'استلام سيارة', job: 'بطاقة العمل', invoice: 'الفواتير', parts: 'المخزون' };

export default function Warsha() {
  const { page, param, go, href } = useRoute('warsha', pages, pages[0]);
  const route: Route = { go, href };
  useTitle(`${titles[page]} — ورشة`);
  const [jobs, setJobs] = usePersisted<Job[]>('warsha:jobs', seedJobs);
  const [parts, setParts] = usePersisted<Part[]>('warsha:parts', seedParts);
  const [toast, notify] = useToast();
  const job = jobs.find((j) => j.id === param);

  const patch = (id: string, p: Partial<Job>) => setJobs((list) => list.map((j) => (j.id === id ? { ...j, ...p } : j)));
  const move = (j: Job, to: Stage) => {
    const why = blocker(j, to);
    if (why) return notify(why, 'err');
    patch(j.id, { status: to });
    notify(`انتقلت ${j.plate} إلى ${stageLabel(to)}`);
  };
  const create = (data: Omit<Job, 'id'>) => {
    const id = `wo-${Math.max(1040, ...jobs.map((j) => Number(j.id.slice(3)))) + 1}`;
    setJobs((list) => [...list, { ...data, id }]);
    notify('فُتحت بطاقة العمل');
    go('job', id);
  };
  const issueInvoice = (j: Job) => {
    patch(j.id, { invoice: { no: `INV-${j.id.slice(3)}`, date: todayIso() } });
    notify('صدرت الفاتورة');
    go('invoice', j.id);
  };

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}><Icon name="wrench" size={20} /> ورشة</span>
        <nav aria-label="أقسام النظام">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (page === 'job' && n.id === 'board')}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main} key={`${page}-${param}`}>
        {page === 'board' && <Board jobs={jobs} move={move} route={route} />}
        {page === 'checkin' && <CheckIn onCreate={create} />}
        {page === 'parts' && (
          <Parts
            parts={parts}
            jobs={jobs}
            receive={(p) => {
              setParts((list) => list.map((i) => (i.id === p.id ? { ...i, stock: i.stock + 5 } : i)));
              notify(`أضيفت 5 إلى رصيد ${p.name}`);
            }}
          />
        )}
        {page === 'invoice' && !param && <InvoiceList jobs={jobs} route={route} />}
        {page === 'invoice' && param && (job ? <Invoice job={job} update={(p) => patch(job.id, p)} notify={notify} route={route} /> : <Missing route={route} />)}
        {page === 'job' && !job && <Missing route={route} />}
        {page === 'job' && job && (
          <>
            <Link className={x.back} to={href('board')} go={() => go('board')}><Icon name="arrowR" size={16} /> اللوحة</Link>
            <header className={x.head}>
              <div>
                <h1>بطاقة {job.id.toUpperCase()}</h1>
                <p>{job.car}، {job.color}. {job.owner}، <span className={s.num}>{job.phone}</span></p>
              </div>
              <Plate value={job.plate} />
            </header>
            <ol className={x.track} aria-label="مراحل البطاقة">
              {stages.map((t, i) => {
                const at = job.status === 'delivered' ? stages.length : stages.findIndex((k) => k.id === job.status);
                return (
                  <li key={t.id} data-state={i < at ? 'done' : i === at ? 'now' : 'next'}>
                    <button type="button" aria-current={i === at ? 'step' : undefined} disabled={!!job.invoice} onClick={() => i !== at && move(job, t.id)}>
                      {i < at && <Icon name="check" size={14} />} {t.label}
                    </button>
                  </li>
                );
              })}
            </ol>
            {job.invoice ? (
              <Link className={`${s.btnPrimary} ${x.cta}`} to={href('invoice', job.id)} go={() => go('invoice', job.id)}>
                <Icon name="receipt" size={18} /> {job.delivered ? 'عرض الفاتورة' : 'الفاتورة والتسليم'}
              </Link>
            ) : job.status === 'ready' && job.approval === 'approved' ? (
              <button type="button" className={`${s.btnPrimary} ${x.cta}`} disabled={!!blocker(job, 'ready')} onClick={() => issueInvoice(job)}>
                <Icon name="receipt" size={18} /> أصدر الفاتورة
              </button>
            ) : null}
            <div className={x.split}>
              <section className={x.panel}>
                <h2>حالة الهيكل</h2>
                <p className={x.facts}>
                  <span>العداد <b className={s.num}>{job.km.toLocaleString('en-US')}</b> كم</span>
                  <span>الوقود <b className={s.num}>{job.fuel}%</b></span>
                  <span>الفني {job.tech}</span>
                </p>
                <p className={x.complaint}>{job.complaint}</p>
                <CarDiagram
                  marks={job.marks}
                  onAdd={job.invoice ? undefined : (mx, my, type) => patch(job.id, { marks: [...job.marks, { id: uid(), x: mx, y: my, type }] })}
                  onRemove={job.invoice ? undefined : (id) => patch(job.id, { marks: job.marks.filter((m) => m.id !== id) })}
                />
              </section>
              <Estimate key={job.id} job={job} parts={parts} update={(p) => patch(job.id, p)} setParts={setParts} notify={notify} />
            </div>
          </>
        )}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
