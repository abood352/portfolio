import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './jiwar.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
}
interface Invoice { id: string; title: string; note: string; due: string; amount: number; paidAt: string | null; method: string; }
interface Request { id: string; cat: string; place: string; desc: string; date: string; when: string; stage: number; rating: number; }
type FacilityId = 'pool' | 'hall' | 'court';
interface Booking { id: string; facility: FacilityId; date: string; slot: number; }

/* ───────── fixed content ───────── */
const KINDS: Record<Kind, { label: string; icon: IconName }> = {
  family: { label: 'أقارب', icon: 'users' },
  guest: { label: 'ضيف', icon: 'user' },
  delivery: { label: 'توصيل', icon: 'truck' },
  worker: { label: 'عامل صيانة', icon: 'wrench' },
};
const KIND_IDS = Object.keys(KINDS) as Kind[];

const STATUS: Record<Status, { label: string; icon: IconName }> = {
  active: { label: 'ساري', icon: 'check' },
  soon: { label: 'لم يبدأ بعد', icon: 'clock' },
  used: { label: 'تم الدخول', icon: 'door' },
  expired: { label: 'انتهت صلاحيته', icon: 'clock' },
  cancelled: { label: 'ملغى', icon: 'x' },
};

const CATS: { label: string; icon: IconName }[] = [
  { label: 'تكييف', icon: 'snow' },
  { label: 'سباكة', icon: 'wrench' },
  { label: 'كهرباء', icon: 'bulb' },
  { label: 'أبواب ونوافذ', icon: 'door' },
  { label: 'حديقة', icon: 'leaf' },
  { label: 'أخرى', icon: 'building' },
];
const PLACES = ['المجلس', 'المطبخ', 'غرف النوم', 'دورة المياه', 'الحوش', 'السطح'];
const TIMES = ['صباحاً من 8 إلى 12', 'ظهراً من 12 إلى 4', 'مساءً من 4 إلى 8'];
const STAGES = ['استلمنا الطلب', 'أُسند إلى الفني', 'الفني في الطريق', 'اكتمل العمل'];

interface Facility { name: string; hint: string; price: number; slots: [number, number][]; }
const FACILITIES: Record<FacilityId, Facility> = {
  pool: {
    name: 'المسبح',
    hint: 'حصة خاصة لأسرتك، حتى 6 أشخاص',
    price: 0,
    slots: [[360, 480], [480, 600], [960, 1080], [1080, 1200], [1200, 1320], [1320, 1440]],
  },
  hall: {
    name: 'قاعة المناسبات',
    hint: 'تتسع لأربعين ضيفاً مع ركن للضيافة',
    price: 300,
    slots: [[540, 780], [900, 1140], [1200, 1440]],
  },
  court: {
    name: 'ملعب الحي',
    hint: 'عشب صناعي لخماسيات القدم والكرة الطائرة',
    price: 0,
    slots: [[420, 480], [960, 1020], [1020, 1080], [1140, 1200], [1260, 1320], [1380, 1440]],
  },
};
const FACILITY_IDS = Object.keys(FACILITIES) as FacilityId[];

const NEWS = [
  { id: 'water', title: 'إيقاف المياه لتنظيف الخزان', day: 0, tag: 'تنبيه', body: 'تتوقف المياه عن المنطقة الشرقية يوم غد من 9 صباحاً حتى 12 ظهراً لتنظيف الخزان الرئيسي. ننصح بتعبئة ما تحتاجه قبل الموعد.' },
  { id: 'eve', title: 'أمسية الجيران الشتوية', day: -2, tag: 'فعالية', body: 'نلتقي في الساحة الوسطى مساء الخميس بعد صلاة العشاء. ركن للقهوة والحطب ومساحة ألعاب للأطفال. أحضر ما تحب مشاركته.' },
  { id: 'park', title: 'ترقيم مواقف الزوار', day: -6, tag: 'إدارة', body: 'رُقّمت مواقف الزوار قرب البوابة الجنوبية. يرجى توجيه ضيوفك إليها وترك مداخل الفلل خالية.' },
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
  if (min >= 1440) return `${Math.floor(min / 1440)} يوم و${Math.floor((min % 1440) / 60)} س`;
  return min >= 60 ? `${Math.floor(min / 60)} س و${min % 60} د` : `${min} د`;
}

const dayLabel = (iso: string) =>
  iso === todayIso() ? 'اليوم' : iso === addDays(todayIso(), 1) ? 'غداً' : gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

