import '@fontsource/cairo/400.css';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/600.css';
import { useEffect, useState, type FormEvent, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';
import x from './mandoob.module.css';
import { PhoneStage, TabBar, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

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
  phone?: string;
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
    id: 'MD-804417', merchant: 'مطبخ دانة', pickupArea: 'الملقا', dropArea: 'الصحافة', customer: 'نورة العتيبي', phone: '0553184207', address: 'شارع أنس بن مالك، مبنى 7، الدور 2',
    items: ['1× كبسة نص دجاج', '1× سلطة خضراء', '1× لبن 360 مل'], km: 6.4, minutes: 22, fare: 19.25, tip: 0, cash: 0, code: '4821',
    toPickup: [START, [40, 140], [120, 140], [120, 80]], toDrop: [[120, 80], [200, 80], [200, 140], [280, 140], [280, 50]],
  },
  {
    id: 'MD-804562', merchant: 'مخبز السنابل', pickupArea: 'النرجس', dropArea: 'الياسمين', customer: 'فهد القحطاني', phone: '0506627941', address: 'حي الياسمين، فيلا 22',
    items: ['2× خبز بر', '6× فطيرة جبن'], km: 3.8, minutes: 15, fare: 17.35, tip: 0, cash: 128.5, code: '7305',
    toPickup: [START, [120, 200], [120, 140], [200, 140]], toDrop: [[200, 140], [200, 200], [280, 200]],
  },
  {
    id: 'MD-805033', merchant: 'مطاعم ومطابخ الديرة الشعبية للمندي والمظبي', pickupArea: 'العقيق', dropArea: 'الملقا', customer: 'ريم الشمري', phone: '0549905316', address: 'بدون رقم مبنى، اتصل عند الوصول',
    items: ['2× كبسة نص دجاج', '1× مظبي ربع', '3× لبن 360 مل', '1× مرق إضافي'], km: 8.1, minutes: 27, fare: 27.5, tip: 3, cash: 0, code: '1964',
    toPickup: [START, [40, 80], [200, 80]], toDrop: [[200, 80], [200, 20], [280, 20], [280, 110], [320, 110]],
  },
  {
    id: 'MD-805190', merchant: 'محمصة غيم', pickupArea: 'الياسمين', dropArea: 'النرجس', customer: 'سلطان الدوسري', address: 'مجمع المكاتب، المدخل الشرقي',
    items: ['3× قهوة مقطرة', '1× كيكة تمر'], km: 4.5, minutes: 17, fare: 16.4, tip: 0, cash: 0, code: '2588',
    toPickup: [START, [120, 200], [120, 80], [200, 80]], toDrop: [[200, 80], [280, 80], [280, 170], [320, 170]],
  },
  {
    id: 'MD-805376', merchant: 'بقالة ركن الحي', pickupArea: 'العقيق', dropArea: 'حطين', customer: 'أم عبدالله الحربي', phone: '0531470882', address: 'شارع الأمير تركي، عمارة 3، شقة 9',
    items: ['1× كرتون ماء 330 مل', '2× حليب طازج 1 لتر', '1× بيض 30 حبة'], km: 5.2, minutes: 19, fare: 19.25, tip: 0, cash: 64, code: '6173',
    toPickup: [START, [40, 140], [120, 140], [120, 80]], toDrop: [[120, 80], [200, 80], [200, 140], [280, 140], [280, 50]],
  },
  {
    id: 'MD-805611', merchant: 'صيدلية الحي', pickupArea: 'الصحافة', dropArea: 'الربيع', customer: 'تركي السبيعي', phone: '0562209435', address: 'حي الربيع، فيلا بباب رمادي',
    items: ['1× كيس أدوية مغلق'], km: 3.1, minutes: 12, fare: 13.85, tip: 0, cash: 0, code: '9042',
    toPickup: [START, [120, 200], [120, 140], [200, 140]], toDrop: [[200, 140], [200, 200], [280, 200]],
  },
  {
    id: 'MD-805904', merchant: 'شاورما أبو ريان', pickupArea: 'حطين', dropArea: 'الملقا', customer: 'لمى الزهراني', phone: '0558813604', address: 'برج سكني، الدور 6، شقة 61',
    items: ['4× شاورما دجاج', '2× بطاطس وسط'], km: 7.3, minutes: 24, fare: 19.25, tip: 5, cash: 0, code: '3357',
    toPickup: [START, [40, 80], [200, 80]], toDrop: [[200, 80], [200, 20], [280, 20], [280, 110], [320, 110]],
  },
  {
    id: 'MD-806128', merchant: 'حلويات البيت', pickupArea: 'النرجس', dropArea: 'العارض', customer: 'عبدالرحمن المطيري', phone: '0547762019', address: 'حي العارض، شارع 22، فيلا 5',
    items: ['1× كنافة 1 كجم', '1× بسبوسة نص كجم'], km: 9.6, minutes: 31, fare: 23.8, tip: 0, cash: 87.75, code: '5716',
    toPickup: [START, [120, 200], [120, 80], [200, 80]], toDrop: [[200, 80], [280, 80], [280, 170], [320, 170]],
  },
  {
    id: 'MD-806355', merchant: 'مشويات الوادي', pickupArea: 'الملقا', dropArea: 'حطين', customer: 'هيفاء القرني', phone: '0504431877', address: 'طريق الملك فهد الفرعي، مبنى 14',
    items: ['1× مشكل مشاوي نص كيلو', '2× حمص', '1× خبز'], km: 5.9, minutes: 21, fare: 21.15, tip: 0, cash: 0, code: '8290',
    toPickup: [START, [40, 140], [120, 140], [120, 80]], toDrop: [[120, 80], [200, 80], [200, 140], [280, 140], [280, 50]],
  },
  {
    id: 'MD-806590', merchant: 'فطاير الحارة', pickupArea: 'الربيع', dropArea: 'العقيق', customer: 'منيرة السهلي', phone: '0535096148', address: 'حي العقيق، عمارة الزاوية، الدور الأرضي',
    items: ['3× فطيرة لبنة', '2× عريكة'], km: 4.9, minutes: 18, fare: 17.35, tip: 2.5, cash: 0, code: '6408',
    toPickup: [START, [120, 200], [120, 140], [200, 140]], toDrop: [[200, 140], [200, 200], [280, 200]],
  },
  {
    id: 'MD-806871', merchant: 'ورد وهدايا ليان', pickupArea: 'حطين', dropArea: 'النرجس', customer: 'بدر الرشيدي', phone: '0568340712', address: 'حي النرجس، شارع 41، فيلا 18',
    items: ['1× باقة ورد', '1× علبة شوكولاتة'], km: 11.2, minutes: 34, fare: 23.8, tip: 0, cash: 0, code: '7159',
    toPickup: [START, [40, 80], [200, 80]], toDrop: [[200, 80], [200, 20], [280, 20], [280, 110], [320, 110]],
  },
];

