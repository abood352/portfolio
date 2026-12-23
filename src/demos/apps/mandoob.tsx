import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import { useEffect, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import x from './mandoob.module.css';
import { Empty, PhoneStage, TabBar, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Tag, Toast, s } from '../ui';

const PAGES = ['home', 'trip', 'earnings', 'history'] as const;
type Page = (typeof PAGES)[number];
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

const APP = 'مندوب';
const ACCEPT_SECONDS = 20;
const OFFER_DELAY = 3500;
const DRIVE_STEP = 10;

/* ───────── fictional orders ───────── */
type Pt = [number, number];

interface Offer {
  id: string;
  merchant: string;
  pickupArea: string;
  dropArea: string;
  customer: string;
  address: string;
  items: string[];
  km: number;
  minutes: number;
  fare: number;
  tip: number;
  /** cash the driver collects at the door, 0 when prepaid */
  cash: number;
  code: string;
  toPickup: Pt[];
  toDrop: Pt[];
}

const START: Pt = [40, 200];

const OFFERS: Offer[] = [
  {
    id: 'MD-5120', merchant: 'مطبخ دانة', pickupArea: 'الملقا', dropArea: 'الصحافة', customer: 'نورة العتيبي', address: 'شارع 14، مبنى 7، الدور 2',
    items: ['طبق كبسة دجاج', 'سلطة خضراء', 'لبن بارد'], km: 6.4, minutes: 22, fare: 18.5, tip: 5, cash: 0, code: '4821',
    toPickup: [START, [40, 140], [120, 140], [120, 80]], toDrop: [[120, 80], [200, 80], [200, 140], [280, 140], [280, 50]],
  },
  {
    id: 'MD-5121', merchant: 'مخبز السنابل', pickupArea: 'النرجس', dropArea: 'الياسمين', customer: 'فهد القحطاني', address: 'حي الياسمين، فيلا 22',
    items: ['خبز بر', 'فطائر جبن 6 حبات'], km: 3.8, minutes: 15, fare: 13, tip: 0, cash: 46, code: '7305',
    toPickup: [START, [120, 200], [120, 140], [200, 140]], toDrop: [[200, 140], [200, 200], [280, 200]],
  },
  {
    id: 'MD-5122', merchant: 'بقالة ركن الحي', pickupArea: 'العقيق', dropArea: 'الملقا', customer: 'ريم الشمري', address: 'طريق الخزامى، برج ب، شقة 31',
    items: ['كرتون ماء', 'حليب طازج 2 لتر', 'بيض 30 حبة', 'تمر 1 كجم'], km: 8.1, minutes: 27, fare: 22, tip: 3, cash: 0, code: '1964',
    toPickup: [START, [40, 80], [200, 80]], toDrop: [[200, 80], [200, 20], [280, 20], [280, 110], [320, 110]],
  },
  {
    id: 'MD-5123', merchant: 'محمصة غيم', pickupArea: 'الياسمين', dropArea: 'النرجس', customer: 'سلطان الدوسري', address: 'مجمع المكاتب، المدخل الشرقي',
    items: ['قهوة مقطرة 3 أكواب', 'كيكة تمر'], km: 4.5, minutes: 17, fare: 15.5, tip: 7, cash: 0, code: '2588',
    toPickup: [START, [120, 200], [120, 80], [200, 80]], toDrop: [[200, 80], [280, 80], [280, 170], [320, 170]],
  },
];

const offerById = (id: string) => OFFERS.find((o) => o.id === id);

/* ───────── trips ───────── */
interface Trip {
  id: string;
  offerId: string;
  date: string;
  minute: number;
  status: 'done' | 'cancelled';
  proof?: 'code' | 'sign';
  signature?: string;
  reason?: string;
}

type Stage = 'toPickup' | 'atPickup' | 'toDrop' | 'atDrop';

interface Job {
  offerId: string;
  stage: Stage;
  progress: number;
  paused: boolean;
  picked: number[];
}

interface Offering {
  id: string;
  left: number;
  paused: boolean;
}

function seedTrips(): Trip[] {
  const rows: [number, number, number, Trip['status']][] = [
    [0, 750, 0, 'done'], [0, 795, 1, 'done'], [0, 1005, 3, 'done'],
    [1, 790, 2, 'done'], [1, 1185, 0, 'done'], [1, 1240, 1, 'cancelled'], [1, 1300, 3, 'done'],
    [2, 735, 1, 'done'], [2, 1200, 2, 'done'], [2, 1265, 0, 'done'],
    [3, 1150, 3, 'done'], [3, 1215, 2, 'done'],
    [4, 760, 0, 'done'], [4, 1190, 1, 'done'], [4, 1280, 2, 'done'], [4, 1330, 3, 'done'],
    [5, 1170, 2, 'done'], [6, 745, 3, 'done'], [6, 1210, 0, 'done'],
  ];
  return rows.map(([ago, minute, o, status], i) => ({
    id: `T-${2300 - i}`,
    offerId: OFFERS[o].id,
    date: addDays(todayIso(), -ago),
    minute,
    status,
    proof: status === 'done' ? (i % 3 === 0 ? 'sign' : 'code') : undefined,
    reason: status === 'cancelled' ? 'ألغى المتجر الطلب' : undefined,
  }));
}

const earnOf = (t: Trip) => {
  const o = offerById(t.offerId);
  return t.status === 'done' && o ? o.fare + o.tip : 0;
};
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const isPeak = (minute: number) => (minute >= 720 && minute < 900) || (minute >= 1140 && minute < 1380);
const tripsCount = (n: number) => (n === 1 ? 'رحلة واحدة' : n === 2 ? 'رحلتان' : n >= 3 && n <= 10 ? `${n} رحلات` : `${n} رحلة`);
const lastDays = () => Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i - 6));

