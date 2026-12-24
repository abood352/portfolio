import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './jawla.module.css';
import { PhoneStage, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['discover', 'experience', 'book', 'saved', 'trips', 'ticket'] as const;
type Page = (typeof PAGES)[number];

/* ───────── catalog ───────── */
type Scene = 'canyon' | 'oldtown' | 'sea' | 'peak' | 'fog' | 'oasis' | 'table' | 'dunes';
type City = 'riyadh' | 'jeddah' | 'alula' | 'abha' | 'ahsa';
type Cat = 'nature' | 'heritage' | 'adventure' | 'food' | 'sea';

interface Stop {
  at: number;
  title: string;
  text: string;
}
interface Experience {
  id: string;
  title: string;
  city: City;
  cat: Cat;
  scene: Scene;
  price: number;
  child: number | null;
  hours: number;
  rating: number;
  votes: number;
  slots: number[];
  capacity: number;
  /** weekday with no departures (0 = Sunday) */
  off: number;
  meet: string;
  host: string;
  about: string;
  includes: string[];
  excludes: string[];
  stops: Stop[];
}

const CITIES: { id: City; label: string }[] = [
  { id: 'riyadh', label: 'الرياض' },
  { id: 'jeddah', label: 'جدة' },
  { id: 'alula', label: 'العلا' },
  { id: 'abha', label: 'أبها' },
  { id: 'ahsa', label: 'الأحساء' },
];
const CATS: { id: Cat; label: string }[] = [
  { id: 'nature', label: 'طبيعة' },
  { id: 'heritage', label: 'تراث' },
  { id: 'adventure', label: 'مغامرة' },
  { id: 'food', label: 'مذاق' },
  { id: 'sea', label: 'بحر' },
];

const stop = (at: number, title: string, text: string): Stop => ({ at, title, text });

const EXPERIENCES: Experience[] = [
  {
    id: 'stone-valley', title: 'غروب الوادي الحجري', city: 'alula', cat: 'nature', scene: 'canyon', price: 220, child: 120, hours: 3, rating: 4.8, votes: 143, slots: [930, 990], capacity: 12, off: 0,
    meet: 'ساحة الاستقبال عند مدخل الوادي', host: 'المرشدة ريم العنزي', about: 'مشي هادئ بين الصخور الرملية حتى نقطة مرتفعة تطل على الوادي وقت الغروب.',
    includes: ['مرشد محلي', 'ماء وقهوة سعودية وتمر', 'نقل من ساحة الاستقبال'], excludes: ['السفر إلى العلا', 'حذاء المشي'],
    stops: [stop(0, 'اللقاء والتعريف', 'نراجع المسار ونوزع الماء.'), stop(30, 'بين جدران الصخر', 'قراءة أشكال التعرية وأنواع الشجر.'), stop(110, 'جلسة قهوة', 'استراحة على بساط في ظل الجبل.'), stop(150, 'نقطة الغروب', 'وقت حر للتصوير ثم العودة.')],
  },
  {
    id: 'balad-stories', title: 'حكايات الرواشين في البلد', city: 'jeddah', cat: 'heritage', scene: 'oldtown', price: 95, child: 50, hours: 2, rating: 4.9, votes: 231, slots: [540, 1020, 1140], capacity: 15, off: 6,
    meet: 'عند البوابة القديمة من جهة السوق', host: 'الراوي سالم باعشن', about: 'جولة مشي بين البيوت ذات الشرفات الخشبية وأزقة السوق مع قصص سكانها.',
    includes: ['راوٍ محلي', 'عصير تمر هندي', 'دخول بيت تراثي'], excludes: ['المشتريات من السوق', 'المواصلات'],
    stops: [stop(0, 'البوابة', 'لمحة عن نشأة الحي.'), stop(25, 'سوق العطارين', 'روائح الهيل والبخور.'), stop(65, 'بيت الرواشين', 'صعود إلى السطح وشرح البناء بالحجر البحري.'), stop(105, 'المقهى الأخير', 'مشروب بارد وأسئلة مفتوحة.')],
  },
  {
    id: 'reef-boat', title: 'يوم قارب وسباحة فوق الشعاب', city: 'jeddah', cat: 'sea', scene: 'sea', price: 345, child: 215, hours: 6, rating: 4.6, votes: 57, slots: [450], capacity: 10, off: 2,
    meet: 'رصيف القوارب، البوابة 3', host: 'القبطان ماجد الحربي', about: 'إبحار إلى بقعة ضحلة صافية مع أدوات السباحة السطحية وغداء على ظهر القارب.',
    includes: ['قارب وقبطان', 'قناع وزعانف وسترة', 'غداء سمك وأرز'], excludes: ['المنشفة وواقي الشمس', 'التصوير تحت الماء'],
    stops: [stop(0, 'الإبحار', 'تعليمات السلامة وتوزيع السترات.'), stop(75, 'السباحة الأولى', 'فوق الشعاب القريبة من السطح.'), stop(210, 'غداء على القارب', 'سمك مشوي وسلطة.'), stop(330, 'طريق العودة', 'استرخاء على السطح.')],
  },
  {
    id: 'edge-hike', title: 'مشي حافة الجبل', city: 'riyadh', cat: 'adventure', scene: 'peak', price: 185, child: null, hours: 5, rating: 4.7, votes: 118, slots: [360, 870], capacity: 14, off: 1,
    meet: 'موقف محطة الوقود على الطريق الغربي', host: 'قائد المسار تركي الدوسري', about: 'مسار متوسط الصعوبة ينتهي بإطلالة واسعة من حافة الهضبة. للبالغين فقط.',
    includes: ['قائد مسار مسعف', 'سيارة دفع رباعي', 'وجبة خفيفة وماء'], excludes: ['حذاء وعصا المشي', 'الوصول إلى نقطة التجمع'],
    stops: [stop(0, 'التجمع', 'فحص الأحذية وكمية الماء.'), stop(60, 'بداية الصعود', 'إيقاع هادئ مع وقفتين.'), stop(170, 'الحافة', 'إفطار أو عصرية مع الإطلالة.'), stop(270, 'النزول', 'العودة إلى السيارات.')],
  },
  {
    id: 'mist-roses', title: 'ممشى الضباب ومزارع الورد', city: 'abha', cat: 'nature', scene: 'fog', price: 160, child: 90, hours: 4, rating: 4.5, votes: 34, slots: [480, 960], capacity: 12, off: 3,
    meet: 'مدخل المنتزه الشمالي', host: 'المزارع يحيى عسيري', about: 'صباح بين المدرجات الزراعية: قطف الورد ثم فطور جنوبي بإطلالة على الضباب.',
    includes: ['زيارة المزرعة', 'فطور جنوبي', 'باقة ورد صغيرة'], excludes: ['المعطف', 'المواصلات'],
    stops: [stop(0, 'الممشى', 'بين أشجار العرعر.'), stop(60, 'المدرجات', 'كيف تسقى المزارع الجبلية.'), stop(130, 'قطف الورد', 'مع أصحاب المزرعة.'), stop(180, 'المائدة', 'عريكة وسمن وعسل.')],
  },
  {
    id: 'palm-springs', title: 'بين النخيل والعيون', city: 'ahsa', cat: 'heritage', scene: 'oasis', price: 130, child: 70, hours: 3, rating: 0, votes: 0, slots: [510, 930], capacity: 16, off: 5,
    meet: 'بوابة مزرعة الواحة', host: 'المرشد حسين البوعلي', about: 'عربة هادئة بين قنوات الماء، وتعرف على أصناف التمر ومشاهدة صناعة الخوص.',
    includes: ['عربة المزرعة', 'تذوق التمور', 'ورشة خوص قصيرة'], excludes: ['شراء المنتجات', 'الغداء'],
    stops: [stop(0, 'الاستقبال', 'قهوة تحت العريش.'), stop(30, 'قنوات الماء', 'جولة بالعربة بين الأحواض.'), stop(90, 'أصناف التمر', 'تذوق ومقارنة.'), stop(135, 'ورشة الخوص', 'تصنع سلة صغيرة تأخذها معك.')],
  },
  {
    id: 'najdi-table', title: 'مائدة نجدية مع أهل البيت', city: 'riyadh', cat: 'food', scene: 'table', price: 150, child: 80, hours: 3, rating: 4.3, votes: 76, slots: [780, 1170], capacity: 8, off: 0,
    meet: 'بيت الضيافة، يصلك الموقع بعد الحجز', host: 'المضيفة أم فهد', about: 'تطبخ مع العائلة المضيفة ثم تجلسون معاً على المائدة.',
    includes: ['المكونات كلها', 'وصفات مطبوعة', 'ضيافة القهوة'], excludes: ['المواصلات', 'طلبات النظام الغذائي الخاص دون إشعار مسبق'],
    stops: [stop(0, 'الترحيب', 'قهوة وتعريف بأطباق اليوم.'), stop(30, 'في المطبخ', 'عجن المرقوق وتجهيز المرق.'), stop(105, 'المائدة', 'وجبة كاملة على السفرة.'), stop(160, 'الحلا والشاي', 'كليجا وشاي بالنعناع.')],
  },
  {
    id: 'dune-night', title: 'ليلة بين الكثبان', city: 'riyadh', cat: 'adventure', scene: 'dunes', price: 395, child: 235, hours: 7, rating: 4.4, votes: 89, slots: [960], capacity: 20, off: 1,
    meet: 'نقطة التجمع عند مدخل الطريق البري', host: 'مخيم رمال نجد الأخضر', about: 'قيادة على الرمل، عشاء حول النار، ورصد للنجوم بعيداً عن أضواء المدينة.',
    includes: ['سائق رمال', 'عشاء مشويات', 'تلسكوب ومرشد فلكي'], excludes: ['المبيت', 'الدبابات الرملية'],
    stops: [stop(0, 'الانطلاق', 'توزيع على السيارات.'), stop(60, 'قمة الكثيب', 'تزلج على الرمل وغروب.'), stop(180, 'العشاء', 'حول النار مع الشاي.'), stop(300, 'سماء الليل', 'رصد الكواكب والمجموعات النجمية.')],
  },
];

const byId = new Map(EXPERIENCES.map((e) => [e.id, e]));
const cityName = (id: City) => CITIES.find((c) => c.id === id)!.label;
const catName = (id: Cat) => CATS.find((c) => c.id === id)!.label;
const hoursLabel = (n: number) => arCount(n, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة');

/* ───────── user data ───────── */
interface Booking {
  no: string;
  exp: string;
  date: string;
  slot: number;
  adults: number;
  kids: number;
  total: number;
  name: string;
  phone: string;
  cancelled: boolean;
}
interface Review {
  booking: string;
  exp: string;
  name: string;
  stars: number;
  text: string;
  date: string;
}

const weekday = (iso: string) => new Date(`${iso}T00:00:00`).getDay();

/** a date `offset` days from today, moved further out if it lands on the experience's day off */
function seedDate(offset: number, exp: string) {
  let d = addDays(todayIso(), offset);
  while (weekday(d) === byId.get(exp)!.off) d = addDays(d, offset < 0 ? -1 : 1);
  return d;
}

const GUEST = { name: 'نورة القحطاني', phone: '0554827193' };

const seedBookings = (): Booking[] => [
  { no: 'JW-48317', exp: 'najdi-table', date: seedDate(4, 'najdi-table'), slot: 1170, adults: 2, kids: 0, total: 300, ...GUEST, cancelled: false },
  { no: 'JW-46092', exp: 'balad-stories', date: seedDate(-6, 'balad-stories'), slot: 1020, adults: 2, kids: 1, total: 240, ...GUEST, cancelled: false },
  { no: 'JW-47155', exp: 'reef-boat', date: seedDate(-19, 'reef-boat'), slot: 450, adults: 1, kids: 0, total: 345, ...GUEST, cancelled: true },
];

const seedReviews = (): Review[] => [
  { booking: 'seed-1', exp: 'balad-stories', name: 'عبدالله الشهري', stars: 4, text: 'تأخر الانطلاق ربع ساعة، لكن سالم عوّضنا ببيت زيادة.', date: seedDate(-9, 'balad-stories') },
  { booking: 'seed-2', exp: 'stone-valley', name: 'هيا م.', stars: 5, text: 'خذوا جاكيت، برد بعد المغرب', date: seedDate(-12, 'stone-valley') },
  { booking: 'seed-3', exp: 'najdi-table', name: 'أبو راكان', stars: 3, text: 'الموقف بعيد عن البيت، والأكل ممتاز', date: seedDate(-3, 'najdi-table') },
];

/** catalog score merged with the reviews written on this device */
function scoreOf(e: Experience, reviews: Review[]) {
  const own = reviews.filter((r) => r.exp === e.id && !r.booking.startsWith('seed'));
  const votes = e.votes + own.length;
  const rating = votes ? (e.rating * e.votes + own.reduce((a, r) => a + r.stars, 0)) / votes : 0;
  return { votes, rating };
}

/** Arabic-Indic and Persian digits to Latin */
const latinDigits = (v: string) => v.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 0xf));

