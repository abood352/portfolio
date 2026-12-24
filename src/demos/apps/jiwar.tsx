import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useState, useRef, type FormEvent, type ReactNode } from 'react';
import x from './jiwar.module.css';
import { arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['home', 'passes', 'book', 'fees', 'requests'] as const;
type Page = (typeof PAGES)[number];

const VAT = 0.15;

/* ───────── types ───────── */
type Kind = 'family' | 'guest' | 'delivery' | 'worker';
type PassState = 'active' | 'used' | 'cancelled';
type Status = PassState | 'expired' | 'soon';

interface Pass {
  id: string;
  name: string;
  kind: Kind;
  phone: string;
  plate: string;
  date: string;
  from: number;
  hours: number;
  code: string;
  state: PassState;
  usedAt: number | null;
  sample?: boolean;
}
interface Invoice { id: string; title: string; note: string; due: string; amount: number; paidAt: string | null; method: string; ref: string; txn?: string; own?: boolean; }
interface Request { id: string; cat: string; place: string; desc: string; date: string; when: string; stage: number; rating: number; ref: string; tech: string; cancelled?: boolean; }
interface Profile { name: string; villa: string; compound: string; }
type FacilityId = 'pool' | 'hall' | 'court';
interface Booking { id: string; facility: FacilityId; date: string; slot: number; }

/* ───────── fixed content ───────── */
const KINDS: Record<Kind, string> = { family: 'أقارب', guest: 'ضيف', delivery: 'توصيل', worker: 'عامل صيانة' };
const KIND_IDS = Object.keys(KINDS) as Kind[];

const STATUS: Record<Status, string> = { active: 'ساري', soon: 'لم يبدأ بعد', used: 'تم الدخول', expired: 'انتهت صلاحيته', cancelled: 'ملغى' };

const CATS = ['تكييف', 'سباكة', 'كهرباء', 'أبواب ونوافذ', 'حديقة', 'عطل آخر'];
const PLACES = ['المجلس', 'المطبخ', 'غرف النوم', 'دورة المياه', 'الحوش', 'السطح'];
const TIMES = ['صباحاً من 8 إلى 12', 'ظهراً من 12 إلى 4', 'مساءً من 4 إلى 8'];
const STAGES = ['استلمنا الطلب', 'أُسند إلى الفني', 'الفني في الطريق', 'اكتمل العمل'];

interface Facility { name: string; hint: string; price: number; slots: [number, number][]; }
const FACILITIES: Record<FacilityId, Facility> = {
  pool: {
    name: 'المسبح',
    hint: '6 أشخاص كحد أقصى',
    price: 0,
    slots: [[360, 480], [480, 600], [960, 1080], [1080, 1200], [1200, 1320], [1320, 1440]],
  },
  hall: {
    name: 'قاعة المناسبات',
    hint: '40 شخصاً، ضيافة غير مشمولة',
    price: 300,
    slots: [[540, 780], [900, 1140], [1200, 1440]],
  },
  court: {
    name: 'ملعب الحي',
    hint: 'عشب صناعي 25×15 م',
    price: 0,
    slots: [[420, 480], [960, 1020], [1020, 1080], [1140, 1200], [1260, 1320], [1380, 1440]],
  },
};
const FACILITY_IDS = Object.keys(FACILITIES) as FacilityId[];

const NEWS = [
  { id: 'water', title: 'إيقاف المياه لتنظيف الخزان', day: 0, tag: 'تنبيه', body: 'خزان المنطقة الشرقية، فلل 9-22. تنقطع المياه غداً من 9:00 ص إلى 12:00 م.' },
  { id: 'eve', title: 'أمسية الجيران الشتوية', day: -2, tag: 'فعالية', body: 'الخميس 8:30 م في الساحة الوسطى. قهوة وحطب من الإدارة، وألعاب أطفال حتى 10:30 م.' },
  { id: 'park', title: 'ترقيم مواقف الزوار', day: -6, tag: 'إدارة', body: 'مواقف الزوار 1-18 بجانب البوابة الجنوبية. مداخل الفلل لسيارات السكان فقط.' },
];

const POLLS = [
  { id: 'hours', q: 'متى تفضّل أن يُغلق المسبح مساءً؟', options: ['10 مساءً', '11 مساءً', 'منتصف الليل'], votes: [18, 31, 12] },
  { id: 'trees', q: 'أي ظل تريده في ممشى المجمع؟', options: ['أشجار السدر', 'مظلات قماشية', 'نخيل'], votes: [27, 14, 22] },
];

/* ───────── helpers ───────── */
const nowMinutes = (d: Date) => d.getHours() * 60 + d.getMinutes();
/** calendar dates in the device's time zone, matching how localMs() reads them */
const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const todayIso = () => isoDate(new Date());
function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}
const localMs = (iso: string, minutes: number) => new Date(`${iso}T00:00:00`).getTime() + minutes * 60_000;
const passEnd = (p: Pass) => localMs(p.date, p.from + p.hours * 60);

function statusOf(p: Pass, now: number): Status {
  if (p.state !== 'active') return p.state;
  if (now >= passEnd(p)) return 'expired';
  return now < localMs(p.date, p.from) ? 'soon' : 'active';
}
const isOpen = (st: Status) => st === 'active' || st === 'soon';

function remaining(ms: number) {
  const min = Math.max(1, Math.round(ms / 60_000));
  const days = Math.floor(min / 1440);
  const hrs = Math.floor((min % 1440) / 60);
  const mins = min % 60;
  const d = days ? arCount(days, 'يوم', 'يومين', 'أيام', 'يوماً') : '';
  const h = hrs ? arCount(hrs, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : '';
  const m = mins && !days ? arCount(mins, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة') : '';
  return [d, h, m].filter(Boolean).join(' و');
}

const dayLabel = (iso: string) =>
  iso === todayIso() ? 'اليوم' : iso === addDays(todayIso(), 1) ? 'غداً' : gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

const withVat = (n: number) => Math.round(n * (1 + VAT) * 100) / 100;
const money = (n: number) => sar(n, 2);
const endLabel = (p: Pass) => `${timeLabel(p.from + p.hours * 60)}${p.from + p.hours * 60 >= 1440 ? ' (اليوم التالي)' : ''}`;
const serial = (prefix: string) => `${prefix}${1000 + (hash(uid()) % 9000)}`;
/** rounds shares so they always add up to 100 (largest remainder) */
function percents(counts: number[]) {
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const exact = counts.map((c) => (c * 100) / total);
  const out = exact.map(Math.floor);
  const order = exact.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]);
  const rest = counts.some(Boolean) ? 100 - out.reduce((a, b) => a + b, 0) : 0;
  for (let k = 0; k < rest; k++) out[order[k][1]] += 1;
  return out;
}
const range = (a: number, b: number) => `${timeLabel(a)} - ${timeLabel(b)}`;