const offerById = (id: string) => OFFERS.find((o) => o.id === id);

/* ───────── trips ───────── */
interface Trip {
  id: string;
  merchant: string;
  area: string;
  from?: string;
  km: number;
  fare: number;
  tip: number;
  cash: number;
  date: string;
  minute: number;
  status: 'done' | 'cancelled';
  offerId?: string;
  manual?: boolean;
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

// Local calendar date: a UTC date would put after-midnight Riyadh trips on the previous day
const localIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const nowMinute = () => new Date().getHours() * 60 + new Date().getMinutes();

const SIGNATURES = ['M40 88C70 30 92 118 118 72S150 52 168 90s40-44 92-18', 'M62 70c18-34 30 46 52 8s20 30 44 4 18-30 34 6 30 8 52-12'];
// days ago, minute, order index, cancellation reason
const SEED: [number, number, number, string?][] = [
  [0, 738, 0], [0, 802, 5], [0, 1008, 3], [0, 1172, 9],
  [1, 790, 2], [1, 1185, 0], [1, 1240, 1, 'العميل لا يرد (اتصالين)'], [1, 1300, 3], [1, 1352, 6],
  [2, 735, 1], [2, 1200, 8], [2, 1265, 10],
  [3, 1150, 3], [3, 1215, 2],
  [4, 760, 0], [4, 815, 5], [4, 1190, 7], [4, 1280, 2], [4, 1330, 3],
  [5, 1170, 9],
  [7, 745, 3], [7, 1210, 0], [7, 1262, 8],
  [8, 780, 4], [8, 1195, 5], [9, 1160, 2], [9, 1225, 6], [9, 1310, 1],
  [10, 1205, 10], [11, 755, 8], [11, 1188, 7], [11, 1244, 4],
  [13, 1180, 1], [14, 748, 5], [14, 1230, 2, 'ألغى المتجر الطلب'], [15, 1199, 3], [15, 1275, 6],
  [16, 790, 0], [17, 1215, 8], [18, 1158, 4], [18, 1290, 7], [20, 1202, 2],
];
// ids rise with trip time, so the newest sample trip carries the highest number
const seedId = (i: number) => {
  const [ago, minute] = SEED[i];
  const newer = SEED.filter(([a, m]) => a < ago || (a === ago && m > minute)).length;
  return `R-${61482 - newer * 7 - (newer % 3)}`;
};
const tripOf = (o: Offer) => ({ offerId: o.id, merchant: o.merchant, area: o.dropArea, from: o.pickupArea, km: o.km, fare: o.fare, tip: o.tip, cash: o.cash });

function seedTrips(): Trip[] {
  const date = localIso();
  const now = nowMinute();
  return SEED.map(([ago, minute, o, reason], i): Trip => {
    const sign = !reason && i % 4 === 0;
    return {
      ...tripOf(OFFERS[o]),
      id: seedId(i),
      date: addDays(date, -ago),
      minute,
      status: reason ? 'cancelled' : 'done',
      proof: reason ? undefined : sign ? 'sign' : 'code',
      signature: sign ? SIGNATURES[i % 8 ? 1 : 0] : undefined,
      reason,
    };
  }).filter((t) => t.date !== date || t.minute <= now);
}
// cash from older sample trips was already handed to the supervisor
const seedSettled = () => SEED.flatMap(([ago], i) => (ago > 1 ? [seedId(i)] : []));
const nextTripId = (list: Trip[]) => `R-${Math.max(61482, ...list.map((t) => Number(t.id.slice(2)) || 0)) + 2 + Math.floor(Math.random() * 7)}`;

const earnOf = (t: Trip) => (t.status === 'done' ? t.fare + t.tip : 0);
const money = (n: number) => sar(n, 2);
const isPeak = (minute: number) => (minute >= 720 && minute < 900) || (minute >= 1140 && minute < 1380);
const tripsCount = (n: number) => (n === 1 ? 'طلب واحد' : n === 2 ? 'طلبان' : n >= 3 && n <= 10 ? `${n} طلبات` : `${n} طلب`);
const lastDays = () => Array.from({ length: 7 }, (_, i) => addDays(localIso(), i - 6));
/** Saudi work week starts on Sunday */
const weekStart = (iso: string) => addDays(iso, -new Date(`${iso}T00:00:00`).getDay());

interface Target {
  id: string;
  label: string;
  have: number;
  need: number;
  bonus: number;
}

function targetsOf(trips: Trip[], date: string): Target[] {
  const done = trips.filter((t) => t.status === 'done');
  const day = done.filter((t) => t.date === date);
  const start = weekStart(date);
  return [
    { id: 'peak', label: '4 طلبات في الذروة', have: day.filter((t) => isPeak(t.minute)).length, need: 4, bonus: 30 },
    { id: 'day', label: '6 طلبات في اليوم', have: day.length, need: 6, bonus: 45 },
    { id: 'week', label: '30 طلب هذا الأسبوع', have: done.filter((t) => t.date >= start && t.date <= date).length, need: 30, bonus: 150 },
  ];
}
/** Bonus earned on one date; the weekly one is paid only on the day the threshold is crossed */
function bonusOn(trips: Trip[], date: string) {
  return targetsOf(trips, date).reduce((a, t) => {
    if (t.have < t.need) return a;
    if (t.id === 'week' && t.have - trips.filter((r) => r.status === 'done' && r.date === date).length >= t.need) return a;
    return a + t.bonus;
  }, 0);
}
const dayTotal = (trips: Trip[], date: string, own: boolean) =>
  trips.filter((t) => t.date === date).reduce((a, t) => a + earnOf(t), 0) + (own ? 0 : bonusOn(trips, date));

/* map */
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
      <rect x="132" y="150" width="56" height="40" className={x.park} />
      <rect x="212" y="28" width="56" height="42" className={x.park} />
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
          <rect x="-9" y="-9" width="18" height="18" className={x.pinPickup} />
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
        <circle r="7" className={x.dot} />
      </g>
    </svg>
  );
}

