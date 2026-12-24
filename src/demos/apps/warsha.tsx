import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useState, type FormEvent, type PointerEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast, type Tone } from '../ui';
import x from './warsha.module.css';

const pages = ['board', 'checkin', 'job', 'invoice', 'parts', 'settings'] as const;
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
  answered?: string;
  sample?: boolean;
  invoice?: { no: string; date: string; paid?: string; fee?: number };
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

interface Shop {
  name: string;
  phone: string;
  vat: string;
  techs: string[];
}
const seedShop = (): Shop => ({ name: 'ورشة', phone: '', vat: '', techs: ['ماجد الحربي', 'سليم القحطاني', 'رائد العتيبي'] });
const VAT = 0.15;

/** Arabic-Indic and Persian digits to Latin, Arabic decimal separator to a dot */
const latin = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15)).replace(/٫/g, '.').replace(/[٬,]/g, '');

const seedParts = (): Part[] => [
  { id: 'p1', name: 'فحمات فرامل أمامية', code: 'BR-204', stock: 6, min: 3, price: 237.5 },
  { id: 'p2', name: 'فلتر زيت', code: 'FL-011', stock: 18, min: 6, price: 34.75 },
  { id: 'p3', name: 'زيت محرك 4 لتر', code: 'OL-540', stock: 11, min: 5, price: 164.5 },
  { id: 'p4', name: 'رادياتير', code: 'CL-118', stock: 0, min: 1, price: 689 },
  { id: 'p5', name: 'بطارية 70 أمبير', code: 'EL-070', stock: 4, min: 2, price: 418.25 },
  { id: 'p6', name: 'مساعد تعليق خلفي', code: 'SU-332', stock: 1, min: 2, price: 312.5 },
  { id: 'p7', name: 'مصباح أمامي', code: 'LT-021', stock: 1, min: 2, price: 538 },
  { id: 'p8', name: 'سير المولد', code: 'BT-087', stock: 7, min: 3, price: 94.25 },
];

const labor = (name: string, price: number): Line => ({ id: uid(), kind: 'labor', name, qty: 1, price });
const partLine = (p: Part, qty: number, issued = false): Line => ({ id: uid(), kind: 'part', name: p.name, qty, price: p.price, partId: p.id, issued });
const mark = (mx: number, my: number, type: DamageType): Mark => ({ id: uid(), x: mx, y: my, type });

function seedJobs(): Job[] {
  const t = todayIso();
  const p = seedParts();
  const [majed, saleem, raed] = seedShop().techs;
  const fleet = 'مؤسسة ركائز البناء للمقاولات العامة';
  const base = (n: number, days: number, due: number) => ({ id: `wo-${n}`, arrived: addDays(t, -days), promised: addDays(t, due), marks: [] as Mark[], lines: [] as Line[], approval: 'draft' as Approval, sample: true });
  const inv = (no: string, days: number, paid?: string) => ({ no, date: addDays(t, -days), paid });
  return [
    { ...base(1035, 21, -19), plate: 'ك ن د 57', car: 'هيونداي أكسنت 2019', color: 'أبيض', owner: 'سلطان الغامدي', phone: '0553018842', km: 118400, fuel: 50, complaint: 'تغيير زيت وفلتر', tech: raed, status: 'delivered', lines: [labor('أجرة يد تغيير الزيت', 45), partLine(p[2], 1, true), partLine(p[1], 1, true)], approval: 'approved', invoice: inv('26-0384', 19, 'شبكة'), delivered: { date: addDays(t, -19), to: 'سلطان الغامدي' } },
    { ...base(1036, 15, -12), plate: 'ب ع س 902', car: 'تويوتا كامري 2021', color: 'فضي', owner: 'منيرة القرني', phone: '0505562190', km: 92750, fuel: 75, complaint: 'البطارية تفضى بعد الوقوف', tech: saleem, status: 'delivered', lines: [labor('فحص كهرباء وتركيب', 85), partLine(p[4], 1, true)], approval: 'approved', invoice: inv('26-0385', 12, 'نقدا'), delivered: { date: addDays(t, -12), to: 'منيرة القرني' } },
    { ...base(1038, 9, -6), plate: 'ل ص م 3318', car: 'تويوتا هايلكس 2022', color: 'أبيض', owner: fleet, phone: '0554628830', km: 143900, fuel: 25, complaint: 'يصرّ مع الفرامل، خصوصا الصبح', tech: majed, status: 'ready', lines: [labor('أجرة يد الفرامل وخرط الأقراص', 180), partLine(p[0], 1, true)], approval: 'approved', invoice: inv('26-0386', 5) },
    { ...base(1041, 6, -2), plate: 'ح ط م 193', car: 'نيسان باترول 2016', color: 'رمادي', owner: 'نورة الشهري', phone: '0509876213', km: 232500, fuel: 25, complaint: 'الحرارة ترتفع بالزحمة والمكيف يضعف', tech: saleem, status: 'repair', marks: [mark(110, 62, 'dent'), mark(162, 250, 'scratch')], lines: [labor('أجرة يد دائرة التبريد', 427.96), partLine(p[3], 1, true)], approval: 'approved' },
    { ...base(1042, 5, -1), plate: 'ر ب ك 4821', car: 'تويوتا كامري 2021', color: 'أبيض', owner: 'فهد الدوسري', phone: '0551234870', km: 84200, fuel: 50, complaint: 'طقطقة من الخلف على المطبات', tech: majed, status: 'waiting', lines: [labor('أجرة يد المساعدات', 160), partLine(p[5], 2)], approval: 'approved' },
    { ...base(1043, 3, 1), plate: 'س ن ل 7754', car: 'تويوتا هايلكس 2022', color: 'أسود', owner: fleet, phone: '', km: 61800, fuel: 75, complaint: 'صيانة دورية مع اهتزاز خلفي', tech: raed, status: 'ready', marks: [mark(110, 392, 'dent')], lines: [labor('صيانة دورية', 150), partLine(p[2], 1, true), partLine(p[1], 1, true)], approval: 'approved' },
    { ...base(1044, 2, 1), plate: 'د ق و 62', car: 'هيونداي أكسنت 2019', color: 'أحمر', owner: 'ريم العنزي', phone: '0567712045', km: 147100, fuel: 50, complaint: 'المصباح الأمامي مكسور', tech: majed, status: 'diagnosis', marks: [mark(66, 40, 'crack')], lines: [labor('تركيب وضبط المصباح', 90), partLine(p[6], 1)], approval: 'sent' },
    { ...base(1045, 4, 0), plate: 'ط و ق 8', car: 'نيسان باترول 2016', color: 'أسود', owner: 'ماهر البقمي', phone: '0536640917', km: 268000, fuel: 25, complaint: 'تهريب زيت من تحت المكينة', tech: raed, status: 'diagnosis', lines: [labor('أجرة يد تغيير وجه المكينة', 689)], approval: 'rejected', answered: addDays(t, -2) },
    { ...base(1046, 0, 2), plate: 'أ ه ر 5518', car: 'هيونداي أكسنت 2019', color: 'فضي', owner: 'تركي السبيعي', phone: '0544098126', km: 176300, fuel: 25, complaint: 'يشغّل بصعوبة على البارد', tech: saleem, status: 'received' },
    { ...base(1047, 0, 3), plate: 'م ى ص 2207', car: 'تويوتا كامري 2021', color: 'أزرق', owner: 'هند الزهراني', phone: '0558820364', km: 22400, fuel: 100, complaint: 'فحص قبل السفر', tech: raed, status: 'received' },
  ];
}

