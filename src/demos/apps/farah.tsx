import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, hijri, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './farah.module.css';

const pages = ['halls', 'hall', 'vendors', 'budget', 'plan'] as const;
type Page = (typeof pages)[number];
type Section = 'men' | 'women' | 'both';
type VCat = 'decor' | 'catering' | 'photo';
type Cat = 'hall' | VCat | 'attire' | 'invites' | 'other';

interface Hall {
  id: string;
  name: string;
  city: string;
  area: string;
  men: number;
  women: number;
  price: number;
  rating: number;
  reviews: number;
  about: string;
  perks: string[];
}
interface Vendor {
  id: string;
  cat: VCat;
  name: string;
  city: string;
  price: number;
  perGuest: boolean;
  rating: number;
  phone: string;
  note: string;
}
interface Wedding { date: string; men: number; women: number }
interface Booking { hallId: string; date: string; section: Section; name: string; phone: string; ref: string; confirmed?: boolean }
interface Expense { id: string; cat: Cat; title: string; amount: number; paid: number; due: string }
interface Payment { paid: number; due: string }
interface Task { id: string; title: string; before: number }
interface Group { id: string; label: string; men: number; women: number }
interface Estimate { groups: Group[]; companions: number; rate: number }

const halls: Hall[] = [
  { id: 'lulua', name: 'قاعة الدانة', city: 'الرياض', area: 'حي الياسمين', men: 340, women: 460, price: 38750, rating: 4.6, reviews: 87, about: 'قاعتان بمدخلين. العشاء غير مشمول. العربون 30%. الخروج 2 ص.', perks: ['جناح للعروس', 'مواقف 180 سيارة', 'نظام صوت وإضاءة', 'مصلى في كل قسم'] },
  { id: 'nakheel', name: 'قصر العليّان للاحتفالات والمناسبات', city: 'الرياض', area: 'طريق الخرج', men: 520, women: 610, price: 51400, rating: 4.4, reviews: 132, about: 'حديقة خارجية ومطبخ تجهيز. العشاء من متعهد خارجي. العربون 25%. الخروج 3 ص.', perks: ['حديقة خارجية', 'مطبخ تجهيز', 'جناح للعروس', 'اصطفاف سيارات'] },
  { id: 'yasmin', name: 'دار الياسمين', city: 'جدة', area: 'حي الشاطئ', men: 160, women: 230, price: 21850, rating: 4.7, reviews: 41, about: 'قسمان في دورين مع مصعد. الكوشة الأساسية ضمن السعر. العربون 30%. الخروج 1 ص.', perks: ['شرفة على البحر', 'غرفة ضيافة', 'كوشة أساسية'] },
  { id: 'warda', name: 'قاعة البيلسان', city: 'جدة', area: 'حي الروضة', men: 260, women: 330, price: 29300, rating: 4.3, reviews: 58, about: 'قاعتان بمدخلين وشاشتا عرض. القهوة والشاي مشمولان. العربون 30%. الخروج 2 ص.', perks: ['منصة دائرية', 'شاشتا عرض', 'مصلى في كل قسم'] },
  { id: 'sharq', name: 'استراحة السيف', city: 'الدمام', area: 'حي الفيصلية', men: 110, women: 150, price: 12600, rating: 4.1, reviews: 23, about: 'جلسات داخلية وخارجية ومطبخ صغير. الضيافة غير مشمولة. العربون 1,500 ر.س. الخروج 1 ص.', perks: ['جلسة خارجية', 'مواقف 60 سيارة', 'مطبخ صغير'] },
  { id: 'murjan', name: 'قاعة المرجان', city: 'الدمام', area: 'الواجهة البحرية', men: 290, women: 370, price: 32200, rating: 4.5, reviews: 64, about: 'قاعتان متجاورتان يمكن حجز إحداهما. العشاء غير مشمول. العربون 30%. الخروج 2 ص.', perks: ['إطلالة بحرية', 'جناح للعروس', 'نظام صوت وإضاءة'] },
  { id: 'rimal', name: 'قاعة الرمال', city: 'الرياض', area: 'حي الملقا', men: 210, women: 260, price: 0, rating: 0, reviews: 0, about: 'قاعة افتتحت هذا الموسم، قسمان بمدخلين. العربون 30%. الخروج 2 ص.', perks: ['جناح للعروس', 'مصلى في كل قسم'] },
];

const vendors: Vendor[] = [
  { id: 'd1', cat: 'decor', name: 'ورد وتنسيق أم ريان', city: 'الرياض', price: 9350, perGuest: false, rating: 4.7, phone: '0551284736', note: 'كوشة ورد طبيعي مع ممر مضاء' },
  { id: 'd2', cat: 'decor', name: 'بيت الزهر للتنسيق', city: 'جدة', price: 7150, perGuest: false, rating: 4.5, phone: '0563019482', note: 'كوشة بألوان العاج والذهب' },
  { id: 'd3', cat: 'decor', name: 'ظلال المسرح', city: 'الدمام', price: 5850, perGuest: false, rating: 4.3, phone: '', note: 'منصة بخلفية قماشية وإضاءة' },
  { id: 'c1', cat: 'catering', name: 'مطابخ سفرة الكرم', city: 'الرياض', price: 87, perGuest: true, rating: 4.6, phone: '0504471920', note: 'ذبائح ومقبلات وحلا للشخص' },
  { id: 'c2', cat: 'catering', name: 'ضيافة المذاق', city: 'جدة', price: 72, perGuest: true, rating: 4.4, phone: '0538862015', note: 'بوفيه حجازي مع ركن القهوة' },
  { id: 'c3', cat: 'catering', name: 'مائدة الخليج', city: 'الدمام', price: 64, perGuest: true, rating: 4.2, phone: '0592237841', note: 'بوفيه بحري وشعبي' },
  { id: 'p1', cat: 'photo', name: 'المصورة نوف الدوسري', city: 'الرياض', price: 6400, perGuest: false, rating: 4.9, phone: '0556903127', note: 'تغطية قسم النساء، ألبوم وفيلم قصير' },
  { id: 'p2', cat: 'photo', name: 'استوديو لحظة', city: 'جدة', price: 4850, perGuest: false, rating: 4.6, phone: '0541178563', note: 'تغطية القسمين وألبوم' },
  { id: 'p3', cat: 'photo', name: 'إطار العمر', city: 'الدمام', price: 3950, perGuest: false, rating: 4.3, phone: '0507734290', note: '' },
];

const catLabel: Record<Cat, string> = { hall: 'القاعة', decor: 'الكوشة والتنسيق', catering: 'الضيافة', photo: 'التصوير', attire: 'الملابس والزينة', invites: 'الدعوات', other: 'متفرقات' };
const share: Record<Cat, number> = { hall: 36, catering: 30, decor: 10, photo: 7, attire: 11, invites: 2, other: 4 };
const cats = Object.keys(catLabel) as Cat[];
const vcats: VCat[] = ['decor', 'catering', 'photo'];
const sectionLabel: Record<Section, string> = { men: 'قسم الرجال', women: 'قسم النساء', both: 'القسمين' };
const sectionFactor: Record<Section, number> = { men: 0.6, women: 0.7, both: 1 };
const weekDays = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

