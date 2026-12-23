import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import x from './mudarris.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['search', 'tutor', 'lessons', 'room', 'review'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

const APP = 'مدرّس';
const HOURS = [9, 10, 15, 16, 17, 18, 19, 20];
const WEEKS = 3;
const FREE_WINDOW = 24;
const LOCK_WINDOW = 6;
const LATE_FEE = 25;
const MAX_MOVES = 2;

/* ───────── catalog ───────── */
type Mode = 'online' | 'home';
type Grade = 'primary' | 'middle' | 'high' | 'uni';

const MODES: Record<Mode, string> = { online: 'عن بُعد', home: 'في المنزل' };
const GRADES: Record<Grade, string> = { primary: 'ابتدائي', middle: 'متوسط', high: 'ثانوي', uni: 'جامعي' };
const SUBJECTS = ['رياضيات', 'فيزياء', 'كيمياء', 'لغة إنجليزية', 'لغة عربية', 'برمجة'];

interface Tutor {
  id: string;
  name: string;
  subjects: string[];
  grades: Grade[];
  modes: Mode[];
  price: number;
  rating: number;
  reviews: number;
  city: string;
  years: number;
  headline: string;
  bio: string;
  quote: { by: string; text: string };
  /** share of weekly cells that are open */
  open: number;
}

const TUTORS: Tutor[] = [
  { id: 'nouf', name: 'نوف الحربي', subjects: ['رياضيات', 'فيزياء'], grades: ['middle', 'high'], modes: ['online', 'home'], price: 140, rating: 4.9, reviews: 86, city: 'الرياض', years: 7, headline: 'أرسم المسألة قبل أن أحلّها', bio: 'أبدأ كل حصة بثلاثة أسئلة قصيرة أعرف منها موضع التعثر، ثم نبني الحل خطوة خطوة على السبورة.', quote: { by: 'ولي أمر طالب ثانوي', text: 'صار ابني يشرح لنا كيف وصل إلى الإجابة، وهذا ما كنا نبحث عنه.' }, open: 40 },
  { id: 'faisal', name: 'فيصل العتيبي', subjects: ['لغة إنجليزية'], grades: ['primary', 'middle', 'high', 'uni'], modes: ['online'], price: 120, rating: 4.8, reviews: 132, city: 'جدة', years: 9, headline: 'نصف الحصة محادثة بلا توقف', bio: 'أصحح بعد أن تنتهي من فكرتك لا أثناءها، وتخرج من كل حصة بعشر عبارات تستعملها في أسبوعك.', quote: { by: 'طالبة جامعية', text: 'أول مرة أتكلم خمس دقائق متواصلة دون أن أترجم في رأسي.' }, open: 45 },
  { id: 'reem', name: 'ريم القحطاني', subjects: ['كيمياء'], grades: ['high', 'uni'], modes: ['online', 'home'], price: 160, rating: 4.7, reviews: 54, city: 'الدمام', years: 5, headline: 'المعادلات قصص لها بداية ونهاية', bio: 'أعتمد على الرسوم الجزيئية والتشبيهات من المطبخ، وأرسل ملخص صفحة واحدة بعد الحصة.', quote: { by: 'طالب جامعي', text: 'الملخص بعد الحصة وفّر عليّ ساعات قبل الاختبار.' }, open: 32 },
  { id: 'majed', name: 'ماجد الشهري', subjects: ['برمجة', 'رياضيات'], grades: ['high', 'uni'], modes: ['online'], price: 180, rating: 4.9, reviews: 41, city: 'أبها', years: 6, headline: 'نكتب الشيفرة معاً ونكسرها عمداً', bio: 'مشروع صغير في كل باقة: لعبة تخمين أو آلة حاسبة، ونتعلم المفاهيم حين نحتاج إليها.', quote: { by: 'طالب ثانوي', text: 'أنهيت أول برنامج يعمل في الأسبوع الثاني.' }, open: 30 },
  { id: 'hessa', name: 'حصة الدوسري', subjects: ['لغة عربية'], grades: ['primary', 'middle'], modes: ['home', 'online'], price: 100, rating: 4.8, reviews: 73, city: 'الرياض', years: 11, headline: 'القراءة بصوت مسموع أولاً', bio: 'للمرحلة الأولى خصوصاً: إملاء قصير، وقصة نقرؤها بالتناوب، ونجمة على كل سطر متقن.', quote: { by: 'ولية أمر', text: 'ابنتي صارت تطلب القصة قبل الواجب.' }, open: 48 },
  { id: 'saad', name: 'سعد المطيري', subjects: ['فيزياء'], grades: ['high', 'uni'], modes: ['home'], price: 150, rating: 4.6, reviews: 29, city: 'المدينة المنورة', years: 4, headline: 'تجربة على الطاولة لكل قانون', bio: 'أحمل معي أدوات بسيطة: زنبرك وكرات وشريط قياس، ثم نكتب ما رأيناه بلغة الرموز.', quote: { by: 'طالب ثانوي', text: 'فهمت التسارع حين دحرجنا الكرة وقسنا بأنفسنا.' }, open: 36 },
];

const tutorById = new Map(TUTORS.map((t) => [t.id, t]));

