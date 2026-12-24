import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './zina.module.css';
import { PhoneStage, Sheet, arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['home', 'service', 'book', 'bookings', 'points'] as const;
type Page = (typeof PAGES)[number];
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── catalog ───────── */
type Cat = 'hair' | 'nails' | 'makeup' | 'skin' | 'henna' | 'occasion';

const CATS: { id: Cat; label: string }[] = [
  { id: 'hair', label: 'الشعر' },
  { id: 'nails', label: 'الأظافر' },
  { id: 'makeup', label: 'المكياج' },
  { id: 'skin', label: 'العناية بالبشرة' },
  { id: 'henna', label: 'الحناء' },
];

interface Service {
  id: string;
  cat: Cat;
  name: string;
  /** per person */
  price: number;
  mins: number;
  blurb: string;
  includes: string[];
  addons: string[];
  group?: { min: number; max: number };
}

interface Addon {
  id: string;
  name: string;
  price: number;
  mins: number;
}

const ADDONS: Addon[] = [
  { id: 'mask', name: 'قناع ترطيب للشعر', price: 45, mins: 15 },
  { id: 'trim', name: 'قص الأطراف', price: 40, mins: 15 },
  { id: 'art', name: 'رسم على إصبعين', price: 30, mins: 15 },
  { id: 'soak', name: 'نقع بالورد لليدين والقدمين', price: 35, mins: 10 },
  { id: 'lashes', name: 'رموش مؤقتة', price: 50, mins: 10 },
  { id: 'fix', name: 'مثبّت مكياج للسهرة', price: 25, mins: 5 },
  { id: 'eyes', name: 'كمادات للعين', price: 20, mins: 10 },
  { id: 'back', name: 'تدليك الأكتاف', price: 60, mins: 20 },
  { id: 'feet', name: 'نقش للقدمين', price: 70, mins: 25 },
];
const addonById = new Map(ADDONS.map((a) => [a.id, a]));

const SERVICES: Service[] = [
  { id: 'blowdry', cat: 'hair', name: 'سشوار وتسريح', price: 115, mins: 45, blurb: 'غسل وتجفيف وتسريحة ناعمة أو مموجة.', includes: ['غسل بشامبو لطيف', 'حماية من الحرارة', 'تسريح بالفرشاة أو المكواة'], addons: ['mask', 'trim'] },
  { id: 'updo', cat: 'hair', name: 'تسريحة مناسبات', price: 275, mins: 75, blurb: 'رفع أو نصف رفع مع تثبيت الإكسسوار.', includes: ['تجهيز الشعر', 'تسريحة حسب الصورة التي تختارينها', 'تثبيت الإكسسوار'], addons: ['mask', 'fix'] },
  { id: 'mani', cat: 'nails', name: 'مناكير وبديكير', price: 150, mins: 70, blurb: 'تنظيف وتشكيل وطلاء باللون الذي تحبينه.', includes: ['تشكيل الأظافر', 'تنظيف الجلد الزائد', 'طلاء عادي من 30 لوناً'], addons: ['art', 'soak'] },
  { id: 'gel', cat: 'nails', name: 'طلاء جل', price: 130, mins: 50, blurb: 'يثبت من أسبوعين إلى ثلاثة، الإزالة غير مشمولة.', includes: ['تجهيز الظفر', 'طلاء جل', 'ترطيب اليدين'], addons: ['art', 'soak'] },
  { id: 'soft', cat: 'makeup', name: 'مكياج ناعم', price: 220, mins: 60, blurb: 'للزيارات والعزائم النهارية، بدون رموش.', includes: ['ترطيب البشرة', 'ألوان هادئة', 'تحديد الحواجب'], addons: ['lashes', 'fix'] },
  { id: 'evening', cat: 'makeup', name: 'مكياج سهرة', price: 345, mins: 80, blurb: 'تغطية أثبت وعيون محددة للأفراح.', includes: ['تجهيز البشرة', 'رسم العيون', 'تثبيت المكياج'], addons: ['lashes', 'fix'] },
  { id: 'facial', cat: 'skin', name: 'جلسة نضارة للوجه', price: 185, mins: 60, blurb: 'تنظيف وتقشير لطيف وقناع مرطّب.', includes: ['تنظيف على مرحلتين', 'تقشير لطيف', 'قناع وترطيب'], addons: ['eyes', 'back'] },
  { id: 'henna-hand', cat: 'henna', name: 'نقش حناء لليدين', price: 140, mins: 60, blurb: 'نقوش خليجية أو ناعمة برسم يدوي.', includes: ['حناء محضّرة يوم الموعد', 'اختيار النقشة', 'لفّ لتثبيت اللون'], addons: ['feet'] },
  { id: 'bride-night', cat: 'occasion', name: 'ليلة الحناء', price: 180, mins: 60, blurb: 'نقش لصاحبة المناسبة وضيفاتها بفريق واحد.', includes: ['نقشة مميزة لصاحبة المناسبة', 'نقوش سريعة للضيفات', 'ركن ضيافة صغير للجلسة'], addons: ['feet', 'back'], group: { min: 3, max: 12 } },
  { id: 'eid', cat: 'occasion', name: 'باقة صباح العيد', price: 210, mins: 75, blurb: 'تسريحة ومكياج ناعم لكل فرد من العائلة.', includes: ['سشوار سريع', 'مكياج ناعم', 'لمسة طلاء أظافر'], addons: ['lashes', 'fix'], group: { min: 2, max: 6 } },
  { id: 'grad', cat: 'occasion', name: 'باقة حفل التخرج', price: 320, mins: 90, blurb: 'تجهيز كامل للخريجة ورفيقاتها قبل الحفل.', includes: ['تسريحة مع تثبيت القبعة', 'مكياج يناسب التصوير', 'تعديل سريع قبل الخروج'], addons: ['lashes', 'mask'], group: { min: 2, max: 8 } },
];
const serviceById = new Map(SERVICES.map((v) => [v.id, v]));

interface Specialist {
  id: string;
  name: string;
  rating: number;
  count: number;
  years: number;
  skills: Cat[];
  about: string;
  review: { by: string; text: string; daysAgo: number };
}

const SPECIALISTS: Specialist[] = [
  { id: 'noura', name: 'نورة القحطاني', rating: 4.9, count: 212, years: 8, skills: ['hair', 'makeup', 'occasion'], about: 'تسريحات وسهرة · شمال الرياض', review: { by: 'ريم', text: 'وصلت قبل الموعد والتسريحة ثبتت إلى آخر الليل.', daysAgo: 6 } },
  { id: 'latifa', name: 'لطيفة الدوسري', rating: 4.8, count: 164, years: 6, skills: ['nails', 'skin'], about: 'أظافر وبشرة، تعقّم أدواتها أمامك · شرق الرياض', review: { by: 'العنود', text: 'شغلها مرتب والطلاء ما تقشر أسبوعين.', daysAgo: 12 } },
  { id: 'amal', name: 'أمل الشهري', rating: 4.7, count: 98, years: 5, skills: ['henna', 'occasion', 'nails'], about: 'نقش خليجي وهندي ناعم · غرب الرياض', review: { by: 'منيرة', text: 'النقشة طلعت مثل الصورة بالضبط.', daysAgo: 21 } },
  { id: 'hessa', name: 'حصة العتيبي', rating: 4.9, count: 143, years: 10, skills: ['skin', 'hair', 'makeup'], about: 'تجهيز عرائس وعناية قبل المناسبة · وسط الرياض', review: { by: 'شهد', text: 'نصحتني بلون يناسب بشرتي.', daysAgo: 9 } },
  { id: 'dana', name: 'دانة المطيري', rating: 4.6, count: 71, years: 3, skills: ['makeup', 'hair', 'occasion', 'henna'], about: 'مكياج خفيف وباقات المجموعات · شمال الرياض', review: { by: 'غادة', text: 'خلصت مع البنات قبل وقتنا.', daysAgo: 30 } },
  { id: 'jawhara', name: 'الجوهرة عبدالرحمن السبيعي', rating: 4.3, count: 9, years: 2, skills: ['nails', 'henna'], about: 'جل ونقش حناء · جنوب الرياض', review: { by: 'أم فيصل', text: 'الشغل حلو بس تأخرت ربع ساعة', daysAgo: 4 } },
];
const specById = new Map(SPECIALISTS.map((p) => [p.id, p]));

const SLOTS = [600, 690, 780, 900, 990, 1080, 1170];
const STAGES = ['تأكد الحجز', 'الأخصائية في الطريق', 'بدأت الجلسة', 'اكتملت'];
const DONE = STAGES.length - 1;
/** latest minute a session may end */
const CLOSE = 23 * 60;
const FEE_NOTE = 'رسوم الزيارة 25 ر.س، مجانية من 400 ر.س';
const FEE = 25;
const FREE_FROM = 400;
const REWARDS = [
  { cost: 500, off: 50 },
  { cost: 900, off: 100 },
];
const LEVELS = [
  { at: 0, name: 'وردة' },
  { at: 1500, name: 'ياسمين' },
  { at: 4000, name: 'عود' },
];

/* ───────── bookings ───────── */
interface Choice {
  serviceId: string;
  addons: string[];
  people: number;
}
interface Draft extends Choice {
  specialistId: string;
  date: string;
  time: number | null;
  /** points spent on this booking */
  reward: number;
  editing?: string;
}
interface Booking extends Choice {
  id: string;
  specialistId: string;
  date: string;
  time: number;
  reward: number;
  address: string;
  /** sample booking shipped with the demo */
  seed?: boolean;
  cancelled: boolean;
  rating: number;
}
interface Contact {
  name: string;
  phone: string;
  district: string;
  details: string;
}

/** local calendar date; toISOString would give yesterday between 00:00 and 03:00 in Riyadh */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function seedBookings(): Booking[] {
  const t = today();
  const base = { people: 1, reward: 0, cancelled: false, rating: 0, seed: true, address: 'الرياض، حي الياسمين' };
  return [
    { ...base, id: 'ZN-4187', serviceId: 'mani', addons: ['art'], specialistId: 'latifa', date: addDays(t, 2), time: 990 },
    { ...base, id: 'ZN-3952', serviceId: 'evening', addons: ['lashes'], specialistId: 'noura', date: addDays(t, -18), time: 1080 },
    { ...base, id: 'ZN-3618', serviceId: 'eid', addons: [], people: 3, specialistId: 'dana', date: addDays(t, -46), time: 600, rating: 5 },
    { ...base, id: 'ZN-3340', serviceId: 'gel', addons: [], specialistId: 'jawhara', date: addDays(t, -60), time: 900, cancelled: true },
  ];
}
const EMPTY_CONTACT: Contact = { name: '', phone: '', district: '', details: '' };

const minsOf = (c: Choice) => {
  const base = serviceById.get(c.serviceId)?.mins ?? 0;
  const extra = c.addons.reduce((a, id) => a + (addonById.get(id)?.mins ?? 0), 0);
  return (base + extra) * Math.ceil(c.people / 2);
};

/** progress follows the clock: confirmed, on the way (last hour), in session, done */
function stageOf(b: Booking) {
  const [y, m, d] = b.date.split('-').map(Number);
  const start = new Date(y, m - 1, d, 0, b.time).getTime();
  const now = Date.now();
  if (now >= start + minsOf(b) * 60_000) return DONE;
  if (now >= start) return 2;
  return now >= start - 3_600_000 ? 1 : 0;
}

function priceOf(c: Choice, reward = 0) {
  const unit = (serviceById.get(c.serviceId)?.price ?? 0) + c.addons.reduce((a, id) => a + (addonById.get(id)?.price ?? 0), 0);
  const sub = unit * c.people;
  const fee = sub >= FREE_FROM ? 0 : FEE;
  const off = REWARDS.find((r) => r.cost === reward)?.off ?? 0;
  const total = Math.max(0, sub + fee - off);
  return { sub, fee, off, total, vat: Math.round((total * 1500) / 115) / 100 };
}

function pointsOf(list: Booking[]) {
  let earned = 0;
  let spent = 0;
  for (const b of list) {
    if (b.cancelled) continue;
    spent += b.reward;
    if (stageOf(b) === DONE) earned += priceOf(b, b.reward).total;
  }
  // clearing the sample bookings can remove points that were already spent
  return { earned, spent, balance: Math.max(0, earned - spent) };
}

function ratingOf(sp: Specialist, list: Booking[]) {
  const mine = list.filter((b) => b.specialistId === sp.id && b.rating > 0);
  const count = sp.count + mine.length;
  return { value: (sp.rating * sp.count + mine.reduce((a, b) => a + b.rating, 0)) / count, count };
}

const hash = (text: string) => [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

/** slot availability over the whole session: closing time, the visitor's bookings and seeded busy hours */
function isTaken(specialistId: string, date: string, time: number, mins: number, list: Booking[], editing?: string) {
  if (date < today()) return true; // a stored draft can outlive its day
  const now = new Date();
  if (date === today() && time < now.getHours() * 60 + now.getMinutes() + 120) return true;
  const end = time + mins;
  if (end > CLOSE) return true;
  if (list.some((b) => !b.cancelled && b.id !== editing && b.specialistId === specialistId && b.date === date && b.time < end && time < b.time + minsOf(b))) return true;
  return SLOTS.some((t) => t < end && time < t + 60 && hash(`${specialistId}${date}${t}`) % 6 === 0);
}

/** hamza, taa marbuta and diacritics do not matter when searching */
const norm = (text: string) => text.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();

/** Arabic digits, spaces and the +966 prefix become the local 05 form */
const normPhone = (text: string) =>
  text
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[\s\-()]/g, '')
    .replace(/^(\+|00)?9660?/, '0');

const serviceLine = (b: Booking) => `${serviceById.get(b.serviceId)?.name}، ${peopleText(b.people)}`;
const addonLine = (b: Booking) => b.addons.map((id) => addonById.get(id)?.name).join('، ');

function shareText(b: Booking) {
  return [
    `حجز زينة ${b.id}`,
    `الخدمة: ${serviceLine(b)}`,
    b.addons.length ? `الإضافات: ${addonLine(b)}` : '',
    `الأخصائية: ${specById.get(b.specialistId)?.name}`,
    `التاريخ: ${gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} الموافق ${hijri(b.date)}`,
    `الوقت: ${timeLabel(b.time)}، المدة ${minsText(minsOf(b))}`,
    `العنوان: ${b.address}`,
    `الإجمالي: ${sar(priceOf(b, b.reward).total)}`,
  ].filter(Boolean).join('\n');
}

function downloadIcs(b: Booking) {
  const [y, m, d] = b.date.split('-').map(Number);
  // Riyadh is UTC+3 all year
  const stamp = (mins: number) => new Date(Date.UTC(y, m - 1, d, 0, mins - 180)).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const esc = (v: string) => v.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zina//Booking//AR',
    'BEGIN:VEVENT',
    `UID:${b.id}@zina`,
    `DTSTAMP:${stamp(b.time)}`,
    `DTSTART:${stamp(b.time)}`,
    `DTEND:${stamp(b.time + minsOf(b))}`,
    `SUMMARY:${esc(`زينة: ${serviceById.get(b.serviceId)?.name}`)}`,
    `LOCATION:${esc(b.address)}`,
    `DESCRIPTION:${esc(shareText(b))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${b.id}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const peopleText = (n: number) => arCount(n, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصاً');
const minsText = (n: number) => arCount(n, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة');
const ratingsText = (n: number) => arCount(n, 'تقييم واحد', 'تقييمان', 'تقييمات', 'تقييماً');
const pointsText = (n: number, two = 'نقطتان') => arCount(n, 'نقطة واحدة', two, 'نقاط', 'نقطة');
/** sortable start of a booking */
const when = (b: Booking) => `${b.date} ${String(b.time).padStart(4, '0')}`;

/* ───────── diary ───────── */
/** one written line of the appointment diary: dashed until confirmed, struck through once cancelled */
function Entry({ service, start, mins, state, note }: { service: Service; start: number; mins: number; state: 'draft' | 'ok' | 'off'; note?: ReactNode }) {
  return (
    <span className={`${x.entry} ${x[service.cat]} ${x[state]}`}>
      <strong>{service.name}</strong>
      <small>من {timeLabel(start)} إلى {timeLabel(start + mins)}</small>
      {note && <small>{note}</small>}
    </span>
  );
}

function DateMargin({ date }: { date: string }) {
  return (
    <span className={x.margin}>
      <b className={x.num}>{Number(date.slice(8))}</b>
      <small>{gDate(date, { month: 'short' })}</small>
    </span>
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

function Portrait({ sp, big }: { sp: Specialist; big?: boolean }) {
  return (
    <span className={`${x.portrait} ${big ? x.portraitBig : ''}`} aria-hidden="true">{sp.name[0]}</span>
  );
}

function Rating({ value, count }: { value: number; count: number }) {
  return (
    <span className={x.rating}>
      <Icon name="star" size={14} />
      <span className={x.num}>{value.toFixed(1)}</span>
      <small>({ratingsText(count)})</small>
    </span>
  );
}

function Head({ title, back, go, href }: { title: string; back: Page; go: Go; href: Href }) {
  return (
    <header className={x.head}>
      <Link to={href(back)} go={() => go(back)} className={x.back}>
        <Icon name="arrowR" />
        <span className={x.sr}>رجوع</span>
      </Link>
      <h1>{title}</h1>
    </header>
  );
}

function Money({ choice, reward }: { choice: Choice; reward: number }) {
  const p = priceOf(choice, reward);
  return (
    <dl className={x.money}>
      <div><dt>الخدمة والإضافات</dt><dd>{sar(p.sub)}</dd></div>
      <div><dt>رسوم الزيارة</dt><dd>{p.fee ? sar(p.fee) : 'مجانية'}</dd></div>
      {p.off > 0 && (
        <div><dt>خصم النقاط</dt><dd>- {sar(p.off)}</dd></div>
      )}
      <div className={x.total}>
        <dt>الإجمالي</dt>
        <dd>{sar(p.total)}</dd>
      </div>
      <div>
        <dd className={x.vat}>شامل ضريبة القيمة المضافة 15% وقدرها {sar(p.vat, 2)}. الدفع للأخصائية عند انتهاء الجلسة.</dd>
      </div>
    </dl>
  );
}

/* ───────── home ───────── */
function Home({ bookings, go, href, onSpecialist, onRebook }: { bookings: Booking[]; go: Go; href: Href; onSpecialist: (id: string) => void; onRebook: (b: Booking) => void }) {
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [query, setQuery] = useState('');
  const q = norm(query);
  const list = SERVICES.filter(
    (v) =>
      (q || v.cat !== 'occasion') &&
      (cat === 'all' || v.cat === cat) &&
      norm(`${v.name} ${v.blurb} ${v.includes.join(' ')} ${CATS.find((c) => c.id === v.cat)?.label ?? 'المناسبات'}`).includes(q),
  );
  const next = bookings.filter((b) => !b.cancelled && stageOf(b) < DONE).sort((a, b) => when(a).localeCompare(when(b)))[0];
  const last = bookings.filter((b) => !b.cancelled && stageOf(b) === DONE).sort((a, b) => when(b).localeCompare(when(a)))[0];
  return (
    <div className={x.page}>
      <header className={x.diaryHead}>
        <h1 className={x.brand}>زينة</h1>
        <p className={x.date}>{gDate(today(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <p className={x.hint}>{hijri(today())}. زيارات في الرياض، نستقبل الحجوزات من 10 ص إلى 7:30 م</p>
      </header>
      {next && (
        <Link to={href('bookings', next.id)} go={() => go('bookings', next.id)} className={x.diaryRow}>
          <DateMargin date={next.date} />
          <Entry service={serviceById.get(next.serviceId) as Service} start={next.time} mins={minsOf(next)} state="ok" note={`موعدك القادم مع ${specById.get(next.specialistId)?.name}`} />
        </Link>
      )}
      <section aria-labelledby="zina-menu">
        <h2 id="zina-menu">الخدمات</h2>
        <label className={x.search}>
          <Icon name="search" />
          <span className={x.sr}>ابحثي عن خدمة</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحثي: سشوار، حناء..." />
        </label>
        <div className={x.tabsRow}>
          {[{ id: 'all' as const, label: 'الكل' }, ...CATS].map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <Blank
            title="لا توجد خدمة بهذا الاسم"
            hint="جرّبي كلمة أقصر أو اعرضي كل الأقسام."
            action={
              <button type="button" className={x.btn} onClick={() => { setQuery(''); setCat('all'); }}>مسح البحث</button>
            }
          />
        ) : (
          <ul className={x.ruled}>
            {list.map((v) => (
              <li key={v.id}>
                <Link to={href('service', v.id)} go={() => go('service', v.id)} className={x.item}>
                  <span className={`${x.strip} ${x[v.cat]}`} aria-hidden="true" />
                  <span className={x.grow}>
                    <strong>{v.name}</strong>
                    <small>{minsText(v.mins)}</small>
                  </span>
                  <b className={x.num}>{sar(v.price)}</b>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="zina-occ">
        <h2 id="zina-occ">المناسبات</h2>
        <ul className={x.ruled}>
          {SERVICES.filter((v) => v.group).map((v) => (
            <li key={v.id}>
              <Link to={href('service', v.id)} go={() => go('service', v.id)} className={x.item}>
                <span className={`${x.strip} ${x[v.cat]}`} aria-hidden="true" />
                <span className={x.grow}>
                  <strong>{v.name}</strong>
                  <small>من <span className={x.num}>{v.group?.min}</span> إلى {peopleText(v.group?.max ?? 0)}</small>
                </span>
                <span className={x.end}>
                  <b className={x.num}>{sar(v.price)}</b>
                  <small>للشخص</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="zina-team">
        <h2 id="zina-team">الأخصائيات</h2>
        <ul className={x.ruled}>
          {SPECIALISTS.map((sp) => {
            const r = ratingOf(sp, bookings);
            return (
              <li key={sp.id}>
                <button type="button" className={x.item} onClick={() => onSpecialist(sp.id)}>
                  <Portrait sp={sp} />
                  <span className={x.grow}>
                    <strong>{sp.name}</strong>
                    <Rating value={r.value} count={r.count} />
                  </span>
                  <Icon name="chevL" size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {last && (
        <p className={x.again}>
          آخر زيارة: {serviceById.get(last.serviceId)?.name} مع {specById.get(last.specialistId)?.name}.{' '}
          <button type="button" className={x.textLink} onClick={() => onRebook(last)}>كرري الحجز</button>
        </p>
      )}
    </div>
  );
}

/* ───────── service ───────── */
function ServicePage({ service, initial, go, href, onContinue }: { service: Service; initial: Draft | null; go: Go; href: Href; onContinue: (c: Choice) => void }) {
  const same = initial?.serviceId === service.id ? initial : null;
  const [addons, setAddons] = useState<string[]>(same?.addons ?? []);
  const [people, setPeople] = useState(same?.people ?? service.group?.min ?? 1);
  const choice: Choice = { serviceId: service.id, addons, people };
  const min = service.group?.min ?? 1;
  const max = service.group?.max ?? 4;
  return (
    <div className={x.page}>
      <Head title={service.name} back="home" go={go} href={href} />
      <p className={x.priceLine}>
        <span className={`${x.strip} ${x[service.cat]}`} aria-hidden="true" />
        <b className={x.num}>{sar(service.price)}</b> للشخص، {minsText(service.mins)}
      </p>
      <p>{service.blurb}</p>
      <section aria-labelledby="zina-inc">
        <h2 id="zina-inc">تشمل الجلسة</h2>
        <ul className={x.includes}>
          {service.includes.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="zina-add">
        <h2 id="zina-add">إضافات اختيارية</h2>
        <ul className={x.addons}>
          {service.addons.map((id) => {
            const a = addonById.get(id);
            if (!a) return null;
            const on = addons.includes(id);
            return (
              <li key={id}>
                <label className={on ? x.on : ''}>
                  <input type="checkbox" checked={on} onChange={() => setAddons((v) => (on ? v.filter((y) => y !== id) : [...v, id]))} />
                  <span>
                    <strong>{a.name}</strong>
                    <small>{minsText(a.mins)} إضافية</small>
                  </span>
                  <b>+ {sar(a.price)}</b>
                </label>
              </li>
            );
          })}
        </ul>
      </section>
      <div className={x.stepper}>
        <span>
          <strong>عدد الأشخاص</strong>
          <small>{service.group ? `الباقة من ${min} إلى ${peopleText(max)}` : `حتى ${max} في الزيارة الواحدة`}</small>
        </span>
        <button type="button" aria-label="إنقاص العدد" disabled={people <= min} onClick={() => setPeople(people - 1)}><Icon name="minus" /></button>
        <output className={x.num} aria-live="polite">{people}</output>
        <button type="button" aria-label="زيادة العدد" disabled={people >= max} onClick={() => setPeople(people + 1)}><Icon name="plus" /></button>
      </div>
      <p className={x.hint}>{FEE_NOTE}. الإلغاء مجاني قبل الموعد.</p>
      <div className={x.dock}>
        <span>
          <strong>{sar(priceOf(choice).sub)}</strong>
          <small>{peopleText(people)}، {minsText(minsOf(choice))}</small>
        </span>
        <button type="button" className={x.primary} onClick={() => onContinue(choice)}>اختاري الموعد</button>
      </div>
    </div>
  );
}

/* ───────── booking form ───────── */
interface BookProps {
  draft: Draft;
  setDraft: (d: Draft) => void;
  contact: Contact;
  setContact: (c: Contact) => void;
  bookings: Booking[];
  go: Go;
  href: Href;
  onConfirm: (d: Draft & { time: number }) => void;
  onSpecialist: (id: string) => void;
}

function Book({ draft, setDraft, contact, setContact, bookings, go, href, onConfirm, onSpecialist }: BookProps) {
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const service = serviceById.get(draft.serviceId) as Service;
  const team = SPECIALISTS.filter((p) => p.skills.includes(service.cat));
  const days = Array.from({ length: 12 }, (_, i) => addDays(today(), i));
  const free = SLOTS.filter((t) => !isTaken(draft.specialistId, draft.date, t, minsOf(draft), bookings, draft.editing));
  const time = draft.time !== null && free.includes(draft.time) ? draft.time : null;
  // points already held by the booking being edited stay spendable
  const balance = pointsOf(bookings.filter((b) => b.id !== draft.editing)).balance;
  const reward = draft.reward <= balance ? draft.reward : 0;
  const errors = {
    time: time === null ? 'اختاري وقتاً للجلسة.' : '',
    name: contact.name.trim().length < 2 ? 'اكتبي اسمك.' : '',
    phone: /^05\d{8}$/.test(normPhone(contact.phone)) ? '' : 'رقم الجوال 10 أرقام ويبدأ بـ 05.',
    district: contact.district.trim().length < 3 ? 'اكتبي المدينة والحي.' : '',
  };
  const show = (k: keyof typeof errors) => (tried && errors[k] ? <em className={x.error} role="alert">{errors[k]}</em> : null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (time === null || Object.values(errors).some(Boolean)) return;
    run(() => onConfirm({ ...draft, time, reward }), 900);
  };
  const field = (key: keyof Contact, label: string, placeholder: string, mode?: 'tel') => (
    <label className={x.field}>
      <span>{label}</span>
      <input
        value={contact[key]}
        placeholder={placeholder}
        inputMode={mode}
        aria-invalid={tried && key !== 'details' && !!errors[key]}
        onChange={(e) => setContact({ ...contact, [key]: e.target.value })}
        onBlur={mode === 'tel' ? () => setContact({ ...contact, phone: normPhone(contact.phone) }) : undefined}
      />
      {key !== 'details' && show(key)}
    </label>
  );
  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <Head title={draft.editing ? 'تغيير الموعد' : 'تحديد الموعد'} back="home" go={go} href={href} />
      <div className={x.picked}>
        <span className={`${x.strip} ${x[service.cat]}`} aria-hidden="true" />
        <span>
          <strong>{service.name}</strong>
          <small>{peopleText(draft.people)}، {minsText(minsOf(draft))}</small>
        </span>
        <Link to={href('service', service.id)} go={() => go('service', service.id)} className={x.textLink}>تعديل</Link>
      </div>
      <fieldset className={x.set}>
        <legend>الأخصائية</legend>
        <ul className={x.choose}>
          {team.map((sp) => {
            const r = ratingOf(sp, bookings);
            const on = draft.specialistId === sp.id;
            return (
              <li key={sp.id} className={on ? x.on : ''}>
                <label>
                  <input type="radio" name="zina-spec" checked={on} onChange={() => setDraft({ ...draft, specialistId: sp.id, time: null })} />
                  <Portrait sp={sp} />
                  <span>
                    <strong>{sp.name}</strong>
                    <Rating value={r.value} count={r.count} />
                  </span>
                </label>
                <button type="button" className={x.textLink} onClick={() => onSpecialist(sp.id)} aria-label={`نبذة عن ${sp.name}`}>نبذة</button>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <fieldset className={x.set}>
        <legend>اليوم</legend>
        <div className={x.days}>
          {days.map((d) => (
            <button key={d} type="button" aria-pressed={draft.date === d} onClick={() => setDraft({ ...draft, date: d, time: null })}>
              <small>{gDate(d, { weekday: 'short' })}</small>
              <strong className={x.num}>{Number(d.slice(8))}</strong>
              <small>{gDate(d, { month: 'short' })}</small>
            </button>
          ))}
        </div>
        <p className={x.hint}>
          {gDate(draft.date, { weekday: 'long', day: 'numeric', month: 'long' })}، الموافق {hijri(draft.date)}
        </p>
      </fieldset>
      <fieldset className={x.set}>
        <legend>الوقت</legend>
        {free.length === 0 ? (
          <Blank title="لا توجد أوقات متاحة في هذا اليوم" hint="اختاري يوماً آخر أو أخصائية أخرى." />
        ) : (
          <ul className={x.sheet}>
            {SLOTS.map((t) => {
              const off = !free.includes(t);
              return (
                <li key={t}>
                  <button type="button" disabled={off} aria-pressed={time === t} onClick={() => setDraft({ ...draft, time: t })}>
                    <span className={x.margin}>{timeLabel(t)}</span>
                    {time === t ? (
                      <Entry service={service} start={t} mins={minsOf(draft)} state="draft" note="بانتظار تأكيدك" />
                    ) : (
                      <span className={x.line}>{off ? (t + minsOf(draft) > CLOSE ? 'لا يتسع قبل الإغلاق' : 'محجوز') : 'متاح'}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className={x.hint}>مدة الزيارة {minsText(minsOf(draft))}، وآخر جلسة تنتهي {timeLabel(CLOSE)}.</p>
        {show('time')}
      </fieldset>
      <fieldset className={x.set}>
        <legend>عنوان الزيارة</legend>
        {field('name', 'الاسم', 'مثال: سارة العنزي')}
        {field('phone', 'رقم الجوال', '05XXXXXXXX', 'tel')}
        {field('district', 'المدينة والحي', 'مثال: الرياض، حي الياسمين')}
        {field('details', 'تفاصيل للوصول (اختياري)', 'رقم المنزل أو الدور')}
      </fieldset>
      <fieldset className={x.set}>
        <legend>استخدمي نقاطك</legend>
        <p className={x.hint}>رصيدك <span className={x.num}>{balance}</span> نقطة.</p>
        <div className={x.rewardPick}>
          {[{ cost: 0, off: 0 }, ...REWARDS].map((r) => (
            <label key={r.cost} className={reward === r.cost ? x.on : ''}>
              <input type="radio" name="zina-reward" checked={reward === r.cost} disabled={r.cost > balance} onChange={() => setDraft({ ...draft, reward: r.cost })} />
              {r.cost ? `خصم ${sar(r.off)} مقابل ${r.cost} نقطة` : 'بدون خصم'}
              {r.cost > balance && <small>الرصيد لا يكفي</small>}
            </label>
          ))}
        </div>
      </fieldset>
      <Money choice={draft} reward={reward} />
      <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending}>
        {pending ? 'نؤكد الحجز...' : draft.editing ? 'حفظ الموعد الجديد' : 'تأكيد الحجز'}
      </button>
    </form>
  );
}

/* ───────── bookings ───────── */
function BookingList({ bookings, go, href, onRebook }: { bookings: Booking[]; go: Go; href: Href; onRebook: (b: Booking) => void }) {
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const list = bookings
    .filter((b) => (b.cancelled || stageOf(b) === DONE) === (tab === 'past'))
    .sort((a, b) => (tab === 'next' ? when(a).localeCompare(when(b)) : when(b).localeCompare(when(a))));
  return (
    <div className={x.page}>
      <header className={x.head}><h1>حجوزاتي</h1></header>
      <div className={x.tabsRow}>
        <button type="button" aria-pressed={tab === 'next'} onClick={() => setTab('next')}>القادمة</button>
        <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>السابقة</button>
      </div>
      {list.length === 0 ? (
        <Blank
          title={tab === 'next' ? 'لا توجد مواعيد قادمة' : 'لا توجد جلسات سابقة'}
          hint="اختاري خدمة من القائمة وحددي الوقت المناسب."
          action={
            <Link to={href('home')} go={() => go('home')} className={x.primary}>تصفحي الخدمات</Link>
          }
        />
      ) : (
        <ul className={x.ruled}>
          {list.map((b) => (
            <li key={b.id}>
              <Link to={href('bookings', b.id)} go={() => go('bookings', b.id)} className={x.diaryRow}>
                <DateMargin date={b.date} />
                <Entry
                  service={serviceById.get(b.serviceId) as Service}
                  start={b.time}
                  mins={minsOf(b)}
                  state={b.cancelled ? 'off' : 'ok'}
                  note={`${specById.get(b.specialistId)?.name}، ${b.cancelled ? 'ملغى' : STAGES[stageOf(b)]}`}
                />
              </Link>
              <div className={x.rowFoot}>
                <b className={x.num}>{sar(priceOf(b, b.reward).total)}</b>
                {tab === 'past' && (
                  <button type="button" className={x.textLink} onClick={() => onRebook(b)}>كرري الحجز</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface DetailProps {
  booking: Booking;
  go: Go;
  href: Href;
  notify: Notify;
  onUndoCancel?: () => void;
  onRate: (id: string, stars: number) => void;
  onCancel: (id: string) => void;
  onReschedule: (b: Booking) => void;
  onRebook: (b: Booking) => void;
}

function BookingDetail({ booking: b, go, href, notify, onUndoCancel, onRate, onCancel, onReschedule, onRebook }: DetailProps) {
  const service = serviceById.get(b.serviceId) as Service;
  const sp = specById.get(b.specialistId) as Specialist;
  const stage = stageOf(b);
  const done = stage === DONE;
  const copy = () => {
    const failed = () => notify('تعذر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(shareText(b)).then(() => notify('نسخنا تفاصيل الحجز'), failed);
  };
  return (
    <div className={x.page}>
      <Head title={`حجز ${b.id}`} back="bookings" go={go} href={href} />
      <div className={x.diaryRow}>
        <DateMargin date={b.date} />
        <Entry service={service} start={b.time} mins={minsOf(b)} state={b.cancelled ? 'off' : 'ok'} note={b.cancelled ? 'ملغى' : sp.name} />
      </div>
      {b.cancelled ? (
        <div className={x.banner}>
          <Icon name="x" />
          <span>هذا الحجز ملغى، ولم تُحتسب عليه أي رسوم.</span>
          {onUndoCancel && (
            <button type="button" className={x.btn} onClick={onUndoCancel}>تراجع</button>
          )}
        </div>
      ) : (
        <section className={x.tracker} aria-labelledby="zina-stage">
          <h2 id="zina-stage">{STAGES[stage]}</h2>
          <ol>
            {STAGES.map((label, i) => (
              <li key={label} className={i <= stage ? x.reached : ''} aria-current={i === stage ? 'step' : undefined}>
                <span className={x.tick} aria-hidden="true">{i <= stage && <Icon name="check" size={14} />}</span>
                <span>{label}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {done && !b.cancelled && (
        <section className={x.rate} aria-labelledby="zina-rate">
          <h2 id="zina-rate">{b.rating ? 'تقييمك للجلسة' : 'كيف كانت الجلسة؟'}</h2>
          <div>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-pressed={b.rating === n} className={n <= b.rating ? x.starOn : ''} aria-label={`${n} من 5`} onClick={() => onRate(b.id, n)}>
                <Icon name="star" size={24} />
              </button>
            ))}
          </div>
          <p className={x.hint}>
            {b.rating ? `اخترتِ ${b.rating} من 5.` : 'تقييمك يظهر ضمن تقييم الأخصائية.'} أضيفت <span className={x.num}>{priceOf(b, b.reward).total}</span> نقطة إلى رصيدك.
          </p>
        </section>
      )}
      <dl className={x.facts}>
        <div><dt>الخدمة</dt><dd>{service.name}، {peopleText(b.people)}</dd></div>
        {b.addons.length > 0 && (
          <div><dt>الإضافات</dt><dd>{b.addons.map((id) => addonById.get(id)?.name).join('، ')}</dd></div>
        )}
        <div><dt>الأخصائية</dt><dd>{sp.name}</dd></div>
        <div><dt>الموعد</dt><dd>{gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(b.time)}</dd></div>
        <div><dt>المدة</dt><dd>{minsText(minsOf(b))}</dd></div>
        <div><dt>العنوان</dt><dd>{b.address}</dd></div>
      </dl>
      <Money choice={b} reward={b.reward} />
      {!b.cancelled && !done && (
        <div className={x.share}>
          <button type="button" className={x.btn} onClick={copy}>نسخ للواتساب</button>
          <a className={x.btn} href={`https://wa.me/?text=${encodeURIComponent(shareText(b))}`} target="_blank" rel="noreferrer">إرسال</a>
          <button type="button" className={x.btn} onClick={() => downloadIcs(b)}><Icon name="calendar" size={16} /> أضيفي للتقويم</button>
        </div>
      )}
      <div className={x.actions}>
        {!b.cancelled && stage < 2 && (
          <>
            <button type="button" className={x.btn} onClick={() => onReschedule(b)}><Icon name="edit" size={16} /> تغيير الموعد</button>
            <button type="button" className={x.dangerBtn} onClick={() => onCancel(b.id)}>إلغاء الحجز</button>
          </>
        )}
        {(done || b.cancelled) && (
          <button type="button" className={x.primary} onClick={() => onRebook(b)}><Icon name="refresh" size={16} /> كرري الحجز</button>
        )}
      </div>
    </div>
  );
}

