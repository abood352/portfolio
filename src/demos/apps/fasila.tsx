import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '@fontsource/lalezar/400.css';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import x from './fasila.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
  /** slot start times, minutes after midnight */
  slots: number[];
}

const CENTERS: Center[] = [
  { id: 'c-olaya', name: 'مركز العليا للتبرع', city: 'الرياض', area: 'حي العليا', km: 3.2, hours: '8 صباحاً إلى 8 مساءً', slots: [510, 600, 690, 780, 960, 1050, 1140] },
  { id: 'c-rawda', name: 'بنك دم الروضة', city: 'الرياض', area: 'حي الروضة', km: 9.8, hours: '9 صباحاً إلى 5 مساءً', slots: [540, 600, 660, 780, 840, 930] },
  { id: 'c-shati', name: 'مركز الشاطئ للتبرع', city: 'جدة', area: 'حي الشاطئ', km: 4.5, hours: '10 صباحاً إلى 9 مساءً', slots: [600, 720, 960, 1080, 1170] },
  { id: 'c-faisal', name: 'وحدة الفيصلية', city: 'الدمام', area: 'حي الفيصلية', km: 6.1, hours: '8 صباحاً إلى 4 مساءً', slots: [480, 570, 660, 750, 870] },
];

type Urgency = 'critical' | 'urgent' | 'week';

