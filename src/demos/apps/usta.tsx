import '@fontsource/lalezar/400.css';
import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/almarai/800.css';
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { arCount, Empty, PhoneStage, Sheet, TabBar, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Link, s, Toast } from '../ui';
import u from './usta.module.css';

/* ───────── البيانات التجريبية ───────── */
type Service = 'plumb' | 'elec' | 'ac' | 'appl';
type SpotId = 'sink' | 'bathroom' | 'ac' | 'panel' | 'washer';
type Fault = { id: string; label: string; min: number; max: number };
type Question = { text: string; options: { label: string; weight: number }[] };

const services: Record<Service, { label: string; icon: IconName; questions: Question[]; extra: { label: string; reason: string; amount: number } }> = {
  plumb: {
    label: 'السباكة',
    icon: 'bath',
    questions: [
      { text: 'منذ متى ظهرت المشكلة؟', options: [{ label: 'اليوم', weight: 0.2 }, { label: 'منذ أيام', weight: 0.5 }, { label: 'منذ أسابيع', weight: 0.9 }] },
      { text: 'هل يصل الماء إلى الأرض أو الخزائن؟', options: [{ label: 'لا', weight: 0 }, { label: 'قليلاً', weight: 0.5 }, { label: 'نعم، بوضوح', weight: 1 }] },
      { text: 'هل محبس الماء القريب يعمل؟', options: [{ label: 'يغلق الماء', weight: 0.1 }, { label: 'لا يغلق', weight: 0.9 }, { label: 'لا أعرف', weight: 0.5 }] },
    ],
    extra: { label: 'استبدال محبس تالف', reason: 'المحبس أسفل الوصلة متكلّس ولا يغلق، وتركه يعيد التسريب خلال أشهر.', amount: 85 },
  },
  elec: {
    label: 'الكهرباء',
    icon: 'zap',
    questions: [
      { text: 'ما الذي يحدث بالضبط؟', options: [{ label: 'يفصل القاطع', weight: 0.4 }, { label: 'شرر أو رائحة', weight: 1 }, { label: 'لا تصل الكهرباء', weight: 0.6 }] },
      { text: 'كم غرفة تأثرت؟', options: [{ label: 'غرفة واحدة', weight: 0.1 }, { label: 'عدة غرف', weight: 0.6 }, { label: 'البيت كله', weight: 1 }] },
      { text: 'ما عمر التمديدات تقريباً؟', options: [{ label: 'أقل من 5 سنوات', weight: 0.1 }, { label: 'من 5 إلى 15', weight: 0.5 }, { label: 'أكثر من 15', weight: 0.9 }] },
    ],
    extra: { label: 'تغيير قاطع رئيسي', reason: 'القاطع الرئيسي محترق من الداخل، واستمرار استخدامه غير آمن.', amount: 140 },
  },
  ac: {
    label: 'التكييف',
    icon: 'snow',
    questions: [
      { text: 'هل يخرج هواء من المكيف؟', options: [{ label: 'نعم وبارد قليلاً', weight: 0.2 }, { label: 'هواء غير بارد', weight: 0.7 }, { label: 'لا يعمل', weight: 1 }] },
      { text: 'متى آخر تنظيف للفلاتر؟', options: [{ label: 'هذا الشهر', weight: 0.6 }, { label: 'قبل أشهر', weight: 0.4 }, { label: 'لا أذكر', weight: 0.3 }] },
      { text: 'هل تسمع صوتاً غير معتاد؟', options: [{ label: 'لا', weight: 0.1 }, { label: 'طنين', weight: 0.6 }, { label: 'طقطقة قوية', weight: 1 }] },
    ],
    extra: { label: 'تعبئة غاز التبريد', reason: 'ضغط الغاز أقل من المطلوب، ولن يبرد المكيف جيداً بالتنظيف وحده.', amount: 180 },
  },
  appl: {
    label: 'الأجهزة المنزلية',
    icon: 'sliders',
    questions: [
      { text: 'ما عمر الجهاز؟', options: [{ label: 'أقل من سنتين', weight: 0.2 }, { label: 'من 2 إلى 6', weight: 0.5 }, { label: 'أكثر من 6', weight: 0.9 }] },
      { text: 'هل يظهر رمز خطأ على الشاشة؟', options: [{ label: 'لا يظهر', weight: 0.4 }, { label: 'يظهر رمز', weight: 0.6 }, { label: 'الشاشة مطفأة', weight: 1 }] },
      { text: 'هل توقّف الجهاز تماماً؟', options: [{ label: 'يعمل أحياناً', weight: 0.3 }, { label: 'يعمل بشكل ناقص', weight: 0.5 }, { label: 'متوقف', weight: 0.9 }] },
    ],
    extra: { label: 'تغيير مضخة التصريف', reason: 'المضخة تصدر صوت احتكاك ولا تسحب الماء بالكامل.', amount: 160 },
  },
};

