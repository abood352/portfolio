import '@fontsource/el-messiri/400.css';
import '@fontsource/el-messiri/500.css';
import '@fontsource/el-messiri/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import { arCount, Empty, gDate, hijri, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, Dialog, Link, s, Toast } from '../ui';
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
  note: string;
}
interface Wedding { date: string; men: number; women: number }
interface Booking { hallId: string; date: string; section: Section; name: string; phone: string; ref: string }
interface Expense { id: string; cat: Cat; title: string; amount: number; paid: boolean }
interface Task { id: string; title: string; before: number }
interface Group { id: string; label: string; men: number; women: number }
interface Estimate { groups: Group[]; companions: number; rate: number }

const halls: Hall[] = [
  { id: 'lulua', name: 'قاعة اللؤلؤة الملكية', city: 'الرياض', area: 'حي الياسمين', men: 350, women: 450, price: 38000, rating: 4.8, about: 'قاعة واسعة بسقف مرتفع وثريات كريستالية، مع ممر عرائسي طويل ومدخل منفصل لكل قسم.', perks: ['جناح خاص للعروس', 'مواقف لمئتي سيارة', 'نظام صوت وإضاءة', 'مصلى في كل قسم'] },
  { id: 'nakheel', name: 'قصر النخيل للاحتفالات', city: 'الرياض', area: 'طريق الخرج', men: 500, women: 600, price: 52000, rating: 4.6, about: 'قصر أفراح بحديقة نخيل مضاءة، مناسب للأعداد الكبيرة والعشاء المفتوح.', perks: ['حديقة خارجية', 'مطبخ تجهيز كبير', 'جناح خاص للعروس', 'خدمة اصطفاف سيارات'] },
  { id: 'yasmin', name: 'دار الياسمين', city: 'جدة', area: 'حي الشاطئ', men: 150, women: 220, price: 21000, rating: 4.7, about: 'قاعة هادئة قريبة من البحر بطابع حجازي ورواشين خشبية، للأفراح العائلية المتوسطة.', perks: ['شرفة تطل على البحر', 'غرفة للضيافة', 'كوشة أساسية ضمن السعر'] },
  { id: 'warda', name: 'قاعة الوردة الدمشقية', city: 'جدة', area: 'حي الروضة', men: 250, women: 320, price: 29500, rating: 4.4, about: 'تصميم دائري يمنح كل الطاولات رؤية واضحة للمنصة، مع إضاءة دافئة.', perks: ['منصة دائرية', 'شاشتا عرض', 'مصلى في كل قسم'] },
  { id: 'sharq', name: 'استراحة ليالي الشرق', city: 'الدمام', area: 'حي الفيصلية', men: 120, women: 160, price: 12500, rating: 4.2, about: 'خيار اقتصادي للأفراح الصغيرة والملكة، بجلسات داخلية وخارجية.', perks: ['جلسة تراثية', 'مواقف واسعة', 'مطبخ صغير'] },
  { id: 'murjan', name: 'قاعة المرجان', city: 'الدمام', area: 'الواجهة البحرية', men: 300, women: 380, price: 33000, rating: 4.5, about: 'واجهة زجاجية على الخليج وقاعتان متجاورتان يمكن حجز إحداهما أو كلتيهما.', perks: ['إطلالة بحرية', 'جناح خاص للعروس', 'نظام صوت وإضاءة'] },
];

const vendors: Vendor[] = [
  { id: 'd1', cat: 'decor', name: 'كوشة الأميرة', city: 'الرياض', price: 9500, perGuest: false, rating: 4.7, note: 'كوشة ورد طبيعي مع ممر مضاء' },
  { id: 'd2', cat: 'decor', name: 'بيت الزهر للتنسيق', city: 'جدة', price: 7200, perGuest: false, rating: 4.5, note: 'طابع كلاسيكي بألوان العاج والذهب' },
  { id: 'd3', cat: 'decor', name: 'ظلال المسرح', city: 'الدمام', price: 5800, perGuest: false, rating: 4.3, note: 'منصة حديثة بخلفية قماشية وإضاءة' },
  { id: 'c1', cat: 'catering', name: 'مطابخ سفرة الكرم', city: 'الرياض', price: 85, perGuest: true, rating: 4.8, note: 'ذبائح ومقبلات وحلا للشخص' },
  { id: 'c2', cat: 'catering', name: 'ضيافة المذاق', city: 'جدة', price: 70, perGuest: true, rating: 4.4, note: 'بوفيه حجازي مع ركن القهوة' },
  { id: 'c3', cat: 'catering', name: 'مائدة الخليج', city: 'الدمام', price: 62, perGuest: true, rating: 4.2, note: 'بوفيه بحري وشعبي للشخص' },
  { id: 'p1', cat: 'photo', name: 'عدسة الذكرى', city: 'الرياض', price: 6500, perGuest: false, rating: 4.9, note: 'مصورة ومصور، ألبوم وفيلم قصير' },
  { id: 'p2', cat: 'photo', name: 'استوديو لحظة', city: 'جدة', price: 4800, perGuest: false, rating: 4.6, note: 'تغطية كاملة للقسمين وألبوم' },
  { id: 'p3', cat: 'photo', name: 'إطار العمر', city: 'الدمام', price: 3900, perGuest: false, rating: 4.3, note: 'تغطية أربع ساعات وصور رقمية' },
];