/* ───────── shared pieces ───────── */
function Sim({ children }: { children: ReactNode }) {
  return (
    <details className={x.sim}>
      <summary>محاكاة</summary>
      <div className={x.simRow}>{children}</div>
    </details>
  );
}

/** Delivery waybill: route slip above a perforation, money stub below; the stub tears off once delivered */
function Waybill({ no, from, to, children, stub, torn }: { no: string; from: string; to: string; children?: ReactNode; stub?: ReactNode; torn?: boolean }) {
  return (
    <div className={`${x.waybill} ${torn ? x.torn : ''}`}>
      <div className={`${x.slip} ${stub ? x.perforated : ''}`}>
        <p className={x.wbNo}>
          بوليصة <bdi className={x.num}>{no}</bdi>
        </p>
        <dl className={x.stops}>
          <div><dt>من</dt><dd>{from}</dd></div>
          <div><dt>إلى</dt><dd>{to}</dd></div>
        </dl>
        {children}
      </div>
      {stub && <div className={x.stub}>{stub}</div>}
    </div>
  );
}

function Money({ fare, cash }: { fare: number; cash: number }) {
  return (
    <dl className={x.sums}>
      <div><dt>أجرتك</dt><dd className={x.fare}>{money(fare)}</dd></div>
      <div><dt>تحصّل من العميل</dt><dd>{cash ? money(cash) : 'مدفوع'}</dd></div>
    </dl>
  );
}

function Blank({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      <p>{hint}</p>
      {action}
    </div>
  );
}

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
      <Waybill
        no={offer.id}
        from={`${offer.merchant}، ${offer.pickupArea}`}
        to={offer.dropArea}
        stub={<Money fare={offer.fare + offer.tip} cash={offer.cash} />}
      >
        <p className={x.meta}>
          <span className={x.num}>{offer.km}</span> كم · <span className={x.num}>{offer.minutes}</span> د · {offer.cash ? 'الدفع نقداً' : 'مدفوع مسبقاً'}
        </p>
      </Waybill>
      <div className={`${x.countdown} ${urgent ? x.urgent : ''}`}>
        <div className={x.track} role="progressbar" aria-label="الوقت الباقي لقبول الطلب" aria-valuemin={0} aria-valuemax={ACCEPT_SECONDS} aria-valuenow={state.left}>
          <i style={{ inlineSize: `${(state.left / ACCEPT_SECONDS) * 100}%` }} />
        </div>
        <span>
          <span className={x.num}>{state.left}</span> ث
        </span>
      </div>
      <p className={x.hint} role="status">
        {state.paused ? 'العد متوقف' : urgent ? 'باقي ثواني' : ''}
      </p>
      <button type="button" className={`${x.primary} ${x.big}`} onClick={onAccept}>
        اقبل
      </button>
      <button type="button" className={`${x.btn} ${x.wide}`} onClick={onDecline}>
        ارفض
      </button>
      <Sim>
        <button type="button" className={x.btn} onClick={onPause} aria-pressed={state.paused}>
          <Icon name={state.paused ? 'play' : 'pause'} /> {state.paused ? 'كمّل العد' : 'أوقف العد'}
        </button>
      </Sim>
    </section>
  );
}