const spots: Record<SpotId, { label: string; room: string; service: Service; x: number; y: number; faults: Fault[] }> = {
  ac: {
    label: 'المكيف',
    room: 'غرفة النوم',
    service: 'ac',
    x: 72,
    y: 37,
    faults: [
      { id: 'ac-weak', label: 'تبريد ضعيف', min: 120, max: 420 },
      { id: 'ac-drip', label: 'ينقّط ماء داخل الغرفة', min: 90, max: 260 },
      { id: 'ac-dead', label: 'لا يعمل نهائياً', min: 150, max: 600 },
    ],
  },
  bathroom: {
    label: 'الحمّام',
    room: 'الحمّام',
    service: 'plumb',
    x: 27,
    y: 45,
    faults: [
      { id: 'bt-flush', label: 'سيفون لا يتوقف', min: 80, max: 240 },
      { id: 'bt-clog', label: 'انسداد في التصريف', min: 100, max: 320 },
      { id: 'bt-heater', label: 'السخّان لا يسخّن', min: 130, max: 450 },
    ],
  },
  sink: {
    label: 'حوض المطبخ',
    room: 'المطبخ',
    service: 'plumb',
    x: 19,
    y: 72,
    faults: [
      { id: 'sk-leak', label: 'تسريب تحت الحوض', min: 70, max: 290 },
      { id: 'sk-clog', label: 'تصريف بطيء أو مسدود', min: 90, max: 250 },
      { id: 'sk-tap', label: 'خلاط ينقّط', min: 60, max: 200 },
    ],
  },
  washer: {
    label: 'الغسالة',
    room: 'غرفة الغسيل',
    service: 'appl',
    x: 52,
    y: 87,
    faults: [
      { id: 'ws-drain', label: 'لا تصرّف الماء', min: 110, max: 390 },
      { id: 'ws-spin', label: 'لا تعصر', min: 130, max: 460 },
      { id: 'ws-noise', label: 'اهتزاز وصوت عالٍ', min: 100, max: 340 },
    ],
  },
  panel: {
    label: 'لوحة الكهرباء',
    room: 'المدخل',
    service: 'elec',
    x: 79,
    y: 68,
    faults: [
      { id: 'pn-trip', label: 'القاطع يفصل باستمرار', min: 100, max: 380 },
      { id: 'pn-spark', label: 'رائحة احتراق أو شرر', min: 150, max: 520 },
      { id: 'pn-socket', label: 'أفياش بلا كهرباء', min: 70, max: 230 },
    ],
  },
};
const spotIds = Object.keys(spots) as SpotId[];

const techs = [
  { id: 't1', name: 'أبو فهد الدوسري', rating: 4.9, visits: 612, eta: 55, warranty: 90, frac: 0.72, note: 'يحمل قطع الغيار الشائعة معه' },
  { id: 't2', name: 'ماجد العتيبي', rating: 4.7, visits: 348, eta: 25, warranty: 60, frac: 0.55, note: 'الأقرب إلى حيّك الآن' },
  { id: 't3', name: 'ورشة النخلة', rating: 4.4, visits: 1204, eta: 90, warranty: 30, frac: 0.18, note: 'فريق من فنيّين اثنين' },
  { id: 't4', name: 'سلطان القحطاني', rating: 4.8, visits: 217, eta: 40, warranty: 90, frac: 0.6, note: 'متخصص في أعطال التسريب والتمديدات' },
];
type Tech = (typeof techs)[number];

const times = [9 * 60, 11 * 60, 14 * 60, 17 * 60, 20 * 60];
const districts = ['حي الياسمين، الرياض', 'حي الملقا، الرياض', 'حي الروضة، جدة', 'حي الشاطئ، الدمام'];

interface Draft {
  spot: SpotId;
  fault: string;
  answers: number[];
  day: string;
  time: number;
  district: string;
  phone: string;
  submitted: boolean;
}
interface Job {
  draft: Draft;
  tech: string;
  price: number;
  stage: number;
  extra: 'pending' | 'approved' | 'rejected';
}
interface Past {
  id: string;
  spot: SpotId;
  fault: string;
  tech: string;
  date: string;
  total: number;
  warranty: number;
  extra?: string;
  rating: number;
  claim?: { note: string; at: string };
}

const t0 = todayIso();
const seedHistory: Past[] = [
  { id: 'h-2041', spot: 'ac', fault: 'ac-drip', tech: 't2', date: addDays(t0, -22), total: 165, warranty: 60, rating: 5 },
  { id: 'h-2017', spot: 'sink', fault: 'sk-tap', tech: 't3', date: addDays(t0, -74), total: 95, warranty: 30, rating: 4 },
];

const faultOf = (spot: SpotId, id: string) => spots[spot].faults.find((f) => f.id === id) ?? spots[spot].faults[0];
const techOf = (id: string) => techs.find((t) => t.id === id) ?? techs[0];
const round5 = (n: number) => Math.round(n / 5) * 5;

/** كل إجابة تقلّص المدى إلى النصف باتجاه وزنها. */
function estimate(draft: Draft) {
  const fault = faultOf(draft.spot, draft.fault);
  const { questions } = services[spots[draft.spot].service];
  let lo = fault.min;
  let hi = fault.max;
  questions.forEach((q, i) => {
    const option = q.options[draft.answers[i]];
    if (!option) return;
    const target = lo + option.weight * (hi - lo);
    lo += (target - lo) * 0.5;
    hi -= (hi - target) * 0.5;
  });
  return { lo: round5(lo), hi: round5(hi), min: fault.min, max: fault.max };
}
const priceFor = (draft: Draft, tech: Tech) => {
  const e = estimate(draft);
  return round5(e.lo + tech.frac * (e.hi - e.lo));
};
const slotOpen = (day: number, time: number) => {
  const now = new Date();
  if (day === 0 && time <= now.getHours() * 60 + now.getMinutes()) return false;
  return (day * 3 + times.indexOf(time)) % 4 !== 1;
};
/** A submitted draft goes stale once its day or time has passed. */
const stillBookable = (draft: Draft) => {
  const d = daysBetween(t0, draft.day);
  return d >= 0 && slotOpen(d, draft.time);
};