function hash(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
const newCode = () => String(100000 + (hash(uid()) % 900000));
/** slots already held by neighbours: stable for a given facility, day and slot */
const takenByOthers = (f: FacilityId, date: string, i: number) => hash(`${f}:${date}:${i}`) % 4 === 0;

/* ───────── seeds ───────── */
function seedPasses(): Pass[] {
  const t = todayIso();
  const row = (id: string, name: string, kind: Kind, phone: string, plate: string, day: number, from: number, hours: number, code: string, state: PassState = 'active', usedAt: number | null = null): Pass =>
    ({ id, name, kind, phone, plate, date: addDays(t, day), from, hours, code, state, usedAt, sample: true });
  return [
    row('p-fahad', 'فهد بن عبدالرحمن العتيبي (أبو ريان)', 'guest', '0551839206', 'ح ر ن 4821', 0, 990, 4, '482913'),
    row('p-nora', 'نورة الشهري', 'family', '0503862719', '', 2, 1035, 8, '073158'),
    row('p-parcel', 'سمسا - شحنة 29184467', 'delivery', '', '', -1, 840, 2, '216604', 'used', 872),
    row('p-ac', 'فني تكييف - محمد أشرف', 'worker', '0537264058', 'ب ط ك 1190', -4, 600, 4, '905527', 'used', 617),
    row('p-um', 'أم خالد', 'family', '0569017342', '', -9, 1110, 4, '640281', 'cancelled'),
    row('p-tank', 'Rajesh - تنظيف خزان', 'worker', '0582450917', '', -19, 450, 4, '358042'),
  ];
}
function seedInvoices(): Invoice[] {
  const t = todayIso();
  const row = (id: string, ref: string, title: string, note: string, due: number, amount: number, paid: number | null = null, method = '', txn?: string): Invoice =>
    ({ id, ref, title, note, due: addDays(t, due), amount, paidAt: paid === null ? null : addDays(t, paid), method, txn });
  return [
    row('inv-311', 'WG-V14-2026-0417', 'رسوم الخدمات، الربع الرابع', 'الحراسة والنظافة وصيانة المرافق المشتركة', 6, 1284.5),
    row('inv-312', 'WG-V14-2026-0398', 'مياه الحدائق، تشرين الثاني', 'حصة الفيلا 14 من عداد الحدائق', -3, 86.35),
    row('inv-291', 'WG-V14-2026-0351', 'ملصق سيارة إضافي', 'السيارة الثانية', -40, 50, -41, 'تحويل بنكي', '7730418265'),
    row('inv-288', 'WG-V14-2026-0309', 'رسوم الخدمات، الربع الثالث', 'الحراسة والنظافة وصيانة المرافق المشتركة', -85, 1284.5, -88, 'مدى'),
    row('inv-264', 'WG-V14-2026-0188', 'رسوم الخدمات، الربع الثاني', 'الحراسة والنظافة وصيانة المرافق المشتركة', -176, 1246, -173, 'تحويل بنكي', '5519027743'),
  ];
}
function seedRequests(): Request[] {
  const t = todayIso();
  return [
    { id: 'r-204', ref: 'MN-2291', cat: 'تكييف', place: 'المجلس', desc: 'مكيف المجلس ينقط ماء ولا يبرد بعد ربع ساعة', date: addDays(t, -1), when: TIMES[2], stage: 1, rating: 0, tech: 'محمد أشرف' },
    { id: 'r-188', ref: 'MN-2207', cat: 'سباكة', place: 'المطبخ', desc: 'تسريب تحت المغسلة عند وصلة التصريف', date: addDays(t, -12), when: TIMES[0], stage: 3, rating: 4, tech: 'عمران خان' },
  ];
}
const SEED_BOOKINGS: Booking[] = [];

/* ───────── small pieces ───────── */
function Badge({ st }: { st: Status }) {
  return <span className={`${x.status} ${x[st]}`}>{STATUS[st]}</span>;
}

/** paper gate slip: labelled cells, a tear line, then the guard's stub with the code and stamp box */
function Ticket({ pass, now, gate }: { pass: Pass; now: number; gate: string }) {
  const st = statusOf(pass, now);
  const cell = (label: string, value: ReactNode, wide?: boolean) => (
    <div className={wide ? x.wide : undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <article className={x.slip} aria-label={`تصريح دخول ${pass.name}`}>
      <header className={x.slipHead}>
        <strong>تصريح دخول زائر</strong>
        <span>{gate}</span>
      </header>
      <dl className={x.cells}>
        {cell('اسم الزائر', pass.name, true)}
        {cell('نوع الزيارة', KINDS[pass.kind])}
        {cell('لوحة السيارة', pass.plate ? <bdi>{pass.plate}</bdi> : 'لا يوجد')}
        {cell('التاريخ', dayLabel(pass.date), true)}
        {cell('من', timeLabel(pass.from))}
        {cell('حتى', endLabel(pass))}
      </dl>
      <div className={x.stub}>
        <div>
          <span className={x.label}>رمز الدخول</span>
          <b className={`${x.code} ${x.num} ${isOpen(st) ? '' : x.void}`}>{pass.code}</b>
          <span className={x.label}>
            {st === 'active' && `ينتهي بعد ${remaining(passEnd(pass) - now)}`}
            {st === 'soon' && `يبدأ بعد ${remaining(localMs(pass.date, pass.from) - now)}`}
            {st === 'used' && 'استُخدم الرمز'}
            {(st === 'expired' || st === 'cancelled') && 'لن تقبله البوابة'}
          </span>
        </div>
        <div className={x.stampBox}>
          <span className={x.label}>ختم البوابة</span>
          {st === 'used' && (
            <span className={x.stamp}>
              دخل
              {pass.usedAt !== null && <small>{timeLabel(pass.usedAt)}</small>}
            </span>
          )}
          {(st === 'expired' || st === 'cancelled') && <b className={x[st]}>{STATUS[st]}</b>}
        </div>
      </div>
    </article>
  );
}

function Head({ title, meta, back }: { title: string; meta?: string; back?: { to: string; go: () => void } }) {
  return (
    <header>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          رجوع
        </Link>
      )}
      <h1>{title}</h1>
      {meta && <p className={x.fine}>{meta}</p>}
    </header>
  );
}

function Panel({ title, tools, children }: { title: string; tools?: ReactNode; children: ReactNode }) {
  return (
    <section className={x.panel} aria-label={title}>
      <div className={x.bar}>
        <h2>{title}</h2>
        {tools}
      </div>
      {children}
    </section>
  );
}

