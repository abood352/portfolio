import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';
import x from './mudarris.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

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
  quote?: { by: string; text: string; stars: number; daysAgo: number };
  /** share of weekly cells that are open */
  open: number;
}

const TUTORS: Tutor[] = [
  { id: 'nouf', name: 'نوف الحربي', subjects: ['رياضيات', 'فيزياء'], grades: ['middle', 'high'], modes: ['online', 'home'], price: 135, rating: 4.7, reviews: 87, city: 'الرياض', years: 7, headline: 'بكالوريوس رياضيات، تحصيلي وقدرات', bio: 'الحصة 60 دقيقة. ورقة تمارين بعدها. أحتاج صورة المقرر قبل أول حصة.', quote: { by: 'أم طالب ثالث ثانوي', text: 'ممتازة بس تأخرت 10 دقايق مرة', stars: 4, daysAgo: 16 }, open: 40 },
  { id: 'faisal', name: 'فيصل العتيبي', subjects: ['لغة إنجليزية'], grades: ['primary', 'middle', 'high', 'uni'], modes: ['online'], price: 115, rating: 4.8, reviews: 131, city: 'جدة', years: 9, headline: 'محادثة وSTEP', bio: '60 دقيقة، نصفها محادثة. واجب تسجيل صوتي قصير. لاختبار STEP أرسل آخر درجة لك.', quote: { by: 'طالبة جامعية', text: 'رفع STEP من 67 إلى 81', stars: 5, daysAgo: 34 }, open: 45 },
  { id: 'reem', name: 'ريم القحطاني', subjects: ['كيمياء'], grades: ['high', 'uni'], modes: ['online', 'home'], price: 165, rating: 4.3, reviews: 23, city: 'الدمام', years: 5, headline: 'كيمياء ثانوي وتحضيري', bio: 'الحصة 60 دقيقة. ملخص صفحة واحدة بعدها و5 مسائل واجب. أرسل أرقام الفصول قبلها.', quote: { by: 'طالب تحضيري', text: 'الملخص يفيد قبل الميد، خاصة المولارية', stars: 5, daysAgo: 41 }, open: 32 },
  { id: 'majed', name: 'ماجد الشهري', subjects: ['برمجة', 'رياضيات'], grades: ['high', 'uni'], modes: ['online'], price: 175, rating: 4.9, reviews: 6, city: 'أبها', years: 6, headline: 'Python ومقدمة برمجة 101', bio: '60 دقيقة على شاشة مشتركة. تمرين برمجي بين الحصتين. جهز Python على جهازك قبل أول حصة.', quote: { by: 'طالب سنة أولى', text: 'حلينا واجب الحلقات سوا وفهمت وين الغلط', stars: 5, daysAgo: 12 }, open: 30 },
  { id: 'hessa', name: 'حصة بنت عبدالرحمن الدوسري', subjects: ['لغة عربية'], grades: ['primary', 'middle'], modes: ['home', 'online'], price: 90, rating: 4.6, reviews: 74, city: 'الرياض', years: 11, headline: 'تأسيس قراءة وإملاء، صفوف 1–6', bio: '45 دقيقة قراءة و15 إملاء. ورقة واجب قصيرة. أحتاج كتاب لغتي.', quote: { by: 'ولية أمر، صف ثاني', text: 'بنتي صارت تقرأ السطر كامل بدون تهجي', stars: 5, daysAgo: 23 }, open: 48 },
  { id: 'saad', name: 'محمود عبد اللطيف السيد', subjects: ['فيزياء'], grades: ['high', 'uni'], modes: ['home'], price: 150, rating: 4.6, reviews: 0, city: 'المدينة المنورة', years: 4, headline: 'فيزياء 101 و102', bio: 'الحصة 60 دقيقة في المنزل. مسائل من نماذج سابقة. أحتاج مفردات المقرر قبل أول حصة.', open: 36 },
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
  ref: string;
  amount: number;
  district?: string;
  /** lesson the user added for a tutor outside the catalog */
  own?: { name: string; phone: string; paid: boolean };
}
interface Payment {
  id: string;
  ref: string;
  date: string;
  label: string;
  pack: string;
  amount: number;
}
interface Contact {
  mobile: string;
  district: string;
}
interface Review {
  date?: string;
  lesson: string;
  tutor: string;
  stars: number;
  tags: string[];
  text: string;
}
type Credits = Record<string, number>;

const newRef = () => `MD-${String(new Date().getFullYear()).slice(2)}-${String(Math.floor(Math.random() * 90000) + 10000)}`;

/** first bookable hour at or after `now + offsetHours` (the running hour counts) */
function slotAfter(offsetHours: number) {
  const from = new Date(Date.now() + offsetHours * 3_600_000);
  const date = localIso(from);
  const hour = HOURS.find((h) => h >= from.getHours());
  return hour === undefined ? { date: addDays(date, 1), hour: HOURS[0] } : { date, hour };
}

/** upcoming sample lessons and how far ahead each one sits, in hours */
const SEED_AHEAD: Record<string, number> = { 'ls-live': 0, 'ls-soon': 7, 'ls-next': 72, 'ls-home': 144 };

function seedSlot(id: string) {
  if (id !== 'ls-soon') return slotAfter(SEED_AHEAD[id]);
  const live = slotAfter(SEED_AHEAD['ls-live']);
  return slotAfter(Math.max(SEED_AHEAD[id], hoursUntil(live.date, live.hour) + 2));
}