/* ───────── points ───────── */
function Points({ bookings, go, href }: { bookings: Booking[]; go: Go; href: Href }) {
  const p = pointsOf(bookings);
  const level = [...LEVELS].reverse().find((l) => p.earned >= l.at) ?? LEVELS[0];
  const next = LEVELS.find((l) => l.at > p.earned);
  const history = bookings
    .filter((b) => !b.cancelled && (stageOf(b) === DONE || b.reward > 0))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className={x.page}>
      <header className={x.head}><h1>نقاطي</h1></header>
      <div className={x.wallet}>
        <p>
          <strong className={x.num}>{p.balance}</strong> نقطة متاحة
        </p>
        <p>مستواك {level.name}. {next ? `تبقى ${pointsText(next.at - p.earned)} لمستوى ${next.name}.` : 'أنتِ في أعلى مستوى.'}</p>
      </div>
      <p className={x.hint}>كل ريال تدفعينه في جلسة مكتملة يمنحك نقطة واحدة.</p>
      <section aria-labelledby="zina-rewards">
        <h2 id="zina-rewards">المكافآت</h2>
        <ul className={x.ruled}>
          {REWARDS.map((r) => (
            <li key={r.cost} className={x.item}>
              <span className={x.grow}>
                <strong>خصم {sar(r.off)}</strong>
                <small>{p.balance >= r.cost ? 'جاهزة للاستخدام عند الحجز' : `تنقصك ${pointsText(r.cost - p.balance)}`}</small>
              </span>
              <b className={x.num}>{r.cost} نقطة</b>
            </li>
          ))}
        </ul>
        <Link to={href('home')} go={() => go('home')} className={`${x.primary} ${x.wide}`}>احجزي واستخدمي نقاطك</Link>
      </section>
      <section aria-labelledby="zina-log">
        <h2 id="zina-log">سجل النقاط</h2>
        {history.length === 0 ? (
          <Blank title="لا توجد حركات بعد" hint="تظهر نقاطك هنا بعد أول جلسة مكتملة." />
        ) : (
          <div className={x.tableWrap}>
            <table className={x.log}>
              <thead>
                <tr><th scope="col">التاريخ</th><th scope="col">الخدمة</th><th scope="col">مكتسبة</th><th scope="col">مستخدمة</th></tr>
              </thead>
              <tbody>
                {history.map((b) => (
                  <tr key={b.id}>
                    <td>{gDate(b.date, { day: 'numeric', month: 'short' })}</td>
                    <td>{serviceById.get(b.serviceId)?.name}</td>
                    <td className={x.num}>{stageOf(b) === DONE ? priceOf(b, b.reward).total : ''}</td>
                    <td className={x.num}>{b.reward > 0 ? b.reward : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { home: 'الخدمات', service: 'تفاصيل الخدمة', book: 'تحديد الموعد', bookings: 'حجوزاتي', points: 'نقاطي' };

export default function Zina() {
  const { page, param, go, href } = useRoute('zina', PAGES, PAGES[0]);
  const [bookings, setBookings] = usePersisted<Booking[]>('zina:bookings2', seedBookings);
  const [draft, setDraft] = usePersisted<Draft | null>('zina:draft', null);
  const [contact, setContact] = usePersisted<Contact>('zina:contact', EMPTY_CONTACT);
  const [toast, notify]: readonly [ReturnType<typeof useToast>[0], Notify] = useToast();
  const [viewing, setViewing] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState<string | null>(null);
  useTitle(`${TITLES[page]} | زينة`);
  // leaving the booking flow abandons a reschedule, so the next booking never overwrites the old one
  useEffect(() => {
    if (page !== 'book' && page !== 'service') setDraft((d) => (d?.editing ? { ...d, editing: undefined, reward: 0 } : d));
  }, [page, setDraft]);
  const teamFor = (serviceId: string, preferred?: string) => {
    const cat = serviceById.get(serviceId)?.cat ?? 'hair';
    const team = SPECIALISTS.filter((p) => p.skills.includes(cat));
    return team.find((p) => p.id === preferred)?.id ?? team[0].id;
  };
  const startDraft = (c: Choice, extra: Partial<Draft> = {}) => {
    const keep = draft?.serviceId === c.serviceId ? draft : null;
    setDraft({
      serviceId: c.serviceId,
      addons: c.addons,
      people: c.people,
      specialistId: teamFor(c.serviceId, keep?.specialistId),
      date: keep && keep.date >= today() ? keep.date : addDays(today(), 1),
      time: keep?.time ?? null,
      reward: keep?.reward ?? 0,
      editing: keep?.editing,
      ...extra,
    });
    go('book');
  };
  const rebook = (b: Booking) =>
    startDraft(b, { specialistId: teamFor(b.serviceId, b.specialistId), date: addDays(today(), 1), time: null, reward: 0, editing: undefined });
  const reschedule = (b: Booking) => startDraft(b, { specialistId: b.specialistId, date: b.date < today() ? today() : b.date, time: b.time, reward: b.reward, editing: b.id });
  const confirm = (d: Draft & { time: number }) => {
    const { editing, ...rest } = d;
    let id = editing ?? '';
    while (!id || (!editing && bookings.some((b) => b.id === id))) id = `ZN-${1000 + Math.floor(Math.random() * 9000)}`;
    const address = [contact.district, contact.details].map((v) => v.trim()).filter(Boolean).join('، ');
    const booking: Booking = { ...rest, id, address, cancelled: false, rating: 0 };
    setBookings((list) => (editing ? list.map((b) => (b.id === editing ? booking : b)) : [booking, ...list]));
    setDraft(null);
    notify(editing ? 'تم حفظ الموعد الجديد' : 'تم تأكيد الحجز');
    go('bookings', id);
  };
  const rate = (id: string, stars: number) => {
    setBookings((list) => list.map((b) => (b.id === id ? { ...b, rating: stars } : b)));
    notify('شكراً، تم حفظ تقييمك');
  };
  /* drop the starting bookings; a draft must not keep points or a reschedule that came from them */
  useStartBlank(() => {
    const own = bookings.filter((b) => !b.seed);
    setBookings(own);
    setDraft((d) => (d && !own.some((b) => b.id === d.editing) ? { ...d, editing: undefined, reward: 0 } : d));
    setCancelled(null);
    setCancelling(null);
    setViewing(null);
  });
  const undoCancel = (b: Booking) => {
    if (b.reward > pointsOf(bookings).balance || bookings.some((o) => o.id !== b.id && !o.cancelled && o.specialistId === b.specialistId && o.date === b.date && o.time < b.time + minsOf(b) && b.time < o.time + minsOf(o))) {
      notify('لم يعد الموعد متاحاً، كرري الحجز بوقت آخر', 'err');
      return;
    }
    setBookings((list) => list.map((o) => (o.id === b.id ? { ...o, cancelled: false } : o)));
    setCancelled(null);
    notify('رجع حجزك كما كان');
  };
  const missing = (title: string, back: Page, label: string, { head = title, hint = 'ربما تغيّر الرابط أو أعيدت البيانات.' } = {}) => (
    <div className={x.page}>
      <header className={x.head}><h1>{head}</h1></header>
      <Blank
        title={title}
        hint={hint}
        action={
          <Link to={href(back)} go={() => go(back)} className={x.primary}>{label}</Link>
        }
      />
    </div>
  );
  let view;
  if (page === 'service') {
    const service = serviceById.get(param);
    view = service ? (
      <ServicePage key={service.id} service={service} initial={draft} go={go} href={href} onContinue={(c) => startDraft(c)} />
    ) : (
      missing('الخدمة غير موجودة', 'home', 'العودة إلى الخدمات')
    );
  } else if (page === 'book') {
    view =
      draft && serviceById.has(draft.serviceId) && (!draft.editing || bookings.some((b) => b.id === draft.editing && !b.cancelled && stageOf(b) < 2)) ? (
        <Book draft={draft} setDraft={setDraft} contact={contact} setContact={setContact} bookings={bookings} go={go} href={href} onConfirm={confirm} onSpecialist={setViewing} />
      ) : (
        missing('لم تختاري خدمة بعد', 'home', 'اختاري خدمة', { head: TITLES.book, hint: 'اختاري خدمة من القائمة لإكمال الحجز.' })
      );
  } else if (page === 'bookings' && param) {
    const booking = bookings.find((b) => b.id === param);
    view = booking ? (
      <BookingDetail key={booking.id} booking={booking} go={go} href={href} notify={notify} onUndoCancel={cancelled === booking.id ? () => undoCancel(booking) : undefined} onRate={rate} onCancel={setCancelling} onReschedule={reschedule} onRebook={rebook} />
    ) : (
      missing('الحجز غير موجود', 'bookings', 'العودة إلى حجوزاتي')
    );
  } else if (page === 'bookings') {
    view = <BookingList bookings={bookings} go={go} href={href} onRebook={rebook} />;
  } else if (page === 'points') {
    view = <Points bookings={bookings} go={go} href={href} />;
  } else {
    view = <Home bookings={bookings} go={go} href={href} onSpecialist={setViewing} onRebook={rebook} />;
  }
  const viewed = viewing ? specById.get(viewing) : undefined;
  const upcoming = bookings.filter((b) => !b.cancelled && stageOf(b) < DONE).length;
  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>زينة</p>
          <p>زيارات منزلية في الرياض. الدفع بعد الجلسة. الإلغاء مجاني قبل الموعد.</p>
          <p>نستقبل الحجوزات من 10 ص إلى 7:30 م، وآخر جلسة تنتهي {timeLabel(CLOSE)}.</p>
        </div>
      }
      tabs={
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {([['home', 'الخدمات'], ['bookings', 'حجوزاتي'], ['points', 'نقاطي']] as const).map(([id, label]) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={(page === 'service' || page === 'book' ? 'home' : page) === id} className={x.navLink}>
              {label}
              {id === 'bookings' && upcoming > 0 && <span className={x.num}> ({upcoming})</span>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {viewed && (
            <Sheet title={viewed.name} onClose={() => setViewing(null)}>
              <div className={x.profile}>
                <Portrait sp={viewed} big />
                <Rating {...ratingOf(viewed, bookings)} />
                <p>{viewed.about}</p>
                <p className={x.hint}>
                  خبرة {arCount(viewed.years, 'سنة واحدة', 'سنتين', 'سنوات', 'سنة')}. تقدّم: {viewed.skills.map((k) => CATS.find((c) => c.id === k)?.label ?? 'باقات المناسبات').join('، ')}.
                </p>
                <blockquote>
                  <p>{viewed.review.text}</p>
                  <cite>{viewed.review.by} · {gDate(addDays(today(), -viewed.review.daysAgo))}</cite>
                </blockquote>
                {page === 'book' && draft && viewed.skills.includes(serviceById.get(draft.serviceId)?.cat ?? 'hair') ? (
                  <button type="button" className={x.primary} onClick={() => { setDraft({ ...draft, specialistId: viewed.id, time: null }); setViewing(null); }}>احجزي معها</button>
                ) : (
                  <div className={x.bookWith}>
                    <h4>احجزي معها</h4>
                    {SERVICES.filter((v) => viewed.skills.includes(v.cat)).map((v) => (
                      <button key={v.id} type="button" className={x.btn} onClick={() => { setViewing(null); startDraft({ serviceId: v.id, addons: [], people: v.group?.min ?? 1 }, { specialistId: viewed.id }); }}>{v.name}</button>
                    ))}
                  </div>
                )}
              </div>
            </Sheet>
          )}
          {cancelling && (
            <Dialog title="إلغاء الحجز؟" onClose={() => setCancelling(null)}>
              <p>سيتحرر الموعد، وتعود أي نقاط استخدمتِها إلى رصيدك.</p>
              <div className={x.actions}>
                <button type="button" className={x.btn} onClick={() => setCancelling(null)}>إبقاء الحجز</button>
                <button
                  type="button"
                  className={x.dangerBtn}
                  onClick={() => {
                    setBookings((list) => list.map((b) => (b.id === cancelling ? { ...b, cancelled: true } : b)));
                    setCancelled(cancelling);
                    setCancelling(null);
                    notify('تم إلغاء الحجز');
                  }}
                >
                  نعم، ألغيه
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