function Nothing({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.nothing}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Missing({ to, go }: { to: string; go: () => void }) {
  return (
    <Nothing
      title="الصفحة غير موجودة"
      hint="حُذف العنصر أو الرابط غير صحيح."
      action={
        <Link to={to} go={go} className={x.btnPrimary}>ارجع إلى القائمة</Link>
      }
    />
  );
}

/** submit button and the visible way out of a dialog form */
function Actions({ label, disabled, onCancel }: { label: string; disabled?: boolean; onCancel: () => void }) {
  return (
    <div className={x.row}>
      <button type="submit" className={x.btnPrimary} disabled={disabled}>{label}</button>
      <button type="button" className={x.btn} onClick={onCancel}>إلغاء</button>
    </div>
  );
}

/* ───────── forms ───────── */
function PassForm({ now, onSave, onCancel }: { onCancel: () => void; now: number; onSave: (p: Pass) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [plate, setPlate] = useState('');
  const [kind, setKind] = useState<Kind>('guest');
  const [date, setDate] = useState(todayIso());
  const [from, setFrom] = useState(() => Math.min(23, new Date().getHours()) * 60);
  const [hours, setHours] = useState(4);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors = {
    name: name.trim().length < 3 ? 'اكتب اسم الزائر بثلاثة أحرف على الأقل' : '',
    phone: /^05\d{8}$/.test(phone) ? '' : 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام',
    date: !date || date < todayIso() ? 'اختر اليوم أو يوماً قادماً' : '',
    time: date && localMs(date, from + hours * 60) <= now ? 'انتهى هذا الوقت، اختر وقتاً لاحقاً' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onSave({ id: `p-${uid()}`, name: name.trim(), phone, plate: plate.trim(), kind, date, from, hours, code: newCode(), state: 'active', usedAt: null }));
  };
  const err = (text: string) => tried && text && <em className={x.error}>{text}</em>;
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <div className={x.chips} role="group" aria-label="نوع الزيارة">
        {KIND_IDS.map((k) => (
          <button type="button" key={k} className={x.chip} aria-pressed={kind === k} onClick={() => setKind(k)}>{KINDS[k]}</button>
        ))}
      </div>
      <label className={x.field}>
        <span>اسم الزائر</span>
        <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} autoComplete="off" />
        {err(errors.name)}
      </label>
      <label className={x.field}>
        <span>جوال الزائر</span>
        <input className={x.input} dir="ltr" inputMode="numeric" maxLength={10} placeholder="05xxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!errors.phone} />
        {err(errors.phone)}
      </label>
      <label className={x.field}><span>لوحة السيارة (اختياري)</span><input className={x.input} value={plate} maxLength={14} onChange={(e) => setPlate(e.target.value)} /></label>
      <label className={x.field}><span>تاريخ الزيارة</span><input className={x.input} type="date" min={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />{err(errors.date)}</label>
      <div className={x.pair}>
        <label className={x.field}>
          <span>من الساعة</span>
          <select className={x.input} value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h * 60}>{timeLabel(h * 60)}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>مدة الصلاحية</span>
          <select className={x.input} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            <option value={2}>ساعتان</option>
            <option value={4}>4 ساعات</option>
            <option value={8}>8 ساعات</option>
            <option value={24}>24 ساعة</option>
          </select>
        </label>
      </div>
      {err(errors.time)}
      <Actions label={pending ? 'جارٍ إصدار التصريح' : 'أصدر التصريح'} disabled={pending} onCancel={onCancel} />
    </form>
  );
}

function RequestForm({ onSave, onCancel }: { onCancel: () => void; onSave: (r: Request) => void }) {
  const [cat, setCat] = useState('');
  const [place, setPlace] = useState(PLACES[0]);
  const [when, setWhen] = useState(TIMES[0]);
  const [desc, setDesc] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const catError = cat ? '' : 'اختر نوع العطل';
  const descError = desc.trim().length < 10 ? 'صف المشكلة بعشرة أحرف على الأقل' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (catError || descError) return;
    run(() => onSave({ id: `r-${uid()}`, ref: serial('MN-'), tech: '', cat, place, when, desc: desc.trim(), date: todayIso(), stage: 0, rating: 0 }));
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <div className={x.chips} role="group" aria-label="نوع العطل">
        {CATS.map((c) => (
          <button type="button" key={c} className={x.chip} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>
      {tried && catError && <em className={x.error}>{catError}</em>}
      <label className={x.field}>
        <span>المكان في المنزل</span>
        <select className={x.input} value={place} onChange={(e) => setPlace(e.target.value)}>
          {PLACES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label className={x.field}>
        <span>وصف المشكلة</span>
        <textarea className={`${x.input} ${x.area}`} rows={3} maxLength={240} value={desc} onChange={(e) => setDesc(e.target.value)} aria-invalid={tried && !!descError} />
        {tried && descError && <em className={x.error}>{descError}</em>}
      </label>
      <label className={x.field}>
        <span>الوقت المناسب للزيارة</span>
        <select className={x.input} value={when} onChange={(e) => setWhen(e.target.value)}>
          {TIMES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <Actions label={pending ? 'جارٍ الإرسال' : 'أرسل الطلب'} disabled={pending} onCancel={onCancel} />
    </form>
  );
}

function PaySheet({ total, onPaid, onCancel }: { onCancel: () => void; total: number; onPaid: (method: string, txn?: string) => void }) {
  const [method, setMethod] = useState('');
  const [txn, setTxn] = useState('');
  const transfer = method === 'تحويل بنكي';
  const txnError = transfer && txn.length < 6 ? 'اكتب رقم الحوالة، 6 أرقام على الأقل' : '';
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (method && !txnError) run(() => onPaid(method, transfer ? txn : undefined), 1100);
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <fieldset className={x.methods}>
        <legend>طريقة الدفع</legend>
        {['مدى', 'بطاقة ائتمانية', 'تحويل بنكي'].map((m) => (
          <label key={m} className={x.method}><input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />{m}</label>
        ))}
      </fieldset>
      {tried && !method && <em className={x.error}>اختر طريقة الدفع</em>}
      {transfer && (
        <label className={x.field}>
          <span>رقم الحوالة</span>
          <input className={x.input} dir="ltr" inputMode="numeric" maxLength={20} value={txn} onChange={(e) => setTxn(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!txnError} />
          {tried && txnError && <em className={x.error}>{txnError}</em>}
        </label>
      )}
      <p className={x.fine}>لا يُخصم أي مبلغ من هنا.</p>
      <Actions label={pending ? 'جارٍ تأكيد السداد' : `سدّد ${money(total)}`} disabled={pending} onCancel={onCancel} />
    </form>
  );
}

function ProfileForm({ initial, onSave, onCancel }: { onCancel: () => void; initial: Profile | null; onSave: (p: Profile) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [villa, setVilla] = useState(initial?.villa ?? '');
  const [compound, setCompound] = useState(initial?.compound ?? '');
  const [tried, setTried] = useState(false);
  const ok = name.trim() && villa.trim() && compound.trim();
  const field = (label: string, value: string, set: (v: string) => void, max: number) => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} value={value} maxLength={max} onChange={(e) => set(e.target.value)} aria-invalid={tried && !value.trim()} />
      {tried && !value.trim() && <em className={x.error}>الحقل مطلوب</em>}
    </label>
  );
  return (
    <form
      className={x.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (ok) onSave({ name: name.trim(), villa: villa.trim(), compound: compound.trim() });
      }}
    >
      {field('اسمك', name, setName, 40)}
      {field('رقم الفيلا', villa, setVilla, 8)}
      {field('اسم المجمع', compound, setCompound, 40)}
      <Actions label="احفظ" onCancel={onCancel} />
    </form>
  );
}

function InvoiceForm({ onSave, onCancel }: { onCancel: () => void; onSave: (i: Invoice) => void }) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState(todayIso());
  const [tried, setTried] = useState(false);
  const value = Math.round(Number(amount) * 100) / 100;
  const errors = { title: title.trim() ? '' : 'اكتب عنوان الفاتورة', amount: value > 0 ? '' : 'اكتب مبلغاً أكبر من صفر', due: due ? '' : 'اختر تاريخ الاستحقاق' };
  const err = (text: string) => tried && text && <em className={x.error}>{text}</em>;
  return (
    <form
      className={x.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (Object.values(errors).some(Boolean)) return;
        onSave({ id: `inv-${uid()}`, ref: serial('WG-'), title: title.trim(), note: 'أضفتها يدوياً', due, amount: value, paidAt: null, method: '', own: true });
      }}
    >
      <label className={x.field}><span>العنوان</span><input className={x.input} value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />{err(errors.title)}</label>
      <label className={x.field}><span>المبلغ قبل الضريبة (ر.س)</span><input className={x.input} dir="ltr" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />{err(errors.amount)}</label>
      <label className={x.field}><span>تاريخ الاستحقاق</span><input className={x.input} type="date" value={due} onChange={(e) => setDue(e.target.value)} />{err(errors.due)}</label>
      <Actions label="أضف الفاتورة" onCancel={onCancel} />
    </form>
  );
}