interface Target {
  id: string;
  label: string;
  have: number;
  need: number;
  bonus: number;
}

function targetsOf(trips: Trip[]): Target[] {
  const done = trips.filter((t) => t.status === 'done');
  const today = done.filter((t) => t.date === todayIso());
  const week = lastDays();
  return [
    { id: 'peak', label: '4 رحلات في وقت الذروة اليوم', have: today.filter((t) => isPeak(t.minute)).length, need: 4, bonus: 30 },
    { id: 'day', label: '6 رحلات مكتملة اليوم', have: today.length, need: 6, bonus: 45 },
    { id: 'week', label: '30 رحلة خلال 7 أيام', have: done.filter((t) => week.includes(t.date)).length, need: 30, bonus: 150 },
  ];
}
const bonusOf = (targets: Target[]) => targets.reduce((a, t) => a + (t.have >= t.need ? t.bonus : 0), 0);

/* ───────── map ───────── */
function pointAt(path: Pt[], percent: number): Pt {
  const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  let rest = (lengths.reduce((a, b) => a + b, 0) * percent) / 100;
  for (let i = 0; i < lengths.length; i++) {
    if (rest <= lengths[i]) {
      const k = lengths[i] ? rest / lengths[i] : 0;
      return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k];
    }
    rest -= lengths[i];
  }
  return path[path.length - 1];
}

const line = (path: Pt[]) => path.map((p) => p.join(',')).join(' ');

function CityMap({ offer, leg, progress = 0, label }: { offer?: Offer; leg?: 'pickup' | 'drop'; progress?: number; label: string }) {
  const active = offer ? (leg === 'drop' ? offer.toDrop : offer.toPickup) : null;
  const at = active && leg ? pointAt(active, progress) : START;
  const pickup = offer?.toDrop[0];
  const drop = offer?.toDrop[offer.toDrop.length - 1];
  return (
    <svg className={x.map} viewBox="0 0 360 230" role="img" aria-label={label}>
      <rect width="360" height="230" className={x.land} />
      <rect x="132" y="150" width="56" height="40" rx="6" className={x.park} />
      <rect x="212" y="28" width="56" height="42" rx="6" className={x.park} />
      {[20, 80, 140, 200].map((y) => (
        <line key={y} x1="0" y1={y} x2="360" y2={y} className={x.street} />
      ))}
      {[40, 120, 200, 280].map((vx) => (
        <line key={vx} x1={vx} y1="0" x2={vx} y2="230" className={x.street} />
      ))}
      {offer && (
        <>
          <polyline points={line(offer.toDrop)} className={leg === 'pickup' ? x.routeNext : x.route} />
          {leg !== 'drop' && <polyline points={line(offer.toPickup)} className={x.route} />}
        </>
      )}
      {pickup && (
        <g transform={`translate(${pickup[0]} ${pickup[1]})`}>
          <rect x="-9" y="-9" width="18" height="18" rx="4" className={x.pinPickup} />
          <text y="-15" className={x.mapText}>الاستلام</text>
        </g>
      )}
      {drop && (
        <g transform={`translate(${drop[0]} ${drop[1]})`}>
          <circle r="9" className={x.pinDrop} />
          <text y="-15" className={x.mapText}>التسليم</text>
        </g>
      )}
      <g className={x.driver} style={{ transform: `translate(${at[0]}px, ${at[1]}px)` }}>
        <circle r="15" className={x.halo} />
        <circle r="7" className={x.dot} />
      </g>
    </svg>
  );
}

/* ───────── accept countdown ───────── */
const R = 70;
const CIRC = 2 * Math.PI * R;