/* ───────── time ───────── */
const pad = (n: number) => String(n).padStart(2, '0');
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => localIso(new Date());
const startOf = (date: string, hour: number) => new Date(`${date}T${pad(hour)}:00:00`).getTime();
const hoursUntil = (date: string, hour: number) => (startOf(date, hour) - Date.now()) / 3_600_000;
const slotKey = (date: string, hour: number) => `${date}|${hour}`;
const parseKey = (key: string) => {
  const [date, hour] = key.split('|');
  return { date, hour: Number(hour) };
};
const dayName = (date: string) => gDate(date, { weekday: 'long' });
const when = (date: string, hour: number) => `${dayName(date)} ${gDate(date)}، ${timeLabel(hour * 60)}`;
const lessonsCount = (n: number) => arCount(n, 'حصة واحدة', 'حصتان', 'حصص', 'حصة');

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) % 100;
}

/* ───────── data ───────── */
interface Lesson {
  id: string;
  tutor: string;
  date: string;
  hour: number;
  subject: string;
  grade: Grade;
  mode: Mode;
  moves: number;
  status: 'booked' | 'done' | 'cancelled';
}
interface Review {
  lesson: string;
  tutor: string;
  stars: number;
  tags: string[];
  text: string;
}
type Credits = Record<string, number>;

function seedLessons(): Lesson[] {
  const at = (offsetHours: number) => {
    const d = new Date(Date.now() + offsetHours * 3_600_000);
    return { date: localIso(d), hour: d.getHours() };
  };
  const base = { grade: 'high' as Grade, mode: 'online' as Mode, moves: 0, status: 'booked' as const };
  return [
    { ...base, id: 'ls-live', tutor: 'nouf', subject: 'رياضيات', ...at(0) },
    { ...base, id: 'ls-soon', tutor: 'faisal', subject: 'لغة إنجليزية', ...at(12) },
    { ...base, id: 'ls-next', tutor: 'reem', subject: 'كيمياء', date: addDays(today(), 3), hour: 17 },
    { ...base, id: 'ls-old', tutor: 'majed', subject: 'برمجة', date: addDays(today(), -5), hour: 19, status: 'done' },
  ];
}

const isUpcoming = (l: Lesson) => l.status === 'booked' && hoursUntil(l.date, l.hour) > -1;
const isAttended = (l: Lesson) => l.status === 'done' || (l.status === 'booked' && !isUpcoming(l));
const canJoin = (l: Lesson) => isUpcoming(l) && hoursUntil(l.date, l.hour) <= 1 / 6;

type Cell = 'open' | 'taken' | 'mine' | 'past' | 'off';

function cellState(tutor: Tutor, date: string, hour: number, lessons: Lesson[]): Cell {
  if (lessons.some((l) => l.status === 'booked' && l.date === date && l.hour === hour)) return 'mine';
  if (hoursUntil(date, hour) < 2) return 'past';
  const h = hash(`${tutor.id}:${new Date(`${date}T12:00:00`).getDay()}:${hour}`);
  if (h >= tutor.open + 18) return 'off';
  if (h >= tutor.open || hash(`${tutor.id}:${date}:${hour}`) < 12) return 'taken';
  return 'open';
}

const freeOn = (tutor: Tutor, date: string, lessons: Lesson[]) => HOURS.filter((h) => cellState(tutor, date, h, lessons) === 'open').length;

/* ───────── small pieces ───────── */
function Face({ tutor, large }: { tutor: Tutor; large?: boolean }) {
  return (
    <span className={large ? `${x.face} ${x.faceLg}` : x.face} data-tone={TUTORS.indexOf(tutor) % 3} aria-hidden="true">{tutor.name[0]}</span>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className={x.rating}>
      <Icon name="star" size={14} />
      <b className={s.num}>{value.toFixed(1)}</b>
    </span>
  );
}

/** one bar per day of the coming week; height is how many hours are still free */
function WeekSpark({ tutor, lessons }: { tutor: Tutor; lessons: Lesson[] }) {
  const counts = Array.from({ length: 7 }, (_, i) => freeOn(tutor, addDays(today(), i), lessons));
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <div className={x.spark} role="img" aria-label={`${total} موعداً متاحاً خلال سبعة أيام`}>
      {counts.map((c, i) => (
        <i key={i} style={{ height: `${4 + c * 4}px` }} data-none={c === 0 || undefined} />
      ))}
    </div>
  );
}

