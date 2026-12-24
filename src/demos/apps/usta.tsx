import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { arCount, PhoneStage, Sheet, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import u from './usta.module.css';

/* ───────── seed data ───────── */
type Service = 'plumb' | 'elec' | 'ac' | 'appl';
type SpotId = 'sink' | 'bathroom' | 'ac' | 'panel' | 'washer';
type Extra = { label: string; reason: string; amount: number };
type Fault = { id: string; label: string; min: number; max: number; extra?: Extra };
type Question = { text: string; options: { label: string; weight: number }[] };

const services: Record<Service, { label: string; questions: Question[] }> = {
  plumb: {
    label: 'السباكة',
    questions: [
      { text: 'منذ متى ظهرت المشكلة؟', options: [{ label: 'اليوم', weight: 0.2 }, { label: 'منذ أيام', weight: 0.5 }, { label: 'منذ أسابيع', weight: 0.9 }] },
      { text: 'هل يصل الماء إلى الأرض أو الخزائن؟', options: [{ label: 'لا', weight: 0 }, { label: 'قليلاً', weight: 0.5 }, { label: 'نعم، بوضوح', weight: 1 }] },
      { text: 'هل محبس الماء القريب يعمل؟', options: [{ label: 'يغلق الماء', weight: 0.1 }, { label: 'لا يغلق', weight: 0.9 }, { label: 'لا أعرف', weight: 0.5 }] },
    ],
  },
  elec: {
    label: 'الكهرباء',
    questions: [
      { text: 'ما الذي يحدث بالضبط؟', options: [{ label: 'يفصل القاطع', weight: 0.4 }, { label: 'شرر أو رائحة', weight: 1 }, { label: 'لا تصل الكهرباء', weight: 0.6 }] },
      { text: 'كم غرفة تأثرت؟', options: [{ label: 'غرفة واحدة', weight: 0.1 }, { label: 'عدة غرف', weight: 0.6 }, { label: 'البيت كله', weight: 1 }] },
      { text: 'ما عمر التمديدات تقريباً؟', options: [{ label: 'أقل من 5 سنوات', weight: 0.1 }, { label: 'من 5 إلى 15', weight: 0.5 }, { label: 'أكثر من 15', weight: 0.9 }] },
    ],
  },
  ac: {
    label: 'التكييف',
    questions: [
      { text: 'هل يخرج هواء من المكيف؟', options: [{ label: 'نعم وبارد قليلاً', weight: 0.2 }, { label: 'هواء غير بارد', weight: 0.7 }, { label: 'لا يعمل', weight: 1 }] },
      { text: 'متى آخر تنظيف للفلاتر؟', options: [{ label: 'هذا الشهر', weight: 0.6 }, { label: 'قبل أشهر', weight: 0.4 }, { label: 'لا أذكر', weight: 0.3 }] },
      { text: 'هل تسمع صوتاً غير معتاد؟', options: [{ label: 'لا', weight: 0.1 }, { label: 'طنين', weight: 0.6 }, { label: 'طقطقة قوية', weight: 1 }] },
    ],
  },
  appl: {
    label: 'الأجهزة المنزلية',
    questions: [
      { text: 'ما عمر الجهاز؟', options: [{ label: 'أقل من سنتين', weight: 0.2 }, { label: 'من 2 إلى 6', weight: 0.5 }, { label: 'أكثر من 6', weight: 0.9 }] },
      { text: 'هل يظهر رمز خطأ على الشاشة؟', options: [{ label: 'لا يظهر', weight: 0.4 }, { label: 'يظهر رمز', weight: 0.6 }, { label: 'الشاشة مطفأة', weight: 1 }] },
      { text: 'هل توقّف الجهاز تماماً؟', options: [{ label: 'يعمل أحياناً', weight: 0.3 }, { label: 'يعمل بشكل ناقص', weight: 0.5 }, { label: 'متوقف', weight: 0.9 }] },
    ],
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
      { id: 'ac-weak', label: 'تبريد ضعيف', min: 120, max: 420, extra: { label: 'تعبئة غاز التبريد', reason: 'ضغط الغاز أقل من المطلوب، والتنظيف وحده لا يكفي.', amount: 180 } },
      { id: 'ac-drip', label: 'ينقّط ماء داخل الغرفة', min: 90, max: 260 },
      { id: 'ac-dead', label: 'لا يعمل نهائياً', min: 150, max: 600, extra: { label: 'تغيير مكثف التشغيل', reason: 'المكثف منتفخ ولا يقلع الضاغط بدونه.', amount: 160 } },
    ],
  },
  bathroom: {
    label: 'الحمّام',
    room: 'الحمّام',
    service: 'plumb',
    x: 27,
    y: 45,
    faults: [
      { id: 'bt-flush', label: 'سيفون لا يتوقف', min: 80, max: 240, extra: { label: 'تغيير عوّامة السيفون', reason: 'العوّامة مكسورة ولا تقفل الماء.', amount: 45 } },
      { id: 'bt-clog', label: 'انسداد في التصريف', min: 100, max: 320 },
      { id: 'bt-heater', label: 'السخّان لا يسخّن', min: 130, max: 450, extra: { label: 'تغيير عنصر التسخين', reason: 'العنصر محترق من الترسبات.', amount: 130 } },
    ],
  },
  sink: {
    label: 'حوض المطبخ',
    room: 'المطبخ',
    service: 'plumb',
    x: 19,
    y: 72,
    faults: [
      { id: 'sk-leak', label: 'تسريب تحت الحوض', min: 70, max: 290, extra: { label: 'استبدال محبس تالف', reason: 'المحبس أسفل الوصلة متكلّس ولا يغلق، وتركه يعيد التسريب.', amount: 85 } },
      { id: 'sk-clog', label: 'تصريف بطيء أو مسدود', min: 90, max: 250 },
      { id: 'sk-tap', label: 'خلاط ينقّط', min: 60, max: 200, extra: { label: 'تغيير قلب الخلاط', reason: 'القلب متآكل والجلدة وحدها لا توقف التنقيط.', amount: 60 } },
    ],
  },
  washer: {
    label: 'الغسالة',
    room: 'غرفة الغسيل',
    service: 'appl',
    x: 52,
    y: 87,
    faults: [
      { id: 'ws-drain', label: 'لا تصرّف الماء', min: 110, max: 390, extra: { label: 'تغيير مضخة التصريف', reason: 'المضخة تحتك ولا تسحب الماء بالكامل.', amount: 160 } },
      { id: 'ws-spin', label: 'لا تعصر', min: 130, max: 460, extra: { label: 'تغيير سير المحرك', reason: 'السير مقطوع جزئياً.', amount: 90 } },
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
      { id: 'pn-trip', label: 'القاطع يفصل باستمرار', min: 100, max: 380, extra: { label: 'تغيير قاطع فرعي', reason: 'القاطع يفصل على حمل أقل من سعته.', amount: 70 } },
      { id: 'pn-spark', label: 'رائحة احتراق أو شرر', min: 150, max: 520, extra: { label: 'تغيير قاطع رئيسي', reason: 'القاطع الرئيسي محترق من الداخل، واستمرار استخدامه غير آمن.', amount: 140 } },
      { id: 'pn-socket', label: 'أفياش بلا كهرباء', min: 70, max: 230 },
    ],
  },
};
const spotIds = Object.keys(spots) as SpotId[];