const catLabel: Record<Cat, string> = { hall: 'القاعة', decor: 'الكوشة والتنسيق', catering: 'الضيافة', photo: 'التصوير', attire: 'الملابس والزينة', invites: 'الدعوات', other: 'متفرقات' };
const share: Record<Cat, number> = { hall: 36, catering: 30, decor: 10, photo: 7, attire: 11, invites: 2, other: 4 };
const cats = Object.keys(catLabel) as Cat[];
const vcats: VCat[] = ['decor', 'catering', 'photo'];
const sectionLabel: Record<Section, string> = { men: 'قسم الرجال', women: 'قسم النساء', both: 'القسمان معاً' };
const sectionFactor: Record<Section, number> = { men: 0.6, women: 0.7, both: 1 };
const weekDays = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

const seedTasks: Task[] = [
  { id: 'budget', title: 'تحديد ميزانية الفرح مع العائلتين', before: 180 },
  { id: 'hall', title: 'حجز القاعة', before: 150 },
  { id: 'catering', title: 'اختيار متعهد الضيافة', before: 100 },
  { id: 'decor', title: 'الاتفاق على الكوشة والتنسيق', before: 80 },
  { id: 'photo', title: 'حجز المصور أو المصورة', before: 70 },
  { id: 'dress', title: 'تفصيل الفستان والبشت', before: 60 },
  { id: 'cards', title: 'إرسال بطاقات الدعوة', before: 30 },
  { id: 'confirm', title: 'تأكيد المواعيد مع جميع المزودين', before: 7 },
  { id: 'bag', title: 'تجهيز حقيبة ليلة الفرح', before: 2 },
];

const seedWedding = (): Wedding => ({ date: addDays(todayIso(), 112), men: 180, women: 240 });
const seedExpenses: Expense[] = [
  { id: 'e1', cat: 'attire', title: 'عربون تفصيل الفستان', amount: 4500, paid: true },
  { id: 'e2', cat: 'invites', title: 'تصميم بطاقة الدعوة', amount: 650, paid: false },
];
const seedEstimate: Estimate = {
  companions: 1,
  rate: 75,
  groups: [
    { id: 'near', label: 'الأسرة والأقارب المقربون', men: 45, women: 60 },
    { id: 'far', label: 'الأقارب والأنساب', men: 70, women: 85 },
    { id: 'friends', label: 'الأصدقاء', men: 30, women: 35 },
    { id: 'work', label: 'زملاء العمل والجيران', men: 25, women: 20 },
  ],
};

const hash = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 7);
const isFree = (hallId: string, iso: string) => hash(`${hallId}|${iso}`) % 10 > 2;
const pad = (n: number) => String(n).padStart(2, '0');
const hallPrice = (h: Hall, sec: Section) => Math.round(h.price * sectionFactor[sec]);
const fits = (h: Hall, w: Wedding) => h.men >= w.men && h.women >= w.women;
const vendorCost = (v: Vendor, guests: number) => (v.perGuest ? v.price * guests : v.price);
const days = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');

// Native number fields follow the browser locale (Eastern Arabic digits), so these are text fields.
const digits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf)).replace(/\D/g, '');

function Frame({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`${x.frame} ${className}`}>
      {[x.tl, x.tr, x.bl, x.br].map((c) => (
        <svg key={c} className={`${x.corner} ${c}`} viewBox="0 0 40 40" aria-hidden="true">
          <path d="M2 38V14C2 7 7 2 14 2h24M8 30V18c0-6 4-10 10-10h12" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M14 9l5 5-5 5-5-5z" fill="currentColor" />
          <circle cx="23" cy="14" r="1.6" fill="currentColor" />
          <circle cx="14" cy="23" r="1.6" fill="currentColor" />
        </svg>
      ))}
      {children}
    </div>
  );
}

