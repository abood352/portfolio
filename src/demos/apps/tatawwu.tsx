import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import x from './tatawwu.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';
const PAGES = ['explore', 'opp', 'mine', 'hours', 'badges'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
/* minutes of shift time that pass on each real second while a shift is running */
const STEP = 15;
const CERT_MIN = 20;
const CHECK_CODE = '4821';
const ME = 'ريان العتيبي';
/* ───────── fields and opportunities ───────── */
type Field = 'env' | 'edu' | 'health' | 'events' | 'social';
type City = 'الرياض' | 'جدة' | 'الدمام' | 'أبها';
type When = 'all' | 'am' | 'pm' | 'weekend';
const FIELDS: Record<Field, { label: string; color: string; icon: IconName }> = {
  env: { label: 'البيئة', color: '#0f766e', icon: 'leaf' },
  edu: { label: 'التعليم', color: '#b45309', icon: 'book' },
  health: { label: 'صحة المجتمع', color: '#be3a6b', icon: 'heart' },
  events: { label: 'تنظيم الفعاليات', color: '#5b4bc4', icon: 'flag' },
  social: { label: 'الرعاية الاجتماعية', color: '#2b6cb0', icon: 'users' },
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
  shifts: Shift[];
}
const sh = (id: string, day: number, start: number, hours: number, cap: number, taken: number): Shift => ({ id, day, start: start * 60, hours, cap, taken });
const OPPS: Opp[] = [
  {
    id: 'wadi', title: 'تنظيف ممشى الوادي', org: 'فريق ضفاف الأخضر', field: 'env', city: 'الرياض', place: 'ممشى الوادي، البوابة الشمالية',
    about: 'جولة صباحية لجمع المخلفات من ممشى الوادي وفرزها قبل ازدحام الزوار.',
    tasks: ['جمع المخلفات وفرزها', 'توزيع أكياس على المتنزهين', 'تسجيل أوزان المواد المفروزة'],
    bring: 'حذاء مغلق وقبعة وقارورة ماء', lead: 'نورة الشهري',
    shifts: [sh('w0', 0, 7, 3, 20, 14), sh('w1', 3, 7, 3, 20, 9), sh('w2', 6, 16, 3, 16, 16)],
  },
  {
    id: 'readers', title: 'رفيق القراءة للصغار', org: 'مكتبة الحي التطوعية', field: 'edu', city: 'جدة', place: 'مكتبة حي الروضة',
    about: 'ساعتان من القراءة المشتركة مع أطفال من 6 إلى 9 سنوات في مجموعات صغيرة.',
    tasks: ['قراءة قصة مع ثلاثة أطفال', 'طرح أسئلة بعد القراءة', 'إعادة الكتب إلى الرفوف'],
    bring: 'صبر وصوت واضح', lead: 'هدى الزهراني',
    shifts: [sh('r1', 1, 16, 2, 8, 5), sh('r2', 4, 17, 2, 8, 2)],
  },
  {
    id: 'walk', title: 'يوم المشي المجتمعي', org: 'نادي خطوة', field: 'health', city: 'الدمام', place: 'الواجهة البحرية، الساحة 3',
    about: 'استقبال المشاركين في فعالية المشي وتوزيع الماء على نقاط المسار.',
    tasks: ['تسجيل المشاركين', 'إدارة نقطة الماء', 'إرشاد الزوار إلى خط البداية'],
    bring: 'ملابس رياضية مريحة', lead: 'ماجد الدوسري',
    shifts: [sh('k1', 2, 6, 4, 30, 21), sh('k2', 9, 6, 4, 30, 8)],
  },
  {
    id: 'fair', title: 'استقبال معرض الحرف', org: 'جمعية سوق الحرفيين', field: 'events', city: 'الرياض', place: 'قاعة النخيل',
    about: 'مساعدة زوار معرض الحرف اليدوية والعارضين خلال أمسيات المعرض.',
    tasks: ['توجيه الزوار', 'دعم العارضين في التجهيز', 'جمع استبانة الزيارة'],
    bring: 'زي رسمي بسيط', lead: 'سارة القرشي',
    shifts: [sh('f1', 2, 17, 5, 12, 11), sh('f2', 3, 17, 5, 12, 4), sh('f3', 4, 16, 5, 12, 12)],
  },
  {
    id: 'seniors', title: 'جلسة أنس مع كبار السن', org: 'مبادرة ونس', field: 'social', city: 'جدة', place: 'مركز حي السلامة',
    about: 'جلسة حوار وألعاب هادئة تمنح كبار السن رفقة طيبة.',
    tasks: ['تجهيز القهوة والمكان', 'المشاركة في الألعاب', 'الاستماع وتدوين الاقتراحات'],
    bring: 'ابتسامة وقصة تحكيها', lead: 'عبدالله الغامدي',
    shifts: [sh('n1', 1, 10, 3, 10, 6), sh('n2', 5, 16, 3, 10, 3)],
  },
  {
    id: 'trees', title: 'غرس شتلات السفح', org: 'فريق ضفاف الأخضر', field: 'env', city: 'أبها', place: 'متنزه السحاب',
    about: 'غرس شتلات محلية وتجهيز أحواض الري على السفح.',
    tasks: ['تجهيز الحفر', 'غرس الشتلات وسقيها', 'وضع بطاقات التعريف'],
    bring: 'قفازات وحذاء متين', lead: 'فهد عسيري',
    shifts: [sh('t1', 4, 8, 4, 25, 17), sh('t2', 11, 8, 4, 25, 2)],
  },
  {
    id: 'code', title: 'مدخل إلى الحاسب للأمهات', org: 'مكتبة الحي التطوعية', field: 'edu', city: 'الرياض', place: 'مركز حي الياسمين',
    about: 'مساندة المدربة في تعليم أساسيات الحاسب والبريد الإلكتروني.',
    tasks: ['متابعة المتدربات', 'تجهيز الأجهزة', 'حل الأسئلة الفردية'],
    bring: 'معرفة أساسية بالحاسب', lead: 'ريم الحربي',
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
interface Entry {
  id: string;
  title: string;
  field: Field;
  date: string;
  hours: number;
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
}
const seedBookings = (): Booking[] => [{ id: 'b-seed', oppId: 'wadi', shiftId: 'w0', date: todayIso(), start: 420, hours: 3, status: 'booked', elapsed: 0, paused: false }];
const seedLog = (): Entry[] => {
  const d = (n: number) => addDays(todayIso(), -n);
  return [
    { id: 'l1', title: 'توزيع السلال في حي النسيم', field: 'social', date: d(6), hours: 4 },
    { id: 'l2', title: 'تنظيف شاطئ الهلال', field: 'env', date: d(17), hours: 3.5 },
    { id: 'l3', title: 'رفيق القراءة للصغار', field: 'edu', date: d(24), hours: 2 },
    { id: 'l4', title: 'تنظيم ملتقى المبادرين', field: 'events', date: d(41), hours: 6 },
    { id: 'l5', title: 'غرس شتلات السفح', field: 'env', date: d(58), hours: 4 },
    { id: 'l6', title: 'رفيق القراءة للصغار', field: 'edu', date: d(70), hours: 2 },
  ];
};
const SEED_TEAMS: Team[] = [
  { id: 'saqr', name: 'فريق الأثر', city: 'الرياض', members: 18, hours: 142 },
  { id: 'mawj', name: 'فريق الموج', city: 'جدة', members: 24, hours: 171 },
  { id: 'nada', name: 'فريق الندى', city: 'أبها', members: 9, hours: 88 },
];
const dateOf = (day: number) => addDays(todayIso(), day);
const isWeekend = (iso: string) => [5, 6].includes(new Date(`${iso}T00:00:00`).getDay());
const hoursLabel = (h: number) => arCount(h, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة');
const shiftsLabel = (n: number) => arCount(n, 'وردية واحدة', 'ورديتان', 'ورديات', 'وردية');
const seatsLabel = (n: number) => arCount(n, 'مقعد واحد متاح', 'مقعدان متاحان', 'مقاعد متاحة', 'مقعداً متاحاً');
const span = (start: number, hours: number) => `${timeLabel(start)} إلى ${timeLabel(start + hours * 60)}`;
const dayName = (iso: string) => (iso === todayIso() ? 'اليوم' : gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' }));
const sumHours = (log: Entry[]) => log.reduce((a, e) => a + e.hours, 0);
const fieldStyle = (f: Field) => ({ '--f': FIELDS[f].color }) as CSSProperties;

function matchesWhen(sf: Shift, when: When) {
  if (when === 'am') return sf.start < 720;
  if (when === 'pm') return sf.start >= 720;
  if (when === 'weekend') return isWeekend(dateOf(sf.day));
  return true;
}
const spotsLeft = (o: Opp, sf: Shift, bookings: Booking[]) => sf.cap - sf.taken - (bookings.some((b) => b.oppId === o.id && b.shiftId === sf.id) ? 1 : 0);
/* ───────── badges ───────── */
interface Badge {
  id: string;
  name: string;
  how: string;
  icon: IconName;
  need: number;
  have: number;
}

function badgesFor(log: Entry[], team: string): Badge[] {
  const total = sumHours(log);
  const env = sumHours(log.filter((e) => e.field === 'env'));
  const kinds = new Set(log.map((e) => e.field)).size;
  return [
    { id: 'first', name: 'أول خطوة', how: 'أكمل وردية واحدة', icon: 'flag', need: 1, have: log.length },
    { id: 'ten', name: 'عشر ساعات', how: 'اجمع 10 ساعات تطوع', icon: 'clock', need: 10, have: total },
    { id: 'team', name: 'روح الفريق', how: 'انضم إلى فريق', icon: 'users', need: 1, have: team ? 1 : 0 },
    { id: 'green', name: 'صديق البيئة', how: 'اجمع 10 ساعات في البيئة', icon: 'leaf', need: 10, have: env },
    { id: 'wide', name: 'متعدد العطاء', how: 'تطوع في 5 مجالات', icon: 'compass', need: 5, have: kinds },
    { id: 'quarter', name: 'خمس وعشرون', how: 'اجمع 25 ساعة تطوع', icon: 'star', need: 25, have: total },
    { id: 'regular', name: 'المواظب', how: 'أكمل 10 ورديات', icon: 'calendar', need: 10, have: log.length },
    { id: 'fifty', name: 'نصف المئة', how: 'اجمع 50 ساعة تطوع', icon: 'award', need: 50, have: total },
  ];
}
/* ───────── visual pieces ───────── */
function HoursRing({ log, goal, small }: { log: Entry[]; goal: number; small?: boolean }) {
  const total = sumHours(log);
  const R = 82;
  const C = 2 * Math.PI * R;
  const scale = Math.max(goal, total);
  let before = 0;
  return (
    <div className={`${x.ring} ${small ? x.ringSmall : ''}`} role="img" aria-label={`${fmt(total, total % 1 ? 2 : 0)} من ${goal} ساعة`}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r={R} className={x.track} />
        {FIELD_IDS.map((f) => {
          const h = sumHours(log.filter((e) => e.field === f));
          if (!h) return null;
          const len = (h / scale) * C;
          const offset = -before;
          before += len;
          return <circle key={f} cx="100" cy="100" r={R} className={x.arc} stroke={FIELDS[f].color} strokeDasharray={`${Math.max(1, len - 2.5)} ${C}`} strokeDashoffset={offset} />;
        })}
      </svg>
      <div className={x.ringText} aria-hidden="true">
        <strong className={s.num}>{Number(total.toFixed(2))}</strong>
        <span>{small ? 'ساعة' : `من ${goal} ساعة`}</span>
      </div>
    </div>
  );
}

function Medal({ b }: { b: Badge }) {
  const on = b.have >= b.need;
  return (
    <span className={`${x.medal} ${on ? x.medalOn : ''}`} aria-hidden="true">
      <svg viewBox="0 0 72 86">
        <path className={x.ribbon} d="M16 50 8 84l14-6 8 8 7-32zM56 50l8 34-14-6-8 8-7-32z" />
        <path className={x.coin} d="M36 3 62 17v30L36 63 10 47V17z" />
      </svg>
      <span className={x.medalIcon}>
        <Icon name={on ? b.icon : 'lock'} size={24} />
      </span>
    </span>
  );
}
/* ───────── explore ───────── */
interface Filters {
  q: string;
  field: Field | 'all';
  city: City | 'all';
  when: When;
}
const NO_FILTERS: Filters = { q: '', field: 'all', city: 'all', when: 'all' };

function Explore({ filters, setFilters, bookings, log, goal, href, go }: { filters: Filters; setFilters: (f: Filters) => void; bookings: Booking[]; log: Entry[]; goal: number; href: Href; go: Go }) {
  const q = filters.q.trim();
  const list = OPPS.filter(
    (o) =>
      (filters.field === 'all' || o.field === filters.field) &&
      (filters.city === 'all' || o.city === filters.city) &&
      (!q || `${o.title} ${o.org} ${o.place}`.includes(q)) &&
      o.shifts.some((sf) => matchesWhen(sf, filters.when)),
  );
  const next = [...bookings].sort((a, b) => a.date.localeCompare(b.date)).find((b) => b.date >= todayIso());
  const nextOpp = next && oppById.get(next.oppId);
  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch });
  return (
    <div className={x.page}>
      <header className={x.hero}>
        <div>
          <h1>أهلاً ريان</h1>
          <p>
            {sumHours(log) >= goal ? 'حققت هدفك لهذا العام.' : `بقي ${hoursLabel(Number((goal - sumHours(log)).toFixed(2)))} على هدفك.`}
          </p>
        </div>
        <Link to={href('hours')} go={() => go('hours')} className={x.heroRing}>
          <HoursRing log={log} goal={goal} small />
        </Link>
      </header>
      {next && nextOpp && (
        <Link to={href('mine')} go={() => go('mine')} className={x.nextUp}>
          <Icon name={next.status === 'active' ? 'clock' : 'calendar'} />
          <span>
            <b>{next.status === 'active' ? 'ورديتك جارية الآن' : `موعدك القادم: ${dayName(next.date)}`}</b>
            <small>{nextOpp.title}</small>
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      <div className={x.search}>
        <Icon name="search" size={18} />
        <input type="search" value={filters.q} onChange={(e) => set({ q: e.target.value })} placeholder="ابحث باسم الفرصة أو المكان" aria-label="ابحث في الفرص" />
      </div>
      <div className={x.chips} role="group" aria-label="المجال">
        <button type="button" className={x.chip} aria-pressed={filters.field === 'all'} onClick={() => set({ field: 'all' })}>
          كل المجالات
        </button>
        {FIELD_IDS.map((f) => (
          <button key={f} type="button" className={x.chip} style={fieldStyle(f)} aria-pressed={filters.field === f} onClick={() => set({ field: filters.field === f ? 'all' : f })}>
            <Icon name={FIELDS[f].icon} size={16} />
            {FIELDS[f].label}
          </button>
        ))}
      </div>
      <div className={x.selects}>
        <label className={x.select}>
          <span>المدينة</span>
          <select value={filters.city} onChange={(e) => set({ city: e.target.value as City | 'all' })}>
            <option value="all">كل المدن</option>
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className={x.select}>
          <span>الوقت</span>
          <select value={filters.when} onChange={(e) => set({ when: e.target.value as When })}>
            {WHENS.map((w) => (
              <option key={w.id} value={w.id}>{w.label}</option>
            ))}
          </select>
        </label>
      </div>
      <h2 className={x.h2} aria-live="polite">{list.length ? arCount(list.length, 'فرصة واحدة', 'فرصتان', 'فرص', 'فرصة') : 'لا نتائج'}</h2>
      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا فرص تطابق اختيارك"
          hint="وسّع المدينة أو الوقت لترى المزيد."
          action={
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setFilters(NO_FILTERS)}>
              امسح المرشحات
            </button>
          }
        />
      ) : (
        <ul className={x.cards}>
          {list.map((o) => {
            const first = o.shifts.find((sf) => matchesWhen(sf, filters.when) && spotsLeft(o, sf, bookings) > 0);
            const shown = first ?? o.shifts[0];
            const date = dateOf(shown.day);
            const mine = bookings.some((b) => b.oppId === o.id);
            return (
              <li key={o.id}>
                <Link to={href('opp', o.id)} go={() => go('opp', o.id)} className={x.card} style={fieldStyle(o.field)}>
                  <span className={x.stub}>
                    <strong className={s.num}>{gDate(date, { day: 'numeric' })}</strong>
                    <small>{gDate(date, { month: 'short' })}</small>
                  </span>
                  <span className={x.cardBody}>
                    <b>{o.title}</b>
                    <small>
                      <Icon name="pin" size={14} />
                      {o.city}، {timeLabel(shown.start)}
                    </small>
                    <span className={x.cardFoot}>
                      <span className={x.fieldTag}>
                        <Icon name={FIELDS[o.field].icon} size={13} />
                        {FIELDS[o.field].label}
                      </span>
                      {mine ? <em className={x.booked}>محجوزة لك</em> : <em>{first ? seatsLabel(spotsLeft(o, first, bookings)) : 'اكتملت المقاعد'}</em>}
                    </span>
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
/* ───────── opportunity ───────── */
function Detail({ opp, bookings, phone, onApply, onCancel, href, go }: { opp: Opp; bookings: Booking[]; phone: string; onApply: (sf: Shift, phone: string) => void; onCancel: (b: Booking) => void; href: Href; go: Go }) {
  const [shiftId, setShift] = useState('');
  const [tel, setTel] = useState(phone);
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const mine = bookings.find((b) => b.oppId === opp.id);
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
    <div className={x.page} style={fieldStyle(opp.field)}>
      <Link to={href('explore')} go={() => go('explore')} className={x.back}>
        <Icon name="arrowR" size={18} />
        كل الفرص
      </Link>
      <header className={x.oppHead}>
        <span className={x.emblem}>
          <Icon name={FIELDS[opp.field].icon} size={28} />
        </span>
        <h1>{opp.title}</h1>
        <p>{opp.org}</p>
        <p className={x.where}>
          <Icon name="pin" size={15} />
          {opp.city}، {opp.place}
        </p>
      </header>
      <p className={x.about}>{opp.about}</p>
      <section className={x.block}>
        <h2 className={x.h2}>ما ستقوم به</h2>
        <ul className={x.tasks}>
          {opp.tasks.map((t) => (
            <li key={t}>
              <Icon name="check" size={16} />
              {t}
            </li>
          ))}
        </ul>
        <p className={x.note}>أحضر معك: {opp.bring}. منسق الموقع: {opp.lead}.</p>
      </section>
      {mine ? (
        <section className={x.done}>
          <Icon name="check" size={28} />
          <b>{mine.status === 'active' ? 'أنت في هذه الوردية الآن' : `مقعدك محجوز: ${dayName(mine.date)}`}</b>
          <span>{span(mine.start, mine.hours)}</span>
          <Link to={href('mine')} go={() => go('mine')} className={`${s.btn} ${s.btnPrimary}`}>
            افتح مشاركاتي
          </Link>
          {mine.status === 'booked' && (
            <button type="button" className={s.btn} onClick={() => onCancel(mine)}>
              ألغِ الحجز
            </button>
          )}
        </section>
      ) : (
        <form onSubmit={submit} noValidate className={x.block}>
          <fieldset className={x.shifts} aria-describedby={tried && errors.shift ? 'err-shift' : undefined}>
            <legend className={x.h2}>اختر وردية</legend>
            {opp.shifts.map((sf) => {
              const left = spotsLeft(opp, sf, bookings);
              return (
                <label key={sf.id} className={`${x.shift} ${shiftId === sf.id ? x.shiftOn : ''} ${left <= 0 ? x.shiftFull : ''}`}>
                  <input type="radio" name="shift" value={sf.id} checked={shiftId === sf.id} disabled={left <= 0} onChange={() => setShift(sf.id)} />
                  <span>
                    <b>{dayName(dateOf(sf.day))}</b>
                    <small>
                      {span(sf.start, sf.hours)}، {hoursLabel(sf.hours)}
                    </small>
                  </span>
                  <em>{left <= 0 ? 'مكتملة' : `باقي ${left}`}</em>
                </label>
              );
            })}
          </fieldset>
          {(tried || clash) && errors.shift && (
            <p className={x.err} id="err-shift" role="alert">{errors.shift}</p>
          )}
          <label className={s.field}>
            <span>رقم الجوال</span>
            <input className={`${s.input} ${s.num}`} type="tel" inputMode="numeric" maxLength={10} dir="ltr" placeholder="05XXXXXXXX" value={tel} onChange={(e) => setTel(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!errors.tel} />
          </label>
          {tried && errors.tel && (
            <p className={x.err} role="alert">{errors.tel}</p>
          )}
          <label className={x.agree}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>ألتزم بالحضور في الموعد وباتباع تعليمات المنسق</span>
          </label>
          {tried && errors.agree && (
            <p className={x.err} role="alert">{errors.agree}</p>
          )}
          <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending}>
            {pending ? 'جارٍ الحجز…' : 'احجز مقعدي'}
          </button>
        </form>
      )}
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
      <label className={s.field}>
        <span>رمز الحضور من المنسق</span>
        <input className={`${s.input} ${s.num} ${x.code}`} inputMode="numeric" maxLength={4} dir="ltr" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-invalid={!!error} />
      </label>
      <small>للتجربة استخدم الرمز <b className={s.num}>{CHECK_CODE}</b></small>
      {error && (
        <p className={x.err} role="alert">{error}</p>
      )}
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending}>
        {pending ? 'جارٍ التسجيل…' : 'سجّل حضوري'}
      </button>
    </form>
  );
}

function LiveShift({ b, onPause, onOut }: { b: Booking; onPause: () => void; onOut: () => void }) {
  const total = b.hours * 60;
  const full = b.elapsed >= total;
  return (
    <div className={x.live}>
      <div className={x.clock}>
        <strong className={s.num}>
          {Math.floor(b.elapsed / 60)}:{String(b.elapsed % 60).padStart(2, '0')}
        </strong>
        <span>{full ? 'اكتملت ساعات الوردية' : b.paused ? 'العداد متوقف مؤقتاً' : 'وقت حضورك (محاكاة مسرّعة)'}</span>
      </div>
      <div className={x.meter} role="progressbar" aria-label="تقدم الوردية" aria-valuemin={0} aria-valuemax={total} aria-valuenow={b.elapsed}>
        <i style={{ transform: `scaleX(${b.elapsed / total})` }} />
      </div>
      <div className={x.liveBtns}>
        <button type="button" className={s.btn} onClick={onPause} disabled={full} aria-pressed={b.paused}>
          <Icon name={b.paused ? 'play' : 'pause'} size={16} />
          {b.paused ? 'تابع العداد' : 'أوقف العداد'}
        </button>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={onOut} disabled={b.elapsed < STEP}>
          سجّل الانصراف
        </button>
      </div>
    </div>
  );
}

function Mine({ bookings, onStart, onPause, onOut, onCancel, href, go }: { bookings: Booking[]; onStart: (b: Booking) => void; onPause: (b: Booking) => void; onOut: (b: Booking) => void; onCancel: (b: Booking) => void; href: Href; go: Go }) {
  const today = todayIso();
  const list = [...bookings].sort((a, b) => (a.status === 'active' ? -1 : b.status === 'active' ? 1 : a.date.localeCompare(b.date) || a.start - b.start));
  const running = bookings.some((b) => b.status === 'active');
  return (
    <div className={x.page}>
      <header className={x.title}>
        <h1>مشاركاتي</h1>
        <p>سجّل حضورك يوم الوردية وانصرافك عند انتهائها.</p>
      </header>
      {list.length === 0 ? (
        <Empty
          icon="calendar"
          title="لا ورديات محجوزة"
          hint="احجز فرصة لتظهر هنا."
          action={
            <Link to={href('explore')} go={() => go('explore')} className={`${s.btn} ${s.btnPrimary}`}>
              تصفّح الفرص
            </Link>
          }
        />
      ) : (
        <ul className={x.passes}>
          {list.map((b) => {
            const o = oppById.get(b.oppId);
            if (!o) return null;
            return (
              <li key={b.id} className={x.pass} style={fieldStyle(o.field)}>
                <div className={x.passHead}>
                  <span className={x.when}>{b.status === 'active' ? 'جارية الآن' : b.date < today ? 'فات موعدها' : dayName(b.date)}</span>
                  <h2>
                    <Link to={href('opp', o.id)} go={() => go('opp', o.id)}>
                      {o.title}
                    </Link>
                  </h2>
                  <p>
                    {span(b.start, b.hours)}، {o.place}
                  </p>
                </div>
                <div className={x.passBody}>
                  {b.status === 'active' ? (
                    <LiveShift b={b} onPause={() => onPause(b)} onOut={() => onOut(b)} />
                  ) : (
                    <>
                      {b.date === today && !running ? (
                        <CheckIn onOk={() => onStart(b)} />
                      ) : (
                        <p className={x.locked}>
                          <Icon name="lock" size={16} />
                          {b.date < today ? 'لم يُسجل حضور في هذه الوردية' : b.date === today ? 'أنهِ ورديتك الجارية أولاً' : 'يُفتح تسجيل الحضور يوم الوردية'}
                        </p>
                      )}
                      <button type="button" className={x.textBtn} onClick={() => onCancel(b)}>
                        {b.date < today ? 'أزل من القائمة' : 'ألغِ الحجز'}
                      </button>
                    </>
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
/* ───────── hours log and certificate ───────── */
function Certificate({ log, number }: { log: Entry[]; number: string }) {
  const [scope, setScope] = useState<Field | 'all'>('all');
  const rows = log.filter((e) => scope === 'all' || e.field === scope);
  const hours = Number(sumHours(rows).toFixed(2));
  return (
    <div className={x.certWrap}>
      <label className={s.field}>
        <span>نطاق الشهادة</span>
        <select className={s.input} value={scope} onChange={(e) => setScope(e.target.value as Field | 'all')}>
          <option value="all">كل المجالات</option>
          {FIELD_IDS.filter((f) => log.some((e) => e.field === f)).map((f) => (
            <option key={f} value={f}>{FIELDS[f].label}</option>
          ))}
        </select>
      </label>
      <figure className={x.cert}>
        <svg viewBox="0 0 120 30" aria-hidden="true">
          <path d="M2 26C25 26 34 6 60 6s35 20 58 20" />
          <circle cx="60" cy="18" r="7" />
        </svg>
        <h4>شهادة تطوع</h4>
        <p>تشهد منصة تطوّع التجريبية بأن</p>
        <strong>{ME}</strong>
        <p>
          أتم {hoursLabel(hours)} من العمل التطوعي في {scope === 'all' ? 'مجالات متعددة' : `مجال ${FIELDS[scope].label}`} عبر {shiftsLabel(rows.length)}.
        </p>
        <figcaption>
          <span>{gDate(todayIso(), { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <span className={s.num} dir="ltr">
            {number}
          </span>
          <em>معاينة تجريبية غير معتمدة</em>
        </figcaption>
      </figure>
    </div>
  );
}

function Hours({ log, goal, setGoal, onCert }: { log: Entry[]; goal: number; setGoal: (g: number) => void; onCert: () => void }) {
  const [field, setField] = useState<Field | 'all'>('all');
  const total = sumHours(log);
  const rows = log.filter((e) => field === 'all' || e.field === field).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className={x.page}>
      <header className={x.title}>
        <h1>سجل الساعات</h1>
        <p>{shiftsLabel(log.length)} مكتملة حتى الآن.</p>
      </header>
      <HoursRing log={log} goal={goal} />
      <ul className={x.legend}>
        {FIELD_IDS.map((f) => (
          <li key={f} style={fieldStyle(f)}>
            <Icon name={FIELDS[f].icon} size={14} />
            <span>{FIELDS[f].label}</span>
            <b className={s.num}>{Number(sumHours(log.filter((e) => e.field === f)).toFixed(2))}</b>
          </li>
        ))}
      </ul>
      <div className={x.goal} role="group" aria-label="هدف الساعات السنوي">
        <span>هدفك السنوي</span>
        {[30, 50, 80].map((g) => (
          <button key={g} type="button" className={x.chip} aria-pressed={goal === g} onClick={() => setGoal(g)}>
            <span className={s.num}>{g}</span>
          </button>
        ))}
      </div>
      <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} onClick={onCert} disabled={total < CERT_MIN}>
        <Icon name={total < CERT_MIN ? 'lock' : 'award'} size={18} />
        {total < CERT_MIN ? `تُفتح الشهادة عند ${CERT_MIN} ساعة` : 'عاين شهادتك'}
      </button>
      <div className={x.listHead}>
        <h2 className={x.h2}>الورديات المكتملة</h2>
        <select aria-label="تصفية السجل حسب المجال" value={field} onChange={(e) => setField(e.target.value as Field | 'all')}>
          <option value="all">الكل</option>
          {FIELD_IDS.map((f) => (
            <option key={f} value={f}>{FIELDS[f].label}</option>
          ))}
        </select>
      </div>
      {rows.length === 0 ? (
        <Empty
          icon="clock"
          title="لا ساعات في هذا المجال"
          action={
            <button type="button" className={s.btn} onClick={() => setField('all')}>
              اعرض الكل
            </button>
          }
        />
      ) : (
        <ol className={x.timeline}>
          {rows.map((e) => (
            <li key={e.id} style={fieldStyle(e.field)}>
              <span>
                <b>{e.title}</b>
                <small>
                  {gDate(e.date)}، {FIELDS[e.field].label}
                </small>
              </span>
              <em>{hoursLabel(Number(e.hours.toFixed(2)))}</em>
            </li>
          ))}
        </ol>
      )}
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
      <label className={s.field}>
        <span>اسم الفريق</span>
        <input className={s.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
      </label>
      {tried && nameError && <p className={x.err} role="alert">{nameError}</p>}
      <label className={s.field}>
        <span>المدينة</span>
        <select className={s.input} value={city} onChange={(e) => setCity(e.target.value as City)} aria-invalid={tried && !city}>
          <option value="" disabled>اختر المدينة</option>
          {CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      {tried && !city && <p className={x.err} role="alert">اختر مدينة الفريق</p>}
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending}>
        {pending ? 'جارٍ الإنشاء…' : 'أنشئ الفريق'}
      </button>
    </form>
  );
}

function Badges({ badges, teams, team, myHours, onBadge, onJoin, onLeave, onNew }: { badges: Badge[]; teams: Team[]; team: string; myHours: number; onBadge: (id: string) => void; onJoin: (t: Team) => void; onLeave: (t: Team) => void; onNew: () => void }) {
  const ranked = teams.map((t) => ({ ...t, total: t.hours + (t.id === team ? myHours : 0), size: t.members + (t.id === team ? 1 : 0) })).sort((a, b) => b.total - a.total);
  const top = Math.max(1, ...ranked.map((t) => t.total));
  const got = badges.filter((b) => b.have >= b.need).length;
  return (
    <div className={x.page}>
      <header className={x.title}>
        <h1>رف الأوسمة</h1>
        <p>حصلت على {got} من {badges.length}. اضغط وساماً لتعرف شرطه.</p>
      </header>
      <div className={x.case}>
        {[badges.slice(0, 4), badges.slice(4)].map((row, i) => (
          <ul key={i} className={x.shelf}>
            {row.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => onBadge(b.id)} aria-label={`${b.name}، ${b.have >= b.need ? 'محقق' : 'مقفل'}`}>
                  <Medal b={b} />
                  <span>{b.name}</span>
                </button>
              </li>
            ))}
          </ul>
        ))}
      </div>
      <div className={x.listHead}>
        <h2 className={x.h2}>الفرق هذا الشهر</h2>
        <button type="button" className={s.btn} onClick={onNew}>
          <Icon name="plus" size={16} />
          فريق جديد
        </button>
      </div>
      {ranked.length === 0 ? (
        <Empty icon="users" title="لا فرق بعد" hint="أنشئ أول فريق." />
      ) : (
        <ol className={x.teams}>
          {ranked.map((t) => (
            <li key={t.id} className={t.id === team ? x.myTeam : ''}>
              <div className={x.teamTop}>
                <span>
                  <b>{t.name}</b>
                  <small>
                    {t.city}، {arCount(t.size, 'عضو واحد', 'عضوان', 'أعضاء', 'عضواً')}
                    {t.id === team ? '، فريقك' : ''}
                  </small>
                </span>
                <button type="button" className={s.btn} onClick={() => (t.id === team ? onLeave(t) : onJoin(t))}>
                  {t.id === team ? 'غادر' : 'انضم'}
                </button>
              </div>
              <div className={x.teamBar}>
                <i style={{ transform: `scaleX(${t.total / top})` }} />
              </div>
              <em>{hoursLabel(Number(t.total.toFixed(2)))}</em>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
/* ───────── app ───────── */
type Open = { kind: 'cert' } | { kind: 'newTeam' } | { kind: 'badge'; id: string } | { kind: 'cancel'; b: Booking } | { kind: 'out'; b: Booking } | { kind: 'leave'; t: Team } | null;

export default function Tatawwu() {
  const { page, param, go, href } = useRoute('tatawwu', PAGES, PAGES[0]);
  const [bookings, setBookings] = usePersisted<Booking[]>('tatawwu:bookings', seedBookings);
  const [log, setLog] = usePersisted<Entry[]>('tatawwu:log', seedLog);
  const [teams, setTeams] = usePersisted<Team[]>('tatawwu:teams', SEED_TEAMS);
  const [me, setMe] = usePersisted<Profile>('tatawwu:me', { goal: 50, team: '', phone: '0551234890' });
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [open, setOpen] = useState<Open>(null);
  const [toast, say] = useToast();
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
  useTitle(`${titles[page]} — تطوّع`);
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
    const next: Entry[] = [...log, { id: uid(), title: o.title, field: o.field, date: b.date, hours }];
    const earned = badgesFor(next, me.team).filter((n) => n.have >= n.need && !badges.some((p) => p.id === n.id && p.have >= p.need));
    setLog(next);
    setBookings((all) => all.filter((a) => a.id !== b.id));
    close();
    say(earned.length ? `وسام جديد: ${earned[0].name}` : `سُجلت ${hoursLabel(Number(hours.toFixed(2)))} في سجلك`);
    go('hours');
  };
  const join = (t: Team) => {
    setMe((m) => ({ ...m, team: t.id }));
    say(`انضممت إلى ${t.name}`);
  };
  const badge = open?.kind === 'badge' ? badges.find((b) => b.id === open.id) : undefined;
  const monthHours = sumHours(log.filter((e) => e.date >= addDays(todayIso(), -30)));
  const certNumber = `TTW-${todayIso().slice(0, 4)}-${String(1000 + Math.round(sumHours(log) * 4))}`;
  const overlay = (
    <>
      {open?.kind === 'cert' && (
        <Sheet title="معاينة الشهادة" onClose={close}>
          <Certificate log={log} number={certNumber} />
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
      {badge && (
        <Sheet title={badge.name} onClose={close}>
          <div className={x.badgeInfo}>
            <Medal b={badge} />
            <p>{badge.how}</p>
            <b>
              {badge.have >= badge.need ? 'حققت هذا الوسام' : <>تقدمك <span className={s.num}>{Number(badge.have.toFixed(2))}</span> من <span className={s.num}>{badge.need}</span></>}
            </b>
          </div>
        </Sheet>
      )}
      {open?.kind === 'cancel' && (
        <Dialog title="إلغاء الحجز؟" onClose={close}>
          <p className={x.dialogText}>سيعود مقعدك في «{oppById.get(open.b.oppId)?.title}» متاحاً لغيرك.</p>
          <div className={x.dialogBtns}>
            <button type="button" className={s.btn} onClick={close}>احتفظ به</button>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => cancel(open.b)}>ألغِ الحجز</button>
          </div>
        </Dialog>
      )}
      {open?.kind === 'out' && (
        <Dialog title="تسجيل الانصراف" onClose={close}>
          <p className={x.dialogText}>ستُضاف {hoursLabel(Number(((bookings.find((b) => b.id === open.b.id)?.elapsed ?? 0) / 60).toFixed(2)))} إلى سجلك من أصل {hoursLabel(open.b.hours)}.</p>
          <div className={x.dialogBtns}>
            <button type="button" className={s.btn} onClick={close}>أكمل الوردية</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => { const b = bookings.find((a) => a.id === open.b.id); if (b) checkOut(b); }}>أكّد الانصراف</button>
          </div>
        </Dialog>
      )}
      {open?.kind === 'leave' && (
        <Dialog title="مغادرة الفريق؟" onClose={close}>
          <p className={x.dialogText}>لن تُحتسب ساعاتك ضمن {open.t.name}.</p>
          <div className={x.dialogBtns}>
            <button type="button" className={s.btn} onClick={close}>ابقَ في الفريق</button>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => { setMe((m) => ({ ...m, team: '' })); close(); say('غادرت الفريق'); }}>غادر</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </>
  );
  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      overlay={overlay}
      aside={
        <div className={x.aside}>
          <h2>تطوّع</h2>
          <p>فرص قريبة منك، وساعات تُحسب لك وردية بعد وردية.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'opp' ? 'explore' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'explore', label: 'استكشف', icon: 'compass' },
            { id: 'mine', label: 'مشاركاتي', icon: 'calendar', count: bookings.length },
            { id: 'hours', label: 'ساعاتي', icon: 'clock' },
            { id: 'badges', label: 'الأوسمة', icon: 'award' },
          ]}
        />
      }
    >
      {page === 'explore' && <Explore filters={filters} setFilters={setFilters} bookings={bookings} log={log} goal={me.goal} href={href} go={go} />}
      {page === 'opp' &&
        (opp ? (
          <Detail key={opp.id} opp={opp} bookings={bookings} phone={me.phone} onApply={(sf, phone) => apply(opp, sf, phone)} onCancel={(b) => setOpen({ kind: 'cancel', b })} href={href} go={go} />
        ) : (
          <div className={x.page}>
            <header className={x.title}>
              <h1>فرصة غير موجودة</h1>
            </header>
            <Empty icon="compass" title="ربما انتهت هذه الفرصة" action={<Link to={href('explore')} go={() => go('explore')} className={`${s.btn} ${s.btnPrimary}`}>عد إلى الفرص</Link>} />
          </div>
        ))}
      {page === 'mine' && (
        <Mine
          bookings={bookings}
          onStart={(b) => { patch(b.id, { status: 'active', elapsed: 0, paused: false }); say('سُجل حضورك'); }}
          onPause={(b) => patch(b.id, { paused: !b.paused })}
          onOut={(b) => setOpen({ kind: 'out', b })}
          onCancel={(b) => setOpen({ kind: 'cancel', b })}
          href={href}
          go={go}
        />
      )}
      {page === 'hours' && <Hours log={log} goal={me.goal} setGoal={(goal) => setMe((m) => ({ ...m, goal }))} onCert={() => setOpen({ kind: 'cert' })} />}
      {page === 'badges' && (
        <Badges
          badges={badges}
          teams={teams}
          team={me.team}
          myHours={monthHours}
          onBadge={(id) => setOpen({ kind: 'badge', id })}
          onJoin={join}
          onLeave={(t) => setOpen({ kind: 'leave', t })}
          onNew={() => setOpen({ kind: 'newTeam' })}
        />
      )}
    </PhoneStage>
  );
}