// rating 0 marks a technician who is still new on the service
const techs: { id: string; name: string; rating: number; visits: number; eta: number; warranty: number; frac: number; note: string; services: Service[] }[] = [
  { id: 't1', name: 'أبو فهد (مؤسسة فهد الدوسري للصيانة)', rating: 4.8, visits: 613, eta: 55, warranty: 90, frac: 0.72, note: 'معه محبس وليّ وسيفون', services: ['plumb', 'appl'] },
  { id: 't2', name: 'ماجد العتيبي', rating: 4.6, visits: 348, eta: 25, warranty: 45, frac: 0.55, note: 'يخلّص مشوار في الملقا الساعة 4', services: ['elec', 'ac'] },
  { id: 't3', name: 'مؤسسة ركن النخلة للتشغيل والصيانة', rating: 3.9, visits: 1207, eta: 95, warranty: 30, frac: 0.18, note: 'فنيّين وسلم، كشف 50 ر.س يُخصم', services: ['plumb', 'elec', 'ac', 'appl'] },
  { id: 't4', name: 'محمد إقبال', rating: 0, visits: 17, eta: 40, warranty: 14, frac: 0.4, note: 'بدون ضمان على قطع العميل', services: ['plumb', 'elec'] },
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
  /** Free text for the "other fault" choice. */
  other?: string;
  address?: string;
  /** The chosen slot passed before booking. */
  stale?: boolean;
}
interface Job {
  ref: string;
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
  extraAmount?: number;
  rating: number;
  claim?: { note: string; at: string };
  ref: string;
  techName?: string;
  title?: string;
  sample?: boolean;
}

// local calendar date: toISOString alone is UTC and lags after midnight in Riyadh
const localIso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const t0 = localIso(new Date());
const seedHistory: Past[] = [
  { id: 'h-2041', ref: 'UST-26-00417', spot: 'ac', fault: 'ac-drip', tech: 't2', date: addDays(t0, -9), total: 345, warranty: 45, rating: 4, claim: { note: 'رجع التنقيط من الجهة اليمنى للمكيف', at: addDays(t0, -2) }, sample: true },
  { id: 'h-2029', ref: 'UST-26-00403', spot: 'washer', fault: 'ws-drain', tech: 't1', date: addDays(t0, -23), total: 412, warranty: 90, rating: 4, sample: true },
  { id: 'h-2017', ref: 'UST-26-00388', spot: 'sink', fault: 'sk-tap', tech: 't1', date: addDays(t0, -38), total: 95, warranty: 42, rating: 5, sample: true },
  { id: 'h-1986', ref: 'UST-26-00341', spot: 'bathroom', fault: 'bt-flush', tech: 't3', date: addDays(t0, -74), total: 172.5, warranty: 30, rating: 0, sample: true },
  { id: 'h-1902', ref: 'UST-26-00269', spot: 'ac', fault: 'ac-dead', tech: 't3', date: addDays(t0, -131), total: 1284.5, warranty: 180, extra: 'تغيير ضاغط المكيف', extraAmount: 950, rating: 5, sample: true },
  { id: 'h-1544', ref: 'UST-25-01932', spot: 'panel', fault: 'pn-trip', tech: 't2', date: addDays(t0, -402), total: 210, warranty: 45, rating: 4, sample: true },
];

// every place also accepts a fault described in the visitor's own words
for (const [id, spot] of Object.entries(spots)) {
  spot.faults.push({ id: `${id}-other`, label: 'عطل آخر', min: Math.min(...spot.faults.map((f) => f.min)), max: Math.max(...spot.faults.map((f) => f.max)) });
}

