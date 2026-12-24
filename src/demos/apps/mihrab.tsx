import '@fontsource/cairo/400.css';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './mihrab.module.css';
import { PhoneStage, Sheet, arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['times', 'counter', 'lessons', 'needs', 'news'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

const MOSQUE = 'مسجد الروضة';
const DISTRICT = 'حي الياسمين، الرياض';

/* ───────── prayer timetable (Umm al-Qura method, minutes after midnight, UTC+3) ───────── */
type PrayerId = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
interface Prayer {
  id: PrayerId;
  name: string;
  at: number;
  iqama: number | null;
}

const CITIES = {
  riyadh: { name: 'الرياض', lat: 24.7136, lng: 46.6753 },
  jeddah: { name: 'جدة', lat: 21.4858, lng: 39.1925 },
  makkah: { name: 'مكة', lat: 21.3891, lng: 39.8579 },
  dammam: { name: 'الدمام', lat: 26.4207, lng: 50.0888 },
};
type CityId = keyof typeof CITIES;

/* Saudi wall clock, independent of the device timezone */
const riyadhNow = () => new Date(Date.now() + 3 * 3_600_000);
const today = () => riyadhNow().toISOString().slice(0, 10);
const nowParts = () => {
  const d = riyadhNow();
  return d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds();
};

const rad = Math.PI / 180;
const isRamadan = (iso: string) =>
  new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric' }).format(new Date(`${iso}T12:00:00`)).startsWith('9');

function timesFor(iso: string, city: CityId): Prayer[] {
  const { lat, lng } = CITIES[city];
  const d = Date.parse(`${iso}T12:00:00Z`) / 86_400_000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * rad;
  const q = (280.459 + 0.98564736 * d) % 360;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / rad / 15;
  const decl = Math.asin(Math.sin(e) * Math.sin(l));
  const eqt = ((q / 15 - ra + 36) % 24) - 12;
  const noon = 12 + 3 - lng / 15 - eqt;
  /* hours between solar noon and the moment the sun sits `angle` degrees below the horizon */
  const arc = (angle: number) =>
    Math.acos((-Math.sin(angle * rad) - Math.sin(decl) * Math.sin(lat * rad)) / (Math.cos(decl) * Math.cos(lat * rad))) / rad / 15;
  const asr = -Math.atan(1 / (1 + Math.tan(Math.abs(lat * rad - decl)))) / rad;
  const min = (h: number) => Math.round(h * 60);
  const maghrib = min(noon + arc(0.833));
  const friday = new Date(`${iso}T12:00:00`).getDay() === 5;
  return [
    { id: 'fajr', name: 'الفجر', at: min(noon - arc(18.5)), iqama: 25 },
    { id: 'sunrise', name: 'الشروق', at: min(noon - arc(0.833)), iqama: null },
    { id: 'dhuhr', name: friday ? 'الجمعة' : 'الظهر', at: min(noon), iqama: 20 },
    { id: 'asr', name: 'العصر', at: min(noon + arc(asr)), iqama: 20 },
    { id: 'maghrib', name: 'المغرب', at: maghrib, iqama: 10 },
    { id: 'isha', name: 'العشاء', at: maghrib + (isRamadan(iso) ? 120 : 90), iqama: 20 },
  ];
}

function useClock() {
  const [seconds, setSeconds] = useState(nowParts);
  useEffect(() => {
    const t = setInterval(() => setSeconds(nowParts()), 1000);
    return () => clearInterval(t);
  }, []);
  return seconds;
}

/* ───────── lessons and events ───────── */
type Kind = 'lesson' | 'event';
interface Lesson {
  id: string;
  kind: Kind;
  title: string;
  by: string;
  day: number;
  after?: 'asr' | 'isha';
  at?: number;
  minutes: number;
  place: string;
  about: string;
  audience: string;
  cancelled?: string;
  seats?: { taken: number; total: number };
}

const FIQH = { kind: 'lesson', title: 'فقه العبادات للمبتدئين', by: 'الشيخ عبدالرحمن الدوسري', after: 'isha', minutes: 45, place: 'المصلى الرئيسي', audience: 'عام' } as const;
const KIDS = { kind: 'lesson', title: 'حلقة الأطفال للقراءة الصحيحة', by: 'الأستاذ ياسر الحربي', after: 'asr', minutes: 60, place: 'قاعة التعليم', audience: 'من 7 إلى 12 سنة', about: 'مجموعات من ثمانية أطفال. تقرير الحضور يُسلّم لولي الأمر آخر الشهر.' } as const;

const LESSONS: Lesson[] = [
  { ...FIQH, id: 'fiqh-basics', day: 0, about: 'كتاب الطهارة، باب المسح على الخفين. الأسئلة آخر 10 دقائق.' },
  { ...KIDS, id: 'kids-circle', day: 1 },
  { id: 'neighbors', kind: 'event', title: 'لقاء جيران الحي', by: 'لجنة المسجد', day: 1, after: 'isha', minutes: 90, place: 'الساحة الخارجية', audience: 'العائلات', about: 'قهوة بعد العشاء، ميزانية الصيانة وموعد فرش السجاد.' },
  { id: 'tafsir', kind: 'lesson', title: 'قراءة في تفسير السعدي: سورة الكهف من الآية 60 إلى 82، قصة موسى والخضر', by: 'الشيخ فهد القحطاني', day: 2, after: 'isha', minutes: 40, place: 'المصلى الرئيسي', audience: 'عام', cancelled: 'أُجّل، سفر الشيخ', about: 'يُعلن الموعد البديل في صفحة الإعلانات.' },
  { id: 'first-aid', kind: 'event', title: 'دورة الإسعافات الأولية', by: 'المدرب ماجد العتيبي', day: 3, at: 600, minutes: 180, place: 'قاعة التعليم', audience: 'الكبار', seats: { taken: 25, total: 25 }, about: 'تدريب عملي على الإنعاش القلبي ووقف النزيف. أحضر ملابس مريحة.' },
  { id: 'family', kind: 'lesson', title: 'حوار تربوي: الأبناء والشاشات', by: 'د. نورة الشهري', day: 3, after: 'asr', minutes: 60, place: 'مصلى النساء', audience: 'الأمهات', about: 'تنظيم وقت الأسرة مع الأجهزة. الصوت يصل إلى غرفة الانتظار.' },
  { ...FIQH, id: 'fiqh-basics-next', day: 7, about: 'كتاب الطهارة، باب نواقض الوضوء. الأسئلة آخر 10 دقائق.' },
  { ...KIDS, id: 'kids-circle-next', day: 8 },
  { id: 'cleaning', kind: 'event', title: 'يوم العناية بالمسجد', by: 'فريق التطوع', day: 8, at: 480, minutes: 150, place: 'المسجد وساحته', audience: 'المتطوعون', about: 'ترتيب المصاحف وغسل السجاد الخارجي وزراعة أحواض المدخل.' },
];

const LEADS = [10, 30, 60];

/* ───────── needs board ───────── */
type NeedKind = 'volunteer' | 'pledge';
interface Need {
  id: string;
  kind: NeedKind;
  title: string;
  about: string;
  goal: number;
  have: number;
  unit: string;
  price?: number;
  due: number;
  urgent?: boolean;
  shifts?: string[];
}

const NEEDS: Need[] = [
  { id: 'water', kind: 'pledge', title: 'مياه شرب للمصلين', about: 'كراتين مياه لبرادات المصلى الرئيسي ومصلى النساء تكفي شهراً كاملاً.', goal: 75, have: 47, unit: 'كرتون', price: 14, due: 6, urgent: true },
  { id: 'ac', kind: 'pledge', title: 'صيانة مكيفات المصلى', about: 'غسيل 7 مكيفات سبليت وتغيير الفلاتر. عرض سعر رقم 0457.', goal: 6450, have: 3915.5, unit: 'ر.س', due: -2 },
  { id: 'carpet', kind: 'pledge', title: 'سجاد جديد لمصلى النساء', about: 'تغيير السجاد المتهالك بالقرب من المدخل.', goal: 112, have: 38, unit: 'متر', price: 85, due: 23 },
  { id: 'parking', kind: 'volunteer', title: 'تنظيم المواقف وقت الجمعة', about: 'إرشاد السيارات وحماية مدخل الطوارئ لمدة نصف ساعة قبل الصلاة وبعدها.', goal: 6, have: 3, unit: 'متطوع', due: 1, urgent: true, shifts: ['قبل الصلاة', 'بعد الصلاة'] },
  { id: 'teach', kind: 'volunteer', title: 'مساعد في حلقة الأطفال', about: 'دعم المعلم في تنظيم المجموعات ومتابعة الحضور مرتين أسبوعياً.', goal: 4, have: 2, unit: 'متطوع', due: 12, shifts: ['الأحد والثلاثاء', 'الاثنين والأربعاء'] },
  { id: 'garden', kind: 'volunteer', title: 'العناية بحديقة المدخل', about: 'سقي الأشجار وتقليمها صباح السبت.', goal: 3, have: 3, unit: 'متطوع', due: 20, shifts: ['السبت صباحاً'] },
];

interface Gift {
  id: string;
  need: string;
  amount: number;
  name: string;
  phone: string;
  shift?: string;
  date: string;
}

/* ───────── announcements ───────── */
interface News {
  id: string;
  title: string;
  body: string;
  day: number;
  tag: 'هام' | 'خدمات' | 'أنشطة';
  link?: { page: Page; param?: string; label: string };
}

const NEWS: News[] = [
  { id: 'water', title: 'نقص في مياه البرادات', body: 'باقي 11 كرتوناً في المستودع. سجّل تعهدك من لوحة الاحتياجات.', day: 0, tag: 'هام', link: { page: 'needs', param: 'water', label: 'افتح الاحتياج' } },
  { id: 'door', title: 'إغلاق الباب الشرقي مؤقتاً', body: `الباب الشرقي مغلق حتى ${gDate(addDays(today(), 2), { weekday: 'long', day: 'numeric', month: 'long' })} لإصلاح العتبة. الدخول من البابين الشمالي والجنوبي، ومسار الكراسي المتحركة من الشمالي.`, day: -1, tag: 'خدمات' },
  { id: 'aid', title: 'اكتمل العدد في دورة الإسعافات', body: 'المقاعد 25 من 25. المسجّلون يحضرون قبل الموعد بربع ساعة.', day: -2, tag: 'أنشطة', link: { page: 'lessons', param: 'first-aid', label: 'تفاصيل الدورة' } },
  { id: 'lost', title: 'مفقودات في صندوق المدخل', body: 'نظارة ومفتاح سيارة وحقيبة صغيرة. للاستلام راجع إمام المسجد واذكر العلامات.', day: -5, tag: 'خدمات' },
];

/* ───────── counter ───────── */
interface Tally {
  id: string;
  label: string;
  target: number;
  count: number;
  rounds: number;
}

const SEED_TALLIES: Tally[] = [
  { id: 'morning', label: 'أذكار الصباح', target: 100, count: 34, rounds: 0 },
  { id: 'after', label: 'تسبيح بعد الصلاة', target: 33, count: 0, rounds: 2 },
  { id: 'evening', label: 'استغفار', target: 100, count: 0, rounds: 0 },
];

/* ───────── shared pieces ───────── */
function Header({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className={x.header}>
      <div className={x.headText}>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </header>
  );
}

function Blank({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      <p>{hint}</p>
      {action}
    </div>
  );
}

function Back({ to, go, label }: { to: string; go: () => void; label: string }) {
  return (
    <Link to={to} go={go} className={x.back}>
      <Icon name="arrowR" size={18} />
      {label}
    </Link>
  );
}

function Missing({ to, go, what }: { to: string; go: () => void; what: string }) {
  return (
    <main className={x.body}>
      <h1>غير موجود</h1>
      <Blank title={`لم نعثر على ${what}`} hint="ربما أزيل أو تغيّر الرابط." action={<Back to={to} go={go} label="العودة إلى القائمة" />} />
    </main>
  );
}

function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className={x.meter} role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ inlineSize: `${pct}%` }} />
    </div>
  );
}