const seedTasks: Task[] = [
  { id: 'budget', title: 'اتفق على الميزانية مع العائلتين', before: 180 },
  { id: 'hall', title: 'احجز القاعة', before: 150 },
  { id: 'catering', title: 'اختر متعهد الضيافة', before: 100 },
  { id: 'decor', title: 'اتفق على الكوشة', before: 80 },
  { id: 'photo', title: 'احجز المصور أو المصورة', before: 70 },
  { id: 'dress', title: 'فصّل الفستان والبشت', before: 60 },
  { id: 'cards', title: 'أرسل بطاقات الدعوة', before: 30 },
  { id: 'confirm', title: 'أكّد المواعيد مع الموردين', before: 7 },
  { id: 'bag', title: 'جهّز حقيبة ليلة الفرح', before: 2 },
];

const seedWedding = (): Wedding => ({ date: addDays(todayIso(), 112), men: 180, women: 240 });
const seedExpenses = (): Expense[] => {
  const row = (id: string, cat: Cat, title: string, amount: number, paid: number, due: number): Expense => ({ id, cat, title, amount, paid, due: addDays(todayIso(), due) });
  return [
    row('e1', 'attire', 'عربون الفستان (مشغل هيا)', 4350, 4350, -30),
    row('e2', 'attire', 'بشت', 2275, 0, 45),
    row('e3', 'other', 'طقم الذهب (الدفعة الثانية)', 8640, 0, -6),
    row('e4', 'invites', 'بطاقات دعوة 250 نسخة', 687.5, 0, 20),
    row('e5', 'other', 'ضيافة ليلة الملكة في بيت أهل العروس: قهوة وتمر وحلا مع صبابتين', 1865, 500, 9),
    row('e6', 'attire', 'عربون صالون العروس', 850, 850, -12),
    row('e7', 'other', 'توزيعات الضيوف 240 علبة', 2160, 0, 75),
  ];
};
const seedEstimate: Estimate = {
  companions: 1,
  rate: 75,
  groups: [
    { id: 'near', label: 'الأسرة والأقارب المقربون', men: 35, women: 50 },
    { id: 'far', label: 'الأقارب والأنساب', men: 45, women: 65 },
    { id: 'friends', label: 'الأصدقاء', men: 25, women: 30 },
    { id: 'work', label: 'زملاء العمل والجيران', men: 15, women: 15 },
  ],
};

const hash = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 7);
const isFree = (hallId: string, iso: string) => hash(`${hallId}|${iso}`) % 10 > 2;
const pad = (n: number) => String(n).padStart(2, '0');
const hallPrice = (h: Hall, sec: Section) => Math.round(h.price * sectionFactor[sec]);
const fits = (h: Hall, w: Wedding) => h.men >= w.men && h.women >= w.women;
const vendorCost = (v: Vendor, guests: number) => (v.perGuest ? v.price * guests : v.price);
const days = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوم');
const beforeWedding = (n: number) => `قبل الفرح ${n === 1 ? 'بيوم' : n === 2 ? 'بيومين' : `بـ ${days(n)}`}`;

// Native number fields follow the browser locale (Eastern Arabic digits), so these are text fields.
const digits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf)).replace(/\D/g, '');
const decimal = (v: string) => {
  const [whole, ...rest] = v.replace(/٫/g, '.').split('.');
  return rest.length ? `${digits(whole)}.${digits(rest.join('')).slice(0, 2)}` : digits(whole);
};
const money = (n: number) => sar(n, n % 1 ? 2 : 0);
const longDate = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

const ratingText = (value: number, count?: number) => (count === 0 ? 'لا تقييمات بعد' : `${value.toFixed(1)} من 5${count === undefined ? '' : `، ${count} تقييم`}`);
const priceText = (n: number) => (n ? money(n) : 'عند الطلب');