const subtotal = (lines: Line[]) => lines.reduce((a, l) => a + l.qty * l.price, 0);
const round2 = (n: number) => Math.round(n * 100) / 100;
const vatOf = (lines: Line[]) => round2(subtotal(lines) * VAT);
const total = (lines: Line[]) => round2(subtotal(lines) + vatOf(lines));
/** A job closed without repair is billed for the inspection fee only */
const billed = (j: Job): Line[] => (j.invoice?.fee ? [{ id: 'fee', kind: 'labor', name: 'أجرة فحص', qty: 1, price: j.invoice.fee }] : j.lines);
const nextInvoiceNo = (jobs: Job[]) => `26-${String(Math.max(386, ...jobs.map((j) => Number(j.invoice?.no.slice(3) ?? 0))) + 1).padStart(4, '0')}`;

function estimateText(job: Job, shop: Shop) {
  return [
    `تقدير إصلاح من ${shop.name}`,
    `${job.car}، لوحة ${job.plate}`,
    ...job.lines.map((l) => `- ${l.name}${l.qty > 1 ? ` × ${l.qty}` : ''}: ${sar(l.qty * l.price, 2)}`),
    `الضريبة 15%: ${sar(vatOf(job.lines), 2)}`,
    `الإجمالي: ${sar(total(job.lines), 2)}`,
    'رد بكلمة موافق أو غير موافق',
  ].join('\n');
}

function PrintHead({ shop, title }: { shop: Shop; title: string }) {
  return (
    <div className={x.printHead}>
      <strong>{shop.name}</strong>
      {shop.phone && <span>جوال {shop.phone}</span>}
      {shop.vat && <span>الرقم الضريبي {shop.vat}</span>}
      <b>{title}</b>
    </div>
  );
}

/** سبب منع النقل إلى مرحلة، أو null إن كان مسموحا */
function blocker(j: Job, to: Stage): string | null {
  if (j.invoice) return 'صدرت الفاتورة، والكرت مقفل';
  if (j.delivered) return 'سُلّمت السيارة، والكرت مقفل';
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
            <div className={x.seg} role="group" aria-label="نوع الضرر">
              {(Object.keys(damageLabel) as DamageType[]).map((k) => (
                <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)}>
                  {damageLabel[k]}
                </button>
              ))}
            </div>
            <p className={`${x.hint} ${x.noPrint}`}>اضغط على الرسم أو اختر الموضع</p>
            <div className={x.inline}>
              <select className={x.input} aria-label="موضع الضرر" value={zone} onChange={(e) => setZone(Number(e.target.value))}>
                {zones.map((z, i) => (
                  <option key={z.name} value={i}>{z.name}</option>
                ))}
              </select>
              <button type="button" className={x.btn} onClick={() => onAdd(zones[zone].x, zones[zone].y, type)}>أضف علامة</button>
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

/** Coloured status text */
function Status({ t, children }: { t: Tone; children: ReactNode }) {
  return <span className={x.status} data-t={t}>{children}</span>;
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p className={x.hint}>{hint}</p>}
      {action}
    </div>
  );
}

/** The tag hung on the car keys: plate and order number, then a tear-off stub */
function KeyTag({ job }: { job: Job }) {
  return (
    <div className={x.keyTag}>
      <span className={x.hole} aria-hidden="true" />
      <div className={x.tagMain}>
        <Plate value={job.plate} />
        <small className={s.num}>{job.id.toUpperCase()}</small>
      </div>
      <div className={x.stub}>
        {job.delivered ? (
          <>
            <strong>{job.delivered.to}</strong>
            <small>استلمها {gDate(job.delivered.date)}</small>
          </>
        ) : (
          <>
            <small>المرحلة</small>
            <strong>{stageLabel(job.status)}</strong>
          </>
        )}
      </div>
    </div>
  );
}

function Missing({ route }: { route: Route }) {
  return (
    <>
      <h1>الكرت غير موجود</h1>
      <Blank title="لا يوجد كرت عمل بهذا الرقم" hint="ارجع إلى اللوحة وافتح الكرت منها" action={<Link className={`${x.btn} ${x.primary}`} to={route.href('board')} go={() => route.go('board')}>العودة إلى اللوحة</Link>} />
    </>
  );
}