/** folds the letter variants people type interchangeably */
const fold = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

function newBookingNo(bookings: Booking[]) {
  let no = '';
  do no = `JW-${48400 + Math.floor(Math.random() * 1500)}`;
  while (bookings.some((b) => b.no === no));
  return no;
}

const hash = (text: string) => [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

/** remaining seats: a stable pseudo-random occupancy minus this visitor's own bookings */
function seatsLeft(e: Experience, date: string, slot: number, bookings: Booking[]) {
  if (weekday(date) === e.off) return 0;
  const taken = hash(`${e.id}${date}${slot}`) % (e.capacity + 3);
  const mine = bookings.filter((b) => !b.cancelled && b.exp === e.id && b.date === date && b.slot === slot).reduce((a, b) => a + b.adults + b.kids, 0);
  return Math.max(0, e.capacity - taken - mine);
}

const seatsWord = (n: number) => (n === 0 ? 'مكتمل' : arCount(n, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعداً'));

/* ───────── art ───────── */
const SKY: Record<Scene, string> = {
  canyon: '#f6b58f',
  oldtown: '#a9d4d6',
  sea: '#9fd3e6',
  peak: '#f4a88a',
  fog: '#b9d3d8',
  oasis: '#bfe0d2',
  table: '#f3c9a8',
  dunes: '#264653',
};

function SceneShapes({ scene }: { scene: Scene }) {
  switch (scene) {
    case 'canyon':
      return (
        <>
          <circle cx="165" cy="78" r="26" fill="#e76f51" />
          <path d="M0 150V62l22-12 16 8 12-20 24 4 10 46 16 14v48z" fill="#b5573c" />
          <path d="M320 150V44l-30-10-14 14-22-4-12 52-22 20-6 34z" fill="#8f3f30" />
          <path d="M0 150v-30l70-14 74 20 92-16 84 18v22z" fill="#d98a5b" />
        </>
      );
    case 'oldtown':
      return (
        <>
          <rect x="24" y="40" width="80" height="110" fill="#f4e6cf" />
          <rect x="112" y="24" width="92" height="126" fill="#fbf3e2" />
          <rect x="214" y="52" width="86" height="98" fill="#ecd7b8" />
          {[36, 68].map((a) => [56, 96].map((b) => <rect key={`${a}-${b}`} x={a} y={b} width="22" height="28" rx="3" fill="#2a6f6b" />))}
          {[124, 166].map((a) => [38, 78].map((b) => <path key={`${a}-${b}`} d={`M${a} ${b + 32}V${b + 8}q13-14 26 0v24z`} fill="#8a5a3b" />))}
          {[228, 264].map((a) => <rect key={a} x={a} y="68" width="22" height="34" fill="#e76f51" />)}
          <path d="M0 138h320v12H0z" fill="#264653" />
        </>
      );
    case 'sea':
      return (
        <>
          <circle cx="62" cy="38" r="18" fill="#ffd27a" />
          <path d="M0 82q40-10 80 0t80 0 80 0 80 0v68H0z" fill="#2a8c96" />
          <path d="M0 112q40-10 80 0t80 0 80 0 80 0v38H0z" fill="#264653" />
          <path d="M150 86h88l-14 18h-60z" fill="#e76f51" />
          <path d="M192 34v50h-34z" fill="#fff" />
          <path d="M197 46v38h28z" fill="#f4e6cf" />
        </>
      );
    case 'peak':
      return (
        <>
          <circle cx="250" cy="46" r="22" fill="#fff3d6" />
          <path d="M0 150v-52l60-42h58l14 20 30 74z" fill="#9a4a3a" />
          <path d="M96 150l60-70 40 10 50-36 74 40v56z" fill="#c46a4a" />
          <path d="M0 150v-20l90-8 120 18 110-20v30z" fill="#264653" />
          <circle cx="84" cy="44" r="5" fill="#264653" />
          <path d="M80 56l4-7 5 7-2 1z" fill="#264653" />
        </>
      );
    case 'fog':
      return (
        <>
          <path d="M0 150V80l74-48 66 52 60-40 120 62v44z" fill="#4f7f6c" />
          <path d="M20 66h120M150 86h150" stroke="#fff" strokeWidth="11" strokeLinecap="round" opacity=".75" />
          <path d="M0 114q80-22 170 0t150-6v42H0z" fill="#2f5d50" />
          {[36, 74, 116, 190, 232, 278].map((a, i) => (
            <circle key={a} cx={a} cy={128 + (i % 2) * 9} r="6" fill="#e76f51" />
          ))}
        </>
      );
    case 'oasis':
      return (
        <>
          <path d="M0 104h320v46H0z" fill="#d9b872" />
          <ellipse cx="180" cy="128" rx="110" ry="14" fill="#2a8c96" />
          {[50, 108, 268].map((a, i) => (
            <g key={a} transform={`translate(${a} ${i === 1 ? 34 : 52})`}>
              <path d="M-3 0h6l4 70h-10z" fill="#7a5236" />
              <path d="M0 0q-24-18-40 4 22-8 40-4q-10-30-34-22 24 2 34 22q10-30 34-22-24 2-34 22q24-18 40 4-22-8-40-4z" fill="#2f6b4a" />
              <circle cy="5" r="5" fill="#e76f51" />
            </g>
          ))}
        </>
      );
    case 'table':
      return (
        <>
          <path d="M0 96h320v54H0z" fill="#264653" />
          <ellipse cx="160" cy="108" rx="96" ry="26" fill="#fff" />
          <ellipse cx="160" cy="104" rx="70" ry="17" fill="#e9b35f" />
          {[134, 160, 186].map((a) => <circle key={a} cx={a} cy="101" r="8" fill="#b5573c" />)}
          <path d="M42 112l8-34h14l20-12-4 16-12 6 6 24z" fill="#e76f51" />
          {[250, 280].map((a) => <path key={a} d={`M${a} 100h20l-3 20h-14z`} fill="#f4e6cf" />)}
          <path d="M146 72q-10-12 0-24M170 74q10-14 0-28" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      );
    case 'dunes':
      return (
        <>
          {[[30, 22], [78, 48], [132, 18], [188, 40], [232, 20], [296, 52], [268, 74], [112, 66]].map(([a, b]) => (
            <circle key={`${a}-${b}`} cx={a} cy={b} r="1.8" fill="#fff" />
          ))}
          <path d="M248 24a18 18 0 1 0 16 28 15 15 0 0 1-16-28z" fill="#fde3c4" />
          <path d="M0 150v-52q70-42 160 0t160-20v72z" fill="#c9764f" />
          <path d="M0 150v-20q110-40 210-2t110-4v26z" fill="#8f4a36" />
          <path d="M70 116l18-26 18 26z" fill="#f4e6cf" />
          <circle cx="126" cy="114" r="6" fill="#ffb347" />
        </>
      );
  }
}

function Art({ exp }: { exp: Experience }) {
  return (
    <svg className={x.art} viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`رسم لمشهد: ${exp.title}`}>
      <rect width="320" height="150" fill={SKY[exp.scene]} />
      <SceneShapes scene={exp.scene} />
    </svg>
  );
}

/* ───────── shared pieces ───────── */
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function Heart({ on, title, toggle }: { on: boolean; title: string; toggle: () => void }) {
  return (
    <button type="button" className={x.heart} aria-pressed={on} aria-label={`${on ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}: ${title}`} onClick={toggle}>
      <Icon name="heart" size={20} />
    </button>
  );
}

function ResultRow({ exp, reviews, saved, toggle, nav }: { exp: Experience; reviews: Review[]; saved: boolean; toggle: () => void; nav: Nav }) {
  const { votes, rating } = scoreOf(exp, reviews);
  return (
    <li className={x.row}>
      <Link to={nav.href('experience', exp.id)} go={() => nav.go('experience', exp.id)} className={x.rowLink}>
        <span className={x.thumb}>
          <Art exp={exp} />
        </span>
        <span className={x.rowText}>
          <b>{exp.title}</b>
          <span>
            {cityName(exp.city)}، {hoursLabel(exp.hours)}
          </span>
          <span>{exp.slots.map(timeLabel).join('، ')}</span>
          {votes ? (
            <span className={x.num}>
              {rating.toFixed(1)} ({votes})
            </span>
          ) : (
            <span className={x.fresh}>جديدة</span>
          )}
        </span>
      </Link>
      <div className={x.price}>
        <small>للبالغ</small>
        <b>{sar(exp.price)}</b>
        <Heart on={saved} title={exp.title} toggle={toggle} />
      </div>
    </li>
  );
}

function Nothing({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className={x.nothing}>
      <strong>{title}</strong>
      <p>{hint}</p>
      {action}
    </div>
  );
}

function BackLink({ to, go, label }: { to: string; go: () => void; label: string }) {
  return (
    <Link to={to} go={go} className={x.back}>
      <Icon name="arrowR" size={18} />
      {label}
    </Link>
  );
}

function Missing({ nav, message }: { nav: Nav; message: string }) {
  return (
    <div className={x.page}>
      <h1 className={x.title}>تعذر العثور على الصفحة</h1>
      <Nothing
        title={message}
        hint="ربما تغير الرابط أو أعيدت البيانات."
        action={
          <Link to={nav.href('discover')} go={() => nav.go('discover')} className={x.btnPrimary}>العودة إلى الاكتشاف</Link>
        }
      />
    </div>
  );
}

/* ───────── discover ───────── */
function Discover({ nav, reviews, saved, toggle, bookings, date, setDate }: { nav: Nav; reviews: Review[]; saved: string[]; toggle: (id: string) => void; bookings: Booking[]; date: string; setDate: (d: string) => void }) {
  const [city, setCity] = useState<City | 'all'>('all');
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'price' | 'hours'>('price');
  const q = fold(query.trim());
  const list = EXPERIENCES.filter(
    (e) =>
      (city === 'all' || e.city === city) &&
      (cat === 'all' || e.cat === cat) &&
      (!date || e.slots.some((t) => seatsLeft(e, date, t, bookings) > 0)) &&
      (!q || fold(`${e.title} ${e.about} ${cityName(e.city)}`).includes(q)),
  ).sort((a, b) => a[sort] - b[sort]);
  const clear = () => {
    setCity('all');
    setCat('all');
    setQuery('');
    setDate('');
  };

  return (
    <div className={x.page}>
      <h1 className={x.brand}>جولة</h1>

      <div className={x.searchBox} role="search">
        <select value={city} onChange={(e) => setCity(e.target.value as City | 'all')} aria-label="الوجهة">
          <option value="all">كل المدن</option>
          {CITIES.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <select value={date} onChange={(e) => setDate(e.target.value)} aria-label="اليوم">
          <option value="">أي يوم</option>
          {Array.from({ length: 14 }, (_, i) => addDays(todayIso(), i + 1)).map((d) => (
            <option key={d} value={d}>{gDate(d, { weekday: 'long', day: 'numeric', month: 'short' })}</option>
          ))}
        </select>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم التجربة أو المكان" aria-label="ابحث عن تجربة" />
      </div>

      <div className={x.tabs} role="group" aria-label="نوع التجربة">
        {[{ id: 'all' as const, label: 'الكل' }, ...CATS].map((c) => (
          <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>
        ))}
      </div>

      <div className={x.countLine}>
        <p role="status">{list.length ? arCount(list.length, 'تجربة واحدة', 'تجربتان', 'تجارب', 'تجربة') : 'لا نتائج'}</p>
        <label>
          <span>الترتيب</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as 'price' | 'hours')}>
            <option value="price">السعر</option>
            <option value="hours">المدة</option>
          </select>
        </label>
      </div>
      {list.length ? (
        <ul className={x.rows}>
          {list.map((e) => (
            <ResultRow key={e.id} exp={e} reviews={reviews} saved={saved.includes(e.id)} toggle={() => toggle(e.id)} nav={nav} />
          ))}
        </ul>
      ) : (
        <Nothing
          title="لا توجد تجربة بهذه الاختيارات"
          hint="غيّر المدينة أو اليوم، أو امسح البحث."
          action={
            <button type="button" className={x.btn} onClick={clear}>مسح الاختيارات</button>
          }
        />
      )}
    </div>
  );
}

/* ───────── experience ───────── */
function Details({ exp, nav, saved, toggle, reviews, picked, onPick }: { picked: number | null; onPick: (slot: number) => void; exp: Experience; nav: Nav; saved: boolean; toggle: () => void; reviews: Review[] }) {
  const mine = reviews.filter((r) => r.exp === exp.id);
  const { votes, rating } = scoreOf(exp, reviews);
  const [slot, setSlot] = useState(picked ?? exp.slots[0]);

  return (
    <div className={x.page}>
      <BackLink to={nav.href('discover')} go={() => nav.go('discover')} label="كل التجارب" />
      <div className={x.cover}>
        <Art exp={exp} />
        <Heart on={saved} title={exp.title} toggle={toggle} />
      </div>
      <h1 className={x.title}>{exp.title}</h1>
      <p className={x.facts}>
        {catName(exp.cat)} في {cityName(exp.city)}، {hoursLabel(exp.hours)}، حتى {arCount(exp.capacity, 'ضيف واحد', 'ضيفين', 'ضيوف', 'ضيفاً')}،{' '}
        {votes ? `التقييم ${rating.toFixed(1)} من ${arCount(votes, 'تقييم واحد', 'تقييمين', 'تقييمات', 'تقييماً')}` : 'جديدة'}
      </p>
      <p>{exp.about}</p>
      <p className={x.meet}>
        <Icon name="pin" size={18} />
        <span>
          <b>{exp.meet}</b>
          <small>{exp.host}</small>
        </span>
      </p>

      <table className={x.fares}>
        <caption>الأسعار شاملة الضريبة</caption>
        <tbody>
          <tr>
            <th scope="row">بالغ</th>
            <td>{sar(exp.price)}</td>
          </tr>
          <tr>
            <th scope="row">طفل (5 إلى 11)</th>
            <td>{exp.child === null ? 'للبالغين فقط' : sar(exp.child)}</td>
          </tr>
        </tbody>
      </table>

      <section className={x.block} aria-labelledby="jw-plan">
        <h2 id="jw-plan">برنامج الجولة</h2>
        {exp.slots.length > 1 && (
          <div className={x.tabs} role="group" aria-label="أوقات البرنامج حسب الانطلاق">
            {exp.slots.map((t) => (
              <button key={t} type="button" aria-pressed={slot === t} onClick={() => { setSlot(t); onPick(t); }}>انطلاق {timeLabel(t)}</button>
            ))}
          </div>
        )}
        <ol className={x.timeline}>
          {exp.stops.map((st) => (
            <li key={st.title}>
              <time>{timeLabel(slot + st.at)}</time>
              <div>
                <h3>{st.title}</h3>
                <p>{st.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={x.block} aria-labelledby="jw-inc">
        <h2 id="jw-inc">ما يشمله السعر</h2>
        <ul className={x.includes}>
          {exp.includes.map((t) => (
            <li key={t}>
              <Icon name="check" size={16} />
              <span>{t}</span>
            </li>
          ))}
        </ul>
        <h3 className={x.notTitle}>لا يشمل</h3>
        <ul className={x.includes}>
          {exp.excludes.map((t) => (
            <li key={t} className={x.not}>
              <Icon name="x" size={16} />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={x.block} aria-labelledby="jw-rev">
        <h2 id="jw-rev">تقييمات من حضروا</h2>
        {mine.length ? (
          <ul className={x.reviews}>
            {mine.map((r) => (
              <li key={r.booking}>
                <p>{r.text}</p>
                <footer>
                  <b>{r.name}</b>
                  <span>
                    {r.stars} من 5، {gDate(r.date)}
                  </span>
                </footer>
              </li>
            ))}
          </ul>
        ) : (
          <Nothing title="لا تقييمات بعد" hint="يكتب الضيوف تقييمهم بعد الرحلة." />
        )}
      </section>

      <div className={x.dock}>
        <p>
          <b>{sar(exp.price)}</b>
          <small>للبالغ، شامل الضريبة</small>
        </p>
        <Link to={nav.href('book', exp.id)} go={() => nav.go('book', exp.id)} className={x.btnPrimary}>اختر الموعد</Link>
      </div>
    </div>
  );
}

/* ───────── booking ───────── */
function Counter({ label, note, value, min, canAdd, set }: { label: string; note: string; value: number; min: number; canAdd: boolean; set: (n: number) => void }) {
  return (
    <div className={x.counter}>
      <span>
        <b>{label}</b>
        <small>{note}</small>
      </span>
      <button type="button" aria-label={`إنقاص ${label}`} disabled={value <= min} onClick={() => set(value - 1)}>
        <Icon name="minus" />
      </button>
      <output className={x.num}>{value}</output>
      <button type="button" aria-label={`زيادة ${label}`} disabled={!canAdd} onClick={() => set(value + 1)}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

function BookForm({ exp, nav, bookings, book, picked, initialDate }: { initialDate: string; picked: number | null; exp: Experience; nav: Nav; bookings: Booking[]; book: (b: Omit<Booking, 'no' | 'cancelled'>) => void }) {
  const openSlots = (d: string) => exp.slots.filter((t) => seatsLeft(exp, d, t, bookings) > 0);
  const [date, setDate] = useState(() => (initialDate && openSlots(initialDate).length ? initialDate : ''));
  const [slot, setSlot] = useState<number | null>(() => {
    if (!date) return picked;
    const open = openSlots(date);
    return picked !== null && open.includes(picked) ? picked : open.length === 1 ? open[0] : null;
  });
  const [adults, setAdults] = useState(2);
  const [kids, setKids] = useState(0);
  const last = bookings.find((b) => !b.cancelled) ?? bookings[0];
  const [name, setName] = useState(last?.name ?? '');
  const [phone, setPhone] = useState(last?.phone ?? '');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const days = Array.from({ length: 14 }, (_, i) => addDays(todayIso(), i + 1));
  const dayLeft = (d: string) => Math.max(...exp.slots.map((t) => seatsLeft(exp, d, t, bookings)));
  const left = date && slot !== null ? seatsLeft(exp, date, slot, bookings) : null;
  const party = adults + kids;
  const total = adults * exp.price + kids * (exp.child ?? 0);
  const vat = total - total / 1.15;

  const errors = {
    date: !date ? 'اختر يوماً متاحاً.' : '',
    slot: slot === null ? 'اختر وقت الانطلاق.' : '',
    party: left !== null && party > left ? `المتبقي ${seatsWord(left)} فقط، قلل العدد أو غير الموعد.` : '',
    name: name.trim().length < 3 ? 'اكتب الاسم كاملاً.' : '',
    phone: !/^05\d{8}$/.test(phone) ? 'رقم الجوال من 10 أرقام يبدأ بـ 05.' : '',
  };
  const valid = !Object.values(errors).some(Boolean);

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (!valid || slot === null) {
      const form = ev.currentTarget;
      requestAnimationFrame(() => {
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        form.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
      });
      return;
    }
    run(() => book({ exp: exp.id, date, slot, adults, kids, total, name: name.trim(), phone }), 800);
  };

  const pickDate = (d: string) => {
    setDate(d);
    const open = openSlots(d);
    setSlot((cur) => (cur !== null && open.includes(cur) ? cur : open.length === 1 ? open[0] : null));
  };

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <BackLink to={nav.href('experience', exp.id)} go={() => nav.go('experience', exp.id)} label="تفاصيل التجربة" />
      <h1 className={x.title}>احجز: {exp.title}</h1>

      <fieldset className={x.section}>
        <legend>اليوم</legend>
        <div className={x.days}>
          {days.map((d) => {
            const n = dayLeft(d);
            return (
              <button key={d} type="button" className={x.day} aria-pressed={date === d} disabled={n === 0} onClick={() => pickDate(d)}>
                <span>{gDate(d, { weekday: 'long' })}</span>
                <b className={x.num}>{Number(d.slice(8))}</b>
                <span>{gDate(d, { month: 'short' })}</span>
                <small>{weekday(d) === exp.off ? 'لا رحلات' : n === 0 ? 'مكتمل' : n <= 4 ? `باقي ${seatsWord(n)}` : 'متاح'}</small>
              </button>
            );
          })}
        </div>
        {tried && errors.date && <p className={x.error} role="alert">{errors.date}</p>}
      </fieldset>

      <fieldset className={x.section}>
        <legend>وقت الانطلاق</legend>
        {date ? (
          <div className={x.slots}>
            {exp.slots.map((t) => {
              const n = seatsLeft(exp, date, t, bookings);
              return (
                <button key={t} type="button" className={x.slot} aria-pressed={slot === t} disabled={n === 0} onClick={() => setSlot(t)}>
                  <b>{timeLabel(t)}</b>
                  <span>{seatsWord(n)}</span>
                  <span>{sar(exp.price)}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className={x.hint}>تظهر الأوقات بعد اختيار اليوم.</p>
        )}
        {tried && date && errors.slot && <p className={x.error} role="alert">{errors.slot}</p>}
      </fieldset>

      <fieldset className={x.section}>
        <legend>الضيوف</legend>
        <Counter label="البالغون" note={sar(exp.price)} value={adults} min={1} canAdd={party < (left ?? exp.capacity)} set={setAdults} />
        {exp.child !== null ? (
          <Counter label="الأطفال" note={`من 5 إلى 11 سنة، ${sar(exp.child)}`} value={kids} min={0} canAdd={party < (left ?? exp.capacity)} set={setKids} />
        ) : (
          <p className={x.hint}>هذه التجربة للبالغين فقط.</p>
        )}
        {errors.party && <p className={x.error} role="alert">{errors.party}</p>}
      </fieldset>

      <fieldset className={x.section}>
        <legend>صاحب الحجز</legend>
        <label className={x.field}>
          <span>الاسم</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={tried && !!errors.name} />
        </label>
        {tried && errors.name && <p className={x.error} role="alert">{errors.name}</p>}
        <label className={x.field}>
          <span>الجوال</span>
          <input value={phone} onChange={(e) => setPhone(latinDigits(e.target.value).replace(/\D/g, '').slice(0, 10))} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" aria-invalid={tried && !!errors.phone} />
        </label>
        {tried && errors.phone && <p className={x.error} role="alert">{errors.phone}</p>}
      </fieldset>

      <table className={x.fares}>
        <caption>تفاصيل المبلغ</caption>
        <tbody>
          <tr>
            <th scope="row">البالغون × {adults}</th>
            <td>{sar(adults * exp.price)}</td>
          </tr>
          {kids > 0 && (
            <tr>
              <th scope="row">الأطفال × {kids}</th>
              <td>{sar(kids * (exp.child ?? 0))}</td>
            </tr>
          )}
          <tr>
            <th scope="row">منها ضريبة القيمة المضافة 15%</th>
            <td>{sar(vat, 2)}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">الإجمالي</th>
            <td>{sar(total)}</td>
          </tr>
        </tfoot>
      </table>
      <button type="submit" className={`${x.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جارٍ الحجز' : 'احجز'}</button>
      <p className={x.hint}>الدفع عند نقطة اللقاء: مدى أو نقداً. الإلغاء مجاني حتى يومين قبل الموعد.</p>
    </form>
  );
}

/* ───────── saved ───────── */
function Saved({ nav, reviews, saved, toggle }: { nav: Nav; reviews: Review[]; saved: string[]; toggle: (id: string) => void }) {
  const list = EXPERIENCES.filter((e) => saved.includes(e.id));
  return (
    <div className={x.page}>
      <h1 className={x.title}>المفضلة</h1>
      {list.length ? (
        <ul className={x.rows}>
          {list.map((e) => (
            <ResultRow key={e.id} exp={e} reviews={reviews} saved toggle={() => toggle(e.id)} nav={nav} />
          ))}
        </ul>
      ) : (
        <Nothing
          title="لا توجد تجارب محفوظة"
          hint="اضغط على القلب بجانب أي تجربة لتعود إليها لاحقاً."
          action={
            <Link to={nav.href('discover')} go={() => nav.go('discover')} className={x.btnPrimary}>تصفح التجارب</Link>
          }
        />
      )}
    </div>
  );
}

/* ───────── trips and ticket ───────── */
const isPast = (b: Booking) => b.date < todayIso();

function statusOf(b: Booking, reviewed: boolean) {
  if (b.cancelled) return 'ملغى';
  if (!isPast(b)) return 'مؤكد';
  return reviewed ? 'تم التقييم' : 'بانتظار رأيك';
}

function Trips({ nav, bookings, reviews }: { nav: Nav; bookings: Booking[]; reviews: Review[] }) {
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const list = bookings.filter((b) => (tab === 'next' ? !b.cancelled && !isPast(b) : b.cancelled || isPast(b))).sort((a, b) => (tab === 'next' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
  return (
    <div className={x.page}>
      <h1 className={x.title}>رحلاتي</h1>
      <div className={x.tabs} role="group" aria-label="تصفية الحجوزات">
        <button type="button" aria-pressed={tab === 'next'} onClick={() => setTab('next')}>القادمة</button>
        <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>السابقة والملغاة</button>
      </div>
      {list.length ? (
        <ul className={x.trips}>
          {list.map((b) => {
            const e = byId.get(b.exp);
            if (!e) return null;
            return (
              <li key={b.no}>
                <Link to={nav.href('ticket', b.no)} go={() => nav.go('ticket', b.no)} className={x.trip}>
                  <span className={x.dateBlock}>
                    <b>{Number(b.date.slice(8))}</b>
                    <small>{gDate(b.date, { month: 'short' })}</small>
                  </span>
                  <span className={x.tripText}>
                    <b>{e.title}</b>
                    <small>
                      {gDate(b.date, { weekday: 'long' })}، {timeLabel(b.slot)}
                    </small>
                    <span className={x.status} data-off={b.cancelled || undefined}>{statusOf(b, reviews.some((r) => r.booking === b.no))}</span>
                  </span>
                  <Icon name="chevL" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Nothing
          title={tab === 'next' ? 'لا رحلات قادمة' : 'لا رحلات سابقة'}
          hint={tab === 'next' ? 'اختر تجربة واحجز موعدك.' : 'ستظهر هنا بعد موعدها.'}
          action={
            <Link to={nav.href('discover')} go={() => nav.go('discover')} className={x.btnPrimary}>اكتشف تجربة</Link>
          }
        />
      )}
    </div>
  );
}

const guestsLabel = (b: Booking) =>
  `${arCount(b.adults, 'بالغ', 'بالغان', 'بالغين', 'بالغاً')}${b.kids > 0 ? ` و${arCount(b.kids, 'طفل', 'طفلان', 'أطفال', 'طفلاً')}` : ''}`;

const ticketText = (b: Booking, e: Experience) =>
  [
    `رقم الحجز: ${b.no}`,
    e.title,
    `اليوم: ${gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`,
    `الانطلاق: ${timeLabel(b.slot)}`,
    `نقطة اللقاء: ${e.meet}`,
    `الضيوف: ${guestsLabel(b)}`,
    `المبلغ: ${sar(b.total)}`,
    `الاسم: ${b.name}`,
  ].join('\n');

/** downloads a calendar entry; slot times are Riyadh local (UTC+3) */
function saveToCalendar(b: Booking, e: Experience) {
  const start = new Date(`${b.date}T00:00:00+03:00`).getTime() + b.slot * 60_000;
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const esc = (v: string) => v.replace(/[\\;,]/g, '\\$&');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//jawla//ar',
    'BEGIN:VEVENT',
    `UID:${b.no}@jawla`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + e.hours * 3_600_000)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(e.meet)}`,
    `DESCRIPTION:${esc(`رقم الحجز ${b.no}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${b.no}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ReviewForm({ onSend }: { onSend: (stars: number, text: string) => void }) {
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const short = text.trim().length < 10;
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (stars && !short) run(() => onSend(stars, text.trim()));
  };
  return (
    <form className={x.review} onSubmit={submit} noValidate>
      <h2>قيّم الرحلة</h2>
      <div className={x.stars} role="group" aria-label="التقييم من 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} من 5`} aria-pressed={stars >= n} onClick={() => setStars(n)}>
            <Icon name="star" size={24} />
          </button>
        ))}
        <span className={x.hint}>{stars ? `${stars} من 5` : 'لم تختر بعد'}</span>
      </div>
      {tried && !stars && <p className={x.error} role="alert">اختر عدد النجوم.</p>}
      <label className={x.field}>
        <span>ماذا يحتاج أن يعرف من سيحجز بعدك؟</span>
        <textarea rows={3} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {tried && short && <p className={x.error} role="alert">اكتب 10 أحرف على الأقل.</p>}
      <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإرسال' : 'أرسل التقييم'}</button>
    </form>
  );
}

function Ticket({ booking, exp, nav, review, onReview, onCancel, onUndo, onCopy }: { onUndo: () => void; onCopy: (text: string) => void; booking: Booking; exp: Experience; nav: Nav; review?: Review; onReview: (stars: number, text: string) => void; onCancel: () => void }) {
  const past = isPast(booking);
  const free = booking.date >= addDays(todayIso(), 2);
  // true only if the booking was active when this page opened, so undo lasts until leaving
  const [wasActive] = useState(!booking.cancelled);
  const live = !past && !booking.cancelled;
  return (
    <div className={x.page}>
      <BackLink to={nav.href('trips')} go={() => nav.go('trips')} label="رحلاتي" />
      <h1 className={x.title}>تذكرة {booking.no}</h1>
      {booking.cancelled && wasActive && (
        <div className={x.undo} role="status">
          <span>أُلغي الحجز.</span>
          <button type="button" className={x.btn} onClick={onUndo}>تراجع</button>
        </div>
      )}
      <article className={x.ticket} data-off={booking.cancelled || undefined}>
        <h2>{exp.title}</h2>
        <dl className={x.ticketGrid}>
          <div>
            <dt>اليوم</dt>
            <dd>{gDate(booking.date, { weekday: 'long', day: 'numeric', month: 'long' })}</dd>
          </div>
          <div>
            <dt>الانطلاق</dt>
            <dd>{timeLabel(booking.slot)}</dd>
          </div>
          <div>
            <dt>الضيوف</dt>
            <dd>{guestsLabel(booking)}</dd>
          </div>
          <div>
            <dt>المبلغ</dt>
            <dd>{sar(booking.total)}</dd>
          </div>
          <div>
            <dt>باسم</dt>
            <dd>{booking.name}</dd>
          </div>
          <div>
            <dt>نقطة اللقاء</dt>
            <dd>{exp.meet}</dd>
          </div>
        </dl>
        <div className={x.stub}>
          {booking.cancelled ? (
            <strong className={x.void}>ملغى</strong>
          ) : (
            <strong className={x.bookingNo} dir="ltr">{booking.no}</strong>
          )}
          <p>
            {gDate(booking.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(booking.slot)}، {guestsLabel(booking)}
          </p>
          <p>{booking.cancelled ? 'هذا الحجز ملغى.' : 'أعط المرشد رقم الحجز'}</p>
        </div>
      </article>

      {live && (
        <div className={x.send}>
          <a className={x.btnPrimary} href={`https://wa.me/?text=${encodeURIComponent(ticketText(booking, exp))}`} target="_blank" rel="noreferrer">أرسل التذكرة</a>
          <button type="button" className={x.textLink} onClick={() => onCopy(ticketText(booking, exp))}>نسخ</button>
          <button type="button" className={x.textLink} onClick={() => saveToCalendar(booking, exp)}>أضف إلى التقويم</button>
        </div>
      )}

      {past && !booking.cancelled && !review && <ReviewForm onSend={onReview} />}
      {review && (
        <div className={x.review}>
          <h2>تقييمك: {review.stars} من 5</h2>
          <p>{review.text}</p>
          <Link to={nav.href('experience', exp.id)} go={() => nav.go('experience', exp.id)} className={x.btn}>شاهده في صفحة التجربة</Link>
        </div>
      )}
      {!past && !booking.cancelled && (
        <div className={x.cancel}>
          <button type="button" className={x.btnDanger} disabled={!free} onClick={onCancel}>ألغِ الحجز</button>
          <p className={x.hint}>{free ? 'الإلغاء مجاني حتى يومين قبل الموعد.' : 'انتهت مهلة الإلغاء المجاني لهذا الموعد.'}</p>
        </div>
      )}
    </div>
  );
}

/* ───────── app ───────── */
const MENU: { id: Page; label: string; icon: IconName }[] = [
  { id: 'discover', label: 'اكتشف', icon: 'compass' },
  { id: 'saved', label: 'المفضلة', icon: 'heart' },
  { id: 'trips', label: 'رحلاتي', icon: 'calendar' },
];

const TITLES: Record<Page, string> = { discover: 'اكتشف', experience: 'التجربة', book: 'الحجز', saved: 'المفضلة', trips: 'رحلاتي', ticket: 'التذكرة' };

export default function Jawla() {
  const { page, param, go, href } = useRoute('jawla', PAGES, PAGES[0]);
  const nav: Nav = { href, go };
  const [bookings, setBookings] = usePersisted<Booking[]>('jawla:bookings-v2', seedBookings);
  const [saved, setSaved] = usePersisted<string[]>('jawla:saved', ['stone-valley']);
  const [reviews, setReviews] = usePersisted<Review[]>('jawla:reviews-v2', seedReviews);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ exp: string; slot: number } | null>(null);
  const [date, setDate] = useState('');
  const [toast, show] = useToast();
  const exp = byId.get(param);
  const booking = bookings.find((b) => b.no === param);
  useTitle(`${exp && (page === 'experience' || page === 'book') ? exp.title : TITLES[page]} | جولة`);

  // reviews by other guests belong to the catalogue, so only this account's sample records go
  useStartBlank(() => {
    const seeded = new Set(seedBookings().map((b) => b.no));
    setBookings((list) => list.filter((b) => !seeded.has(b.no)));
    setSaved((list) => list.filter((id) => id !== 'stone-valley'));
    setCancelling(null);
  });

  const toggle = (id: string) => {
    const on = saved.includes(id);
    setSaved(on ? saved.filter((v) => v !== id) : [...saved, id]);
    show(on ? 'أزيلت من المفضلة' : 'حفظت في المفضلة');
  };

  const book = (data: Omit<Booking, 'no' | 'cancelled'>) => {
    const no = newBookingNo(bookings);
    setPicked(null);
    setBookings([{ ...data, no, cancelled: false }, ...bookings]);
    show('تأكد الحجز');
    go('ticket', no);
  };

  const addReview = (b: Booking, stars: number, text: string) => {
    setReviews([{ booking: b.no, exp: b.exp, name: b.name, stars, text, date: todayIso() }, ...reviews]);
    show('نُشر تقييمك');
  };

  const confirmCancel = () => {
    setBookings(bookings.map((b) => (b.no === cancelling ? { ...b, cancelled: true } : b)));
    setCancelling(null);
  };

  const undoCancel = (no: string) => {
    setBookings(bookings.map((b) => (b.no === no ? { ...b, cancelled: false } : b)));
    show('عاد الحجز');
  };

  const copy = (text: string) => {
    const failed = () => show('تعذر النسخ', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => show('نُسخت التذكرة'), failed);
  };

  const slotFor = exp && picked?.exp === exp.id ? picked.slot : null;

  let view;
  if (page === 'experience') {
    view = exp ? <Details key={exp.id} exp={exp} nav={nav} saved={saved.includes(exp.id)} toggle={() => toggle(exp.id)} reviews={reviews} picked={slotFor} onPick={(slot) => setPicked({ exp: exp.id, slot })} /> : <Missing nav={nav} message="التجربة غير موجودة" />;
  } else if (page === 'book') {
    view = exp ? <BookForm key={exp.id} exp={exp} nav={nav} bookings={bookings} book={book} picked={slotFor} initialDate={date} /> : <Missing nav={nav} message="التجربة غير موجودة" />;
  } else if (page === 'saved') {
    view = <Saved nav={nav} reviews={reviews} saved={saved} toggle={toggle} />;
  } else if (page === 'trips') {
    view = <Trips nav={nav} bookings={bookings} reviews={reviews} />;
  } else if (page === 'ticket') {
    const e = booking && byId.get(booking.exp);
    view =
      booking && e ? (
        <Ticket key={booking.no} booking={booking} exp={e} nav={nav} review={reviews.find((r) => r.booking === booking.no)} onReview={(st, text) => addReview(booking, st, text)} onCancel={() => setCancelling(booking.no)} onUndo={() => undoCancel(booking.no)} onCopy={copy} />
      ) : (
        <Missing nav={nav} message="الحجز غير موجود" />
      );
  } else {
    view = <Discover nav={nav} reviews={reviews} saved={saved} toggle={toggle} bookings={bookings} date={date} setDate={setDate} />;
  }

  const current: Page = page === 'ticket' ? 'trips' : page === 'experience' || page === 'book' ? 'discover' : page;
  const waiting = bookings.filter((b) => !b.cancelled && !isPast(b)).length;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideName}>جولة</p>
          <p>الحجز والاستفسار: 9 ص إلى 10 م</p>
        </div>
      }
      tabs={
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {MENU.map((m) => {
            const count = m.id === 'saved' ? saved.length : m.id === 'trips' ? waiting : 0;
            return (
              <Link key={m.id} to={href(m.id)} go={() => go(m.id)} current={current === m.id}>
                <Icon name={m.icon} size={20} />
                <span>
                  {m.label}
                  {count > 0 && ` (${count})`}
                </span>
              </Link>
            );
          })}
        </nav>
      }
      overlay={
        <>
          {cancelling && (
            <div className={x.dialogWrap}>
              <Dialog title="إلغاء الحجز؟" onClose={() => setCancelling(null)}>
                <p>سيتاح مكانك لضيوف آخرين.</p>
                <div className={x.dialogActions}>
                  <button type="button" className={x.btn} onClick={() => setCancelling(null)}>أبقِ الحجز</button>
                  <button type="button" className={x.btnDanger} onClick={confirmCancel}>ألغِ الحجز</button>
                </div>
              </Dialog>
            </div>
          )}
          <div className={x.toastWrap}>
            <Toast toast={toast} />
          </div>
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