const faultOf = (spot: SpotId, id: string) => spots[spot].faults.find((f) => f.id === id) ?? spots[spot].faults[0];
const techOf = (id: string) => techs.find((t) => t.id === id) ?? techs[0];
const faultLabel = (d: Draft) => d.other?.trim() || faultOf(d.spot, d.fault).label;
const titleOf = (r: Past) => r.title ?? faultOf(r.spot, r.fault).label;
const techName = (r: Past) => r.techName ?? techOf(r.tech).name;
const offersFor = (d: Draft) => techs.filter((t) => t.services.includes(spots[d.spot].service));
/** Halalas only when the amount has them. */
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const vatOf = (total: number) => (total * 15) / 115;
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
  return Math.round(e.lo + tech.frac * (e.hi - e.lo));
};
const slotOpen = (day: number, time: number) => {
  const now = new Date();
  return day > 0 || time > now.getHours() * 60 + now.getMinutes();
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

/** Plain-text request, ready to paste into a chat with any technician. */
function orderText(d: Draft, ref?: string) {
  const e = estimate(d);
  const { questions } = services[spots[d.spot].service];
  return [
    ref ? `طلب صيانة ${ref}` : 'طلب صيانة',
    `العطل: ${faultLabel(d)}، ${spots[d.spot].label}`,
    ...questions.flatMap((q, i) => (q.options[d.answers[i]] ? [`${q.text} ${q.options[d.answers[i]].label}`] : [])),
    `السعر المتوقع: من ${e.lo} إلى ${e.hi} ر.س شامل الضريبة`,
    d.day && d.time ? `الموعد: ${gDate(d.day)} الساعة ${timeLabel(d.time)}` : '',
    `الحي: ${d.district}`,
    d.address?.trim() ? `وصف العنوان: ${d.address.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function downloadCsv(rows: Past[]) {
  // a leading =, +, - or @ would run as a formula in spreadsheet apps
  const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = [
    ['المرجع', 'التاريخ', 'العطل', 'الفني', 'الإجمالي', 'الضريبة', 'نهاية الضمان'],
    ...rows.map((r) => [r.ref, r.date, titleOf(r), techName(r), r.total.toFixed(2), vatOf(r.total).toFixed(2), r.warranty ? addDays(r.date, r.warranty) : '']),
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'usta-visits.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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

function Sign({ title, sub, back }: { title: string; sub?: string; back?: ReactNode }) {
  return (
    <header className={u.sign}>
      <h1>{title}</h1>
      {back}
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={u.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/** Perforated end of a job card. Without a completion date it stays blank. */
function Stub({ no, date, days = 0 }: { no?: string; date?: string; days?: number }) {
  const left = date ? Math.max(0, days - daysBetween(date, t0)) : 0;
  return (
    <div className={u.stub} data-state={!date ? 'blank' : left ? 'active' : 'expired'}>
      {date ? (
        <dl>
          <div>
            <dt>رقم الأمر</dt>
            <dd className={u.stubNo} dir="ltr">{no}</dd>
          </div>
          <div>
            <dt>ينتهي الضمان</dt>
            <dd>{days ? gDate(addDays(date, days), { day: 'numeric', month: 'short', year: 'numeric' }) : 'بدون ضمان'}</dd>
          </div>
          <div>
            <dt>الأيام الباقية</dt>
            <dd>{left ? left : days ? 'منتهٍ' : 'لا يوجد'}</dd>
          </div>
        </dl>
      ) : (
        <p>قسيمة الضمان: يُعبأ بعد الإنجاز</p>
      )}
    </div>
  );
}

function NotFound({ go, href, to }: Nav & { to: Page }) {
  return (
    <>
      <Sign title="صفحة غير موجودة" />
      <Blank
        title="الرابط قديم"
        action={
          <Link to={href(to)} go={() => go(to)} className={u.btnPrimary}>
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
      <Sign title="وش الخربان؟" />
      {job && (
        <Link to={href('job')} go={() => go('job')} className={u.banner}>
          <span>
            <strong>لديك زيارة جارية</strong>
            {spots[job.draft.spot].label}، مع {techOf(job.tech).name}
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      <div className={u.split}>
        <div className={u.house}>
          <House />
          {spotIds.map((id) => (
            <Link key={id} to={href('services', id)} go={() => go('services', id)} current={active === id} className={u.spot} style={{ '--x': `${spots[id].x}%`, '--y': `${spots[id].y}%` } as CSSProperties}>
              <span dir="rtl">{spots[id].label}</span>
            </Link>
          ))}
        </div>

        {active ? (
          <section aria-labelledby="usta-faults">
            <div className={u.spread}>
              <h2 id="usta-faults">أعطال {spots[active].label}</h2>
              <Link to={href('services')} go={() => go('services')} className={u.textLink}>
                كل الأماكن
              </Link>
            </div>
            <div className={u.tableWrap}>
              <table className={u.table}>
                <thead>
                  <tr>
                    <th scope="col">العطل</th>
                    <th scope="col">السعر، ر.س</th>
                  </tr>
                </thead>
                <tbody>
                  {spots[active].faults.map((f) => (
                    <tr key={f.id}>
                      <th scope="row">
                        <button type="button" className={u.rowBtn} onClick={() => onPick(active, f.id)}>
                          {f.label}
                        </button>
                      </th>
                      <td className={u.money}>من {f.min} إلى {f.max}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section aria-label="الأماكن والأسعار">
            <div className={u.tableWrap}>
              <table className={u.table}>
                <thead>
                  <tr>
                    <th scope="col">المكان</th>
                    <th scope="col">الغرفة</th>
                    <th scope="col">السعر، ر.س</th>
                  </tr>
                </thead>
                <tbody>
                  {spotIds.map((id) => (
                    <tr key={id}>
                      <th scope="row">
                        <Link to={href('services', id)} go={() => go('services', id)}>
                          {spots[id].label}
                        </Link>
                        <small>{services[spots[id].service].label}</small>
                      </th>
                      <td>{spots[id].room}</td>
                      <td className={u.money}>
                        {Math.min(...spots[id].faults.map((f) => f.min))} إلى {Math.max(...spots[id].faults.map((f) => f.max))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

/* ───────── تفاصيل الطلب ───────── */
function Range({ draft }: { draft: Draft }) {
  const e = estimate(draft);
  const span = e.max - e.min || 1;
  return (
    <div className={u.estimate}>
      <div className={u.spread}>
        <span>التقدير شامل الضريبة</span>
        <strong aria-live="polite">
          <span className={u.num}>{e.lo}</span> إلى {sar(e.hi)}
        </strong>
      </div>
      <div className={u.track} role="img" aria-label={`المدى المتوقع من ${e.lo} إلى ${e.hi} ريال، ضمن ${e.min} إلى ${e.max}`}>
        <i style={{ insetInlineStart: `${((e.lo - e.min) / span) * 100}%`, inlineSize: `${((e.hi - e.lo) / span) * 100}%` }} />
      </div>
    </div>
  );
}

function Request({ go, href, draft, setDraft, busy, onCopy }: Nav & { draft: Draft | null; setDraft: (d: Draft) => void; busy: boolean; onCopy: (text: string) => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  if (!draft)
    return (
      <>
        <Sign title="تفاصيل الطلب" />
        <Blank
          title="لم تختر عطلاً بعد"
          action={
            <Link to={href('services')} go={() => go('services')} className={u.btnPrimary}>
              اختر العطل
            </Link>
          }
        />
      </>
    );
  const spot = spots[draft.spot];
  const { questions } = services[spot.service];
  const patch = (p: Partial<Draft>) => {
    setDraft({ ...draft, ...p, submitted: false, stale: p.day || p.time ? false : draft.stale });
    setErrors({});
  };
  const dayIndex = draft.day ? daysBetween(t0, draft.day) : -1;
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const next: Record<string, string> = {};
    if (draft.fault.endsWith('-other') && (draft.other?.trim().length ?? 0) < 5) next.other = 'صف العطل بخمسة أحرف على الأقل.';
    if (questions.some((q, i) => !q.options[draft.answers[i]])) next.answers = 'أجب عن الأسئلة الثلاثة.';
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
      <Sign title={faultOf(draft.spot, draft.fault).label} />
      <Range draft={draft} />
      <form className={u.block} onSubmit={submit} noValidate>
        {draft.stale && <p className={u.error} role="alert">فات الموعد، اختر وقتاً جديداً</p>}
        {draft.fault.endsWith('-other') && (
          <label className={u.field}>
            <span>وصف العطل</span>
            <textarea className={u.input} rows={2} maxLength={120} value={draft.other ?? ''} aria-invalid={!!errors.other} onChange={(e) => patch({ other: e.target.value })} />
          </label>
        )}
        {errors.other && <p className={u.error} role="alert">{errors.other}</p>}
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
                    {timeLabel(t)}
                    {!open && <small>غير متاح</small>}
                  </button>
                );
              })}
            </div>
          )}
          {errors.slot && <p className={u.error} role="alert">{errors.slot}</p>}
        </fieldset>

        <label className={u.field}>
          <span>الحي</span>
          <select className={u.input} value={draft.district} onChange={(e) => patch({ district: e.target.value })}>
            {districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className={u.field}>
          <span>وصف العنوان (اختياري)</span>
          <input className={u.input} maxLength={120} placeholder="رقم العمارة، الدور، علامة قريبة" value={draft.address ?? ''} onChange={(e) => patch({ address: e.target.value })} />
        </label>
        <label className={u.field}>
          <span>رقم الجوال</span>
          <input
            className={u.input}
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
        <button type="submit" className={`${u.btnPrimary} ${u.cta}`} disabled={pending}>
          {pending ? 'جاري الإرسال' : 'اطلب العروض'}
        </button>
        <button type="button" className={u.linkBtn} onClick={() => onCopy(orderText(draft))}>
          انسخ الطلب لواتساب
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
        <Sign title="عروض الأسطوات" />
        <Blank
          title="لا توجد عروض الآن"
          hint={!draft ? 'اختر العطل أولاً.' : draft.stale ? 'فات الموعد، اختر وقتاً جديداً' : 'أكمل الأسئلة والموعد ثم اطلب العروض.'}
          action={
            <Link to={href(to)} go={() => go(to)} className={u.btnPrimary}>
              {draft ? 'أكمل الطلب' : 'اختر العطل'}
            </Link>
          }
        />
      </>
    );
  }
  const list = offersFor(draft).sort((a, b) => (sort === 'price' ? priceFor(draft, a) - priceFor(draft, b) : sort === 'rating' ? b.rating - a.rating : a.eta - b.eta));
  const head = (id: Sort, label: string) => (
    <th scope="col" aria-sort={sort === id ? (id === 'rating' ? 'descending' : 'ascending') : undefined}>
      <button type="button" className={u.sortHead} onClick={() => setSort(id)}>
        {label}
      </button>
    </th>
  );
  return (
    <>
      <Sign title="عروض الأسطوات" sub={`${faultLabel(draft)}، ${gDate(draft.day)} الساعة ${timeLabel(draft.time)}`} />
      <div className={u.block}>
        <div className={u.sorts} role="group" aria-label="ترتيب العروض">
          {sorts.map((o) => (
            <button key={o.id} type="button" aria-pressed={sort === o.id} onClick={() => setSort(o.id)}>
              {o.label}
            </button>
          ))}
        </div>
        {busy && <p className={u.hint}>أنهِ الزيارة الجارية أولاً ليتاح الاختيار.</p>}
        <div className={u.tableWrap}>
          <table className={`${u.table} ${u.wide}`}>
            <thead>
              <tr>
                <th scope="col">الفني</th>
                {head('price', 'السعر')}
                {head('rating', 'التقييم')}
                {head('eta', 'الوصول')}
                <th scope="col">الضمان</th>
                <th scope="col" aria-label="الحجز" />
              </tr>
            </thead>
            <tbody>
              {list.map((t) => (
                <tr key={t.id}>
                  <th scope="row">
                    <strong>{t.name}</strong>
                    <small>{t.note}</small>
                  </th>
                  <td className={u.money}>{sar(priceFor(draft, t))}</td>
                  <td data-label="التقييم">
                    {t.rating || 'جديد'}
                    <small>{t.visits.toLocaleString('en-US')} زيارة</small>
                  </td>
                  <td data-label="الوصول">{t.eta} د</td>
                  <td data-label="الضمان">{daysText(t.warranty)}</td>
                  <td className={u.end}>
                    <button type="button" className={u.btnPrimary} disabled={busy} aria-label={`اختيار ${t.name}`} onClick={() => onChoose(t)}>
                      اختيار
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
  onAdvance,
  onCopy,
  onDecide,
  onCancel,
  onFinish,
}: Nav & { job: Job | null; onAdvance: () => void; onCopy: (text: string) => void; onDecide: (ok: boolean) => void; onCancel: () => void; onFinish: (rating: number) => void }) {
  const [rating, setRating] = useState(0);
  const [pending, run] = usePending();
  if (!job)
    return (
      <>
        <Sign title="متابعة الزيارة" />
        <Blank
          title="لا توجد زيارة جارية"
          action={
            <span className={u.row}>
              <Link to={href('services')} go={() => go('services')} className={u.btnPrimary}>
                اطلب فنياً
              </Link>
              <Link to={href('history')} go={() => go('history')} className={u.btn}>
                الزيارات السابقة
              </Link>
            </span>
          }
        />
      </>
    );
  const tech = techOf(job.tech);
  const extra = faultOf(job.draft.spot, job.draft.fault).extra;
  const approved = job.extra === 'approved' ? extra : undefined;
  const total = job.price + (approved?.amount ?? 0);
  const moving = job.stage !== 3 && job.stage < 5;
  const steps = stageNames.map((name, i) => ({ name, i })).filter((step) => extra || step.i !== 3);
  return (
    <>
      <Sign title={stageNames[job.stage]} sub={`${tech.name}، ${job.draft.district}`} />
      <div className={u.block}>
        <div className={u.spread}>
          <p className={u.hint}>
            <span className={u.num} dir="ltr">{job.ref}</span>، {faultLabel(job.draft)}، {gDate(job.draft.day)} الساعة {timeLabel(job.draft.time)}
          </p>
          {moving && (
            <button type="button" className={u.linkBtn} onClick={onAdvance}>
              حدّث الحالة
            </button>
          )}
        </div>
        <button type="button" className={u.linkBtn} onClick={() => onCopy(orderText(job.draft, job.ref))}>
          انسخ الطلب لواتساب
        </button>

        <ol className={u.stages}>
          {steps.map(({ name, i }, n) => (
            <li key={name} data-state={i < job.stage || job.stage === 5 ? 'done' : i === job.stage ? 'now' : 'next'} aria-current={i === job.stage ? 'step' : undefined}>
              <span className={u.num}>{n + 1}</span>
              <p>
                {i === 3 && job.stage > 3 ? (job.extra === 'approved' ? 'وافقت على التكلفة الإضافية' : 'رفضت التكلفة الإضافية') : name}
                {i === 1 && job.stage === 1 && <small>يصل خلال {tech.eta} دقيقة تقريباً</small>}
              </p>
            </li>
          ))}
        </ol>

        {job.stage === 3 && extra && (
          <section className={u.approval} role="alert">
            <h2>تكلفة إضافية تحتاج موافقتك</h2>
            <p>{extra.reason}</p>
            <dl className={u.invoice}>
              <div>
                <dt>{faultLabel(job.draft)}</dt>
                <dd>{sar(job.price)}</dd>
              </div>
              <div>
                <dt>{extra.label}</dt>
                <dd>{sar(extra.amount)}</dd>
              </div>
              <div className={u.total}>
                <dt>الإجمالي الجديد</dt>
                <dd>{sar(job.price + extra.amount)}</dd>
              </div>
            </dl>
            <p className={u.hint}>لن يُنفَّذ أي شيء إضافي قبل قرارك.</p>
            <div className={u.pair}>
              <button type="button" className={`${u.btnPrimary} ${u.cta}`} onClick={() => onDecide(true)}>
                وافق
              </button>
              <button type="button" className={u.btn} onClick={() => onDecide(false)}>
                ارفض
              </button>
            </div>
          </section>
        )}

        {job.stage === 5 ? (
          <>
            <dl className={u.invoice}>
              <div>
                <dt>المرجع</dt>
                <dd dir="ltr">{job.ref}</dd>
              </div>
              <div>
                <dt>{faultLabel(job.draft)}</dt>
                <dd>{sar(job.price, 2)}</dd>
              </div>
              {approved && (
                <div>
                  <dt>{approved.label}</dt>
                  <dd>{sar(approved.amount, 2)}</dd>
                </div>
              )}
              <div>
                <dt>منها ضريبة القيمة المضافة 15%</dt>
                <dd>{sar(vatOf(total), 2)}</dd>
              </div>
              <div className={u.total}>
                <dt>الإجمالي</dt>
                <dd>{sar(total, 2)}</dd>
              </div>
            </dl>
            <Stub no={job.ref} date={t0} days={tech.warranty} />
            <div className={u.stars} role="group" aria-label="تقييمك للأسطى">
              <span>قيّم الأسطى</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={n <= rating} aria-label={`${n} من 5`} onClick={() => setRating(n)}>
                  <Icon name="star" size={24} />
                </button>
              ))}
            </div>
            <button type="button" className={`${u.btnPrimary} ${u.cta}`} disabled={pending} onClick={() => run(() => onFinish(rating))}>
              {pending ? 'جاري الحفظ' : 'احفظ الضمان'}
            </button>
          </>
        ) : (
          <>
            <p className={u.hint}>{job.stage === 0 ? 'الإلغاء مجاني قبل تحرك الفني' : 'تحرك الفني: الإلغاء الآن برسوم كشف 50 ر.س'}</p>
            <button type="button" className={u.btnDanger} onClick={onCancel}>
              ألغِ الحجز
            </button>
          </>
        )}
      </div>
    </>
  );
}

/* ───────── السجل والضمان ───────── */
const warrantyLeft = (p: Past) => Math.max(0, p.warranty - daysBetween(p.date, t0));
const daysText = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');

function History({
  go,
  href,
  param,
  records,
  onClaim,
  onWithdraw,
  onCopy,
  onAdd,
  onDelete,
  undo,
  onUndo,
}: Nav & {
  param: string;
  records: Past[];
  onClaim: (p: Past) => void;
  onWithdraw: (p: Past) => void;
  onCopy: (text: string) => void;
  onAdd: () => void;
  onDelete: (p: Past) => void;
  undo: string;
  onUndo: () => void;
}) {
  const [filter, setFilter] = useState<Service | 'all'>('all');
  const undoBar = undo && (
    <div className={u.undo} role="status">
      <span>{undo}</span>
      <button type="button" className={u.linkBtn} onClick={onUndo}>
        تراجع
      </button>
    </div>
  );
  if (param) {
    const record = records.find((r) => r.id === param);
    if (!record) return <NotFound go={go} href={href} to="history" />;
    const left = warrantyLeft(record);
    return (
      <>
        <Sign
          title={titleOf(record)}
          sub={`${spots[record.spot].label}، ${gDate(record.date, { day: 'numeric', month: 'long', year: 'numeric' })}`}
          back={
            <Link to={href('history')} go={() => go('history')} className={u.back}>
              <Icon name="arrowR" />
              السجل
            </Link>
          }
        />
        <div className={u.block}>
          {undoBar}
          {record.claim ? (
            <div className={u.claimed}>
              <strong>طلب ضمان مسجّل بتاريخ {gDate(record.claim.at)}</strong>
              <p>{record.claim.note}</p>
              <button type="button" className={u.btn} onClick={() => onWithdraw(record)}>
                اسحب المطالبة
              </button>
              <button type="button" className={u.linkBtn} onClick={() => onCopy([`مطالبة ضمان ${record.ref}`, `العطل: ${titleOf(record)}`, `تاريخ الزيارة: ${gDate(record.date)}`, `الضمان حتى: ${gDate(addDays(record.date, record.warranty))}`, record.claim?.note].join('\n'))}>
                انسخ نص المطالبة
              </button>
            </div>
          ) : (
            <button type="button" className={`${u.btnPrimary} ${u.cta}`} disabled={!left} onClick={() => onClaim(record)}>
              {left ? 'اطلب إصلاح بالضمان' : 'لا مطالبة بدون ضمان ساري'}
            </button>
          )}
          <dl className={u.invoice}>
            <div>
              <dt>المرجع</dt>
              <dd dir="ltr">{record.ref}</dd>
            </div>
            <div>
              <dt>الأسطى</dt>
              <dd>{techName(record)}</dd>
            </div>
            <div>
              <dt>{titleOf(record)}</dt>
              <dd>{sar(record.total - (record.extraAmount ?? 0), 2)}</dd>
            </div>
            {record.extra && (
              <div>
                <dt>{record.extra}</dt>
                <dd>{sar(record.extraAmount ?? 0, 2)}</dd>
              </div>
            )}
            <div>
              <dt>منها ضريبة 15%</dt>
              <dd>{sar(vatOf(record.total), 2)}</dd>
            </div>
            <div>
              <dt>تقييمك</dt>
              <dd>{record.rating ? `${record.rating} من 5` : 'بدون تقييم'}</dd>
            </div>
            <div className={u.total}>
              <dt>المدفوع</dt>
              <dd>{sar(record.total, 2)}</dd>
            </div>
          </dl>
          <Stub no={record.ref} date={record.date} days={record.warranty} />
          <div className={u.tools}>
            <button type="button" className={u.linkBtn} onClick={() => window.print()}>
              طباعة
            </button>
            <button type="button" className={u.linkBtn} onClick={() => onDelete(record)}>
              احذف السجل
            </button>
          </div>
        </div>
      </>
    );
  }
  const shown = records.filter((r) => filter === 'all' || spots[r.spot].service === filter);
  const paid = shown.reduce((sum, r) => sum + r.total, 0);
  return (
    <>
      <Sign title="السجل والضمان" />
      <div className={u.block}>
        {undoBar}
        <div className={u.tools}>
          <label className={u.field}>
            <span>القسم</span>
            <select className={u.input} value={filter} onChange={(e) => setFilter(e.target.value as Service | 'all')}>
              <option value="all">كل الأقسام</option>
              {(Object.keys(services) as Service[]).map((k) => (
                <option key={k} value={k}>{services[k].label}</option>
              ))}
            </select>
          </label>
          <button type="button" className={u.btn} onClick={onAdd}>
            أضف زيارة
          </button>
          {shown.length > 0 && (
            <button type="button" className={u.linkBtn} onClick={() => downloadCsv(shown)}>
              تصدير CSV
            </button>
          )}
        </div>
        {!shown.length ? (
          <Blank
            title={records.length ? 'لا زيارات في هذا القسم' : 'سجّل أول فاتورة صيانة'}
            action={
              records.length ? (
                <button type="button" className={u.btn} onClick={() => setFilter('all')}>
                  اعرض كل الأقسام
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className={u.tableWrap}>
            <table className={`${u.table} ${u.wide}`}>
              <thead>
                <tr>
                  <th scope="col">العطل</th>
                  <th scope="col">الرقم</th>
                  <th scope="col">التاريخ</th>
                  <th scope="col">الفني</th>
                  <th scope="col">المدفوع</th>
                  <th scope="col">باقي الضمان</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <Link to={href('history', r.id)} go={() => go('history', r.id)}>
                        {titleOf(r)}
                      </Link>
                      {r.claim && <small>طلب ضمان مسجّل</small>}
                    </th>
                    <td>
                      <span className={u.num} dir="ltr">{r.ref}</span>
                    </td>
                    <td>{gDate(r.date, { day: 'numeric', month: 'short', year: '2-digit' })}</td>
                    <td>{techName(r)}</td>
                    <td className={u.money}>{money(r.total)}</td>
                    <td data-label="الضمان">{warrantyLeft(r) ? daysText(warrantyLeft(r)) : r.warranty ? 'منتهٍ' : 'بدون'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>
                    {arCount(shown.length, 'زيارة واحدة', 'زيارتان', 'زيارات', 'زيارة')}، {shown.filter((r) => warrantyLeft(r)).length} ضمانها ساري
                  </td>
                  <td className={u.money}>{money(paid)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

function VisitForm({ onSave }: { onSave: (r: Past) => void }) {
  const [form, setForm] = useState({ name: '', title: '', spot: 'sink' as SpotId, date: t0, amount: '', days: '30' });
  const [error, setError] = useState('');
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const amount = Number(form.amount);
    const days = Number(form.days);
    if (!form.name.trim() || !form.title.trim()) return setError('اكتب اسم الفني والعطل.');
    if (!form.date || form.date > t0) return setError('اختر تاريخ اليوم أو قبله.');
    if (!(amount > 0)) return setError('اكتب المبلغ بالريال.');
    if (!Number.isInteger(days) || days < 0 || days > 3650) return setError('مدة الضمان من 0 إلى 3650 يوم.');
    const id = uid();
    onSave({ id: `h-${id}`, ref: `UST-${form.date.slice(2, 4)}-M${id.slice(0, 4).toUpperCase()}`, spot: form.spot, fault: `${form.spot}-other`, title: form.title.trim(), tech: '', techName: form.name.trim(), date: form.date, total: amount, warranty: days, rating: 0 });
  };
  const field = (key: 'name' | 'title' | 'date' | 'amount' | 'days', label: string, type = 'text') => (
    <label className={u.field}>
      <span>{label}</span>
      <input
        className={u.input}
        type={type}
        maxLength={key === 'name' || key === 'title' ? 80 : undefined}
        inputMode={key === 'amount' || key === 'days' ? 'decimal' : undefined}
        max={key === 'date' ? t0 : undefined}
        value={form[key]}
        onChange={(e) => {
          setForm({ ...form, [key]: e.target.value });
          setError('');
        }}
      />
    </label>
  );
  return (
    <form className={u.stack} onSubmit={submit} noValidate>
      {field('name', 'اسم الفني')}
      {field('title', 'العطل')}
      <label className={u.field}>
        <span>المكان</span>
        <select className={u.input} value={form.spot} onChange={(e) => setForm({ ...form, spot: e.target.value as SpotId })}>
          {spotIds.map((id) => (
            <option key={id} value={id}>{spots[id].label}</option>
          ))}
        </select>
      </label>
      {field('date', 'التاريخ', 'date')}
      {field('amount', 'المبلغ (ر.س)')}
      {field('days', 'الضمان (يوم)')}
      {error && <p className={u.error} role="alert">{error}</p>}
      <button type="submit" className={`${u.btnPrimary} ${u.cta}`}>
        احفظ الزيارة
      </button>
    </form>
  );
}

/* ───────── التطبيق ───────── */
type Overlay = { kind: 'offer'; tech: Tech } | { kind: 'replace'; spot: SpotId; fault: string } | { kind: 'visit' } | { kind: 'cancel' } | { kind: 'claim'; record: Past } | null;

export default function Usta() {
  const { page, param, go, href } = useRoute('usta', pages, 'services');
  const [draft, setDraft] = usePersisted<Draft | null>('usta:draft2', null);
  const [job, setJob] = usePersisted<Job | null>('usta:job2', null);
  const [records, setRecords] = usePersisted<Past[]>('usta:history3', seedHistory);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [undo, setUndo] = useState<{ text: string; records: Past[] } | null>(null);
  const [claimText, setClaimText] = useState('');
  const [claimError, setClaimError] = useState('');
  const [toast, show] = useToast();
  const [pending, run] = usePending();
  useTitle(`${pageTitle[page]} | أسطى`);
  // drops the seeded history only; visits the visitor added or booked stay
  useStartBlank(() => {
    setRecords((all) => all.filter((r) => !r.sample));
    setUndo(null);
    setOverlay(null);
  });

  // محاكاة مراحل الزيارة؛ تتوقف عند طلب الموافقة وعند انتهاء العمل
  const stage = job?.stage;
  const advance = useCallback(
    () =>
      setJob((j) => {
        if (!j || j.stage !== stage || j.stage === 3 || j.stage >= 5) return j;
        // faults without a possible extra charge skip the approval step
        const next = j.stage === 2 && !faultOf(j.draft.spot, j.draft.fault).extra ? 4 : j.stage + 1;
        return { ...j, stage: next };
      }),
    [stage, setJob],
  );
  useEffect(() => {
    if (stage === undefined || stage === 3 || stage >= 5) return;
    const timer = setTimeout(advance, 6000);
    return () => clearTimeout(timer);
  }, [stage, advance]);

  useEffect(() => {
    if (draft?.submitted && !stillBookable(draft)) setDraft({ ...draft, submitted: false, stale: true, day: '', time: 0 });
  }, [draft, page, setDraft]);

  const nav: Nav = { go, href };
  const start = (spot: SpotId, fault: string) => {
    setDraft({ spot, fault, answers: [], day: '', time: 0, district: draft?.district ?? districts[0], phone: draft?.phone ?? '', address: draft?.address, submitted: false });
    setOverlay(null);
    go('request');
  };
  const pick = (spot: SpotId, fault: string) => {
    if (draft && draft.spot === spot && draft.fault === fault) return go('request');
    if (draft && (draft.answers.length || draft.day || draft.other)) return setOverlay({ kind: 'replace', spot, fault });
    start(spot, fault);
  };
  const copy = (text: string) => {
    const failed = () => show('تعذر النسخ', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => show('تم النسخ'), failed);
  };
  const change = (label: string, next: Past[]) => {
    setUndo({ text: label, records });
    setRecords(next);
  };
  const close = () => setOverlay(null);
  const nextRef = () => {
    const prefix = `UST-${t0.slice(2, 4)}-`;
    const used = records.filter((r) => r.ref.startsWith(prefix)).map((r) => Number(r.ref.slice(prefix.length)) || 0);
    return prefix + String(Math.max(417, ...used) + 1).padStart(5, '0');
  };
  const book = (tech: Tech) => {
    if (!draft) return;
    if (!stillBookable(draft)) return close();
    run(() => {
      setJob({ ref: nextRef(), draft, tech: tech.id, price: priceFor(draft, tech), stage: 0, extra: 'pending' });
      setDraft(null);
      close();
      go('job');
      show('تم تأكيد الحجز');
    });
  };
  const decide = (ok: boolean) => {
    setJob((j) => (j ? { ...j, extra: ok ? 'approved' : 'rejected', stage: 4 } : j));
    show(ok ? 'وافقت على التكلفة الإضافية' : 'رُفضت الإضافة، ويستمر الإصلاح المتفق عليه');
  };
  const cancel = () => {
    if (!job) return;
    setDraft(job.draft);
    setJob(null);
    close();
    go('offers');
    show('أُلغي الحجز');
  };
  const finish = (rating: number) => {
    if (!job) return;
    const tech = techOf(job.tech);
    const approved = job.extra === 'approved' ? faultOf(job.draft.spot, job.draft.fault).extra : undefined;
    const record: Past = {
      id: `h-${uid()}`,
      ref: job.ref,
      title: job.draft.other?.trim() || undefined,
      spot: job.draft.spot,
      fault: job.draft.fault,
      tech: tech.id,
      date: t0,
      total: job.price + (approved?.amount ?? 0),
      warranty: tech.warranty,
      extra: approved?.label,
      extraAmount: approved?.amount,
      rating,
    };
    setRecords((all) => [record, ...all]);
    setUndo(null);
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
      setUndo(null);
      close();
      show('سُجّل طلب الضمان');
    });
  };

  const offerCount = draft?.submitted && stillBookable(draft) ? offersFor(draft).length : 0;
  const tabItems: { id: Page; label: string; count?: number }[] = [
    { id: 'services', label: 'الخدمات' },
    { id: 'request', label: 'الطلب' },
    { id: 'offers', label: 'العروض', count: offerCount },
    { id: 'job', label: 'الزيارة', count: job && (job.stage === 3 || job.stage === 5) ? 1 : 0 },
    { id: 'history', label: 'السجل' },
  ];
  const tabs = (
    <nav className={u.tabs} aria-label="أقسام التطبيق">
      {tabItems.map((item) => (
        <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={page === item.id}>
          {item.label}
          {!!item.count && <b>{item.count}</b>}
        </Link>
      ))}
    </nav>
  );

  // the job card follows the open record, then the running visit, then the request being written
  const record = page === 'history' ? records.find((r) => r.id === param) : undefined;
  const order = record ? undefined : (job?.draft ?? draft);
  const spotId = record?.spot ?? order?.spot;
  const approved = job && job.extra === 'approved' ? faultOf(job.draft.spot, job.draft.fault).extra : undefined;
  const card: [string, string | undefined][] = [
    ['المكان', spotId && spots[spotId].label],
    ['العطل', record ? titleOf(record) : order ? faultLabel(order) : undefined],
    ['الموعد', record ? gDate(record.date) : order?.day && order.time ? `${gDate(order.day)}، ${timeLabel(order.time)}` : undefined],
    ['الفني', record ? techName(record) : job ? techOf(job.tech).name : undefined],
    ['المبلغ', record ? money(record.total) : job ? sar(job.price + (approved?.amount ?? 0)) : undefined],
  ];
  const cardRef = record?.ref ?? job?.ref;

  return (
    <PhoneStage
      className={u.theme}
      scrollKey={`${page}/${param}`}
      tabs={tabs}
      aside={
        <div className={u.brand}>
          <div className={u.card}>
            <div className={u.cardTitle}>
              <strong>أسطى، أمر عمل</strong>
              <span dir="ltr">{cardRef}</span>
            </div>
            <dl>
              {card.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || 'لم يحدد'}</dd>
                </div>
              ))}
            </dl>
          </div>
          {record ? (
            <Stub no={record.ref} date={record.date} days={record.warranty} />
          ) : job?.stage === 5 ? (
            <Stub no={job.ref} date={t0} days={techOf(job.tech).warranty} />
          ) : (
            <Stub />
          )}
          <p>الأسعار شاملة 15% ضريبة، والدفع بعد الإنجاز.</p>
        </div>
      }
      overlay={
        <>
          {overlay?.kind === 'replace' && draft && (
            <Sheet title="استبدال الطلب الحالي؟" onClose={close}>
              <div className={u.stack}>
                <p>طلب «{faultLabel(draft)}» لم يُحجز بعد، وإجاباته تُحذف.</p>
                <div className={u.pair}>
                  <button type="button" className={u.btnDanger} onClick={() => start(overlay.spot, overlay.fault)}>
                    استبدله
                  </button>
                  <button type="button" className={u.btn} onClick={() => { close(); go('request'); }}>
                    أكمل الحالي
                  </button>
                </div>
              </div>
            </Sheet>
          )}
          {overlay?.kind === 'visit' && (
            <Sheet title="أضف زيارة" onClose={close}>
              <VisitForm
                onSave={(record) => {
                  setRecords((all) => [record, ...all].sort((a, b) => b.date.localeCompare(a.date)));
                  setUndo(null);
                  close();
                  show('حُفظت الزيارة');
                }}
              />
            </Sheet>
          )}
          {overlay?.kind === 'offer' && draft && (
            <Sheet title="تأكيد الحجز" onClose={() => !pending && close()}>
              <div className={u.stack}>
                <p>
                  {overlay.tech.name}، {gDate(draft.day)} الساعة {timeLabel(draft.time)}، {draft.district}.
                </p>
                <p>
                  السعر <strong>{sar(priceFor(draft, overlay.tech))}</strong> شامل الضريبة، ويُدفع بعد إنجاز العمل.
                </p>
                <button type="button" className={`${u.btnPrimary} ${u.cta}`} disabled={pending} onClick={() => book(overlay.tech)}>
                  {pending ? 'جاري الحجز' : 'احجز'}
                </button>
              </div>
            </Sheet>
          )}
          {overlay?.kind === 'cancel' && job && job.stage < 5 && (
            <Sheet title="إلغاء الحجز؟" onClose={close}>
              <div className={u.stack}>
                <p>
                  يُلغى موعد {techOf(job.tech).name} وتبقى تفاصيل طلبك. {job.stage === 0 ? 'بدون رسوم.' : 'رسوم الكشف 50 ر.س.'}
                </p>
                <div className={u.pair}>
                  <button type="button" className={u.btnDanger} onClick={cancel}>
                    ألغِ الحجز
                  </button>
                  <button type="button" className={u.btn} onClick={close}>
                    أبقِ الموعد
                  </button>
                </div>
              </div>
            </Sheet>
          )}
          {overlay?.kind === 'claim' && (
            <Sheet title="طلب إصلاح ضمن الضمان" onClose={() => !pending && close()}>
              <form className={u.stack} onSubmit={(e) => sendClaim(e, overlay.record)} noValidate>
                <label className={u.field}>
                  <span>ما الذي عاد للظهور؟</span>
                  <textarea
                    className={u.input}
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
                <button type="submit" className={`${u.btnPrimary} ${u.cta}`} disabled={pending}>
                  {pending ? 'جاري الإرسال' : 'أرسل المطالبة'}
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
        {page === 'request' && <Request {...nav} draft={draft} setDraft={setDraft} busy={!!job} onCopy={copy} />}
        {page === 'offers' && <Offers {...nav} draft={draft} busy={!!job} onChoose={(tech) => setOverlay({ kind: 'offer', tech })} />}
        {page === 'job' && (
          <JobView {...nav} job={job} onAdvance={advance} onCopy={copy} onDecide={decide} onCancel={() => setOverlay({ kind: 'cancel' })} onFinish={finish} />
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
            onWithdraw={(record) => change('سُحبت المطالبة', records.map((r) => (r.id === record.id ? { ...r, claim: undefined } : r)))}
            onCopy={copy}
            onAdd={() => setOverlay({ kind: 'visit' })}
            onDelete={(record) => {
              change('حُذف السجل', records.filter((r) => r.id !== record.id));
              go('history');
            }}
            undo={undo?.text ?? ''}
            onUndo={() => {
              if (undo) setRecords(undo.records);
              setUndo(null);
            }}
          />
        )}
      </div>
    </PhoneStage>
  );
}