const withVat = (n: number) => Math.round(n * (1 + VAT) * 100) / 100;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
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
  return [
    { id: 'p-fahad', name: 'فهد العتيبي', kind: 'guest', phone: '0551203344', plate: 'ح ر ن 4821', date: t, from: 0, hours: 24, code: '482913', state: 'active', usedAt: null },
    { id: 'p-nora', name: 'نورة الشهري', kind: 'family', phone: '0503317788', plate: '', date: addDays(t, 2), from: 1020, hours: 6, code: '730158', state: 'active', usedAt: null },
    { id: 'p-parcel', name: 'مندوب طرود', kind: 'delivery', phone: '0560019922', plate: '', date: addDays(t, -1), from: 840, hours: 2, code: '216604', state: 'used', usedAt: 875 },
    { id: 'p-ac', name: 'ماجد الزهراني', kind: 'worker', phone: '0534440012', plate: 'ب ط ك 1190', date: addDays(t, -4), from: 600, hours: 4, code: '905527', state: 'active', usedAt: null },
  ];
}
function seedInvoices(): Invoice[] {
  const t = todayIso();
  return [
    { id: 'inv-311', title: 'رسوم الخدمات ربع السنوية', note: 'الحراسة والنظافة وصيانة المرافق المشتركة', due: addDays(t, 6), amount: 1200, paidAt: null, method: '' },
    { id: 'inv-312', title: 'مياه مشتركة للحدائق', note: 'حصة الفيلا من استهلاك الشهر الماضي', due: addDays(t, -3), amount: 140, paidAt: null, method: '' },
    { id: 'inv-288', title: 'رسوم الخدمات ربع السنوية', note: 'الربع السابق', due: addDays(t, -85), amount: 1200, paidAt: addDays(t, -88), method: 'مدى' },
    { id: 'inv-291', title: 'ملصق سيارة إضافي', note: 'دخول دائم للسيارة الثانية', due: addDays(t, -40), amount: 50, paidAt: addDays(t, -41), method: 'تحويل بنكي' },
  ];
}
function seedRequests(): Request[] {
  const t = todayIso();
  return [
    { id: 'r-204', cat: 'تكييف', place: 'المجلس', desc: 'المكيف يبرّد بضعف ويصدر صوتاً عند التشغيل.', date: addDays(t, -1), when: TIMES[2], stage: 1, rating: 0 },
    { id: 'r-188', cat: 'سباكة', place: 'المطبخ', desc: 'تسريب بسيط تحت المغسلة.', date: addDays(t, -12), when: TIMES[0], stage: 3, rating: 0 },
  ];
}
const SEED_BOOKINGS: Booking[] = [];

/* ───────── small pieces ───────── */
function CodeArt({ code }: { code: string }) {
  const cells: number[] = [];
  for (let i = 0; i < 121; i++) if (hash(`${code}-${i}`) % 2) cells.push(i);
  return (
    <svg className={x.codeArt} viewBox="0 0 11 11" role="img" aria-label="رسم توضيحي لرمز الدخول">
      {cells.map((i) => (
        <rect key={i} x={(i % 11) + 0.08} y={Math.floor(i / 11) + 0.08} width="0.84" height="0.84" rx="0.3" />
      ))}
    </svg>
  );
}

function Badge({ st }: { st: Status }) {
  return <span className={`${x.badge} ${x[st]}`}><Icon name={STATUS[st].icon} size={14} />{STATUS[st].label}</span>;
}

/** the signature: a perforated gate ticket with the visit on top and the code stub below */
function Ticket({ pass, now }: { pass: Pass; now: number }) {
  const st = statusOf(pass, now);
  return (
    <article className={`${x.ticket} ${isOpen(st) ? '' : x.spent}`} aria-label={`تصريح دخول ${pass.name}`}>
      <div className={x.ticketTop}>
        <div className={s.spread}><span className={x.ticketMark}>تصريح البوابة</span><Badge st={st} /></div>
        <strong className={x.ticketName}>{pass.name}</strong>
        <span>{KINDS[pass.kind].label}{pass.plate && `، لوحة ${pass.plate}`}</span>
        <dl className={x.ticketGrid}>
          <div><dt>اليوم</dt><dd>{dayLabel(pass.date)}</dd></div>
          <div><dt>من</dt><dd>{timeLabel(pass.from)}</dd></div>
          <div><dt>حتى</dt><dd>{timeLabel(pass.from + pass.hours * 60)}</dd></div>
        </dl>
      </div>
      <div className={x.perf} aria-hidden="true" />
      <div className={x.stub}>
        <CodeArt code={pass.code} />
        <div>
          <small>رمز الدخول</small>
          <b className={`${x.code} ${s.num}`}>{pass.code}</b>
          <small>
            {st === 'active' && `ينتهي بعد ${remaining(passEnd(pass) - now)}`}
            {st === 'soon' && `يبدأ بعد ${remaining(localMs(pass.date, pass.from) - now)}`}
            {st === 'used' && pass.usedAt !== null && `دخل الساعة ${timeLabel(pass.usedAt)}`}
            {st === 'expired' && 'لن تقبله البوابة'}
            {st === 'cancelled' && 'أُلغي ولن تقبله البوابة'}
          </small>
        </div>
      </div>
    </article>
  );
}