function seedLessons(): Lesson[] {
  const base = { grade: 'high' as Grade, mode: 'online' as Mode, moves: 0, status: 'booked' as const };
  const day = (n: number) => addDays(today(), n);
  return [
    { ...base, id: 'ls-live', tutor: 'nouf', subject: 'رياضيات', ...seedSlot('ls-live'), ref: 'MD-26-04817', amount: 135 },
    { ...base, id: 'ls-soon', tutor: 'faisal', subject: 'لغة إنجليزية', ...seedSlot('ls-soon'), ref: 'MD-26-04822', amount: 0 },
    { ...base, id: 'ls-next', tutor: 'reem', subject: 'كيمياء', ...seedSlot('ls-next'), moves: 1, ref: 'MD-26-04830', amount: 165 },
    { ...base, id: 'ls-home', tutor: 'hessa', subject: 'لغة عربية', grade: 'primary', mode: 'home', district: 'حي الياسمين', ...seedSlot('ls-home'), ref: 'MD-26-04841', amount: 90 },
    { ...base, id: 'ls-old', tutor: 'majed', subject: 'برمجة', date: day(-5), hour: 19, status: 'done', ref: 'MD-26-04702', amount: 175 },
    { ...base, id: 'ls-rated', tutor: 'nouf', subject: 'رياضيات', date: day(-13), hour: 17, status: 'done', ref: 'MD-26-04561', amount: 135 },
    { ...base, id: 'ls-void', tutor: 'faisal', subject: 'لغة إنجليزية', date: day(-20), hour: 16, status: 'cancelled', ref: 'MD-26-04418', amount: 0 },
    { ...base, id: 'ls-first', tutor: 'reem', subject: 'كيمياء', date: day(-33), hour: 18, status: 'done', ref: 'MD-26-04203', amount: 165 },
  ];
}

const seedReviews = (): Review[] => [
  { lesson: 'ls-rated', tutor: 'nouf', stars: 5, tags: ['شرح واضح'], text: 'راجعنا المتتابعات وحلينا 12 سؤال', date: addDays(today(), -13) },
  { lesson: 'ls-first', tutor: 'reem', stars: 4, tags: ['أمثلة مفيدة'], text: '', date: addDays(today(), -33) },
];

function seedPayments(): Payment[] {
  const row = (ref: string, ago: number, label: string, pack: string, amount: number): Payment => ({ id: ref, ref, date: addDays(today(), -ago), label, pack, amount });
  return [
    row('MD-26-04841', 1, 'لغة عربية مع حصة بنت عبدالرحمن الدوسري', 'بالحصة', 90),
    row('MD-26-04830', 2, 'كيمياء مع ريم القحطاني', 'بالحصة', 165),
    row('MD-26-04817', 3, 'رياضيات مع نوف الحربي', 'بالحصة', 135),
    row('MD-26-04702', 8, 'برمجة مع ماجد الشهري', 'بالحصة', 175),
    row('MD-26-04561', 15, 'رياضيات مع نوف الحربي', 'بالحصة', 135),
    row('MD-26-04418', 24, 'لغة إنجليزية مع فيصل العتيبي', 'باقة 4 حصص', 414),
    row('MD-26-04203', 35, 'كيمياء مع ريم القحطاني', 'بالحصة', 165),
  ];
}

const tutorName = (l: Lesson) => l.own?.name ?? tutorById.get(l.tutor)?.name ?? 'مدرّس';

/* ───────── sharing ───────── */
function lessonText(l: Lesson) {
  return [
    `حصة ${l.subject} مع ${tutorName(l)}`,
    when(l.date, l.hour),
    l.mode === 'home' ? `في المنزل${l.district ? `، ${l.district}` : ''}` : MODES.online,
    l.amount ? `المبلغ: ${sar(l.amount)}` : 'من رصيد الباقة',
    `المرجع: ${l.ref}`,
  ].join('\n');
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function addToCalendar(l: Lesson) {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const start = startOf(l.date, l.hour);
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mudarris//lessons//AR', 'BEGIN:VEVENT',
    `UID:${l.ref}@mudarris`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + 3_600_000)}`,
    `SUMMARY:حصة ${l.subject} مع ${tutorName(l)}`, `DESCRIPTION:${lessonText(l).replace(/\n/g, '\\n')}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', 'DESCRIPTION:موعد الحصة بعد ساعة', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  download(`${l.ref}.ics`, ics, 'text/calendar;charset=utf-8');
}

type Show = (text: string, tone?: 'ok' | 'err') => void;
const copy = (text: string, show: Show) => {
  const failed = () => show('تعذر النسخ من هذا المتصفح', 'err');
  if (!navigator.clipboard) return failed();
  navigator.clipboard.writeText(text).then(() => show('نُسخ النص'), failed);
};