function AvailabilityGrid({ tutor, lessons, selected, onToggle }: {
  tutor: Tutor;
  lessons: Lesson[];
  selected: string[];
  onToggle: (key: string) => void;
}) {
  const [week, setWeek] = useState(0);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), week * 7 + i));
  const labels: Record<Cell, string> = { open: 'متاح', taken: 'محجوز', mine: 'حصتك', past: 'انتهى وقت الحجز', off: 'خارج أوقات المدرّس' };
  return (
    <div className={x.week}>
      <div className={x.weekNav}>
        <button type="button" className={x.iconBtn} disabled={week === 0} onClick={() => setWeek(week - 1)} aria-label="الأسبوع السابق"><Icon name="chevR" /></button>
        <span aria-live="polite">{gDate(days[0])} إلى {gDate(days[6])}</span>
        <button type="button" className={x.iconBtn} disabled={week === WEEKS - 1} onClick={() => setWeek(week + 1)} aria-label="الأسبوع التالي"><Icon name="chevL" /></button>
      </div>
      <div className={x.grid} key={week}>
        <span />
        {days.map((d) => (
          <span key={d} className={x.dayHead} data-today={d === today() || undefined}>
            <small>{gDate(d, { weekday: 'narrow' })}</small>
            <b className={s.num}>{gDate(d, { day: 'numeric' })}</b>
          </span>
        ))}
        {HOURS.map((h) => (
          <div key={h} className={x.gridRow}>
            <span className={x.hour}>{timeLabel(h * 60).replace(':00', '')}</span>
            {days.map((d) => {
              const key = slotKey(d, h);
              const state = cellState(tutor, d, h, lessons);
              const on = selected.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  className={x.cell}
                  data-state={on ? 'picked' : state}
                  disabled={state !== 'open'}
                  aria-pressed={state === 'open' ? on : undefined}
                  aria-label={`${when(d, h)}: ${on ? 'محدد' : labels[state]}`}
                  onClick={() => onToggle(key)}
                >
                  {on ? <Icon name="check" size={16} /> : state === 'mine' ? <Icon name="user" size={14} /> : state === 'taken' ? <Icon name="x" size={12} /> : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <ul className={x.legend}>
        <li data-k="open">متاح</li>
        <li data-k="picked">اختيارك</li>
        <li data-k="taken">محجوز</li>
        <li data-k="mine">حصتك</li>
      </ul>
    </div>
  );
}

function NotFound({ href, go, what }: { href: Href; go: Go; what: string }) {
  return (
    <div className={x.page}>
      <h1>{what} غير موجود</h1>
      <Empty
        icon="compass"
        title="الرابط لا يقود إلى شيء"
        action={
          <Link className={`${s.btn} ${s.btnPrimary}`} to={href('search')} go={() => go('search')}>تصفح المدرّسين</Link>
        }
      />
    </div>
  );
}

/* ───────── search ───────── */
interface Filters {
  q: string;
  subject: string;
  grade: Grade | '';
  mode: Mode | '';
  sort: 'rating' | 'price';
}
const NO_FILTERS: Filters = { q: '', subject: '', grade: '', mode: '', sort: 'rating' };

function Search({ filters, set, lessons, href, go }: { filters: Filters; set: (f: Filters) => void; lessons: Lesson[]; href: Href; go: Go }) {
  const list = TUTORS.filter(
    (t) =>
      (!filters.subject || t.subjects.includes(filters.subject)) &&
      (!filters.grade || t.grades.includes(filters.grade)) &&
      (!filters.mode || t.modes.includes(filters.mode)) &&
      (!filters.q.trim() || `${t.name} ${t.city} ${t.subjects.join(' ')}`.includes(filters.q.trim())),
  ).sort((a, b) => (filters.sort === 'price' ? a.price - b.price : b.rating - a.rating));
  return (
    <div className={x.page}>
      <header className={x.hero}>
        <p className={x.brand}>{APP}</p>
        <h1>من يشرح لك هذا الأسبوع؟</h1>
        <label className={x.searchBox}>
          <Icon name="search" />
          <input type="search" value={filters.q} onChange={(e) => set({ ...filters, q: e.target.value })} placeholder="اسم المدرّس أو المدينة" aria-label="بحث" />
        </label>
      </header>
      <div className={x.chips} role="group" aria-label="المادة">
        {['', ...SUBJECTS].map((sub) => (
          <button key={sub || 'all'} type="button" className={x.chip} aria-pressed={filters.subject === sub} onClick={() => set({ ...filters, subject: sub })}>{sub || 'كل المواد'}</button>
        ))}
      </div>
      <div className={x.filterRow}>
        <label className={s.field}>
          <span>المرحلة</span>
          <select className={s.input} value={filters.grade} onChange={(e) => set({ ...filters, grade: e.target.value as Grade | '' })}>
            <option value="">كل المراحل</option>
            {Object.entries(GRADES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>طريقة الحصة</span>
          <select className={s.input} value={filters.mode} onChange={(e) => set({ ...filters, mode: e.target.value as Mode | '' })}>
            <option value="">الكل</option>
            <option value="online">{MODES.online}</option>
            <option value="home">{MODES.home}</option>
          </select>
        </label>
      </div>
      <div className={x.listHead}>
        <h2>{arCount(list.length, 'مدرّس واحد', 'مدرّسان', 'مدرّسين', 'مدرّساً')}</h2>
        <button type="button" className={x.textBtn} onClick={() => set({ ...filters, sort: filters.sort === 'rating' ? 'price' : 'rating' })}>
          <Icon name="swap" size={16} />
          {filters.sort === 'rating' ? 'الأعلى تقييماً' : 'الأقل سعراً'}
        </button>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا يوجد مدرّس بهذه المواصفات"
          hint="جرّب مرحلة أخرى أو أزل طريقة الحصة."
          action={
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => set(NO_FILTERS)}>مسح التصفية</button>
          }
        />
      ) : (
        <ul className={x.tutors}>
          {list.map((t) => (
            <li key={t.id}>
              <Link className={x.tutorCard} to={href('tutor', t.id)} go={() => go('tutor', t.id)}>
                <Face tutor={t} />
                <span className={x.tutorMain}>
                  <b>{t.name}</b>
                  <small>{t.subjects.join(' و ')} في {t.city}</small>
                  <span className={x.tutorMeta}>
                    <Stars value={t.rating} />
                    <span>{sar(t.price)} للساعة</span></span></span>
                <WeekSpark tutor={t} lessons={lessons} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── tutor profile and booking ───────── */
const PACKS = [
  { id: 'single', label: 'بالحصة', size: 1, off: 0 },
  { id: 'four', label: 'باقة 4 حصص', size: 4, off: 0.1 },
  { id: 'eight', label: 'باقة 8 حصص', size: 8, off: 0.15 },
] as const;
type PackId = (typeof PACKS)[number]['id'];

interface Booking {
  slots: string[];
  subject: string;
  grade: Grade;
  mode: Mode;
  total: number;
  creditsLeft: number;
}

function Checkout({ tutor, slots, credits, onConfirm }: { tutor: Tutor; slots: string[]; credits: number; onConfirm: (b: Booking) => void }) {
  const need = Math.max(0, slots.length - credits);
  const [subject, setSubject] = useState(tutor.subjects[0]);
  const [grade, setGrade] = useState<Grade>(tutor.grades[tutor.grades.length - 1]);
  const [mode, setMode] = useState<Mode>(tutor.modes[0]);
  const [pack, setPack] = useState<PackId>('single');
  const [district, setDistrict] = useState('');
  const [mobile, setMobile] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const choices = PACKS.filter((p) => p.id === 'single' || p.size >= need);
  const chosen = choices.find((p) => p.id === pack) ?? choices[0];
  const bought = need === 0 ? 0 : chosen.id === 'single' ? need : chosen.size;
  const total = Math.round(bought * tutor.price * (1 - chosen.off));
  const districtErr = mode === 'home' && district.trim().length < 3 ? 'اكتب اسم الحي ليصل المدرّس إليك' : '';
  const mobileErr = /^05\d{8}$/.test(mobile) ? '' : 'رقم جوال من 10 خانات يبدأ بـ 05';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (districtErr || mobileErr) return;
    run(() => onConfirm({ slots, subject, grade, mode, total, creditsLeft: credits + bought - slots.length }));
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <ul className={x.picked}>
        {slots.map((k) => {
          const { date, hour } = parseKey(k);
          return <li key={k}>{when(date, hour)}</li>;
        })}
      </ul>
      <div className={x.filterRow}>
        <label className={s.field}>
          <span>المادة</span>
          <select className={s.input} value={subject} onChange={(e) => setSubject(e.target.value)}>
            {tutor.subjects.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>المرحلة</span>
          <select className={s.input} value={grade} onChange={(e) => setGrade(e.target.value as Grade)}>
            {tutor.grades.map((g) => (
              <option key={g} value={g}>{GRADES[g]}</option>
            ))}
          </select>
        </label>
      </div>
      <div className={s.segmented} role="group" aria-label="طريقة الحصة">
        {tutor.modes.map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{MODES[m]}</button>
        ))}
      </div>
      {mode === 'home' && (
        <label className={s.field}>
          <span>الحي</span>
          <input className={s.input} value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="مثال: حي الياسمين" aria-invalid={tried && !!districtErr} />
          {tried && districtErr && <small className={x.error} role="alert">{districtErr}</small>}
        </label>
      )}
      <label className={s.field}>
        <span>رقم الجوال</span>
        <input className={s.input} dir="ltr" inputMode="numeric" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} placeholder="05xxxxxxxx" aria-invalid={tried && !!mobileErr} />
        {tried && mobileErr && <small className={x.error} role="alert">{mobileErr}</small>}
      </label>
      {need > 0 && (
        <fieldset className={x.packs}>
          <legend>طريقة الدفع</legend>
          {choices.map((p) => {
            const count = p.id === 'single' ? need : p.size;
            return (
              <label key={p.id} data-on={chosen.id === p.id || undefined}>
                <input type="radio" name="pack" checked={chosen.id === p.id} onChange={() => setPack(p.id)} />
                <span>
                  <b>{p.label}</b>
                  <small>{p.off ? `خصم ${p.off * 100}% والباقي رصيد لك` : lessonsCount(count)}</small>
                </span>
                <strong>{sar(Math.round(count * tutor.price * (1 - p.off)))}</strong>
              </label>
            );
          })}
        </fieldset>
      )}
      <dl className={x.sum}>
        {credits > 0 && (
          <div>
            <dt>من رصيد الباقة</dt>
            <dd>{lessonsCount(Math.min(credits, slots.length))}</dd>
          </div>
        )}
        <div>
          <dt>ضريبة القيمة المضافة 15% (ضمن السعر)</dt>
          <dd>{sar((total * 15) / 115, 2)}</dd>
        </div>
        <div className={x.sumTotal}>
          <dt>الإجمالي</dt>
          <dd>{sar(total)}</dd>
        </div>
      </dl>
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جارٍ تأكيد الحجز' : total ? 'ادفع وأكّد الحجز' : 'أكّد الحجز من الرصيد'}</button>
      <p className={x.note}>هذا نموذج تجريبي ولا يجري أي دفع حقيقي.</p>
    </form>
  );
}

function Profile({ tutor, lessons, reviews, credits, selected, onToggle, onBook, href, go }: {
  tutor: Tutor;
  lessons: Lesson[];
  reviews: Review[];
  credits: number;
  selected: string[];
  onToggle: (key: string) => void;
  onBook: () => void;
  href: Href;
  go: Go;
}) {
  const mine = reviews.filter((r) => r.tutor === tutor.id);
  const count = tutor.reviews + mine.length;
  const rating = (tutor.rating * tutor.reviews + mine.reduce((a, r) => a + r.stars, 0)) / count;
  return (
    <div className={x.page}>
      <Link className={x.back} to={href('search')} go={() => go('search')}><Icon name="arrowR" size={18} /> المدرّسون</Link>
      <header className={x.profile}>
        <Face tutor={tutor} large />
        <h1>{tutor.name}</h1>
        <p>{tutor.headline}</p>
        <div className={x.tutorMeta}>
          <Stars value={rating} />
          <span>{arCount(count, 'تقييم واحد', 'تقييمان', 'تقييمات', 'تقييماً')}</span>
          <span><b className={s.num}>{tutor.years}</b> سنوات خبرة</span>
        </div>
        <div className={x.tags}>
          {tutor.grades.map((g) => (
            <span key={g}>{GRADES[g]}</span>
          ))}
          {tutor.modes.map((m) => (
            <span key={m} data-mode>{MODES[m]}</span>
          ))}
        </div>
      </header>
      <section className={x.block}>
        <div className={x.listHead}>
          <h2>المواعيد المتاحة</h2>
          <b className={x.price}>{sar(tutor.price)} للساعة</b>
        </div>
        <p className={x.note}>المس المربعات الملونة لاختيار موعد أو أكثر.</p>
        {credits > 0 && <p className={x.credit}><Icon name="gift" size={16} /> لديك رصيد {lessonsCount(credits)} مع هذا المدرّس</p>}
        <AvailabilityGrid tutor={tutor} lessons={lessons} selected={selected} onToggle={onToggle} />
      </section>
      <section className={x.block}>
        <h2>طريقة التدريس</h2>
        <p>{tutor.bio}</p>
      </section>
      <section className={x.block}>
        <h2>ماذا قالوا</h2>
        <ul className={x.quotes}>
          {mine.map((r) => (
            <li key={r.lesson}>
              <Stars value={r.stars} />
              <p>{r.text || r.tags.join('، ')}</p>
              <small>تقييمك</small>
            </li>
          ))}
          <li>
            <p>{tutor.quote.text}</p>
            <small>{tutor.quote.by}</small>
          </li>
        </ul>
      </section>
      {selected.length > 0 && (
        <div className={x.bookBar}>
          <span>{lessonsCount(selected.length)}</span>
          <button type="button" className={`${s.btn} ${x.amber}`} onClick={onBook}>متابعة الحجز</button>
        </div>
      )}
    </div>
  );
}

/* ───────── lessons ───────── */
function ruleFor(l: Lesson) {
  const left = hoursUntil(l.date, l.hour);
  if (l.moves >= MAX_MOVES) return { can: false, fee: 0, text: 'استُنفد تغيير الموعد لهذه الحصة (مرتان).' };
  if (left >= FREE_WINDOW) {
    const limit = new Date(startOf(l.date, l.hour) - FREE_WINDOW * 3_600_000);
    return { can: true, fee: 0, text: `التغيير مجاني حتى ${when(localIso(limit), limit.getHours())}.` };
  }
  if (left >= LOCK_WINDOW) return { can: true, fee: LATE_FEE, text: `بقي أقل من 24 ساعة: التغيير برسم ${sar(LATE_FEE)}.` };
  return { can: false, fee: 0, text: 'بقي أقل من 6 ساعات: لا يمكن تغيير الموعد.' };
}

function Lessons({ lessons, reviews, onMove, onCancel, href, go }: {
  lessons: Lesson[];
  reviews: Review[];
  onMove: (id: string) => void;
  onCancel: (id: string) => void;
  href: Href;
  go: Go;
}) {
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const byTime = (a: Lesson, b: Lesson) => startOf(a.date, a.hour) - startOf(b.date, b.hour);
  const list = tab === 'next' ? lessons.filter(isUpcoming).sort(byTime) : lessons.filter((l) => !isUpcoming(l)).sort((a, b) => byTime(b, a));
  return (
    <div className={x.page}>
      <h1>حصصي</h1>
      <div className={s.segmented} role="group" aria-label="نوع الحصص">
        <button type="button" aria-pressed={tab === 'next'} onClick={() => setTab('next')}>القادمة</button>
        <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>السابقة</button>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="calendar"
          title={tab === 'next' ? 'لا حصص قادمة' : 'لا حصص سابقة'}
          hint={tab === 'next' ? 'اختر مدرّساً وحدد موعداً من جدوله.' : 'تظهر هنا الحصص بعد انتهائها.'}
          action={
            <Link className={`${s.btn} ${s.btnPrimary}`} to={href('search')} go={() => go('search')}>تصفح المدرّسين</Link>
          }
        />
      ) : (
        <ul className={x.lessons}>
          {list.map((l) => {
            const t = tutorById.get(l.tutor);
            if (!t) return null;
            const rule = ruleFor(l);
            const reviewed = reviews.find((r) => r.lesson === l.id);
            const live = canJoin(l);
            return (
              <li key={l.id} className={x.lesson} data-live={live || undefined}>
                <div className={x.slip}>
                  <b className={s.num}>{gDate(l.date, { day: 'numeric' })}</b>
                  <small>{gDate(l.date, { month: 'long' })}</small>
                </div>
                <div className={x.lessonBody}>
                  <h2>{l.subject} مع {t.name}</h2>
                  <p>{dayName(l.date)}، {timeLabel(l.hour * 60)}، {MODES[l.mode]}</p>
                  {tab === 'next' ? (
                    <>
                      <p className={x.rule}><Icon name="clock" size={14} /> {live ? (l.mode === 'online' ? 'الغرفة مفتوحة الآن.' : 'حان موعد الحصة في المنزل.') : rule.text}</p>
                      <div className={x.actions}>
                        {l.mode === 'online' && live && (
                          <Link className={`${s.btn} ${x.amber}`} to={href('room', l.id)} go={() => go('room', l.id)}>دخول الغرفة</Link>
                        )}
                        {!live && (
                          <>
                            <button type="button" className={`${s.btn} ${s.sm}`} disabled={!rule.can} onClick={() => onMove(l.id)}>تغيير الموعد</button>
                            <button type="button" className={`${s.btn} ${s.sm} ${s.btnDanger}`} onClick={() => onCancel(l.id)}>إلغاء</button>
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className={x.actions}>
                      {l.status === 'cancelled' ? (
                        <span className={x.state}><Icon name="x" size={14} /> ملغاة</span>
                      ) : reviewed ? (
                        <span className={x.state}><Icon name="check" size={14} /> قيّمتها بـ <b className={s.num}>{reviewed.stars}</b> من 5</span>
                      ) : (
                        <Link className={`${s.btn} ${s.btnPrimary} ${s.sm}`} to={href('review', l.id)} go={() => go('review', l.id)}>قيّم الحصة</Link>
                      )}
                      <Link className={`${s.btn} ${s.sm}`} to={href('tutor', t.id)} go={() => go('tutor', t.id)}>احجز مجدداً</Link>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ───────── lesson room ───────── */
interface Stroke {
  id: string;
  color: number;
  points: [number, number][];
}
const PENS = ['حبر كحلي', 'حبر كهرماني', 'حبر أحمر'];
const SHAPES: { label: string; points: [number, number][] }[] = [
  { label: 'محاور', points: [[40, 40], [40, 250], [270, 250]] },
  { label: 'مثلث', points: [[150, 70], [70, 230], [240, 230], [150, 70]] },
  { label: 'دائرة', points: Array.from({ length: 33 }, (_, i) => [150 + 80 * Math.cos((i / 32) * Math.PI * 2), 160 + 80 * Math.sin((i / 32) * Math.PI * 2)] as [number, number]) },
];
const TUTOR_LINES = ['أهلاً بك. ارسم ما فهمته من المسألة.', 'جيد. ما المعطيات التي لدينا؟', 'لاحظ العلاقة بين الضلعين، ماذا تستنتج؟', 'ممتاز، اكتب الخطوة الأخيرة وحدك.'];

function Room({ lesson, strokes, onStrokes, onEnd }: { lesson: Lesson; strokes: Stroke[]; onStrokes: (fn: (s: Stroke[]) => Stroke[]) => void; onEnd: () => void }) {
  const tutor = tutorById.get(lesson.tutor) ?? TUTORS[0];
  const [pen, setPen] = useState(0);
  const [draft, setDraft] = useState<Stroke | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [paused, setPaused] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const drawing = useRef<Stroke | null>(null);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setSeconds((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, [paused]);

  const point = (e: ReactPointerEvent<SVGSVGElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 300), Math.round(((e.clientY - r.top) / r.height) * 320)];
  };
  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = { id: uid(), color: pen, points: [point(e)] };
    setDraft(drawing.current);
  };
  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!drawing.current) return;
    drawing.current = { ...drawing.current, points: [...drawing.current.points, point(e)] };
    setDraft(drawing.current);
  };
  const up = () => {
    const done = drawing.current;
    if (!done) return;
    drawing.current = null;
    setDraft(null);
    onStrokes((list) => [...list, done]);
  };
  const line = TUTOR_LINES[Math.min(TUTOR_LINES.length - 1, Math.floor(seconds / 9))];
  const all = draft ? [...strokes, draft] : strokes;

  return (
    <div className={x.page}>
      <div className={x.roomHead}>
        <Face tutor={tutor} />
        <div>
          <h1>غرفة {lesson.subject}</h1>
          <small>مع {tutor.name}</small>
        </div>
        <span className={x.timer} data-paused={paused || undefined}>
          <span className={s.num} dir="ltr">{pad(Math.floor(seconds / 60))}:{pad(seconds % 60)}</span>
          <button type="button" className={x.iconBtn} onClick={() => setPaused(!paused)} aria-label={paused ? 'استئناف الحصة' : 'إيقاف مؤقت'}>
            <Icon name={paused ? 'play' : 'pause'} size={18} />
          </button>
        </span>
      </div>
      <p className={x.bubble} aria-live="polite">{paused ? 'الحصة متوقفة مؤقتاً.' : line}</p>
      <svg
        className={x.board}
        viewBox="0 0 300 320"
        role="img"
        aria-label={`سبورة عليها ${strokes.length} من الخطوط`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {all.map((st) => (
          <polyline key={st.id} className={x.ink} data-pen={st.color} points={(st.points.length === 1 ? [st.points[0], st.points[0]] : st.points).map((p) => p.join(',')).join(' ')} />
        ))}
      </svg>
      <div className={x.tools}>
        <div role="group" aria-label="لون القلم" className={x.pens}>
          {PENS.map((label, i) => (
            <button key={label} type="button" data-pen={i} aria-pressed={pen === i} aria-label={label} onClick={() => setPen(i)}>{pen === i && <Icon name="check" size={16} />}</button>
          ))}
        </div>
        <button type="button" className={x.iconBtn} disabled={!strokes.length} onClick={() => onStrokes((l) => l.slice(0, -1))} aria-label="تراجع"><Icon name="refresh" /></button>
        <button type="button" className={x.iconBtn} disabled={!strokes.length} onClick={() => onStrokes(() => [])} aria-label="مسح السبورة"><Icon name="trash" /></button>
      </div>
      <div className={x.shapes}>
        <span>أضف شكلاً</span>
        {SHAPES.map((sh) => (
          <button key={sh.label} type="button" className={x.chip} onClick={() => onStrokes((l) => [...l, { id: uid(), color: pen, points: sh.points }])}>{sh.label}</button>
        ))}
      </div>
      <button type="button" className={`${s.btn} ${s.btnDanger} ${x.wide}`} onClick={() => setConfirm(true)}>إنهاء الحصة</button>
      {confirm && (
        <Dialog title="إنهاء الحصة؟" onClose={() => setConfirm(false)}>
          <p>ستُسجل الحصة مكتملة وتنتقل إلى تقييمها.</p>
          <div className={x.actions}>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={onEnd}>إنهاء وتقييم</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>متابعة الحصة</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── review ───────── */
const REVIEW_TAGS = ['شرح واضح', 'ملتزم بالوقت', 'صبور', 'أمثلة مفيدة', 'واجبات مناسبة'];
const STAR_WORDS = ['', 'ضعيفة', 'دون المتوقع', 'مقبولة', 'جيدة', 'ممتازة'];

function ReviewForm({ lesson, onSubmit }: { lesson: Lesson; onSubmit: (r: Review) => void }) {
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const starErr = stars === 0 ? 'اختر عدد النجوم' : '';
  const textErr = stars > 0 && stars <= 3 && text.trim().length < 10 ? 'أخبرنا بما ينقص في 10 أحرف على الأقل' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (starErr || textErr) return;
    run(() => onSubmit({ lesson: lesson.id, tutor: lesson.tutor, stars, tags, text: text.trim() }));
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <fieldset className={x.stars}>
        <legend>تقييمك للحصة</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} data-on={n <= stars || undefined}>
            <input type="radio" name="stars" checked={stars === n} onChange={() => setStars(n)} aria-label={`${n} من 5`} />
            <Icon name="star" size={28} />
          </label>
        ))}
      </fieldset>
      <p className={x.starWord}>{STAR_WORDS[stars] || 'لم تختر بعد'}</p>
      {tried && starErr && <small className={x.error} role="alert">{starErr}</small>}
      <div className={x.wrapChips} role="group" aria-label="ما أعجبك">
        {REVIEW_TAGS.map((t) => (
          <button key={t} type="button" className={x.chip} aria-pressed={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter((v) => v !== t) : [...tags, t])}>{t}</button>
        ))}
      </div>
      <label className={s.field}>
        <span>ملاحظة للمدرّس</span>
        <textarea className={s.input} rows={4} maxLength={240} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={tried && !!textErr} />
        {tried && textErr && <small className={x.error} role="alert">{textErr}</small>}
      </label>
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جارٍ النشر' : 'انشر التقييم'}</button>
    </form>
  );
}

/* ───────── app ───────── */
type Overlay = { kind: 'checkout' } | { kind: 'move'; id: string } | { kind: 'cancel'; id: string } | null;

export default function Mudarris() {
  const { page, param, go, href } = useRoute<Page>('mudarris', PAGES, 'search');
  const [lessons, setLessons] = usePersisted<Lesson[]>('mudarris:lessons', seedLessons);
  const [credits, setCredits] = usePersisted<Credits>('mudarris:credits', { faisal: 2 });
  const [reviews, setReviews] = usePersisted<Review[]>('mudarris:reviews', []);
  const [boards, setBoards] = usePersisted<Record<string, Stroke[]>>('mudarris:boards', {});
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [picked, setPicked] = useState<{ tutor: string; slots: string[] }>({ tutor: '', slots: [] });
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [newSlot, setNewSlot] = useState('');
  const [toast, show] = useToast();

  const tutor = tutorById.get(param);
  const lesson = lessons.find((l) => l.id === param);
  // drop picks that stopped being free, e.g. after a lesson was moved onto one
  const selected =
    tutor && picked.tutor === tutor.id
      ? picked.slots.filter((k) => cellState(tutor, parseKey(k).date, parseKey(k).hour, lessons) === 'open')
      : [];
  const titles: Record<Page, string> = { search: 'المدرّسون', tutor: tutor?.name ?? 'مدرّس', lessons: 'حصصي', room: 'غرفة الحصة', review: 'تقييم الحصة' };
  useTitle(`${titles[page]} — ${APP}`);

  const toggle = (key: string) => {
    if (!tutor) return;
    if (!selected.includes(key) && selected.length >= 8) {
      show('الحد الأقصى 8 مواعيد في الحجز الواحد', 'err');
      return;
    }
    setPicked({ tutor: tutor.id, slots: selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key].sort() });
  };
  const book = (b: Booking) => {
    if (!tutor) return;
    const added: Lesson[] = b.slots.map((k) => ({ id: `ls-${uid()}`, tutor: tutor.id, ...parseKey(k), subject: b.subject, grade: b.grade, mode: b.mode, moves: 0, status: 'booked' }));
    setLessons((list) => [...list, ...added]);
    setCredits((c) => ({ ...c, [tutor.id]: b.creditsLeft }));
    setPicked({ tutor: '', slots: [] });
    setOverlay(null);
    show(`تم حجز ${lessonsCount(added.length)}${b.total ? ` بمبلغ ${sar(b.total)}` : ' من رصيدك'}`);
    go('lessons');
  };

  const target = overlay && overlay.kind !== 'checkout' ? lessons.find((l) => l.id === overlay.id) : undefined;
  const targetTutor = target ? tutorById.get(target.tutor) : undefined;
  const close = () => {
    setOverlay(null);
    setNewSlot('');
  };
  const move = () => {
    if (!target || !newSlot) return;
    const rule = ruleFor(target);
    if (!rule.can) return;
    setLessons((list) => list.map((l) => (l.id === target.id ? { ...l, ...parseKey(newSlot), moves: l.moves + 1 } : l)));
    show(rule.fee ? `تغير الموعد وسُجل رسم ${sar(rule.fee)}` : 'تغير موعد الحصة');
    close();
  };
  const cancel = () => {
    if (!target) return;
    const refund = hoursUntil(target.date, target.hour) >= FREE_WINDOW;
    setLessons((list) => list.map((l) => (l.id === target.id ? { ...l, status: 'cancelled' } : l)));
    if (refund) setCredits((c) => ({ ...c, [target.tutor]: (c[target.tutor] ?? 0) + 1 }));
    show(refund ? 'أُلغيت الحصة وعادت إلى رصيدك' : 'أُلغيت الحصة دون استرداد');
    close();
  };

  const upcoming = lessons.filter(isUpcoming).length;

  const body = () => {
    switch (page) {
      case 'search':
        return <Search filters={filters} set={setFilters} lessons={lessons} href={href} go={go} />;
      case 'tutor':
        return tutor ? (
          <Profile tutor={tutor} lessons={lessons} reviews={reviews} credits={credits[tutor.id] ?? 0} selected={selected} onToggle={toggle} onBook={() => setOverlay({ kind: 'checkout' })} href={href} go={go} />
        ) : (
          <NotFound what="المدرّس" href={href} go={go} />
        );
      case 'lessons':
        return <Lessons lessons={lessons} reviews={reviews} onMove={(id) => setOverlay({ kind: 'move', id })} onCancel={(id) => setOverlay({ kind: 'cancel', id })} href={href} go={go} />;
      case 'room':
        if (!lesson) return <NotFound what="الحصة" href={href} go={go} />;
        if (!canJoin(lesson) || lesson.mode !== 'online')
          return (
            <div className={x.page}>
              <h1>الغرفة مغلقة</h1>
              <Empty
                icon="lock"
                title={lesson.status === 'cancelled' ? 'أُلغيت هذه الحصة' : !isUpcoming(lesson) ? 'انتهت هذه الحصة' : lesson.mode === 'home' ? 'هذه الحصة في المنزل وليس لها غرفة' : 'تفتح الغرفة قبل الموعد بعشر دقائق'}
                hint={when(lesson.date, lesson.hour)}
                action={<Link className={`${s.btn} ${s.btnPrimary}`} to={href('lessons')} go={() => go('lessons')}>العودة إلى حصصي</Link>}
              />
            </div>
          );
        return (
          <Room
            key={lesson.id}
            lesson={lesson}
            strokes={boards[lesson.id] ?? []}
            onStrokes={(fn) => setBoards((b) => ({ ...b, [lesson.id]: fn(b[lesson.id] ?? []) }))}
            onEnd={() => {
              setLessons((list) => list.map((l) => (l.id === lesson.id ? { ...l, status: 'done' } : l)));
              go('review', lesson.id);
            }}
          />
        );
      case 'review': {
        const t = lesson ? tutorById.get(lesson.tutor) : undefined;
        if (!lesson || !t) return <NotFound what="الحصة" href={href} go={go} />;
        const done = reviews.some((r) => r.lesson === lesson.id);
        return (
          <div className={x.page}>
            <Link className={x.back} to={href('lessons')} go={() => go('lessons')}><Icon name="arrowR" size={18} /> حصصي</Link>
            <h1>كيف كانت حصة {lesson.subject}؟</h1>
            <p>مع {t.name}، {when(lesson.date, lesson.hour)}</p>
            {done || !isAttended(lesson) ? (
              <Empty
                icon={done ? 'check' : 'clock'}
                title={done ? 'وصلنا تقييمك' : lesson.status === 'cancelled' ? 'لا تقييم لحصة ملغاة' : 'التقييم يفتح بعد انتهاء الحصة'}
                action={<Link className={`${s.btn} ${s.btnPrimary}`} to={href('tutor', t.id)} go={() => go('tutor', t.id)}>صفحة المدرّس</Link>}
              />
            ) : (
              <ReviewForm
                key={lesson.id}
                lesson={lesson}
                onSubmit={(r) => {
                  setReviews((list) => [r, ...list]);
                  show('نُشر تقييمك في صفحة المدرّس');
                  go('tutor', t.id);
                }}
              />
            )}
          </div>
        );
      }
    }
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>{APP}</p>
          <p>دروس خصوصية تبدأ من جدول المدرّس: ترى الساعات الفارغة وتختار منها مباشرة.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'search', label: 'المدرّسون', icon: 'users' },
            { id: 'lessons', label: 'حصصي', icon: 'calendar', count: upcoming },
          ]}
          current={page === 'tutor' ? 'search' : page === 'search' ? 'search' : 'lessons'}
          href={href}
          go={go}
        />
      }
      overlay={
        <>
          {overlay?.kind === 'checkout' && tutor && selected.length > 0 && (
            <Sheet title={`الحجز مع ${tutor.name}`} onClose={close}>
              <Checkout tutor={tutor} slots={selected} credits={credits[tutor.id] ?? 0} onConfirm={book} />
            </Sheet>
          )}
          {overlay?.kind === 'move' && target && targetTutor && (
            <Sheet title="اختر موعداً جديداً" onClose={close}>
              <p className={x.rule}>{ruleFor(target).text}</p>
              <AvailabilityGrid tutor={targetTutor} lessons={lessons} selected={newSlot ? [newSlot] : []} onToggle={(k) => setNewSlot(k === newSlot ? '' : k)} />
              <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={!newSlot} onClick={move}>
                {newSlot ? `انقل إلى ${when(parseKey(newSlot).date, parseKey(newSlot).hour)}` : 'اختر مربعاً متاحاً'}
              </button>
            </Sheet>
          )}
          {overlay?.kind === 'cancel' && target && (
            <Dialog title="إلغاء الحصة؟" onClose={close}>
              <p>
                {hoursUntil(target.date, target.hour) >= FREE_WINDOW
                  ? 'تعود الحصة إلى رصيدك مع المدرّس لتحجزها في وقت آخر.'
                  : 'بقي أقل من 24 ساعة، لذلك لن تُسترد قيمة الحصة.'}
              </p>
              <div className={x.actions}>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={cancel}>ألغِ الحصة</button>
                <button type="button" className={s.btn} onClick={close}>أبقِ الموعد</button>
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