function downloadCsv(rows: Invoice[]) {
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const head = ['المرجع', 'العنوان', 'الاستحقاق', 'المبلغ', 'الضريبة', 'الإجمالي', 'تاريخ السداد', 'الطريقة'];
  const body = rows.map((i) => [i.ref, i.title, i.due, i.amount.toFixed(2), (withVat(i.amount) - i.amount).toFixed(2), withVat(i.amount).toFixed(2), i.paidAt ?? '', i.method]);
  const csv = [head, ...body].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'jiwar-invoices.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────── app ───────── */
type Overlay = { t: 'profile' } | { t: 'newInvoice' } | { t: 'cancelRequest'; id: string } | { t: 'newPass' } | { t: 'newRequest' } | { t: 'pay'; ids: string[] } | { t: 'cancelPass'; id: string } | { t: 'cancelBooking'; id: string } | { t: 'confirmSlot'; facility: FacilityId; date: string; slot: number } | null;

export default function Jiwar() {
  const { page, param, go, href } = useRoute('jiwar', PAGES, PAGES[0]);
  const [passes, setPasses] = usePersisted<Pass[]>('jiwar:passes2', seedPasses);
  const [invoices, setInvoices] = usePersisted<Invoice[]>('jiwar:invoices2', seedInvoices);
  const [requests, setRequests] = usePersisted<Request[]>('jiwar:requests2', seedRequests);
  const [bookings, setBookings] = usePersisted<Booking[]>('jiwar:bookings', SEED_BOOKINGS);
  const [votes, setVotes] = usePersisted<Record<string, number>>('jiwar:votes', {});
  const [read, setRead] = usePersisted<string[]>('jiwar:read', ['park']);
  const [profile, setProfile] = usePersisted<Profile | null>('jiwar:profile', null);
  // Set once the records are cleared: hides the seeded announcements, polls and neighbour slots.
  const [blank, setBlank] = usePersisted('jiwar:blank', false);
  const [removed, setRemoved] = useState<Invoice | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [passTab, setPassTab] = useState<'open' | 'past'>('open');
  const [query, setQuery] = useState('');
  const [toast, say] = useToast();
  const [now, setNow] = useState(() => Date.now());
  const shell = useRef<HTMLDivElement>(null);

  useEffect(() => {
    shell.current?.scrollTo({ top: 0 });
  }, [page, param]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);

  useStartBlank(() => {
    const seededInvoices = new Set(seedInvoices().map((i) => i.id));
    const seededRequests = new Set(seedRequests().map((r) => r.id));
    setPasses((list) => list.filter((p) => !p.sample));
    setInvoices((list) => list.filter((i) => !seededInvoices.has(i.id)));
    setRequests((list) => list.filter((r) => !seededRequests.has(r.id)));
    setVotes({});
    setRemoved(null);
    setOverlay(null);
    setBlank(true);
    say('حُذفت السجلات');
  });

  const titles: Record<Page, string> = { home: 'الرئيسية', passes: 'تصاريح الزوار', book: 'حجز المرافق', fees: 'الرسوم', requests: 'الصيانة' };
  useTitle(`${titles[page]} | جوار`);
  const me = profile ?? { name: 'أبا سلمان', villa: '14', compound: 'واحة الغدير' };
  const gate = `${me.compound} - البوابة الجنوبية`;
  const news = blank ? [] : NEWS;

  const openPasses = passes.filter((p) => isOpen(statusOf(p, now))).sort((a, b) => localMs(a.date, a.from) - localMs(b.date, b.from));
  const due = invoices.filter((i) => !i.paidAt);
  const dueTotal = due.reduce((a, i) => a + withVat(i.amount), 0);
  const liveRequests = requests.filter((r) => r.stage < 3 && !r.cancelled);
  const upcoming = bookings
    .filter((b) => localMs(b.date, FACILITIES[b.facility].slots[b.slot][1]) > now)
    .sort((a, b) => localMs(a.date, FACILITIES[a.facility].slots[a.slot][0]) - localMs(b.date, FACILITIES[b.facility].slots[b.slot][0]));
  const close = () => setOverlay(null);
  const back = (to: Page) => ({ to: href(to), go: () => go(to) });

  const passText = (p: Pass) =>
    [`تصريح دخول، ${me.compound}`, `فيلا ${me.villa}`, `الزائر: ${p.name}`, `${gDate(p.date)}، من ${timeLabel(p.from)} إلى ${endLabel(p)}`, `الرمز: ${p.code}`].join('\n');
  const whatsApp = (p: Pass) => `https://wa.me/${!p.sample && p.phone ? `966${p.phone.slice(1)}` : ''}?text=${encodeURIComponent(passText(p))}`;
  const share = async (p: Pass) => {
    try {
      await navigator.clipboard.writeText(passText(p));
      say('نُسخت تفاصيل التصريح');
    } catch {
      say('تعذّر النسخ، انسخ الرمز يدوياً', 'err');
    }
  };

  const enter = (p: Pass) => {
    setPasses((list) => list.map((i) => (i.id === p.id ? { ...i, state: 'used', usedAt: nowMinutes(new Date()) } : i)));
    say(`دخل ${p.name} من البوابة`);
  };

  /* ── home ── */
  const home = () => {
    if (param) {
      const item = news.find((n) => n.id === param);
      if (!item) return <Missing to={href('home')} go={() => go('home')} />;
      return <div className={x.narrow}><Head title={item.title} meta={`${item.tag}، ${gDate(addDays(todayIso(), item.day))}`} back={back('home')} /><p>{item.body}</p></div>;
    }
    return (
      <div className={x.columns}>
        <div className={x.page}>
          <Panel title="زوار اليوم والقادمون" tools={<button type="button" className={x.textBtn} onClick={() => setOverlay({ t: 'newPass' })}>أصدر تصريحاً</button>}>
            {openPasses.length ? passTable(openPasses) : <Nothing title="لا يوجد زائر منتظر" />}
          </Panel>
          {!blank && (
            <Panel title="إعلانات الإدارة">
              <ul className={x.news}>
                {news.map((n) => (
                  <li key={n.id}>
                    <time>{gDate(addDays(todayIso(), n.day))}</time>
                    <Link
                      to={href('home', n.id)}
                      go={() => {
                        setRead((r) => (r.includes(n.id) ? r : [...r, n.id]));
                        go('home', n.id);
                      }}
                      className={read.includes(n.id) ? undefined : x.unread}
                    >
                      {n.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <div className={x.page}>
          <Panel title="حسابك" tools={<button type="button" className={x.textBtn} onClick={() => setOverlay({ t: 'profile' })}>عدّل بياناتي</button>}>
            <ul className={x.account}>
              <li><span>المستحق عليك</span><Link to={href('fees')} go={() => go('fees')}>{due.length ? money(dueTotal) : 'لا شيء'}</Link></li>
              <li>
                <span>طلبات الصيانة</span>
                <Link to={href('requests')} go={() => go('requests')}>
                  {liveRequests.length ? arCount(liveRequests.length, 'طلب جارٍ', 'طلبان جاريان', 'طلبات جارية', 'طلباً جارياً') : 'لا طلبات جارية'}
                </Link>
              </li>
              <li>
                <span>حجزك القادم</span>
                <Link to={href('book')} go={() => go('book')}>{upcoming[0] ? `${FACILITIES[upcoming[0].facility].name}، ${dayLabel(upcoming[0].date)}` : 'احجز مرفقاً'}</Link>
              </li>
            </ul>
          </Panel>
          {!blank && (
            <Panel title="تصويت السكان">
              {POLLS.map((poll) => {
                const mine: number | undefined = votes[poll.id];
                const counts = poll.votes.map((v, i) => v + (mine === i ? 1 : 0));
                const total = counts.reduce((a, b) => a + b, 0);
                const shares = percents(counts);
                return (
                  <fieldset key={poll.id} className={x.poll}>
                    <legend>{poll.q}</legend>
                    {poll.options.map((o, i) => (
                      <label key={o}>
                        <input type="radio" name={`poll-${poll.id}`} checked={mine === i} onChange={() => setVotes((v) => ({ ...v, [poll.id]: i }))} />
                        <span>{o}</span>
                        {mine !== undefined && <b className={x.num}>{shares[i]}%</b>}
                      </label>
                    ))}
                    <p className={x.fine}>{mine === undefined ? 'صوّت لترى النتيجة' : `${total} صوتاً، ويمكنك تغيير اختيارك`}</p>
                  </fieldset>
                );
              })}
            </Panel>
          )}
        </div>
      </div>
    );
  };

  const passTable = (rows: Pass[]) => (
    <div className={x.scroll}>
      <table className={x.table}>
        <thead>
          <tr>
            <th scope="col">الزائر</th>
            <th scope="col" className={x.extra}>النوع</th>
            <th scope="col" className={x.extra}>اللوحة</th>
            <th scope="col">الموعد</th>
            <th scope="col">الحالة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td><Link to={href('passes', p.id)} go={() => go('passes', p.id)} className={x.cellLink}>{p.name}</Link></td>
              <td className={x.extra}>{KINDS[p.kind]}</td>
              <td className={x.extra}>{p.plate ? <bdi>{p.plate}</bdi> : 'لا يوجد'}</td>
              <td>{dayLabel(p.date)}، {timeLabel(p.from)}</td>
              <td><Badge st={statusOf(p, now)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  /* ── passes ── */
  const passesPage = () => {
    if (param) {
      const p = passes.find((i) => i.id === param);
      if (!p) return <Missing to={href('passes')} go={() => go('passes')} />;
      const st = statusOf(p, now);
      return (
        <div className={x.narrow}>
          <Head title="تصريح الدخول" back={back('passes')} />
          <Ticket pass={p} now={now} gate={gate} />
          {isOpen(st) ? (
            <div className={x.stack}>
              <a className={`${x.btnPrimary} ${x.wa}`} href={whatsApp(p)} target="_blank" rel="noreferrer">أرسل واتساب</a>
              <p className={x.fine}>أبرز الرمز للحارس عند البوابة.</p>
              <button type="button" className={x.textBtn} onClick={() => void share(p)}>انسخ التفاصيل</button>
              {st === 'active' && (
                <button type="button" className={x.textBtn} onClick={() => enter(p)}>سجّل دخول الزائر</button>
              )}
              <button type="button" className={x.btnDanger} onClick={() => setOverlay({ t: 'cancelPass', id: p.id })}>ألغِ التصريح</button>
            </div>
          ) : (
            <button
              type="button"
              className={x.btnPrimary}
              onClick={() => {
                const copy: Pass = { ...p, id: `p-${uid()}`, date: todayIso(), from: new Date().getHours() * 60, hours: 4, code: newCode(), state: 'active', usedAt: null };
                setPasses((list) => [copy, ...list]);
                go('passes', copy.id);
                say('صدر تصريح جديد لأربع ساعات');
              }}
            >
              أعد إصداره اليوم
            </button>
          )}
        </div>
      );
    }
    const past = passes.filter((p) => !isOpen(statusOf(p, now)));
    const list = (passTab === 'open' ? openPasses : past).filter((p) => {
      const q = query.trim();
      const flat = (v: string) => v.replace(/\s/g, '');
      return !q || p.name.includes(q) || p.phone.includes(flat(q)) || flat(p.plate).includes(flat(q));
    });
    return (
      <div className={x.page}>
        <Head title="تصاريح الزوار" />
        <div className={x.toolbar}>
          <label className={x.field}><span>ابحث بالاسم أو الجوال أو اللوحة</span><input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <button type="button" className={x.btnPrimary} onClick={() => setOverlay({ t: 'newPass' })}>أصدر تصريحاً</button>
        </div>
        <div>
          <div className={x.tabs} role="group" aria-label="عرض التصاريح">
            <button type="button" aria-pressed={passTab === 'open'} onClick={() => setPassTab('open')}>القادمة ({openPasses.length})</button>
            <button type="button" aria-pressed={passTab === 'past'} onClick={() => setPassTab('past')}>السابقة ({past.length})</button>
          </div>
          <div className={x.panel}>
            {list.length === 0 ? (
              query.trim() ? (
                <Nothing title="لا نتائج" action={<button type="button" className={x.btn} onClick={() => setQuery('')}>امسح البحث</button>} />
              ) : <Nothing title={passTab === 'open' ? 'لا تصاريح قادمة' : 'لا تصاريح سابقة'} action={<button type="button" className={x.btn} onClick={() => setOverlay({ t: 'newPass' })}>أصدر تصريحاً</button>} />
            ) : passTable(list)}
          </div>
        </div>
      </div>
    );
  };

  /* ── facilities ── */
  const bookPage = () => {
    if (param && !FACILITY_IDS.includes(param as FacilityId)) return <Missing to={href('book')} go={() => go('book')} />;
    const current: FacilityId = param ? (param as FacilityId) : 'pool';
    const f = FACILITIES[current];
    const week = Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i));
    return (
      <div className={x.page}>
        <Head title="حجز المرافق" />
        <div>
          <nav className={x.tabs} aria-label="المرافق">
            {FACILITY_IDS.map((id) => (
              <Link key={id} to={href('book', id)} go={() => go('book', id)} current={id === current}>{FACILITIES[id].name}</Link>
            ))}
          </nav>
          <div className={x.panel}>
            <p className={x.rule}>{f.hint}. {f.price ? `رسوم الفترة ${money(f.price)} قبل ضريبة القيمة المضافة.` : 'دون رسوم.'} حجز واحد لكل مرفق في اليوم.</p>
            <div id="jw-grid" className={x.scroll}>
              <table className={x.grid}>
                <thead>
                  <tr>
                    <th scope="col">الفترة</th>
                    {week.map((d, i) => (
                      <th scope="col" key={d}>{i === 0 ? 'اليوم' : gDate(d, { weekday: 'long' })}<small>{gDate(d, { day: 'numeric', month: 'numeric' })}</small></th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {f.slots.map(([a, b], i) => (
                    <tr key={a}>
                      <th scope="row">{timeLabel(a)}<small>إلى {timeLabel(b)}</small></th>
                      {week.map((d) => {
                        const mine = bookings.some((k) => k.facility === current && k.date === d && k.slot === i);
                        const over = localMs(d, b) <= now;
                        const taken = !mine && !blank && takenByOthers(current, d, i);
                        return (
                          <td key={d} className={mine ? x.mine : undefined}>
                            {mine ? 'حجزك' : over ? 'انتهى' : taken ? 'محجوز' : (
                              <button type="button" className={x.free} aria-label={`متاح، ${dayLabel(d)}، ${range(a, b)}`} onClick={() => setOverlay({ t: 'confirmSlot', facility: current, date: d, slot: i })}>متاح</button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <Panel title="حجوزاتك القادمة">
          {upcoming.length === 0 ? (
            <Nothing title="لا حجوزات" action={<button type="button" className={x.btn} onClick={() => document.querySelector<HTMLElement>('#jw-grid button')?.focus()}>اختر فترة</button>} />
          ) : (
            <div className={x.scroll}>
              <table className={x.table}>
                <thead><tr><th scope="col">المرفق</th><th scope="col">الموعد</th><th scope="col">إجراء</th></tr></thead>
                <tbody>
                  {upcoming.map((b) => (
                    <tr key={b.id}>
                      <td>{FACILITIES[b.facility].name}</td>
                      <td>{dayLabel(b.date)}، {range(...FACILITIES[b.facility].slots[b.slot])}</td>
                      <td><button type="button" className={x.btnDanger} onClick={() => setOverlay({ t: 'cancelBooking', id: b.id })}>ألغِ</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    );
  };

  /* ── fees ── */
  const feesPage = () => {
    if (param) {
      const inv = invoices.find((i) => i.id === param);
      if (!inv) return <Missing to={href('fees')} go={() => go('fees')} />;
      return (
        <div className={x.narrow}>
          <Head title={inv.title} back={back('fees')} />
          <dl className={x.receipt}>
            <div><dt>البيان</dt><dd>{inv.note}</dd></div>
            <div><dt>رقم الفاتورة</dt><dd className={x.num}><bdi>{inv.ref}</bdi></dd></div>
            <div><dt>تاريخ الاستحقاق</dt><dd>{gDate(inv.due)}</dd></div>
            <div><dt>المبلغ</dt><dd>{money(inv.amount)}</dd></div>
            <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{money(withVat(inv.amount) - inv.amount)}</dd></div>
            <div className={x.total}><dt>الإجمالي</dt><dd>{money(withVat(inv.amount))}</dd></div>
          </dl>
          {inv.paidAt ? (
            <p className={x.paid}>
              سُدّدت يوم {gDate(inv.paidAt)} عبر {inv.method}
              {inv.txn && `، حوالة ${inv.txn}`}
            </p>
          ) : <button type="button" className={x.btnPrimary} onClick={() => setOverlay({ t: 'pay', ids: [inv.id] })}>سدّد {money(withVat(inv.amount))}</button>}
          {inv.own && (
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                setInvoices((list) => list.filter((i) => i.id !== inv.id));
                setRemoved(inv);
                go('fees');
              }}
            >
              احذف الفاتورة
            </button>
          )}
        </div>
      );
    }
    const paid = invoices.filter((i) => i.paidAt);
    const invoiceRows = (rows: Invoice[]) =>
      rows.map((i) => {
        const late = !i.paidAt && i.due < todayIso();
        return (
          <tr key={i.id}>
            <td><bdi>{i.ref}</bdi></td>
            <td><Link to={href('fees', i.id)} go={() => go('fees', i.id)} className={x.cellLink}>{i.title}</Link></td>
            <td className={late ? x.late : undefined}>{i.paidAt ? `مسددة، ${gDate(i.paidAt)}` : late ? `متأخرة منذ ${gDate(i.due)}` : gDate(i.due)}</td>
            <td className={x.amount}>{money(withVat(i.amount))}</td>
          </tr>
        );
      });
    const invoiceHead = (
      <thead>
        <tr><th scope="col">رقم الفاتورة</th><th scope="col">البيان</th><th scope="col">الاستحقاق</th><th scope="col" className={x.amount}>المبلغ</th></tr>
      </thead>
    );
    return (
      <div className={x.page}>
        <Head title="الرسوم" />
        {removed && (
          <p className={x.undo} role="status">
            حُذفت الفاتورة: {removed.title}
            <button
              type="button"
              className={x.textBtn}
              onClick={() => {
                setInvoices((list) => [removed, ...list]);
                setRemoved(null);
              }}
            >
              تراجع
            </button>
          </p>
        )}
        <Panel title="بانتظار السداد" tools={<button type="button" className={x.textBtn} onClick={() => setOverlay({ t: 'newInvoice' })}>أضف فاتورة</button>}>
          {due.length > 0 ? (
            <>
              <div className={x.scroll}>
                <table className={x.table}>
                  {invoiceHead}
                  <tbody>{invoiceRows(due)}</tbody>
                </table>
              </div>
              <div className={x.totalRow}>
                <span>الإجمالي شامل الضريبة <b className={x.amount}>{money(dueTotal)}</b></span>
                <button type="button" className={x.btnPrimary} onClick={() => setOverlay({ t: 'pay', ids: due.map((i) => i.id) })}>سدّد الكل</button>
              </div>
            </>
          ) : <Nothing title="حسابك مسدد بالكامل" />}
        </Panel>
        <Panel title="سجل المدفوعات" tools={invoices.length > 0 && <button type="button" className={x.textBtn} onClick={() => downloadCsv(invoices)}>تصدير CSV</button>}>
          {paid.length ? (
            <div className={x.scroll}>
              <table className={x.table}>
                {invoiceHead}
                <tbody>{invoiceRows(paid)}</tbody>
              </table>
            </div>
          ) : <Nothing title="لا مدفوعات" action={<button type="button" className={x.btn} onClick={() => setOverlay(due.length ? { t: 'pay', ids: due.map((i) => i.id) } : { t: 'newInvoice' })}>{due.length ? 'سدّد المستحق' : 'أضف فاتورة'}</button>} />}
        </Panel>
      </div>
    );
  };

  /* ── maintenance ── */
  const requestsPage = () => {
    if (param) {
      const r = requests.find((i) => i.id === param);
      if (!r) return <Missing to={href('requests')} go={() => go('requests')} />;
      const patch = (change: Partial<Request>) => setRequests((list) => list.map((i) => (i.id === r.id ? { ...i, ...change } : i)));
      return (
        <div className={x.narrow}>
          <Head title={`${r.cat} في ${r.place}`} meta={`${r.ref}، ${gDate(r.date)}، ${r.when}`} back={back('requests')} />
          <p>{r.desc}</p>
          {r.tech && <p className={x.fine}>الفني: {r.tech}</p>}
          {r.cancelled ? <p className={x.error}>طلب ملغى</p> : (
          <>
          <div className={x.panel}>
            <table className={x.table} aria-label="مراحل الطلب">
              <thead><tr><th scope="col">الخطوة</th><th scope="col">المرحلة</th><th scope="col">الحالة</th></tr></thead>
              <tbody>
                {STAGES.map((label, i) => (
                  <tr key={label} className={i === r.stage ? x.current : undefined} aria-current={i === r.stage ? 'step' : undefined}>
                    <td>{i + 1}</td>
                    <td>{label}</td>
                    <td>{i < r.stage ? 'تم' : i === r.stage ? 'المرحلة الحالية' : 'لم تبدأ'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.stage < 3 ? (
            <div className={x.stack}>
              <button
                type="button"
                className={x.textBtn}
                onClick={() => {
                  patch({ stage: r.stage + 1, tech: r.tech || 'محمد أشرف' });
                  say(STAGES[r.stage + 1]);
                }}
              >
                انقل إلى المرحلة التالية
              </button>
              {r.stage < 2 && <button type="button" className={x.btnDanger} onClick={() => setOverlay({ t: 'cancelRequest', id: r.id })}>ألغِ الطلب</button>}
            </div>
          ) : (
            <div className={x.rate}>
              <h2>{r.rating ? 'تقييم الزيارة' : 'قيّم الزيارة'}</h2>
              <div role="group" aria-label="تقييم الخدمة من 5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button type="button" key={n} aria-label={`${n} من 5`} aria-pressed={r.rating === n} onClick={() => patch({ rating: n })}>
                    {n}
                  </button>
                ))}
              </div>
              {r.rating > 0 && <p className={x.fine}>تقييمك {r.rating} من 5</p>}
            </div>
          )}
          </>
          )}
        </div>
      );
    }
    return (
      <div className={x.page}>
        <Head title="طلبات الصيانة" />
        <Panel title="طلباتك" tools={<button type="button" className={x.textBtn} onClick={() => setOverlay({ t: 'newRequest' })}>أرسل طلباً</button>}>
          {requests.length === 0 ? (
            <Nothing title="لا طلبات" action={<button type="button" className={x.btn} onClick={() => setOverlay({ t: 'newRequest' })}>أبلغ عن عطل</button>} />
          ) : (
            <div className={x.scroll}>
              <table className={x.table}>
                <thead><tr><th scope="col">الرقم</th><th scope="col">الطلب</th><th scope="col" className={x.extra}>التاريخ</th><th scope="col">الحالة</th></tr></thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td><bdi>{r.ref}</bdi></td>
                      <td><Link to={href('requests', r.id)} go={() => go('requests', r.id)} className={x.cellLink}>{r.cat} في {r.place}</Link></td>
                      <td className={x.extra}>{gDate(r.date)}</td>
                      <td className={r.cancelled ? x.cancelled : r.stage === 3 ? x.active : x.soon}>{r.cancelled ? 'ملغى' : STAGES[r.stage]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    );
  };

  /* ── overlays ── */
  const renderOverlay = () => {
    if (!overlay) return null;
    switch (overlay.t) {
      case 'profile':
        return (
          <Dialog title="بياناتي" onClose={close}>
            <ProfileForm
              onCancel={close}
              initial={profile}
              onSave={(p) => {
                setProfile(p);
                close();
                say(`حُفظت بيانات فيلا ${p.villa}`);
              }}
            />
          </Dialog>
        );
      case 'newInvoice':
        return (
          <Dialog title="فاتورة جديدة" onClose={close}>
            <InvoiceForm
              onCancel={close}
              onSave={(i) => {
                setInvoices((list) => [i, ...list]);
                close();
                say(`أضيفت الفاتورة ${i.ref}`);
              }}
            />
          </Dialog>
        );
      case 'cancelRequest':
        return (
          <Dialog title="إلغاء الطلب؟" onClose={close}>
            <p>لن يزورك الفني لهذا الطلب.</p>
            <div className={x.row}>
              <button
                type="button"
                className={x.btnDanger}
                onClick={() => {
                  setRequests((list) => list.map((i) => (i.id === overlay.id ? { ...i, cancelled: true } : i)));
                  close();
                  say('أُلغي الطلب');
                }}
              >
                ألغِ الطلب
              </button>
              <button type="button" className={x.btn} onClick={close}>أبقِه</button>
            </div>
          </Dialog>
        );
      case 'newPass':
        return (
          <Dialog title="تصريح زائر جديد" onClose={close}>
            <PassForm
              onCancel={close}
              now={now}
              onSave={(p) => {
                setPasses((list) => [p, ...list]);
                close();
                go('passes', p.id);
                say('صدر التصريح');
              }}
            />
          </Dialog>
        );
      case 'newRequest':
        return (
          <Dialog title="طلب صيانة جديد" onClose={close}>
            <RequestForm
              onCancel={close}
              onSave={(r) => {
                setRequests((list) => [r, ...list]);
                close();
                go('requests', r.id);
                say('أُرسل طلب الصيانة');
              }}
            />
          </Dialog>
        );
      case 'pay': {
        const total = invoices.filter((i) => overlay.ids.includes(i.id) && !i.paidAt).reduce((a, i) => a + withVat(i.amount), 0);
        return (
          <Dialog title="سداد الفواتير" onClose={close}>
            <PaySheet
              onCancel={close}
              total={total}
              onPaid={(method, txn) => {
                setInvoices((list) => list.map((i) => (overlay.ids.includes(i.id) && !i.paidAt ? { ...i, paidAt: todayIso(), method, txn } : i)));
                close();
                say(`سُدّد ${money(total)}`);
              }}
            />
          </Dialog>
        );
      }
      case 'cancelPass':
        return (
          <Dialog title="إلغاء التصريح؟" onClose={close}>
            <p>لن تقبل البوابة هذا الرمز بعد الإلغاء.</p>
            <div className={x.row}>
              <button
                type="button"
                className={x.btnDanger}
                onClick={() => {
                  setPasses((list) => list.map((i) => (i.id === overlay.id ? { ...i, state: 'cancelled' } : i)));
                  close();
                  say('أُلغي التصريح');
                }}
              >
                ألغِ التصريح
              </button>
              <button type="button" className={x.btn} onClick={close}>أبقِه</button>
            </div>
          </Dialog>
        );
      case 'cancelBooking': {
        const invoice = invoices.find((i) => i.id === `inv-${overlay.id}`);
        return (
          <Dialog title="إلغاء الحجز؟" onClose={close}>
            <p>
              {invoice?.paidAt
                ? 'دُفعت رسوم هذا الحجز. عند الإلغاء تُسجّل ملاحظة استرداد وتبقى الفاتورة في السجل.'
                : invoice
                  ? 'ستُحذف فاتورة الحجز غير المدفوعة وتصبح الفترة متاحة للجيران.'
                  : 'تصبح الفترة متاحة للجيران.'}
            </p>
            <div className={x.row}>
              <button
                type="button"
                className={x.btnDanger}
                onClick={() => {
                  setBookings((list) => list.filter((b) => b.id !== overlay.id));
                  setInvoices((list) =>
                    list.flatMap((i) => (i.id !== `inv-${overlay.id}` ? [i] : i.paidAt ? [{ ...i, note: 'حجز ملغى، المبلغ قيد الاسترداد' }] : [])),
                  );
                  close();
                  say('أُلغي الحجز');
                }}
              >
                ألغِ الحجز
              </button>
              <button type="button" className={x.btn} onClick={close}>أبقِه</button>
            </div>
          </Dialog>
        );
      }
      case 'confirmSlot': {
        const { facility, date, slot } = overlay;
        const f = FACILITIES[facility];
        const dup = bookings.some((b) => b.facility === facility && b.date === date);
        return (
          <Dialog title={`حجز ${f.name}`} onClose={close}>
            <div className={x.stack}>
              <p>{dayLabel(date)}، {range(...f.slots[slot])}</p>
              {f.price > 0 && <p className={x.fine}>تضاف فاتورة بمبلغ {money(withVat(f.price))} شاملاً الضريبة إلى الرسوم.</p>}
              {dup && <em className={x.error}>لديك حجز لهذا المرفق في اليوم نفسه. ألغه أولاً أو اختر يوماً آخر.</em>}
              <button
                type="button"
                className={x.btnPrimary}
                disabled={dup}
                onClick={() => {
                  const id = uid();
                  setBookings((list) => [...list, { id, facility, date, slot }]);
                  if (f.price) {
                    setInvoices((list) => [{ id: `inv-${id}`, ref: serial('WG-'), title: `حجز ${f.name}`, note: `${gDate(date)}، ${range(...f.slots[slot])}`, due: date, amount: f.price, paidAt: null, method: '' }, ...list]);
                  }
                  close();
                  say(f.price ? 'تم الحجز وأضيفت الفاتورة' : 'تم الحجز');
                }}
              >
                أكّد الحجز
              </button>
              <button type="button" className={x.btn} onClick={close}>إلغاء</button>
            </div>
          </Dialog>
        );
      }
    }
  };

  const views: Record<Page, () => React.ReactNode> = { home, passes: passesPage, book: bookPage, fees: feesPage, requests: requestsPage };

  const nav: { id: Page; label: string; count?: number }[] = [
    { id: 'home', label: 'الرئيسية' },
    { id: 'passes', label: 'التصاريح', count: openPasses.length },
    { id: 'book', label: 'الحجز' },
    { id: 'fees', label: 'الرسوم', count: due.length },
    { id: 'requests', label: 'الصيانة', count: liveRequests.length },
  ];

  return (
    <div className={x.theme} ref={shell} data-demo-scroll>
      <header className={x.masthead}>
        <div className={x.inner}>
          <b className={x.brand}>جوار</b>
          <span>مجمع {me.compound}</span>
          <span className={x.who}>{profile ? me.name : 'عبدالرحمن السبيعي'}، فيلا {me.villa}</span>
        </div>
      </header>
      <nav className={x.strip} aria-label="أقسام الموقع">
        <div className={x.inner}>
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              {n.label}
              {!!n.count && <span> ({n.count})</span>}
            </Link>
          ))}
        </div>
      </nav>
      <main className={x.main} key={`${page}/${param}`}>
        {views[page]()}
      </main>
      {renderOverlay()}
      <Toast toast={toast} />
    </div>
  );
}
