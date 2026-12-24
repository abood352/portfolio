import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import x from './tatawwu.module.css';
import { Sheet, arCount, gDate, timeLabel, usePending } from '../gulf';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, Toast } from '../ui';
const PAGES = ['hours', 'explore', 'opp', 'mine', 'badges'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
/* minutes of shift time that pass on each real second while a shift is running */
const STEP = 15;
const CHECK_CODE = '4821';
const SAMPLE_NAME = 'ريان العتيبي';
/* ───────── fields and opportunities ───────── */
type Field = 'env' | 'edu' | 'health' | 'events' | 'social';
type City = 'الرياض' | 'جدة' | 'الدمام' | 'أبها';
type When = 'all' | 'am' | 'pm' | 'weekend';
const FIELDS: Record<Field, string> = {
  env: 'البيئة',
  edu: 'التعليم',
  health: 'صحة المجتمع',
  events: 'تنظيم الفعاليات',
  social: 'الرعاية الاجتماعية',
};
const FIELD_IDS = Object.keys(FIELDS) as Field[];
const CITIES: City[] = ['الرياض', 'جدة', 'الدمام', 'أبها'];
const WHENS: { id: When; label: string }[] = [
  { id: 'all', label: 'أي وقت' },
  { id: 'am', label: 'صباحاً' },
  { id: 'pm', label: 'مساءً' },
  { id: 'weekend', label: 'نهاية الأسبوع' },
];

interface Shift {
  id: string;
  day: number;
  start: number;
  hours: number;
  cap: number;
  taken: number;
}
interface Opp {
  id: string;
  title: string;
  org: string;
  field: Field;
  city: City;
  place: string;
  about: string;
  tasks: string[];
  bring: string;
  lead: string;
  ref: string;
  minAge: number;
  rule: string;
  phone: string;
  shifts: Shift[];
}
const sh = (id: string, day: number, start: number, hours: number, cap: number, taken: number): Shift => ({ id, day, start: start * 60, hours, cap, taken });
const OPPS: Opp[] = [
  {
    id: 'wadi', title: 'تنظيف ممشى الوادي', org: 'فريق ضفاف الأخضر', field: 'env', city: 'الرياض', place: 'ممشى الوادي، البوابة الشمالية',
    about: 'جولة صباحية لجمع المخلفات من ممشى الوادي وفرزها قبل ازدحام الزوار.',
    tasks: ['جمع المخلفات وفرزها', 'توزيع أكياس على المتنزهين', 'تسجيل أوزان المواد المفروزة'],
    bring: 'حذاء مغلق وقبعة وقارورة ماء', lead: 'نورة الشهري',
    ref: 'TW-2614-083', minAge: 16, rule: 'ملابس ساترة وسترة الفريق، للرجال والنساء', phone: '0553172640',
    shifts: [sh('w0', 0, 7, 3, 20, 14), sh('w1', 3, 7, 3, 20, 9), sh('w2', 6, 16, 3, 16, 16)],
  },
  {
    id: 'readers', title: 'رفيق القراءة للصغار', org: 'مكتبة الحي التطوعية', field: 'edu', city: 'جدة', place: 'مكتبة حي الروضة',
    about: 'ساعتان من القراءة المشتركة مع أطفال من 6 إلى 9 سنوات في مجموعات صغيرة.',
    tasks: ['قراءة قصة مع ثلاثة أطفال', 'طرح أسئلة بعد القراءة', 'إعادة الكتب إلى الرفوف'],
    bring: 'الحضور قبل 10 دقائق', lead: 'هدى الزهراني',
    ref: 'TW-2614-091', minAge: 18, rule: 'للنساء، لبس محتشم', phone: '0504418276',
    shifts: [sh('r1', 1, 16, 2, 8, 5), sh('r2', 4, 17, 2, 8, 2)],
  },
  {
    id: 'walk', title: 'يوم المشي المجتمعي', org: 'نادي خطوة', field: 'health', city: 'الدمام', place: 'الواجهة البحرية، الساحة 3',
    about: 'استقبال المشاركين في فعالية المشي وتوزيع الماء على نقاط المسار.',
    tasks: ['تسجيل المشاركين', 'إدارة نقطة الماء', 'إرشاد الزوار إلى خط البداية'],
    bring: 'ملابس رياضية مريحة', lead: 'ماجد الدوسري',
    ref: 'TW-2614-102', minAge: 15, rule: 'قميص المتطوعين يُسلَّم في الموقع، للرجال والنساء', phone: '0568830215',
    shifts: [sh('k1', 2, 6, 4, 30, 21), sh('k2', 9, 6, 4, 30, 8)],
  },
  {
    id: 'fair', title: 'استقبال معرض الحرف', org: 'جمعية البر الأهلية بمحافظة الدرعية – لجنة المتطوعين', field: 'events', city: 'الرياض', place: 'قاعة النخيل',
    about: 'مساعدة زوار معرض الحرف اليدوية والعارضين خلال أمسيات المعرض.',
    tasks: ['توجيه الزوار', 'دعم العارضين في التجهيز', 'جمع استبانة الزيارة'],
    bring: 'زي رسمي بسيط', lead: 'سارة القرشي',
    ref: 'TW-2614-117', minAge: 18, rule: 'ثوب أو عباءة، للرجال والنساء', phone: '0539264187',
    shifts: [sh('f1', 2, 17, 5, 12, 11), sh('f2', 3, 17, 5, 12, 4), sh('f3', 4, 16, 5, 12, 12)],
  },
  {
    id: 'seniors', title: 'جلسة أنس مع كبار السن', org: 'مبادرة ونس', field: 'social', city: 'جدة', place: 'مركز حي السلامة',
    about: 'ضيافة وألعاب طاولة، 8 إلى 12 مستفيداً.',
    tasks: ['تجهيز القهوة والمكان', 'المشاركة في الألعاب', 'الاستماع وتدوين الاقتراحات'],
    bring: 'الهوية الوطنية، لا تصوير للمستفيدين', lead: 'عبدالله الغامدي',
    ref: 'TW-2614-124', minAge: 18, rule: 'للرجال، ثوب', phone: '0547719032',
    shifts: [sh('n1', 1, 10, 3, 10, 6), sh('n2', 5, 16, 3, 10, 3)],
  },
  {
    id: 'trees', title: 'غرس شتلات السفح', org: 'فريق ضفاف الأخضر', field: 'env', city: 'أبها', place: 'متنزه السحاب',
    about: 'غرس شتلات محلية وتجهيز أحواض الري على السفح.',
    tasks: ['تجهيز الحفر', 'غرس الشتلات وسقيها', 'وضع بطاقات التعريف'],
    bring: 'قفازات وحذاء متين', lead: 'فهد عسيري',
    ref: 'TW-2614-138', minAge: 16, rule: 'ملابس عمل ساترة، للرجال والنساء', phone: '',
    shifts: [sh('t1', 4, 8, 4, 25, 17), sh('t2', 11, 8, 4, 25, 2)],
  },
  {
    id: 'code', title: 'مدخل إلى الحاسب للأمهات', org: 'مكتبة الحي التطوعية', field: 'edu', city: 'الرياض', place: 'مركز حي الياسمين',
    about: 'مساندة المدربة في تعليم أساسيات الحاسب والبريد الإلكتروني.',
    tasks: ['متابعة المتدربات', 'تجهيز الأجهزة', 'حل الأسئلة الفردية'],
    bring: 'معرفة أساسية بالحاسب', lead: 'ريم الحربي',
    ref: 'TW-2614-145', minAge: 20, rule: 'للنساء فقط', phone: '0591406358',
    shifts: [sh('c1', 5, 18, 2, 6, 1), sh('c2', 12, 18, 2, 6, 0)],
  },
];
const oppById = new Map(OPPS.map((o) => [o.id, o]));
/* ───────── user records ───────── */
interface Booking {
  id: string;
  oppId: string;
  shiftId: string;
  date: string;
  start: number;
  hours: number;
  status: 'booked' | 'active';
  elapsed: number;
  paused: boolean;
}
type Status = 'approved' | 'pending' | 'rejected';
const STATUS: Record<Status, string> = { approved: 'معتمدة', pending: 'بانتظار المنسق', rejected: 'مرفوضة: لم يُسجل انصراف' };
interface Entry {
  id: string;
  title: string;
  org: string;
  ref: string;
  status: Status;
  supervisor?: string;
  field: Field;
  date: string;
  hours: number;
  /* minutes after midnight */
  in?: number;
  out?: number;
  lead?: string;
  approved?: string;
}
interface Team {
  id: string;
  name: string;
  city: City;
  members: number;
  hours: number;
}
interface Profile {
  goal: number;
  team: string;
  phone: string;
  name: string;
}
const seedBookings = (): Booking[] => [{ id: 'b-seed', oppId: 'wadi', shiftId: 'w0', date: todayIso(), start: 420, hours: 3, status: 'booked', elapsed: 0, paused: false }];
const seedLog = (): Entry[] => {
  const today = todayIso();
  const jan = `${today.slice(0, 4)}-01-01`;
  // keep the entries inside the current year
  const d = (n: number) => (addDays(today, -n) < jan ? jan : addDays(today, -n));
  const row = (id: string, title: string, org: string, field: Field, ago: number, start: number, hours: number, ref: string, lead: string, status: Status = 'approved'): Entry => ({
    id, title, org, field, date: d(ago), hours, ref, status, lead, in: start, out: start + hours * 60,
    approved: status === 'approved' ? d(ago - 1) : undefined,
  });
  return [
    row('l1', 'توزيع السلال في حي النسيم', 'جمعية البر الأهلية بمحافظة الدرعية – لجنة المتطوعين', 'social', 6, 975, 3.75, 'TW-2613-958', 'سارة القرشي'),
    row('l2', 'تنظيف شاطئ الهلال', 'فريق ضفاف الأخضر', 'env', 9, 430, 2.5, 'TW-2613-902', 'نورة الشهري', 'pending'),
    row('l3', 'تنظيف ممشى الوادي', 'فريق ضفاف الأخضر', 'env', 17, 420, 3.25, 'TW-2613-871', 'نورة الشهري'),
    row('l4', 'رفيق القراءة للصغار', 'مكتبة الحي التطوعية', 'edu', 24, 965, 2.25, 'TW-2613-815', 'هدى الزهراني'),
    row('l5', 'تنظيم ملتقى المبادرين', 'نادي خطوة', 'events', 41, 990, 5.5, 'TW-2613-704', 'ماجد الدوسري'),
    row('l6', 'يوم المشي المجتمعي', 'نادي خطوة', 'health', 49, 365, 4.25, 'TW-2613-655', 'ماجد الدوسري'),
    row('l7', 'رفيق القراءة للصغار', 'مكتبة الحي التطوعية', 'edu', 70, 1020, 1.75, 'TW-2613-512', 'هدى الزهراني'),
    { ...row('l8', 'استقبال معرض الحرف', 'جمعية البر الأهلية بمحافظة الدرعية – لجنة المتطوعين', 'events', 57, 1020, 2, 'TW-2613-447', 'سارة القرشي', 'rejected'), out: undefined },
  ];
};
const SEED_TEAMS: Team[] = [
  { id: 'saqr', name: 'فريق الأثر', city: 'الرياض', members: 17, hours: 143.5 },
  { id: 'mawj', name: 'فريق الموج', city: 'جدة', members: 31, hours: 171.25 },
  { id: 'nada', name: 'فريق الندى', city: 'أبها', members: 6, hours: 86.75 },
];
const dateOf = (day: number) => addDays(todayIso(), day);
const isWeekend = (iso: string) => [5, 6].includes(new Date(`${iso}T00:00:00`).getDay());
const hoursLabel = (h: number) => arCount(h, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة');
const seatsLabel = (n: number) => arCount(n, 'مقعد واحد متاح', 'مقعدان متاحان', 'مقاعد متاحة', 'مقعداً متاحاً');
const span = (start: number, hours: number) => `${timeLabel(start)} إلى ${timeLabel(start + hours * 60)}`;
const dayName = (iso: string) => (iso === todayIso() ? 'اليوم' : gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' }));
/* only coordinator-approved records count */
const sumHours = (log: Entry[]) => log.reduce((a, e) => a + (e.status === 'approved' ? e.hours : 0), 0);
const thisYear = (log: Entry[]) => log.filter((e) => e.date.startsWith(todayIso().slice(0, 4)));
const hrs = (h: number) => Number(h.toFixed(2));
const norm = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').trim().toLowerCase();
const isUpcoming = (b: Booking) => b.status === 'active' || b.date >= todayIso();
const hasEnded = (date: string, start: number, hours: number) => new Date(`${date}T00:00:00`).getTime() + (start + hours * 60) * 60000 <= Date.now();
const phoneLabel = (p: string) => p || 'لم يُضف رقم';
const passText = (o: Opp, b: Booking) =>
  [`${o.title} (${o.ref})`, gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), span(b.start, b.hours), `المكان: ${o.city}، ${o.place}`, `المنسق: ${o.lead}، ${phoneLabel(o.phone)}`, `أحضر: ${o.bring}`].join('\n');
function download(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function calendarFile(o: Opp, b: Booking) {
  const stamp = (min: number) => {
    const d = new Date(`${b.date}T00:00:00`);
    d.setMinutes(min);
    const two = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`;
  };
  const esc = (v: string) => v.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tatawwu//AR', 'BEGIN:VEVENT', `UID:${o.ref}-${b.date}@tatawwu`, `DTSTAMP:${stamp(b.start)}`, `DTSTART:${stamp(b.start)}`, `DTEND:${stamp(b.start + b.hours * 60)}`, `SUMMARY:${esc(o.title)}`, `LOCATION:${esc(`${o.place}، ${o.city}`)}`, `DESCRIPTION:${esc(passText(o, b))}`, 'END:VEVENT', 'END:VCALENDAR'];
  download(`${o.ref}.ics`, 'text/calendar;charset=utf-8', lines.join('\r\n'));
}


function matchesWhen(sf: Shift, when: When) {
  if (when === 'am') return sf.start < 720;
  if (when === 'pm') return sf.start >= 720;
  if (when === 'weekend') return isWeekend(dateOf(sf.day));
  return true;
}
const spotsLeft = (o: Opp, sf: Shift, bookings: Booking[]) => sf.cap - sf.taken - (bookings.some((b) => b.oppId === o.id && b.shiftId === sf.id && b.date === dateOf(sf.day)) ? 1 : 0);
const canBook = (o: Opp, sf: Shift, bookings: Booking[]) => spotsLeft(o, sf, bookings) > 0 && !hasEnded(dateOf(sf.day), sf.start, sf.hours);
/* ───────── badges ───────── */
interface Badge {
  id: string;
  how: string;
  need: number;
  have: number;
}

function badgesFor(all: Entry[], team: string): Badge[] {
  const log = all.filter((e) => e.status === 'approved');
  const total = sumHours(log);
  const env = sumHours(log.filter((e) => e.field === 'env'));
  const kinds = new Set(log.map((e) => e.field)).size;
  return [
    { id: 'first', how: 'أكمل وردية واحدة', need: 1, have: log.length },
    { id: 'ten', how: 'اجمع 10 ساعات تطوع', need: 10, have: total },
    { id: 'team', how: 'انضم إلى فريق', need: 1, have: team ? 1 : 0 },
    { id: 'green', how: 'اجمع 10 ساعات في البيئة', need: 10, have: env },
    { id: 'wide', how: 'تطوع في 5 مجالات', need: 5, have: kinds },
    { id: 'quarter', how: 'اجمع 25 ساعة تطوع', need: 25, have: total },
    { id: 'regular', how: 'أكمل 10 ورديات', need: 10, have: log.length },
    { id: 'fifty', how: 'اجمع 50 ساعة تطوع', need: 50, have: total },
  ];
}
/* ───────── shared pieces ───────── */
const NAV: { id: Page; label: string }[] = [
  { id: 'hours', label: 'ساعاتي' },
  { id: 'explore', label: 'الفرص' },
  { id: 'mine', label: 'مشاركاتي' },
  { id: 'badges', label: 'الأوسمة' },
];
function Blank({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className={x.blank}>
      <p>{text}</p>
      {children}
    </div>
  );
}
/* 3.75 hours -> 3:45 */
function dur(h: number) {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}
/* ───────── explore ───────── */
interface Filters {
  q: string;
  field: Field | 'all';
  city: City | 'all';
  when: When;
}
const NO_FILTERS: Filters = { q: '', field: 'all', city: 'all', when: 'all' };

function Explore({ filters, setFilters, bookings, href, go }: { filters: Filters; setFilters: (f: Filters) => void; bookings: Booking[]; href: Href; go: Go }) {
  const q = norm(filters.q);
  const list = OPPS.filter(
    (o) =>
      (filters.field === 'all' || o.field === filters.field) &&
      (filters.city === 'all' || o.city === filters.city) &&
      (!q || norm(`${o.title} ${o.org} ${o.place} ${o.city} ${FIELDS[o.field]}`).includes(q)) &&
      o.shifts.some((sf) => matchesWhen(sf, filters.when)),
  );
  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch });
  return (
    <div className={x.page}>
      <h1>الفرص</h1>
      <div className={x.filters}>
        <label className={x.field}>
          <span>بحث</span>
          <input type="search" className={x.input} value={filters.q} onChange={(e) => set({ q: e.target.value })} placeholder="فرصة أو مكان" />
        </label>
        <label className={x.field}>
          <span>المجال</span>
          <select className={x.input} value={filters.field} onChange={(e) => set({ field: e.target.value as Field | 'all' })}>
            <option value="all">كل المجالات</option>
            {FIELD_IDS.map((f) => (
              <option key={f} value={f}>{FIELDS[f]}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>المدينة</span>
          <select className={x.input} value={filters.city} onChange={(e) => set({ city: e.target.value as City | 'all' })}>
            <option value="all">كل المدن</option>
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>الوقت</span>
          <select className={x.input} value={filters.when} onChange={(e) => set({ when: e.target.value as When })}>
            {WHENS.map((w) => (
              <option key={w.id} value={w.id}>{w.label}</option>
            ))}
          </select>
        </label>
      </div>
      <p className={x.muted} aria-live="polite">{list.length ? arCount(list.length, 'فرصة واحدة', 'فرصتان', 'فرص', 'فرصة') : 'لا نتائج'}</p>
      {list.length === 0 ? (
        <Blank text="لا فرص تطابق اختيارك. وسّع المدينة أو الوقت.">
          <button type="button" className={x.btnPrimary} onClick={() => setFilters(NO_FILTERS)}>امسح المرشحات</button>
        </Blank>
      ) : (
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.opps}`}>
            <thead>
              <tr>
                <th scope="col">التاريخ</th>
                <th scope="col">الفرصة</th>
                <th scope="col">المكان</th>
                <th scope="col">الوقت</th>
                <th scope="col">المقاعد المتاحة</th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => {
                const first = o.shifts.find((sf) => matchesWhen(sf, filters.when) && canBook(o, sf, bookings));
                const shown = first ?? o.shifts.find((sf) => matchesWhen(sf, filters.when)) ?? o.shifts[0];
                const mine = bookings.some((b) => b.oppId === o.id && isUpcoming(b));
                return (
                  <tr key={o.id}>
                    <td data-cell="date">{gDate(dateOf(shown.day), { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                    <td data-cell="what">
                      <Link to={href('opp', o.id)} go={() => go('opp', o.id)} className={x.rowLink}>{o.title}</Link>
                      <small>{o.org}، {FIELDS[o.field]}</small>
                    </td>
                    <td data-cell="place">{o.city}، {o.place}</td>
                    <td data-cell="time">{timeLabel(shown.start)}</td>
                    <td data-cell="seats">{mine ? <b className={x.done}>محجوزة لك</b> : first ? seatsLabel(spotsLeft(o, first, bookings)) : 'لا مقاعد متاحة'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
/* ───────── opportunity ───────── */
function Detail({ opp, bookings, phone, onApply, onCancel, href, go }: { opp: Opp; bookings: Booking[]; phone: string; onApply: (sf: Shift, phone: string) => void; onCancel: (b: Booking) => void; href: Href; go: Go }) {
  const [shiftId, setShift] = useState('');
  const [tel, setTel] = useState(phone);
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const mine = bookings.find((b) => b.oppId === opp.id && isUpcoming(b));
  const chosen = opp.shifts.find((sf) => sf.id === shiftId);
  const clash =
    chosen && bookings.find((b) => b.oppId !== opp.id && b.date === dateOf(chosen.day) && b.start < chosen.start + chosen.hours * 60 && chosen.start < b.start + b.hours * 60);
  const errors = {
    shift: !chosen ? 'اختر وردية' : clash ? `تتعارض مع «${oppById.get(clash.oppId)?.title}» في الوقت نفسه` : '',
    tel: /^05\d{8}$/.test(tel) ? '' : 'أدخل رقم جوال من 10 أرقام يبدأ بـ 05',
    agree: agree ? '' : 'وافق على تعليمات المشاركة للمتابعة',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!chosen || errors.shift || errors.tel || errors.agree) return;
    run(() => onApply(chosen, tel), 800);
  };
  return (
    <div className={x.page}>
      <Link to={href('explore')} go={() => go('explore')} className={x.back}>
        كل الفرص
      </Link>
      <form onSubmit={submit} noValidate className={x.split}>
        <article className={x.paper}>
          <header className={x.paperHead}>
            <h1>{opp.title}</h1>
            <p>{opp.org}</p>
            <p className={x.paperMeta}>{opp.city}، {opp.place}</p>
          </header>
          <p>{opp.about}</p>
          <dl className={x.facts}>
            {[
              ['رقم الفرصة', opp.ref],
              ['العمر', `${opp.minAge} سنة فأكثر`],
              ['اللباس والفئة', opp.rule],
              ['أحضر', opp.bring],
              ['المنسق', opp.lead],
              ['جوال المنسق', phoneLabel(opp.phone)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h2>المهام</h2>
          <ol className={x.tasks}>
            {opp.tasks.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          {!mine && (
            <fieldset className={x.shifts} aria-describedby={tried && errors.shift ? 'err-shift' : undefined}>
              <legend>اختر وردية</legend>
              {opp.shifts.map((sf) => {
                const left = spotsLeft(opp, sf, bookings);
                const ended = hasEnded(dateOf(sf.day), sf.start, sf.hours);
                const off = ended || left <= 0;
                return (
                  <label key={sf.id} className={`${x.shift} ${off ? x.shiftFull : ''}`}>
                    <input type="radio" name="shift" value={sf.id} checked={shiftId === sf.id} disabled={off} onChange={() => setShift(sf.id)} />
                    <span>
                      <b>{dayName(dateOf(sf.day))}</b>
                      <small>{span(sf.start, sf.hours)}، {hoursLabel(sf.hours)}</small>
                    </span>
                    <em>{ended ? 'انتهت' : left <= 0 ? 'مكتملة' : seatsLabel(left)}</em>
                  </label>
                );
              })}
            </fieldset>
          )}
          {!mine && (tried || clash) && errors.shift && (
            <p className={x.err} id="err-shift" role="alert">{errors.shift}</p>
          )}
        </article>
        <div className={x.side}>
          {mine ? (
            <>
              <p className={x.sideNote}>
                <b>{mine.status === 'active' ? 'أنت في هذه الوردية الآن' : `مقعدك محجوز: ${dayName(mine.date)}`}</b>
                <br />
                {span(mine.start, mine.hours)}
              </p>
              <Link to={href('mine')} go={() => go('mine')} className={x.btnPrimary}>افتح مشاركاتي</Link>
              {mine.status === 'booked' && (
                <button type="button" className={x.btn} onClick={() => onCancel(mine)}>ألغِ الحجز</button>
              )}
            </>
          ) : (
            <>
              <label className={x.field}>
                <span>رقم الجوال</span>
                <input className={`${x.input} ${x.num}`} type="tel" inputMode="numeric" maxLength={10} dir="ltr" placeholder="05XXXXXXXX" value={tel} onChange={(e) => setTel(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!errors.tel} />
              </label>
              {tried && errors.tel && <p className={x.err} role="alert">{errors.tel}</p>}
              <label className={x.agree}>
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>ألتزم بالحضور في الموعد وباتباع تعليمات المنسق</span>
              </label>
              {tried && errors.agree && <p className={x.err} role="alert">{errors.agree}</p>}
              <button type="submit" className={x.btnPrimary} disabled={pending}>
                {pending ? 'جارٍ الحجز…' : 'احجز'}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
/* ───────── my shifts ───────── */
function CheckIn({ onOk }: { onOk: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(code)) return setError('الرمز من 4 أرقام');
    if (code !== CHECK_CODE) return setError('الرمز غير مطابق. اطلبه من منسق الموقع');
    setError('');
    run(onOk, 600);
  };
  return (
    <form onSubmit={submit} noValidate className={x.checkIn}>
      <label className={x.field}>
        <span>رمز الحضور من المنسق</span>
        <input className={`${x.input} ${x.num} ${x.code}`} inputMode="numeric" maxLength={4} dir="ltr" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-invalid={!!error} />
      </label>
      <small>رمز هذا الموقع: {CHECK_CODE}</small>
      {error && (
        <p className={x.err} role="alert">{error}</p>
      )}
      <button type="submit" className={x.btnPrimary} disabled={pending}>
        {pending ? 'جارٍ التسجيل…' : 'سجّل الحضور'}
      </button>
    </form>
  );
}

function LiveShift({ b, onPause, onOut }: { b: Booking; onPause: () => void; onOut: () => void }) {
  const total = b.hours * 60;
  const full = b.elapsed >= total;
  return (
    <div className={x.live}>
      <p className={x.liveLine}>
        <strong className={x.num}>{dur(b.elapsed / 60)}</strong>
        <span>{full ? 'اكتملت ساعات الوردية' : b.paused ? 'العداد متوقف مؤقتاً' : 'وقت الحضور'}</span>
      </p>
      <div className={x.meter} role="progressbar" aria-label="تقدم الوردية" aria-valuemin={0} aria-valuemax={total} aria-valuenow={b.elapsed}>
        <i style={{ transform: `scaleX(${b.elapsed / total})` }} />
      </div>
      <div className={x.actions}>
        <button type="button" className={x.btn} onClick={onPause} disabled={full} aria-pressed={b.paused}>
          {b.paused ? 'تابع العداد' : 'أوقف العداد'}
        </button>
        <button type="button" className={x.btnPrimary} onClick={onOut} disabled={b.elapsed < STEP}>
          سجّل الانصراف
        </button>
      </div>
    </div>
  );
}

function Mine({ bookings, onStart, onPause, onOut, onCancel, onCopy, href, go }: { onCopy: (text: string) => void; bookings: Booking[]; onStart: (b: Booking) => void; onPause: (b: Booking) => void; onOut: (b: Booking) => void; onCancel: (b: Booking) => void; href: Href; go: Go }) {
  const today = todayIso();
  const list = [...bookings].sort((a, b) => (a.status === 'active' ? -1 : b.status === 'active' ? 1 : a.date.localeCompare(b.date) || a.start - b.start));
  const running = bookings.some((b) => b.status === 'active');
  return (
    <div className={`${x.page} ${x.narrow}`}>
      <h1>مشاركاتي</h1>
      {list.length === 0 ? (
        <Blank text="لا ورديات محجوزة.">
          <Link to={href('explore')} go={() => go('explore')} className={x.btnPrimary}>تصفّح الفرص</Link>
        </Blank>
      ) : (
        <ul className={x.slips}>
          {list.map((b) => {
            const o = oppById.get(b.oppId);
            if (!o) return null;
            const active = b.status === 'active';
            return (
              <li key={b.id} className={x.slip}>
                <p className={x.slipDate}>{active ? 'جارية الآن' : b.date < today ? 'فات موعدها' : dayName(b.date)}</p>
                <h2>
                  <Link to={href('opp', o.id)} go={() => go('opp', o.id)}>{o.title}</Link>
                </h2>
                <p>{span(b.start, b.hours)}، {o.place}</p>
                <p className={x.muted}>
                  <span className={x.num}>{o.ref}</span>، المنسق {o.lead}، <span className={x.num}>{phoneLabel(o.phone)}</span>
                </p>
                <dl className={x.inOut}>
                  <div>
                    <dt>الحضور</dt>
                    <dd>{active ? timeLabel(b.start) : ''}</dd>
                  </div>
                  <div>
                    <dt>الانصراف</dt>
                    <dd />
                  </div>
                </dl>
                {active ? (
                  <LiveShift b={b} onPause={() => onPause(b)} onOut={() => onOut(b)} />
                ) : b.date === today && !running ? (
                  <CheckIn onOk={() => onStart(b)} />
                ) : (
                  <p className={x.muted}>{b.date < today ? 'لم يُسجل حضور في هذه الوردية' : b.date === today ? 'أنهِ ورديتك الجارية أولاً' : 'يُفتح تسجيل الحضور يوم الوردية'}</p>
                )}
                <div className={x.actions}>
                  {isUpcoming(b) && (
                    <>
                      <button type="button" className={x.btn} onClick={() => calendarFile(o, b)}>أضف للتقويم</button>
                      <button type="button" className={x.btn} onClick={() => onCopy(passText(o, b))}>انسخ التفاصيل</button>
                    </>
                  )}
                  {!active && (
                    <button type="button" className={x.textBtn} onClick={() => onCancel(b)}>
                      {b.date < today ? 'أزل من القائمة' : 'ألغِ الحجز'}
                    </button>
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
/* ───────── hours log and statement ───────── */
function Statement({ log, name, onCopy }: { log: Entry[]; name: string; onCopy: (text: string) => void }) {
  const [from, setFrom] = useState(`${todayIso().slice(0, 4)}-01-01`);
  const [to, setTo] = useState(todayIso());
  const rows = log.filter((e) => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const total = sumHours(rows).toFixed(2);
  const who = name || 'بلا اسم';
  const heading = 'كشف ساعات تطوع (سجل ذاتي غير معتمد)';
  const csv = () => {
    // quote every cell and neutralise spreadsheet formulas
    const cell = (v: string) => `"${v.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const table = [['الاسم', who], ['التاريخ', 'النشاط', 'الجهة', 'رقم الفرصة', 'الساعات', 'الحالة'], ...rows.map((e) => [e.date, e.title, e.org, e.ref, e.hours.toFixed(2), STATUS[e.status]]), ['مجموع المعتمد', total]];
    download(`hours-${from}-${to}.csv`, 'text/csv;charset=utf-8', `\uFEFF${table.map((r) => r.map(cell).join(',')).join('\r\n')}`);
  };
  const text = [heading, who, `من ${from} إلى ${to}`, ...rows.map((e) => `${e.date} | ${e.org} | ${e.hours.toFixed(2)} | ${STATUS[e.status]}`), `مجموع المعتمد: ${total} ساعة`].join('\n');
  const doc = (
    <>
      <h4>{heading}</h4>
      <p>
        {who}، من {gDate(from || todayIso())} إلى {gDate(to || todayIso())}
      </p>
      <table>
        <thead>
          <tr>
            <th>التاريخ</th>
            <th>الجهة</th>
            <th>الساعات</th>
            <th>الحالة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id}>
              <td>{e.date}</td>
              <td>{e.org}</td>
              <td>{e.hours.toFixed(2)}</td>
              <td>{STATUS[e.status]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <b>مجموع المعتمد: {total} ساعة</b>
      </p>
    </>
  );
  return (
    <div className={x.sheetForm}>
      <div className={x.selects}>
        <label className={x.field}>
          <span>من</span>
          <input type="date" className={x.input} value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>إلى</span>
          <input type="date" className={x.input} value={to} min={from} max={todayIso()} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {rows.length === 0 ? (
        <p>لا سجلات في هذه الفترة. وسّع التاريخ.</p>
      ) : (
        <>
          <div className={`${x.paper} ${x.statement}`}>{doc}</div>
          <div className={x.actions}>
            <button type="button" className={x.btnPrimary} onClick={() => window.print()}>
              طباعة
            </button>
            <button type="button" className={x.btn} onClick={csv}>
              تصدير CSV
            </button>
            <button type="button" className={x.btn} onClick={() => onCopy(text)}>
              انسخ للواتساب
            </button>
          </div>
          {createPortal(
            <div className={`${x.printDoc} ${x.paper}`} dir="rtl">
              {doc}
            </div>,
            document.body,
          )}
        </>
      )}
    </div>
  );
}

function AddHours({ name, onAdd }: { name: string; onAdd: (entry: Entry, name: string) => void }) {
  const [form, setForm] = useState({ name, title: '', org: '', field: '' as Field | '', date: todayIso(), hours: '', supervisor: '', status: '' as Status | '' });
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const hours = Number(form.hours);
  const errors = {
    name: form.name.trim() ? '' : 'اكتب اسمك',
    title: form.title.trim() ? '' : 'اكتب النشاط',
    org: form.org.trim() ? '' : 'اكتب الجهة',
    field: form.field ? '' : 'اختر المجال',
    date: form.date && form.date <= todayIso() ? '' : 'اختر تاريخاً لا يتجاوز اليوم',
    hours: hours >= 0.25 && hours <= 12 ? '' : 'أدخل ساعات من 0.25 إلى 12',
    status: form.status ? '' : 'اختر حالة الاعتماد',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean) || !form.field || !form.status) return;
    onAdd({ id: uid(), title: form.title.trim(), org: form.org.trim(), field: form.field, date: form.date, hours, ref: '', status: form.status, supervisor: form.supervisor.trim() }, form.name.trim());
  };
  const error = (k: keyof typeof errors) => tried && errors[k] && <p className={x.err} role="alert">{errors[k]}</p>;
  const text = (k: 'name' | 'title' | 'org' | 'supervisor', label: string) => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} value={form[k]} maxLength={60} onChange={(e) => set({ [k]: e.target.value })} />
    </label>
  );
  return (
    <form onSubmit={submit} noValidate className={x.sheetForm}>
      {text('name', 'اسم المتطوع')}
      {error('name')}
      {text('title', 'النشاط')}
      {error('title')}
      {text('org', 'الجهة')}
      {error('org')}
      <label className={x.field}>
        <span>المجال</span>
        <select className={x.input} value={form.field} onChange={(e) => set({ field: e.target.value as Field })}>
          <option value="" disabled>اختر المجال</option>
          {FIELD_IDS.map((f) => (
            <option key={f} value={f}>{FIELDS[f]}</option>
          ))}
        </select>
      </label>
      {error('field')}
      <label className={x.field}>
        <span>التاريخ</span>
        <input type="date" className={x.input} value={form.date} max={todayIso()} onChange={(e) => set({ date: e.target.value })} />
      </label>
      {error('date')}
      <label className={x.field}>
        <span>الساعات</span>
        <input type="number" inputMode="decimal" className={x.input} value={form.hours} min={0.25} max={12} step={0.25} onChange={(e) => set({ hours: e.target.value })} />
      </label>
      {error('hours')}
      {text('supervisor', 'المشرف (اختياري)')}
      <label className={x.field}>
        <span>حالة الاعتماد</span>
        <select className={x.input} value={form.status} onChange={(e) => set({ status: e.target.value as Status })}>
          <option value="" disabled>اختر الحالة</option>
          <option value="approved">{STATUS.approved}</option>
          <option value="pending">{STATUS.pending}</option>
        </select>
      </label>
      {error('status')}
      <button type="submit" className={x.btnPrimary}>أضف</button>
    </form>
  );
}

function Hours({ log, name, goal, setGoal, onStatement, onAdd, onRemove, onApprove, undo }: { log: Entry[]; name: string; goal: number; setGoal: (g: number) => void; onStatement: () => void; onAdd: () => void; onRemove: (e: Entry) => void; onApprove: (e: Entry) => void; undo?: () => void }) {
  const [field, setField] = useState<Field | 'all'>('all');
  const [draft, setDraft] = useState(String(goal));
  const year = todayIso().slice(0, 4);
  const rows = log.filter((e) => field === 'all' || e.field === field).sort((a, b) => b.date.localeCompare(a.date));
  const totals = FIELD_IDS.map((f) => [f, sumHours(rows.filter((e) => e.field === f))] as const).filter(([, h]) => h > 0);
  return (
    <div className={x.split}>
      <div className={x.side}>
        <label className={x.field}>
          <span>المجال</span>
          <select className={x.input} value={field} onChange={(e) => setField(e.target.value as Field | 'all')}>
            <option value="all">كل المجالات</option>
            {FIELD_IDS.map((f) => (
              <option key={f} value={f}>{FIELDS[f]}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>هدف {year} بالساعات</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            className={x.input}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              const n = Number(e.target.value);
              if (n >= 1 && n <= 500) setGoal(n);
            }}
            onBlur={() => setDraft(String(goal))}
          />
        </label>
        <p className={x.sideNote}>
          المعتمد في {year}: <span className={x.num}>{hrs(sumHours(thisYear(log)))}</span> من {hoursLabel(goal)}
        </p>
        <button type="button" className={x.btnPrimary} onClick={() => window.print()} disabled={log.length === 0}>اطبع الكشف</button>
        <button type="button" className={x.btn} onClick={onStatement} disabled={log.length === 0}>كشف بفترة محددة</button>
        <button type="button" className={x.btn} onClick={onAdd}>أضف ساعات</button>
        {undo && (
          <div className={x.undo} role="status">
            <span>حُذف السجل</span>
            <button type="button" className={x.btn} onClick={undo}>تراجع</button>
          </div>
        )}
      </div>
      <article className={x.paper}>
        <header className={x.paperHead}>
          <h1>كشف ساعات التطوع</h1>
          <p className={x.holder}>{name || 'بلا اسم'}</p>
          <p className={x.paperMeta}>
            رقم الكشف <span className={x.num}>KS-{year}-0473</span>، تاريخ الإصدار {gDate(todayIso(), { day: 'numeric', month: 'long', year: 'numeric' })}. سجل ذاتي.
          </p>
        </header>
        {rows.length === 0 ? (
          <Blank text={log.length ? 'لا ساعات في هذا المجال.' : 'لا ساعات مسجلة.'}>
            <button type="button" className={x.btn} onClick={log.length ? () => setField('all') : onAdd}>
              {log.length ? 'اعرض الكل' : 'أضف ساعات'}
            </button>
          </Blank>
        ) : (
          <div className={x.tableWrap}>
            <table className={x.sheetTable}>
              <thead>
                <tr>
                  <th scope="col">التاريخ</th>
                  <th scope="col">الفرصة والجهة</th>
                  <th scope="col">الحضور</th>
                  <th scope="col">الانصراف</th>
                  <th scope="col">المدة</th>
                  <th scope="col">الاعتماد</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td data-cell="date">{gDate(e.date, { day: 'numeric', month: 'short' })}</td>
                    <td data-cell="what">
                      <b>{e.title}</b>
                      <small>{e.org}{e.ref && <>، <span className={x.num}>{e.ref}</span></>}</small>
                    </td>
                    <td data-cell="in" data-label="حضور">{e.in === undefined ? '' : timeLabel(e.in)}</td>
                    <td data-cell="out" data-label="انصراف">{e.out === undefined ? '' : timeLabel(e.out)}</td>
                    <td data-cell="dur" className={x.num}>{dur(e.hours)}</td>
                    <td data-cell="sign">
                      {e.status === 'approved' ? (
                        <span className={x.stamp}>
                          <b>معتمد</b>
                          {(e.lead || e.supervisor) && <span>{e.lead || e.supervisor}</span>}
                          <span>{gDate(e.approved ?? e.date, { day: 'numeric', month: 'short' })}</span>
                        </span>
                      ) : e.status === 'pending' ? (
                        <span className={x.signLine}>بانتظار توقيع المنسق</span>
                      ) : (
                        <span className={x.rejected}>{STATUS.rejected}</span>
                      )}
                      <span className={x.rowActions}>
                        {e.status === 'pending' && <button type="button" className={x.btn} onClick={() => onApprove(e)}>اعتُمدت</button>}
                        <button type="button" className={x.textBtn} onClick={() => onRemove(e)} aria-label={`احذف سجل ${e.title}`}>احذف</button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {totals.map(([f, h]) => (
                  <tr key={f}>
                    <th scope="row" colSpan={4}>{FIELDS[f]}</th>
                    <td className={x.num}>{dur(h)}</td>
                    <td />
                  </tr>
                ))}
                <tr className={x.grand}>
                  <th scope="row" colSpan={4}>مجموع الساعات المعتمدة</th>
                  <td className={x.num}>{dur(sumHours(rows))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </article>
    </div>
  );
}
/* ───────── badges and teams ───────── */
function TeamForm({ taken, onCreate }: { taken: string[]; onCreate: (name: string, city: City) => void }) {
  const [name, setName] = useState('');
  const [city, setCity] = useState<City | ''>('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameError = name.trim().length < 3 ? 'اكتب اسماً من 3 أحرف على الأقل' : taken.includes(name.trim()) ? 'يوجد فريق بهذا الاسم' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || !city) return;
    run(() => onCreate(name.trim(), city), 600);
  };
  return (
    <form onSubmit={submit} noValidate className={x.sheetForm}>
      <label className={x.field}>
        <span>اسم الفريق</span>
        <input className={x.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
      </label>
      {tried && nameError && <p className={x.err} role="alert">{nameError}</p>}
      <label className={x.field}>
        <span>المدينة</span>
        <select className={x.input} value={city} onChange={(e) => setCity(e.target.value as City)} aria-invalid={tried && !city}>
          <option value="" disabled>اختر المدينة</option>
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      {tried && !city && <p className={x.err} role="alert">اختر مدينة الفريق</p>}
      <button type="submit" className={x.btnPrimary} disabled={pending}>
        {pending ? 'جارٍ الإنشاء…' : 'أنشئ'}
      </button>
    </form>
  );
}

function Badges({ badges, teams, team, myHours, onJoin, onLeave, onNew }: { badges: Badge[]; teams: Team[]; team: string; myHours: number; onJoin: (t: Team) => void; onLeave: (t: Team) => void; onNew: () => void }) {
  const ranked = teams.map((t) => ({ ...t, total: t.hours + (t.id === team ? myHours : 0), size: t.members + (t.id === team ? 1 : 0) })).sort((a, b) => b.total - a.total);
  const got = badges.filter((b) => b.have >= b.need).length;
  return (
    <div className={x.page}>
      <h1>الأوسمة</h1>
      <div className={x.tableWrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col">الشرط</th>
              <th scope="col">التقدم</th>
              <th scope="col">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {badges.map((b) => (
              <tr key={b.id}>
                <td>{b.how}</td>
                <td className={x.num}>{hrs(Math.min(b.have, b.need))}/{b.need}</td>
                <td className={b.have >= b.need ? x.done : x.muted}>{b.have >= b.need ? 'محقق' : 'لم يكتمل'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>المحقق {got} من {badges.length}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className={x.sectionHead}>
        <h2>الفرق هذا الشهر</h2>
        <button type="button" className={x.btn} onClick={onNew}>فريق جديد</button>
      </div>
      {ranked.length === 0 ? (
        <Blank text="لا فرق بعد. أنشئ أول فريق." />
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">الفريق</th>
                <th scope="col">الأعضاء</th>
                <th scope="col">الساعات</th>
                <th scope="col"><span className={x.srOnly}>الانضمام</span></th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((t) => (
                <tr key={t.id} className={t.id === team ? x.myRow : undefined}>
                  <td>
                    <b>{t.name}</b>
                    <small>{t.city}{t.id === team ? '، فريقك' : ''}</small>
                  </td>
                  <td className={x.num}>{t.size}</td>
                  <td className={x.num}>{dur(t.total)}</td>
                  <td>
                    <button type="button" className={x.btn} onClick={() => (t.id === team ? onLeave(t) : onJoin(t))}>
                      {t.id === team ? 'غادر' : 'انضم'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
/* ───────── app ───────── */
type Open = { kind: 'statement' } | { kind: 'add' } | { kind: 'reset' } | { kind: 'newTeam' } | { kind: 'cancel'; b: Booking } | { kind: 'out'; b: Booking } | { kind: 'leave'; t: Team } | null;

export default function Tatawwu() {
  const { page, param, go, href } = useRoute('tatawwu', PAGES, PAGES[0]);
  const [bookings, setBookings] = usePersisted<Booking[]>('tatawwu:bookings', seedBookings);
  const [log, setLog] = usePersisted<Entry[]>('tatawwu:log2', seedLog);
  const [teams, setTeams] = usePersisted<Team[]>('tatawwu:teams2', SEED_TEAMS);
  const [me, setMe] = usePersisted<Profile>('tatawwu:me2', { goal: 50, team: '', phone: '', name: SAMPLE_NAME });
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [open, setOpen] = useState<Open>(null);
  const [toast, say] = useToast();
  const [removed, setRemoved] = useState<Entry | null>(null);
  // the undo bar stays long enough to react, then leaves
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 8000);
    return () => clearTimeout(t);
  }, [removed]);
  // an untouched sample booking follows the current day
  useEffect(() => {
    setBookings((all) => (all.some((b) => b.id === 'b-seed' && b.status === 'booked' && b.date < todayIso()) ? all.map((b) => (b.id === 'b-seed' ? { ...b, date: todayIso() } : b)) : all));
  }, [setBookings]);
  const copy = (text: string) => {
    const failed = () => say('تعذر النسخ. اسمح بالوصول إلى الحافظة ثم أعد المحاولة', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => say('نُسخ'), failed);
  };
  useStartBlank(() => {
    const seeded = new Set(seedLog().map((e) => e.id));
    setLog((all) => all.filter((e) => !seeded.has(e.id)));
    setBookings((all) => all.filter((b) => b.id !== 'b-seed'));
    setMe((m) => (m.name === SAMPLE_NAME ? { ...m, name: '' } : m));
    setRemoved(null);
  });
  const running = bookings.some((b) => b.status === 'active' && !b.paused && b.elapsed < b.hours * 60);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setBookings((all) => all.map((b) => (b.status === 'active' && !b.paused ? { ...b, elapsed: Math.min(b.hours * 60, b.elapsed + STEP) } : b)));
    }, 1000);
    return () => clearInterval(t);
  }, [running, setBookings]);
  const opp = page === 'opp' ? oppById.get(param) : undefined;
  const titles: Record<Page, string> = { explore: 'استكشف الفرص', opp: opp?.title ?? 'فرصة غير موجودة', mine: 'مشاركاتي', hours: 'سجل الساعات', badges: 'الأوسمة والفرق' };
  useTitle(`${titles[page]} | تطوّع`);
  const badges = badgesFor(log, me.team);
  const patch = (id: string, p: Partial<Booking>) => setBookings((all) => all.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const close = () => setOpen(null);
  const apply = (o: Opp, sf: Shift, phone: string) => {
    setBookings((all) => [...all, { id: uid(), oppId: o.id, shiftId: sf.id, date: dateOf(sf.day), start: sf.start, hours: sf.hours, status: 'booked', elapsed: 0, paused: false }]);
    setMe((m) => ({ ...m, phone }));
    say('حُجز مقعدك');
  };
  const cancel = (b: Booking) => {
    setBookings((all) => all.filter((a) => a.id !== b.id));
    close();
    say('أُلغي الحجز');
  };
  const checkOut = (b: Booking) => {
    const o = oppById.get(b.oppId);
    if (!o) return;
    const hours = b.elapsed / 60;
    setLog((all) => [...all, { id: uid(), title: o.title, org: o.org, ref: o.ref, field: o.field, date: b.date, hours, status: 'pending', in: b.start, out: b.start + b.elapsed, lead: o.lead }]);
    setBookings((all) => all.filter((a) => a.id !== b.id));
    close();
    say('سُجل الانصراف، بانتظار اعتماد المنسق');
    go('hours');
  };
  const join = (t: Team) => {
    setMe((m) => ({ ...m, team: t.id }));
    say(`انضممت إلى ${t.name}`);
  };

  const monthHours = sumHours(log.filter((e) => e.date.startsWith(todayIso().slice(0, 7))));
  const overlay = (
    <>
      {open?.kind === 'statement' && (
        <Sheet title="كشف الساعات" onClose={close}>
          <Statement log={log} name={me.name} onCopy={copy} />
        </Sheet>
      )}
      {open?.kind === 'add' && (
        <Sheet title="أضف ساعات" onClose={close}>
          <AddHours
            name={me.name}
            onAdd={(entry, name) => {
              setLog((all) => [...all, entry]);
              setMe((m) => ({ ...m, name }));
              close();
              say('أُضيف السجل');
            }}
          />
        </Sheet>
      )}
      {open?.kind === 'newTeam' && (
        <Sheet title="فريق جديد" onClose={close}>
          <TeamForm
            taken={teams.map((t) => t.name)}
            onCreate={(name, city) => {
              const id = uid();
              setTeams((all) => [...all, { id, name, city, members: 0, hours: 0 }]);
              setMe((m) => ({ ...m, team: id }));
              close();
              say(`أُنشئ ${name} وأنت أول أعضائه`);
            }}
          />
        </Sheet>
      )}

      {open?.kind === 'cancel' && (
        <Dialog title="إلغاء الحجز؟" onClose={close}>
          <p className={x.dialogText}>سيعود مقعدك في «{oppById.get(open.b.oppId)?.title}» متاحاً لغيرك.</p>
          <div className={x.dialogBtns}>
            <button type="button" className={x.btn} onClick={close}>احتفظ به</button>
            <button type="button" className={x.btnDanger} onClick={() => cancel(open.b)}>ألغِ الحجز</button>
          </div>
        </Dialog>
      )}
      {open?.kind === 'out' && (
        <Dialog title="تسجيل الانصراف" onClose={close}>
          <p className={x.dialogText}>ستُضاف {hoursLabel(Number(((bookings.find((b) => b.id === open.b.id)?.elapsed ?? 0) / 60).toFixed(2)))} إلى سجلك من أصل {hoursLabel(open.b.hours)}.</p>
          <div className={x.dialogBtns}>
            <button type="button" className={x.btn} onClick={close}>أكمل الوردية</button>
            <button type="button" className={x.btnPrimary} onClick={() => { const b = bookings.find((a) => a.id === open.b.id); if (b) checkOut(b); }}>أكّد الانصراف</button>
          </div>
        </Dialog>
      )}
      {open?.kind === 'leave' && (
        <Dialog title="مغادرة الفريق؟" onClose={close}>
          <p className={x.dialogText}>لن تُحتسب ساعاتك ضمن {open.t.name}.</p>
          <div className={x.dialogBtns}>
            <button type="button" className={x.btn} onClick={close}>ابقَ في الفريق</button>
            <button type="button" className={x.btnDanger} onClick={() => { setMe((m) => ({ ...m, team: '' })); close(); say('غادرت الفريق'); }}>غادر</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </>
  );
  const current = page === 'opp' ? 'explore' : page;
  const navLinks = NAV.map((n) => (
    <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={current === n.id} className={x.navLink}>
      {n.label}
      {n.id === 'mine' && bookings.length > 0 && <span className={x.num}> ({bookings.length})</span>}
    </Link>
  ));
  return (
    <div className={x.theme}>
      <header className={x.bar}>
        <b className={x.brand}>تطوّع</b>
        <nav className={x.topNav} aria-label="أقسام التطبيق">{navLinks}</nav>
      </header>
      <main key={`${page}/${param}`} className={x.scroll} data-demo-scroll>
        {page === 'hours' && (
          <Hours
            log={log}
            name={me.name}
            goal={me.goal}
            setGoal={(goal) => setMe((m) => ({ ...m, goal }))}
            onStatement={() => setOpen({ kind: 'statement' })}
            onAdd={() => setOpen({ kind: 'add' })}
            onRemove={(e) => {
              setLog((all) => all.filter((a) => a.id !== e.id));
              setRemoved(e);
            }}
            onApprove={(e) => {
              setLog((all) => all.map((a) => (a.id === e.id ? { ...a, status: 'approved', approved: todayIso() } : a)));
              say('سُجل الاعتماد');
            }}
            undo={
              removed
                ? () => {
                    setLog((all) => [...all, removed]);
                    setRemoved(null);
                  }
                : undefined
            }
          />
        )}
        {page === 'explore' && <Explore filters={filters} setFilters={setFilters} bookings={bookings} href={href} go={go} />}
        {page === 'opp' &&
          (opp ? (
            <Detail key={opp.id} opp={opp} bookings={bookings} phone={me.phone} onApply={(sf, phone) => apply(opp, sf, phone)} onCancel={(b) => setOpen({ kind: 'cancel', b })} href={href} go={go} />
          ) : (
            <div className={x.page}>
              <h1>فرصة غير موجودة</h1>
              <Blank text="ربما انتهت هذه الفرصة.">
                <Link to={href('explore')} go={() => go('explore')} className={x.btnPrimary}>عد إلى الفرص</Link>
              </Blank>
            </div>
          ))}
        {page === 'mine' && (
          <Mine
            bookings={bookings}
            onCopy={copy}
            onStart={(b) => { patch(b.id, { status: 'active', elapsed: 0, paused: false }); say('سُجل حضورك'); }}
            onPause={(b) => patch(b.id, { paused: !b.paused })}
            onOut={(b) => setOpen({ kind: 'out', b })}
            onCancel={(b) => setOpen({ kind: 'cancel', b })}
            href={href}
            go={go}
          />
        )}
        {page === 'badges' && (
          <Badges
            badges={badges}
            teams={teams}
            team={me.team}
            myHours={monthHours}
            onJoin={join}
            onLeave={(t) => setOpen({ kind: 'leave', t })}
            onNew={() => setOpen({ kind: 'newTeam' })}
          />
        )}
      </main>
      <nav className={x.tabs} aria-label="أقسام التطبيق">{navLinks}</nav>
      {overlay}
    </div>
  );
}