function IncomingOrder({
  offer,
  state,
  onAccept,
  onDecline,
  onPause,
}: {
  offer: Offer;
  state: Offering;
  onAccept: () => void;
  onDecline: () => void;
  onPause: () => void;
}) {
  const urgent = state.left <= 7;
  return (
    <section className={x.offer} aria-labelledby="mandoob-offer">
      <h2 id="mandoob-offer">طلب جديد من {offer.merchant}</h2>
      <div className={`${x.ring} ${urgent ? x.ringUrgent : ''}`}>
        <svg viewBox="0 0 160 160" role="img" aria-label={`بقي ${state.left} ثانية لقبول الطلب`}>
          <circle cx="80" cy="80" r={R} className={x.ringTrack} />
          <circle cx="80" cy="80" r={R} className={x.ringFill} strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - state.left / ACCEPT_SECONDS)} />
        </svg>
        <div className={x.ringCore}>
          <strong>{money(offer.fare + offer.tip)}</strong>
          <span>
            <span className={s.num}>{state.left}</span> ثانية
          </span>
        </div>
      </div>
      <p className={x.ringNote} role="status">
        {state.paused ? 'العد متوقف مؤقتاً' : urgent ? 'أوشك الوقت على الانتهاء' : 'اقبل قبل أن تكتمل الدورة'}
      </p>
      <dl className={x.facts}>
        <div>
          <dt>المسافة</dt>
          <dd><span className={s.num}>{offer.km}</span> كم</dd>
        </div>
        <div>
          <dt>المدة</dt>
          <dd><span className={s.num}>{offer.minutes}</span> دقيقة</dd>
        </div>
        <div>
          <dt>الدفع</dt>
          <dd>{offer.cash ? `نقداً ${money(offer.cash)}` : 'مدفوع'}</dd>
        </div>
      </dl>
      <p className={x.areas}>
        من {offer.pickupArea} إلى {offer.dropArea}
      </p>
      <button type="button" className={`${s.btnPrimary} ${x.big}`} onClick={onAccept}>
        <Icon name="check" size={22} /> قبول الطلب
      </button>
      <div className={x.pair}>
        <button type="button" className={`${s.btn} ${x.tall}`} onClick={onPause} aria-pressed={state.paused}>
          <Icon name={state.paused ? 'play' : 'pause'} /> {state.paused ? 'استئناف العد' : 'إيقاف العد'}
        </button>
        <button type="button" className={`${s.btn} ${x.tall}`} onClick={onDecline}>
          <Icon name="x" /> رفض
        </button>
      </div>
    </section>
  );
}

/* ───────── home ───────── */
function Home({
  online,
  offering,
  job,
  trips,
  missed,
  href,
  go,
  onToggle,
  onSummon,
  onAccept,
  onDecline,
  onPause,
}: {
  online: boolean;
  offering: Offering | null;
  job: Job | null;
  trips: Trip[];
  missed: number;
  href: Href;
  go: Go;
  onToggle: () => void;
  onSummon: () => void;
  onAccept: () => void;
  onDecline: () => void;
  onPause: () => void;
}) {
  const today = trips.filter((t) => t.date === todayIso() && t.status === 'done');
  const offer = offering ? offerById(offering.id) : undefined;
  const active = job ? offerById(job.offerId) : undefined;
  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1>أهلاً ماجد</h1>
          <p>{gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <Link to={href('earnings')} go={() => go('earnings')} className={x.pill}>
          <Icon name="wallet" />
          {money(today.reduce((a, t) => a + earnOf(t), 0) + bonusOf(targetsOf(trips)))}
        </Link>
      </header>

      <button type="button" className={`${x.toggle} ${online ? x.toggleOn : ''}`} aria-pressed={online} onClick={onToggle} disabled={online && !!job}>
        <span className={x.knob}>
          <Icon name="zap" size={24} />
        </span>
        <span className={x.toggleText}>
          <strong>{online ? 'أنت متصل' : 'أنت غير متصل'}</strong>
          <small>{online ? (job ? 'أنهِ المهمة الحالية قبل الإيقاف' : 'اضغط للتوقف عن الاستقبال') : 'اضغط لبدء استقبال الطلبات'}</small>
        </span>
      </button>

      {offer && offering && <IncomingOrder offer={offer} state={offering} onAccept={onAccept} onDecline={onDecline} onPause={onPause} />}

      {active && (
        <Link to={href('trip')} go={() => go('trip')} className={x.resume}>
          <span>
            <strong>مهمة جارية: {active.merchant}</strong>
            <small>التسليم في {active.dropArea}</small>
          </span>
          <Icon name="chevL" />
        </Link>
      )}

      {!offer && !active && (
        <>
          <CityMap label="خريطة تجريبية لشمال الرياض وفيها موقعك" />
          {online ? (
            <div className={x.waiting}>
              <span className={x.pulse} aria-hidden="true" />
              <p role="status">نبحث عن طلب قريب منك</p>
              <button type="button" className={`${s.btn} ${x.tall}`} onClick={onSummon}>
                أرسل طلباً تجريبياً الآن
              </button>
            </div>
          ) : (
            <p className={x.hint}>لن تصلك طلبات وأنت غير متصل.</p>
          )}
        </>
      )}

      <p className={x.foot}>
        أنجزت اليوم {tripsCount(today.length)}
        {missed > 0 && <>، وطلبات فاتتك: <span className={s.num}>{missed}</span></>}
      </p>
    </div>
  );
}