function FacilityArt({ id }: { id: FacilityId }) {
  return (
    <svg className={x.art} viewBox="0 0 64 48" aria-hidden="true">
      {id === 'pool' && (
        <>
          <path d="M6 24q6-5 13 0t13 0 13 0 13 0M6 34q6-5 13 0t13 0 13 0 13 0" />
          <path d="M42 22V9a4 4 0 0 1 8 0M30 22V9a4 4 0 0 1 8 0M30 13h12" />
        </>
      )}
      {id === 'hall' && <path d="M6 42h52M10 42V20q10-18 22 0 12-18 22 0v22M32 20v22M16 42V28q5-9 10 0v14M38 42V28q5-9 10 0v14" />}
      {id === 'court' && <path d="M5 8h54v32H5zM32 8v32M32 17a7 7 0 1 0 0 14 7 7 0 1 0 0-14M5 16h9v16H5M59 16h-9v16h9" />}
    </svg>
  );
}

function Head({ title, sub, back }: { title: string; sub?: string; back?: { to: string; go: () => void } }) {
  return (
    <header className={x.head}>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          <Icon name="arrowR" size={18} />
          رجوع
        </Link>
      )}
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Missing({ to, go }: { to: string; go: () => void }) {
  return (
    <Empty
      icon="search"
      title="لم نجد ما تبحث عنه"
      hint="ربما حُذف العنصر أو أن الرابط غير صحيح."
      action={
        <Link to={to} go={go} className={s.btnPrimary}>العودة إلى القائمة</Link>
      }
    />
  );
}

/* ───────── forms ───────── */
function PassForm({ now, onSave }: { now: number; onSave: (p: Pass) => void }) {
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
    <form className={s.stack} onSubmit={submit} noValidate>
      <div className={x.chips} role="group" aria-label="نوع الزيارة">
        {KIND_IDS.map((k) => (
          <button type="button" key={k} className={x.chip} aria-pressed={kind === k} onClick={() => setKind(k)}><Icon name={KINDS[k].icon} size={16} />{KINDS[k].label}</button>
        ))}
      </div>
      <label className={s.field}>
        <span>اسم الزائر</span>
        <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} autoComplete="off" />
        {err(errors.name)}
      </label>
      <label className={s.field}>
        <span>جوال الزائر</span>
        <input className={s.input} dir="ltr" inputMode="numeric" maxLength={10} placeholder="05xxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!errors.phone} />
        {err(errors.phone)}
      </label>
      <label className={s.field}><span>لوحة السيارة (اختياري)</span><input className={s.input} value={plate} maxLength={14} onChange={(e) => setPlate(e.target.value)} /></label>
      <label className={s.field}><span>تاريخ الزيارة</span><input className={s.input} type="date" min={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />{err(errors.date)}</label>
      <div className={x.pair}>
        <label className={s.field}>
          <span>من الساعة</span>
          <select className={s.input} value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h * 60}>{timeLabel(h * 60)}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>مدة الصلاحية</span>
          <select className={s.input} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            <option value={2}>ساعتان</option>
            <option value={4}>4 ساعات</option>
            <option value={8}>8 ساعات</option>
            <option value={24}>24 ساعة</option>
          </select>
        </label>
      </div>
      {err(errors.time)}
      <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ إصدار التصريح' : 'أصدر التصريح'}</button>
    </form>
  );
}

function RequestForm({ onSave }: { onSave: (r: Request) => void }) {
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
    run(() => onSave({ id: `r-${uid()}`, cat, place, when, desc: desc.trim(), date: todayIso(), stage: 0, rating: 0 }));
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <div className={x.chips} role="group" aria-label="نوع العطل">
        {CATS.map((c) => (
          <button type="button" key={c.label} className={x.chip} aria-pressed={cat === c.label} onClick={() => setCat(c.label)}><Icon name={c.icon} size={16} />{c.label}</button>
        ))}
      </div>
      {tried && catError && <em className={x.error}>{catError}</em>}
      <label className={s.field}>
        <span>المكان في المنزل</span>
        <select className={s.input} value={place} onChange={(e) => setPlace(e.target.value)}>
          {PLACES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label className={s.field}>
        <span>وصف المشكلة</span>
        <textarea className={`${s.input} ${x.area}`} rows={3} maxLength={240} value={desc} onChange={(e) => setDesc(e.target.value)} aria-invalid={tried && !!descError} />
        {tried && descError && <em className={x.error}>{descError}</em>}
      </label>
      <label className={s.field}>
        <span>الوقت المناسب للزيارة</span>
        <select className={s.input} value={when} onChange={(e) => setWhen(e.target.value)}>
          {TIMES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإرسال' : 'أرسل الطلب'}</button>
    </form>
  );
}

function PaySheet({ total, onPaid }: { total: number; onPaid: (method: string) => void }) {
  const [method, setMethod] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (method) run(() => onPaid(method), 1100);
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <fieldset className={x.methods}>
        <legend>طريقة الدفع</legend>
        {['مدى', 'بطاقة ائتمانية', 'تحويل بنكي'].map((m) => (
          <label key={m} className={x.method}><input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />{m}</label>
        ))}
      </fieldset>
      {tried && !method && <em className={x.error}>اختر طريقة الدفع</em>}
      <p className={x.fine}>دفع تجريبي: لا تُطلب بيانات بطاقة ولا يُخصم أي مبلغ.</p>
      <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ تأكيد الدفع' : `ادفع ${money(total)}`}</button>
    </form>
  );
}