function Arch({ seed }: { seed: string }) {
  const n = hash(seed);
  const lamps = 3 + (n % 3);
  return (
    <svg className={x.arch} viewBox="0 0 240 150" aria-hidden="true">
      <rect width="240" height="150" className={x.archBg} />
      <path d="M45 150V70C45 38 90 34 120 10c30 24 75 28 75 60v80" className={x.archDoor} />
      <path d="M58 150V74c0-24 36-30 62-50 26 20 62 26 62 50v76" className={x.archLine} />
      {Array.from({ length: lamps }, (_, i) => {
        const cx = 75 + (i * 90) / (lamps - 1);
        const y = 62 + ((n + i * 13) % 22);
        return (
          <g key={i} className={x.archLamp}>
            <path d={`M${cx} 30V${y}`} />
            <circle cx={cx} cy={y + 4} r="4" />
          </g>
        );
      })}
      <path d="M30 150c20-26 40-26 60 0M150 150c20-26 40-26 60 0" className={x.archLine} />
      <rect x="96" y="118" width="48" height="32" rx="24" className={x.archSeat} />
    </svg>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className={x.rating}>
      <Icon name="star" size={15} />
      <span className={s.num}>{value.toFixed(1)}</span>
      <span className={x.srOnly}>من 5</span>
    </span>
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
    .filter((h) => (!city || h.city === city) && (!fitOnly || fits(h, wedding)) && (!freeOnly || isFree(h.id, wedding.date)) && (!max || h.price <= max))
    .sort((a, b) => (sort === 'price' ? a.price - b.price : b.rating - a.rating));
  const clear = () => {
    setCity('');
    setFitOnly(false);
    setFreeOnly(false);
    setMax(0);
  };
  const num = (v: string) => Math.max(0, Math.min(2000, Number(v) || 0));
  return (
    <>
      <Frame className={x.hero}>
        <h1>قاعة تتسع لفرحكم كله</h1>
        <p>اكتبوا موعدكم وعدد ضيوفكم، ونعرض لكم القاعات التي تستقبلهم في قسمين مستقلين.</p>
        <div className={x.searchBar}>
          <label className={s.field}>
            <span>موعد الفرح</span>
            <span className={x.date}>
              <input className={s.input} type="date" min={todayIso()} value={wedding.date} onClick={(e) => e.currentTarget.showPicker?.()} onKeyDown={(e) => e.key !== 'Tab' && (e.currentTarget.dataset.typing = '')} onBlur={(e) => delete e.currentTarget.dataset.typing} onChange={(e) => e.target.value && setWedding({ ...wedding, date: e.target.value })} />
              <span aria-hidden="true"><bdi dir="ltr">{wedding.date.split('-').reverse().join('/')}</bdi></span>
            </span>
          </label>
          <label className={s.field}>
            <span>ضيوف قسم الرجال</span>
            <input className={s.input} type="text" inputMode="numeric" value={wedding.men || ''} onChange={(e) => setWedding({ ...wedding, men: num(digits(e.target.value)) })} />
          </label>
          <label className={s.field}>
            <span>ضيوف قسم النساء</span>
            <input className={s.input} type="text" inputMode="numeric" value={wedding.women || ''} onChange={(e) => setWedding({ ...wedding, women: num(digits(e.target.value)) })} />
          </label>
          <label className={s.field}>
            <span>المدينة</span>
            <select className={s.input} value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">كل المدن</option>
              {['الرياض', 'جدة', 'الدمام'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <p className={x.hijri}>{gDate(wedding.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}، الموافق {hijri(wedding.date)}</p>
      </Frame>

      <div className={x.filters}>
        <button type="button" className={x.chip} aria-pressed={fitOnly} onClick={() => setFitOnly(!fitOnly)}>
          {fitOnly && <Icon name="check" size={14} />}تتسع لعددنا
        </button>
        <button type="button" className={x.chip} aria-pressed={freeOnly} onClick={() => setFreeOnly(!freeOnly)}>
          {freeOnly && <Icon name="check" size={14} />}متاحة في موعدنا
        </button>
        <label className={x.inline}>
          <span>السعر حتى</span>
          <select className={s.input} value={max} onChange={(e) => setMax(Number(e.target.value))}>
            <option value={0}>بلا حد</option>
            {[20000, 30000, 40000].map((p) => (
              <option key={p} value={p}>{sar(p)}</option>
            ))}
          </select>
        </label>
        <label className={x.inline}>
          <span>الترتيب</span>
          <select className={s.input} value={sort} onChange={(e) => setSort(e.target.value as 'rating' | 'price')}>
            <option value="rating">الأعلى تقييماً</option>
            <option value="price">الأقل سعراً</option>
          </select>
        </label>
        <span className={x.count} role="status">{list.length ? arCount(list.length, 'قاعة واحدة', 'قاعتان', 'قاعات', 'قاعة') : 'لا نتائج'}</span>
      </div>

      {list.length === 0 ? (
        <Empty icon="search" title="لا توجد قاعة بهذه الشروط" hint="جرّبوا موعداً آخر أو أزيلوا أحد المرشحات." action={<button type="button" className={`${s.btnPrimary} ${x.tap}`} onClick={clear}>مسح المرشحات</button>} />
      ) : (
        <ul className={x.grid}>
          {list.map((h) => {
            const mine = booking?.hallId === h.id;
            const free = isFree(h.id, wedding.date);
            return (
              <li key={h.id} className={x.card}>
                <Arch seed={h.id} />
                <div className={x.cardBody}>
                  <div className={s.spread}>
                    <h2>{h.name}</h2>
                    <Stars value={h.rating} />
                  </div>
                  <p className={x.muted}><Icon name="pin" size={14} /> {h.city}، {h.area}</p>
                  <p className={x.caps}>
                    <span>رجال <b className={s.num}>{h.men}</b></span>
                    <span>نساء <b className={s.num}>{h.women}</b></span>
                  </p>
                  <p className={mine || free ? x.good : x.taken}>
                    <Icon name={mine ? 'heart' : free ? 'check' : 'lock'} size={14} />
                    {mine ? 'هذه قاعتكم المحجوزة' : free ? 'متاحة في موعدكم' : 'محجوزة في موعدكم'}
                  </p>
                  <div className={s.spread}>
                    <strong className={x.price}>{sar(h.price)}</strong>
                    <Link to={href('hall', h.id)} go={() => go('hall', h.id)} className={x.cta}>عرض التقويم</Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Calendar({ hallId, value, onPick, booking }: { hallId: string; value: string; onPick: (iso: string) => void; booking: Booking | null }) {
  const today = todayIso();
  const [offset, setOffset] = useState(() => {
    const a = today.split('-').map(Number);
    const b = value.split('-').map(Number);
    return Math.max(0, Math.min(17, (b[0] - a[0]) * 12 + b[1] - a[1]));
  });
  const [ty, tm] = today.split('-').map(Number);
  const first = new Date(ty, tm - 1 + offset, 1);
  const y = first.getFullYear();
  const m = first.getMonth();
  const length = new Date(y, m + 1, 0).getDate();
  const title = gDate(`${y}-${pad(m + 1)}-01`, { month: 'long', year: 'numeric' });
  return (
    <div className={x.cal}>
      <div className={s.spread}>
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
          const state = mine ? 'حجزكم' : past ? 'يوم مضى' : free ? 'متاح' : 'محجوز';
          return (
            <button
              key={iso}
              type="button"
              className={`${x.day} ${mine ? x.dayMine : past ? x.dayPast : free ? '' : x.dayBusy}`}
              disabled={past || (!free && !mine)}
              aria-pressed={value === iso}
              aria-label={`${gDate(iso)}، ${state}`}
              onClick={() => onPick(iso)}
            >
              <span className={s.num}>{i + 1}</span>
              {mine && <Icon name="heart" size={10} />}
            </button>
          );
        })}
      </div>
      <p className={x.legend}>
        <span><i className={x.kFree} />متاح</span>
        <span><i className={x.kBusy} />محجوز (مشطوب)</span>
        <span><i className={x.kMine} />حجزكم</span>
      </p>
    </div>
  );
}

function HallPage({ hall, wedding, booking, go, href, notify, onBook, onCancel }: Shared & { hall: Hall; onBook: (b: Booking) => void; onCancel: () => void }) {
  const [date, setDate] = useState(() => (wedding.date > todayIso() && isFree(hall.id, wedding.date) ? wedding.date : ''));
  const [section, setSection] = useState<Section>('both');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, run] = usePending();
  const mine = booking?.hallId === hall.id;
  const errName = name.trim().length < 3 ? 'اكتبوا الاسم كاملاً (ثلاثة أحرف على الأقل)' : '';
  const errPhone = /^05\d{8}$/.test(phone) ? '' : 'رقم الجوال من 10 أرقام ويبدأ بـ 05';
  const errDate = !date ? 'اختاروا يوماً متاحاً من التقويم' : '';
  const tight = section === 'men' ? hall.men < wedding.men : section === 'women' ? hall.women < wedding.women : !fits(hall, wedding);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errName || errPhone || errDate) return;
    run(() => {
      onBook({ hallId: hall.id, date, section, name: name.trim(), phone, ref: `FR-${1000 + (hash(hall.id + date) % 9000)}` });
      notify('أُرسل طلب الحجز وأضيف إلى ميزانيتكم');
    }, 900);
  };
  return (
    <>
      <Link to={href('halls')} go={() => go('halls')} className={x.back}><Icon name="arrowR" size={16} /> كل القاعات</Link>
      <Frame className={x.hallTop}>
        <Arch seed={hall.id} />
        <div>
          <h1>{hall.name}</h1>
          <p className={x.muted}>{hall.city}، {hall.area} <Stars value={hall.rating} /></p>
          <p>{hall.about}</p>
          <ul className={x.perks}>
            {hall.perks.map((p) => (
              <li key={p}><Icon name="sparkle" size={13} />{p}</li>
            ))}
          </ul>
          <div className={x.sections}>
            {(['men', 'women'] as const).map((k) => (
              <div key={k}>
                <span>{sectionLabel[k]}</span>
                <b className={s.num}>{hall[k]}</b>
                <Bar value={(wedding[k] / hall[k]) * 100} />
                <small>{wedding[k] > hall[k] ? `يزيد ضيوفكم ${wedding[k] - hall[k]} عن السعة` : `ضيوفكم ${wedding[k]}`}</small>
              </div>
            ))}
          </div>
        </div>
      </Frame>
      <div className={x.two}>
        <section className={x.panel}>
          <h2>تقويم التوفر</h2>
          <Calendar hallId={hall.id} value={date || wedding.date} onPick={setDate} booking={booking} />
        </section>
        <section className={x.panel}>
          {mine ? (
            <div className={s.stack}>
              <h2>طلبكم قيد المراجعة</h2>
              <dl className={x.summary}>
                <div><dt>رقم الطلب</dt><dd className={s.num}>{booking.ref}</dd></div>
                <div><dt>الموعد</dt><dd>{gDate(booking.date, { weekday: 'long', day: 'numeric', month: 'long' })}</dd></div>
                <div><dt>القسم</dt><dd>{sectionLabel[booking.section]}</dd></div>
                <div><dt>المبلغ التقديري</dt><dd>{sar(hallPrice(hall, booking.section))}</dd></div>
              </dl>
              <Link to={href('budget')} go={() => go('budget')} className={x.cta}>عرض الميزانية</Link>
              <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={() => setConfirm(true)}>إلغاء الطلب</button>
            </div>
          ) : (
            <form className={s.stack} onSubmit={submit} noValidate>
              <h2>طلب حجز</h2>
              <fieldset className={x.choices}>
                <legend>القسم المطلوب</legend>
                {(['both', 'men', 'women'] as const).map((k) => (
                  <label key={k} className={section === k ? x.choiceOn : ''}>
                    <input type="radio" name="section" checked={section === k} onChange={() => setSection(k)} />
                    <span>{sectionLabel[k]}</span>
                    <b>{sar(hallPrice(hall, k))}</b>
                  </label>
                ))}
              </fieldset>
              {tight && <p className={x.taken}><Icon name="alert" size={14} /> السعة أقل من عدد ضيوفكم في هذا الاختيار.</p>}
              <p className={x.picked}>{date ? `الموعد المختار: ${gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}` : 'لم تختاروا الموعد بعد'}</p>
              {tried && errDate && <small className={x.err}>{errDate}</small>}
              <label className={s.field}>
                <span>اسم صاحب الطلب</span>
                <input className={s.input} value={name} autoComplete="off" placeholder="عبدالرحمن القحطاني" aria-invalid={tried && !!errName} onChange={(e) => setName(e.target.value)} />
                {tried && errName && <small className={x.err}>{errName}</small>}
              </label>
              <label className={s.field}>
                <span>رقم الجوال</span>
                <input className={s.input} dir="ltr" inputMode="numeric" value={phone} autoComplete="off" placeholder="05XXXXXXXX" aria-invalid={tried && !!errPhone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />
                {tried && errPhone && <small className={x.err}>{errPhone}</small>}
              </label>
              {booking && <p className={x.muted}>لديكم طلب في قاعة أخرى، وسيحل هذا الطلب مكانه.</p>}
              <button type="submit" className={`${s.btnPrimary} ${x.tap}`} disabled={pending}>{pending ? 'جارٍ الإرسال…' : 'إرسال طلب الحجز'}</button>
            </form>
          )}
        </section>
      </div>
      {confirm && (
        <Dialog title="إلغاء طلب الحجز" onClose={() => setConfirm(false)}>
          <p>سيُحذف الطلب من الميزانية ويعود حجز القاعة إلى قائمة المهام.</p>
          <div className={s.row}>
            <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={() => { onCancel(); setConfirm(false); notify('أُلغي طلب الحجز'); }}>نعم، ألغوا الطلب</button>
            <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setConfirm(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function VendorsPage({ guests, list, chosen, toggle, choose }: { guests: number; list: string[]; chosen: Partial<Record<VCat, string>>; toggle: (id: string) => void; choose: (v: Vendor) => void }) {
  const [cat, setCat] = useState<VCat>('decor');
  const [q, setQ] = useState('');
  const found = vendors.filter((v) => v.cat === cat && `${v.name} ${v.city} ${v.note}`.includes(q.trim()));
  const short = vendors.filter((v) => list.includes(v.id));
  return (
    <>
      <header className={x.head}>
        <h1>مزودو الفرح</h1>
        <p>احفظوا من يعجبكم في القائمة المختصرة، ثم اعتمدوا واحداً من كل فئة. أسعار الضيافة محسوبة على <b className={s.num}>{guests}</b> ضيفاً.</p>
      </header>
      <div className={x.filters}>
        {vcats.map((c) => (
          <button key={c} type="button" className={x.chip} aria-pressed={cat === c} onClick={() => setCat(c)}>
            {chosen[c] && <Icon name="check" size={14} />}{catLabel[c]}
          </button>
        ))}
        <label className={x.search}>
          <Icon name="search" size={16} />
          <span className={x.srOnly}>بحث في المزودين</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحثوا بالاسم أو المدينة" />
        </label>
      </div>
      <div className={x.two}>
        <div>
          {found.length === 0 ? (
            <Empty icon="search" title="لا يوجد مزود مطابق" action={<button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setQ('')}>مسح البحث</button>} />
          ) : (
            <ul className={x.vendors}>
              {found.map((v) => (
                <li key={v.id} className={x.vendor}>
                  <div className={s.spread}>
                    <h2>{v.name}</h2>
                    <Stars value={v.rating} />
                  </div>
                  <p className={x.muted}>{v.city}، {v.note}</p>
                  <p className={x.price}>{sar(v.price)}{v.perGuest && <small> للشخص، المجموع {sar(vendorCost(v, guests))}</small>}</p>
                  <div className={s.row}>
                    <button type="button" className={x.chip} aria-pressed={list.includes(v.id)} onClick={() => toggle(v.id)}>
                      <Icon name="heart" size={14} />{list.includes(v.id) ? 'في القائمة' : 'أضيفوا للقائمة'}
                    </button>
                    <button type="button" className={chosen[v.cat] === v.id ? `${s.btn} ${x.tap}` : `${s.btnPrimary} ${x.tap}`} onClick={() => choose(v)}>
                      {chosen[v.cat] === v.id ? 'إلغاء الاعتماد' : 'اعتماد'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Frame className={x.shortlist}>
          <h2>القائمة المختصرة</h2>
          {short.length === 0 ? (
            <p className={x.muted}>لم تضيفوا أحداً بعد. اضغطوا على «أضيفوا للقائمة» لمقارنة الأسعار هنا.</p>
          ) : (
            vcats.map((c) => {
              const rows = short.filter((v) => v.cat === c).sort((a, b) => vendorCost(a, guests) - vendorCost(b, guests));
              return rows.length === 0 ? null : (
                <div key={c}>
                  <h3>{catLabel[c]}</h3>
                  <ul>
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
        </Frame>
      </div>
    </>
  );
}

interface Line { id: string; cat: Cat; title: string; amount: number; paid: boolean; manual: boolean }

function BudgetPage({ total, setTotal, lines, onAdd, onPaid, onRemove }: { total: number; setTotal: (n: number) => void; lines: Line[]; onAdd: (e: Expense) => void; onPaid: (id: string) => void; onRemove: (id: string) => void }) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState<Cat>('attire');
  const [tried, setTried] = useState(false);
  const [filter, setFilter] = useState<Cat | ''>('');
  const spent = lines.reduce((a, l) => a + l.amount, 0);
  const paid = lines.filter((l) => l.paid).reduce((a, l) => a + l.amount, 0);
  const left = total - spent;
  const errTitle = title.trim().length < 2 ? 'اكتبوا وصف المصروف' : '';
  const errAmount = Number(amount) > 0 ? '' : 'اكتبوا مبلغاً أكبر من صفر';
  const shown = lines.filter((l) => !filter || l.cat === filter);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errTitle || errAmount) return;
    onAdd({ id: uid(), cat, title: title.trim(), amount: Math.round(Number(amount)), paid: false });
    setTitle('');
    setAmount('');
    setTried(false);
  };
  return (
    <>
      <header className={x.head}>
        <h1>ميزانية الفرح</h1>
        <p>القاعة والمزودون المعتمدون يظهرون هنا تلقائياً.</p>
      </header>
      <Frame className={x.money}>
        <div>
          <span>{left < 0 ? 'تجاوزتم الميزانية بمقدار' : 'المتبقي من الميزانية'}</span>
          <strong className={left < 0 ? x.over : ''}>{sar(Math.abs(left))}</strong>
          <Bar value={total ? (spent / total) * 100 : 100} />
          <p>ملتزم به {sar(spent)}، منها مدفوع {sar(paid)}</p>
        </div>
        <label className={s.field}>
          <span>سقف الميزانية</span>
          <input className={s.input} type="text" inputMode="numeric" value={total || ''} onChange={(e) => setTotal(Number(digits(e.target.value)))} />
        </label>
      </Frame>
      <ul className={x.cats}>
        {cats.map((c) => {
          const used = lines.filter((l) => l.cat === c).reduce((a, l) => a + l.amount, 0);
          const plan = Math.round((total * share[c]) / 100);
          return (
            <li key={c}>
              <button type="button" aria-pressed={filter === c} onClick={() => setFilter(filter === c ? '' : c)}>
                <span>{catLabel[c]}</span>
                <b>{sar(used)}</b>
                <Bar value={plan ? (used / plan) * 100 : used ? 100 : 0} color={used > plan ? 'var(--danger)' : undefined} />
                <small className={used > plan ? x.over : ''}>{used > plan ? `أعلى من المقترح بـ ${sar(used - plan)}` : `المقترح ${sar(plan)}`}</small>
              </button>
            </li>
          );
        })}
      </ul>
      <div className={x.two}>
        <section className={x.panel}>
          <h2>{filter ? `مصروفات ${catLabel[filter]}` : 'كل المصروفات'}</h2>
          {shown.length === 0 ? (
            <Empty icon="wallet" title="لا مصروفات هنا" action={filter ? <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setFilter('')}>عرض الكل</button> : undefined} />
          ) : (
            <ul className={x.lines}>
              {shown.map((l) => (
                <li key={l.id}>
                  <div>
                    <b>{l.title}</b>
                    <small>{catLabel[l.cat]}</small>
                  </div>
                  <strong>{sar(l.amount)}</strong>
                  <button type="button" className={x.chip} aria-pressed={l.paid} onClick={() => onPaid(l.id)}>
                    {l.paid && <Icon name="check" size={14} />}{l.paid ? 'مدفوع' : 'غير مدفوع'}
                  </button>
                  {l.manual ? (
                    <button type="button" className={x.iconBtn} aria-label={`حذف ${l.title}`} onClick={() => onRemove(l.id)}><Icon name="trash" size={16} /></button>
                  ) : (
                    <span className={x.auto}><Icon name="link" size={14} /><span className={x.srOnly}>من الحجوزات</span></span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={x.panel}>
          <h2>إضافة مصروف</h2>
          <form className={s.stack} onSubmit={submit} noValidate>
            <label className={s.field}>
              <span>الوصف</span>
              <input className={s.input} value={title} placeholder="مثال: البشت" aria-invalid={tried && !!errTitle} onChange={(e) => setTitle(e.target.value)} />
              {tried && errTitle && <small className={x.err}>{errTitle}</small>}
            </label>
            <label className={s.field}>
              <span>المبلغ بالريال</span>
              <input className={s.input} type="text" inputMode="numeric" value={amount} aria-invalid={tried && !!errAmount} onChange={(e) => setAmount(digits(e.target.value))} />
              {tried && errAmount && <small className={x.err}>{errAmount}</small>}
            </label>
            <label className={s.field}>
              <span>الفئة</span>
              <select className={s.input} value={cat} onChange={(e) => setCat(e.target.value as Cat)}>
                {cats.map((c) => (
                  <option key={c} value={c}>{catLabel[c]}</option>
                ))}
              </select>
            </label>
            <button type="submit" className={`${s.btnPrimary} ${x.tap}`}>أضيفوا المصروف</button>
          </form>
        </section>
      </div>
    </>
  );
}

function Estimator({ est, setEst, onApply }: { est: Estimate; setEst: (e: Estimate) => void; onApply: (men: number, women: number) => void }) {
  const calc = (k: 'men' | 'women') => Math.round(est.groups.reduce((a, g) => a + g[k], 0) * (1 + est.companions) * (est.rate / 100));
  const men = calc('men');
  const women = calc('women');
  const setGroup = (id: string, k: 'men' | 'women', v: string) =>
    setEst({ ...est, groups: est.groups.map((g) => (g.id === id ? { ...g, [k]: Math.max(0, Math.min(999, Number(v) || 0)) } : g)) });
  return (
    <section className={x.panel}>
      <h2>تقدير عدد الضيوف</h2>
      <p className={x.muted}>عدد الدعوات لكل فئة، ثم متوسط المرافقين ونسبة الحضور المتوقعة.</p>
      <div className={x.groups}>
        <span />
        <b>رجال</b>
        <b>نساء</b>
        {est.groups.map((g) => (
          <div key={g.id} className={x.groupRow}>
            <span>{g.label}</span>
            {(['men', 'women'] as const).map((k) => (
              <input key={k} className={s.input} type="text" inputMode="numeric" aria-label={`دعوات ${g.label}، ${k === 'men' ? 'رجال' : 'نساء'}`} value={g[k] || ''} onChange={(e) => setGroup(g.id, k, digits(e.target.value))} />
            ))}
          </div>
        ))}
      </div>
      <label className={x.range}>
        <span>مرافقون لكل دعوة: <b className={s.num}>{est.companions}</b></span>
        <input type="range" min={0} max={3} step={0.5} value={est.companions} onChange={(e) => setEst({ ...est, companions: Number(e.target.value) })} />
      </label>
      <label className={x.range}>
        <span>نسبة الحضور: <b className={s.num}>{est.rate}%</b></span>
        <input type="range" min={40} max={100} step={5} value={est.rate} onChange={(e) => setEst({ ...est, rate: Number(e.target.value) })} />
      </label>
      <div className={x.result} role="status">
        <p><span>قسم الرجال</span><b className={s.num}>{fmt(men)}</b></p>
        <p><span>قسم النساء</span><b className={s.num}>{fmt(women)}</b></p>
      </div>
      <button type="button" className={`${s.btnPrimary} ${x.tap}`} disabled={men + women === 0} onClick={() => onApply(men, women)}>اعتماد هذا العدد في البحث والميزانية</button>
    </section>
  );
}

function PlanPage({ wedding, tasks, isDone, auto, onToggle, onAdd, onRemove, estimator }: { wedding: Wedding; tasks: Task[]; isDone: (id: string) => boolean; auto: string[]; onToggle: (id: string) => void; onAdd: (t: Task) => void; onRemove: (id: string) => void; estimator: ReactNode }) {
  const [title, setTitle] = useState('');
  const [before, setBefore] = useState(14);
  const [hide, setHide] = useState(false);
  const [error, setError] = useState('');
  const today = todayIso();
  const left = Math.max(0, daysBetween(today, wedding.date));
  const done = tasks.filter((t) => isDone(t.id)).length;
  const rows = [...tasks].sort((a, b) => b.before - a.before).filter((t) => !hide || !isDone(t.id));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) return setError('اكتبوا المهمة بثلاثة أحرف على الأقل');
    onAdd({ id: `t-${uid()}`, title: title.trim(), before });
    setTitle('');
    setError('');
  };
  return (
    <>
      <Frame className={x.countdown}>
        <h1>{left === 0 ? 'ليلة الفرح هنا' : `بقي على الفرح ${days(left)}`}</h1>
        <p>{gDate(wedding.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <Bar value={tasks.length ? (done / tasks.length) * 100 : 0} />
        <p>أنجزتم <b className={s.num}>{done}</b> من <b className={s.num}>{tasks.length}</b> مهمة</p>
      </Frame>
      <div className={x.two}>
        <section className={x.panel}>
          <div className={s.spread}>
            <h2>خط الاستعداد</h2>
            <button type="button" className={x.chip} aria-pressed={hide} onClick={() => setHide(!hide)}>إخفاء المنجز</button>
          </div>
          {rows.length === 0 ? (
            <Empty icon="check" title="كل المهام منجزة" hint="أظهروا المنجز أو أضيفوا مهمة جديدة." />
          ) : (
            <ol className={x.timeline}>
              {rows.map((t) => {
                const due = addDays(wedding.date, -t.before);
                const ok = isDone(t.id);
                const late = !ok && due < today;
                return (
                  <li key={t.id} className={ok ? x.done : late ? x.late : ''}>
                    <label>
                      <input type="checkbox" checked={ok} disabled={auto.includes(t.id)} onChange={() => onToggle(t.id)} />
                      <span>
                        <b>{t.title}</b>
                        <small>{gDate(due)}، قبل الفرح بـ {days(t.before)}{late && '، متأخرة'}{auto.includes(t.id) && '، أُنجزت من حجوزاتكم'}</small>
                      </span>
                    </label>
                    {t.id.startsWith('t-') && <button type="button" className={x.iconBtn} aria-label={`حذف مهمة ${t.title}`} onClick={() => onRemove(t.id)}><Icon name="trash" size={16} /></button>}
                  </li>
                );
              })}
            </ol>
          )}
          <form className={x.addTask} onSubmit={submit} noValidate>
            <label className={s.field}>
              <span>مهمة جديدة</span>
              <input className={s.input} value={title} aria-invalid={!!error} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: ترتيب ضيافة الأقارب القادمين" />
            </label>
            <label className={s.field}>
              <span>موعدها</span>
              <select className={s.input} value={before} onChange={(e) => setBefore(Number(e.target.value))}>
                {[90, 45, 14, 3].map((n) => (
                  <option key={n} value={n}>قبل الفرح بـ {days(n)}</option>
                ))}
              </select>
            </label>
            <button type="submit" className={`${s.btn} ${x.tap}`}><Icon name="plus" size={16} />إضافة</button>
            {error && <small className={x.err}>{error}</small>}
          </form>
        </section>
        {estimator}
      </div>
    </>
  );
}

const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'halls', label: 'القاعات', icon: 'building' },
  { id: 'vendors', label: 'المزودون', icon: 'camera' },
  { id: 'budget', label: 'الميزانية', icon: 'wallet' },
  { id: 'plan', label: 'الاستعداد', icon: 'calendar' },
];

export default function Farah() {
  const { page, param, go, href } = useRoute('farah', pages, pages[0]);
  const [toast, notify] = useToast();
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  const [wedding, setWedding] = usePersisted<Wedding>('farah:wedding', seedWedding);
  const [booking, setBooking] = usePersisted<Booking | null>('farah:booking', null);
  const [short, setShort] = usePersisted<string[]>('farah:short', ['p1']);
  const [chosen, setChosen] = usePersisted<Partial<Record<VCat, string>>>('farah:chosen', {});
  const [expenses, setExpenses] = usePersisted<Expense[]>('farah:expenses', seedExpenses);
  const [paidAuto, setPaidAuto] = usePersisted<string[]>('farah:paid', []);
  const [total, setTotal] = usePersisted<number>('farah:total', 110000);
  const [tasks, setTasks] = usePersisted<Task[]>('farah:tasks', seedTasks);
  const [checked, setChecked] = usePersisted<string[]>('farah:done', ['budget']);
  const [est, setEst] = usePersisted<Estimate>('farah:estimate', seedEstimate);

  const guests = wedding.men + wedding.women;
  const hall = halls.find((h) => h.id === param);
  const booked = booking ? halls.find((h) => h.id === booking.hallId) : undefined;
  const auto = [...(booking ? ['hall'] : []), ...vcats.filter((c) => chosen[c])];
  const isDone = (id: string) => auto.includes(id) || checked.includes(id);

  const lines: Line[] = [
    ...(booking && booked ? [{ id: 'hall', cat: 'hall' as const, title: booked.name, amount: hallPrice(booked, booking.section), paid: paidAuto.includes('hall'), manual: false }] : []),
    ...vendors.filter((v) => chosen[v.cat] === v.id).map((v) => ({ id: v.id, cat: v.cat, title: v.name, amount: vendorCost(v, guests), paid: paidAuto.includes(v.id), manual: false })),
    ...expenses.map((e) => ({ ...e, manual: true })),
  ];

  const titles: Record<Page, string> = { halls: 'القاعات', hall: hall?.name ?? 'القاعة', vendors: 'المزودون', budget: 'الميزانية', plan: 'الاستعداد' };
  useTitle(`${titles[page]} — فرح`);
  const shared: Shared = { wedding, booking, go, href, notify };
  // drop a pending undo on page change so it never restores stale data
  const [undoPage, setUndoPage] = useState(page);
  if (undoPage !== page) {
    setUndoPage(page);
    setUndo(null);
  }
  const current = page === 'hall' ? 'halls' : page;
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((i) => i !== id) : [...list, id]);
  const left = Math.max(0, daysBetween(todayIso(), wedding.date));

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
          <svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
            <path d="M6 38V18C6 9 14 9 20 2c6 7 14 7 14 16v20z" fill="var(--accent)" />
            <path d="M20 29c-9-6-6-12-3-12 2 0 3 2 3 2s1-2 3-2c3 0 6 6-3 12z" fill="var(--gold-soft)" />
          </svg>
          <span>فرح</span>
        </Link>
        <nav className={x.nav} aria-label="أقسام التطبيق">{links}</nav>
        <Link to={href('plan')} go={() => go('plan')} className={x.pill}>
          <Icon name="heart" size={14} />
          {left === 0 ? 'الليلة' : `بقي ${days(left)}`}
        </Link>
      </header>

      <main className={x.main} key={`${page}/${param}`}>
        {page === 'halls' && <HallsPage {...shared} setWedding={setWedding} />}
        {page === 'hall' &&
          (hall ? (
            <HallPage
              {...shared}
              hall={hall}
              onBook={(b) => {
                setBooking(b);
                setPaidAuto(paidAuto.filter((i) => i !== 'hall'));
                setWedding({ ...wedding, date: b.date });
              }}
              onCancel={() => {
                setBooking(null);
                setPaidAuto(paidAuto.filter((i) => i !== 'hall'));
              }}
            />
          ) : (
            <>
              <h1>القاعة غير موجودة</h1>
              <Empty icon="building" title="لم نجد هذه القاعة" action={<Link to={href('halls')} go={() => go('halls')} className={x.cta}>العودة إلى القاعات</Link>} />
            </>
          ))}
        {page === 'vendors' && (
          <VendorsPage
            guests={guests}
            list={short}
            chosen={chosen}
            toggle={(id) => setShort(flip(short, id))}
            choose={(v) => {
              const off = chosen[v.cat] === v.id;
              setChosen({ ...chosen, [v.cat]: off ? undefined : v.id });
              setPaidAuto(paidAuto.filter((i) => i !== v.id && i !== chosen[v.cat]));
              if (!off && !short.includes(v.id)) setShort([...short, v.id]);
              notify(off ? 'أُلغي الاعتماد وحُذف من الميزانية' : 'تم الاعتماد وأضيف إلى الميزانية');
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
            onPaid={(id) => {
              setUndo(null);
              if (expenses.some((e) => e.id === id)) setExpenses(expenses.map((e) => (e.id === id ? { ...e, paid: !e.paid } : e)));
              else setPaidAuto(flip(paidAuto, id));
            }}
            onRemove={(id) => {
              setExpenses(expenses.filter((e) => e.id !== id));
              setUndo({ text: 'حُذف المصروف', run: () => setExpenses(expenses) });
            }}
          />
        )}
        {page === 'plan' && (
          <PlanPage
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
          <button type="button" className={x.chip} onClick={() => { undo.run(); setUndo(null); }}>تراجع</button>
          <button type="button" className={x.iconBtn} aria-label="إغلاق" onClick={() => setUndo(null)}><Icon name="x" size={14} /></button>
        </div>
      )}
      <nav className={x.dock} aria-label="التنقل السفلي">{links}</nav>
      <Toast toast={toast} />
    </div>
  );
}