/* ───────── active trip ───────── */
const STEPS: { id: Stage; label: string }[] = [
  { id: 'toPickup', label: 'إلى المتجر' },
  { id: 'atPickup', label: 'الاستلام' },
  { id: 'toDrop', label: 'إلى العميل' },
  { id: 'atDrop', label: 'التسليم' },
];

function SignaturePad({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const [drawing, setDrawing] = useState(false);
  const at = (e: ReactPointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return `${Math.round(((e.clientX - box.left) / box.width) * 300)} ${Math.round(((e.clientY - box.top) / box.height) * 140)}`;
  };
  return (
    <div className={x.signWrap}>
      <svg
        className={x.pad}
        viewBox="0 0 300 140"
        role="img"
        aria-label={value ? 'لوحة التوقيع وفيها توقيع' : 'لوحة التوقيع فارغة'}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrawing(true);
          onChange(`${value}M${at(e)}l1 1`);
        }}
        onPointerMove={(e) => drawing && onChange(`${value}L${at(e)}`)}
        onPointerUp={() => setDrawing(false)}
        onPointerCancel={() => setDrawing(false)}
      >
        <line x1="24" y1="112" x2="276" y2="112" className={x.padLine} />
        <path d={value} className={x.ink} />
      </svg>
      <div className={x.pair}>
        <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => onChange('M50 90C80 20 100 130 130 70S170 40 185 85s50-50 70-10')}>
          توقيع تجريبي
        </button>
        <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => onChange('')} disabled={!value}>
          مسح التوقيع
        </button>
      </div>
    </div>
  );
}

function Proof({ offer, onDone }: { offer: Offer; onDone: (proof: 'code' | 'sign', signature?: string) => void }) {
  const [mode, setMode] = useState<'code' | 'sign'>('code');
  const [code, setCode] = useState('');
  const [signature, setSignature] = useState('');
  const [collected, setCollected] = useState(false);
  const [error, setError] = useState('');
  const [pending, run] = usePending();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (offer.cash && !collected) return setError('أكد استلام المبلغ النقدي أولاً.');
    if (mode === 'code' && code !== offer.code) return setError(code.length < 4 ? 'أدخل الرمز المكون من 4 أرقام.' : 'الرمز غير مطابق. اطلبه من العميل مرة أخرى.');
    if (mode === 'sign' && signature.length < 20) return setError('وقّع داخل اللوحة أو استخدم التوقيع التجريبي.');
    setError('');
    run(() => onDone(mode, mode === 'sign' ? signature : undefined));
  };

  return (
    <form className={x.proof} onSubmit={submit} noValidate>
      <h2>إثبات التسليم</h2>
      {offer.cash > 0 && (
        <label className={x.check}>
          <input type="checkbox" checked={collected} onChange={(e) => setCollected(e.target.checked)} />
          <span>استلمت {money(offer.cash)} نقداً من العميل</span>
        </label>
      )}
      <div className={`${s.segmented} ${x.seg}`} role="group" aria-label="طريقة الإثبات">
        <button type="button" aria-pressed={mode === 'code'} onClick={() => { setMode('code'); setError(''); }}>رمز العميل</button>
        <button type="button" aria-pressed={mode === 'sign'} onClick={() => { setMode('sign'); setError(''); }}>توقيع العميل</button>
      </div>
      {mode === 'code' ? (
        <label className={s.field}>
          <span>رمز التسليم (للتجربة: <span className={s.num}>{offer.code}</span>)</span>
          <input
            className={`${s.input} ${x.code}`}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={code}
            aria-invalid={!!error}
            onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(''); }}
          />
        </label>
      ) : (
        <SignaturePad value={signature} onChange={(d) => { setSignature(d); setError(''); }} />
      )}
      {error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={`${s.btnPrimary} ${x.big}`} disabled={pending}>
        {pending ? 'جار التأكيد' : 'تأكيد التسليم'}
      </button>
    </form>
  );
}