interface Need {
  id: string;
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

const NEEDS: Need[] = [
  { id: 'req-311', hospital: 'مستشفى الواحة التخصصي', ward: 'العناية المركزة', type: 'A+', centerId: 'c-olaya', units: 6, pledged: 2, urgency: 'critical', hoursAgo: 2, note: 'مريض بعد حادث سير يحتاج إلى وحدات خلال هذا اليوم.' },
  { id: 'req-308', hospital: 'مستشفى النخيل العام', ward: 'قسم الولادة', type: 'O+', centerId: 'c-rawda', units: 4, pledged: 1, urgency: 'urgent', hoursAgo: 5, note: 'تعويض وحدات صُرفت لحالة ولادة متعسرة.' },
  { id: 'req-305', hospital: 'مجمع السلامة الطبي', ward: 'أمراض الدم', type: 'B-', centerId: 'c-olaya', units: 3, pledged: 0, urgency: 'urgent', hoursAgo: 9, note: 'مريضة تحتاج إلى نقل دم دوري هذا الأسبوع.' },
  { id: 'req-302', hospital: 'مستشفى الكورنيش', ward: 'الطوارئ', type: 'AB+', centerId: 'c-shati', units: 5, pledged: 3, urgency: 'week', hoursAgo: 20, note: 'رفع مخزون الطوارئ قبل نهاية الأسبوع.' },
  { id: 'req-299', hospital: 'مستشفى الخليج المركزي', ward: 'الجراحة', type: 'O-', centerId: 'c-faisal', units: 8, pledged: 3, urgency: 'critical', hoursAgo: 1, note: 'مخزون الفصيلة السالبة منخفض وتوجد عمليتان مجدولتان.' },
  { id: 'req-296', hospital: 'مستشفى الواحة التخصصي', ward: 'أورام الأطفال', type: 'B+', centerId: 'c-olaya', units: 4, pledged: 2, urgency: 'week', hoursAgo: 31, note: 'طفل في برنامج علاج ممتد يحتاج إلى متبرعين منتظمين.' },
];

const URGENCY: Record<Urgency, { label: string; icon: 'alert' | 'clock' | 'calendar'; cls: string }> = {
  critical: { label: 'حرج', icon: 'alert', cls: x.critical },
  urgent: { label: 'عاجل', icon: 'clock', cls: x.urgent },
  week: { label: 'خلال الأسبوع', icon: 'calendar', cls: x.week },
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
  date: string;
  centerId: string;
  needId: string;
}

const seedHistory = (): Donation[] =>
  [112, 236, 371, 540].map((ago, i) => ({ id: `d-${i}`, date: addDays(todayIso(), -ago), centerId: i === 2 ? 'c-rawda' : 'c-olaya', needId: '' }));

const MILESTONES = [
  { at: 1, name: 'أول قطرة' },
  { at: 3, name: 'متبرع منتظم' },
  { at: 5, name: 'كف العطاء' },
  { at: 10, name: 'سند الحي' },
  { at: 15, name: 'درع الفصيلة' },
];

const QUESTIONS: { id: string; text: string; want: boolean; why: string }[] = [
  { id: 'age', text: 'هل عمرك بين 18 و65 سنة؟', want: true, why: 'العمر خارج المدى المعتمد.' },
  { id: 'weight', text: 'هل وزنك 50 كجم أو أكثر؟', want: true, why: 'الوزن أقل من الحد المعتمد.' },
  { id: 'rest', text: 'هل نمت جيداً وتناولت وجبة اليوم؟', want: true, why: 'خذ قسطاً من النوم وتناول وجبة ثم أعد المحاولة.' },
  { id: 'fever', text: 'هل أصبت بحمّى أو عدوى خلال الأسبوعين الماضيين؟', want: false, why: 'انتظر حتى تتعافى تماماً.' },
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
const needOf = (id: string) => NEEDS.find((n) => n.id === id);

/* ───────── small pieces ───────── */
function Ltr({ children }: { children: string }) {
  return <bdi dir="ltr">{children}</bdi>;
}

function DropBadge({ type, big }: { type: Blood; big?: boolean }) {
  return (
    <span className={`${x.badge} ${big ? x.badgeBig : ''}`}>
      <svg viewBox="0 0 48 60" aria-hidden="true">
        <path d="M24 2C24 2 4 26 4 38a20 20 0 0 0 40 0C44 26 24 2 24 2Z" />
      </svg>
      <b>
        <Ltr>{type}</Ltr>
      </b>
    </span>
  );
}

function Fill({ have, need }: { have: number; need: number }) {
  return (
    <span className={x.fill}>
      <span className={x.cells} aria-hidden="true">
        {Array.from({ length: need }, (_, i) => (
          <i key={i} className={i < have ? x.cellOn : ''} />
        ))}
      </span>
      <small>
        تأكد <span className={s.num}>{have}</span> من <span className={s.num}>{need}</span> وحدات
      </small>
    </span>
  );
}

/* ───────── compatibility wheel ───────── */
const DROP = 'M0 46C-9 33 -29 19 -29 0A29 29 0 0 1 29 0C29 19 9 33 0 46Z';

function Wheel({ focus, dir, onPick }: { focus: Blood; dir: Direction; onPick: (t: Blood) => void }) {
  const press = (e: KeyboardEvent, t: Blood) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onPick(t);
  };
  return (
    <svg className={x.wheel} viewBox="0 0 320 320" role="group" aria-label="عجلة التوافق بين الفصائل">
      <circle className={x.orbit} cx="160" cy="160" r="112" />
      {TYPES.map((t, i) => {
        const angle = i * 45;
        const rad = (angle * Math.PI) / 180;
        const px = 160 + 112 * Math.sin(rad);
        const py = 160 - 112 * Math.cos(rad);
        const on = matches(focus, t, dir);
        return (
          <g
            key={t}
            className={`${x.petal} ${on ? x.petalOn : ''} ${t === focus ? x.petalFocus : ''}`}
            role="button"
            tabIndex={0}
            aria-pressed={t === focus}
            aria-label={`فصيلة ${t}، ${on ? 'متوافقة' : 'غير متوافقة'}`}
            onClick={() => onPick(t)}
            onKeyDown={(e) => press(e, t)}
          >
            <path d={DROP} transform={`translate(160 160) rotate(${angle}) translate(0 -112)`} />
            <text x={px} y={py + 3}>
              {t}
            </text>
            <text className={x.mark} x={px} y={py + 18}>
              {on ? '✓' : '×'}
            </text>
          </g>
        );
      })}
      <g key={`${focus}${dir}`} className={x.core}>
        <path d="M160 100C172 122 204 143 204 172a44 44 0 0 1-88 0C116 143 148 122 160 100Z" />
        <text x="160" y="182">
          {focus}
        </text>
        <text className={x.coreNote} x="160" y="200">
          {dir === 'give' ? 'يعطي' : 'يستقبل'}
        </text>
      </g>
    </svg>
  );
}

/* ───────── pages ───────── */
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function Requests({ mine, wait, pledgedOf, nav }: { mine: Blood; wait: number; pledgedOf: (n: Need) => number; nav: Nav }) {
  const [onlyMine, setOnlyMine] = useState(true);
  const [city, setCity] = useState('');
  const [query, setQuery] = useState('');
  const rank: Record<Urgency, number> = { critical: 0, urgent: 1, week: 2 };
  const list = NEEDS.filter((n) => {
    const center = centerOf(n.centerId);
    return (
      (!onlyMine || canGive(mine, n.type)) &&
      (!city || center?.city === city) &&
      (!query.trim() || `${n.hospital} ${n.ward}`.includes(query.trim()))
    );
  }).sort((a, b) => rank[a.urgency] - rank[b.urgency] || a.hoursAgo - b.hoursAgo);

  return (
    <div className={x.page}>
      <header className={x.hero}>
        <div>
          <h1>طلبات الدم</h1>
          <p>{wait > 0 ? `تبرعك القادم بعد ${daysWord(wait)}` : 'يمكنك التبرع اليوم'}</p>
        </div>
        <Link className={x.heroType} to={nav.href('match')} go={() => nav.go('match')}>
          <DropBadge type={mine} />
          <span>فصيلتي</span>
        </Link>
      </header>

      <div className={x.filters}>
        <button type="button" className={x.toggle} aria-pressed={onlyMine} onClick={() => setOnlyMine(!onlyMine)}>
          <Icon name={onlyMine ? 'check' : 'filter'} size={18} />
          المتوافقة مع فصيلتي فقط
        </button>
        <div className={x.filterRow}>
          <label className={x.search}>
            <span>بحث</span>
            <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم المستشفى أو القسم" />
          </label>
          <label>
            <span>المدينة</span>
            <select className={s.input} value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">كل المدن</option>
              {[...new Set(CENTERS.map((c) => c.city))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا توجد طلبات بهذه الخيارات"
          hint="جرّب مدينة أخرى أو اعرض كل الفصائل."
          action={
            <button
              type="button"
              className={s.btn}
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
        <ul className={x.list}>
          {list.map((n) => {
            const u = URGENCY[n.urgency];
            return (
              <li key={n.id}>
                <Link className={x.need} to={nav.href('request', n.id)} go={() => nav.go('request', n.id)}>
                  <DropBadge type={n.type} />
                  <span className={x.needText}>
                    <span className={`${x.flag} ${u.cls}`}>
                      <Icon name={u.icon} size={14} />
                      {u.label}
                    </span>
                    <strong>{n.hospital}</strong>
                    <small>
                      {n.ward}، {centerOf(n.centerId)?.city}
                    </small>
                    <Fill have={pledgedOf(n)} need={n.units} />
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

function Missing({ title, nav }: { title: string; nav: Nav }) {
  return (
    <div className={x.page}>
      <h1>{title}</h1>
      <Empty
        icon="search"
        title="ربما أُغلق الرابط أو انتهى الطلب"
        action={
          <Link className={`${s.btn} ${s.btnPrimary}`} to={nav.href('requests')} go={() => nav.go('requests')}>
            العودة إلى الطلبات
          </Link>
        }
      />
    </div>
  );
}

function Detail({ need, mine, pledged, booked, nav }: { need: Need; mine: Blood; pledged: number; booked: boolean; nav: Nav }) {
  const center = centerOf(need.centerId)!;
  const ok = canGive(mine, need.type);
  const u = URGENCY[need.urgency];
  return (
    <div className={x.page}>
      <Back label="كل الطلبات" to={nav.href('requests')} go={() => nav.go('requests')} />
      <header className={x.detailHead}>
        <DropBadge type={need.type} big />
        <h1>{need.hospital}</h1>
        <p>{need.ward}</p>
        <span className={`${x.flag} ${u.cls}`}>
          <Icon name={u.icon} size={14} />
          {u.label}
        </span>
      </header>

      <p className={x.note}>{need.note}</p>
      <Fill have={pledged} need={need.units} />

      <dl className={x.facts}>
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
          <dt>المسافة التقريبية</dt>
          <dd>
            <span className={s.num}>{center.km}</span> كم
          </dd>
        </div>
        <div>
          <dt>نُشر الطلب</dt>
          <dd>قبل {arCount(need.hoursAgo, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}</dd>
        </div>
      </dl>

      <div className={`${x.verdict} ${ok ? x.verdictOk : x.verdictNo}`}>
        <Icon name={ok ? 'check' : 'x'} />
        <p>
          فصيلتك{' '}
          <Ltr>{mine}</Ltr>
          {ok ? ' تناسب هذا الطلب.' : ' لا تناسب هذا الطلب. يمكنك مشاركته مع من يناسبه.'}
        </p>
      </div>

      {booked ? (
        <Link className={`${s.btn} ${s.btnPrimary} ${x.cta}`} to={nav.href('card')} go={() => nav.go('card')}>
          عرض موعدك لهذا الطلب
        </Link>
      ) : ok ? (
        <Link className={`${s.btn} ${s.btnPrimary} ${x.cta}`} to={nav.href('book', need.id)} go={() => nav.go('book', need.id)}>
          احجز موعداً لهذا الطلب
        </Link>
      ) : (
        <Link className={`${s.btn} ${x.cta}`} to={nav.href('match')} go={() => nav.go('match')}>
          من يستطيع التبرع له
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
      <h1>عجلة التوافق</h1>
      <p className={x.lead}>المس أي قطرة لترى مع من تتوافق.</p>

      <div className={x.dirs} role="group" aria-label="اتجاه التبرع">
        {(['give', 'take'] as const).map((d) => (
          <button key={d} type="button" aria-pressed={dir === d} onClick={() => setDir(d)}>
            <Icon name={d === 'give' ? 'send' : 'inbox'} size={18} />
            {d === 'give' ? 'لمن أعطي' : 'ممن أستقبل'}
          </button>
        ))}
      </div>

      <Wheel focus={focus} dir={dir} onPick={setFocus} />

      <p className={x.answer} aria-live="polite">
        صاحب الفصيلة <Ltr>{focus}</Ltr> {dir === 'give' ? 'يعطي' : 'يستقبل من'}{' '}
        {found.length === TYPES.length ? 'كل الفصائل.' : <Ltr>{found.join('  ')}</Ltr>}
      </p>

      <label className={x.mineField}>
        <span>فصيلة دمي المسجلة</span>
        <select
          className={s.input}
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
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.cta}`}>
        اعرض النتيجة
      </button>
    </form>
  );
}

function Book({
  need,
  initialCenter,
  earliest,
  booking,
  quiz,
  nav,
  openQuiz,
  onBook,
}: {
  need: Need | undefined;
  initialCenter: string;
  earliest: string;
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
        <Empty
          icon="calendar"
          title="لديك موعد قائم"
          hint={`${longDate(booking.date)} الساعة ${timeLabel(booking.minutes)}. ألغِ الموعد من بطاقتك لتحجز غيره.`}
          action={
            <Link className={`${s.btn} ${s.btnPrimary}`} to={nav.href('card')} go={() => nav.go('card')}>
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

      <fieldset className={x.block}>
        <legend>المركز</legend>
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
                {c.city}، {c.hours}
              </small>
            </span>
          </label>
        ))}
        {tried && !center && (
          <p className={x.error} role="alert">
            اختر مركز التبرع.
          </p>
        )}
      </fieldset>

      <fieldset className={x.block}>
        <legend>اليوم</legend>
        <div className={x.days}>
          {Array.from({ length: 7 }, (_, i) => addDays(earliest, i)).map((d) => (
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

      <fieldset className={x.block}>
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
          <p>{!quiz ? 'أجب عن أسئلة الأهلية قبل الحجز.' : passed ? 'اجتزت الفحص المبدئي لهذا اليوم.' : 'لا يمكن الحجز اليوم بناءً على إجاباتك.'}</p>
          {quiz && !passed && (
            <ul className={x.reasons}>
              {QUESTIONS.filter((q) => quiz.fails.includes(q.id)).map((q) => (
                <li key={q.id}>{q.why}</li>
              ))}
            </ul>
          )}
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={openQuiz}>
            {quiz ? 'إعادة الأسئلة' : 'ابدأ الأسئلة'}
          </button>
        </div>
      </div>
      {tried && !passed && (
        <p className={x.error} role="alert">
          يلزم اجتياز أسئلة الأهلية لإتمام الحجز.
        </p>
      )}

      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.cta}`} disabled={pending}>
        {pending ? 'جارٍ تأكيد الموعد' : 'تأكيد الموعد'}
      </button>
    </form>
  );
}

function CardPage({
  mine,
  wait,
  nextDate,
  booking,
  history,
  nav,
  onCancel,
  onDone,
}: {
  mine: Blood;
  wait: number;
  nextDate: string;
  booking: Booking | null;
  history: Donation[];
  nav: Nav;
  onCancel: () => void;
  onDone: () => void;
}) {
  const count = history.length;
  const next = MILESTONES.find((m) => m.at > count);
  const ring = 2 * Math.PI * 44;
  return (
    <div className={x.page}>
      <h1>بطاقتي</h1>

      <section className={x.donor} aria-label="بطاقة المتبرع">
        <div>
          <strong>ريان القحطاني</strong>
          <small>
            رقم المتبرع <span className={s.num}>FS-48217</span>
          </small>
          <small>الرياض</small>
        </div>
        <span className={x.donorType}>
          <Ltr>{mine}</Ltr>
        </span>
        <p>
          <span className={s.num}>{count}</span> تبرعات مسجلة
        </p>
      </section>

      <section className={x.countdown}>
        <svg viewBox="0 0 100 100" role="img" aria-label={wait > 0 ? `متبقٍ ${daysWord(wait)} على التبرع القادم` : 'يمكنك التبرع الآن'}>
          <circle cx="50" cy="50" r="44" />
          <circle className={x.arc} cx="50" cy="50" r="44" strokeDasharray={ring} strokeDashoffset={ring * Math.min(1, wait / GAP)} transform="rotate(-90 50 50)" />
          <text x="50" y="60">
            {wait > 0 ? wait : '✓'}
          </text>
        </svg>
        <div>
          <h2>{wait > 0 ? `متبقٍ ${daysWord(wait)}` : 'أنت مؤهل للتبرع'}</h2>
          <p>{wait > 0 ? `يمكنك التبرع من ${longDate(nextDate)}.` : `انقضت مهلة ${GAP} يوماً منذ آخر تبرع.`}</p>
        </div>
      </section>

      <section>
        <h2>موعدي القادم</h2>
        {booking ? (
          <div className={x.ticket}>
            <strong>{longDate(booking.date)}</strong>
            <b>{timeLabel(booking.minutes)}</b>
            <p>
              {centerOf(booking.centerId)?.name}
              {needOf(booking.needId) ? `، لطلب ${needOf(booking.needId)!.hospital}` : ''}
            </p>
            <div className={s.row}>
              <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={onDone}>
                تسجيل إتمام التبرع
              </button>
              <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={onCancel}>
                إلغاء الموعد
              </button>
            </div>
          </div>
        ) : (
          <Empty
            icon="calendar"
            title="لا يوجد موعد محجوز"
            hint="اختر مركزاً قريباً ووقتاً يناسبك."
            action={
              <Link className={`${s.btn} ${s.btnPrimary}`} to={nav.href('book')} go={() => nav.go('book')}>
                حجز موعد
              </Link>
            }
          />
        )}
      </section>

      <section>
        <h2>المحطات</h2>
        <p className={x.lead}>{next ? `بقي ${arCount(next.at - count, 'تبرع واحد', 'تبرعان', 'تبرعات', 'تبرعاً')} لمحطة ${next.name}.` : 'بلغت كل المحطات.'}</p>
        <ul className={x.stones}>
          {MILESTONES.map((m) => (
            <li key={m.at} className={count >= m.at ? x.stoneOn : ''}>
              <span>
                <Icon name={count >= m.at ? 'award' : 'lock'} size={22} />
              </span>
              <b>{m.name}</b>
              <small>
                <span className={s.num}>{m.at}</span> {count >= m.at ? 'تحققت' : 'لم تتحقق'}
              </small>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>سجل التبرعات</h2>
        {history.length === 0 ? (
          <Empty icon="heart" title="لم تسجل أي تبرع بعد" />
        ) : (
          <ol className={x.history}>
            {history.map((d) => (
              <li key={d.id}>
                <strong>{gDate(d.date, { day: 'numeric', month: 'long', year: 'numeric' })}</strong>
                <span>{centerOf(d.centerId)?.name}</span>
                <small>{needOf(d.needId)?.hospital ?? 'تبرع عام'}</small>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { requests: 'طلبات الدم', request: 'تفاصيل الطلب', match: 'عجلة التوافق', book: 'حجز موعد', card: 'بطاقتي' };

export default function Fasila() {
  const { page, param, go, href } = useRoute('fasila', PAGES, PAGES[0]);
  const [mine, setMine] = usePersisted<Blood>('fasila:type', 'O+');
  const [history, setHistory] = usePersisted<Donation[]>('fasila:history', seedHistory);
  const [booking, setBooking] = usePersisted<Booking | null>('fasila:booking', null);
  const [quiz, setQuiz] = usePersisted<QuizResult | null>('fasila:quiz', null);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState<'cancel' | 'done' | null>(null);
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} — فصيلة`);

  const nav: Nav = { href, go };
  const today = todayIso();
  const last = history[0]?.date;
  const nextDate = last ? addDays(last, GAP) : today;
  const wait = Math.max(0, daysBetween(today, nextDate));
  const tomorrow = addDays(today, 1);
  const earliest = nextDate > tomorrow ? nextDate : tomorrow;
  const todayQuiz = quiz && quiz.date === today ? quiz : null;
  const pledgedOf = (n: Need) =>
    Math.min(n.units, n.pledged + (booking?.needId === n.id ? 1 : 0) + history.filter((d) => d.needId === n.id).length);

  const bookNeed = page === 'book' ? needOf(param) : undefined;
  const bookCenter = bookNeed?.centerId ?? centerOf(param)?.id ?? '';

  const body = () => {
    switch (page) {
      case 'requests':
        return <Requests mine={mine} wait={wait} pledgedOf={pledgedOf} nav={nav} />;
      case 'request': {
        const need = needOf(param);
        if (!need) return <Missing title="الطلب غير موجود" nav={nav} />;
        return <Detail need={need} mine={mine} pledged={pledgedOf(need)} booked={booking?.needId === need.id} nav={nav} />;
      }
      case 'match':
        return <Match mine={mine} onMine={setMine} />;
      case 'book':
        if (param && !bookCenter) return <Missing title="المركز غير موجود" nav={nav} />;
        if (bookNeed && !canGive(mine, bookNeed.type)) {
          return <Detail need={bookNeed} mine={mine} pledged={pledgedOf(bookNeed)} booked={booking?.needId === bookNeed.id} nav={nav} />;
        }
        return (
          <Book
            key={param}
            need={bookNeed}
            initialCenter={bookCenter}
            earliest={earliest}
            booking={booking}
            quiz={todayQuiz}
            nav={nav}
            openQuiz={() => setSheet(true)}
            onBook={(b) => {
              setBooking({ ...b, id: uid() });
              show('تم تأكيد موعدك');
              go('card');
            }}
          />
        );
      case 'card':
        return (
          <CardPage
            mine={mine}
            wait={wait}
            nextDate={nextDate}
            booking={booking}
            history={history}
            nav={nav}
            onCancel={() => setConfirm('cancel')}
            onDone={() => setConfirm('done')}
          />
        );
    }
  };

  const resolve = () => {
    if (!booking) return;
    if (confirm === 'done') {
      setHistory([{ id: booking.id, date: today, centerId: booking.centerId, needId: booking.needId }, ...history]);
      setQuiz(null);
      show('سُجّل تبرعك، شكراً لك');
    } else {
      show('أُلغي الموعد');
    }
    setBooking(null);
    setConfirm(null);
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <DropBadge type={mine} big />
          <h2>فصيلة</h2>
          <p>اعرف من يحتاج إلى فصيلتك الآن، واحجز موعد تبرعك في مركز قريب منك.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'requests', label: 'الطلبات', icon: 'bell' },
            { id: 'match', label: 'التوافق', icon: 'refresh' },
            { id: 'book', label: 'موعد', icon: 'calendar' },
            { id: 'card', label: 'بطاقتي', icon: 'card', count: booking ? 1 : 0 },
          ]}
          current={page === 'request' ? 'requests' : page}
          href={href}
          go={go}
        />
      }
      overlay={
        <>
          {sheet && (
            <Sheet title="أسئلة الأهلية" onClose={() => setSheet(false)}>
              <Quiz
                onDone={(fails) => {
                  setQuiz({ date: today, fails });
                  setSheet(false);
                  show(fails.length ? 'لا يمكنك الحجز اليوم' : 'اجتزت الفحص المبدئي', fails.length ? 'err' : 'ok');
                }}
              />
            </Sheet>
          )}
          {confirm && (
            <Dialog title={confirm === 'done' ? 'تسجيل إتمام التبرع' : 'إلغاء الموعد'} onClose={() => setConfirm(null)}>
              <p>
                {confirm === 'done'
                  ? `سيُضاف التبرع إلى سجلك بتاريخ اليوم، وتبدأ مهلة ${GAP} يوماً. هذه محاكاة داخل النموذج.`
                  : 'سيُلغى موعدك ويعود المقعد متاحاً لغيرك.'}
              </p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${confirm === 'done' ? s.btnPrimary : s.btnDanger}`} onClick={resolve}>
                  {confirm === 'done' ? 'سجّل التبرع' : 'ألغِ الموعد'}
                </button>
                <button type="button" className={s.btn} onClick={() => setConfirm(null)}>
                  رجوع
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body()}
    </PhoneStage>
  );
}