/* ───────── لوحة الكروت ───────── */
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
          <h1>كروت العمل</h1>
          <p>{arCount(active.length, 'سيارة واحدة', 'سيارتان', 'سيارات', 'سيارة')} داخل الورشة، المتأخرة <span className={s.num}>{active.filter((j) => j.promised < today && j.status !== 'ready').length}</span></p>
        </div>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="لوحة أو اسم العميل" aria-label="بحث في الكروت" />
        </label>
      </header>
      {needle && shown.length === 0 ? (
        <Blank title="لا توجد نتائج" hint="جرّب رقم لوحة أو اسما آخر." action={<button type="button" className={x.btn} onClick={() => setQ('')}>مسح البحث</button>} />
      ) : (
        <div>
          <div className={x.laneTabs} role="group" aria-label="المرحلة المعروضة">
            {stages.map((t) => (
              <button key={t.id} type="button" aria-pressed={focus === t.id} onClick={() => setFocus(t.id)}>
                {t.label} <span className={s.num}>{shown.filter((j) => j.status === t.id).length}</span>
              </button>
            ))}
          </div>
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.board}`}>
              <thead>
                <tr>
                  <th scope="col">اللوحة</th>
                  <th scope="col">السيارة والشكوى</th>
                  <th scope="col">العميل</th>
                  <th scope="col">الفني</th>
                  <th scope="col">موعد التسليم</th>
                  <th scope="col">المرحلة</th>
                  <th scope="col">الإجراء</th>
                </tr>
              </thead>
              {stages.map((t, i) => {
                const list = shown.filter((j) => j.status === t.id);
                const next = stages[i + 1];
                return (
                  <tbody key={t.id} data-focus={focus === t.id}>
                    <tr className={x.group}>
                      <th colSpan={7} scope="rowgroup">{t.label}<span className={s.num}>{list.length}</span></th>
                    </tr>
                    {list.length === 0 && (
                      <tr className={x.none}>
                        <td colSpan={7}>لا سيارات في هذه المرحلة</td>
                      </tr>
                    )}
                    {list.map((j) => (
                      <tr key={j.id} className={x.job}>
                        <td><Plate value={j.plate} /></td>
                        <td className={x.carCell}>
                          <Link to={route.href('job', j.id)} go={() => route.go('job', j.id)}>{j.car}، {j.color}</Link>
                          <small>{j.complaint}</small>
                        </td>
                        <td>{j.owner}</td>
                        <td>{j.tech}</td>
                        <td>
                          {gDate(j.promised)}
                          {j.promised < today && j.status !== 'ready' ? <small><Status t="bad">متأخرة</Status></small> : j.approval === 'sent' ? <small><Status t="warn">بانتظار الموافقة</Status></small> : null}
                        </td>
                        <td>
                          <select value={j.status} disabled={!!j.invoice} aria-label={`مرحلة السيارة ${j.plate}`} onChange={(e) => move(j, e.target.value as Stage)}>
                            {stages.map((o) => (
                              <option key={o.id} value={o.id}>{o.label}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          {next && !j.invoice ? (
                            <button type="button" className={x.btn} aria-label={`تقديم ${j.plate} إلى ${next.label}`} onClick={() => move(j, next.id)}>إلى {next.label}</button>
                          ) : (
                            <Link to={route.href(j.invoice ? 'invoice' : 'job', j.id)} go={() => route.go(j.invoice ? 'invoice' : 'job', j.id)}>{j.invoice ? 'الفاتورة' : 'فتح الكرت'}</Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        </div>
      )}
    </>
  );
}

/* ───────── استلام سيارة ───────── */
const blank = { plate: '', model: '', year: '', color: '', owner: '', phone: '', km: '', fuel: 50, complaint: '', tech: '', promised: '' };

function CheckIn({ techs, onCreate }: { techs: string[]; onCreate: (j: Omit<Job, 'id'>) => void }) {
  const [f, setF] = useState(() => ({ ...blank, tech: techs[0] ?? '', promised: addDays(todayIso(), 2) }));
  const [marks, setMarks] = useState<Mark[]>([]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = (k: keyof typeof blank, v: string | number) => setF((p) => ({ ...p, [k]: v }));
  const errors: Partial<Record<keyof typeof blank, string>> = {};
  if (f.plate.trim().length < 4) errors.plate = 'اكتب رقم اللوحة كاملا';
  if (f.model.trim().length < 3) errors.model = 'اكتب الماركة والموديل';
  if (f.promised < todayIso()) errors.promised = 'اختر تاريخ اليوم أو بعده';
  if (!/^(19|20)\d\d$/.test(latin(f.year))) errors.year = 'سنة من 4 أرقام';
  if (!f.color.trim()) errors.color = 'اكتب لون السيارة';
  if (f.owner.trim().length < 3) errors.owner = 'اكتب اسم العميل';
  if (f.phone.trim() && !/^05\d{8}$/.test(latin(f.phone).trim())) errors.phone = 'اكتب 10 أرقام تبدأ بـ 05 أو اتركه فارغا';
  if (!/^\d{1,7}$/.test(latin(f.km))) errors.km = 'اكتب قراءة العداد بالأرقام';
  if (f.complaint.trim().length < 5) errors.complaint = 'صف شكوى العميل باختصار';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length) return;
    run(() => onCreate({ plate: f.plate.trim(), car: `${f.model.trim()} ${latin(f.year)}`, color: f.color.trim(), owner: f.owner.trim(), phone: latin(f.phone).trim(), km: Number(latin(f.km)), fuel: f.fuel, complaint: f.complaint.trim(), tech: f.tech, status: 'received', arrived: todayIso(), promised: f.promised, marks, lines: [], approval: 'draft' }));
  };
  const field = (k: 'plate' | 'model' | 'year' | 'color' | 'owner' | 'phone' | 'km', label: string, mode: 'text' | 'numeric' | 'tel' = 'text') => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} inputMode={mode} value={f[k]} aria-invalid={tried && !!errors[k]} onChange={(e) => set(k, e.target.value)} />
      {tried && errors[k] && <em className={x.error}>{errors[k]}</em>}
    </label>
  );
  return (
    <form onSubmit={submit} noValidate>
      <header className={x.head}>
        <h1>استلام سيارة</h1>
      </header>
      <div className={x.intake}>
        <section className={x.section}>
          <h2>العميل</h2>
          <div className={x.formGrid}>
            {field('owner', 'اسم العميل')}
            {field('phone', 'رقم الجوال (اختياري)', 'tel')}
          </div>
        </section>
        <section className={x.section}>
          <h2>السيارة</h2>
          <div className={x.formGrid}>
            {field('plate', 'رقم اللوحة')}
            {field('model', 'الماركة والموديل')}
            {field('year', 'سنة الصنع', 'numeric')}
            {field('color', 'اللون')}
            {field('km', 'قراءة العداد (كم)', 'numeric')}
            <label className={x.field}>
              <span>الفني المسؤول</span>
              <select className={x.input} value={f.tech} onChange={(e) => set('tech', e.target.value)}>
                {techs.length === 0 && <option value="">بدون فني</option>}
                {techs.map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
            <label className={x.field}>
              <span>موعد التسليم</span>
              <input type="date" className={x.input} value={f.promised} aria-invalid={tried && !!errors.promised} onChange={(e) => set('promised', e.target.value)} />
              {tried && errors.promised && <em className={x.error}>{errors.promised}</em>}
            </label>
          </div>
          <label className={x.fuel}>
            <span className={x.label}>مستوى الوقود <b className={s.num}>{f.fuel}%</b></span>
            <input type="range" min={0} max={100} step={25} value={f.fuel} onChange={(e) => set('fuel', Number(e.target.value))} />
          </label>
        </section>
        <section className={x.section}>
          <h2>الشكوى</h2>
          <label className={x.field}>
            <span>شكوى العميل</span>
            <textarea className={x.input} rows={3} value={f.complaint} aria-invalid={tried && !!errors.complaint} onChange={(e) => set('complaint', e.target.value)} />
            {tried && errors.complaint && <em className={x.error}>{errors.complaint}</em>}
          </label>
        </section>
        <section className={`${x.section} ${x.body}`}>
          <h2>حالة الهيكل عند الاستلام</h2>
          <CarDiagram marks={marks} onAdd={(mx, my, type) => setMarks((m) => [...m, { id: uid(), x: mx, y: my, type }])} onRemove={(id) => setMarks((m) => m.filter((k) => k.id !== id))} />
        </section>
        <div className={x.section}>
          <button type="submit" className={`${x.btn} ${x.primary} ${x.wide}`} disabled={pending}>{pending ? 'جار فتح الكرت…' : 'افتح كرت العمل'}</button>
        </div>
      </div>
    </form>
  );
}

/* ───────── كرت العمل والتقدير ───────── */
/** Table footer: subtotal, VAT and total under the amount column */
function Sums({ lines, label, span, tail }: { lines: Line[]; label: string; span: number; tail?: boolean }) {
  const rows: [string, number][] = [['المجموع قبل الضريبة', subtotal(lines)], ['ضريبة القيمة المضافة 15%', vatOf(lines)], [label, total(lines)]];
  return (
    <tfoot>
      {rows.map(([name, value]) => (
        <tr key={name}>
          <th scope="row" colSpan={span}>{name}</th>
          <td className={x.money}>{sar(value, 2)}</td>
          {tail && <td />}
        </tr>
      ))}
    </tfoot>
  );
}

function Estimate({ job, shop, parts, update, setParts, notify }: { job: Job; shop: Shop; parts: Part[]; update: (patch: Partial<Job>) => void; setParts: (fn: (p: Part[]) => Part[]) => void; notify: Notify }) {
  const [kind, setKind] = useState<'part' | 'labor'>('part');
  const [partId, setPartId] = useState(parts[0]?.id ?? '');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [qty, setQty] = useState('1');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<Line | null>(null);
  const locked = !!job.invoice || !!job.delivered;

  const reopened = (): Partial<Job> => (job.status === 'received' || job.status === 'diagnosis' ? {} : { status: 'diagnosis' });
  const add = (e: FormEvent) => {
    e.preventDefault();
    let line: Line;
    if (kind === 'part') {
      const p = parts.find((i) => i.id === partId) ?? parts[0];
      const n = Number(latin(qty));
      if (!p) return setError('أضف قطعة من صفحة القطع أولا');
      if (!Number.isInteger(n) || n < 1 || n > 20) return setError('الكمية من 1 إلى 20');
      line = partLine(p, n);
    } else {
      const price = Number(latin(amount));
      if (name.trim().length < 3) return setError('اكتب وصف العمل');
      if (!(price > 0)) return setError('اكتب أجرة أكبر من صفر');
      line = labor(name.trim(), price);
    }
    setError('');
    setName('');
    setAmount('');
    update({ lines: [...job.lines, line], approval: 'draft', ...reopened() });
    if (job.approval !== 'draft') notify('تغيّر التقدير، أرسله للعميل من جديد');
  };
  const shift = (l: Line, delta: number) => setParts((list) => list.map((p) => (p.id === l.partId ? { ...p, stock: p.stock + delta } : p)));
  const issue = (l: Line) => {
    const p = parts.find((i) => i.id === l.partId);
    if (!p || p.stock < l.qty) return notify(`الرصيد ${p?.stock ?? 0}، استلم قطعة أولا`, 'err');
    shift(l, -l.qty);
    update({ lines: job.lines.map((k) => (k.id === l.id ? { ...k, issued: true } : k)) });
    notify(`صُرفت ${l.name} من المخزون`);
  };
  const remove = (l: Line) => {
    if (l.issued) shift(l, l.qty);
    update({ lines: job.lines.filter((k) => k.id !== l.id), approval: 'draft', ...reopened() });
    setRemoving(null);
    notify('حُذف البند من التقدير');
  };
  const answer = (approval: 'approved' | 'rejected') => {
    update({ approval, answered: todayIso() });
    notify(approval === 'approved' ? 'سُجّلت موافقة العميل' : 'سُجّل رفض العميل', approval === 'approved' ? 'ok' : 'err');
  };

  const copy = () => {
    const failed = () => notify('تعذر النسخ، استخدم رابط واتساب', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(estimateText(job, shop)).then(() => {
      update({ approval: 'sent' });
      notify('نُسخ التقدير، الصقه في محادثة العميل');
    }, failed);
  };

  return (
    <section className={x.col}>
      <div className={x.colHead}>
        <h2>التقدير والقطع</h2>
        <Status t={approvalInfo[job.approval].t}>{approvalInfo[job.approval].label}</Status>
      </div>
      {job.lines.length === 0 ? (
        <Blank title="التقدير فارغ" hint="أضف أجرة العمل والقطع المطلوبة بعد الفحص." />
      ) : (
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.estimate}`}>
            <thead>
              <tr>
                <th scope="col">البند</th>
                <th scope="col">الكمية</th>
                <th scope="col" className={x.money}>السعر</th>
                <th scope="col" className={x.money}>المبلغ</th>
                <th scope="col">الإجراء</th>
              </tr>
            </thead>
            <tbody>
              {job.lines.map((l) => {
                const stock = parts.find((p) => p.id === l.partId)?.stock ?? 0;
                return (
                  <tr key={l.id}>
                    <td>
                      {l.name}
                      <small>{l.kind === 'labor' ? 'أجرة يد' : l.issued ? 'صُرفت' : stock < l.qty ? 'غير متوفرة بالمخزون' : 'لم تُصرف'}</small>
                    </td>
                    <td><span className={s.num}>{l.qty}</span></td>
                    <td className={x.money}>{sar(l.price, 2)}</td>
                    <td className={x.money}>{sar(l.qty * l.price, 2)}</td>
                    <td>
                      <div className={x.row}>
                        {l.kind === 'part' && !l.issued && job.approval === 'approved' && !locked && (
                          <button type="button" className={x.btn} onClick={() => issue(l)}>اصرف القطعة</button>
                        )}
                        {!locked && (
                          <button type="button" className={x.iconBtn} aria-label={`حذف ${l.name}`} onClick={() => setRemoving(l)}>
                            <Icon name="trash" size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <Sums lines={job.lines} label="الإجمالي" span={3} tail />
          </table>
        </div>
      )}
      {!locked && (
        <>
          <form className={x.addLine} onSubmit={add} noValidate>
            <div className={x.seg} role="group" aria-label="نوع البند">
              <button type="button" aria-pressed={kind === 'part'} onClick={() => setKind('part')}>قطعة</button>
              <button type="button" aria-pressed={kind === 'labor'} onClick={() => setKind('labor')}>أجرة يد</button>
            </div>
            <div className={x.inline}>
              {kind === 'part' ? (
                <>
                  <select className={x.input} aria-label="القطعة" value={partId} onChange={(e) => setPartId(e.target.value)}>
                    {parts.map((p) => <option key={p.id} value={p.id}>{p.name} (الرصيد {p.stock})</option>)}
                  </select>
                  <input className={`${x.input} ${x.narrow}`} inputMode="numeric" aria-label="الكمية" value={qty} onChange={(e) => setQty(e.target.value)} />
                </>
              ) : (
                <>
                  <input className={x.input} aria-label="وصف العمل" placeholder="وصف العمل" value={name} onChange={(e) => setName(e.target.value)} />
                  <input className={`${x.input} ${x.narrow}`} inputMode="decimal" aria-label="الأجرة بالريال" placeholder="الأجرة" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </>
              )}
              <button type="submit" className={x.btn}>أضف البند</button>
            </div>
            {error && <em className={x.error} role="alert">{error}</em>}
          </form>
          {job.lines.length > 0 && job.approval !== 'approved' && (
            <div className={x.send}>
              <button type="button" className={`${x.btn} ${x.primary} ${x.wide}`} onClick={copy}>
                <Icon name="send" size={18} /> انسخ التقدير للواتساب
              </button>
              <a className={x.waLink} href={`https://wa.me/${job.sample || !job.phone ? '' : `966${job.phone.slice(1)}`}?text=${encodeURIComponent(estimateText(job, shop))}`} target="_blank" rel="noreferrer" onClick={() => update({ approval: 'sent' })}>افتح واتساب</a>
              {job.approval === 'sent' && (
                <div className={x.row}>
                  <button type="button" className={x.btn} onClick={() => answer('approved')}>وافق</button>
                  <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => answer('rejected')}>رفض</button>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {job.answered && (job.approval === 'approved' || job.approval === 'rejected') && <p className={x.hint}>رد العميل بتاريخ {gDate(job.answered)}</p>}
      {removing && (
        <Dialog title="حذف بند من التقدير" onClose={() => setRemoving(null)}>
          <p>سيُحذف «{removing.name}» وتلزم موافقة العميل من جديد.{removing.issued ? ' وتعود القطعة إلى المخزون.' : ''}</p>
          <div className={x.row}>
            <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => remove(removing)}>احذف البند</button>
            <button type="button" className={x.btn} onClick={() => setRemoving(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

/* ───────── الفاتورة والتسليم ───────── */
function Invoice({ job, shop, update, notify, route }: { job: Job; shop: Shop; update: (patch: Partial<Job>) => void; notify: Notify; route: Route }) {
  const [to, setTo] = useState(job.owner);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const inv = job.invoice;
  if (!inv) {
    return (
      <>
        <h1>لا توجد فاتورة بعد</h1>
        <Blank title={`السيارة ${job.plate} بلا فاتورة`} hint="أصدرها من كرت العمل بعد ما تجهز السيارة" action={<Link className={`${x.btn} ${x.primary}`} to={route.href('job', job.id)} go={() => route.go('job', job.id)}>افتح كرت العمل</Link>} />
      </>
    );
  }
  const deliver = (e: FormEvent) => {
    e.preventDefault();
    if (to.trim().length < 3) return setError('اكتب اسم مستلم السيارة');
    setError('');
    run(() => {
      update({ status: 'delivered', delivered: { date: todayIso(), to: to.trim() } });
      notify('سُلّمت السيارة وأُغلق الكرت');
    });
  };
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>فاتورة {inv.no}</h1>
          <p>{gDate(inv.date, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <Status t={inv.paid ? 'ok' : 'warn'}>{inv.paid ? `مدفوعة: ${inv.paid}` : 'غير مدفوعة'}</Status>
      </header>
      <div className={`${x.columns} ${x.invoice}`}>
        <article className={`${x.paper} ${x.printArea}`}>
          <PrintHead shop={shop} title={`فاتورة ${inv.no}، ${gDate(inv.date)}`} />
          <div className={x.paperHead}>
            <strong>{shop.name}</strong>
            <KeyTag job={job} />
          </div>
          <p>{job.owner}، <span className={s.num}>{job.phone || 'لم يُسجّل'}</span></p>
          <p>{job.car}، {job.color}</p>
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">البند</th>
                  <th scope="col">الكمية</th>
                  <th scope="col" className={x.money}>المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {billed(job).map((l) => (
                  <tr key={l.id}>
                    <td>{l.name}</td>
                    <td><span className={s.num}>{l.qty}</span></td>
                    <td className={x.money}>{sar(l.qty * l.price, 2)}</td>
                  </tr>
                ))}
              </tbody>
              <Sums lines={billed(job)} label="المطلوب" span={2} />
            </table>
          </div>
          <p className={x.sign}>توقيع المستلم</p>
          <button type="button" className={x.btn} onClick={() => window.print()}>اطبع الفاتورة</button>
        </article>
        <section className={x.side}>
          {!inv.paid ? (
            <>
              <h2>تسجيل الدفع</h2>
              <div className={x.pay}>
                {['شبكة', 'نقدا', 'تحويل'].map((m) => (
                  <button key={m} type="button" className={x.btn} onClick={() => { update({ invoice: { ...inv, paid: m } }); notify('سُجّل الدفع'); }}>سجّل الدفع {m}</button>
                ))}
              </div>
            </>
          ) : job.delivered ? (
            <>
              <h2>تم التسليم</h2>
              <p>استلمها {job.delivered.to} بتاريخ {gDate(job.delivered.date)}.</p>
              <Link className={x.btn} to={route.href('board')} go={() => route.go('board')}>العودة إلى اللوحة</Link>
            </>
          ) : (
            <form onSubmit={deliver} noValidate>
              <h2>تسليم السيارة</h2>
              <CarDiagram marks={job.marks} />
              <button type="button" className={x.btn} onClick={() => update({ invoice: { ...inv, paid: undefined } })}>تراجع عن الدفع</button>
              <label className={x.field}>
                <span>اسم المستلم</span>
                <input className={x.input} value={to} aria-invalid={!!error} onChange={(e) => setTo(e.target.value)} />
                {error && <em className={x.error}>{error}</em>}
              </label>
              <button type="submit" className={`${x.btn} ${x.primary} ${x.wide}`} disabled={pending}>{pending ? 'جار التسليم…' : 'سلّم السيارة'}</button>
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
        <h1>الفواتير والتسليم</h1>
      </header>
      {list.length === 0 ? (
        <Blank title="لم تصدر أي فاتورة" hint="أصدر فاتورة من كرت سيارة جاهزة" action={<Link className={`${x.btn} ${x.primary}`} to={route.href('board')} go={() => route.go('board')}>اذهب إلى اللوحة</Link>} />
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">الفاتورة</th>
                <th scope="col">العميل</th>
                <th scope="col">الحالة</th>
                <th scope="col" className={x.money}>المبلغ</th>
              </tr>
            </thead>
            <tbody>
              {list.map((j) => (
                <tr key={j.id}>
                  <td><Link to={route.href('invoice', j.id)} go={() => route.go('invoice', j.id)}><span className={s.num}>{j.invoice?.no}</span></Link></td>
                  <td>{j.owner}<small>{j.plate}</small></td>
                  <td><Status t={j.delivered ? 'ok' : j.invoice?.paid ? 'info' : 'warn'}>{j.delivered ? 'سُلّمت' : j.invoice?.paid ? 'بانتظار التسليم' : 'غير مدفوعة'}</Status></td>
                  <td className={x.money}>{sar(total(billed(j)), 2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={3}>المحصّل</th>
                <td className={x.money}>{sar(list.filter((j) => j.invoice?.paid).reduce((a, j) => a + total(billed(j)), 0), 2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── المخزون ───────── */
function Parts({ parts, jobs, receive, addPart }: { parts: Part[]; jobs: Job[]; receive: (p: Part, n: number) => void; addPart: (p: Omit<Part, 'id'>) => void }) {
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [np, setNp] = useState({ name: '', code: '', stock: '', min: '', price: '' });
  const [error, setError] = useState('');
  const create = (e: FormEvent) => {
    e.preventDefault();
    const [stock, min, price] = [np.stock, np.min, np.price].map((v) => Number(latin(v) || NaN));
    if (np.name.trim().length < 3 || !np.code.trim()) return setError('اكتب اسم القطعة ورمزها');
    if (![stock, min].every((n) => Number.isInteger(n) && n >= 0) || !(price > 0)) return setError('اكتب الرصيد والحد الأدنى والسعر بالأرقام');
    addPart({ name: np.name.trim(), code: np.code.trim(), stock, min, price });
    setNp({ name: '', code: '', stock: '', min: '', price: '' });
    setError('');
  };
  const [q, setQ] = useState('');
  const [low, setLow] = useState(false);
  const needed = (id: string) => jobs.filter((j) => !j.delivered && j.approval === 'approved').flatMap((j) => j.lines).filter((l) => l.partId === id && !l.issued).reduce((a, l) => a + l.qty, 0);
  const shown = parts.filter((p) => `${p.name} ${p.code}`.toLowerCase().includes(q.trim().toLowerCase()) && (!low || p.stock < Math.max(p.min, needed(p.id))));
  return (
    <>
      <header className={x.head}>
        <h1>مخزون القطع</h1>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم القطعة أو رمزها" aria-label="بحث في القطع" />
        </label>
      </header>
      <label className={x.check}>
        <input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} />
        الناقصة فقط
      </label>
      {shown.length === 0 ? (
        <Blank title="لا توجد قطع مطابقة" action={<button type="button" className={x.btn} onClick={() => { setQ(''); setLow(false); }}>مسح البحث والتصفية</button>} />
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">الرمز</th>
                <th scope="col">القطعة</th>
                <th scope="col">الرصيد</th>
                <th scope="col">الحد الأدنى</th>
                <th scope="col">المطلوب</th>
                <th scope="col" className={x.money}>السعر</th>
                <th scope="col">استلام</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => {
                const n = needed(p.id);
                const short = p.stock < Math.max(p.min, n);
                return (
                  <tr key={p.id}>
                    <td><span className={s.num}>{p.code}</span></td>
                    <td>{p.name}</td>
                    <td className={short ? x.short : undefined}><span className={s.num}>{p.stock}</span>{short && ' ناقص'}</td>
                    <td><span className={s.num}>{p.min}</span></td>
                    <td><span className={s.num}>{n}</span></td>
                    <td className={x.money}>{sar(p.price, 2)}</td>
                    <td>
                      <div className={x.receive}>
                        <input className={`${x.input} ${x.narrow}`} inputMode="numeric" aria-label={`كمية استلام ${p.name}`} value={counts[p.id] ?? '1'} onChange={(e) => setCounts({ ...counts, [p.id]: e.target.value })} />
                        <button type="button" className={x.btn} onClick={() => receive(p, Number(latin(counts[p.id] ?? '1')))}>استلم الكمية</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <form className={x.newPart} onSubmit={create} noValidate>
        <h2>قطعة جديدة</h2>
        <div className={x.formGrid}>
          {([['name', 'اسم القطعة'], ['code', 'الرمز'], ['stock', 'الرصيد (حبة)'], ['min', 'الحد الأدنى (حبة)'], ['price', 'السعر (ر.س)']] as const).map(([k, label]) => (
            <label key={k} className={x.field}>
              <span>{label}</span>
              <input className={x.input} inputMode={k === 'price' ? 'decimal' : k === 'stock' || k === 'min' ? 'numeric' : 'text'} value={np[k]} onChange={(e) => setNp({ ...np, [k]: e.target.value })} />
            </label>
          ))}
        </div>
        {error && <em className={x.error} role="alert">{error}</em>}
        <button type="submit" className={`${x.btn} ${x.primary}`}>أضف القطعة</button>
      </form>
    </>
  );
}

/* ───────── Shop settings ───────── */
function Settings({ shop, save }: { shop: Shop; save: (v: Shop) => void }) {
  const [f, setF] = useState({ ...shop, techs: shop.techs.join('\n') });
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (f.name.trim().length < 3) return setError('اكتب اسم الورشة');
    setError('');
    save({ name: f.name.trim(), phone: latin(f.phone).trim(), vat: latin(f.vat).trim(), techs: [...new Set(f.techs.split('\n').map((v) => v.trim()).filter(Boolean))] });
  };
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>بيانات الورشة</h1>
        </div>
      </header>
      <form className={x.settings} onSubmit={submit} noValidate>
        {([['name', 'اسم الورشة'], ['phone', 'الجوال'], ['vat', 'الرقم الضريبي']] as const).map(([k, label]) => (
          <label key={k} className={x.field}>
            <span>{label}</span>
            <input className={x.input} inputMode={k === 'name' ? 'text' : k === 'phone' ? 'tel' : 'numeric'} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </label>
        ))}
        <label className={x.field}>
          <span>الفنيون (اسم في كل سطر)</span>
          <textarea className={x.input} rows={4} value={f.techs} onChange={(e) => setF({ ...f, techs: e.target.value })} />
        </label>
        {error && <em className={x.error} role="alert">{error}</em>}
        <button type="submit" className={`${x.btn} ${x.primary}`}>احفظ البيانات</button>
      </form>
    </>
  );
}

const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'board', label: 'اللوحة', icon: 'grid' },
  { id: 'checkin', label: 'استلام', icon: 'car' },
  { id: 'invoice', label: 'الفواتير', icon: 'receipt' },
  { id: 'parts', label: 'القطع', icon: 'layers' },
];
const titles: Record<Page, string> = { board: 'كروت العمل', checkin: 'استلام سيارة', job: 'كرت العمل', invoice: 'الفواتير', parts: 'المخزون', settings: 'بيانات الورشة' };

export default function Warsha() {
  const { page, param, go, href } = useRoute('warsha', pages, pages[0]);
  const route: Route = { go, href };
  useTitle(`${titles[page]} | ورشة`);
  const [jobs, setJobs] = usePersisted<Job[]>('warsha:jobs:v2', seedJobs);
  const [parts, setParts] = usePersisted<Part[]>('warsha:parts:v2', seedParts);
  const [shop, setShop] = usePersisted<Shop>('warsha:shop', seedShop);
  const [fee, setFee] = useState('');
  const [toast, notify] = useToast();
  const job = jobs.find((j) => j.id === param);

  // keeps the visitor's own cards and parts, and any seeded part their cards still use
  useStartBlank(() => {
    const own = jobs.filter((j) => !j.sample);
    const used = new Set(own.flatMap((j) => j.lines.map((l) => l.partId)));
    setJobs(own);
    setParts((list) => list.filter((p) => !/^p[1-8]$/.test(p.id) || used.has(p.id)));
    if (JSON.stringify(shop) === JSON.stringify(seedShop())) setShop({ name: 'ورشتي', phone: '', vat: '', techs: [] });
    setFee('');
    go('board');
  });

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
    notify('فُتح كرت العمل');
    go('job', id);
  };
  const issueInvoice = (j: Job) => {
    patch(j.id, { invoice: { no: nextInvoiceNo(jobs), date: todayIso() } });
    notify('صدرت الفاتورة');
    go('invoice', j.id);
  };

  const closeRejected = (j: Job) => {
    const amount = Number(latin(fee).trim() || 0);
    if (!(amount >= 0)) return notify('اكتب أجرة الفحص بالأرقام أو اتركها فارغة', 'err');
    setParts((list) => list.map((p) => ({ ...p, stock: p.stock + j.lines.filter((l) => l.issued && l.partId === p.id).reduce((a, l) => a + l.qty, 0) })));
    const lines = j.lines.map((l) => ({ ...l, issued: false }));
    setFee('');
    if (amount > 0) {
      patch(j.id, { lines, status: 'ready', invoice: { no: nextInvoiceNo(jobs), date: todayIso(), fee: amount } });
      go('invoice', j.id);
    } else {
      patch(j.id, { lines, status: 'delivered', delivered: { date: todayIso(), to: j.owner } });
      notify('سُلّمت السيارة وأُغلق الكرت');
    }
  };

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}><Icon name="wrench" size={20} /> {shop.name}</span>
        <Link className={x.shopLink} to={href('settings')} go={() => go('settings')} current={page === 'settings'}>بيانات الورشة</Link>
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
        {page === 'checkin' && <CheckIn techs={shop.techs} onCreate={create} />}
        {page === 'settings' && <Settings shop={shop} save={(v) => { setShop(v); notify('حُفظت البيانات'); }} />}
        {page === 'parts' && (
          <Parts
            parts={parts}
            jobs={jobs}
            addPart={(p) => {
              setParts((list) => [...list, { ...p, id: uid() }]);
              notify(`أُضيفت القطعة: ${p.name}`);
            }}
            receive={(p, n) => {
              if (!Number.isInteger(n) || n < 1) return notify('اكتب كمية من 1 فأكثر', 'err');
              setParts((list) => list.map((i) => (i.id === p.id ? { ...i, stock: i.stock + n } : i)));
              notify(`استلمت ${arCount(n, 'حبة واحدة', 'حبتين', 'حبات', 'حبة')} من ${p.name}`);
            }}
          />
        )}
        {page === 'invoice' && !param && <InvoiceList jobs={jobs} route={route} />}
        {page === 'invoice' && param && (job ? <Invoice job={job} shop={shop} update={(p) => patch(job.id, p)} notify={notify} route={route} /> : <Missing route={route} />)}
        {page === 'job' && !job && <Missing route={route} />}
        {page === 'job' && job && (
          <div className={x.printArea}>
            <PrintHead shop={shop} title={`كرت عمل ${job.id.toUpperCase()}`} />
            <Link className={x.back} to={href('board')} go={() => go('board')}><Icon name="arrowR" size={16} /> اللوحة</Link>
            <header className={x.head}>
              <div>
                <h1>كرت {job.id.toUpperCase()}</h1>
                <p>{job.car}، {job.color}. {job.owner}، <span className={s.num}>{job.phone || 'لم يُسجّل'}</span></p>
              </div>
              <KeyTag job={job} />
            </header>
            <ol className={x.track} aria-label="مراحل الكرت">
              {stages.map((t, i) => {
                const at = job.status === 'delivered' ? stages.length : stages.findIndex((k) => k.id === job.status);
                return (
                  <li key={t.id} data-state={i < at ? 'done' : i === at ? 'now' : 'next'}>
                    <button type="button" aria-current={i === at ? 'step' : undefined} disabled={!!job.invoice || !!job.delivered} onClick={() => i !== at && move(job, t.id)}>
                      {i < at && <Icon name="check" size={14} />} {t.label}
                    </button>
                  </li>
                );
              })}
            </ol>
            {job.invoice ? (
              <Link className={`${x.btn} ${x.primary} ${x.cta}`} to={href('invoice', job.id)} go={() => go('invoice', job.id)}>
                <Icon name="receipt" size={18} /> {job.delivered ? 'عرض الفاتورة' : 'الفاتورة والتسليم'}
              </Link>
            ) : job.status === 'ready' && job.approval === 'approved' ? (
              <button type="button" className={`${x.btn} ${x.primary} ${x.cta}`} disabled={!!blocker(job, 'ready')} onClick={() => issueInvoice(job)}>
                <Icon name="receipt" size={18} /> أصدر الفاتورة
              </button>
            ) : job.approval === 'rejected' && !job.delivered ? (
              <div className={x.noRepair}>
                <input className={`${x.input} ${x.narrow}`} inputMode="decimal" aria-label="أجرة الفحص بالريال (اختياري)" placeholder="أجرة الفحص" value={fee} onChange={(e) => setFee(e.target.value)} />
                <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => closeRejected(job)}>سلّم بدون إصلاح</button>
              </div>
            ) : null}
            <div className={x.columns}>
              <section className={x.col}>
                <h2>حالة الهيكل</h2>
                <dl className={x.facts}>
                  <dt>العداد</dt>
                  <dd><span className={s.num}>{job.km.toLocaleString('en-US')}</span> كم</dd>
                  <dt>الوقود</dt>
                  <dd><span className={s.num}>{job.fuel}%</span></dd>
                  <dt>الفني</dt>
                  <dd>{job.tech || 'لم يُسجّل'}</dd>
                </dl>
                <div>
                  <span className={x.label}>شكوى العميل</span>
                  <p className={x.complaint}>{job.complaint}</p>
                </div>
                <CarDiagram
                  marks={job.marks}
                  onAdd={job.invoice || job.delivered ? undefined : (mx, my, type) => patch(job.id, { marks: [...job.marks, { id: uid(), x: mx, y: my, type }] })}
                  onRemove={job.invoice || job.delivered ? undefined : (id) => patch(job.id, { marks: job.marks.filter((m) => m.id !== id) })}
                />
              </section>
              <Estimate key={job.id} job={job} shop={shop} parts={parts} update={(p) => patch(job.id, p)} setParts={setParts} notify={notify} />
            </div>
            <p className={x.sign}>توقيع العميل</p>
            <button type="button" className={x.btn} onClick={() => window.print()}>اطبع كرت العمل</button>
          </div>
        )}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