function TripView({
  job,
  href,
  go,
  onJob,
  onDone,
  onCancel,
}: {
  job: Job | null;
  href: Href;
  go: Go;
  onJob: (patch: Partial<Job>) => void;
  onDone: (proof: 'code' | 'sign', signature?: string) => void;
  onCancel: () => void;
}) {
  const offer = job ? offerById(job.offerId) : undefined;
  if (!job || !offer) {
    return (
      <div className={x.page}>
        <h1 className={x.title}>المهمة</h1>
        <Empty
          icon="bike"
          title="لا توجد مهمة جارية"
          hint="اقبل طلباً من الرئيسية ليظهر مساره هنا."
          action={<Link to={href('home')} go={() => go('home')} className={s.btnPrimary}>إلى الرئيسية</Link>}
        />
      </div>
    );
  }
  const index = STEPS.findIndex((st) => st.id === job.stage);
  const driving = job.stage === 'toPickup' || job.stage === 'toDrop';
  const toShop = index < 2;
  const arrived = job.progress >= 100;
  const allPicked = job.picked.length === offer.items.length;
  return (
    <div className={x.page}>
      <h1 className={x.title}>{toShop ? `الاستلام من ${offer.merchant}` : `التسليم إلى ${offer.customer}`}</h1>
      <ol className={x.lane}>
        {STEPS.map((st, i) => (
          <li key={st.id} className={i < index ? x.passed : i === index ? x.current : ''} aria-current={i === index ? 'step' : undefined}>
            <span>{i < index ? <Icon name="check" size={14} /> : <span className={s.num}>{i + 1}</span>}</span>
            {st.label}
          </li>
        ))}
      </ol>

      <CityMap
        offer={offer}
        leg={toShop ? 'pickup' : 'drop'}
        progress={driving ? job.progress : 100}
        label={toShop ? `مسارك إلى المتجر في ${offer.pickupArea}` : `مسارك إلى العميل في ${offer.dropArea}`}
      />

      {driving && (
        <div className={x.drive}>
          <p role="status">
            {arrived ? 'وصلت إلى الموقع' : <>باقي تقريباً <span className={s.num}>{Math.max(1, Math.round((offer.minutes / 2) * (1 - job.progress / 100)))}</span> دقيقة</>}
          </p>
          {!arrived && (
            <div className={x.pair}>
              <button type="button" className={`${s.btn} ${x.tall}`} aria-pressed={job.paused} onClick={() => onJob({ paused: !job.paused })}>
                <Icon name={job.paused ? 'play' : 'pause'} /> {job.paused ? 'استئناف القيادة' : 'إيقاف المحاكاة'}
              </button>
              <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => onJob({ progress: 100 })}>
                تخطي الطريق
              </button>
            </div>
          )}
          <button
            type="button"
            className={`${s.btnPrimary} ${x.big}`}
            disabled={!arrived}
            onClick={() => onJob({ stage: job.stage === 'toPickup' ? 'atPickup' : 'atDrop' })}
          >
            {toShop ? 'وصلت إلى المتجر' : 'وصلت إلى العميل'}
          </button>
        </div>
      )}

      {job.stage === 'atPickup' && (
        <div className={x.proof}>
          <h2>طابق الأصناف مع رقم الطلب <span className={s.num}>{offer.id}</span></h2>
          <ul className={x.items}>
            {offer.items.map((item, i) => (
              <li key={item}>
                <label className={x.check}>
                  <input
                    type="checkbox"
                    checked={job.picked.includes(i)}
                    onChange={() => onJob({ picked: job.picked.includes(i) ? job.picked.filter((p) => p !== i) : [...job.picked, i] })}
                  />
                  <span>{item}</span>
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className={`${s.btnPrimary} ${x.big}`} disabled={!allPicked} onClick={() => onJob({ stage: 'toDrop', progress: 0, paused: false })}>
            {allPicked ? 'استلمت الطلب، ابدأ التوصيل' : `تحقق من ${offer.items.length - job.picked.length} قبل المغادرة`}
          </button>
        </div>
      )}

      {job.stage === 'atDrop' && <Proof offer={offer} onDone={onDone} />}

      <div className={x.address}>
        <Icon name="pin" size={22} />
        <p>
          <strong>{toShop ? `${offer.merchant}، حي ${offer.pickupArea}` : `حي ${offer.dropArea}`}</strong>
          <span>{toShop ? `الطلب رقم ${offer.id}` : offer.address}</span>
        </p>
      </div>
      <button type="button" className={`${s.btnDanger} ${x.tall}`} onClick={onCancel}>
        <Icon name="alert" /> تعذر إكمال الطلب
      </button>
    </div>
  );
}

/* ───────── earnings ───────── */
function Earnings({ trips, settled, onSettle }: { trips: Trip[]; settled: string[]; onSettle: (ids: string[]) => void }) {
  const [confirm, setConfirm] = useState(false);
  const done = trips.filter((t) => t.status === 'done');
  const today = done.filter((t) => t.date === todayIso());
  const targets = targetsOf(trips);
  const fares = today.reduce((a, t) => a + (offerById(t.offerId)?.fare ?? 0), 0);
  const tips = today.reduce((a, t) => a + (offerById(t.offerId)?.tip ?? 0), 0);
  const bonus = bonusOf(targets);
  const days = lastDays().map((d) => ({ d, total: done.filter((t) => t.date === d).reduce((a, t) => a + earnOf(t), 0) }));
  const max = Math.max(1, ...days.map((d) => d.total));
  const owed = today.filter((t) => !settled.includes(t.id) && (offerById(t.offerId)?.cash ?? 0) > 0);
  const cash = owed.reduce((a, t) => a + (offerById(t.offerId)?.cash ?? 0), 0);
  return (
    <div className={x.page}>
      <h1 className={x.title}>أرباح اليوم</h1>
      <p className={x.total}>{money(fares + tips + bonus)}</p>
      <dl className={x.facts}>
        <div><dt>أجرة التوصيل</dt><dd>{money(fares)}</dd></div>
        <div><dt>الإكراميات</dt><dd>{money(tips)}</dd></div>
        <div><dt>الحوافز</dt><dd>{money(bonus)}</dd></div>
      </dl>

      <section className={x.block}>
        <h2>أهدافك</h2>
        <ul className={x.targets}>
          {targets.map((t) => {
            const hit = t.have >= t.need;
            return (
              <li key={t.id} className={hit ? x.hit : ''}>
                <div className={s.spread}>
                  <strong>{t.label}</strong>
                  <span className={x.bonus}>+{money(t.bonus)}</span>
                </div>
                <div className={x.segments} role="progressbar" aria-label={t.label} aria-valuemin={0} aria-valuemax={t.need} aria-valuenow={Math.min(t.have, t.need)}>
                  {Array.from({ length: t.need }, (_, i) => (
                    <i key={i} className={i < t.have ? x.lit : ''} />
                  ))}
                </div>
                <small>{hit ? 'تحقق الهدف وأضيف الحافز' : `بقي ${tripsCount(t.need - t.have)}`}</small>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={x.block}>
        <h2>آخر 7 أيام</h2>
        <div className={x.chart} role="img" aria-label={days.map((d) => `${gDate(d.d)}: ${money(d.total)}`).join('، ')}>
          {days.map((d) => (
            <div key={d.d} className={d.d === todayIso() ? x.now : ''}>
              <b className={s.num}>{Math.round(d.total)}</b>
              <i style={{ height: `${Math.round((d.total / max) * 96) + 4}px` }} />
              <small>{gDate(d.d, { weekday: 'narrow' })}</small>
            </div>
          ))}
        </div>
      </section>

      <section className={x.cash}>
        <div>
          <h2>النقد الذي بحوزتك</h2>
          <p>{money(cash)}</p>
        </div>
        <button type="button" className={`${s.btn} ${x.tall}`} disabled={!cash} onClick={() => setConfirm(true)}>
          {cash ? 'تسليم النقد' : 'لا يوجد نقد'}
        </button>
      </section>

      {confirm && (
        <Dialog title="تأكيد تسليم النقد" onClose={() => setConfirm(false)}>
          <p>ستسجل تسليم {money(cash)} للمشرف. هذا تسجيل تجريبي ولا يحوّل أي مبلغ.</p>
          <div className={x.pair}>
            <button type="button" className={`${s.btnPrimary} ${x.tall}`} onClick={() => { onSettle(owed.map((t) => t.id)); setConfirm(false); }}>تأكيد</button>
            <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setConfirm(false)}>رجوع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── history ───────── */
type Filter = 'all' | 'done' | 'cancelled';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'done', label: 'مكتملة' },
  { id: 'cancelled', label: 'ملغاة' },
];

function History({ trips, href, go }: { trips: Trip[]; href: Href; go: Go }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = trips.filter((t) => {
    const o = offerById(t.offerId);
    return (filter === 'all' || t.status === filter) && (!q || `${t.id} ${o?.merchant} ${o?.dropArea}`.toLowerCase().includes(q));
  });
  const dates = [...new Set(shown.map((t) => t.date))].sort().reverse();
  return (
    <div className={x.page}>
      <h1 className={x.title}>سجل الرحلات</h1>
      <label className={s.field}>
        <span>ابحث باسم المتجر أو الحي أو رقم الرحلة</span>
        <input className={`${s.input} ${x.search}`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className={`${s.segmented} ${x.seg}`} role="group" aria-label="تصفية الرحلات">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>
      {!shown.length && (
        <Empty
          icon="search"
          title="لا توجد رحلات مطابقة"
          hint="جرّب كلمة أخرى أو اعرض كل الرحلات."
          action={<button type="button" className={`${s.btn} ${x.tall}`} onClick={() => { setQuery(''); setFilter('all'); }}>مسح البحث</button>}
        />
      )}
      {dates.map((date) => (
        <section key={date} className={x.day}>
          <h2>{date === todayIso() ? 'اليوم' : gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <ul>
            {shown.filter((t) => t.date === date).sort((a, b) => b.minute - a.minute).map((t) => {
              const o = offerById(t.offerId);
              return (
                <li key={t.id}>
                  <Link to={href('history', t.id)} go={() => go('history', t.id)} className={x.row}>
                    <span>
                      <strong>{o?.merchant}</strong>
                      <small>{timeLabel(t.minute)}، إلى {o?.dropArea}</small>
                    </span>
                    {t.status === 'done' ? <b>{money(earnOf(t))}</b> : <Tag t="bad">ملغاة</Tag>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function TripDetail({ trip, href, go }: { trip?: Trip; href: Href; go: Go }) {
  const o = trip ? offerById(trip.offerId) : undefined;
  const back = (
    <Link to={href('history')} go={() => go('history')} className={x.back}>
      <Icon name="arrowR" /> كل الرحلات
    </Link>
  );
  if (!trip || !o) {
    return (
      <div className={x.page}>
        {back}
        <h1 className={x.title}>الرحلة غير موجودة</h1>
        <Empty icon="map" title="لم نجد هذه الرحلة" hint="ربما أعيدت بيانات التجربة." />
      </div>
    );
  }
  return (
    <div className={x.page}>
      {back}
      <h1 className={x.title}>رحلة <span className={s.num}>{trip.id}</span></h1>
      <p className={x.hint}>{gDate(trip.date)}، {timeLabel(trip.minute)}</p>
      <CityMap offer={o} leg="drop" progress={trip.status === 'done' ? 100 : 0} label={`مسار الرحلة من ${o.pickupArea} إلى ${o.dropArea}`} />
      <p className={x.areas}>{o.merchant}، من {o.pickupArea} إلى {o.dropArea}</p>
      {trip.status === 'done' ? (
        <dl className={x.ledger}>
          <div><dt>أجرة التوصيل</dt><dd>{money(o.fare)}</dd></div>
          <div><dt>إكرامية</dt><dd>{money(o.tip)}</dd></div>
          <div><dt>نقد محصل من العميل</dt><dd>{money(o.cash)}</dd></div>
          <div><dt>المسافة</dt><dd><span className={s.num}>{o.km}</span> كم</dd></div>
          <div><dt>ربحك</dt><dd>{money(earnOf(trip))}</dd></div>
        </dl>
      ) : (
        <p className={x.cancelled}><Tag t="bad">ملغاة</Tag> {trip.reason}</p>
      )}
      {trip.proof && (
        <section className={x.block}>
          <h2>إثبات التسليم</h2>
          <p>{trip.proof === 'code' ? 'تم التأكيد برمز العميل.' : 'تم التأكيد بتوقيع العميل.'}</p>
          {trip.signature && (
            <svg className={x.pad} viewBox="0 0 300 140" role="img" aria-label="توقيع العميل المحفوظ">
              <path d={trip.signature} className={x.ink} />
            </svg>
          )}
        </section>
      )}
    </div>
  );
}

/* ───────── app ───────── */
const REASONS = ['المتجر مغلق', 'العميل لا يرد', 'عطل في المركبة'];

export default function Mandoob() {
  const { page, param, go, href } = useRoute<Page>('mandoob', PAGES, PAGES[0]);
  const [online, setOnline] = usePersisted('mandoob:online', false);
  const [job, setJob] = usePersisted<Job | null>('mandoob:job', null);
  const [trips, setTrips] = usePersisted<Trip[]>('mandoob:trips', seedTrips);
  const [next, setNext] = usePersisted('mandoob:next', 0);
  const [settled, setSettled] = usePersisted<string[]>('mandoob:settled', []);
  const [missed, setMissed] = usePersisted('mandoob:missed', 0);
  const [offering, setOffering] = useState<Offering | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [toast, showToast] = useToast();

  const titles: Record<Page, string> = { home: 'الرئيسية', trip: 'المهمة', earnings: 'الأرباح', history: 'السجل' };
  useTitle(`${titles[page]} — ${APP}`);

  const summon = () => {
    setOffering({ id: OFFERS[next % OFFERS.length].id, left: ACCEPT_SECONDS, paused: false });
    setNext(next + 1);
    if (page !== 'home') showToast('وصلك طلب جديد، افتح الرئيسية');
  };

  const waiting = online && !job && !offering;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(summon, OFFER_DELAY);
    return () => clearTimeout(t);
    // summon only reads `next` and `page`, both listed
  }, [waiting, next, page]);

  const counting = !!offering && !offering.paused && offering.left > 0;
  useEffect(() => {
    if (!counting) return;
    const t = setInterval(() => setOffering((o) => (o ? { ...o, left: Math.max(0, o.left - 1) } : o)), 1000);
    return () => clearInterval(t);
  }, [counting]);

  const expired = offering?.left === 0;
  useEffect(() => {
    if (!expired) return;
    setOffering(null);
    setMissed((m) => m + 1);
    showToast('انتهى وقت القبول وذهب الطلب لمندوب آخر', 'err');
  }, [expired, setMissed, showToast]);

  const driving = !!job && !job.paused && job.progress < 100 && (job.stage === 'toPickup' || job.stage === 'toDrop');
  useEffect(() => {
    if (!driving) return;
    const t = setInterval(() => setJob((j) => (j ? { ...j, progress: Math.min(100, j.progress + DRIVE_STEP) } : j)), 1000);
    return () => clearInterval(t);
  }, [driving, setJob]);

  const toggle = () => {
    if (online) setOffering(null);
    setOnline(!online);
  };
  const accept = () => {
    if (!offering) return;
    setJob({ offerId: offering.id, stage: 'toPickup', progress: 0, paused: false, picked: [] });
    setOffering(null);
    go('trip');
    showToast('قبلت الطلب، توجه إلى المتجر');
  };
  const record = (extra: Pick<Trip, 'status' | 'proof' | 'signature' | 'reason'>) => {
    if (!job) return '';
    const now = new Date();
    const id = `T-${uid().slice(0, 5).toUpperCase()}`;
    setTrips((list) => [{ id, offerId: job.offerId, date: todayIso(), minute: now.getHours() * 60 + now.getMinutes(), ...extra }, ...list]);
    setJob(null);
    return id;
  };
  const complete = (proof: 'code' | 'sign', signature?: string) => {
    const offer = job && offerById(job.offerId);
    const id = record({ status: 'done', proof, signature });
    if (!offer) return;
    showToast(`تم التسليم وأضيف ${money(offer.fare + offer.tip)} إلى أرباحك`);
    go('history', id);
  };
  const cancel = (reason: string) => {
    record({ status: 'cancelled', reason });
    setCancelling(false);
    showToast('سُجلت الرحلة كملغاة', 'err');
    go('home');
  };

  let view;
  if (page === 'trip') {
    view = <TripView job={job} href={href} go={go} onJob={(patch) => setJob((j) => (j ? { ...j, ...patch } : j))} onDone={complete} onCancel={() => setCancelling(true)} />;
  } else if (page === 'earnings') {
    view = <Earnings trips={trips} settled={settled} onSettle={(ids) => { setSettled([...settled, ...ids]); showToast('سُجل تسليم النقد'); }} />;
  } else if (page === 'history') {
    view = param ? <TripDetail trip={trips.find((t) => t.id === param)} href={href} go={go} /> : <History trips={trips} href={href} go={go} />;
  } else {
    view = (
      <Home
        online={online}
        offering={offering}
        job={job}
        trips={trips}
        missed={missed}
        href={href}
        go={go}
        onToggle={toggle}
        onSummon={summon}
        onAccept={accept}
        onDecline={() => { setOffering(null); showToast('رفضت الطلب'); }}
        onPause={() => setOffering((o) => (o ? { ...o, paused: !o.paused } : o))}
      />
    );
  }

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.brand}>
          <p className={x.wordmark}>مندوب</p>
          <p className={x.tagline}>طلبك التالي يصلك ومعك عشرون ثانية لتقرر.</p>
          <ul>
            <li>اتصل ثم اقبل الطلب قبل اكتمال الدائرة</li>
            <li>طابق الأصناف وتابع المسار على الخريطة</li>
            <li>أثبت التسليم برمز أو توقيع</li>
            <li>راقب أرباحك وأهداف الحوافز</li>
          </ul>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'home', label: titles.home, icon: 'home', count: offering ? 1 : 0 },
            { id: 'trip', label: titles.trip, icon: 'map', count: job ? 1 : 0 },
            { id: 'earnings', label: titles.earnings, icon: 'wallet' },
            { id: 'history', label: titles.history, icon: 'clock' },
          ]}
        />
      }
      overlay={
        <>
          {cancelling && job && (
            <Dialog title="لماذا تعذر إكمال الطلب؟" onClose={() => setCancelling(false)}>
              <p>ستسجل الرحلة كملغاة دون أجرة.</p>
              <div className={x.reasons}>
                {REASONS.map((r) => (
                  <button key={r} type="button" className={`${s.btnDanger} ${x.tall}`} onClick={() => cancel(r)}>{r}</button>
                ))}
                <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setCancelling(false)}>متابعة الطلب</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