function ShareButtons({ lesson, show }: { lesson: Lesson; show: Show }) {
  return (
    <div className={x.share}>
      <button type="button" className={x.textBtn} onClick={() => copy(lessonText(lesson), show)}>نسخ للواتساب</button>
      <button type="button" className={x.textBtn} onClick={() => addToCalendar(lesson)}>أضف للتقويم</button>
    </div>
  );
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

/* ───────── small pieces ───────── */
function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/** the coming seven days of one tutor: day letter over the number of free hours */
function WeekStrip({ tutor, lessons }: { tutor: Tutor; lessons: Lesson[] }) {
  return (
    <span className={x.strip}>
      {Array.from({ length: 7 }, (_, i) => addDays(today(), i)).map((d) => {
        const free = HOURS.filter((h) => cellState(tutor, d, h, lessons) === 'open').length;
        return (
          <span key={d} data-none={!free || undefined}>
            <small aria-hidden="true">{gDate(d, { weekday: 'narrow' })}</small>
            <b className={x.num} aria-hidden="true">{free}</b>
            <span className={x.srOnly}>{`${dayName(d)}: ${arCount(free, 'ساعة', 'ساعتان', 'ساعات', 'ساعة')} متاحة، `}</span>
          </span>
        );
      })}
    </span>
  );
}

const normalize = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();

function scoreOf(tutor: Tutor, reviews: Review[]) {
  const mine = reviews.filter((r) => r.tutor === tutor.id);
  const count = tutor.reviews + mine.length;
  return { count, rating: count ? (tutor.rating * tutor.reviews + mine.reduce((a, r) => a + r.stars, 0)) / count : 0 };
}

function nextSlot(tutor: Tutor, lessons: Lesson[]) {
  for (let i = 0; i < WEEKS * 7; i++) {
    const date = addDays(today(), i);
    const hour = HOURS.find((h) => cellState(tutor, date, h, lessons) === 'open');
    if (hour !== undefined) return { date, hour };
  }
  return null;
}

function Stars({ value }: { value: number }) {
  return (
    <span className={x.rating}>
      <Icon name="star" size={14} />
      <b className={x.num}>{value.toFixed(1)}</b>
    </span>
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
      <p className={x.note}>اختر موعداً أو أكثر من المربعات المؤطرة.</p>
      <div className={x.grid}>
        <span />
        {days.map((d) => (
          <span key={d} className={x.dayHead} data-today={d === today() || undefined}>
            <small>{gDate(d, { weekday: 'narrow' })}</small>
            <b className={x.num}>{gDate(d, { day: 'numeric' })}</b>
          </span>
        ))}
        {HOURS.map((h) => (
          <div key={h} className={x.gridRow}>
            {h === 15 && <span className={x.band}>لا حصص من 11 ص إلى 3 م</span>}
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
        <li data-k="off">خارج الأوقات</li>
      </ul>
    </div>
  );
}

function NotFound({ href, go, title }: { href: Href; go: Go; title: string }) {
  return (
    <div className={x.page}>
      <h1>{title}</h1>
      <Blank
        title="الرابط لا يقود إلى شيء"
        action={
          <Link className={`${x.btn} ${x.primary}`} to={href('search')} go={() => go('search')}>تصفح المدرّسين</Link>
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
  sort: 'rating' | 'price' | 'soon';
}
const NO_FILTERS: Filters = { q: '', subject: '', grade: '', mode: '', sort: 'rating' };

const SORTS: Record<Filters['sort'], string> = { rating: 'الأعلى تقييماً', price: 'الأقل سعراً', soon: 'أقرب موعد' };

function Search({ filters, set, lessons, reviews, href, go }: { filters: Filters; set: (f: Filters) => void; lessons: Lesson[]; reviews: Review[]; href: Href; go: Go }) {
  const soonest = (t: Tutor) => {
    const slot = nextSlot(t, lessons);
    return slot ? startOf(slot.date, slot.hour) : Number.MAX_SAFE_INTEGER;
  };
  const list = TUTORS.filter(
    (t) =>
      (!filters.subject || t.subjects.includes(filters.subject)) &&
      (!filters.grade || t.grades.includes(filters.grade)) &&
      (!filters.mode || t.modes.includes(filters.mode)) &&
      (!filters.q.trim() || normalize(`${t.name} ${t.city} ${t.subjects.join(' ')}`).includes(normalize(filters.q.trim()))),
  ).sort((a, b) => (filters.sort === 'price' ? a.price - b.price : filters.sort === 'soon' ? soonest(a) - soonest(b) : scoreOf(b, reviews).rating - scoreOf(a, reviews).rating));
  return (
    <div className={x.page}>
      <header className={x.topBar}>
        <h1 className={x.brand}>{APP}</h1>
        <label className={x.searchBox}>
          <Icon name="search" />
          <input type="search" value={filters.q} onChange={(e) => set({ ...filters, q: e.target.value })} placeholder="اسم المدرّس أو المدينة" aria-label="بحث" />
        </label>
      </header>
      <div className={x.filters}>
        <label className={x.field}>
          <span>المادة</span>
          <select className={x.input} value={filters.subject} onChange={(e) => set({ ...filters, subject: e.target.value })}>
            <option value="">كل المواد</option>
            {SUBJECTS.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>المرحلة</span>
          <select className={x.input} value={filters.grade} onChange={(e) => set({ ...filters, grade: e.target.value as Grade | '' })}>
            <option value="">الكل</option>
            {Object.entries(GRADES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>الطريقة</span>
          <select className={x.input} value={filters.mode} onChange={(e) => set({ ...filters, mode: e.target.value as Mode | '' })}>
            <option value="">الكل</option>
            <option value="online">{MODES.online}</option>
            <option value="home">{MODES.home}</option>
          </select>
        </label>
      </div>
      <div className={x.listHead}>
        <h2>{arCount(list.length, 'مدرّس واحد', 'مدرّسان', 'مدرّسين', 'مدرّساً')}</h2>
        <select className={x.sort} value={filters.sort} onChange={(e) => set({ ...filters, sort: e.target.value as Filters['sort'] })} aria-label="ترتيب المدرّسين">
          {Object.entries(SORTS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>
      {list.length === 0 ? (
        <Blank
          title="لا يوجد مدرّس بهذه المواصفات"
          hint="جرّب مرحلة أخرى أو أزل طريقة الحصة."
          action={
            <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => set(NO_FILTERS)}>مسح التصفية</button>
          }
        />
      ) : (
        <ul className={x.tutors}>
          {list.map((t) => {
            const score = scoreOf(t, reviews);
            const slot = nextSlot(t, lessons);
            return (
              <li key={t.id}>
                <Link className={x.tutorCard} to={href('tutor', t.id)} go={() => go('tutor', t.id)}>
                  <span className={x.tutorMain}>
                    <b>{t.name}</b>
                    <small>{t.subjects.join(' و')}، {t.city}</small>
                    <small>{t.headline}</small>
                    <span className={x.tutorMeta}>
                      {score.count ? <><Stars value={score.rating} /><small>({score.count})</small></> : <span className={x.fresh}>لا تقييمات بعد</span>}
                    </span>
                  </span>
                  <span className={x.tutorPrice}>
                    <b>{sar(t.price)}</b>
                    <small>60 دقيقة</small>
                  </span>
                  <WeekStrip tutor={t} lessons={lessons} />
                  <span className={x.nextSlot}>
                    {slot ? `أقرب موعد: ${slot.date === today() ? 'اليوم' : dayName(slot.date)} ${timeLabel(slot.hour * 60)}` : 'لا مواعيد متاحة'}
                  </span>
                </Link>
              </li>
            );
          })}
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
  pack: string;
  mobile: string;
  district: string;
  creditsLeft: number;
}

function Checkout({ tutor, slots, credits, contact, onConfirm }: { tutor: Tutor; slots: string[]; credits: number; contact: Contact; onConfirm: (b: Booking) => void }) {
  const need = Math.max(0, slots.length - credits);
  const [subject, setSubject] = useState(tutor.subjects[0]);
  const [grade, setGrade] = useState<Grade>(tutor.grades[tutor.grades.length - 1]);
  const [mode, setMode] = useState<Mode>(tutor.modes[0]);
  const [pack, setPack] = useState<PackId>('single');
  const [district, setDistrict] = useState(contact.district);
  const [mobile, setMobile] = useState(contact.mobile);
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
    run(() => onConfirm({ slots, subject, grade, mode, total, pack: chosen.label, mobile, district: mode === 'home' ? district.trim() : '', creditsLeft: credits + bought - slots.length }));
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
        <label className={x.field}>
          <span>المادة</span>
          <select className={x.input} value={subject} onChange={(e) => setSubject(e.target.value)}>
            {tutor.subjects.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>المرحلة</span>
          <select className={x.input} value={grade} onChange={(e) => setGrade(e.target.value as Grade)}>
            {tutor.grades.map((g) => (
              <option key={g} value={g}>{GRADES[g]}</option>
            ))}
          </select>
        </label>
      </div>
      <div className={x.segmented} role="group" aria-label="طريقة الحصة">
        {tutor.modes.map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{MODES[m]}</button>
        ))}
      </div>
      {mode === 'home' && (
        <label className={x.field}>
          <span>الحي</span>
          <input className={x.input} value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="مثال: حي الياسمين" aria-invalid={tried && !!districtErr} />
          {tried && districtErr && <small className={x.error} role="alert">{districtErr}</small>}
        </label>
      )}
      <label className={x.field}>
        <span>رقم الجوال</span>
        <input className={x.input} dir="ltr" inputMode="numeric" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} placeholder="05xxxxxxxx" aria-invalid={tried && !!mobileErr} />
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
      <button type="submit" className={`${x.btn} ${x.primary} ${x.wide}`} disabled={pending}>{pending ? 'جارٍ الحجز' : total ? 'ادفع واحجز' : 'احجز من الرصيد'}</button>
      <p className={x.note}>لا يُخصم أي مبلغ.</p>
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
  const { count, rating } = scoreOf(tutor, reviews);
  return (
    <div className={x.page}>
      <Link className={x.back} to={href('search')} go={() => go('search')}><Icon name="arrowR" size={18} /> المدرّسون</Link>
      <header className={x.profile}>
        <div className={x.nameRow}>
          <h1>{tutor.name}</h1>
          <b className={x.price}>{sar(tutor.price)} / 60 دقيقة</b>
        </div>
        <p>{tutor.headline}</p>
        <div className={x.tutorMeta}>
          {count ? (
            <>
              <Stars value={rating} />
              <span>{arCount(count, 'تقييم واحد', 'تقييمان', 'تقييمات', 'تقييماً')}</span>
            </>
          ) : (
            <span className={x.fresh}>لا تقييمات بعد</span>
          )}
          <span>خبرة {arCount(tutor.years, 'سنة', 'سنتين', 'سنوات', 'سنة')}</span>
        </div>
        <p className={x.tags}>{tutor.grades.map((g) => GRADES[g]).join('، ')}. {tutor.modes.map((m) => MODES[m]).join(' أو ')}.</p>
      </header>
      <section className={x.block}>
        <h2>المواعيد المتاحة</h2>
        {credits > 0 && <p className={x.credit}>لديك رصيد {lessonsCount(credits)} مع هذا المدرّس</p>}
        <AvailabilityGrid tutor={tutor} lessons={lessons} selected={selected} onToggle={onToggle} />
      </section>
      <section className={x.block}>
        <h2>عن الحصة</h2>
        <p>{tutor.bio}</p>
      </section>
      <section className={x.block}>
        <h2>التقييمات</h2>
        {!count && <p className={x.note}>لا تقييمات بعد.</p>}
        <ul className={x.quotes}>
          {mine.map((r) => (
            <li key={r.lesson}>
              <Stars value={r.stars} />
              <p>{r.text || r.tags.join('، ')}</p>
              <small>تقييمك{r.date ? `، ${gDate(r.date)}` : ''}</small>
            </li>
          ))}
          {tutor.quote && (
            <li>
              <Stars value={tutor.quote.stars} />
              <p>{tutor.quote.text}</p>
              <small>{tutor.quote.by}، {gDate(addDays(today(), -tutor.quote.daysAgo))}</small>
            </li>
          )}
        </ul>
      </section>
      {selected.length > 0 && (
        <div className={x.bookBar}>
          <span>{lessonsCount(selected.length)}</span>
          <button type="button" className={`${x.btn} ${x.primary}`} onClick={onBook}>احجز</button>
        </div>
      )}
    </div>
  );
}

/* ───────── lessons ───────── */
function ruleFor(l: Lesson) {
  const left = hoursUntil(l.date, l.hour);
  if (l.own) return { can: false, fee: 0, text: `${sar(l.amount)}، ${l.own.paid ? 'مدفوعة' : 'غير مدفوعة'}${l.own.phone ? `، ${l.own.phone}` : ''}` };
  if (l.moves >= MAX_MOVES) return { can: false, fee: 0, text: 'استُنفد تغيير الموعد لهذه الحصة (مرتان).' };
  if (left >= FREE_WINDOW) {
    const limit = new Date(startOf(l.date, l.hour) - FREE_WINDOW * 3_600_000);
    return { can: true, fee: 0, text: `التغيير مجاني حتى ${when(localIso(limit), limit.getHours())}.` };
  }
  if (left >= LOCK_WINDOW) return { can: true, fee: LATE_FEE, text: `بقي أقل من 24 ساعة: التغيير برسم ${sar(LATE_FEE)}.` };
  return { can: false, fee: 0, text: 'بقي أقل من 6 ساعات: لا يمكن تغيير الموعد.' };
}

function Lessons({ lessons, reviews, payments, contact, show, onAdd, onDone, onPaid, onMove, onCancel, href, go }: {
  lessons: Lesson[];
  reviews: Review[];
  payments: Payment[];
  contact: Contact;
  show: Show;
  onAdd: () => void;
  onDone: (l: Lesson) => void;
  onPaid: (l: Lesson) => void;
  onMove: (id: string) => void;
  onCancel: (id: string) => void;
  href: Href;
  go: Go;
}) {
  const [tab, setTab] = useState<'next' | 'past' | 'pay'>('next');
  const byTime = (a: Lesson, b: Lesson) => startOf(a.date, a.hour) - startOf(b.date, b.hour);
  const list = tab === 'next' ? lessons.filter(isUpcoming).sort(byTime) : lessons.filter((l) => !isUpcoming(l)).sort((a, b) => byTime(b, a));
  return (
    <div className={x.page}>
      <div className={x.listHead}>
        <h1>حصصي</h1>
        <button type="button" className={x.textBtn} onClick={onAdd}>أضف حصة</button>
      </div>
      {contact.mobile && <p className={x.note}>جوالك: <bdi>{contact.mobile}</bdi>{contact.district && `، ${contact.district}`}</p>}
      <div className={x.segmented} role="group" aria-label="نوع الحصص">
        <button type="button" aria-pressed={tab === 'next'} onClick={() => setTab('next')}>القادمة</button>
        <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>السجل</button>
        <button type="button" aria-pressed={tab === 'pay'} onClick={() => setTab('pay')}>المدفوعات</button>
      </div>
      {tab === 'pay' ? (
        <Payments payments={payments} show={show} />
      ) : list.length === 0 ? (
        <Blank
          title={tab === 'next' ? 'لا حصص قادمة' : 'السجل فارغ'}
          hint={tab === 'next' ? 'احجز من جدول مدرّس أو أضف حصة مدرّسك.' : 'الحصص المنتهية والملغاة.'}
          action={
            <Link className={`${x.btn} ${x.primary}`} to={href('search')} go={() => go('search')}>تصفح المدرّسين</Link>
          }
        />
      ) : (
        <ul className={x.lessons}>
          {list.map((l) => {
            const t = tutorById.get(l.tutor);
            const started = hoursUntil(l.date, l.hour) <= 0;
            const rule = ruleFor(l);
            const reviewed = reviews.find((r) => r.lesson === l.id);
            const live = canJoin(l);
            return (
              <li key={l.id} className={x.lesson} data-live={live || undefined}>
                <div className={x.slip}>
                  <b className={x.num}>{gDate(l.date, { day: 'numeric' })}</b>
                  <small>{gDate(l.date, { month: 'long' })}</small>
                </div>
                <div className={x.lessonBody}>
                  <h2>{l.subject} مع {tutorName(l)}</h2>
                  <p>{dayName(l.date)}، {timeLabel(l.hour * 60)}، {MODES[l.mode]}{l.district ? `، ${l.district}` : ''}{l.moves ? `، نُقلت ${l.moves === 1 ? 'مرة' : 'مرتين'}` : ''}</p>
                  <p className={x.ref}><bdi>{l.ref}</bdi></p>
                  {tab === 'next' ? (
                    <>
                      <p className={x.rule} data-fee={(!live && rule.fee > 0) || undefined}><Icon name="clock" size={14} /> {live ? (l.mode === 'online' ? 'الغرفة مفتوحة الآن' : 'حان موعد الحصة.') : rule.text}</p>
                      <div className={x.actions}>
                        {l.mode === 'online' && live && (
                          <Link className={`${x.btn} ${x.primary}`} to={href('room', l.id)} go={() => go('room', l.id)}>دخول الغرفة</Link>
                        )}
                        {(l.mode === 'home' || l.own) && started && (
                          <button type="button" className={`${x.btn} ${x.sm} ${x.primary}`} onClick={() => onDone(l)}>تمت الحصة</button>
                        )}
                        {l.own && !l.own.paid && (
                          <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => onPaid(l)}>سجّل الدفع</button>
                        )}
                        {!live && (
                          <>
                            {!l.own && <button type="button" className={`${x.btn} ${x.sm}`} disabled={!rule.can} onClick={() => onMove(l.id)}>انقل</button>}
                            <button type="button" className={`${x.btn} ${x.sm} ${x.danger}`} onClick={() => onCancel(l.id)}>ألغِ</button>
                          </>
                        )}
                      </div>
                      <ShareButtons lesson={l} show={show} />
                    </>
                  ) : (
                    <div className={x.actions}>
                      {l.status === 'cancelled' ? (
                        <span className={x.state}><Icon name="x" size={14} /> ملغاة</span>
                      ) : l.own ? (
                        <span className={x.state}><Icon name="check" size={14} /> تمت</span>
                      ) : reviewed ? (
                        <span className={x.state}><Icon name="check" size={14} /> قيّمتها بـ <b className={x.num}>{reviewed.stars}</b> من 5</span>
                      ) : (
                        <Link className={`${x.btn} ${x.primary} ${x.sm}`} to={href('review', l.id)} go={() => go('review', l.id)}>قيّم الحصة</Link>
                      )}
                      {l.own && !l.own.paid && l.status !== 'cancelled' && (
                        <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => onPaid(l)}>سجّل الدفع</button>
                      )}
                      {l.own && l.status !== 'cancelled' && <span className={x.state}>{l.own.paid ? 'مدفوعة' : 'غير مدفوعة'}</span>}
                      {t && <Link className={`${x.btn} ${x.sm}`} to={href('tutor', t.id)} go={() => go('tutor', t.id)}>احجز مجدداً</Link>}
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

/* ───────── payments ───────── */
const vatOf = (amount: number) => (amount * 15) / 115;

function Payments({ payments, show }: { payments: Payment[]; show: Show }) {
  if (!payments.length) return <Blank title="لا مدفوعات" hint="يظهر هنا كل حجز أو رسم نقل." />;
  const total = payments.reduce((a, p) => a + p.amount, 0);
  const receipt = (p: Payment) =>
    [`إيصال ${p.ref}`, gDate(p.date), p.label, p.pack, `المبلغ: ${sar(p.amount, 2)}`, `منها ضريبة 15%: ${sar(vatOf(p.amount), 2)}`].join('\n');
  const csv = () => {
    // a leading quote stops spreadsheet apps from running typed names as formulas
    const cell = (v: string) => `"${v.replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['المرجع', 'التاريخ', 'البيان', 'النوع', 'المبلغ', 'الضريبة'], ...payments.map((p) => [p.ref, p.date, p.label, p.pack, p.amount.toFixed(2), vatOf(p.amount).toFixed(2)])];
    download('mudarris-payments.csv', '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  };
  return (
    <>
      <ul className={x.payments}>
        {payments.map((p) => (
          <li key={p.id} className={x.payment}>
            <span>
              <b>{p.label}</b>
              <small>{gDate(p.date)}، {p.pack}، <bdi>{p.ref}</bdi></small>
            </span>
            <strong>{sar(p.amount)}</strong>
            <button type="button" className={x.textBtn} onClick={() => copy(receipt(p), show)}>نسخ الإيصال</button>
          </li>
        ))}
      </ul>
      <dl className={x.sum}>
        <div>
          <dt>ضريبة القيمة المضافة 15% (ضمن المبلغ)</dt>
          <dd>{sar(vatOf(total), 2)}</dd>
        </div>
        <div className={x.sumTotal}>
          <dt>المجموع</dt>
          <dd>{sar(total)}</dd>
        </div>
      </dl>
      <button type="button" className={`${x.btn} ${x.wide}`} onClick={csv}>تصدير CSV</button>
    </>
  );
}

/* ───────── own lesson ───────── */
function AddLesson({ onSave }: { onSave: (l: Lesson) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [date, setDate] = useState(today);
  const [hour, setHour] = useState(17);
  const [price, setPrice] = useState('');
  const [paid, setPaid] = useState(false);
  const [tried, setTried] = useState(false);
  const nameErr = name.trim().length < 2 ? 'اكتب اسم المدرّس' : '';
  const phoneErr = phone && !/^05\d{8}$/.test(phone) ? 'رقم جوال من 10 خانات يبدأ بـ 05' : '';
  const priceErr = Number(price) > 0 ? '' : 'اكتب السعر بالريال';
  const dateErr = date ? '' : 'اختر التاريخ';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameErr || phoneErr || priceErr || dateErr) return;
    onSave({ id: `ls-${uid()}`, tutor: 'own', subject, date, hour, grade: 'high', mode: 'home', moves: 0, status: 'booked', ref: newRef(), amount: Number(price), own: { name: name.trim(), phone, paid } });
  };
  const field = (label: string, err: string, input: ReactNode) => (
    <label className={x.field}>
      <span>{label}</span>
      {input}
      {tried && err && <small className={x.error} role="alert">{err}</small>}
    </label>
  );
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      {field('اسم المدرّس', nameErr, <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} />)}
      {field('الجوال (اختياري)', phoneErr, <input className={x.input} dir="ltr" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />)}
      {field('المادة', '', <select className={x.input} value={subject} onChange={(e) => setSubject(e.target.value)}>{SUBJECTS.map((v) => <option key={v}>{v}</option>)}</select>)}
      <div className={x.filterRow}>
        {field('التاريخ', dateErr, <input className={x.input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />)}
        {field('الوقت', '', <select className={x.input} value={hour} onChange={(e) => setHour(Number(e.target.value))}>{Array.from({ length: 16 }, (_, i) => i + 7).map((h) => <option key={h} value={h}>{timeLabel(h * 60)}</option>)}</select>)}
      </div>
      {field('السعر (ر.س)', priceErr, <input className={x.input} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} />)}
      <label className={x.check}>
        <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> مدفوعة
      </label>
      <button type="submit" className={`${x.btn} ${x.primary} ${x.wide}`}>أضف الحصة</button>
    </form>
  );
}

/* ───────── lesson room ───────── */
interface Stroke {
  id: string;
  color: number;
  points: [number, number][];
}
const PENS = ['حبر كحلي', 'حبر أخضر', 'حبر أحمر'];
const SHAPES: { label: string; points: [number, number][] }[] = [
  { label: 'محاور', points: [[40, 40], [40, 250], [270, 250]] },
  { label: 'مثلث', points: [[150, 70], [70, 230], [240, 230], [150, 70]] },
  { label: 'دائرة', points: Array.from({ length: 33 }, (_, i) => [150 + 80 * Math.cos((i / 32) * Math.PI * 2), 160 + 80 * Math.sin((i / 32) * Math.PI * 2)] as [number, number]) },
];
function Room({ lesson, strokes, onStrokes, onEnd }: { lesson: Lesson; strokes: Stroke[]; onStrokes: (fn: (s: Stroke[]) => Stroke[]) => void; onEnd: () => void }) {
  const tutor = tutorById.get(lesson.tutor) ?? TUTORS[0];
  const [cleared, setCleared] = useState<Stroke[]>([]);
  const [pen, setPen] = useState(0);
  const [draft, setDraft] = useState<Stroke | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [confirm, setConfirm] = useState(false);
  const drawing = useRef<Stroke | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const seconds = Math.floor((now - startOf(lesson.date, lesson.hour)) / 1000);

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
  const all = draft ? [...strokes, draft] : strokes;

  return (
    <div className={x.page}>
      <div className={x.roomHead}>
        <div>
          <h1>غرفة {lesson.subject}</h1>
          <small>مع {tutor.name}</small>
        </div>
        <span className={x.timer}>
          {seconds < 0 ? `تبدأ ${lesson.date === today() ? '' : `${dayName(lesson.date)} `}${timeLabel(lesson.hour * 60)}` : <span className={x.num} dir="ltr">{pad(Math.floor(seconds / 60))}:{pad(seconds % 60)}</span>}
        </span>
      </div>
      <h2 className={x.boardLabel}>سبورة للتحضير</h2>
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
        <button
          type="button"
          className={x.textBtn}
          disabled={!strokes.length && !cleared.length}
          onClick={() => {
            if (strokes.length) onStrokes((l) => l.slice(0, -1));
            else {
              onStrokes(() => cleared);
              setCleared([]);
            }
          }}
        >
          تراجع
        </button>
        <button type="button" className={x.iconBtn} disabled={!strokes.length} onClick={() => { setCleared(strokes); onStrokes(() => []); }} aria-label="مسح السبورة"><Icon name="trash" /></button>
      </div>
      <div className={x.shapes}>
        <span>أضف شكلاً</span>
        {SHAPES.map((sh) => (
          <button key={sh.label} type="button" className={x.chip} onClick={() => onStrokes((l) => [...l, { id: uid(), color: pen, points: sh.points }])}>{sh.label}</button>
        ))}
      </div>
      <button type="button" className={`${x.btn} ${x.danger} ${x.wide}`} onClick={() => setConfirm(true)}>إنهاء الحصة</button>
      {confirm && (
        <Dialog title="إنهاء الحصة؟" onClose={() => setConfirm(false)}>
          <p>ستُسجل الحصة مكتملة وتنتقل إلى تقييمها.</p>
          <div className={x.actions}>
            <button type="button" className={`${x.btn} ${x.primary}`} onClick={onEnd}>إنهاء وتقييم</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>متابعة الحصة</button>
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
  const textErr = stars > 0 && stars <= 3 && text.trim().length < 10 ? 'اكتب ما الذي نقص، 10 أحرف على الأقل' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (starErr || textErr) return;
    run(() => onSubmit({ lesson: lesson.id, tutor: lesson.tutor, stars, tags, text: text.trim(), date: today() }));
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
      <label className={x.field}>
        <span>ملاحظة للمدرّس</span>
        <textarea className={x.input} rows={4} maxLength={240} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={tried && !!textErr} />
        {tried && textErr && <small className={x.error} role="alert">{textErr}</small>}
      </label>
      <button type="submit" className={`${x.btn} ${x.primary} ${x.wide}`} disabled={pending}>{pending ? 'جارٍ النشر' : 'انشر'}</button>
    </form>
  );
}

/* ───────── app ───────── */
type Overlay = { kind: 'checkout' } | { kind: 'add' } | { kind: 'booked'; ids: string[] } | { kind: 'move'; id: string } | { kind: 'cancel'; id: string } | null;

export default function Mudarris() {
  const { page, param, go, href } = useRoute<Page>('mudarris', PAGES, 'search');
  const [lessons, setLessons] = usePersisted<Lesson[]>('mudarris:lessons-v2', seedLessons);
  const [credits, setCredits] = usePersisted<Credits>('mudarris:credits-v2', { faisal: 2 });
  const [reviews, setReviews] = usePersisted<Review[]>('mudarris:reviews-v2', seedReviews);
  const [payments, setPayments] = usePersisted<Payment[]>('mudarris:payments', seedPayments);
  const [contact, setContact] = usePersisted<Contact>('mudarris:contact', { mobile: '', district: '' });
  const [boards, setBoards] = usePersisted<Record<string, Stroke[]>>('mudarris:boards', {});
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [picked, setPicked] = useState<{ tutor: string; slots: string[] }>({ tutor: '', slots: [] });
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [newSlot, setNewSlot] = useState('');
  const [toast, show] = useToast();

  useStartBlank(() => {
    const seeded = new Set(seedLessons().map((l) => l.id));
    const seededRefs = new Set(seedPayments().map((p) => p.id));
    const tutors = new Set(lessons.filter((l) => !seeded.has(l.id)).map((l) => l.tutor));
    setLessons((list) => list.filter((l) => !seeded.has(l.id)));
    setPayments((list) => list.filter((p) => !seededRefs.has(p.id)));
    setReviews((list) => list.filter((r) => !seeded.has(r.lesson)));
    setCredits((c) => Object.fromEntries(Object.entries(c).filter(([tutorId]) => tutors.has(tutorId))));
    setBoards((b) => Object.fromEntries(Object.entries(b).filter(([lessonId]) => !seeded.has(lessonId))));
    setPicked({ tutor: '', slots: [] });
    setOverlay(null);
    setNewSlot('');
  });

  // sample lessons that have slipped into the past move forward again
  useEffect(() => {
    const stale = (l: Lesson) => l.id in SEED_AHEAD && l.status === 'booked' && l.moves === (l.id === 'ls-next' ? 1 : 0) && hoursUntil(l.date, l.hour) <= -1;
    if (lessons.some(stale)) setLessons((list) => list.map((l) => (stale(l) ? { ...l, ...seedSlot(l.id) } : l)));
  }, [lessons, setLessons]);

  const pay = (ref: string, label: string, pack: string, amount: number) =>
    setPayments((list) => [{ id: uid(), ref, date: today(), label, pack, amount }, ...list]);

  const tutor = tutorById.get(param);
  const lesson = lessons.find((l) => l.id === param);
  // drop picks that stopped being free, e.g. after a lesson was moved onto one
  const selected =
    tutor && picked.tutor === tutor.id
      ? picked.slots.filter((k) => cellState(tutor, parseKey(k).date, parseKey(k).hour, lessons) === 'open')
      : [];
  const titles: Record<Page, string> = { search: 'المدرّسون', tutor: tutor?.name ?? 'مدرّس', lessons: 'حصصي', room: 'غرفة الحصة', review: 'تقييم الحصة' };
  useTitle(`${titles[page]} | ${APP}`);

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
    const added: Lesson[] = b.slots.map((k) => ({ id: `ls-${uid()}`, tutor: tutor.id, ...parseKey(k), subject: b.subject, grade: b.grade, mode: b.mode, moves: 0, status: 'booked', ref: newRef(), amount: b.total ? Math.round(b.total / b.slots.length) : 0, district: b.district || undefined }));
    setContact((c) => ({ mobile: b.mobile, district: b.district || c.district }));
    if (b.total) pay(added[0].ref, `${b.subject} مع ${tutor.name}`, b.pack, b.total);
    setLessons((list) => [...list, ...added]);
    setCredits((c) => ({ ...c, [tutor.id]: b.creditsLeft }));
    setPicked({ tutor: '', slots: [] });
    setOverlay({ kind: 'booked', ids: added.map((l) => l.id) });
    go('lessons');
  };

  const target = overlay && (overlay.kind === 'move' || overlay.kind === 'cancel') ? lessons.find((l) => l.id === overlay.id) : undefined;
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
    if (rule.fee) pay(target.ref, `رسم نقل ${target.subject} مع ${tutorName(target)}`, 'رسم نقل متأخر', rule.fee);
    show(rule.fee ? `نُقلت الحصة. رسم ${sar(rule.fee)} في المدفوعات` : 'نُقلت الحصة');
    close();
  };
  const cancel = () => {
    if (!target) return;
    const refund = !target.own && hoursUntil(target.date, target.hour) >= FREE_WINDOW;
    setLessons((list) => list.map((l) => (l.id === target.id ? { ...l, status: 'cancelled' } : l)));
    if (refund) setCredits((c) => ({ ...c, [target.tutor]: (c[target.tutor] ?? 0) + 1 }));
    show(refund ? 'أُلغيت الحصة وعادت إلى رصيدك' : target.own ? 'أُلغيت الحصة' : 'أُلغيت الحصة دون استرداد');
    close();
  };

  const upcoming = lessons.filter(isUpcoming).length;

  const body = () => {
    switch (page) {
      case 'search':
        return <Search filters={filters} set={setFilters} lessons={lessons} reviews={reviews} href={href} go={go} />;
      case 'tutor':
        return tutor ? (
          <Profile tutor={tutor} lessons={lessons} reviews={reviews} credits={credits[tutor.id] ?? 0} selected={selected} onToggle={toggle} onBook={() => setOverlay({ kind: 'checkout' })} href={href} go={go} />
        ) : (
          <NotFound title="المدرّس غير موجود" href={href} go={go} />
        );
      case 'lessons':
        return <Lessons lessons={lessons} reviews={reviews} payments={payments} contact={contact} show={show} onAdd={() => setOverlay({ kind: 'add' })}
          onDone={(l) => {
            setLessons((list) => list.map((v) => (v.id === l.id ? { ...v, status: 'done' } : v)));
            if (l.own) show('نُقلت الحصة إلى السجل');
            else go('review', l.id);
          }}
          onPaid={(l) => {
            setLessons((list) => list.map((v) => (v.id === l.id && v.own ? { ...v, own: { ...v.own, paid: true } } : v)));
            pay(l.ref, `${l.subject} مع ${tutorName(l)}`, 'حصة خاصة', l.amount);
            show('سُجل الدفع');
          }}
          onMove={(id) => setOverlay({ kind: 'move', id })} onCancel={(id) => setOverlay({ kind: 'cancel', id })} href={href} go={go} />;
      case 'room':
        if (!lesson) return <NotFound title="الحصة غير موجودة" href={href} go={go} />;
        if ((!canJoin(lesson) && !(lesson.id === 'ls-live' && isUpcoming(lesson))) || lesson.mode !== 'online')
          return (
            <div className={x.page}>
              <h1>الغرفة مغلقة</h1>
              <Blank
                title={lesson.status === 'cancelled' ? 'أُلغيت هذه الحصة' : !isUpcoming(lesson) ? 'انتهت هذه الحصة' : lesson.mode === 'home' ? 'هذه الحصة في المنزل وليس لها غرفة' : 'تفتح الغرفة قبل الموعد بعشر دقائق'}
                hint={when(lesson.date, lesson.hour)}
                action={<Link className={`${x.btn} ${x.primary}`} to={href('lessons')} go={() => go('lessons')}>العودة إلى حصصي</Link>}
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
        if (!lesson || !t) return <NotFound title="الحصة غير موجودة" href={href} go={go} />;
        const done = reviews.some((r) => r.lesson === lesson.id);
        return (
          <div className={x.page}>
            <Link className={x.back} to={href('lessons')} go={() => go('lessons')}><Icon name="arrowR" size={18} /> حصصي</Link>
            <h1>كيف كانت حصة {lesson.subject}؟</h1>
            <p>مع {t.name}، {when(lesson.date, lesson.hour)}</p>
            {done || !isAttended(lesson) ? (
              <Blank
                title={done ? 'سُجل تقييمك' : lesson.status === 'cancelled' ? 'لا تقييم لحصة ملغاة' : 'التقييم يفتح بعد انتهاء الحصة'}
                action={<Link className={`${x.btn} ${x.primary}`} to={href('tutor', t.id)} go={() => go('tutor', t.id)}>صفحة المدرّس</Link>}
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
          <p>تغيير الموعد مجاني قبل 24 ساعة، وبرسم 25 ر.س حتى 6 ساعات قبل الحصة.</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {([['search', 'المدرّسون', 'users'], ['lessons', 'حصصي', 'calendar']] as const).map(([id, label, icon]) => (
            <Link key={id} className={x.tab} to={href(id)} go={() => go(id)} current={(page === 'tutor' ? 'search' : page === 'search' ? 'search' : 'lessons') === id}>
              <Icon name={icon} size={20} />
              <span>{label}</span>
              {id === 'lessons' && upcoming > 0 && <b className={x.num}>{upcoming}</b>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {overlay?.kind === 'checkout' && tutor && selected.length > 0 && (
            <Sheet title={`الحجز مع ${tutor.name}`} onClose={close}>
              <Checkout tutor={tutor} slots={selected} credits={credits[tutor.id] ?? 0} contact={contact} onConfirm={book} />
            </Sheet>
          )}
          {overlay?.kind === 'move' && target && targetTutor && (
            <Sheet title="اختر موعداً جديداً" onClose={close}>
              <p className={x.rule} data-fee={ruleFor(target).fee > 0 || undefined}>{ruleFor(target).text}</p>
              <AvailabilityGrid tutor={targetTutor} lessons={lessons} selected={newSlot ? [newSlot] : []} onToggle={(k) => setNewSlot(k === newSlot ? '' : k)} />
              <button type="button" className={`${x.btn} ${x.primary} ${x.wide}`} disabled={!newSlot} onClick={move}>
                {newSlot ? `انقل إلى ${when(parseKey(newSlot).date, parseKey(newSlot).hour)}` : 'اختر موعداً متاحاً'}
              </button>
            </Sheet>
          )}
          {overlay?.kind === 'cancel' && target && (
            <Dialog title="إلغاء الحصة؟" onClose={close}>
              <p>
                {target.own
                  ? 'تُنقل الحصة إلى السجل بحالة ملغاة.'
                  : hoursUntil(target.date, target.hour) >= FREE_WINDOW
                    ? 'تعود حصة واحدة إلى رصيدك مع المدرّس.'
                    : `بقي أقل من 24 ساعة: لا تُسترد قيمة الحصة${target.amount ? ` (${sar(target.amount)})` : ''}.`}
              </p>
              <div className={x.actions}>
                <button type="button" className={`${x.btn} ${x.danger}`} onClick={cancel}>ألغِ الحصة</button>
                <button type="button" className={x.btn} onClick={close}>أبقِ الموعد</button>
              </div>
            </Dialog>
          )}
          {overlay?.kind === 'add' && (
            <Sheet title="أضف حصة" onClose={close}>
              <AddLesson
                onSave={(l) => {
                  setLessons((list) => [...list, l]);
                  if (l.own?.paid) pay(l.ref, `${l.subject} مع ${l.own.name}`, 'حصة خاصة', l.amount);
                  close();
                  show('أُضيفت الحصة');
                }}
              />
            </Sheet>
          )}
          {overlay?.kind === 'booked' && (
            <Sheet title="تم الحجز" onClose={close}>
              <ul className={x.booked}>
                {lessons.filter((l) => overlay.ids.includes(l.id)).map((l) => (
                  <li key={l.id}>
                    <p>{when(l.date, l.hour)}، <bdi>{l.ref}</bdi></p>
                    <ShareButtons lesson={l} show={show} />
                  </li>
                ))}
              </ul>
            </Sheet>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body()}
    </PhoneStage>
  );
}