function Home({
  online,
  offering,
  job,
  trips,
  own,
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
  own: boolean;
  missed: number;
  href: Href;
  go: Go;
  onToggle: () => void;
  onSummon: () => void;
  onAccept: () => void;
  onDecline: () => void;
  onPause: () => void;
}) {
  const today = trips.filter((t) => t.date === localIso() && t.status === 'done');
  const offer = offering ? offerById(offering.id) : undefined;
  const active = job ? offerById(job.offerId) : undefined;
  return (
    <div className={x.page}>
      <header className={x.dayLine}>
        <h1>{gDate(localIso(), { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
        <p>{today.length ? tripsCount(today.length) : 'ما فيه تسليم للحين'}</p>
        <Link to={href('earnings')} go={() => go('earnings')} className={x.dayMoney}>
          {money(dayTotal(trips, localIso(), own))}
        </Link>
      </header>

      <button type="button" className={`${x.toggle} ${online ? x.toggleOn : ''}`} aria-pressed={online} onClick={onToggle} disabled={online && !!job}>
        <span className={x.toggleText}>
          <strong>{online ? 'متصل' : 'غير متصل'}</strong>
          <small>{online ? (job ? 'سلّم الطلب الحالي قبل الإيقاف' : 'استقبال الطلبات شغال') : 'اضغط لتستقبل الطلبات'}</small>
        </span>
        <span className={x.switch} aria-hidden="true" />
      </button>

      {offer && offering && <IncomingOrder offer={offer} state={offering} onAccept={onAccept} onDecline={onDecline} onPause={onPause} />}

      {active && (
        <Link to={href('trip')} go={() => go('trip')} className={x.resume}>
          <span>
            <strong>طلب جاري: {active.merchant}</strong>
            <small>التسليم في {active.dropArea}</small>
          </span>
          <Icon name="chevL" />
        </Link>
      )}

      {!offer && !active && (
        <>
          <CityMap label="خريطة شمال الرياض وفيها موقعك" />
          {own ? (
            <p className={x.hint}>تسجل رحلاتك يدوياً من شاشة السجل.</p>
          ) : online ? (
            <div className={x.waiting}>
              <p role="status">بانتظار طلب · الملقا</p>
              <Sim>
                <button type="button" className={x.btn} onClick={onSummon}>
                  طلب اختبار
                </button>
              </Sim>
            </div>
          ) : (
            <p className={x.hint}>ما توصلك طلبات وأنت غير متصل.</p>
          )}
        </>
      )}

      {missed > 0 && (
        <p className={x.hint}>
          طلبات فاتتك: <span className={x.num}>{missed}</span>
        </p>
      )}
    </div>
  );
}

/* ───────── active trip ───────── */
const STEPS: { id: Stage; label: string }[] = [
  { id: 'toPickup', label: 'للمتجر' },
  { id: 'atPickup', label: 'الاستلام' },
  { id: 'toDrop', label: 'للعميل' },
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
      <button type="button" className={x.btn} onClick={() => onChange('')} disabled={!value}>
        امسح التوقيع
      </button>
      <Sim>
        <button type="button" className={x.btn} onClick={() => onChange('M50 90C80 20 100 130 130 70S170 40 185 85s50-50 70-10')}>
          توقيع جاهز
        </button>
      </Sim>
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
    if (offer.cash && !collected) return setError('أكد استلام النقد من العميل أولاً.');
    if (mode === 'code' && code !== offer.code) return setError(code.length < 4 ? 'اكتب الرمز من 4 أرقام.' : 'الرمز غلط، اطلبه من العميل.');
    if (mode === 'sign' && signature.length < 20) return setError('خل العميل يوقّع داخل المربع.');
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
      <div className={x.seg} role="group" aria-label="طريقة الإثبات">
        <button type="button" aria-pressed={mode === 'code'} onClick={() => { setMode('code'); setError(''); }}>رمز العميل</button>
        <button type="button" aria-pressed={mode === 'sign'} onClick={() => { setMode('sign'); setError(''); }}>توقيع العميل</button>
      </div>
      {mode === 'code' ? (
        <label className={x.field}>
          <span>رمز التسليم</span>
          <input
            className={`${x.input} ${x.code}`}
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
      <button type="submit" className={`${x.primary} ${x.big}`} disabled={pending}>
        {pending ? 'جاري التأكيد' : 'سلّم'}
      </button>
      {mode === 'code' && (
        <Sim>
          <span>رمز العميل <span className={x.num}>{offer.code}</span></span>
        </Sim>
      )}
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
        <h1 className={x.title}>الطلب</h1>
        <Blank
          title="ما عندك طلب جاري"
          hint="اقبل طلب من الرئيسية."
          action={<Link to={href('home')} go={() => go('home')} className={x.primary}>الرئيسية</Link>}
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
      <div className={x.lane}>
        <p>
          <span className={x.num}>{index + 1}</span> من <span className={x.num}>{STEPS.length}</span>: {STEPS[index].label}
        </p>
        <div aria-hidden="true">
          {STEPS.map((st, i) => (
            <i key={st.id} className={i <= index ? x.lit : ''} />
          ))}
        </div>
      </div>

      <Waybill
        no={offer.id}
        from={`${offer.merchant}، ${offer.pickupArea}`}
        to={offer.dropArea}
        stub={<Money fare={offer.fare + offer.tip} cash={offer.cash} />}
      >
        {!toShop && (
          <p className={x.address}>
            <span>{offer.address}</span>
            <span>{offer.phone ? <>جوال العميل <bdi className={x.num}>{offer.phone}</bdi></> : 'رقم العميل غير متوفر، تواصل مع الدعم'}</span>
          </p>
        )}
      </Waybill>

      <CityMap
        offer={offer}
        leg={toShop ? 'pickup' : 'drop'}
        progress={driving ? job.progress : 100}
        label={toShop ? `مسارك إلى المتجر في ${offer.pickupArea}` : `مسارك إلى العميل في ${offer.dropArea}`}
      />

      {driving && (
        <div className={x.drive}>
          <p role="status">
            {arrived ? 'وصلت إلى الموقع' : <>باقي <span className={x.num}>{Math.max(1, Math.round((offer.minutes / 2) * (1 - job.progress / 100)))}</span> د</>}
          </p>
          <button
            type="button"
            className={`${x.primary} ${x.big}`}
            onClick={() => onJob({ progress: 100, stage: job.stage === 'toPickup' ? 'atPickup' : 'atDrop' })}
          >
            وصلت
          </button>
          {!arrived && (
            <Sim>
              <button type="button" className={x.btn} aria-pressed={job.paused} onClick={() => onJob({ paused: !job.paused })}>
                <Icon name={job.paused ? 'play' : 'pause'} /> {job.paused ? 'كمّل الحركة' : 'أوقف الحركة'}
              </button>
            </Sim>
          )}
        </div>
      )}

      {job.stage === 'atPickup' && (
        <div className={x.proof}>
          <h2>طابق أصناف الطلب</h2>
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
          <button type="button" className={`${x.primary} ${x.big}`} disabled={!allPicked} onClick={() => onJob({ stage: 'toDrop', progress: 0, paused: false })}>
            {allPicked ? 'استلمت' : `باقي ${offer.items.length - job.picked.length} من الأصناف`}
          </button>
        </div>
      )}

      {job.stage === 'atDrop' && <Proof offer={offer} onDone={onDone} />}

      <button type="button" className={x.danger} onClick={onCancel}>
        ما أقدر أكمل الطلب
      </button>
    </div>
  );
}

/* ───────── earnings ───────── */
function Earnings({ trips, own, settled, onSettle }: { trips: Trip[]; own: boolean; settled: string[]; onSettle: (ids: string[]) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState('');
  const date = localIso();
  const done = trips.filter((t) => t.status === 'done');
  const today = done.filter((t) => t.date === date);
  const targets = own ? [] : targetsOf(trips, date);
  const fares = today.reduce((a, t) => a + t.fare, 0);
  const tips = today.reduce((a, t) => a + t.tip, 0);
  const bonus = own ? 0 : bonusOn(trips, date);
  const days = lastDays().map((d) => ({ d, total: dayTotal(trips, d, own) }));
  const owed = done.filter((t) => t.cash > 0 && !settled.includes(t.id));
  const cash = owed.reduce((a, t) => a + t.cash, 0);
  const copy = () => {
    const text = [
      `ملخص ${gDate(date)}`,
      `الطلبات: ${today.length}`,
      `الأجرة: ${money(fares)}`,
      `الإكراميات: ${money(tips)}`,
      `الحوافز: ${money(bonus)}`,
      `نقد بعهدتي: ${money(cash)}`,
      ...[...today].sort((a, b) => a.minute - b.minute).map((t) => `${timeLabel(t.minute)} ${t.merchant}، ${t.area}: ${money(earnOf(t))}`),
    ].join('\n');
    if (!navigator.clipboard) return setCopied(text);
    navigator.clipboard.writeText(text).then(() => setCopied('ok'), () => setCopied(text));
  };
  return (
    <div className={x.page}>
      <h1 className={x.title}>أرباح اليوم</h1>
      <dl className={x.ledger}>
        <div><dt>أجرة التوصيل</dt><dd>{money(fares)}</dd></div>
        <div><dt>الإكراميات</dt><dd>{money(tips)}</dd></div>
        <div><dt>الحوافز</dt><dd>{money(bonus)}</dd></div>
        <div className={x.totalRow}><dt>المجموع</dt><dd>{money(fares + tips + bonus)}</dd></div>
      </dl>

      <section className={x.cash}>
        <div>
          <h2>نقد بعهدتك</h2>
          <p className={x.amount}>{money(cash)}</p>
        </div>
        <button type="button" className={x.btn} disabled={!cash} onClick={() => setConfirm(true)}>
          {cash ? 'سلّم العهدة' : 'ما عليك عهدة'}
        </button>
      </section>

      {!own && (
        <section className={x.block}>
          <h2>الحوافز</h2>
          <ul className={x.targets}>
            {targets.map((t) => (
              <li key={t.id}>
                <span>
                  <strong>{t.label}</strong>
                  <small>
                    <span className={x.num}>{Math.min(t.have, t.need)}</span> من <span className={x.num}>{t.need}</span>
                    {t.have >= t.need && '، انحسب'}
                  </small>
                </span>
                <b className={t.have >= t.need ? x.good : ''}>+{money(t.bonus)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={x.block}>
        <h2>آخر 7 أيام</h2>
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr><th scope="col">اليوم</th><th scope="col">الطلبات</th><th scope="col">المبلغ</th></tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.d} className={d.d === date ? x.now : ''}>
                  <th scope="row">{gDate(d.d, { weekday: 'long', day: 'numeric', month: 'numeric' })}</th>
                  <td className={x.amount}>{done.filter((t) => t.date === d.d).length}</td>
                  <td className={x.amount}>{money(d.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <button type="button" className={x.btn} onClick={copy}>انسخ ملخص اليوم</button>
      <p className={x.hint} role="status">{copied === 'ok' ? 'انتسخ، الصقه في واتساب.' : ''}</p>
      {copied && copied !== 'ok' && (
        <label className={x.field}>
          <span>ما قدرنا ننسخ، حدد النص وانسخه</span>
          <textarea className={x.input} rows={8} readOnly value={copied} onFocus={(e) => e.target.select()} />
        </label>
      )}

      {confirm && (
        <Dialog title="سلّم العهدة" onClose={() => setConfirm(false)}>
          <p>تسجل أنك سلّمت {money(cash)} للمشرف. التسجيل لا يحوّل أي مبلغ.</p>
          <div className={x.pair}>
            <button type="button" className={x.primary} onClick={() => { onSettle(owed.map((t) => t.id)); setConfirm(false); }}>سلّمت</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>رجوع</button>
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

interface NewTrip {
  merchant: string;
  area: string;
  fare: string;
  tip: string;
  cash: string;
  km: string;
  date: string;
  time: string;
}

function TripForm({ onClose, onSave }: { onClose: () => void; onSave: (t: Omit<Trip, 'id'>) => void }) {
  const [form, setForm] = useState<NewTrip>(() => ({
    merchant: '', area: '', fare: '', tip: '', cash: '', km: '', date: localIso(),
    time: `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`,
  }));
  const [error, setError] = useState('');
  const field = (key: keyof NewTrip, label: string, type = 'text', inputMode?: 'decimal') => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={`${x.input} ${x.search}`} type={type} inputMode={inputMode} value={form[key]} onChange={(e) => { setForm({ ...form, [key]: e.target.value }); setError(''); }} />
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const num = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : 0);
    const [fare, tip, cash, km] = [num(form.fare), num(form.tip), num(form.cash), num(form.km)];
    if (!form.merchant.trim() || !form.area.trim()) return setError('اكتب المتجر أو التطبيق والحي.');
    if ([fare, tip, cash, km].some((n) => !Number.isFinite(n) || n < 0) || !fare) return setError('اكتب الأجرة بالأرقام، وخل باقي المبالغ أرقام موجبة أو فاضية.');
    if (!form.date || !form.time) return setError('حدد التاريخ والوقت.');
    const [h, m] = form.time.split(':').map(Number);
    if (form.date > localIso() || (form.date === localIso() && h * 60 + m > nowMinute())) return setError('الوقت في المستقبل، عدّل التاريخ أو الساعة.');
    onSave({ merchant: form.merchant.trim(), area: form.area.trim(), fare, tip, cash, km, date: form.date, minute: h * 60 + m, status: 'done', manual: true });
  };
  return (
    <Dialog title="سجل رحلة" onClose={onClose}>
      <form className={x.manual} onSubmit={submit} noValidate>
        {field('merchant', 'المتجر أو التطبيق')}
        {field('area', 'الحي')}
        {field('fare', 'الأجرة (ر.س)', 'text', 'decimal')}
        {field('tip', 'الإكرامية (ر.س)', 'text', 'decimal')}
        {field('cash', 'نقد محصل (ر.س)', 'text', 'decimal')}
        {field('km', 'المسافة (كم)', 'text', 'decimal')}
        {field('date', 'التاريخ', 'date')}
        {field('time', 'الوقت', 'time')}
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={x.pair}>
          <button type="submit" className={x.primary}>سجّل</button>
          <button type="button" className={x.btn} onClick={onClose}>رجوع</button>
        </div>
      </form>
    </Dialog>
  );
}

function exportCsv(rows: Trip[]) {
  const cell = (v: string | number) => {
    const text = String(v);
    // keep spreadsheet apps from reading typed text as a formula
    return `"${(/^[=+@-]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
  };
  const head = ['التاريخ', 'الوقت', 'رقم الرحلة', 'المتجر', 'الحي', 'كم', 'الأجرة', 'الإكرامية', 'النقد', 'الحالة'];
  const body = rows.map((t) => [t.date, timeLabel(t.minute), t.id, t.merchant, t.area, t.km, t.fare.toFixed(2), t.tip.toFixed(2), t.cash.toFixed(2), t.status === 'done' ? 'مكتملة' : 'ملغاة']);
  const url = URL.createObjectURL(new Blob(['\uFEFF' + [head, ...body].map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `mandoob-${localIso()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function History({
  trips,
  deleted,
  href,
  go,
  onAdd,
  onUndo,
}: {
  trips: Trip[];
  deleted: Trip | null;
  href: Href;
  go: Go;
  onAdd: (t: Omit<Trip, 'id'>) => void;
  onUndo: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const q = query.trim().toLowerCase();
  const shown = trips
    .filter((t) => (filter === 'all' || t.status === filter) && (!q || `${t.id} ${t.merchant} ${t.area}`.toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.minute - a.minute);
  const dates = [...new Set(shown.map((t) => t.date))];
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1 className={x.title}>سجل الرحلات</h1>
        <button type="button" className={x.btn} onClick={() => setAdding(true)}>سجل رحلة</button>
      </header>
      {deleted && (
        <p className={x.undo} role="status">
          انحذفت رحلة {deleted.merchant}
          <button type="button" className={x.linkBtn} onClick={onUndo}>تراجع</button>
        </p>
      )}
      {!trips.length ? (
        <Blank
          title="ما فيه رحلات مسجلة"
          hint="سجل أول رحلة وتظهر أرباحك."
          action={<button type="button" className={x.primary} onClick={() => setAdding(true)}>سجل رحلة</button>}
        />
      ) : (
        <>
          <label className={x.field}>
            <span>ابحث بالمتجر أو الحي أو رقم الرحلة</span>
            <input className={`${x.input} ${x.search}`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className={x.tools}>
            <div className={x.seg} role="group" aria-label="تصفية الرحلات">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
              ))}
            </div>
            <button type="button" className={x.btn} disabled={!shown.length} onClick={() => exportCsv(shown)}>تصدير CSV</button>
          </div>
          {!shown.length && (
            <Blank
              title="ما فيه رحلات مطابقة"
              hint="جرّب كلمة ثانية أو اعرض الكل."
              action={<button type="button" className={x.btn} onClick={() => { setQuery(''); setFilter('all'); }}>امسح البحث</button>}
            />
          )}
        </>
      )}
      {dates.map((date) => (
        <section key={date} className={x.day}>
          <h2>
            <span>{date === localIso() ? 'اليوم' : gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            <span className={x.amount}>{money(shown.filter((t) => t.date === date).reduce((a, t) => a + earnOf(t), 0))}</span>
          </h2>
          <ul>
            {shown.filter((t) => t.date === date).map((t) => (
              <li key={t.id}>
                <Link to={href('history', t.id)} go={() => go('history', t.id)} className={x.row}>
                  <time>{timeLabel(t.minute)}</time>
                  <span>
                    <strong>{t.merchant}</strong>
                    <small>{t.area}</small>
                  </span>
                  {t.status === 'done' ? <b>{money(earnOf(t))}</b> : <em>ملغاة</em>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {adding && <TripForm onClose={() => setAdding(false)} onSave={(t) => { onAdd(t); setAdding(false); }} />}
    </div>
  );
}

function TripDetail({ trip, href, go, onDelete }: { trip?: Trip; href: Href; go: Go; onDelete: (t: Trip) => void }) {
  const o = trip?.offerId ? offerById(trip.offerId) : undefined;
  const back = (
    <Link to={href('history')} go={() => go('history')} className={x.back}>
      <Icon name="arrowR" /> كل الرحلات
    </Link>
  );
  if (!trip) {
    return (
      <div className={x.page}>
        {back}
        <h1 className={x.title}>الرحلة غير موجودة</h1>
        <Blank title="ما لقينا هذي الرحلة" hint="ارجع للسجل واختر رحلة ثانية." />
      </div>
    );
  }
  return (
    <div className={x.page}>
      {back}
      <h1 className={x.title}>رحلة <bdi className={x.num}>{trip.id}</bdi></h1>
      <p className={x.hint}>{gDate(trip.date)}، {timeLabel(trip.minute)}</p>
      <Waybill
        no={o ? o.id : trip.id}
        from={trip.from ? `${trip.merchant}، ${trip.from}` : trip.merchant}
        to={trip.area}
        torn={trip.status === 'done'}
        stub={
          trip.status === 'done' ? (
            <>
              <Money fare={trip.fare} cash={trip.cash} />
              <p className={x.meta}>
                {trip.proof === 'code' ? 'تأكد برمز العميل' : trip.proof === 'sign' ? 'تأكد بتوقيع العميل' : 'تسجيل يدوي'} · {timeLabel(trip.minute)}
              </p>
              {trip.signature && (
                <svg className={x.pad} viewBox="0 0 300 140" role="img" aria-label="توقيع العميل المحفوظ">
                  <path d={trip.signature} className={x.ink} />
                </svg>
              )}
            </>
          ) : undefined
        }
      >
        {trip.status === 'cancelled' && <p className={x.bad}>ملغاة: {trip.reason}</p>}
      </Waybill>
      {o && <CityMap offer={o} leg="drop" progress={trip.status === 'done' ? 100 : 0} label={`مسار الرحلة من ${o.pickupArea} إلى ${o.dropArea}`} />}
      {trip.status === 'done' && (
        <dl className={x.ledger}>
          <div><dt>أجرة التوصيل</dt><dd>{money(trip.fare)}</dd></div>
          <div><dt>إكرامية</dt><dd>{money(trip.tip)}</dd></div>
          <div><dt>المسافة</dt><dd><span className={x.num}>{trip.km}</span> كم</dd></div>
          <div className={x.totalRow}><dt>ربحك</dt><dd>{money(earnOf(trip))}</dd></div>
        </dl>
      )}
      {trip.manual && (
        <button type="button" className={x.danger} onClick={() => onDelete(trip)}>احذف الرحلة</button>
      )}
    </div>
  );
}

/* app */
const REASONS = ['المتجر مغلق', 'العميل لا يرد (اتصالين)', 'عطل في المركبة'];

export default function Mandoob() {
  const { page, param, go, href } = useRoute<Page>('mandoob', PAGES, PAGES[0]);
  const [online, setOnline] = usePersisted('mandoob:v2:online', false);
  const [job, setJob] = usePersisted<Job | null>('mandoob:v2:job', null);
  const [trips, setTrips] = usePersisted<Trip[]>('mandoob:v2:trips', seedTrips);
  const [next, setNext] = usePersisted('mandoob:v2:next', 0);
  const [settled, setSettled] = usePersisted<string[]>('mandoob:v2:settled', seedSettled);
  const [missed, setMissed] = usePersisted('mandoob:v2:missed', 0);
  const [own, setOwn] = usePersisted('mandoob:v2:own', false);
  const [deleted, setDeleted] = useState<Trip | null>(null);
  const [offering, setOffering] = useState<Offering | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [toast, showToast] = useToast();

  const titles: Record<Page, string> = { home: 'الرئيسية', trip: 'الطلب', earnings: 'الأرباح', history: 'السجل' };
  useTitle(`${titles[page]} · ${APP}`);

  const summon = () => {
    setOffering({ id: OFFERS[next % OFFERS.length].id, left: ACCEPT_SECONDS, paused: false });
    setNext(next + 1);
    if (page !== 'home') showToast('وصلك طلب، افتح الرئيسية');
  };

  const waiting = online && !own && !job && !offering;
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
    showToast('خلص وقت القبول وراح الطلب لمندوب ثاني', 'err');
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
    showToast('قبلت الطلب، توجه للمتجر');
  };
  const decline = () => {
    setOffering(null);
    showToast('رفضت الطلب');
  };
  const pause = () => setOffering((o) => (o ? { ...o, paused: !o.paused } : o));
  const record = (extra: Pick<Trip, 'status' | 'proof' | 'signature' | 'reason'>) => {
    const offer = job && offerById(job.offerId);
    if (!offer) return '';
    const id = nextTripId(trips);
    setTrips((list) => [{ ...tripOf(offer), id, date: localIso(), minute: nowMinute(), ...extra }, ...list]);
    setJob(null);
    return id;
  };
  const complete = (proof: 'code' | 'sign', signature?: string) => {
    const offer = job && offerById(job.offerId);
    const id = record({ status: 'done', proof, signature });
    if (!offer) return;
    showToast(`سلّمت الطلب، انضاف ${money(offer.fare + offer.tip)}`);
    go('history', id);
  };
  const cancel = (reason: string) => {
    record({ status: 'cancelled', reason });
    setCancelling(false);
    showToast('انسجلت الرحلة ملغاة', 'err');
    go('home');
  };

  const offerShowing = !!offering && page === 'home';
  useEffect(() => {
    if (!offerShowing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [role="dialog"]')) return;
      if (e.code === 'KeyQ') accept();
      else if (e.code === 'KeyW') decline();
      else if (e.code === 'KeyE') pause();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useStartBlank(() => {
    setOwn(true);
    setOnline(false);
    setOffering(null);
    setCancelling(false);
    setDeleted(null);
    setJob(null);
    setMissed(0);
    setTrips((list) => list.filter((t) => t.manual));
  });

  const todayDone = trips.filter((t) => t.date === localIso() && t.status === 'done').sort((a, b) => a.minute - b.minute);
  let view;
  if (page === 'trip') {
    view = <TripView job={job} href={href} go={go} onJob={(patch) => setJob((j) => (j ? { ...j, ...patch } : j))} onDone={complete} onCancel={() => setCancelling(true)} />;
  } else if (page === 'earnings') {
    view = <Earnings trips={trips} own={own} settled={settled} onSettle={(ids) => { setSettled([...settled, ...ids]); showToast('انسجل تسليم العهدة'); }} />;
  } else if (page === 'history') {
    view = param ? (
      <TripDetail trip={trips.find((t) => t.id === param)} href={href} go={go} onDelete={(t) => { setTrips((list) => list.filter((r) => r.id !== t.id)); setDeleted(t); go('history'); }} />
    ) : (
      <History
        trips={trips}
        deleted={deleted}
        href={href}
        go={go}
        onAdd={(t) => { setTrips((list) => [{ ...t, id: nextTripId(list) }, ...list]); setDeleted(null); showToast('انسجلت الرحلة'); }}
        onUndo={() => { if (deleted) setTrips((list) => [deleted, ...list]); setDeleted(null); }}
      />
    );
  } else {
    view = (
      <Home
        online={online}
        offering={offering}
        job={job}
        trips={trips}
        own={own}
        missed={missed}
        href={href}
        go={go}
        onToggle={toggle}
        onSummon={summon}
        onAccept={accept}
        onDecline={decline}
        onPause={pause}
      />
    );
  }

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.side}>
          <p className={x.wordmark}>مندوب</p>
          <p>ماجد العنزي · دباب</p>
          <p className={x.plate}>لوحة <bdi>ر ط ك 4827</bdi></p>
          <h2>رحلات اليوم</h2>
          <div className={x.tableWrap}>
            <table className={x.table}>
              <tbody>
                {todayDone.map((t) => (
                  <tr key={t.id}>
                    <td>{timeLabel(t.minute)}</td>
                    <th scope="row">{t.merchant}</th>
                    <td className={x.amount}>{money(earnOf(t))}</td>
                  </tr>
                ))}
                {!todayDone.length && (
                  <tr><td colSpan={3}>ما فيه رحلات للحين</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>{own ? 'المجموع' : 'المجموع مع الحوافز'}</th>
                  <td className={x.amount}>{money(dayTotal(trips, localIso(), own))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <ul className={x.keys}>
            <li><kbd>Q</kbd> قبول</li>
            <li><kbd>W</kbd> رفض</li>
            <li><kbd>E</kbd> إيقاف العد</li>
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
            <Dialog title="ليش ما تقدر تكمل؟" onClose={() => setCancelling(false)}>
              <p>تنسجل الرحلة ملغاة بدون أجرة.</p>
              <div className={x.reasons}>
                {REASONS.map((r) => (
                  <button key={r} type="button" className={x.danger} onClick={() => cancel(r)}>{r}</button>
                ))}
                <button type="button" className={x.btn} onClick={() => setCancelling(false)}>كمّل الطلب</button>
              </div>
            </Dialog>
          )}
          <div className={x.toast}>
            <Toast toast={toast} />
          </div>
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