/* ───────── app ───────── */
type Overlay = { t: 'newPass' } | { t: 'newRequest' } | { t: 'pay'; ids: string[] } | { t: 'cancelPass'; id: string } | { t: 'cancelBooking'; id: string } | { t: 'confirmSlot'; facility: FacilityId; date: string; slot: number } | null;

export default function Jiwar() {
  const { page, param, go, href } = useRoute('jiwar', PAGES, PAGES[0]);
  const [passes, setPasses] = usePersisted<Pass[]>('jiwar:passes', seedPasses);
  const [invoices, setInvoices] = usePersisted<Invoice[]>('jiwar:invoices', seedInvoices);
  const [requests, setRequests] = usePersisted<Request[]>('jiwar:requests', seedRequests);
  const [bookings, setBookings] = usePersisted<Booking[]>('jiwar:bookings', SEED_BOOKINGS);
  const [votes, setVotes] = usePersisted<Record<string, number>>('jiwar:votes', {});
  const [read, setRead] = usePersisted<string[]>('jiwar:read', ['park']);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [day, setDay] = useState(todayIso());
  const [passTab, setPassTab] = useState<'open' | 'past'>('open');
  const [query, setQuery] = useState('');
  const [toast, say] = useToast();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);

  const titles: Record<Page, string> = { home: 'الرئيسية', passes: 'تصاريح الزوار', book: 'حجز المرافق', fees: 'الرسوم', requests: 'الصيانة' };
  useTitle(`${titles[page]} — جوار`);

  const openPasses = passes.filter((p) => isOpen(statusOf(p, now))).sort((a, b) => localMs(a.date, a.from) - localMs(b.date, b.from));
  const due = invoices.filter((i) => !i.paidAt);
  const dueTotal = due.reduce((a, i) => a + withVat(i.amount), 0);
  const liveRequests = requests.filter((r) => r.stage < 3);
  const upcoming = bookings
    .filter((b) => localMs(b.date, FACILITIES[b.facility].slots[b.slot][1]) > now)
    .sort((a, b) => localMs(a.date, FACILITIES[a.facility].slots[a.slot][0]) - localMs(b.date, FACILITIES[b.facility].slots[b.slot][0]));
  const close = () => setOverlay(null);
  const back = (to: Page) => ({ to: href(to), go: () => go(to) });

  const share = async (p: Pass) => {
    const text = `تصريح دخول ${p.name}: الرمز ${p.code}، ${dayLabel(p.date)} من ${timeLabel(p.from)}`;
    try {
      await navigator.clipboard.writeText(text);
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
      const item = NEWS.find((n) => n.id === param);
      if (!item) return <Missing to={href('home')} go={() => go('home')} />;
      return <div className={x.page}><Head title={item.title} sub={`${item.tag}، ${gDate(addDays(todayIso(), item.day))}`} back={back('home')} /><p className={x.body}>{item.body}</p></div>;
    }
    const next = openPasses[0];
    return (
      <div className={x.page}>
        <header className={x.hello}>
          <div><h1>أهلاً أبا سلمان</h1><p>فيلا 14، مجمع واحة الغدير</p></div>
          <button type="button" className={x.round} aria-label="تصريح جديد" onClick={() => setOverlay({ t: 'newPass' })}><Icon name="plus" size={22} /></button>
        </header>
        {next ? (
          <Link to={href('passes', next.id)} go={() => go('passes', next.id)} className={x.ticketLink}><Ticket pass={next} now={now} /></Link>
        ) : (
          <Empty
            icon="door"
            title="لا يوجد زائر منتظر"
            hint="أصدر تصريحاً ليدخل ضيفك دون اتصال من البوابة."
            action={
              <button type="button" className={s.btnPrimary} onClick={() => setOverlay({ t: 'newPass' })}>تصريح جديد</button>
            }
          />
        )}
        <ul className={x.shortcuts}>
          <li><Link to={href('fees')} go={() => go('fees')}><Icon name="receipt" size={20} /><span>المستحق عليك</span><b>{due.length ? money(dueTotal) : 'لا شيء'}</b></Link></li>
          <li>
            <Link to={href('requests')} go={() => go('requests')}>
              <Icon name="wrench" size={20} />
              <span>طلبات الصيانة</span>
              <b>{liveRequests.length ? arCount(liveRequests.length, 'طلب جارٍ', 'طلبان جاريان', 'طلبات جارية', 'طلباً جارياً') : 'لا طلبات جارية'}</b>
            </Link>
          </li>
          <li>
            <Link to={href('book')} go={() => go('book')}>
              <Icon name="calendar" size={20} />
              <span>حجزك القادم</span>
              <b>{upcoming[0] ? `${FACILITIES[upcoming[0].facility].name}، ${dayLabel(upcoming[0].date)}` : 'احجز مرفقاً'}</b>
            </Link>
          </li>
        </ul>
        <section className={s.stack} aria-labelledby="jw-news">
          <h2 id="jw-news">إعلانات الإدارة</h2>
          <ul className={x.news}>
            {NEWS.map((n) => (
              <li key={n.id}>
                <Link
                  to={href('home', n.id)}
                  go={() => {
                    setRead((r) => (r.includes(n.id) ? r : [...r, n.id]));
                    go('home', n.id);
                  }}
                >
                  <span><strong>{n.title}</strong><small>{n.tag}، {gDate(addDays(todayIso(), n.day))}</small></span>
                  {!read.includes(n.id) && <em className={x.fresh}>جديد</em>}
                  <Icon name="chevL" size={16} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className={s.stack} aria-labelledby="jw-polls">
          <h2 id="jw-polls">رأي الجيران</h2>
          {POLLS.map((poll) => {
            const mine: number | undefined = votes[poll.id];
            const counts = poll.votes.map((v, i) => v + (mine === i ? 1 : 0));
            const total = counts.reduce((a, b) => a + b, 0);
            return (
              <div key={poll.id} className={x.poll}>
                <h3>{poll.q}</h3>
                {poll.options.map((o, i) => {
                  const pct = Math.round((counts[i] / total) * 100);
                  return (
                    <button key={o} type="button" className={x.option} aria-pressed={mine === i} onClick={() => setVotes((v) => ({ ...v, [poll.id]: i }))}>
                      {mine !== undefined && <i style={{ transform: `scaleX(${pct / 100})` }} aria-hidden="true" />}
                      <span>{mine === i && <Icon name="check" size={15} />}{o}</span>
                      {mine !== undefined && <b className={s.num}>{pct}%</b>}
                    </button>
                  );
                })}
                <small>{mine === undefined ? 'صوّت لترى النتيجة' : `${total} صوتاً، ويمكنك تغيير اختيارك`}</small>
              </div>
            );
          })}
        </section>
      </div>
    );
  };

  /* ── passes ── */
  const passesPage = () => {
    if (param) {
      const p = passes.find((i) => i.id === param);
      if (!p) return <Missing to={href('passes')} go={() => go('passes')} />;
      const st = statusOf(p, now);
      return (
        <div className={x.page}>
          <Head title="تصريح الدخول" sub="أرسل الرمز لزائرك ليعرضه عند البوابة" back={back('passes')} />
          <Ticket pass={p} now={now} />
          {isOpen(st) ? (
            <div className={s.stack}>
              <button type="button" className={s.btnPrimary} onClick={() => void share(p)}>
                <Icon name="copy" />
                انسخ التفاصيل للزائر
              </button>
              {st === 'active' && (
                <button type="button" className={s.btn} onClick={() => enter(p)}>
                  <Icon name="door" />
                  محاكاة وصول الزائر إلى البوابة
                </button>
              )}
              <button type="button" className={s.btnDanger} onClick={() => setOverlay({ t: 'cancelPass', id: p.id })}>ألغِ التصريح</button>
            </div>
          ) : (
            <button
              type="button"
              className={s.btnPrimary}
              onClick={() => {
                const copy: Pass = { ...p, id: `p-${uid()}`, date: todayIso(), from: new Date().getHours() * 60, hours: 4, code: newCode(), state: 'active', usedAt: null };
                setPasses((list) => [copy, ...list]);
                go('passes', copy.id);
                say('صدر تصريح جديد لأربع ساعات');
              }}
            >
              <Icon name="refresh" />
              أعد إصداره لليوم
            </button>
          )}
        </div>
      );
    }
    const past = passes.filter((p) => !isOpen(statusOf(p, now)));
    const list = (passTab === 'open' ? openPasses : past).filter((p) => p.name.includes(query.trim()));
    return (
      <div className={x.page}>
        <Head title="تصاريح الزوار" />
        <button type="button" className={s.btnPrimary} onClick={() => setOverlay({ t: 'newPass' })}>
          <Icon name="plus" />
          تصريح جديد
        </button>
        <label className={s.field}><span>ابحث باسم الزائر</span><input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <div className={x.switch} role="group" aria-label="عرض التصاريح">
          <button type="button" aria-pressed={passTab === 'open'} onClick={() => setPassTab('open')}>القادمة ({openPasses.length})</button>
          <button type="button" aria-pressed={passTab === 'past'} onClick={() => setPassTab('past')}>السابقة ({past.length})</button>
        </div>
        {list.length === 0 ? (
          query.trim() ? (
            <Empty
              icon="search"
              title="لا نتائج بهذا الاسم"
              action={
                <button type="button" className={s.btn} onClick={() => setQuery('')}>امسح البحث</button>
              }
            />
          ) : <Empty icon="door" title={passTab === 'open' ? 'لا تصاريح قادمة' : 'لا تصاريح سابقة'} hint="تظهر التصاريح هنا بعد إصدارها." />
        ) : (
          <ul className={x.rows}>
            {list.map((p) => (
              <li key={p.id}>
                <Link to={href('passes', p.id)} go={() => go('passes', p.id)} className={x.rowLink}>
                  <span className={x.disc}><Icon name={KINDS[p.kind].icon} size={20} /></span>
                  <span className={x.grow}><strong>{p.name}</strong><small>{dayLabel(p.date)}، {timeLabel(p.from)}</small></span>
                  <Badge st={statusOf(p, now)} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  /* ── facilities ── */
  const bookPage = () => {
    if (param && !FACILITY_IDS.includes(param as FacilityId)) return <Missing to={href('book')} go={() => go('book')} />;
    const current: FacilityId = param ? (param as FacilityId) : 'pool';
    const f = FACILITIES[current];
    return (
      <div className={x.page}>
        <Head title="حجز المرافق" sub="حجز واحد لكل مرفق في اليوم" />
        <nav className={x.facilities} aria-label="المرافق">
          {FACILITY_IDS.map((id) => (
            <Link key={id} to={href('book', id)} go={() => go('book', id)} current={id === current} className={x.facility}><FacilityArt id={id} />{FACILITIES[id].name}</Link>
          ))}
        </nav>
        <p className={x.body}>{f.hint}. {f.price ? `رسوم الفترة ${sar(f.price)} قبل ضريبة القيمة المضافة.` : 'دون رسوم.'}</p>
        <div className={x.days} role="group" aria-label="اليوم">
          {Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i)).map((d) => (
            <button type="button" key={d} aria-pressed={day === d} onClick={() => setDay(d)}><small>{gDate(d, { weekday: 'short' })}</small><b className={s.num}>{gDate(d, { day: 'numeric' })}</b></button>
          ))}
        </div>
        <ul className={x.slots}>
          {f.slots.map(([a, b], i) => {
            const mine = bookings.some((k) => k.facility === current && k.date === day && k.slot === i);
            const over = localMs(day, b) <= now;
            const taken = !mine && takenByOthers(current, day, i);
            return (
              <li key={a}>
                <button type="button" className={`${x.slot} ${mine ? x.mine : ''}`} disabled={mine || over || taken} onClick={() => setOverlay({ t: 'confirmSlot', facility: current, date: day, slot: i })}>
                  <span>{range(a, b)}</span>
                  <small>{mine ? 'حجزك' : over ? 'انتهت' : taken ? 'محجوزة' : 'متاحة'}</small>
                </button>
              </li>
            );
          })}
        </ul>
        <section className={s.stack} aria-labelledby="jw-mine">
          <h2 id="jw-mine">حجوزاتك القادمة</h2>
          {upcoming.length === 0 ? (
            <Empty icon="calendar" title="لا حجوزات بعد" hint="اختر فترة متاحة من الأعلى." />
          ) : (
            <ul className={x.rows}>
              {upcoming.map((b) => (
                <li key={b.id} className={x.rowLink}>
                  <span className={x.grow}><strong>{FACILITIES[b.facility].name}</strong><small>{dayLabel(b.date)}، {range(...FACILITIES[b.facility].slots[b.slot])}</small></span>
                  <button type="button" className={s.btnDanger} onClick={() => setOverlay({ t: 'cancelBooking', id: b.id })}>إلغاء</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  };

  /* ── fees ── */
  const feesPage = () => {
    if (param) {
      const inv = invoices.find((i) => i.id === param);
      if (!inv) return <Missing to={href('fees')} go={() => go('fees')} />;
      return (
        <div className={x.page}>
          <Head title={inv.title} sub={inv.note} back={back('fees')} />
          <dl className={x.receipt}>
            <div><dt>رقم الفاتورة</dt><dd className={s.num}>{inv.id.toUpperCase()}</dd></div>
            <div><dt>تاريخ الاستحقاق</dt><dd>{gDate(inv.due)}</dd></div>
            <div><dt>المبلغ</dt><dd>{money(inv.amount)}</dd></div>
            <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{money(withVat(inv.amount) - inv.amount)}</dd></div>
            <div className={x.total}><dt>الإجمالي</dt><dd>{money(withVat(inv.amount))}</dd></div>
          </dl>
          {inv.paidAt ? (
            <p className={x.paid}>
              <Icon name="check" />
              دُفعت يوم {gDate(inv.paidAt)} عبر {inv.method}
            </p>
          ) : <button type="button" className={s.btnPrimary} onClick={() => setOverlay({ t: 'pay', ids: [inv.id] })}>ادفع {money(withVat(inv.amount))}</button>}
        </div>
      );
    }
    const paid = invoices.filter((i) => i.paidAt);
    const line = (i: Invoice) => {
      const late = !i.paidAt && i.due < todayIso();
      return (
        <li key={i.id}>
          <Link to={href('fees', i.id)} go={() => go('fees', i.id)} className={x.rowLink}>
            <span className={x.grow}>
              <strong>{i.title}</strong>
              <small className={late ? x.late : undefined}>{i.paidAt ? `مدفوعة، ${gDate(i.paidAt)}` : late ? `متأخرة منذ ${gDate(i.due)}` : `تستحق ${gDate(i.due)}`}</small>
            </span>
            <b>{money(withVat(i.amount))}</b>
          </Link>
        </li>
      );
    };
    return (
      <div className={x.page}>
        <Head title="الرسوم والمدفوعات" />
        <div className={x.balance}>
          <span>المستحق عليك شاملاً الضريبة</span>
          <strong>{money(dueTotal)}</strong>
          {due.length > 0 ? (
            <button type="button" className={x.goldBtn} onClick={() => setOverlay({ t: 'pay', ids: due.map((i) => i.id) })}>ادفع الكل</button>
          ) : <span>حسابك مسدد بالكامل</span>}
        </div>
        {due.length > 0 && <section className={s.stack} aria-labelledby="jw-due"><h2 id="jw-due">بانتظار الدفع</h2><ul className={x.rows}>{due.map(line)}</ul></section>}
        <section className={s.stack} aria-labelledby="jw-paid"><h2 id="jw-paid">سجل المدفوعات</h2>{paid.length ? <ul className={x.rows}>{paid.map(line)}</ul> : <Empty icon="receipt" title="لا مدفوعات بعد" />}</section>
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
        <div className={x.page}>
          <Head title={`${r.cat} في ${r.place}`} sub={`${gDate(r.date)}، ${r.when}`} back={back('requests')} />
          <p className={x.body}>{r.desc}</p>
          <ol className={x.stages} aria-label="مراحل الطلب">
            {STAGES.map((label, i) => (
              <li key={label} className={i <= r.stage ? x.done : undefined} aria-current={i === r.stage ? 'step' : undefined}>
                <span>{i <= r.stage ? <Icon name="check" size={14} /> : i + 1}</span>
                <div><strong>{label}</strong><small>{i < r.stage ? 'تم' : i === r.stage ? 'المرحلة الحالية' : 'لم تبدأ'}</small></div>
              </li>
            ))}
          </ol>
          {r.stage < 3 ? (
            <button
              type="button"
              className={s.btn}
              onClick={() => {
                patch({ stage: r.stage + 1 });
                say(STAGES[r.stage + 1]);
              }}
            >
              <Icon name="play" />
              محاكاة تحديث من فريق الصيانة
            </button>
          ) : (
            <div className={x.rate}>
              <h2>{r.rating ? 'شكراً على تقييمك' : 'كيف كانت الخدمة؟'}</h2>
              <div role="group" aria-label="تقييم الخدمة من 5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button type="button" key={n} aria-label={`${n} من 5`} aria-pressed={r.rating === n} className={n <= r.rating ? x.lit : undefined} onClick={() => patch({ rating: n })}>
                    <Icon name="star" size={26} />
                  </button>
                ))}
              </div>
              {r.rating > 0 && <small>تقييمك {r.rating} من 5</small>}
            </div>
          )}
        </div>
      );
    }
    return (
      <div className={x.page}>
        <Head title="طلبات الصيانة" sub="تابع طلبك من الاستلام حتى الإنجاز" />
        <button type="button" className={s.btnPrimary} onClick={() => setOverlay({ t: 'newRequest' })}>
          <Icon name="plus" />
          طلب صيانة جديد
        </button>
        {requests.length === 0 ? (
          <Empty icon="wrench" title="لا طلبات بعد" hint="أبلغنا عن أي عطل وسنرسل الفني." />
        ) : (
          <ul className={x.rows}>
            {requests.map((r) => (
              <li key={r.id}>
                <Link to={href('requests', r.id)} go={() => go('requests', r.id)} className={x.rowLink}>
                  <span className={x.disc}><Icon name={CATS.find((c) => c.label === r.cat)?.icon ?? 'wrench'} size={20} /></span>
                  <span className={x.grow}>
                    <strong>{r.cat} في {r.place}</strong>
                    <small>{STAGES[r.stage]}</small>
                    <span className={x.meter} aria-hidden="true">
                      {STAGES.map((st, i) => (
                        <i key={st} className={i <= r.stage ? x.on : undefined} />
                      ))}
                    </span>
                  </span>
                  <Icon name="chevL" size={16} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  /* ── overlays ── */
  const renderOverlay = () => {
    if (!overlay) return null;
    switch (overlay.t) {
      case 'newPass':
        return (
          <Sheet title="تصريح زائر جديد" onClose={close}>
            <PassForm
              now={now}
              onSave={(p) => {
                setPasses((list) => [p, ...list]);
                close();
                go('passes', p.id);
                say('صدر التصريح');
              }}
            />
          </Sheet>
        );
      case 'newRequest':
        return (
          <Sheet title="طلب صيانة جديد" onClose={close}>
            <RequestForm
              onSave={(r) => {
                setRequests((list) => [r, ...list]);
                close();
                go('requests', r.id);
                say('أُرسل طلب الصيانة');
              }}
            />
          </Sheet>
        );
      case 'pay': {
        const total = invoices.filter((i) => overlay.ids.includes(i.id) && !i.paidAt).reduce((a, i) => a + withVat(i.amount), 0);
        return (
          <Sheet title="إتمام الدفع" onClose={close}>
            <PaySheet
              total={total}
              onPaid={(method) => {
                setInvoices((list) => list.map((i) => (overlay.ids.includes(i.id) && !i.paidAt ? { ...i, paidAt: todayIso(), method } : i)));
                close();
                say('تم الدفع التجريبي وحُفظ الإيصال');
              }}
            />
          </Sheet>
        );
      }
      case 'cancelPass':
        return (
          <Dialog title="إلغاء التصريح؟" onClose={close}>
            <p>لن تقبل البوابة هذا الرمز بعد الإلغاء.</p>
            <div className={s.row}>
              <button
                type="button"
                className={s.btnDanger}
                onClick={() => {
                  setPasses((list) => list.map((i) => (i.id === overlay.id ? { ...i, state: 'cancelled' } : i)));
                  close();
                  say('أُلغي التصريح');
                }}
              >
                ألغِ التصريح
              </button>
              <button type="button" className={s.btn} onClick={close}>أبقِه</button>
            </div>
          </Dialog>
        );
      case 'cancelBooking': {
        const invoice = invoices.find((i) => i.id === `inv-${overlay.id}`);
        return (
          <Dialog title="إلغاء الحجز؟" onClose={close}>
            <p>
              {invoice?.paidAt
                ? 'دُفعت رسوم هذا الحجز. عند الإلغاء تُسجّل ملاحظة استرداد تجريبية وتبقى الفاتورة في السجل.'
                : invoice
                  ? 'ستُحذف فاتورة الحجز غير المدفوعة وتصبح الفترة متاحة للجيران.'
                  : 'تصبح الفترة متاحة للجيران.'}
            </p>
            <div className={s.row}>
              <button
                type="button"
                className={s.btnDanger}
                onClick={() => {
                  setBookings((list) => list.filter((b) => b.id !== overlay.id));
                  setInvoices((list) =>
                    list.flatMap((i) => (i.id !== `inv-${overlay.id}` ? [i] : i.paidAt ? [{ ...i, note: 'حجز ملغى، المبلغ قيد الاسترداد (تجريبي)' }] : [])),
                  );
                  close();
                  say('أُلغي الحجز');
                }}
              >
                ألغِ الحجز
              </button>
              <button type="button" className={s.btn} onClick={close}>أبقِه</button>
            </div>
          </Dialog>
        );
      }
      case 'confirmSlot': {
        const { facility, date, slot } = overlay;
        const f = FACILITIES[facility];
        const dup = bookings.some((b) => b.facility === facility && b.date === date);
        return (
          <Sheet title={`حجز ${f.name}`} onClose={close}>
            <div className={s.stack}>
              <p className={x.body}>{dayLabel(date)}، {range(...f.slots[slot])}</p>
              {f.price > 0 && <p className={x.fine}>تضاف فاتورة بمبلغ {money(withVat(f.price))} شاملاً الضريبة إلى الرسوم.</p>}
              {dup && <em className={x.error}>لديك حجز لهذا المرفق في اليوم نفسه. ألغه أولاً أو اختر يوماً آخر.</em>}
              <button
                type="button"
                className={s.btnPrimary}
                disabled={dup}
                onClick={() => {
                  const id = uid();
                  setBookings((list) => [...list, { id, facility, date, slot }]);
                  if (f.price) {
                    setInvoices((list) => [{ id: `inv-${id}`, title: `حجز ${f.name}`, note: `${gDate(date)}، ${range(...f.slots[slot])}`, due: date, amount: f.price, paidAt: null, method: '' }, ...list]);
                  }
                  close();
                  say(f.price ? 'تم الحجز وأضيفت الفاتورة' : 'تم الحجز');
                }}
              >
                أكّد الحجز
              </button>
            </div>
          </Sheet>
        );
      }
    }
  };

  const views: Record<Page, () => React.ReactNode> = { home, passes: passesPage, book: bookPage, fees: feesPage, requests: requestsPage };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>جوار</p>
          <p>تطبيق سكان المجمعات: تصريح الزائر والرسوم والصيانة وحجز المرافق في مكان واحد.</p>
          <p>جرّب إصدار تصريح جديد، ثم افتحه وحاكِ وصول الزائر إلى البوابة.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'home', label: 'الرئيسية', icon: 'home' },
            { id: 'passes', label: 'التصاريح', icon: 'door' },
            { id: 'book', label: 'الحجز', icon: 'calendar' },
            { id: 'fees', label: 'الرسوم', icon: 'receipt', count: due.length },
            { id: 'requests', label: 'الصيانة', icon: 'wrench', count: liveRequests.length },
          ]}
        />
      }
      overlay={
        <>
          {renderOverlay()}
          <Toast toast={toast} />
        </>
      }
    >
      {views[page]()}
    </PhoneStage>
  );
}
