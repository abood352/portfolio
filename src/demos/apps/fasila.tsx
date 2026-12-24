import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/rubik/800.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './fasila.module.css';
import { PhoneStage, Sheet, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['requests', 'request', 'match', 'book', 'card'] as const;
type Page = (typeof PAGES)[number];

/* waiting period used by this prototype only */
const GAP = 90;

/* ───────── blood types ───────── */
const TYPES = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;
type Blood = (typeof TYPES)[number];
type Direction = 'give' | 'take';

const antigens = (t: Blood) => [t.includes('A') && 'A', t.includes('B') && 'B', t.endsWith('+') && 'Rh'].filter((a): a is string => !!a);
const canGive = (donor: Blood, patient: Blood) => antigens(donor).every((a) => antigens(patient).includes(a));
const matches = (focus: Blood, other: Blood, dir: Direction) => (dir === 'give' ? canGive(focus, other) : canGive(other, focus));

/* ───────── data ───────── */
interface Center {
  id: string;
  name: string;
  city: string;
  area: string;
  km: number;
  hours: string;
  phone: string;
  /** slot start times, minutes after midnight */
  slots: number[];
}

const WEEK = 'السبت إلى الخميس';

const CENTERS: Center[] = [
  { id: 'c-olaya', name: 'مركز العليا للتبرع', city: 'الرياض', area: 'حي العليا', km: 3.2, hours: `${WEEK} 7:30 ص - 9:00 م`, phone: '011 000 4127', slots: [465, 555, 690, 795, 975, 1065, 1185] },
  { id: 'c-rawda', name: 'بنك دم الروضة', city: 'الرياض', area: 'حي الروضة', km: 9.8, hours: `${WEEK} 8:15 ص - 4:45 م`, phone: '011 000 7350', slots: [510, 585, 675, 765, 855, 945] },
  { id: 'c-shati', name: 'مركز الشاطئ للتبرع', city: 'جدة', area: 'حي الشاطئ', km: 4.5, hours: `${WEEK} 9:30 ص - 9:30 م`, phone: '012 000 2284', slots: [585, 720, 975, 1095, 1215] },
  { id: 'c-faisal', name: 'وحدة الفيصلية', city: 'الدمام', area: 'حي الفيصلية', km: 6.1, hours: `${WEEK} 7:45 ص - 3:30 م`, phone: '', slots: [480, 570, 660, 765, 870] },
];

const CITIES = [...new Set(CENTERS.map((c) => c.city))];
const phoneLabel = (c: Center) => c.phone || 'لا يوجد رقم';

type Urgency = 'critical' | 'urgent' | 'week';

interface Need {
  id: string;
  ref: string;
  hospital: string;
  ward: string;
  type: Blood;
  centerId: string;
  units: number;
  pledged: number;
  urgency: Urgency;
  hoursAgo: number;
  note: string;
}

const NOTE = 'مطلوب كريات دم حمراء. اذكر رقم الطلب عند الاستقبال.';

const NEEDS: Need[] = [
  { id: 'req-311', ref: 'BB-RUH-24-1242', hospital: 'مستشفى الواحة التخصصي', ward: 'العناية المركزة', type: 'A+', centerId: 'c-olaya', units: 7, pledged: 2, urgency: 'critical', hoursAgo: 1, note: NOTE },
  { id: 'req-309', ref: 'BB-RUH-24-1239', hospital: 'مستشفى النخيل العام', ward: 'قسم الولادة', type: 'O+', centerId: 'c-rawda', units: 3, pledged: 1, urgency: 'urgent', hoursAgo: 7, note: NOTE },
  { id: 'req-304', ref: 'BB-RUH-24-1203', hospital: 'مجمع السلامة الطبي', ward: '', type: 'B-', centerId: 'c-olaya', units: 3, pledged: 0, urgency: 'urgent', hoursAgo: 46, note: '' },
  { id: 'req-297', ref: 'BB-JED-24-0418', hospital: 'مدينة الربوة الطبية الجامعية - مبنى الإصابات', ward: 'الطوارئ', type: 'AB+', centerId: 'c-shati', units: 11, pledged: 6, urgency: 'week', hoursAgo: 29, note: NOTE },
  { id: 'req-288', ref: 'BB-DMM-24-0562', hospital: 'مستشفى الخليج المركزي', ward: 'الجراحة', type: 'O-', centerId: 'c-faisal', units: 11, pledged: 4, urgency: 'critical', hoursAgo: 4, note: NOTE },
  { id: 'req-296', ref: 'BB-RUH-24-1187', hospital: 'مستشفى الواحة التخصصي', ward: 'أورام الأطفال', type: 'B+', centerId: 'c-olaya', units: 3, pledged: 3, urgency: 'week', hoursAgo: 190, note: NOTE },
];

const URGENCY: Record<Urgency, { label: string; cls: string }> = {
  critical: { label: 'حرج', cls: x.critical },
  urgent: { label: 'عاجل', cls: x.urgent },
  week: { label: 'خلال الأسبوع', cls: x.week },
};

interface Booking {
  id: string;
  centerId: string;
  date: string;
  minutes: number;
  needId: string;
}

interface Donation {
  id: string;
  ref: string;
  date: string;
  centerId: string;
  needId: string;
}

const seedHistory = (): Donation[] =>
  [97, 214, 398, 561].map((ago, i) => ({
    id: `d-${i}`,
    ref: `DN-0${[73418, 68052, 61907, 49263][i]}`,
    date: addDays(localIso(), -ago),
    centerId: ['c-olaya', 'c-rawda', '', 'c-olaya'][i],
    needId: '',
  }));

/* donation counts the card counts towards */
const MILESTONES = [1, 3, 5, 10];

interface Profile {
  name: string;
  city: string;
  /** true until the visitor replaces the seeded card */
  sample: boolean;
}

const SAMPLE_PROFILE: Profile = { name: 'ريان القحطاني', city: 'الرياض', sample: true };

const QUESTIONS: { id: string; text: string; want: boolean; why: string }[] = [
  { id: 'age', text: 'هل عمرك بين 18 و65 سنة؟', want: true, why: 'العمر خارج المدى المعتمد.' },
  { id: 'weight', text: 'هل وزنك 50 كجم أو أكثر؟', want: true, why: 'الوزن أقل من الحد المعتمد.' },
  { id: 'rest', text: 'هل نمت جيداً وتناولت وجبة اليوم؟', want: true, why: 'نم وتناول وجبة ثم أعد الأسئلة.' },
  { id: 'fever', text: 'هل أصبت بحمّى أو عدوى خلال الأسبوعين الماضيين؟', want: false, why: 'انتظر حتى التعافي.' },
  { id: 'surgery', text: 'هل أجريت عملية أو وشماً خلال الأشهر الستة الماضية؟', want: false, why: 'يلزم مرور مدة أطول قبل التبرع.' },
];

interface QuizResult {
  date: string;
  fails: string[];
}

const taken = (centerId: string, date: string, minutes: number) =>
  ([...`${centerId}${date}`].reduce((a, c) => a + c.charCodeAt(0), 0) + minutes / 30) % 4 === 0;

const daysWord = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
const longDate = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });
const centerOf = (id: string) => CENTERS.find((c) => c.id === id);
/* older links and saved bookings still resolve */
const OLD_IDS: Record<string, string> = { 'req-308': 'req-309', 'req-305': 'req-304', 'req-302': 'req-297', 'req-299': 'req-288' };
const needOf = (id: string) => NEEDS.find((n) => n.id === (OLD_IDS[id] ?? id));
const centerName = (id: string) => centerOf(id)?.name ?? 'مركز غير مسجل';
const unitsWord = (n: number) => arCount(n, 'وحدة واحدة', 'وحدتان', 'وحدات', 'وحدة');
const placeOf = (n: Need) => [n.ward, centerOf(n.centerId)?.city].filter(Boolean).join('، ');
const ageOf = (hours: number) =>
  hours < 24 ? arCount(hours, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : arCount(Math.floor(hours / 24), 'يوم', 'يومين', 'أيام', 'يوماً');

/* calendar date in the visitor's timezone (the shared helper is UTC) */
const localIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/* centres are closed on Fridays */
const nextOpen = (iso: string) => (new Date(`${iso}T00:00:00`).getDay() === 5 ? addDays(iso, 1) : iso);
const openDays = (from: string, count: number) => {
  const days = [nextOpen(from)];
  while (days.length < count) days.push(nextOpen(addDays(days[days.length - 1], 1)));
  return days;
};

function calendarFile(booking: Booking) {
  const center = centerOf(booking.centerId);
  const need = needOf(booking.needId);
  const stamp = (minutes: number) =>
    `${booking.date.replace(/-/g, '')}T${String(Math.floor(minutes / 60)).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}00`;
  const text = (value: string) => value.replace(/[\\;,]/g, '\\$&');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//fasila//booking//AR',
    'BEGIN:VEVENT',
    `UID:${booking.id}@fasila`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${stamp(booking.minutes)}`,
    `DTEND:${stamp(booking.minutes + 45)}`,
    `SUMMARY:${text(`تبرع بالدم: ${centerName(booking.centerId)}`)}`,
    `LOCATION:${text(center ? `${center.name}، ${center.area}، ${center.city}` : '')}`,
    ...(need ? [`DESCRIPTION:${text(`رقم الطلب ${need.ref}`)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
}

function downloadCalendar(booking: Booking) {
  const url = URL.createObjectURL(calendarFile(booking));
  const a = document.createElement('a');
  a.href = url;
  a.download = `fasila-${booking.date}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const shareText = (need: Need, remaining: number) => {
  const center = centerOf(need.centerId)!;
  return [
    `طلب دم ${need.ref}`,
    `الفصيلة: ${need.type} (كريات دم حمراء)`,
    remaining > 0 ? `باقي: ${unitsWord(remaining)}` : 'اكتمل العدد',
    `المستشفى: ${need.hospital}`,
    `مكان التبرع: ${center.name}، ${center.area}، ${center.city}`,
    `الأوقات: ${center.hours}`,
    `الهاتف: ${phoneLabel(center)}`,
  ].join('\n');
};

/* ───────── small pieces ───────── */
function Ltr({ children }: { children: string }) {
  return <bdi dir="ltr">{children}</bdi>;
}

/* one above the highest reference in the log, so deleting never repeats a number */
const nextRef = (list: Donation[]) => `DN-0${Math.max(73418, ...list.map((d) => Number(d.ref.slice(3)) || 0)) + 1}`;

/* laid out like the group label on a blood bag: Rh negative is printed outlined */
function BagLabel({ type, big }: { type: Blood; big?: boolean }) {
  const negative = type.endsWith('-');
  const group = type.slice(0, -1);
  return (
    <span className={`${x.bag} ${big ? x.bagBig : ''}`} role="img" aria-label={`فصيلة ${group} ${negative ? 'سالب' : 'موجب'}`} dir="ltr">
      <b className={negative ? x.hollow : undefined}>{group}</b>
      <small>Rh {negative ? 'NEG' : 'POS'}</small>
    </span>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* why a red cell transfer between the chosen type and this row is not possible */
function reason(focus: Blood, other: Blood, dir: Direction) {
  const donor = dir === 'give' ? focus : other;
  const patient = dir === 'give' ? other : focus;
  const extra = antigens(donor)
    .filter((a) => !antigens(patient).includes(a))
    .map((a) => (a === 'Rh' ? 'العامل Rh' : `مستضد ${a}`))
    .join(' و');
  return `${dir === 'give' ? 'لا يحمل' : 'يحمل'} ${extra}`;
}

/* ───────── pages ───────── */
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function Requests({ mine, wait, nextDate, pledgedOf, nav }: { mine: Blood; wait: number; nextDate: string; pledgedOf: (n: Need) => number; nav: Nav }) {
  const [onlyMine, setOnlyMine] = useState(true);
  const [city, setCity] = useState('');
  const [query, setQuery] = useState('');
  const rank: Record<Urgency, number> = { critical: 0, urgent: 1, week: 2 };
  const list = NEEDS.filter((n) => {
    const center = centerOf(n.centerId);
    return (
      (!onlyMine || canGive(mine, n.type)) &&
      (!city || center?.city === city) &&
      (!query.trim() || `${n.hospital} ${n.ward} ${n.ref}`.toLowerCase().includes(query.trim().toLowerCase()))
    );
  }).sort((a, b) => Number(pledgedOf(a) >= a.units) - Number(pledgedOf(b) >= b.units) || rank[a.urgency] - rank[b.urgency] || a.hoursAgo - b.hoursAgo);

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>طلبات الدم</h1>
        <p>
          {wait > 0 ? `التبرع القادم من ${gDate(nextDate)}` : 'يمكن الحجز الآن'}
          <Link className={x.textLink} to={nav.href('match')} go={() => nav.go('match')}>
            فصيلتي <Ltr>{mine}</Ltr>
          </Link>
        </p>
      </header>

      <div className={x.filters}>
        <label>
          <span className={x.hidden}>بحث</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="المستشفى أو رقم الطلب" />
        </label>
        <div className={x.group}>
          <label className={x.row}>
            <span>المدينة</span>
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">كل المدن</option>
              {CITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className={x.row}>
            <span>المتوافقة مع فصيلتي فقط</span>
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
          </label>
        </div>
      </div>

      {list.length === 0 ? (
        <Blank
          title="لا توجد طلبات بهذه الخيارات"
          hint="غيّر المدينة أو اعرض كل الفصائل."
          action={
            <button
              type="button"
              className={x.btn}
              onClick={() => {
                setOnlyMine(false);
                setCity('');
                setQuery('');
              }}
            >
              مسح خيارات البحث
            </button>
          }
        />
      ) : (
        <ul className={x.group}>
          {list.map((n) => {
            const u = URGENCY[n.urgency];
            return (
              <li key={n.id}>
                <Link className={x.need} to={nav.href('request', n.id)} go={() => nav.go('request', n.id)}>
                  <BagLabel type={n.type} />
                  <span className={x.needText}>
                    <strong>{n.hospital}</strong>
                    <small>{placeOf(n)}</small>
                    <small>
                      <span className={u.cls}>{u.label}</span>
                      {pledgedOf(n) >= n.units ? '، اكتمل العدد' : `، ${pledgedOf(n)} من ${n.units} ${n.units <= 10 ? 'وحدات' : 'وحدة'}`}
                    </small>
                  </span>
                  <Icon name="chevL" className={x.chev} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Back({ label, to, go }: { label: string; to: string; go: () => void }) {
  return (
    <Link className={x.back} to={to} go={go}>
      <Icon name="arrowR" size={18} />
      {label}
    </Link>
  );
}

function Missing({ title, reason, nav }: { title: string; reason: string; nav: Nav }) {
  return (
    <div className={x.page}>
      <h1>{title}</h1>
      <Blank
        title={reason}
        action={
          <Link className={`${x.btn} ${x.primary}`} to={nav.href('requests')} go={() => nav.go('requests')}>
            العودة إلى الطلبات
          </Link>
        }
      />
    </div>
  );
}

function Detail({ need, mine, city, pledged, booked, nav, onCopy }: { need: Need; mine: Blood; city: string; pledged: number; booked: boolean; nav: Nav; onCopy: () => void }) {
  const center = centerOf(need.centerId)!;
  const ok = canGive(mine, need.type);
  const covered = pledged >= need.units;
  const u = URGENCY[need.urgency];
  return (
    <div className={x.page}>
      <Back label="كل الطلبات" to={nav.href('requests')} go={() => nav.go('requests')} />
      <header className={x.detailHead}>
        <BagLabel type={need.type} big />
        <div>
          <h1>{need.hospital}</h1>
          {need.ward && <p>{need.ward}</p>}
          <p className={u.cls}>{u.label}</p>
        </div>
      </header>

      {need.note && <p>{need.note}</p>}

      <dl className={x.group}>
        <div>
          <dt>الوحدات</dt>
          <dd>{covered ? 'اكتمل العدد' : `باقي ${unitsWord(need.units - pledged)} من ${need.units}`}</dd>
        </div>
        <div>
          <dt>رقم الطلب</dt>
          <dd>
            <Ltr>{need.ref}</Ltr>
          </dd>
        </div>
        <div>
          <dt>مكان التبرع</dt>
          <dd>{center.name}</dd>
        </div>
        <div>
          <dt>العنوان</dt>
          <dd>
            {center.area}، {center.city}
          </dd>
        </div>
        <div>
          <dt>الأوقات</dt>
          <dd>{center.hours}</dd>
        </div>
        <div>
          <dt>هاتف المركز</dt>
          <dd>{center.phone ? <Ltr>{center.phone}</Ltr> : phoneLabel(center)}</dd>
        </div>
        {center.city === city && (
          <div>
            <dt>المسافة التقريبية</dt>
            <dd>
              <span className={x.num}>{center.km}</span> كم
            </dd>
          </div>
        )}
        <div>
          <dt>نُشر الطلب</dt>
          <dd>قبل {ageOf(need.hoursAgo)}</dd>
        </div>
      </dl>

      <div className={`${x.verdict} ${ok ? x.verdictOk : x.verdictNo}`}>
        <Icon name={ok ? 'check' : 'x'} />
        <p>
          فصيلتك{' '}
          <Ltr>{mine}</Ltr>
          {ok ? ' تناسب هذا الطلب. المركز يؤكد الأهلية.' : ' لا تناسب هذا الطلب. انسخ الطلب وأرسله لمن تناسبه فصيلته.'}
        </p>
      </div>

      <button type="button" className={`${x.btn} ${x.sm} ${x.copy}`} onClick={onCopy}>
        نسخ للواتساب
      </button>

      {booked ? (
        <Link className={`${x.btn} ${x.primary} ${x.cta}`} to={nav.href('card')} go={() => nav.go('card')}>
          عرض الموعد
        </Link>
      ) : covered ? (
        <p className={x.lead}>اكتمل العدد. لا يُحجز لهذا الطلب.</p>
      ) : ok ? (
        <Link className={`${x.btn} ${x.primary} ${x.cta}`} to={nav.href('book', need.id)} go={() => nav.go('book', need.id)}>
          احجز للطلب
        </Link>
      ) : (
        <Link className={`${x.btn} ${x.cta}`} to={nav.href('match')} go={() => nav.go('match')}>
          اعرض التوافق
        </Link>
      )}
    </div>
  );
}

function Match({ mine, onMine }: { mine: Blood; onMine: (t: Blood) => void }) {
  const [focus, setFocus] = useState<Blood>(mine);
  const [dir, setDir] = useState<Direction>('give');
  const found = TYPES.filter((t) => matches(focus, t, dir));
  return (
    <div className={x.page}>
      <h1>توافق الفصائل</h1>
      <div className={x.dirs} role="group" aria-label="اتجاه التبرع">
        {(['give', 'take'] as const).map((d) => (
          <button key={d} type="button" aria-pressed={dir === d} onClick={() => setDir(d)}>
            {d === 'give' ? 'لمن أعطي' : 'ممن أستقبل'}
          </button>
        ))}
      </div>

      <div className={x.types} role="group" aria-label="الفصيلة">
        {TYPES.map((t) => (
          <button key={t} type="button" aria-pressed={focus === t} onClick={() => setFocus(t)}>
            <Ltr>{t}</Ltr>
          </button>
        ))}
      </div>

      <p className={x.hidden} aria-live="polite">
        صاحب الفصيلة {focus} {dir === 'give' ? 'يعطي' : 'يستقبل من'} {found.join('، ')}
      </p>

      {[true, false].map((fits) => {
        const rows = TYPES.filter((t) => found.includes(t) === fits);
        if (rows.length === 0) return null;
        return (
          <section key={String(fits)}>
            <h2>{fits ? 'متوافقة' : 'غير متوافقة'}</h2>
            <ul className={x.group}>
              {rows.map((t) => (
                <li key={t}>
                  <button type="button" className={x.typeRow} onClick={() => setFocus(t)}>
                    <BagLabel type={t} />
                    <span>{fits ? (dir === 'give' ? 'يستقبل منك' : 'يعطيك') : reason(focus, t, dir)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <label className={x.mineField}>
        <span>فصيلة دمي المسجلة</span>
        <select
          value={mine}
          onChange={(e) => {
            const t = e.target.value as Blood;
            onMine(t);
            setFocus(t);
          }}
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <p className={x.disclaimer}>عرض مبسّط لتوافق خلايا الدم الحمراء. الفحص المخبري في المركز هو المرجع.</p>
    </div>
  );
}

function Quiz({ onDone }: { onDone: (fails: string[]) => void }) {
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (QUESTIONS.some((q) => answers[q.id] === undefined)) return;
    onDone(QUESTIONS.filter((q) => answers[q.id] !== q.want).map((q) => q.id));
  };
  return (
    <form onSubmit={submit} className={x.quiz} noValidate>
      {QUESTIONS.map((q) => (
        <fieldset key={q.id}>
          <legend>{q.text}</legend>
          <div className={x.yesno}>
            {[true, false].map((v) => (
              <label key={String(v)}>
                <input type="radio" name={q.id} checked={answers[q.id] === v} onChange={() => setAnswers({ ...answers, [q.id]: v })} />
                <span>{v ? 'نعم' : 'لا'}</span>
              </label>
            ))}
          </div>
          {tried && answers[q.id] === undefined && (
            <p className={x.error} role="alert">
              اختر إجابة لهذا السؤال.
            </p>
          )}
        </fieldset>
      ))}
      <button type="submit" className={`${x.btn} ${x.primary} ${x.cta}`}>
        اعرض النتيجة
      </button>
    </form>
  );
}

function Book({
  need,
  initialCenter,
  earliest,
  city,
  booking,
  quiz,
  nav,
  openQuiz,
  onBook,
}: {
  need: Need | undefined;
  initialCenter: string;
  earliest: string;
  city: string;
  booking: Booking | null;
  quiz: QuizResult | null;
  nav: Nav;
  openQuiz: () => void;
  onBook: (b: Omit<Booking, 'id'>) => void;
}) {
  const [centerId, setCenterId] = useState(initialCenter);
  const [day, setDay] = useState(earliest);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const center = centerOf(centerId);
  const passed = !!quiz && quiz.fails.length === 0;

  if (booking) {
    return (
      <div className={x.page}>
        <h1>حجز موعد</h1>
        <Blank
          title="لديك موعد قائم"
          hint={`${longDate(booking.date)} الساعة ${timeLabel(booking.minutes)}. ألغِ الموعد من بطاقتي لحجز غيره.`}
          action={
            <Link className={`${x.btn} ${x.primary}`} to={nav.href('card')} go={() => nav.go('card')}>
              فتح بطاقتي
            </Link>
          }
        />
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!center || minutes === null || !passed) return;
    run(() => onBook({ centerId, date: day, minutes, needId: need?.id ?? '' }));
  };

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <h1>حجز موعد</h1>
      {need ? (
        <p className={x.lead}>
          لطلب {need.hospital}، فصيلة <Ltr>{need.type}</Ltr>
        </p>
      ) : (
        <p className={x.lead}>تبرع عام لمخزون المركز.</p>
      )}

      <fieldset>
        <legend>المركز</legend>
        <div className={x.group}>
          {CENTERS.map((c) => (
          <label key={c.id} className={x.center}>
            <input
              type="radio"
              name="center"
              checked={centerId === c.id}
              onChange={() => {
                setCenterId(c.id);
                setMinutes(null);
              }}
            />
            <span>
              <strong>{c.name}</strong>
              <small>
                {c.city}
                {c.city === city && `، ${c.km} كم`}
              </small>
              <small>{c.hours}</small>
              <small>{c.phone ? <Ltr>{c.phone}</Ltr> : phoneLabel(c)}</small>
            </span>
          </label>
        ))}
        </div>
        {tried && !center && (
          <p className={x.error} role="alert">
            اختر مركز التبرع.
          </p>
        )}
      </fieldset>

      <fieldset>
        <legend>اليوم</legend>
        <div className={x.days}>
          {openDays(earliest, 7).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={day === d}
              onClick={() => {
                setDay(d);
                setMinutes(null);
              }}
            >
              <small>{gDate(d, { weekday: 'short' })}</small>
              <b>{gDate(d, { day: 'numeric' })}</b>
              <small>{gDate(d, { month: 'short' })}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>الوقت</legend>
        {center ? (
          <div className={x.times}>
            {center.slots.map((m) => {
              const full = taken(center.id, day, m);
              return (
                <button key={m} type="button" disabled={full} aria-pressed={minutes === m} onClick={() => setMinutes(m)}>
                  {timeLabel(m)}
                  {full && <small>محجوز</small>}
                </button>
              );
            })}
          </div>
        ) : (
          <p className={x.lead}>اختر المركز لتظهر الأوقات.</p>
        )}
        {tried && center && minutes === null && (
          <p className={x.error} role="alert">
            اختر وقت الموعد.
          </p>
        )}
      </fieldset>

      <div className={`${x.verdict} ${passed ? x.verdictOk : x.verdictNo}`}>
        <Icon name={passed ? 'check' : 'shield'} />
        <div>
          <p>{!quiz ? 'أجب عن أسئلة الأهلية قبل الحجز.' : passed ? 'الفحص المبدئي مكتمل. المركز يؤكد الأهلية.' : 'لا يمكن الحجز اليوم بحسب الإجابات. المركز يؤكد الأهلية.'}</p>
          {quiz && !passed && (
            <ul className={x.reasons}>
              {QUESTIONS.filter((q) => quiz.fails.includes(q.id)).map((q) => (
                <li key={q.id}>{q.why}</li>
              ))}
            </ul>
          )}
          <button type="button" className={`${x.btn} ${x.sm}`} onClick={openQuiz}>
            {quiz ? 'أعد الأسئلة' : 'ابدأ الأسئلة'}
          </button>
        </div>
      </div>
      {tried && !passed && (
        <p className={x.error} role="alert">
          أكمل أسئلة الأهلية لإتمام الحجز.
        </p>
      )}

      <button type="submit" className={`${x.btn} ${x.primary} ${x.cta}`} disabled={pending}>
        {pending ? 'جارٍ الحجز' : 'احجز'}
      </button>
    </form>
  );
}

function ProfileForm({ profile, mine, onSave }: { profile: Profile; mine: Blood; onSave: (p: Profile, type: Blood) => void }) {
  const [name, setName] = useState(profile.sample ? '' : profile.name);
  const [city, setCity] = useState(profile.city);
  const [type, setType] = useState<Blood>(mine);
  const [tried, setTried] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (name.trim()) onSave({ name: name.trim(), city, sample: false }, type);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label>
        <span>الاسم</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} aria-invalid={tried && !name.trim()} />
      </label>
      {tried && !name.trim() && (
        <p className={x.error} role="alert">
          اكتب الاسم.
        </p>
      )}
      <label>
        <span>المدينة</span>
        <select value={city} onChange={(e) => setCity(e.target.value)}>
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        <span>الفصيلة</span>
        <select value={type} onChange={(e) => setType(e.target.value as Blood)}>
          {TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <button type="submit" className={`${x.btn} ${x.primary} ${x.cta}`}>
        احفظ
      </button>
    </form>
  );
}

function PastForm({ today, onAdd }: { today: string; onAdd: (date: string, centerId: string) => void }) {
  const [date, setDate] = useState('');
  const [centerId, setCenterId] = useState('');
  const [tried, setTried] = useState(false);
  const valid = !!date && date <= today;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (valid) onAdd(date, centerId);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label>
        <span>تاريخ التبرع</span>
        <input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={tried && !valid} />
      </label>
      {tried && !valid && (
        <p className={x.error} role="alert">
          اختر تاريخاً لا يتجاوز اليوم.
        </p>
      )}
      <label>
        <span>المركز</span>
        <select value={centerId} onChange={(e) => setCenterId(e.target.value)}>
          <option value="">مركز غير مسجل</option>
          {CENTERS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={`${x.btn} ${x.primary} ${x.cta}`}>
        أضف
      </button>
    </form>
  );
}

function CardPage({
  mine,
  profile,
  today,
  wait,
  nextDate,
  booking,
  history,
  nav,
  onCancel,
  onDone,
  onEdit,
  onAddPast,
  onDelete,
}: {
  mine: Blood;
  profile: Profile;
  today: string;
  wait: number;
  nextDate: string;
  booking: Booking | null;
  history: Donation[];
  nav: Nav;
  onCancel: () => void;
  onDone: () => void;
  onEdit: () => void;
  onAddPast: () => void;
  onDelete: (d: Donation) => void;
}) {
  const count = history.length;
  const next = MILESTONES.find((m) => m > count);
  const need = booking ? needOf(booking.needId) : undefined;
  const due = !!booking && today >= booking.date;
  return (
    <div className={x.page}>
      <h1>بطاقتي</h1>

      <section aria-label="بطاقة المتبرع">
        <dl className={x.group}>
          <div>
            <dt>الاسم</dt>
            <dd>{profile.name || 'بلا اسم'}</dd>
          </div>
          {profile.sample && (
            <div>
              <dt>رقم المتبرع</dt>
              <dd className={x.num}>FS-48217</dd>
            </div>
          )}
          <div>
            <dt>المدينة</dt>
            <dd>{profile.city}</dd>
          </div>
          <div>
            <dt>الفصيلة</dt>
            <dd>
              <BagLabel type={mine} />
            </dd>
          </div>
          <div>
            <dt>التبرعات</dt>
            <dd>{count === 0 ? 'لا تبرعات مسجلة' : arCount(count, 'تبرع واحد مسجل', 'تبرعان مسجلان', 'تبرعات مسجلة', 'تبرعاً مسجلاً')}</dd>
          </div>
        </dl>
        <button type="button" className={x.textBtn} onClick={onEdit}>
          تعديل بياناتي
        </button>
      </section>

      <section>
        <dl className={x.group}>
          <div>
            <dt>التبرع القادم</dt>
            <dd>{wait > 0 ? longDate(nextDate) : 'يمكن الحجز الآن'}</dd>
          </div>
        </dl>
        <p className={x.disclaimer}>
          {wait > 0 ? `باقي ${daysWord(wait)}.` : count ? `مرّ ${GAP} يوماً أو أكثر على آخر تبرع.` : 'لا يوجد تبرع سابق في السجل.'} المركز يؤكد الأهلية.
        </p>
      </section>

      <section>
        <h2>موعدي القادم</h2>
        {booking ? (
          <div className={x.ticket}>
            <strong>{longDate(booking.date)}</strong>
            <b>{timeLabel(booking.minutes)}</b>
            <p>
              {centerName(booking.centerId)}
              {need ? `، لطلب ${need.hospital}` : ''}
            </p>
            {need && !canGive(mine, need.type) && (
              <p className={x.error} role="alert">
                فصيلتك <Ltr>{mine}</Ltr> لا تناسب هذا الطلب. ألغِ الموعد أو عدّل الفصيلة.
              </p>
            )}
            <button type="button" className={`${x.btn} ${x.calendar}`} onClick={() => downloadCalendar(booking)}>
              إضافة إلى التقويم
            </button>
            <div className={x.actions}>
              <button type="button" className={`${x.btn} ${x.primary}`} onClick={onDone} disabled={!due}>
                سجّل التبرع
              </button>
              <button type="button" className={`${x.btn} ${x.danger}`} onClick={onCancel}>
                ألغِ الموعد
              </button>
            </div>
            {!due && <p className={x.disclaimer}>يُسجَّل التبرع ابتداءً من {gDate(booking.date)}.</p>}
          </div>
        ) : (
          <Blank
            title="لا يوجد موعد محجوز"
            hint="اختر مركزاً ووقتاً."
            action={
              <Link className={`${x.btn} ${x.primary}`} to={nav.href('book')} go={() => nav.go('book')}>
                احجز
              </Link>
            }
          />
        )}
      </section>

      <div className={`${x.group} ${x.row}`}>{next ? `بقي ${arCount(next - count, 'تبرع واحد', 'تبرعان', 'تبرعات', 'تبرعاً')} لإكمال ${next}` : 'اكتملت المحطات'}</div>

      <section>
        <h2>سجل التبرعات</h2>
        {history.length === 0 ? (
          <Blank title="السجل فارغ" hint="أضف تبرعاً سابقاً ليُحسب موعد التبرع القادم." />
        ) : (
          <ol className={`${x.group} ${x.history}`}>
            {history.map((d) => (
              <li key={d.id}>
                <strong>{gDate(d.date, { day: 'numeric', month: 'long', year: 'numeric' })}</strong>
                <span>{centerName(d.centerId)}</span>
                <small>
                  {needOf(d.needId)?.hospital ?? 'تبرع عام'}، <Ltr>{d.ref}</Ltr>
                </small>
                <button type="button" className={x.textBtn} onClick={() => onDelete(d)} aria-label={`احذف تبرع ${gDate(d.date)}`}>
                  احذف
                </button>
              </li>
            ))}
          </ol>
        )}
        <button type="button" className={x.btn} onClick={onAddPast}>
          إضافة تبرع سابق
        </button>
      </section>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { requests: 'طلبات الدم', request: 'تفاصيل الطلب', match: 'توافق الفصائل', book: 'حجز موعد', card: 'بطاقتي' };

const TABS: { id: Page; label: string; icon: IconName }[] = [
  { id: 'requests', label: 'الطلبات', icon: 'bell' },
  { id: 'match', label: 'التوافق', icon: 'refresh' },
  { id: 'book', label: 'موعد', icon: 'calendar' },
  { id: 'card', label: 'بطاقتي', icon: 'card' },
];

export default function Fasila() {
  const { page, param, go, href } = useRoute('fasila', PAGES, PAGES[0]);
  const [mine, setMine] = usePersisted<Blood>('fasila:type', 'O+');
  const [history, setHistory] = usePersisted<Donation[]>('fasila:donations', seedHistory);
  const [profile, setProfile] = usePersisted<Profile>('fasila:profile', SAMPLE_PROFILE);
  const [form, setForm] = useState<'profile' | 'past' | null>(null);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  const [booking, setBooking] = usePersisted<Booking | null>('fasila:booking', null);
  const [quiz, setQuiz] = usePersisted<QuizResult | null>('fasila:quiz', null);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState<'cancel' | 'done' | null>(null);
  const [toast, show] = useToast();
  useTitle(`فصيلة | ${TITLES[page]}`);

  // Seeded donations are d-0 to d-3; the visitor's donations, booking and answers stay.
  useStartBlank(() => {
    setHistory((list) => list.filter((d) => !/^d-[0-3]$/.test(d.id)));
    setProfile((p) => (p.sample ? { name: '', city: p.city, sample: false } : p));
    setUndo(null);
  });

  const nav: Nav = { href, go };
  const today = localIso();
  const sorted = [...history].sort((a, b) => b.date.localeCompare(a.date));
  const last = sorted[0]?.date;
  const nextDate = last ? addDays(last, GAP) : today;
  const wait = Math.max(0, daysBetween(today, nextDate));
  const tomorrow = addDays(today, 1);
  const earliest = nextOpen(nextDate > tomorrow ? nextDate : tomorrow);
  const todayQuiz = quiz && quiz.date === today ? quiz : null;
  const pledgedOf = (n: Need) =>
    Math.min(n.units, n.pledged + (booking?.needId === n.id ? 1 : 0) + history.filter((d) => d.needId === n.id).length);

  const bookNeed = page === 'book' ? needOf(param) : undefined;
  const bookCenter = bookNeed?.centerId ?? centerOf(param)?.id ?? '';

  const copy = (need: Need) => {
    const failed = () => show('تعذر النسخ. انسخ رقم الطلب يدوياً.', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(shareText(need, need.units - pledgedOf(need))).then(() => show('نُسخ الطلب'), failed);
  };
  const detail = (need: Need) => (
    <Detail need={need} mine={mine} city={profile.city} pledged={pledgedOf(need)} booked={booking?.needId === need.id} nav={nav} onCopy={() => copy(need)} />
  );

  const body = () => {
    switch (page) {
      case 'requests':
        return <Requests mine={mine} wait={wait} nextDate={nextDate} pledgedOf={pledgedOf} nav={nav} />;
      case 'request': {
        const need = needOf(param);
        if (!need) return <Missing title="الطلب غير موجود" reason="رقم الطلب غير موجود" nav={nav} />;
        return detail(need);
      }
      case 'match':
        return <Match mine={mine} onMine={setMine} />;
      case 'book':
        if (param && !bookCenter) return <Missing title="حجز موعد" reason="الرابط لا يطابق طلباً ولا مركزاً" nav={nav} />;
        if (bookNeed && (!canGive(mine, bookNeed.type) || pledgedOf(bookNeed) >= bookNeed.units)) return detail(bookNeed);
        return (
          <Book
            key={param}
            need={bookNeed}
            initialCenter={bookCenter}
            earliest={earliest}
            city={profile.city}
            booking={booking}
            quiz={todayQuiz}
            nav={nav}
            openQuiz={() => setSheet(true)}
            onBook={(b) => {
              setBooking({ ...b, id: uid() });
              setUndo(null);
              show('حُجز الموعد');
              go('card');
            }}
          />
        );
      case 'card':
        return (
          <CardPage
            mine={mine}
            profile={profile}
            today={today}
            wait={wait}
            nextDate={nextDate}
            booking={booking}
            history={sorted}
            nav={nav}
            onEdit={() => setForm('profile')}
            onAddPast={() => setForm('past')}
            onDelete={(d) => {
              setHistory((list) => list.filter((item) => item.id !== d.id));
              setUndo({ text: 'حُذف التبرع', restore: () => setHistory((list) => [...list, d]) });
            }}
            onCancel={() => setConfirm('cancel')}
            onDone={() => setConfirm('done')}
          />
        );
    }
  };

  const resolve = () => {
    if (!booking) return;
    if (confirm === 'done') {
      if (today < booking.date) return;
      const ref = nextRef(history);
      setHistory([{ id: booking.id, ref, date: booking.date, centerId: booking.centerId, needId: booking.needId }, ...history]);
      setQuiz(null);
      show('سُجّل التبرع');
    } else {
      const cancelled = booking;
      setUndo({ text: 'أُلغي الموعد', restore: () => setBooking(cancelled) });
    }
    setBooking(null);
    setConfirm(null);
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((tab) => (
            <Link key={tab.id} className={x.tab} to={href(tab.id)} go={() => go(tab.id)} current={(page === 'request' ? 'requests' : page) === tab.id}>
              <Icon name={tab.icon} size={22} />
              <span>
                {tab.label}
                {tab.id === 'card' && booking ? ' (1)' : ''}
              </span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {sheet && (
            <Sheet title="أسئلة الأهلية" onClose={() => setSheet(false)}>
              <Quiz
                onDone={(fails) => {
                  setQuiz({ date: today, fails });
                  setSheet(false);
                  show(fails.length ? 'لا يمكن الحجز اليوم' : 'الفحص المبدئي مكتمل', fails.length ? 'err' : 'ok');
                }}
              />
            </Sheet>
          )}
          {confirm && (
            <Sheet title={confirm === 'done' ? 'تسجيل إتمام التبرع' : 'إلغاء الموعد'} onClose={() => setConfirm(null)}>
              <p>
                {confirm === 'done'
                  ? `يُضاف التبرع إلى السجل بتاريخ الموعد، ويُحسب التبرع القادم بعد ${GAP} يوماً.`
                  : 'يُلغى الموعد ويعود الوقت متاحاً للحجز.'}
              </p>
              <div className={x.actions}>
                <button type="button" className={`${x.btn} ${confirm === 'done' ? x.primary : x.danger}`} onClick={resolve}>
                  {confirm === 'done' ? 'سجّل التبرع' : 'ألغِ الموعد'}
                </button>
                <button type="button" className={x.btn} onClick={() => setConfirm(null)}>
                  رجوع
                </button>
              </div>
            </Sheet>
          )}
          {form && (
            <Sheet title={form === 'profile' ? 'تعديل بياناتي' : 'إضافة تبرع سابق'} onClose={() => setForm(null)}>
              {form === 'profile' ? (
                <ProfileForm
                  profile={profile}
                  mine={mine}
                  onSave={(p, type) => {
                    setProfile(p);
                    setMine(type);
                    setForm(null);
                    show('حُفظت البيانات');
                  }}
                />
              ) : (
                <PastForm
                  today={today}
                  onAdd={(date, centerId) => {
                    const id = uid();
                    setHistory((list) => [...list, { id, ref: nextRef(list), date, centerId, needId: '' }]);
                    setForm(null);
                    show('أضيف التبرع');
                  }}
                />
              )}
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  undo.restore();
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body()}
    </PhoneStage>
  );
}