const pages = ['services', 'request', 'offers', 'job', 'history'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { services: 'الخدمات', request: 'تفاصيل الطلب', offers: 'عروض الأسطوات', job: 'متابعة الزيارة', history: 'السجل والضمان' };
type Nav = { go: (p: Page, param?: string) => void; href: (p: Page, param?: string) => string };

/* ───────── الرسوم ───────── */
function House() {
  return (
    <svg viewBox="0 0 360 300" className={u.houseArt} aria-hidden="true">
      <path d="M14 96 180 14l166 82z" className={u.roof} />
      <rect x="262" y="34" width="22" height="34" className={u.roof} />
      <rect x="30" y="94" width="300" height="196" className={u.wall} />
      <path d="M30 188h300M168 94v94M128 188v102M246 188v102" className={u.line} />
      {/* الحمّام */}
      <path d="M48 164h82a0 0 0 0 1 0 0c0 14-12 18-24 18H72c-14 0-24-6-24-18zM56 164v-44a10 10 0 0 1 20 0M68 122h16" className={u.thing} />
      <path d="M72 132v6M80 132v6M76 142v6" className={u.water} />
      {/* المكيف والسرير */}
      <rect x="214" y="106" width="88" height="24" rx="6" className={u.fill} />
      <path d="M222 122h72M232 136c-4 8 4 10 0 18M258 136c-4 8 4 10 0 18M284 136c-4 8 4 10 0 18" className={u.thing} />
      <path d="M196 188v-22h70v22M196 172h-12v16" className={u.thing} />
      {/* حوض المطبخ */}
      <path d="M38 246h80v8H38zM44 254v36M112 254v36M78 254v36M62 246v-18a9 9 0 0 1 18 0v4" className={u.thing} />
      {/* الغسالة */}
      <rect x="160" y="230" width="54" height="60" rx="5" className={u.fill} />
      <circle cx="187" cy="264" r="17" className={u.thing} />
      <path d="M168 240h16M200 240h6" className={u.thing} />
      {/* اللوحة والباب */}
      <rect x="264" y="214" width="34" height="42" rx="3" className={u.fill} />
      <path d="M272 222v10M281 222v10M290 222v10M272 240v8M281 240v8M290 240v8" className={u.thing} />
      <path d="M305 290v-58h19v58M281 214V190" className={u.thing} />
      <path d="M8 290h344" className={u.line} />
    </svg>
  );
}

function Scene({ spot, fixed }: { spot: SpotId; fixed: boolean }) {
  return (
    <svg viewBox="0 0 320 180" className={fixed ? u.sceneOk : u.sceneBad} aria-hidden="true">
      <rect width="320" height="180" className={u.sceneBg} />
      <path d="M0 150h320" className={u.line} />
      {spot === 'sink' && (
        <>
          <path d="M70 70h180v14H70zM90 84v10c0 14 10 22 30 22h80c20 0 30-8 30-22V84M160 116v18h50v16M150 70V42a18 18 0 0 1 36 0v6" className={u.thing} />
          {!fixed && <path d="M160 122v8M154 138v8M166 144v6M110 162c20-9 70-9 100 0z" className={u.water} />}
        </>
      )}
      {spot === 'bathroom' && (
        <>
          <path d="M80 96h160c0 30-18 40-40 40h-80c-24 0-40-14-40-40zM96 96V46a16 16 0 0 1 32 0M118 50h22M104 136l-6 14M216 136l6 14" className={u.thing} />
          {!fixed && <path d="M122 60v10M132 62v10M120 80v8M70 162c40-10 140-10 180 0z" className={u.water} />}
        </>
      )}
      {spot === 'ac' && (
        <>
          <rect x="66" y="30" width="188" height="48" rx="12" className={u.fill} />
          <path d="M84 62h152" className={u.thing} />
          {fixed ? (
            <path d="M100 92c-10 16 10 24 0 44M140 92c-10 16 10 24 0 44M180 92c-10 16 10 24 0 44M220 92c-10 16 10 24 0 44" className={u.water} />
          ) : (
            <path d="M96 92v8M100 112v10M214 90v12M218 118v8M80 162c14-8 44-8 58 0z" className={u.water} />
          )}
        </>
      )}
      {spot === 'panel' && (
        <>
          <rect x="96" y="24" width="128" height="118" rx="8" className={u.fill} />
          {[114, 140, 166, 192].map((x, i) => (
            <path key={x} d={`M${x} 46h14v30h-14zM${x + 7} ${!fixed && i === 2 ? 68 : 54}v6M${x} 96h14v30h-14zM${x + 7} 104v6`} className={u.thing} />
          ))}
          {!fixed && <path d="M178 38l-8 16h10l-7 16M196 30l8-10M206 44l14-4" className={u.spark} />}
        </>
      )}
      {spot === 'washer' && (
        <>
          <rect x="106" y="22" width="108" height="128" rx="10" className={u.fill} />
          <circle cx="160" cy="98" r="34" className={u.thing} />
          <path d="M106 50h108M120 36h30M188 36h8" className={u.thing} />
          {fixed ? (
            <path d="M138 98c8-8 14 8 22 0s14 8 22 0" className={u.water} />
          ) : (
            <path d="M129 92c10-8 20 8 31 0s20 8 31 0M64 164c24-12 92-12 120 0zM84 40l-12-6M84 60H70M236 40l12-6M236 60h14" className={u.water} />
          )}
        </>
      )}
    </svg>
  );
}

function BeforeAfter({ spot }: { spot: SpotId }) {
  const [cut, setCut] = useState(50);
  return (
    <figure className={u.compare}>
      <div className={u.compareStage} role="img" aria-label={`رسم توضيحي لـ${spots[spot].label} قبل الإصلاح وبعده`}>
        <Scene spot={spot} fixed={false} />
        <div className={u.compareTop} style={{ clipPath: `inset(0 0 0 ${cut}%)` }}>
          <Scene spot={spot} fixed />
        </div>
        <i className={u.compareBar} style={{ insetInlineStart: `${cut}%` }} />
        <span className={u.tagBefore}>قبل</span>
        <span className={u.tagAfter}>بعد</span>
      </div>
      <input type="range" min={0} max={100} value={cut} onChange={(e) => setCut(Number(e.target.value))} aria-label="اسحب للمقارنة بين قبل وبعد" />
    </figure>
  );
}

function Sign({ title, sub, back }: { title: string; sub: string; back?: ReactNode }) {
  return (
    <header className={u.sign}>
      {back}
      <h1>{title}</h1>
      <p>{sub}</p>
    </header>
  );
}

function NotFound({ go, href, to }: Nav & { to: Page }) {
  return (
    <>
      <Sign title="صفحة غير موجودة" sub="الرابط لا يشير إلى عنصر محفوظ." />
      <Empty
        icon="alert"
        title="لم نعثر على ما تبحث عنه"
        action={
          <Link to={href(to)} go={() => go(to)} className={s.btnPrimary}>
            العودة إلى {pageTitle[to]}
          </Link>
        }
      />
    </>
  );
}

/* ───────── الخدمات ───────── */
function Services({ go, href, param, job, onPick }: Nav & { param: string; job: Job | null; onPick: (spot: SpotId, fault: string) => void }) {
  if (param && !spotIds.includes(param as SpotId)) return <NotFound go={go} href={href} to="services" />;
  const active = param ? (param as SpotId) : null;
  return (
    <>
      <Sign title="أين الخلل؟" sub="المس المكان المعطّل في البيت، أو اختره من القائمة." />
      {job && (
        <Link to={href('job')} go={() => go('job')} className={u.banner}>
          <Icon name="clock" />
          <span>
            <strong>لديك زيارة جارية</strong>
            {spots[job.draft.spot].label}، مع {techOf(job.tech).name}
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      <div className={u.house}>
        <House />
        {spotIds.map((id) => (
          <Link key={id} to={href('services', id)} go={() => go('services', id)} current={active === id} className={u.spot} style={{ '--x': `${spots[id].x}%`, '--y': `${spots[id].y}%` } as CSSProperties}>
            <span dir="rtl">{spots[id].label}</span>
          </Link>
        ))}
      </div>

      {active ? (
        <section className={u.block} aria-labelledby="usta-faults">
          <div className={s.spread}>
            <h2 id="usta-faults">أعطال {spots[active].label}</h2>
            <Link to={href('services')} go={() => go('services')} className={u.textLink}>
              كل الأقسام
            </Link>
          </div>
          <ul className={u.rows}>
            {spots[active].faults.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => onPick(active, f.id)}>
                  <span>{f.label}</span>
                  <small>
                    من <span className={s.num}>{f.min}</span> إلى {sar(f.max)}
                  </small>
                  <Icon name="chevL" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className={u.block} aria-labelledby="usta-list">
          <h2 id="usta-list">أو اختر من القائمة</h2>
          {(Object.keys(services) as Service[]).map((key) => (
            <div key={key} className={u.group}>
              <h3>
                <Icon name={services[key].icon} />
                {services[key].label}
              </h3>
              <ul className={u.rows}>
                {spotIds
                  .filter((id) => spots[id].service === key)
                  .map((id) => (
                    <li key={id}>
                      <Link to={href('services', id)} go={() => go('services', id)}>
                        <span>{spots[id].label}</span>
                        <small>{spots[id].room}</small>
                        <Icon name="chevL" />
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

/* ───────── تفاصيل الطلب ───────── */
function Range({ draft }: { draft: Draft }) {
  const e = estimate(draft);
  const span = e.max - e.min || 1;
  return (
    <div className={u.estimate}>
      <span>التقدير الحالي، شامل الضريبة</span>
      <strong aria-live="polite">
        <span className={s.num}>{e.lo}</span> إلى {sar(e.hi)}
      </strong>
      <div className={u.track} role="img" aria-label={`المدى المتوقع من ${e.lo} إلى ${e.hi} ريال`}>
        <i style={{ insetInlineStart: `${((e.lo - e.min) / span) * 100}%`, inlineSize: `${((e.hi - e.lo) / span) * 100}%` }} />
      </div>
      <small>
        <span className={s.num}>{e.min}</span>
        <span className={s.num}>{e.max}</span>
      </small>
    </div>
  );
}

function Request({ go, href, draft, setDraft, busy }: Nav & { draft: Draft | null; setDraft: (d: Draft) => void; busy: boolean }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  if (!draft)
    return (
      <>
        <Sign title="تفاصيل الطلب" sub="ثلاثة أسئلة وموعد، ثم تصلك العروض." />
        <Empty
          icon="wrench"
          title="لم تختر عطلاً بعد"
          hint="ابدأ من رسم البيت وحدّد المكان المعطّل."
          action={
            <Link to={href('services')} go={() => go('services')} className={s.btnPrimary}>
              اختيار العطل
            </Link>
          }
        />
      </>
    );
  const spot = spots[draft.spot];
  const { questions } = services[spot.service];
  const patch = (p: Partial<Draft>) => {
    setDraft({ ...draft, ...p, submitted: false });
    setErrors({});
  };
  const dayIndex = draft.day ? daysBetween(t0, draft.day) : -1;
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const next: Record<string, string> = {};
    if (questions.some((q, i) => !q.options[draft.answers[i]])) next.answers = 'أجب عن الأسئلة الثلاثة حتى يتضح السعر.';
    if (dayIndex < 0 || dayIndex > 3 || !draft.time || !slotOpen(dayIndex, draft.time)) next.slot = 'اختر يوماً ووقتاً متاحين.';
    if (!/^05\d{8}$/.test(draft.phone)) next.phone = 'اكتب رقم جوال من 10 أرقام يبدأ بـ 05.';
    setErrors(next);
    if (Object.keys(next).length) return;
    run(() => {
      setDraft({ ...draft, submitted: true });
      go('offers');
    });
  };
  return (
    <>
      <Sign title={faultOf(draft.spot, draft.fault).label} sub={`${spot.label}، ${services[spot.service].label}`} />
      <div className={u.sticky}>
        <Range draft={draft} />
      </div>
      <form className={u.block} onSubmit={submit} noValidate>
        {questions.map((q, i) => (
          <fieldset key={q.text} className={u.question}>
            <legend>{q.text}</legend>
            <div className={u.chips}>
              {q.options.map((o, j) => (
                <button
                  key={o.label}
                  type="button"
                  aria-pressed={draft.answers[i] === j}
                  onClick={() => patch({ answers: questions.map((_, k) => (k === i ? j : (draft.answers[k] ?? -1))) })}
                >
                  {draft.answers[i] === j && <Icon name="check" size={14} />}
                  {o.label}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
        {errors.answers && <p className={u.error} role="alert">{errors.answers}</p>}

        <fieldset className={u.question}>
          <legend>موعد الزيارة</legend>
          <div className={u.days}>
            {[0, 1, 2, 3].map((n) => {
              const iso = addDays(t0, n);
              return (
                <button key={iso} type="button" aria-pressed={draft.day === iso} onClick={() => patch({ day: iso, time: 0 })}>
                  <strong>{n === 0 ? 'اليوم' : gDate(iso, { weekday: 'long' })}</strong>
                  <small>{gDate(iso, { day: 'numeric', month: 'short' })}</small>
                </button>
              );
            })}
          </div>
          {dayIndex < 0 ? (
            <p className={u.hint}>اختر اليوم لتظهر الأوقات.</p>
          ) : (
            <div className={u.chips}>
              {times.map((t) => {
                const open = slotOpen(dayIndex, t);
                return (
                  <button key={t} type="button" disabled={!open} aria-pressed={draft.time === t} onClick={() => patch({ time: t })}>
                    {draft.time === t && <Icon name="check" size={14} />}
                    {timeLabel(t)}
                    {!open && <small>غير متاح</small>}
                  </button>
                );
              })}
            </div>
          )}
          {errors.slot && <p className={u.error} role="alert">{errors.slot}</p>}
        </fieldset>

        <label className={s.field}>
          <span>الحي</span>
          <select className={s.input} value={draft.district} onChange={(e) => patch({ district: e.target.value })}>
            {districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>رقم الجوال</span>
          <input
            className={s.input}
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            placeholder="05XXXXXXXX"
            value={draft.phone}
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? 'usta-phone-error' : undefined}
            onChange={(e) => patch({ phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
          />
        </label>
        {errors.phone && <p className={u.error} id="usta-phone-error" role="alert">{errors.phone}</p>}
        {busy && <p className={u.hint}>لديك زيارة جارية. يمكنك تصفح العروض، لكن الحجز يتاح بعد إنهائها.</p>}
        <button type="submit" className={`${s.btnPrimary} ${u.cta}`} disabled={pending}>
          {pending ? 'نجمع العروض...' : 'اطلب العروض'}
        </button>
      </form>
    </>
  );
}

/* ───────── العروض ───────── */
type Sort = 'price' | 'rating' | 'eta';
const sorts: { id: Sort; label: string }[] = [
  { id: 'price', label: 'الأقل سعراً' },
  { id: 'rating', label: 'الأعلى تقييماً' },
  { id: 'eta', label: 'الأسرع وصولاً' },
];

function Offers({ go, href, draft, busy, onChoose }: Nav & { draft: Draft | null; busy: boolean; onChoose: (t: Tech) => void }) {
  const [sort, setSort] = useState<Sort>('price');
  if (!draft?.submitted || !stillBookable(draft)) {
    const to: Page = draft ? 'request' : 'services';
    return (
      <>
        <Sign title="عروض الأسطوات" sub="قارن السعر والتقييم ووقت الوصول." />
        <Empty
          icon="tag"
          title="لا توجد عروض الآن"
          hint={draft ? 'أكمل الأسئلة والموعد ثم اطلب العروض.' : 'اختر العطل أولاً لتصلك العروض.'}
          action={
            <Link to={href(to)} go={() => go(to)} className={s.btnPrimary}>
              {draft ? 'إكمال الطلب' : 'اختيار العطل'}
            </Link>
          }
        />
      </>
    );
  }
  const list = [...techs].sort((a, b) => (sort === 'price' ? priceFor(draft, a) - priceFor(draft, b) : sort === 'rating' ? b.rating - a.rating : a.eta - b.eta));
  return (
    <>
      <Sign title="عروض الأسطوات" sub={`${faultOf(draft.spot, draft.fault).label}، ${gDate(draft.day)} الساعة ${timeLabel(draft.time)}`} />
      <div className={u.block}>
        <div className={`${s.segmented} ${u.sorts}`} role="group" aria-label="ترتيب العروض">
          {sorts.map((o) => (
            <button key={o.id} type="button" aria-pressed={sort === o.id} onClick={() => setSort(o.id)}>
              {o.label}
            </button>
          ))}
        </div>
        <ul className={u.offers}>
          {list.map((t) => (
            <li key={t.id} className={u.offer}>
              <div className={u.offerHead}>
                <span className={u.initial} aria-hidden="true">{t.name[0]}</span>
                <div className={s.grow}>
                  <h2>{t.name}</h2>
                  <small>{t.note}</small>
                </div>
                <strong className={u.price}>{sar(priceFor(draft, t))}</strong>
              </div>
              <dl className={u.facts}>
                <div>
                  <dt>التقييم</dt>
                  <dd>
                    <Icon name="star" size={14} />
                    <span className={s.num}>{t.rating}</span>
                    <small>من {t.visits} زيارة</small>
                  </dd>
                </div>
                <div>
                  <dt>مدة الوصول</dt>
                  <dd>
                    <span className={s.num}>{t.eta}</span> دقيقة
                  </dd>
                </div>
                <div>
                  <dt>الضمان</dt>
                  <dd>
                    <span className={s.num}>{t.warranty}</span> يوماً
                  </dd>
                </div>
              </dl>
              <button type="button" className={`${s.btnPrimary} ${u.cta}`} disabled={busy} onClick={() => onChoose(t)}>
                {busy ? 'أنهِ الزيارة الجارية أولاً' : 'اختيار هذا العرض'}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/* ───────── متابعة الزيارة ───────── */
const stageNames = ['تأكد الحجز', 'الأسطى في الطريق', 'وصل ويفحص العطل', 'بانتظار موافقتك', 'جارٍ الإصلاح', 'انتهى العمل'];

function JobView({
  go,
  href,
  job,
  paused,
  onPause,
  onDecide,
  onCancel,
  onFinish,
}: Nav & { job: Job | null; paused: boolean; onPause: () => void; onDecide: (ok: boolean) => void; onCancel: () => void; onFinish: (rating: number) => void }) {
  const [rating, setRating] = useState(0);
  const [pending, run] = usePending();
  if (!job)
    return (
      <>
        <Sign title="متابعة الزيارة" sub="مراحل الزيارة تظهر هنا بعد الحجز." />
        <Empty
          icon="truck"
          title="لا توجد زيارة جارية"
          action={
            <span className={s.row}>
              <Link to={href('services')} go={() => go('services')} className={s.btnPrimary}>
                طلب خدمة
              </Link>
              <Link to={href('history')} go={() => go('history')} className={s.btn}>
                الزيارات السابقة
              </Link>
            </span>
          }
        />
      </>
    );
  const tech = techOf(job.tech);
  const extra = services[spots[job.draft.spot].service].extra;
  const total = job.price + (job.extra === 'approved' ? extra.amount : 0);
  const moving = job.stage !== 3 && job.stage < 5;
  return (
    <>
      <Sign title={stageNames[job.stage]} sub={`${tech.name}، ${job.draft.district}`} />
      <div className={u.block}>
        <div className={s.spread}>
          <p className={u.hint}>
            {faultOf(job.draft.spot, job.draft.fault).label}، {gDate(job.draft.day)} الساعة {timeLabel(job.draft.time)}
          </p>
          {moving && (
            <button type="button" className={`${s.btn} ${u.tall}`} onClick={onPause} aria-pressed={paused}>
              <Icon name={paused ? 'play' : 'pause'} size={14} />
              {paused ? 'متابعة المحاكاة' : 'إيقاف المحاكاة'}
            </button>
          )}
        </div>

        <ol className={u.stages}>
          {stageNames.map((name, i) => (
            <li key={name} data-state={i < job.stage || job.stage === 5 ? 'done' : i === job.stage ? 'now' : 'next'} aria-current={i === job.stage ? 'step' : undefined}>
              <span>{i < job.stage || job.stage === 5 ? <Icon name="check" size={14} /> : <span className={s.num}>{i + 1}</span>}</span>
              <p>
                {i === 3 && job.stage > 3 ? (job.extra === 'approved' ? 'وافقت على التكلفة الإضافية' : 'رفضت التكلفة الإضافية') : name}
                {i === 1 && job.stage === 1 && <small>يصل خلال {tech.eta} دقيقة تقريباً</small>}
              </p>
            </li>
          ))}
        </ol>

        {job.stage === 3 && (
          <section className={u.approval} role="alert">
            <h2>تكلفة إضافية تحتاج موافقتك</h2>
            <p>{extra.reason}</p>
            <div className={s.spread}>
              <span>{extra.label}</span>
              <strong>{sar(extra.amount)}</strong>
            </div>
            <p className={u.hint}>الإجمالي عند الموافقة {sar(job.price + extra.amount)}. لن يُنفَّذ أي شيء إضافي قبل قرارك.</p>
            <div className={u.pair}>
              <button type="button" className={`${s.btnPrimary} ${u.cta}`} onClick={() => onDecide(true)}>
                أوافق على الإضافة
              </button>
              <button type="button" className={`${s.btn} ${u.tall}`} onClick={() => onDecide(false)}>
                أرفضها
              </button>
            </div>
          </section>
        )}

        {job.stage === 5 ? (
          <>
            <BeforeAfter spot={job.draft.spot} />
            <dl className={u.invoice}>
              <div>
                <dt>أجرة الإصلاح المتفق عليها</dt>
                <dd>{sar(job.price)}</dd>
              </div>
              {job.extra === 'approved' && (
                <div>
                  <dt>{extra.label}</dt>
                  <dd>{sar(extra.amount)}</dd>
                </div>
              )}
              <div>
                <dt>منها ضريبة القيمة المضافة 15%</dt>
                <dd>{sar((total * 15) / 115, 2)}</dd>
              </div>
              <div className={u.total}>
                <dt>الإجمالي</dt>
                <dd>{sar(total)}</dd>
              </div>
            </dl>
            <div className={u.stars} role="group" aria-label="تقييمك للأسطى">
              <span>قيّم الأسطى</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={n <= rating} aria-label={`${n} من 5`} onClick={() => setRating(n)}>
                  <Icon name="star" size={24} />
                </button>
              ))}
            </div>
            <button type="button" className={`${s.btnPrimary} ${u.cta}`} disabled={pending} onClick={() => run(() => onFinish(rating))}>
              {pending ? 'نحفظ الزيارة...' : 'تأكيد الإنجاز وحفظ الضمان'}
            </button>
          </>
        ) : (
          job.stage < 2 && (
            <button type="button" className={`${s.btnDanger} ${u.tall}`} onClick={onCancel}>
              إلغاء الحجز
            </button>
          )
        )}
      </div>
    </>
  );
}

/* ───────── السجل والضمان ───────── */
const warrantyLeft = (p: Past) => Math.max(0, p.warranty - daysBetween(p.date, t0));
const daysText = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');

function Ring({ record }: { record: Past }) {
  const left = warrantyLeft(record);
  return (
    <svg viewBox="0 0 44 44" className={left ? u.ring : u.ringOff} role="img" aria-label={left ? `بقي ${daysText(left)} على الضمان` : 'انتهى الضمان'}>
      <circle cx="22" cy="22" r="18" />
      <circle cx="22" cy="22" r="18" pathLength={100} strokeDasharray={`${(left / record.warranty) * 100} 100`} />
      <text x="22" y="27">{left}</text>
    </svg>
  );
}

function History({
  go,
  href,
  param,
  records,
  onClaim,
  onWithdraw,
}: Nav & { param: string; records: Past[]; onClaim: (p: Past) => void; onWithdraw: (p: Past) => void }) {
  const [filter, setFilter] = useState<Service | 'all'>('all');
  if (param) {
    const record = records.find((r) => r.id === param);
    if (!record) return <NotFound go={go} href={href} to="history" />;
    const left = warrantyLeft(record);
    return (
      <>
        <Sign
          title={faultOf(record.spot, record.fault).label}
          sub={`${spots[record.spot].label}، ${gDate(record.date, { day: 'numeric', month: 'long', year: 'numeric' })}`}
          back={
            <Link to={href('history')} go={() => go('history')} className={u.back}>
              <Icon name="arrowR" />
              السجل
            </Link>
          }
        />
        <div className={u.block}>
          <div className={u.warranty}>
            <Ring record={record} />
            <div>
              <h2>{left ? 'الضمان ساري' : 'انتهى الضمان'}</h2>
              <p>{left ? `ينتهي في ${gDate(addDays(record.date, record.warranty))}` : `كانت مدته ${arCount(record.warranty, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً')}`}</p>
            </div>
          </div>
          {record.claim ? (
            <div className={u.claimed}>
              <strong>طلب ضمان مسجّل بتاريخ {gDate(record.claim.at)}</strong>
              <p>{record.claim.note}</p>
              <button type="button" className={`${s.btn} ${u.tall}`} onClick={() => onWithdraw(record)}>
                سحب الطلب
              </button>
            </div>
          ) : (
            <button type="button" className={`${s.btnPrimary} ${u.cta}`} disabled={!left} onClick={() => onClaim(record)}>
              {left ? 'طلب إصلاح ضمن الضمان' : 'لا يمكن المطالبة بعد انتهاء الضمان'}
            </button>
          )}
          <BeforeAfter spot={record.spot} />
          <dl className={u.invoice}>
            <div>
              <dt>الأسطى</dt>
              <dd>{techOf(record.tech).name}</dd>
            </div>
            {record.extra && (
              <div>
                <dt>التكلفة الإضافية</dt>
                <dd>{record.extra}</dd>
              </div>
            )}
            <div>
              <dt>تقييمك</dt>
              <dd>{record.rating ? `${record.rating} من 5` : 'لم تقيّم'}</dd>
            </div>
            <div className={u.total}>
              <dt>المدفوع</dt>
              <dd>{sar(record.total)}</dd>
            </div>
          </dl>
        </div>
      </>
    );
  }
  const shown = records.filter((r) => filter === 'all' || spots[r.spot].service === filter);
  return (
    <>
      <Sign title="السجل والضمان" sub="زياراتك السابقة وما بقي من ضمان كل منها." />
      <div className={u.block}>
        <label className={s.field}>
          <span>القسم</span>
          <select className={s.input} value={filter} onChange={(e) => setFilter(e.target.value as Service | 'all')}>
            <option value="all">كل الأقسام</option>
            {(Object.keys(services) as Service[]).map((k) => (
              <option key={k} value={k}>{services[k].label}</option>
            ))}
          </select>
        </label>
        {!shown.length && (
          <Empty
            icon="search"
            title={records.length ? 'لا زيارات في هذا القسم' : 'لم تسجَّل أي زيارة بعد'}
            action={
              records.length ? (
                <button type="button" className={`${s.btn} ${u.tall}`} onClick={() => setFilter('all')}>
                  عرض كل الأقسام
                </button>
              ) : undefined
            }
          />
        )}
        <ul className={u.history}>
          {shown.map((r) => (
            <li key={r.id}>
              <Link to={href('history', r.id)} go={() => go('history', r.id)}>
                <Ring record={r} />
                <span className={s.grow}>
                  <strong>{faultOf(r.spot, r.fault).label}</strong>
                  <small>
                    {gDate(r.date)}، {techOf(r.tech).name}
                  </small>
                  <small>{r.claim ? 'طلب ضمان مسجّل' : warrantyLeft(r) ? `بقي ${daysText(warrantyLeft(r))} من الضمان` : 'انتهى الضمان'}</small>
                </span>
                <span className={u.amount}>{sar(r.total)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/* ───────── التطبيق ───────── */
type Overlay = { kind: 'offer'; tech: Tech } | { kind: 'cancel' } | { kind: 'claim'; record: Past } | null;

export default function Usta() {
  const { page, param, go, href } = useRoute('usta', pages, 'services');
  const [draft, setDraft] = usePersisted<Draft | null>('usta:draft', null);
  const [job, setJob] = usePersisted<Job | null>('usta:job', null);
  const [records, setRecords] = usePersisted<Past[]>('usta:history', seedHistory);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [paused, setPaused] = useState(false);
  const [claimText, setClaimText] = useState('');
  const [claimError, setClaimError] = useState('');
  const [toast, show] = useToast();
  const [pending, run] = usePending();
  useTitle(`${pageTitle[page]} — أسطى`);

  // محاكاة مراحل الزيارة؛ تتوقف عند طلب الموافقة وعند انتهاء العمل
  const stage = job?.stage;
  useEffect(() => {
    if (stage === undefined || stage === 3 || stage >= 5 || paused) return;
    const timer = setTimeout(() => setJob((j) => (j && j.stage === stage ? { ...j, stage: stage + 1 } : j)), 3500);
    return () => clearTimeout(timer);
  }, [stage, paused, setJob]);

  const nav: Nav = { go, href };
  const pick = (spot: SpotId, fault: string) => {
    setDraft({ spot, fault, answers: [], day: '', time: 0, district: draft?.district ?? districts[0], phone: draft?.phone ?? '', submitted: false });
    go('request');
  };
  const close = () => setOverlay(null);
  const book = (tech: Tech) => {
    if (!draft) return;
    if (!stillBookable(draft)) return close();
    run(() => {
      setJob({ draft, tech: tech.id, price: priceFor(draft, tech), stage: 0, extra: 'pending' });
      setDraft(null);
      setPaused(false);
      close();
      go('job');
      show('تم تأكيد الحجز');
    });
  };
  const decide = (ok: boolean) => {
    setJob((j) => (j ? { ...j, extra: ok ? 'approved' : 'rejected', stage: 4 } : j));
    setPaused(false);
    show(ok ? 'وافقت على التكلفة الإضافية' : 'رُفضت الإضافة، ويستمر الإصلاح المتفق عليه');
  };
  const cancel = () => {
    if (!job) return;
    setDraft(job.draft);
    setJob(null);
    close();
    go('offers');
    show('أُلغي الحجز ويمكنك اختيار عرض آخر');
  };
  const finish = (rating: number) => {
    if (!job) return;
    const tech = techOf(job.tech);
    const extra = services[spots[job.draft.spot].service].extra;
    const approved = job.extra === 'approved';
    const record: Past = {
      id: `h-${uid()}`,
      spot: job.draft.spot,
      fault: job.draft.fault,
      tech: tech.id,
      date: t0,
      total: job.price + (approved ? extra.amount : 0),
      warranty: tech.warranty,
      extra: approved ? extra.label : undefined,
      rating,
    };
    setRecords((all) => [record, ...all]);
    setJob(null);
    go('history', record.id);
    show('حُفظت الزيارة وبدأ الضمان');
  };
  const sendClaim = (ev: FormEvent, record: Past) => {
    ev.preventDefault();
    const note = claimText.trim();
    if (note.length < 10) return setClaimError('صف المشكلة بعشرة أحرف على الأقل.');
    run(() => {
      setRecords((all) => all.map((r) => (r.id === record.id ? { ...r, claim: { note, at: t0 } } : r)));
      close();
      show('سُجّل طلب الضمان');
    });
  };

  const tabs = (
    <TabBar<Page>
      current={page}
      href={(p) => href(p)}
      go={(p) => go(p)}
      items={[
        { id: 'services', label: 'الخدمات', icon: 'home' },
        { id: 'request', label: 'الطلب', icon: 'wrench' },
        { id: 'offers', label: 'العروض', icon: 'tag', count: draft?.submitted ? techs.length : 0 },
        { id: 'job', label: 'الزيارة', icon: 'truck', count: job && (job.stage === 3 || job.stage === 5) ? 1 : 0 },
        { id: 'history', label: 'السجل', icon: 'shield' },
      ]}
    />
  );

  return (
    <PhoneStage
      className={u.theme}
      scrollKey={`${page}/${param}`}
      tabs={tabs}
      aside={
        <div className={u.brand}>
          <div className={u.plate}>
            <strong>أسطى</strong>
            <span lang="en" dir="ltr">Usta</span>
          </div>
          <p>صيانة البيت من العطل إلى الضمان: تحدد المكان، ترى السعر يضيق مع كل إجابة، وتختار الأسطى بنفسك.</p>
          <ul>
            <li><Icon name="home" /> رسم للبيت تختار منه العطل</li>
            <li><Icon name="tag" /> عروض تقارنها قبل الحجز</li>
            <li><Icon name="shield" /> ضمان بعدّاد لكل زيارة</li>
          </ul>
          <small>نموذج واجهة ببيانات تجريبية.</small>
        </div>
      }
      overlay={
        <>
          {overlay?.kind === 'offer' && draft && (
            <Sheet title="تأكيد الحجز" onClose={() => !pending && close()}>
              <div className={s.stack}>
                <p>
                  {overlay.tech.name}، {gDate(draft.day)} الساعة {timeLabel(draft.time)}، {draft.district}.
                </p>
                <p>
                  السعر <strong>{sar(priceFor(draft, overlay.tech))}</strong> شامل الضريبة، ويُدفع بعد إنجاز العمل.
                </p>
                <button type="button" className={`${s.btnPrimary} ${u.cta}`} disabled={pending} onClick={() => book(overlay.tech)}>
                  {pending ? 'نؤكد الحجز...' : 'تأكيد الحجز'}
                </button>
              </div>
            </Sheet>
          )}
          {overlay?.kind === 'cancel' && job && job.stage < 2 && (
            <Sheet title="إلغاء الحجز؟" onClose={close}>
              <div className={s.stack}>
                <p>سيُلغى موعد {techOf(job.tech).name}، وتبقى تفاصيل طلبك لاختيار عرض آخر.</p>
                <div className={u.pair}>
                  <button type="button" className={`${s.btnDanger} ${u.tall}`} onClick={cancel}>
                    نعم، ألغِ الحجز
                  </button>
                  <button type="button" className={`${s.btn} ${u.tall}`} onClick={close}>
                    إبقاء الموعد
                  </button>
                </div>
              </div>
            </Sheet>
          )}
          {overlay?.kind === 'claim' && (
            <Sheet title="طلب إصلاح ضمن الضمان" onClose={() => !pending && close()}>
              <form className={s.stack} onSubmit={(e) => sendClaim(e, overlay.record)} noValidate>
                <label className={s.field}>
                  <span>ما الذي عاد للظهور؟</span>
                  <textarea
                    className={s.input}
                    rows={4}
                    value={claimText}
                    aria-invalid={!!claimError}
                    aria-describedby={claimError ? 'usta-claim-error' : undefined}
                    onChange={(e) => {
                      setClaimText(e.target.value);
                      setClaimError('');
                    }}
                  />
                </label>
                {claimError && <p className={u.error} id="usta-claim-error" role="alert">{claimError}</p>}
                <button type="submit" className={`${s.btnPrimary} ${u.cta}`} disabled={pending}>
                  {pending ? 'نرسل الطلب...' : 'إرسال طلب الضمان'}
                </button>
              </form>
            </Sheet>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <div className={u.page}>
        {page === 'services' && <Services {...nav} param={param} job={job} onPick={pick} />}
        {page === 'request' && <Request {...nav} draft={draft} setDraft={setDraft} busy={!!job} />}
        {page === 'offers' && <Offers {...nav} draft={draft} busy={!!job} onChoose={(tech) => setOverlay({ kind: 'offer', tech })} />}
        {page === 'job' && (
          <JobView {...nav} job={job} paused={paused} onPause={() => setPaused((p) => !p)} onDecide={decide} onCancel={() => setOverlay({ kind: 'cancel' })} onFinish={finish} />
        )}
        {page === 'history' && (
          <History
            {...nav}
            param={param}
            records={records}
            onClaim={(record) => {
              setClaimText('');
              setClaimError('');
              setOverlay({ kind: 'claim', record });
            }}
            onWithdraw={(record) => {
              setRecords((all) => all.map((r) => (r.id === record.id ? { ...r, claim: undefined } : r)));
              show('سُحب طلب الضمان');
            }}
          />
        )}
      </div>
    </PhoneStage>
  );
}