function PrintButton() {
  return <button type="button" className={x.btn} onClick={() => window.print()}>طباعة</button>;
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

interface Shared {
  wedding: Wedding;
  booking: Booking | null;
  go: (p: Page, param?: string) => void;
  href: (p: Page, param?: string) => string;
  notify: (text: string, tone?: 'ok' | 'err') => void;
}

function HallsPage({ wedding, booking, go, href, setWedding }: Shared & { setWedding: (w: Wedding) => void }) {
  const [city, setCity] = useState('');
  const [fitOnly, setFitOnly] = useState(true);
  const [freeOnly, setFreeOnly] = useState(false);
  const [max, setMax] = useState(0);
  const [sort, setSort] = useState<'rating' | 'price'>('rating');
  const list = halls
    .filter((h) => (!city || h.city === city) && (!fitOnly || fits(h, wedding)) && (!freeOnly || isFree(h.id, wedding.date)) && (!max || (h.price > 0 && h.price <= max)))
    .sort((a, b) => (sort === 'price' ? (a.price || Infinity) - (b.price || Infinity) : b.rating - a.rating));
  const clear = () => {
    setCity('');
    setFitOnly(false);
    setFreeOnly(false);
    setMax(0);
  };
  const num = (v: string) => Math.max(0, Math.min(2000, Number(v) || 0));
  return (
    <div className={x.two}>
      <div className={x.side}>
        <label className={x.field}>
          <span>موعد الفرح</span>
          <span className={x.date}>
            <input className={x.input} type="date" min={todayIso()} value={wedding.date} onClick={(e) => e.currentTarget.showPicker?.()} onKeyDown={(e) => e.key !== 'Tab' && (e.currentTarget.dataset.typing = '')} onBlur={(e) => delete e.currentTarget.dataset.typing} onChange={(e) => e.target.value && setWedding({ ...wedding, date: e.target.value })} />
            <span aria-hidden="true"><bdi dir="ltr">{wedding.date.split('-').reverse().join('/')}</bdi></span>
          </span>
        </label>
        <div className={x.pair}>
          <label className={x.field}>
            <span>ضيوف الرجال</span>
            <input className={x.input} type="text" inputMode="numeric" value={wedding.men || ''} onChange={(e) => setWedding({ ...wedding, men: num(digits(e.target.value)) })} />
          </label>
          <label className={x.field}>
            <span>ضيوف النساء</span>
            <input className={x.input} type="text" inputMode="numeric" value={wedding.women || ''} onChange={(e) => setWedding({ ...wedding, women: num(digits(e.target.value)) })} />
          </label>
        </div>
        <label className={x.field}>
          <span>المدينة</span>
          <select className={x.input} value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">كل المدن</option>
            {['الرياض', 'جدة', 'الدمام'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>السعر حتى</span>
          <select className={x.input} value={max} onChange={(e) => setMax(Number(e.target.value))}>
            <option value={0}>بلا حد</option>
            {[20000, 30000, 40000].map((p) => (
              <option key={p} value={p}>{sar(p)}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>الترتيب</span>
          <select className={x.input} value={sort} onChange={(e) => setSort(e.target.value as 'rating' | 'price')}>
            <option value="rating">الأعلى تقييماً</option>
            <option value="price">الأقل سعراً</option>
          </select>
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={fitOnly} onChange={() => setFitOnly(!fitOnly)} />
          <span>تتسع للعدد</span>
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={freeOnly} onChange={() => setFreeOnly(!freeOnly)} />
          <span>متاحة في الموعد</span>
        </label>
        <PrintButton />
      </div>

      <section className={x.paper}>
        <header className={x.docHead}>
          <h1>قائمة القاعات</h1>
          <p className={x.pen}>{longDate(wedding.date)}، الموافق {hijri(wedding.date)}</p>
          <p className={x.muted} role="status">{list.length ? arCount(list.length, 'قاعة واحدة', 'قاعتان', 'قاعات', 'قاعة') : 'لا نتائج'}</p>
        </header>
        {booking && booking.date !== wedding.date && (
          <p className={x.warn} role="alert">
            موعد البحث يختلف عن موعد حجزك ({longDate(booking.date)}).
            <button type="button" className={x.btn} onClick={() => setWedding({ ...wedding, date: booking.date })}>استخدم موعد الحجز</button>
          </p>
        )}
        {list.length === 0 ? (
          <Blank title="لا توجد قاعة بهذه الشروط" hint="غيّر الموعد أو أزل أحد المرشحات." action={<button type="button" className={x.btnPri} onClick={clear}>امسح المرشحات</button>} />
        ) : (
          <div className={x.scroll}>
            <table className={`${x.table} ${x.halls}`}>
              <thead>
                <tr><th>القاعة</th><th>الحي</th><th className={x.end}>رجال</th><th className={x.end}>نساء</th><th>موعدك</th><th className={x.end}>السعر</th></tr>
              </thead>
              <tbody>
                {list.map((h) => {
                  const mine = booking?.hallId === h.id;
                  const free = isFree(h.id, wedding.date);
                  return (
                    <tr key={h.id}>
                      <td className={x.lead}>
                        <Link to={href('hall', h.id)} go={() => go('hall', h.id)} className={x.link}>{h.name}</Link>
                        <small>{ratingText(h.rating, h.reviews)}</small>
                      </td>
                      <td data-label="الحي">{h.area}، {h.city}</td>
                      <td data-label="رجال" className={x.end}>{h.men}</td>
                      <td data-label="نساء" className={x.end}>{h.women}</td>
                      <td data-label="موعدك" className={mine ? x.pen : free ? x.good : x.taken}>{mine ? 'في طلبكم' : free ? 'متاحة' : 'محجوزة'}</td>
                      <td data-label="السعر" className={x.end}>{priceText(h.price)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Calendar({ hallId, month, value, onPick, booking }: { hallId: string; month: string; value: string; onPick: (iso: string) => void; booking: Booking | null }) {
  const today = todayIso();
  const [offset, setOffset] = useState(() => {
    const a = today.split('-').map(Number);
    const b = month.split('-').map(Number);
    return Math.max(0, Math.min(17, (b[0] - a[0]) * 12 + b[1] - a[1]));
  });
  const [ty, tm] = today.split('-').map(Number);
  const first = new Date(ty, tm - 1 + offset, 1);
  const y = first.getFullYear();
  const m = first.getMonth();
  const length = new Date(y, m + 1, 0).getDate();
  const locked = booking?.hallId === hallId;
  const title = gDate(`${y}-${pad(m + 1)}-01`, { month: 'long', year: 'numeric' });
  return (
    <div className={x.cal}>
      <div className={x.calHead}>
        <button type="button" className={x.iconBtn} aria-label="الشهر السابق" disabled={offset === 0} onClick={() => setOffset(offset - 1)}><Icon name="chevR" /></button>
        <strong aria-live="polite">{title}</strong>
        <button type="button" className={x.iconBtn} aria-label="الشهر التالي" disabled={offset === 17} onClick={() => setOffset(offset + 1)}><Icon name="chevL" /></button>
      </div>
      <div className={x.days} role="group" aria-label={`أيام ${title}`}>
        {weekDays.map((d) => (
          <span key={d} className={x.dow}>{d}</span>
        ))}
        {Array.from({ length: first.getDay() }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const iso = `${y}-${pad(m + 1)}-${pad(i + 1)}`;
          const past = iso <= today;
          const mine = booking?.hallId === hallId && booking.date === iso;
          const free = isFree(hallId, iso);
          const state = mine ? 'حجزك' : past ? 'يوم مضى' : free ? 'متاح' : 'محجوز';
          return (
            <button
              key={iso}
              type="button"
              className={`${x.day} ${mine ? x.dayMine : past ? x.dayPast : free ? '' : x.dayBusy}`}
              disabled={past || (locked ? !mine : !free)}
              aria-pressed={value === iso}
              aria-label={`${gDate(iso)}، ${state}`}
              onClick={() => onPick(iso)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <p className={x.legend}>
        <span><i />متاح</span>
        <span><s>12</s> محجوز</span>
        <span><i className={x.kMine} />حجزك</span>
      </p>
    </div>
  );
}

function HallPage({ hall, wedding, booking, go, href, notify, onBook, onCancel, onConfirmed }: Shared & { hall: Hall; onBook: (b: Booking) => void; onCancel: () => void; onConfirmed: (v: boolean) => void }) {
  const [replace, setReplace] = useState(false);
  const [date, setDate] = useState(() => (wedding.date > todayIso() && isFree(hall.id, wedding.date) ? wedding.date : ''));
  const [section, setSection] = useState<Section>('both');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, run] = usePending();
  const mine = booking?.hallId === hall.id;
  const errName = name.trim().length < 3 ? 'اكتب الاسم كاملاً' : '';
  const errPhone = /^05\d{8}$/.test(phone) ? '' : 'رقم الجوال من 10 أرقام ويبدأ بـ 05';
  const errDate = !date ? 'اختر يوماً متاحاً من التقويم' : '';
  const tight = section === 'men' ? hall.men < wedding.men : section === 'women' ? hall.women < wedding.women : !fits(hall, wedding);
  const save = () =>
    run(() => {
      onBook({ hallId: hall.id, date, section, name: name.trim(), phone, ref: `FR-${1000 + (hash(hall.id + date) % 9000)}` });
      notify('حُفظ الطلب. أرسله للقاعة');
    }, 600);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errName || errPhone || errDate) return;
    if (booking) setReplace(true);
    else save();
  };
  const copy = (b: Booking) => {
    const count = b.section === 'men' ? wedding.men : b.section === 'women' ? wedding.women : wedding.men + wedding.women;
    const text = [
      `طلب حجز: ${hall.name}`,
      `التاريخ: ${longDate(b.date)}`,
      `الموافق: ${hijri(b.date)}`,
      `القسم: ${sectionLabel[b.section]}`,
      `الضيوف: ${count} ضيف`,
      `السعر: ${priceText(hallPrice(hall, b.section))}`,
      `الاسم: ${b.name}`,
      `الجوال: ${b.phone}`,
    ].join('\n');
    navigator.clipboard.writeText(text).then(() => notify('نُسخ الطلب'), () => notify('تعذر النسخ', 'err'));
  };
  const shownSection = mine ? booking.section : section;
  const shownDate = mine ? booking.date : date;
  const clauses = (
    <>
      <header className={x.docHead}>
        <h1>طلب حجز قاعة</h1>
        {mine && (
          <div className={x.stamp} role="status">
            <strong>{booking.confirmed ? 'أكدت القاعة' : 'قيد المراجعة'}</strong>
            <bdi dir="ltr">{booking.ref}</bdi>
            <span>{gDate(booking.date, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </div>
        )}
      </header>
      <ol className={x.clauses}>
        <li>
          <h2>القاعة</h2>
          <p><strong>{hall.name}</strong>، {hall.area}، {hall.city}. {ratingText(hall.rating, hall.reviews)}.</p>
          <p>{hall.about}</p>
        </li>
        <li>
          <h2>الموعد</h2>
          <p className={x.fill}>{shownDate ? `${longDate(shownDate)}، الموافق ${hijri(shownDate)}` : 'اختر يوماً من التقويم'}</p>
          {!mine && tried && errDate && <small className={x.err}>{errDate}</small>}
        </li>
        <li>
          <h2>القسم</h2>
          {mine ? (
            <p className={x.fill}>{sectionLabel[shownSection]}</p>
          ) : (
            <fieldset className={x.choices}>
              <legend className={x.srOnly}>القسم المطلوب</legend>
              {(['both', 'men', 'women'] as const).map((k) => (
                <label key={k} className={section === k ? x.choiceOn : ''}>
                  <input type="radio" name="section" checked={section === k} onChange={() => setSection(k)} />
                  <span>{sectionLabel[k]}</span>
                  <b>{priceText(hallPrice(hall, k))}</b>
                </label>
              ))}
            </fieldset>
          )}
        </li>
        <li>
          <h2>السعة</h2>
          {(['men', 'women'] as const).map((k) => (
            <p key={k}>
              {sectionLabel[k]}: {hall[k]} ضيف، وضيوفك <span className={x.pen}>{wedding[k]}</span>
              {wedding[k] > hall[k] && <span className={x.taken}> (يزيد {wedding[k] - hall[k]} عن السعة)</span>}
            </p>
          ))}
          {!mine && tight && <p className={x.taken}>السعة أقل من عدد ضيوفك في هذا الاختيار.</p>}
        </li>
        <li>
          <h2>المشمولات</h2>
          <p>{hall.perks.join('، ')}.</p>
        </li>
        <li>
          <h2>صاحب الطلب</h2>
          {mine ? (
            <p className={x.fill}>{booking.name}، <bdi dir="ltr">{booking.phone}</bdi></p>
          ) : (
            <>
              <label className={x.blank}>
                <span>الاسم</span>
                <input value={name} autoComplete="off" placeholder="الاسم الثلاثي" aria-invalid={tried && !!errName} onChange={(e) => setName(e.target.value)} />
              </label>
              {tried && errName && <small className={x.err}>{errName}</small>}
              <label className={x.blank}>
                <span>رقم الجوال</span>
                <input dir="ltr" inputMode="numeric" value={phone} autoComplete="off" placeholder="05XXXXXXXX" aria-invalid={tried && !!errPhone} onChange={(e) => setPhone(digits(e.target.value).slice(0, 10))} />
              </label>
              {tried && errPhone && <small className={x.err}>{errPhone}</small>}
            </>
          )}
        </li>
        <li>
          <h2>المبلغ التقديري</h2>
          <p className={x.sumTotal}>{priceText(hallPrice(hall, shownSection))}</p>
        </li>
      </ol>
    </>
  );
  return (
    <>
      <Link to={href('halls')} go={() => go('halls')} className={x.back}><Icon name="arrowR" size={16} /> كل القاعات</Link>
      <div className={x.two}>
        <div className={x.side}>
          <h2>تقويم {hall.name}</h2>
          <Calendar hallId={hall.id} month={shownDate || wedding.date} value={shownDate} onPick={setDate} booking={booking} />
          {mine && (
            <>
              <button type="button" className={x.btnPri} onClick={() => copy(booking)}>انسخ للواتساب</button>
              <label className={x.check}>
                <input type="checkbox" checked={!!booking.confirmed} onChange={(e) => onConfirmed(e.target.checked)} />
                <span>أكدت القاعة</span>
              </label>
              <Link to={href('budget')} go={() => go('budget')} className={x.btn}>الميزانية</Link>
              <button type="button" className={x.btnDanger} onClick={() => setConfirm(true)}>ألغ الطلب</button>
            </>
          )}
          <PrintButton />
        </div>
        {mine ? (
          <section className={x.paper}>{clauses}</section>
        ) : (
          <form className={x.paper} onSubmit={submit} noValidate>
            {clauses}
            <div className={x.actions}>
              {booking && <p className={x.muted}>لديك طلب محفوظ، وسيحل هذا مكانه بعد تأكيدك.</p>}
              <button type="submit" className={x.btnPri} disabled={pending}>{pending ? 'جارٍ الحفظ…' : 'احجز'}</button>
            </div>
          </form>
        )}
      </div>
      {replace && booking && (
        <Dialog title="استبدال الطلب السابق" onClose={() => setReplace(false)}>
          <p>سيُحذف طلب {halls.find((h) => h.id === booking.hallId)?.name} وما سُجل عليه من دفعات.</p>
          <div className={x.btnRow}>
            <button type="button" className={x.btnDanger} onClick={() => { setReplace(false); save(); }}>استبدل</button>
            <button type="button" className={x.btn} onClick={() => setReplace(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
      {confirm && (
        <Dialog title="إلغاء طلب الحجز" onClose={() => setConfirm(false)}>
          <p>سيُحذف الطلب من الميزانية مع دفعاته، ويعود حجز القاعة إلى المهام.</p>
          <div className={x.btnRow}>
            <button type="button" className={x.btnDanger} onClick={() => { onCancel(); setConfirm(false); notify('أُلغي طلب الحجز'); }}>ألغ الطلب</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function VendorsPage({ start, guests, list, chosen, toggle, choose }: { start: string; guests: number; list: string[]; chosen: Partial<Record<VCat, string>>; toggle: (id: string) => void; choose: (v: Vendor) => void }) {
  const [cat, setCat] = useState<VCat>(() => vcats.find((c) => c === start) ?? 'decor');
  const [city, setCity] = useState('');
  const [q, setQ] = useState('');
  const found = vendors.filter((v) => v.cat === cat && (!city || v.city === city) && `${v.name} ${v.city} ${v.note}`.includes(q.trim()));
  const short = vendors.filter((v) => list.includes(v.id));
  return (
    <div className={x.two}>
      <section className={x.paper}>
        <header className={x.docHead}>
          <h1>عروض الموردين</h1>
          <p className={x.muted}>الضيافة محسوبة على <b className={x.pen}>{guests}</b> ضيف</p>
        </header>
        <div className={x.tabs} role="group" aria-label="نوع المورد">
          {vcats.map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {chosen[c] && <Icon name="check" size={14} />}{catLabel[c]}
            </button>
          ))}
        </div>
        <div className={x.toolbar}>
          <label className={x.field}>
            <span>ابحث بالاسم</span>
            <input className={x.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <label className={x.field}>
            <span>المدينة</span>
            <select className={x.input} value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">كل المدن</option>
              {['الرياض', 'جدة', 'الدمام'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        {found.length === 0 ? (
          <Blank title="لا يوجد مورد مطابق" action={<button type="button" className={x.btn} onClick={() => { setQ(''); setCity(''); }}>امسح البحث</button>} />
        ) : (
          <div className={x.scroll}>
            <table className={`${x.table} ${x.quotes}`}>
              <thead>
                <tr><th>المورد</th><th className={x.end}>سعر الوحدة</th><th className={x.end}>لضيوفك</th><th>القرار</th></tr>
              </thead>
              <tbody>
                {found.map((v) => (
                  <tr key={v.id}>
                    <td className={x.lead}>
                      <strong>{v.name}</strong>
                      <small>{v.city}{v.note && `، ${v.note}`}. {ratingText(v.rating)}</small>
                      <small className={x.phone}>{v.phone ? <a href={`tel:${v.phone}`} dir="ltr">{v.phone}</a> : 'بدون رقم'}</small>
                    </td>
                    <td data-label="سعر الوحدة" className={x.end}>{sar(v.price)}{v.perGuest && <small>للشخص</small>}</td>
                    <td data-label="لضيوفك" className={x.end}>{v.perGuest && !guests ? 'أدخل عدد الضيوف' : sar(vendorCost(v, guests))}</td>
                    <td className={x.decide}>
                      <button type="button" className={chosen[v.cat] === v.id ? x.btn : x.btnPri} onClick={() => choose(v)}>
                        {chosen[v.cat] === v.id ? 'ألغ الاعتماد' : 'اعتمد'}
                      </button>
                      <button type="button" className={x.textBtn} aria-pressed={list.includes(v.id)} onClick={() => toggle(v.id)}>
                        {list.includes(v.id) ? 'في القائمة' : 'أضف للقائمة'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <div className={x.side}>
        <h2>القائمة المختصرة</h2>
        {short.length === 0 ? (
          <p className={x.muted}>القائمة فارغة. أضف موردين لمقارنة الأسعار.</p>
        ) : (
          vcats.map((c) => {
            const rows = short.filter((v) => v.cat === c).sort((a, b) => vendorCost(a, guests) - vendorCost(b, guests));
            return rows.length === 0 ? null : (
              <div key={c}>
                <h3>{catLabel[c]}</h3>
                <ul className={x.shortlist}>
                  {rows.map((v) => (
                    <li key={v.id}>
                      <span>{v.name}{chosen[c] === v.id && <em> (معتمد)</em>}</span>
                      <b>{sar(vendorCost(v, guests))}</b>
                      <button type="button" className={x.iconBtn} aria-label={`إزالة ${v.name} من القائمة`} onClick={() => toggle(v.id)}><Icon name="x" size={14} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
        <PrintButton />
      </div>
    </div>
  );
}

interface Line extends Expense { manual: boolean }

const rest = (l: Line) => Math.max(0, Math.round((l.amount - l.paid) * 100) / 100);
const isLate = (l: Line) => rest(l) > 0 && !!l.due && l.due < todayIso();
const sum = (list: Line[], of: (l: Line) => number) => Math.round(list.reduce((a, l) => a + of(l), 0) * 100) / 100;
const byDue = (a: Line, b: Line) => Number(rest(a) === 0) - Number(rest(b) === 0) || (a.due || '9999').localeCompare(b.due || '9999');

function budgetText(lines: Line[]) {
  return [
    'ميزانية الفرح',
    ...lines.map((l) => `• ${l.title}: ${money(l.amount)}، المتبقي ${money(rest(l))}${l.due && rest(l) ? `، يستحق ${gDate(l.due)}` : ''}`),
    `المدفوع: ${money(sum(lines, (l) => l.paid))}`,
    `المتبقي: ${money(sum(lines, rest))}`,
  ].join('\n');
}

function downloadCsv(lines: Line[]) {
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [['بند', 'فئة', 'مبلغ', 'مدفوع', 'باقي', 'استحقاق'], ...lines.map((l) => [l.title, catLabel[l.cat], l.amount, l.paid, rest(l), l.due])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'farah-budget.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function PayDialog({ line, onClose, onSave }: { line: Line; onClose: () => void; onSave: (p: Payment) => void }) {
  const [value, setValue] = useState(() => String(rest(line)));
  const [due, setDue] = useState(line.due);
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(value || 0);
    if (!Number.isFinite(n)) return setError('اكتب مبلغاً صحيحاً');
    if (n > rest(line)) return setError(`المبلغ أكبر من المتبقي ${money(rest(line))}`);
    onSave({ paid: Math.round((line.paid + n) * 100) / 100, due });
  };
  return (
    <Dialog title="سجّل دفعة" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <p>{line.title}. المتبقي {money(rest(line))}</p>
        <label className={x.field}>
          <span>مبلغ الدفعة (ر.س)</span>
          <input className={x.input} type="text" inputMode="decimal" value={value} aria-invalid={!!error} onChange={(e) => setValue(decimal(e.target.value))} />
          {error && <small className={x.err}>{error}</small>}
        </label>
        <label className={x.field}>
          <span>المتبقي يستحق في</span>
          <input className={x.input} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        <div className={x.btnRow}>
          <button type="submit" className={x.btnPri}>سجّل</button>
          {line.paid > 0 && <button type="button" className={x.btn} onClick={() => onSave({ paid: 0, due })}>صفّر المدفوع</button>}
        </div>
      </form>
    </Dialog>
  );
}

function BudgetPage({ total, setTotal, lines, onAdd, onPay, onRemove, notify, go, href }: { total: number; setTotal: (n: number) => void; lines: Line[]; onAdd: (e: Expense) => void; onPay: (id: string, p: Payment) => void; onRemove: (id: string) => void; notify: Shared['notify']; go: Shared['go']; href: Shared['href'] }) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidNow, setPaidNow] = useState('');
  const [due, setDue] = useState('');
  const [cat, setCat] = useState<Cat>('attire');
  const [tried, setTried] = useState(false);
  const [paying, setPaying] = useState<Line | null>(null);
  const spent = sum(lines, (l) => l.amount);
  const paid = sum(lines, (l) => l.paid);
  const owed = sum(lines, rest);
  const late = sum(lines.filter(isLate), rest);
  const left = Math.round((total - spent) * 100) / 100;
  const errTitle = title.trim().length < 2 ? 'اكتب وصف المصروف' : '';
  const errAmount = Number(amount) > 0 ? '' : 'اكتب مبلغاً أكبر من صفر';
  const errPaid = !Number.isFinite(Number(paidNow || 0)) ? 'اكتب مبلغاً صحيحاً' : Number(paidNow || 0) > Number(amount || 0) ? 'المدفوع أكبر من المبلغ' : '';
  const copy = () => navigator.clipboard.writeText(budgetText([...lines].sort(byDue))).then(() => notify('نُسخت الميزانية'), () => notify('تعذر النسخ', 'err'));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errTitle || errAmount || errPaid) return;
    onAdd({ id: uid(), cat, title: title.trim(), amount: Number(amount), paid: Number(paidNow || 0), due });
    setTitle('');
    setAmount('');
    setPaidNow('');
    setDue('');
    setTried(false);
  };
  return (
    <div className={x.two}>
      <section className={x.paper}>
        <header className={x.docHead}>
          <h1>كشف مصاريف الفرح</h1>
          <p className={x.muted}>المبالغ بالريال السعودي{late ? <span className={x.taken}>، منها متأخر {money(late)}</span> : ''}</p>
        </header>
        {lines.length === 0 && <Blank title="لا مصروفات بعد" action={<button type="button" className={x.btnPri} onClick={() => document.getElementById('farah-expense')?.focus()}>أضف أول مصروف</button>} />}
        <div className={x.scroll}>
          <table className={`${x.table} ${x.statement}`}>
            <thead>
              <tr><th>البند</th><th className={x.end}>المقترح</th><th className={x.end}>الملتزم به</th><th className={x.end}>المدفوع</th></tr>
            </thead>
            {cats.map((c) => {
              const group = lines.filter((l) => l.cat === c).sort(byDue);
              const used = sum(group, (l) => l.amount);
              const plan = Math.round((total * share[c]) / 100);
              return (
                <tbody key={c}>
                  <tr className={x.group}>
                    <th scope="rowgroup" className={x.lead}>{catLabel[c]}{total > 0 && used > plan && <small className={x.over}>أعلى من المقترح بـ {money(used - plan)}</small>}</th>
                    <td data-label="المقترح" className={x.end}>{money(plan)}</td>
                    <td data-label="الملتزم به" className={`${x.end} ${total > 0 && used > plan ? x.over : ''}`}>{money(used)}</td>
                    <td data-label="المدفوع" className={x.end}>{money(sum(group, (l) => l.paid))}</td>
                  </tr>
                  {group.map((l) => (
                    <tr key={l.id}>
                      <td className={x.lead}>
                        <span>{l.title}</span>
                        <small className={isLate(l) ? x.over : ''}>
                          {!l.amount ? (l.cat === 'hall' ? 'السعر عند الطلب' : 'أدخل عدد الضيوف لحساب المبلغ') : rest(l) > 0 ? `${isLate(l) ? 'متأخر، ' : ''}المتبقي ${money(rest(l))}${l.due ? `، يستحق ${gDate(l.due)}` : ''}` : 'مدفوع'}
                        </small>
                        <span className={x.lineActions}>
                          {l.amount > 0 && <button type="button" className={x.textBtn} onClick={() => setPaying(l)}>{rest(l) > 0 ? 'سجّل دفعة' : 'عدّل الدفعة'}</button>}
                          {l.manual ? (
                            <button type="button" className={x.iconBtn} aria-label={`حذف ${l.title}`} onClick={() => onRemove(l.id)}><Icon name="trash" size={16} /></button>
                          ) : (
                            <Link to={l.cat === 'hall' ? href('hall', l.id.slice(5)) : href('vendors', l.cat)} go={() => (l.cat === 'hall' ? go('hall', l.id.slice(5)) : go('vendors', l.cat))} className={x.textBtn}>
                              {l.cat === 'hall' ? 'طلب الحجز' : 'العرض'}<span className={x.srOnly}> {l.title}</span>
                            </Link>
                          )}
                        </span>
                      </td>
                      <td className={x.none} />
                      <td data-label="الملتزم به" className={`${x.end} ${x.pen}`}>{l.cat === 'hall' ? priceText(l.amount) : money(l.amount)}</td>
                      <td data-label="المدفوع" className={`${x.end} ${x.pen}`}>{money(l.paid)}</td>
                    </tr>
                  ))}
                </tbody>
              );
            })}
            <tfoot>
              <tr>
                <th scope="row" className={x.lead}>الإجمالي</th>
                <td data-label="السقف" className={x.end}>{money(total)}</td>
                <td data-label="الملتزم به" className={x.end}>{money(spent)}</td>
                <td data-label="المدفوع" className={x.end}>{money(paid)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <dl className={x.balance}>
          <div><dt>الباقي على الموردين</dt><dd>{money(owed)}</dd></div>
          {total > 0 && <div className={left < 0 ? x.over : ''}><dt>{left < 0 ? 'تجاوزت الميزانية بمقدار' : 'المتبقي من الميزانية'}</dt><dd>{money(Math.abs(left))}</dd></div>}
        </dl>
      </section>
      <div className={x.side}>
        <label className={x.field}>
          <span>سقف الميزانية (ر.س)</span>
          <input className={x.input} type="text" inputMode="numeric" value={total || ''} onChange={(e) => setTotal(Number(digits(e.target.value)))} />
        </label>
        <div className={x.btnRow}>
          <button type="button" className={x.btn} disabled={!lines.length} onClick={copy}>انسخ للواتساب</button>
          <button type="button" className={x.btn} disabled={!lines.length} onClick={() => downloadCsv([...lines].sort(byDue))}>نزّل CSV</button>
          <PrintButton />
        </div>
        <h2>إضافة مصروف</h2>
        <form className={x.stack} onSubmit={submit} noValidate>
          <label className={x.field}>
            <span>الوصف</span>
            <input id="farah-expense" className={x.input} value={title} placeholder="مثال: البشت" aria-invalid={tried && !!errTitle} onChange={(e) => setTitle(e.target.value)} />
            {tried && errTitle && <small className={x.err}>{errTitle}</small>}
          </label>
          <label className={x.field}>
            <span>المبلغ (ر.س)</span>
            <input className={x.input} type="text" inputMode="decimal" value={amount} aria-invalid={tried && !!errAmount} onChange={(e) => setAmount(decimal(e.target.value))} />
            {tried && errAmount && <small className={x.err}>{errAmount}</small>}
          </label>
          <label className={x.field}>
            <span>المدفوع (ر.س)</span>
            <input className={x.input} type="text" inputMode="decimal" value={paidNow} aria-invalid={tried && !!errPaid} onChange={(e) => setPaidNow(decimal(e.target.value))} />
            {tried && errPaid && <small className={x.err}>{errPaid}</small>}
          </label>
          <label className={x.field}>
            <span>يستحق في</span>
            <input className={x.input} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label className={x.field}>
            <span>الفئة</span>
            <select className={x.input} value={cat} onChange={(e) => setCat(e.target.value as Cat)}>
              {cats.map((c) => (
                <option key={c} value={c}>{catLabel[c]}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={x.btnPri}>أضف المصروف</button>
        </form>
      </div>
      {paying && <PayDialog line={paying} onClose={() => setPaying(null)} onSave={(p) => { onPay(paying.id, p); setPaying(null); notify('حُفظت الدفعة'); }} />}
    </div>
  );
}

function Estimator({ est, setEst, onApply }: { est: Estimate; setEst: (e: Estimate) => void; onApply: (men: number, women: number) => void }) {
  const calc = (k: 'men' | 'women') => Math.round(est.groups.reduce((a, g) => a + g[k], 0) * (1 + est.companions) * (est.rate / 100));
  const men = calc('men');
  const women = calc('women');
  const setGroup = (id: string, k: 'men' | 'women', v: string) =>
    setEst({ ...est, groups: est.groups.map((g) => (g.id === id ? { ...g, [k]: Math.max(0, Math.min(999, Number(v) || 0)) } : g)) });
  return (
    <section className={x.estimate}>
      <h2>تقدير الضيوف</h2>
      <p className={x.muted}>عدد الدعوات، والمرافقون، ونسبة الحضور.</p>
      <table className={x.groups}>
        <thead>
          <tr><th>الفئة</th><th>رجال</th><th>نساء</th></tr>
        </thead>
        <tbody>
          {est.groups.map((g) => (
            <tr key={g.id}>
              <td>{g.label}</td>
              {(['men', 'women'] as const).map((k) => (
                <td key={k}>
                  <input className={x.input} type="text" inputMode="numeric" aria-label={`دعوات ${g.label}، ${k === 'men' ? 'رجال' : 'نساء'}`} value={g[k] || ''} onChange={(e) => setGroup(g.id, k, digits(e.target.value))} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot role="status">
          <tr><td>المتوقع حضوره</td><td>{fmt(men)}</td><td>{fmt(women)}</td></tr>
        </tfoot>
      </table>
      <label className={x.range}>
        <span>مرافقون لكل دعوة: <b>{est.companions}</b></span>
        <input type="range" min={0} max={3} step={0.5} value={est.companions} onChange={(e) => setEst({ ...est, companions: Number(e.target.value) })} />
      </label>
      <label className={x.range}>
        <span>نسبة الحضور: <b>{est.rate}%</b></span>
        <input type="range" min={40} max={100} step={5} value={est.rate} onChange={(e) => setEst({ ...est, rate: Number(e.target.value) })} />
      </label>
      <button type="button" className={x.btnPri} disabled={men + women === 0} onClick={() => onApply(men, women)}>اعتمد العدد</button>
    </section>
  );
}

function PlanPage({ booking, onSync, go, href, wedding, tasks, isDone, auto, onToggle, onAdd, onRemove, estimator }: { booking: Booking | null; onSync: () => void; go: Shared['go']; href: Shared['href']; wedding: Wedding; tasks: Task[]; isDone: (id: string) => boolean; auto: string[]; onToggle: (id: string) => void; onAdd: (t: Task) => void; onRemove: (id: string) => void; estimator: ReactNode }) {
  const [title, setTitle] = useState('');
  const [before, setBefore] = useState(14);
  const [hide, setHide] = useState(false);
  const [error, setError] = useState('');
  const today = todayIso();
  const left = daysBetween(today, wedding.date);
  const done = tasks.filter((t) => isDone(t.id)).length;
  const rows = [...tasks].sort((a, b) => b.before - a.before).filter((t) => !hide || !isDone(t.id));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) return setError('اكتب المهمة بثلاثة أحرف على الأقل');
    onAdd({ id: `t-${uid()}`, title: title.trim(), before });
    setTitle('');
    setError('');
  };
  return (
    <div className={x.two}>
      <section className={x.paper}>
        <header className={x.docHead}>
          <h1>جدول التحضير</h1>
          <p>{left < 0 ? 'مضى الموعد' : left === 0 ? 'ليلة الفرح اليوم' : `بقي على الفرح ${days(left)}`}، <span className={x.pen}>{longDate(wedding.date)}</span></p>
          <p className={x.muted}>أُنجز {done} من {tasks.length}</p>
          {left < 0 && <Link to={href('halls')} go={() => go('halls')} className={x.btn}>غيّر الموعد</Link>}
        </header>
        {booking && booking.date !== wedding.date && (
          <p className={x.warn} role="alert">
            موعد البحث يختلف عن موعد حجزك ({longDate(booking.date)}).
            <button type="button" className={x.btn} onClick={onSync}>استخدم موعد الحجز</button>
          </p>
        )}
        <label className={x.check}>
          <input type="checkbox" checked={hide} onChange={() => setHide(!hide)} />
          <span>إخفاء المنجز</span>
        </label>
        {rows.length === 0 ? (
          <Blank title="كل المهام منجزة" hint="أظهر المنجز أو أضف مهمة." />
        ) : (
          <div className={x.scroll}>
            <table className={`${x.table} ${x.tasks}`}>
              <thead>
                <tr><th>المهمة</th><th>التاريخ</th><th><span className={x.srOnly}>حذف</span></th></tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const due = addDays(wedding.date, -t.before);
                  const ok = isDone(t.id);
                  const late = !ok && due < today;
                  return (
                    <tr key={t.id} className={ok ? x.done : late ? x.late : ''}>
                      <td>
                        <label className={x.check}>
                          <input type="checkbox" checked={ok} disabled={auto.includes(t.id)} onChange={() => onToggle(t.id)} />
                          <span>
                            <b>{t.title}</b>
                            <small>{beforeWedding(t.before)}{late && '، متأخرة'}{auto.includes(t.id) && '، أُنجزت من حجوزاتك'}</small>
                          </span>
                        </label>
                      </td>
                      <td>{gDate(due)}</td>
                      <td><button type="button" className={x.iconBtn} aria-label={`حذف مهمة ${t.title}`} onClick={() => onRemove(t.id)}><Icon name="trash" size={16} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <form className={x.addTask} onSubmit={submit} noValidate>
          <label className={x.field}>
            <span>مهمة جديدة</span>
            <input className={x.input} value={title} aria-invalid={!!error} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: رتّب سكن الأقارب القادمين" />
          </label>
          <label className={x.field}>
            <span>موعدها</span>
            <select className={x.input} value={before} onChange={(e) => setBefore(Number(e.target.value))}>
              {[90, 45, 14, 3].map((n) => (
                <option key={n} value={n}>{beforeWedding(n)}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={x.btn}>أضف</button>
          {error && <small className={x.err}>{error}</small>}
        </form>
      </section>
      <div className={x.side}>
        {estimator}
        <PrintButton />
      </div>
    </div>
  );
}

const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'halls', label: 'القاعات', icon: 'building' },
  { id: 'vendors', label: 'الموردون', icon: 'camera' },
  { id: 'budget', label: 'الميزانية', icon: 'wallet' },
  { id: 'plan', label: 'المهام', icon: 'calendar' },
];

export default function Farah() {
  const { page, param, go, href } = useRoute('farah', pages, pages[0]);
  const [toast, notify] = useToast();
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  const [wedding, setWedding] = usePersisted<Wedding>('farah:wedding', seedWedding);
  const [booking, setBooking] = usePersisted<Booking | null>('farah:booking', null);
  const [short, setShort] = usePersisted<string[]>('farah:short', ['p1']);
  const [chosen, setChosen] = usePersisted<Partial<Record<VCat, string>>>('farah:chosen', {});
  const [expenses, setExpenses] = usePersisted<Expense[]>('farah:expenses2', seedExpenses);
  const [pay, setPay] = usePersisted<Record<string, Payment>>('farah:payments', {});
  const [total, setTotal] = usePersisted<number>('farah:total3', 108500);
  // bumped to remount the page after its records are cleared
  const [round, setRound] = useState(0);
  const [tasks, setTasks] = usePersisted<Task[]>('farah:tasks', seedTasks);
  const [checked, setChecked] = usePersisted<string[]>('farah:done', ['budget']);
  const [est, setEst] = usePersisted<Estimate>('farah:estimate2', seedEstimate);

  const guests = wedding.men + wedding.women;
  const hall = halls.find((h) => h.id === param);
  const without = (...ids: (string | undefined)[]) => Object.fromEntries(Object.entries(pay).filter(([k]) => !ids.includes(k)));
  const withoutHall = () => Object.fromEntries(Object.entries(pay).filter(([k]) => !k.startsWith('hall-')));
  const payment = (id: string): Payment => pay[id] ?? { paid: 0, due: '' };
  const booked = booking ? halls.find((h) => h.id === booking.hallId) : undefined;
  const auto = [...(booking ? ['hall'] : []), ...vcats.filter((c) => chosen[c])];
  const isDone = (id: string) => auto.includes(id) || checked.includes(id);

  const lines: Line[] = [
    ...(booking && booked ? [{ id: `hall-${booked.id}`, cat: 'hall' as const, title: booked.name, amount: hallPrice(booked, booking.section), ...payment(`hall-${booked.id}`), manual: false }] : []),
    ...vendors.filter((v) => chosen[v.cat] === v.id).map((v) => ({ id: v.id, cat: v.cat, title: v.name, amount: vendorCost(v, guests), ...payment(v.id), manual: false })),
    ...expenses.map((e) => ({ ...e, manual: true })),
  ];

  const titles: Record<Page, string> = { halls: 'القاعات', hall: hall?.name ?? 'القاعة', vendors: 'الموردون', budget: 'الميزانية', plan: 'المهام' };
  useTitle(`فرح · ${titles[page]}`);
  const shared: Shared = { wedding, booking, go, href, notify };

  // Drops the seeded records and keeps what the visitor booked, chose or typed.
  useStartBlank(() => {
    const sampleExpense = /^e[1-7]$/;
    const sample = { ...seedWedding(), total: 108500 };
    setExpenses((list) => list.filter((e) => !sampleExpense.test(e.id)));
    setShort((list) => list.filter((id) => id !== 'p1' || chosen.photo === id));
    setChecked((list) => list.filter((id) => id !== 'budget'));
    setEst((e) => ({ ...e, groups: e.groups.map((g) => (seedEstimate.groups.some((s) => s.id === g.id && s.men === g.men && s.women === g.women) ? { ...g, men: 0, women: 0 } : g)) }));
    setWedding((w) => ({ ...w, men: w.men === sample.men ? 0 : w.men, women: w.women === sample.women ? 0 : w.women }));
    setTotal((n) => (n === sample.total ? 0 : n));
    setUndo(null);
    setRound((n) => n + 1);
  });
  // drop a pending undo on page change so it never restores stale data
  const [undoPage, setUndoPage] = useState(page);
  if (undoPage !== page) {
    setUndoPage(page);
    setUndo(null);
  }
  const current = page === 'hall' ? 'halls' : page;
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((i) => i !== id) : [...list, id]);
  const left = daysBetween(todayIso(), wedding.date);

  const links = nav.map((n) => (
    <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={current === n.id} className={x.navLink}>
      <Icon name={n.icon} size={18} />
      <span>{n.label}</span>
    </Link>
  ));

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('halls')} go={() => go('halls')} className={x.brand}>
          <span>فرح</span>
        </Link>
        <nav className={x.nav} aria-label="أقسام التطبيق">{links}</nav>
        <Link to={href('plan')} go={() => go('plan')} className={x.when}>
          {left < 0 ? 'مضى الموعد' : left === 0 ? 'الليلة' : `بقي ${days(left)}`}
        </Link>
      </header>

      <main className={x.main} key={`${page}/${param}/${round}`}>
        {page === 'halls' && <HallsPage {...shared} setWedding={setWedding} />}
        {page === 'hall' &&
          (hall ? (
            <HallPage
              {...shared}
              hall={hall}
              onBook={(b) => {
                setBooking(b);
                setPay(withoutHall());
                setWedding({ ...wedding, date: b.date });
              }}
              onCancel={() => {
                setBooking(null);
                setPay(withoutHall());
              }}
              onConfirmed={(v) => booking && setBooking({ ...booking, confirmed: v })}
            />
          ) : (
            <>
              <h1>القاعة غير موجودة</h1>
              <Blank title="لم نجد هذه القاعة" action={<Link to={href('halls')} go={() => go('halls')} className={x.btn}>العودة إلى القاعات</Link>} />
            </>
          ))}
        {page === 'vendors' && (
          <VendorsPage
            start={param}
            guests={guests}
            list={short}
            chosen={chosen}
            toggle={(id) => setShort(flip(short, id))}
            choose={(v) => {
              const off = chosen[v.cat] === v.id;
              setChosen({ ...chosen, [v.cat]: off ? undefined : v.id });
              setPay(without(v.id, chosen[v.cat]));
              if (!off && !short.includes(v.id)) setShort([...short, v.id]);
              notify(off ? 'أُلغي الاعتماد وحُذف من الميزانية' : 'اعتُمد وأضيف للميزانية');
            }}
          />
        )}
        {page === 'budget' && (
          <BudgetPage
            total={total}
            setTotal={setTotal}
            lines={lines}
            onAdd={(e) => {
              setExpenses([...expenses, e]);
              setUndo(null);
              notify('أضيف المصروف');
            }}
            onPay={(id, p) => {
              setUndo(null);
              if (expenses.some((e) => e.id === id)) setExpenses(expenses.map((e) => (e.id === id ? { ...e, ...p } : e)));
              else setPay({ ...pay, [id]: p });
            }}
            notify={notify}
            go={go}
            href={href}
            onRemove={(id) => {
              setExpenses(expenses.filter((e) => e.id !== id));
              setUndo({ text: 'حُذف المصروف', run: () => setExpenses(expenses) });
            }}
          />
        )}
        {page === 'plan' && (
          <PlanPage
            booking={booking}
            onSync={() => booking && setWedding({ ...wedding, date: booking.date })}
            go={go}
            href={href}
            wedding={wedding}
            tasks={tasks}
            auto={auto}
            isDone={isDone}
            onToggle={(id) => setChecked(flip(checked, id))}
            onAdd={(t) => {
              setTasks([...tasks, t]);
              setUndo(null);
              notify('أضيفت المهمة');
            }}
            onRemove={(id) => {
              setTasks(tasks.filter((t) => t.id !== id));
              setUndo({ text: 'حُذفت المهمة', run: () => setTasks(tasks) });
            }}
            estimator={
              <Estimator
                est={est}
                setEst={setEst}
                onApply={(men, women) => {
                  setWedding({ ...wedding, men, women });
                  notify('اعتُمد عدد الضيوف');
                }}
              />
            }
          />
        )}
      </main>

      {undo && (
        <div className={x.undo} role="status">
          <span>{undo.text}</span>
          <button type="button" className={x.btn} onClick={() => { undo.run(); setUndo(null); }}>تراجع</button>
          <button type="button" className={x.iconBtn} aria-label="إغلاق" onClick={() => setUndo(null)}><Icon name="x" size={14} /></button>
        </div>
      )}
      <nav className={x.dock} aria-label="التنقل السفلي">{links}</nav>
      <div className={x.toastHost}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}