/** `tabs` switches a view; without it the choices are square form options. */
function Chips<T extends string>({ label, options, value, onPick, tabs }: { label: string; options: { id: T; label: string }[]; value: T; onPick: (v: T) => void; tabs?: boolean }) {
  return (
    <div className={tabs ? x.tabs : x.options} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Counted forms per unit: one, two, few (3-10), accusative (11-99). Hundreds and zero keep the singular. */
const UNIT_FORMS: Record<string, [string, string, string, string]> = {
  كرتون: ['كرتون واحد', 'كرتونان', 'كراتين', 'كرتوناً'],
  متر: ['متر واحد', 'متران', 'أمتار', 'متراً'],
  متطوع: ['متطوع واحد', 'متطوعان', 'متطوعين', 'متطوعاً'],
};
const amountText = (need: Need, n: number) => {
  if (need.unit === 'ر.س') return sar(n, 2);
  const [one, two, few, acc] = UNIT_FORMS[need.unit];
  const tail = n % 100;
  return n === 1 ? one : n === 2 ? two : `${fmt(n)} ${tail >= 11 ? acc : tail >= 3 ? few : need.unit}`;
};
const minutesText = (n: number) => arCount(n, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة');
const lessonDate = (l: Lesson) => addDays(today(), l.day);
/* lessons tied to a prayer start 15 minutes after its iqama */
const lessonAt = (l: Lesson, city: CityId) => {
  const p = timesFor(lessonDate(l), city).find((i) => i.id === l.after);
  return p ? p.at + (p.iqama ?? 0) + 15 : (l.at ?? 0);
};
const lessonTime = (l: Lesson, city: CityId) =>
  l.after ? `${l.after === 'isha' ? 'بعد العشاء' : 'بعد العصر'} ${timeLabel(lessonAt(l, city))}` : timeLabel(lessonAt(l, city));
const isOver = (l: Lesson, city: CityId) => l.day === 0 && (lessonAt(l, city) + l.minutes) * 60 <= nowParts();

/* accepts Arabic and Persian digits, spaces and the Arabic decimal mark */
const latin = (v: string) =>
  v
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
    .replace(/\u066b/g, '.')
    .replace(/[\s\u066c,-]/g, '');

const copyText = (text: string, notify: Notify) => {
  const fail = () => notify('تعذر النسخ من هذا المتصفح', 'err');
  if (!navigator.clipboard) return fail();
  navigator.clipboard.writeText(text).then(() => notify('نُسخ، الصقه في واتساب'), fail);
};

/* calendar file with an alarm, so the reminder rings on the phone */
function downloadIcs(l: Lesson, city: CityId, lead: number) {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const start = Date.parse(`${lessonDate(l)}T00:00:00+03:00`) + lessonAt(l, city) * 60_000;
  const clean = (v: string) => v.replace(/([,;\\])/g, '\\$1');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mihrab//AR', 'BEGIN:VEVENT',
    `UID:${l.id}-${lessonDate(l)}@mihrab`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + l.minutes * 60_000)}`,
    `SUMMARY:${clean(l.title)}`,
    `LOCATION:${clean(`${MOSQUE}، ${l.place}`)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${clean(l.title)}`, `TRIGGER:-PT${lead}M`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${l.id}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const MutedBell = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4M3 3l18 18" />
  </svg>
);
const dayName = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

/* ───────── prayer times ───────── */
function Times({ city, setCity, alerts, setAlerts, reminders, href, go, notify }: {
  city: CityId;
  setCity: (c: CityId) => void;
  alerts: PrayerId[];
  setAlerts: (fn: (a: PrayerId[]) => PrayerId[]) => void;
  reminders: Record<string, number>;
  href: Href;
  go: Go;
  notify: Notify;
}) {
  const [offset, setOffset] = useState(0);
  const now = useClock();
  const iso = addDays(today(), offset);
  const rows = timesFor(iso, city);
  const upcoming = LESSONS.filter((l) => reminders[l.id] !== undefined && !l.cancelled && !isOver(l, city)).sort((a, b) => a.day - b.day || lessonAt(a, city) - lessonAt(b, city));
  const table = [
    `${MOSQUE}، ${CITIES[city].name}`,
    `${dayName(iso)}، ${hijri(iso)}`,
    ...rows.map((p) => `${p.name}: الأذان ${timeLabel(p.at)}${p.iqama === null ? '' : `، الإقامة ${timeLabel(p.at + p.iqama)}`}`),
  ].join('\n');

  /* the "now" line sits before the first time that has not arrived yet */
  const found = rows.findIndex((p) => p.at * 60 > now);
  const nowIndex = found === -1 ? rows.length : found;
  const waiting = rows.find((p) => p.iqama !== null && p.at * 60 <= now && now < (p.at + p.iqama) * 60);
  const upNext = rows[nowIndex] ?? timesFor(addDays(today(), 1), city)[0];
  const left = Math.ceil((upNext.at * 60 + (found === -1 ? 86400 : 0) - now) / 60);
  const nowText = waiting
    ? `الإقامة بعد ${arCount(Math.ceil(((waiting.at + (waiting.iqama ?? 0)) * 60 - now) / 60), 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}`
    : `بقي على ${upNext.name} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const nowRow = (
    <tr key="now" className={x.nowRow}>
      <td colSpan={4}>
        <span role="timer">
          الآن {timeLabel(Math.floor(now / 60))}، {nowText}
        </span>
      </td>
    </tr>
  );

  const toggle = (p: Prayer) => {
    const on = alerts.includes(p.id);
    setAlerts((a) => (on ? a.filter((i) => i !== p.id) : [...a, p.id]));
    notify(on ? `أُلغي تنبيه ${p.name}` : `حُفظ التنبيه لصلاة ${p.name}`);
  };

  const body = rows.map((p, i) => {
    const on = alerts.includes(p.id);
    return (
      <tr key={p.id} className={offset === 0 && i < nowIndex ? x.passed : undefined}>
        <th scope="row">{p.name}</th>
        <td className={x.clock}>{timeLabel(p.at)}</td>
        <td className={x.clock}>{p.iqama === null ? '–' : timeLabel(p.at + p.iqama)}</td>
        <td>
          {p.iqama !== null && (
            <button type="button" className={x.alert} aria-pressed={on} aria-label={`تنبيه ${p.name}`} onClick={() => toggle(p)}>
              {on ? <Icon name="bell" size={16} /> : <MutedBell />}
              {on ? 'مفعّل' : 'تنبيه'}
            </button>
          )}
        </td>
      </tr>
    );
  });
  if (offset === 0) body.splice(nowIndex, 0, nowRow);

  return (
    <>
      <Header title={MOSQUE} sub={`${DISTRICT}، ${hijri(today())}`}>
        <label className={x.city}>
          <span>المدينة</span>
          <select className={x.input} value={city} onChange={(e) => setCity(e.target.value as CityId)}>
            {Object.entries(CITIES).map(([id, c]) => <option key={id} value={id}>{c.name}</option>)}
          </select>
        </label>
      </Header>
      <main className={x.body}>
        <section aria-labelledby="mh-table">
          <div className={x.stepper}>
            <button type="button" className={x.iconBtn} aria-label="اليوم السابق" disabled={offset === 0} onClick={() => setOffset(offset - 1)}>
              <Icon name="chevR" size={18} />
            </button>
            <h2 id="mh-table" aria-live="polite">
              {offset === 0 ? 'اليوم، ' : ''}
              {dayName(iso)}
            </h2>
            <button type="button" className={x.iconBtn} aria-label="اليوم التالي" disabled={offset === 6} onClick={() => setOffset(offset + 1)}>
              <Icon name="chevL" size={18} />
            </button>
          </div>
          <div className={x.tableWrap}>
            <table className={x.timetable}>
              <thead>
                <tr>
                  <th scope="col">الصلاة</th>
                  <th scope="col">الأذان</th>
                  <th scope="col">الإقامة</th>
                  <th scope="col">تنبيه</th>
                </tr>
              </thead>
              <tbody>{body}</tbody>
            </table>
          </div>
          <p className={x.note}>حساب أم القرى، {CITIES[city].name}. المعتمد أذان المسجد.</p>
          <button type="button" className={x.textLink} onClick={() => copyText(table, notify)}>انسخ لواتساب</button>
        </section>

        <section aria-labelledby="mh-rem">
          <h2 id="mh-rem">تذكيراتك</h2>
          {upcoming.length === 0 ? (
            <Blank title="لا توجد تذكيرات بعد" hint="افتح درساً أو فعالية واحفظ التذكير." action={<Link to={href('lessons')} go={() => go('lessons')} className={x.btn}>افتح الدروس</Link>} />
          ) : (
            <ul className={x.rows}>
              {upcoming.map((l) => (
                <li key={l.id}>
                  <Link to={href('lessons', l.id)} go={() => go('lessons', l.id)} className={x.row}>
                    <b>{l.title}</b>
                    <small>{l.day === 0 ? 'اليوم' : dayName(lessonDate(l))}، التذكير {timeLabel(lessonAt(l, city) - reminders[l.id])}</small>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}

/* ───────── counter ───────── */
function Counter({ tallies, activeId, setActiveId, setTallies, notify, openNew, askReset, askDelete }: {
  activeId: string;
  setActiveId: (id: string) => void;
  askDelete: (t: Tally) => void;
  tallies: Tally[];
  setTallies: (fn: (t: Tally[]) => Tally[]) => void;
  notify: Notify;
  openNew: () => void;
  askReset: (t: Tally) => void;
}) {
  const t = tallies.find((i) => i.id === activeId) ?? tallies[0];

  const bump = (by: 1 | -1) => {
    if (!t) return;
    /* undo right after a completed round steps back into that round */
    const back = by === -1 && t.count === 0 && t.rounds > 0;
    const count = back ? t.target - 1 : Math.max(0, t.count + by);
    const done = count >= t.target;
    const rounds = back ? t.rounds - 1 : done ? t.rounds + 1 : t.rounds;
    setTallies((list) => list.map((i) => (i.id === t.id ? { ...i, count: done ? 0 : count, rounds } : i)));
    if (done) {
      notify(`اكتملت دورة «${t.label}»`);
      navigator.vibrate?.(120);
    }
  };

  const total = tallies.reduce((a, i) => a + i.count + i.rounds * i.target, 0);

  return (
    <>
      <Header title="العداد" />
      <main className={x.body}>
        {!t ? (
          <Blank title="لا يوجد عداد" hint="أضف عداداً وحدد هدفه." action={<button type="button" className={x.btnPrimary} onClick={openNew}>عداد جديد</button>} />
        ) : (
          <>
            <Chips tabs label="اختر العداد" value={t.id} onPick={setActiveId} options={tallies.map((i) => ({ id: i.id, label: i.label }))} />
            <button type="button" className={x.tap} onClick={() => bump(1)} aria-label={`زد العد، ${t.label}: ${t.count} من ${t.target}`}>
              <strong>{t.count}</strong>
              <span>من {t.target}</span>
            </button>
            <p className={x.tally} role="status">
              {t.rounds === 0 ? 'لم تكتمل أي دورة بعد' : `أكملت ${arCount(t.rounds, 'دورة واحدة', 'دورتين', 'دورات', 'دورة')}`}، ومجموع عدّك المحفوظ {fmt(total)}
            </p>
            <div className={x.actions}>
              <button type="button" className={x.btn} onClick={() => bump(-1)} disabled={t.count === 0 && t.rounds === 0}>
                <Icon name="minus" size={18} /> تراجع
              </button>
              <button type="button" className={x.btn} onClick={() => askReset(t)} disabled={t.count === 0 && t.rounds === 0}>
                <Icon name="refresh" size={18} /> تصفير
              </button>
              <button type="button" className={x.btn} onClick={openNew}>
                <Icon name="plus" size={18} /> جديد
              </button>
              <button type="button" className={x.btn} onClick={() => askDelete(t)}>
                <Icon name="trash" size={18} /> احذف
              </button>
            </div>
          </>
        )}
      </main>
    </>
  );
}

function NewTally({ onAdd }: { onAdd: (label: string, target: number) => void }) {
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('33');
  const [tried, setTried] = useState(false);
  const n = Number(latin(target));
  const labelError = label.trim().length < 2 ? 'اكتب اسماً من حرفين على الأقل' : '';
  const targetError = !Number.isInteger(n) || n < 1 || n > 1000 ? 'الهدف رقم صحيح بين 1 و1000' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!labelError && !targetError) onAdd(label.trim(), n);
  };
  return (
    <form onSubmit={submit} className={x.form} noValidate>
      <label className={x.field}>
        <span>اسم العداد</span>
        <input className={x.input} value={label} maxLength={24} onChange={(e) => setLabel(e.target.value)} aria-invalid={tried && !!labelError} />
        {tried && labelError && <em className={x.error}>{labelError}</em>}
      </label>
      <Chips label="أهداف جاهزة" value={target} onPick={setTarget} options={['33', '100', '500'].map((v) => ({ id: v, label: v }))} />
      <label className={x.field}>
        <span>الهدف</span>
        <input className={x.input} inputMode="numeric" dir="ltr" value={target} onChange={(e) => setTarget(e.target.value)} aria-invalid={tried && !!targetError} />
        {tried && targetError && <em className={x.error}>{targetError}</em>}
      </label>
      <button type="submit" className={x.btnPrimary}>أضف العداد</button>
    </form>
  );
}

/* ───────── lessons ───────── */
type LessonFilter = 'all' | Kind | 'mine';

function Lessons({ city, reminders, href, go }: { city: CityId; reminders: Record<string, number>; href: Href; go: Go }) {
  const [filter, setFilter] = useState<LessonFilter>('all');
  const [query, setQuery] = useState('');
  const q = query.trim();
  const list = LESSONS.filter(
    (l) => !isOver(l, city) && (filter === 'all' || (filter === 'mine' ? reminders[l.id] !== undefined : l.kind === filter)) && (!q || `${l.title} ${l.by} ${l.place}`.includes(q)),
  ).sort((a, b) => a.day - b.day || lessonAt(a, city) - lessonAt(b, city));
  return (
    <>
      <Header title="الدروس والفعاليات" />
      <main className={x.body}>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالعنوان أو المقدم" aria-label="بحث في الدروس" />
        </label>
        <Chips<LessonFilter>
          tabs
          label="تصفية"
          value={filter}
          onPick={setFilter}
          options={[{ id: 'all', label: 'الكل' }, { id: 'lesson', label: 'دروس' }, { id: 'event', label: 'فعاليات' }, { id: 'mine', label: 'تذكيراتي' }]}
        />
        {list.length === 0 ? (
          <Blank
            title={filter === 'mine' && !q ? 'لا توجد تذكيرات' : 'لا توجد نتائج'}
            hint="غيّر البحث أو التصفية."
            action={<button type="button" className={x.btn} onClick={() => { setQuery(''); setFilter('all'); }}>اعرض الكل</button>}
          />
        ) : (
          [...new Set(list.map((l) => l.day))].map((day) => {
            const date = addDays(today(), day);
            return (
              <section key={day} className={x.agendaDay}>
                <h2>{day === 0 ? `اليوم، ${dayName(date)}` : dayName(date)}</h2>
                <ul className={x.rows}>
                  {list.filter((l) => l.day === day).map((l) => (
                    <li key={l.id}>
                      <Link to={href('lessons', l.id)} go={() => go('lessons', l.id)} className={x.agenda}>
                        <span className={x.when}>
                          <b>{timeLabel(lessonAt(l, city))}</b>
                          {l.after && <small>{l.after === 'isha' ? 'بعد العشاء' : 'بعد العصر'}</small>}
                        </span>
                        <span>
                          <b>{l.title}</b>
                          <small>{l.by}</small>
                          <small>{l.kind === 'lesson' ? 'درس' : 'فعالية'}، {l.place}</small>
                          {reminders[l.id] !== undefined && !l.cancelled && <small className={x.saved}>التذكير محفوظ</small>}
                          {l.cancelled && <small className={x.urgent}>{l.cancelled}</small>}
                          {l.seats && l.seats.taken >= l.seats.total && <small className={x.urgent}>اكتمل العدد {l.seats.taken}/{l.seats.total}</small>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        )}
      </main>
    </>
  );
}

function LessonDetail({ city, lesson, lead, onRemind, href, go }: { city: CityId; lesson: Lesson; lead: number | undefined; onRemind: (lead: number | null) => void; href: Href; go: Go }) {
  const [choice, setChoice] = useState(String(lead ?? 30));
  const facts: [string, string][] = [
    ['النوع', lesson.kind === 'lesson' ? 'درس' : 'فعالية'],
    ['التاريخ', dayName(lessonDate(lesson))],
    ['الوقت', `${lessonTime(lesson, city)}، ${lesson.minutes} دقيقة`],
    ['المكان', lesson.place],
    ['الحضور', lesson.audience],
    ...(lesson.seats ? [['المقاعد', `${lesson.seats.taken} من ${lesson.seats.total}`] as [string, string]] : []),
    ['المقدم', lesson.by],
  ];
  return (
    <>
      <Header title={lesson.title} />
      <main className={x.body}>
        <Back to={href('lessons')} go={() => go('lessons')} label="كل الدروس" />
        <dl className={x.facts}>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className={x.prose}>{lesson.about}</p>
        {lesson.cancelled ? (
          <p className={`${x.panel} ${x.urgent}`} role="status">{lesson.cancelled}</p>
        ) : isOver(lesson, city) ? (
          <p className={x.panel} role="status">انتهى موعد اليوم.</p>
        ) : (
        <section className={x.panel} aria-labelledby="mh-lead">
          <h2 id="mh-lead">ذكّرني قبل الموعد</h2>
          <Chips label="مدة التنبيه المسبق" value={choice} onPick={(v) => { setChoice(v); if (lead !== undefined) onRemind(Number(v)); }} options={LEADS.map((m) => ({ id: String(m), label: minutesText(m) }))} />
          {lead === undefined ? (
            <button type="button" className={x.btnPrimary} onClick={() => onRemind(Number(choice))}>
              <Icon name="bell" size={18} /> احفظ التذكير
            </button>
          ) : (
            <>
              <p className={x.ok} role="status">
                <Icon name="check" size={18} /> حُفظ التنبيه، {timeLabel(lessonAt(lesson, city) - lead)}
              </p>
              <button type="button" className={x.btn} onClick={() => onRemind(null)}>ألغِ التذكير</button>
            </>
          )}
          <button type="button" className={x.btn} onClick={() => downloadIcs(lesson, city, Number(choice))}>
            <Icon name="calendar" size={18} /> أضف للتقويم
          </button>
          <small>التنبيه يرن من تقويم جوالك قبل الموعد بـ {minutesText(Number(choice))}.</small>
        </section>
        )}
      </main>
    </>
  );
}

/* ───────── needs board ───────── */
const totalFor = (need: Need, gifts: Gift[]) => Math.round((need.have + gifts.filter((g) => g.need === need.id).reduce((a, g) => a + g.amount, 0)) * 100) / 100;
const dueText = (need: Need) => `${need.due < 0 ? 'متأخر، موعده' : 'حتى'} ${gDate(addDays(today(), need.due))}`;

type NeedFilter = 'all' | NeedKind | 'mine';

function Needs({ startMine, notify, gifts, href, go, askCancel }: { startMine: boolean; notify: Notify; gifts: Gift[]; href: Href; go: Go; askCancel: (g: Gift) => void }) {
  const [filter, setFilter] = useState<NeedFilter>(startMine ? 'mine' : 'all');
  const open = NEEDS.filter((n) => totalFor(n, gifts) < n.goal).length;
  const list = NEEDS.filter((n) => filter === 'all' || n.kind === filter).sort((a, b) => Number(totalFor(a, gifts) >= a.goal) - Number(totalFor(b, gifts) >= b.goal) || a.due - b.due);
  return (
    <>
      <Header title="احتياجات المسجد" sub={`${arCount(open, 'احتياج واحد مفتوح', 'احتياجان مفتوحان', 'احتياجات مفتوحة', 'احتياجاً مفتوحاً')}`} />
      <main className={x.body}>
        <Chips<NeedFilter>
          tabs
          label="نوع المشاركة"
          value={filter}
          onPick={setFilter}
          options={[{ id: 'all', label: 'الكل' }, { id: 'volunteer', label: 'تطوع' }, { id: 'pledge', label: 'تعهد' }, { id: 'mine', label: `مساهماتي (${gifts.length})` }]}
        />
        {filter === 'mine' ? (
          gifts.length === 0 ? (
            <Blank title="لا توجد مساهمات" hint="اختر احتياجاً وسجّل وقتك أو تعهدك." action={<button type="button" className={x.btn} onClick={() => setFilter('all')}>اعرض الاحتياجات</button>} />
          ) : (
            <ul className={x.rows}>
              {gifts.map((g) => {
                const need = NEEDS.find((n) => n.id === g.need);
                if (!need) return null;
                return (
                  <li key={g.id} className={x.mine}>
                    <span>
                      <b>{need.title}</b>
                      <small>{need.kind === 'volunteer' ? `تطوع: ${g.shift}` : `تعهد: ${amountText(need, g.amount)}`}</small>
                      <small>{g.name}، سُجل في {gDate(g.date)}</small>
                      <button
                        type="button"
                        className={x.textLink}
                        onClick={() =>
                          copyText(
                            [`${MOSQUE}، ${need.title}`, need.kind === 'volunteer' ? `الفترة: ${g.shift}` : `الكمية: ${amountText(need, g.amount)}`, `الاسم: ${g.name}`, `الجوال: ${g.phone}`].join('\n'),
                            notify,
                          )
                        }
                      >
                        انسخ لواتساب
                      </button>
                    </span>
                    <button type="button" className={x.iconBtn} aria-label={`إلغاء المساهمة في ${need.title}`} onClick={() => askCancel(g)}>
                      <Icon name="trash" size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <ul className={x.rows}>
            {list.map((n) => {
              const have = totalFor(n, gifts);
              const done = have >= n.goal;
              return (
                <li key={n.id}>
                  <Link to={href('needs', n.id)} go={() => go('needs', n.id)} className={x.row}>
                    <b>{n.title}</b>
                    {done ? (
                      <span className={x.done}>اكتمل</span>
                    ) : (
                      <span>المتبقي {amountText(n, Math.round((n.goal - have) * 100) / 100)}</span>
                    )}
                    <small>
                      {n.kind === 'volunteer' ? 'تطوع' : 'تعهد'}، {dueText(n)}
                      {!done && n.urgent && n.due >= 0 && <em className={x.urgent}>، عاجل</em>}
                    </small>
                    <Meter value={have} max={n.goal} label={`اكتمال ${n.title}`} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}

function NeedDetail({ need, gifts, onGive, href, go }: { need: Need; gifts: Gift[]; onGive: (g: Omit<Gift, 'id' | 'date'>) => void; href: Href; go: Go }) {
  const have = totalFor(need, gifts);
  const left = Math.max(0, Math.round((need.goal - have) * 100) / 100);
  const money = need.unit === 'ر.س';
  const volunteer = need.kind === 'volunteer';
  const joined = volunteer && gifts.some((g) => g.need === need.id);
  const [amount, setAmount] = useState(String(Math.min(left, money ? 200 : 2)));
  const [shift, setShift] = useState(need.shifts?.[0] ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const n = volunteer ? 1 : Number(latin(amount));
  const mobile = latin(phone).replace(/^(\+|00)?966/, '0');
  const badAmount = money ? !(n > 0) || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6 : !Number.isInteger(n) || n < 1;
  const errors = {
    amount: !volunteer && badAmount ? (money ? 'أدخل مبلغاً أكبر من صفر' : 'أدخل عدداً صحيحاً أكبر من صفر') : !volunteer && n > left ? `المتبقي ${amountText(need, left)} فقط` : '',
    name: name.trim().length < 3 ? 'اكتب اسمك (3 أحرف على الأقل)' : '',
    phone: !/^05\d{8}$/.test(mobile) ? 'رقم الجوال 10 أرقام يبدأ بـ 05' : '',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.amount || errors.name || errors.phone) return;
    run(() => onGive({ need: need.id, amount: n, name: name.trim(), phone: mobile, shift: volunteer ? shift : undefined }));
  };

  return (
    <>
      <Header title={need.title} />
      <main className={x.body}>
        <Back to={href('needs')} go={() => go('needs')} label="كل الاحتياجات" />
        <div className={x.lead}>
          <p className={x.big}>
            {left === 0 ? 'اكتمل هذا الاحتياج' : `باقي ${amountText(need, left)}`}
          </p>
          <Meter value={have} max={need.goal} label="نسبة الاكتمال" />
          <small>{amountText(need, have)} من {amountText(need, need.goal)}، {dueText(need)}</small>
        </div>

        {joined ? (
          <div className={x.panel} role="status">
            <p className={x.ok}><Icon name="check" size={18} /> اسمك في هذا الفريق</p>
            <p>انسخ التسجيل وأرسله للجنة المسجد.</p>
            <Link to={href('needs', 'mine')} go={() => go('needs', 'mine')} className={x.textLink}>افتح مساهماتي</Link>
          </div>
        ) : left === 0 ? (
          <Blank title="لا حاجة لمزيد من المشاركين" hint="افتح بقية الاحتياجات." />
        ) : (
          <form className={x.form} onSubmit={submit} noValidate>
            <h2>{volunteer ? 'انضم للفريق' : 'سجّل تعهدك'}</h2>
            {volunteer ? (
              <label className={x.field}>
                <span>الفترة</span>
                <select className={x.input} value={shift} onChange={(e) => setShift(e.target.value)}>
                  {need.shifts?.map((v) => <option key={v}>{v}</option>)}
                </select>
              </label>
            ) : (
              <label className={x.field}>
                <span>{money ? 'المبلغ (ر.س)' : `الكمية (${need.unit})`}</span>
                <input className={x.input} inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={tried && !!errors.amount} />
                {tried && errors.amount && <em className={x.error}>{errors.amount}</em>}
                {need.price && n > 0 && <small>تقدير التكلفة {sar(n * need.price, 2)}</small>}
              </label>
            )}
            <label className={x.field}>
              <span>الاسم</span>
              <input className={x.input} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} />
              {tried && errors.name && <em className={x.error}>{errors.name}</em>}
            </label>
            <label className={x.field}>
              <span>الجوال</span>
              <input className={x.input} type="tel" inputMode="tel" dir="ltr" placeholder="05xxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !!errors.phone} />
              {tried && errors.phone && <em className={x.error}>{errors.phone}</em>}
            </label>
            <button type="submit" className={x.btnPrimary} disabled={pending}>
              {pending ? 'جارٍ الحفظ…' : volunteer ? 'سجّل' : 'تعهّد'}
            </button>
            <p className={x.note}>يُحفظ في جهازك. أرسله للجنة المسجد من مساهماتي. لا دفع داخل التطبيق.</p>
          </form>
        )}
        <p className={x.prose}>{need.about}</p>
      </main>
    </>
  );
}

/* ───────── announcements ───────── */
function NewsList({ waterDone, read, onRead, onReadAll, href, go }: { waterDone: boolean; read: string[]; onRead: (id: string) => void; onReadAll: () => void; href: Href; go: Go }) {
  const [open, setOpen] = useState('');
  const unread = NEWS.filter((n) => !read.includes(n.id)).length;
  return (
    <>
      <Header title="الإعلانات" sub={unread ? arCount(unread, 'إعلان واحد غير مقروء', 'إعلانان غير مقروءين', 'إعلانات غير مقروءة', 'إعلاناً غير مقروء') : 'قرأت كل الإعلانات'} />
      <main className={x.body}>
        <button type="button" className={x.textLink} onClick={onReadAll} disabled={unread === 0}>
          تعليم الكل كمقروء
        </button>
        <ul className={x.rows}>
          {NEWS.map((item) => {
            const n: News = item.id === 'water' && waterDone ? { ...item, title: 'اكتملت كمية المياه', body: 'سُجّلت الكمية المطلوبة لهذا الشهر.', tag: 'خدمات' } : item;
            const isOpen = open === n.id;
            const fresh = !read.includes(n.id);
            return (
              <li key={n.id} className={x.news}>
                <button type="button" aria-expanded={isOpen} onClick={() => { setOpen(isOpen ? '' : n.id); onRead(n.id); }}>
                  <span>
                    {fresh ? <b>{n.title}</b> : <span>{n.title}</span>}
                    <small>
                      {n.tag}، {gDate(addDays(today(), n.day))}
                      {fresh && <em className={x.fresh}>، جديد</em>}
                    </small>
                  </span>
                  <Icon name="chevD" size={18} />
                </button>
                {isOpen && (
                  <div className={x.newsBody}>
                    <p>{n.body}</p>
                    {n.link && (
                      <Link to={href(n.link.page, n.link.param)} go={() => go(n.link!.page, n.link!.param)} className={x.btn}>
                        {n.link.label}
                      </Link>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { times: 'المواقيت', counter: 'العداد', lessons: 'الدروس', needs: 'الاحتياجات', news: 'الإعلانات' };

export default function Mihrab() {
  const { page, param, go, href } = useRoute('mihrab', PAGES, PAGES[0]);
  const [alerts, setAlerts] = usePersisted<PrayerId[]>('mihrab:alerts', ['fajr']);
  const [reminders, setReminders] = usePersisted<Record<string, number>>('mihrab:reminders', { 'fiqh-basics': 30 });
  const [tallies, setTallies] = usePersisted<Tally[]>('mihrab:tallies:v2', SEED_TALLIES);
  const [city, setCity] = usePersisted<CityId>('mihrab:city', 'riyadh');
  const [activeTally, setActiveTally] = useState('');
  const [deleting, setDeleting] = useState<Tally | null>(null);
  const [gifts, setGifts] = usePersisted<Gift[]>('mihrab:gifts', []);
  const [read, setRead] = usePersisted<string[]>('mihrab:read', ['lost']);
  const [toast, notify] = useToast();
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState<Tally | null>(null);
  const [cancelling, setCancelling] = useState<Gift | null>(null);
  useTitle(`${TITLES[page]} | محراب`);
  // banner action: zero the preset counters still holding their seeded progress
  useStartBlank(() => {
    setTallies((list) =>
      list.map((t) => (SEED_TALLIES.some((s) => s.id === t.id && s.count === t.count && s.rounds === t.rounds) ? { ...t, count: 0, rounds: 0 } : t)),
    );
  });

  const lesson = page === 'lessons' && param ? LESSONS.find((l) => l.id === param) : undefined;
  const unread = NEWS.filter((n) => !read.includes(n.id)).length;
  const need = page === 'needs' && param ? NEEDS.find((n) => n.id === param) : undefined;

  const remind = (id: string, lead: number | null) => {
    setReminders((r) => {
      const next = { ...r };
      if (lead === null) delete next[id];
      else next[id] = lead;
      return next;
    });
    notify(lead === null ? 'أُلغي التذكير' : 'حُفظ التنبيه');
  };

  const give = (g: Omit<Gift, 'id' | 'date'>) => {
    setGifts((list) => [{ ...g, id: uid(), date: today() }, ...list]);
    notify('حُفظ التسجيل، انسخه للجنة المسجد');
    go('needs', 'mine');
  };

  const overlay = (
    <>
      {adding && (
        <Sheet title="عداد جديد" onClose={() => setAdding(false)}>
          <NewTally
            onAdd={(label, target) => {
              const id = uid();
              setTallies((t) => [...t, { id, label, target, count: 0, rounds: 0 }]);
              setActiveTally(id);
              setAdding(false);
              notify('أُضيف العداد');
            }}
          />
        </Sheet>
      )}
      {resetting && (
        <Sheet title={`تصفير «${resetting.label}»؟`} onClose={() => setResetting(null)}>
          <p>سيعود العد والدورات المكتملة إلى الصفر.</p>
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={() => setResetting(null)}>إبقاء</button>
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                setTallies((t) => t.map((i) => (i.id === resetting.id ? { ...i, count: 0, rounds: 0 } : i)));
                setResetting(null);
                notify('صُفّر العداد');
              }}
            >
              صفّر
            </button>
          </div>
        </Sheet>
      )}
      {cancelling && (
        <Sheet title="إلغاء المساهمة؟" onClose={() => setCancelling(null)}>
          <p>سيعود هذا المقدار إلى المتبقي من الاحتياج.</p>
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={() => setCancelling(null)}>إبقاء</button>
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                setGifts((list) => list.filter((g) => g.id !== cancelling.id));
                setCancelling(null);
                notify('أُلغيت المساهمة');
              }}
            >
              ألغِ المساهمة
            </button>
          </div>
        </Sheet>
      )}
      {deleting && (
        <Sheet title={`حذف «${deleting.label}»؟`} onClose={() => setDeleting(null)}>
          <p>يُحذف العداد وما عُدّ فيه.</p>
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={() => setDeleting(null)}>إبقاء</button>
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                setTallies((t) => t.filter((i) => i.id !== deleting.id));
                setDeleting(null);
                notify('حُذف العداد');
              }}
            >
              احذف
            </button>
          </div>
        </Sheet>
      )}
      <Toast toast={toast} />
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      overlay={<div className={x.overlay}>{overlay}</div>}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>محراب</p>
          <p>
            <b>{MOSQUE}</b>
          </p>
          <p>{DISTRICT}</p>
          <p>{hijri(today())}</p>
          <table>
            <caption>الإقامة اليوم</caption>
            <tbody>
              {timesFor(today(), city).map((p) =>
                p.iqama === null ? null : (
                  <tr key={p.id}>
                    <th scope="row">{p.name}</th>
                    <td>{timeLabel(p.at + p.iqama)}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      }
      tabs={
        <nav className={x.tabbar} aria-label="أقسام التطبيق">
          {PAGES.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={page === p}>
              {TITLES[p]}
              {p === 'news' && unread > 0 && <span aria-label={`${unread} غير مقروء`}>{unread}</span>}
            </Link>
          ))}
        </nav>
      }
    >
      {page === 'times' && <Times city={city} setCity={setCity} alerts={alerts} setAlerts={setAlerts} reminders={reminders} href={href} go={go} notify={notify} />}
      {page === 'counter' && <Counter activeId={activeTally} setActiveId={setActiveTally} askDelete={setDeleting} tallies={tallies} setTallies={setTallies} notify={notify} openNew={() => setAdding(true)} askReset={setResetting} />}
      {page === 'lessons' && !param && <Lessons city={city} reminders={reminders} href={href} go={go} />}
      {page === 'lessons' && param && (lesson ? (
        <LessonDetail city={city} key={lesson.id} lesson={lesson} lead={reminders[lesson.id]} onRemind={(lead) => remind(lesson.id, lead)} href={href} go={go} />
      ) : (
        <Missing to={href('lessons')} go={() => go('lessons')} what="الدرس" />
      ))}
      {page === 'needs' && (!param || param === 'mine') && <Needs key={param} startMine={param === 'mine'} notify={notify} gifts={gifts} href={href} go={go} askCancel={setCancelling} />}
      {page === 'needs' && param && param !== 'mine' && (need ? (
        <NeedDetail key={need.id} need={need} gifts={gifts} onGive={give} href={href} go={go} />
      ) : (
        <Missing to={href('needs')} go={() => go('needs')} what="الاحتياج" />
      ))}
      {page === 'news' && (
        <NewsList
          waterDone={totalFor(NEEDS[0], gifts) >= NEEDS[0].goal}
          read={read}
          onRead={(id) => setRead((r) => (r.includes(id) ? r : [...r, id]))}
          onReadAll={() => setRead(NEWS.map((n) => n.id))}
          href={href}
          go={go}
        />
      )}
    </PhoneStage>
  );
}
