import '@fontsource/el-messiri/400.css';
import '@fontsource/el-messiri/500.css';
import '@fontsource/el-messiri/600.css';
import '@fontsource/el-messiri/700.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './zina.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
  { id: 'fix', name: 'مثبّت يدوم طوال السهرة', price: 25, mins: 5 },
  { id: 'eyes', name: 'كمادات للعين', price: 20, mins: 10 },
  { id: 'back', name: 'تدليك الأكتاف', price: 60, mins: 20 },
  { id: 'feet', name: 'نقش للقدمين', price: 70, mins: 25 },
];
const addonById = new Map(ADDONS.map((a) => [a.id, a]));

const SERVICES: Service[] = [
  { id: 'blowdry', cat: 'hair', name: 'سشوار وتسريح', price: 120, mins: 45, blurb: 'غسل وتجفيف وتسريحة ناعمة أو مموجة.', includes: ['غسل بشامبو لطيف', 'حماية من الحرارة', 'تسريح بالفرشاة أو المكواة'], addons: ['mask', 'trim'] },
  { id: 'updo', cat: 'hair', name: 'تسريحة مناسبات', price: 260, mins: 75, blurb: 'رفع أو نصف رفع مع تثبيت الإكسسوار.', includes: ['تجهيز الشعر', 'تسريحة حسب الصورة التي تختارينها', 'تثبيت الإكسسوار'], addons: ['mask', 'fix'] },
  { id: 'mani', cat: 'nails', name: 'مناكير وبديكير', price: 150, mins: 70, blurb: 'تنظيف وتشكيل وطلاء باللون الذي تحبينه.', includes: ['تشكيل الأظافر', 'تنظيف الجلد الزائد', 'طلاء عادي من 30 لوناً'], addons: ['art', 'soak'] },
  { id: 'gel', cat: 'nails', name: 'طلاء جل', price: 130, mins: 50, blurb: 'لمعة ثابتة مع تجهيز كامل للظفر.', includes: ['تجهيز الظفر', 'طلاء جل', 'ترطيب اليدين'], addons: ['art', 'soak'] },
  { id: 'soft', cat: 'makeup', name: 'مكياج ناعم', price: 220, mins: 60, blurb: 'إطلالة خفيفة للزيارات والعزائم النهارية.', includes: ['ترطيب البشرة', 'ألوان هادئة', 'تحديد الحواجب'], addons: ['lashes', 'fix'] },
  { id: 'evening', cat: 'makeup', name: 'مكياج سهرة', price: 350, mins: 80, blurb: 'تغطية أثبت وعيون محددة للأفراح.', includes: ['تجهيز البشرة', 'رسم العيون', 'تثبيت المكياج'], addons: ['lashes', 'fix'] },
  { id: 'facial', cat: 'skin', name: 'جلسة نضارة للوجه', price: 190, mins: 60, blurb: 'تنظيف وتقشير لطيف وقناع مرطّب.', includes: ['تنظيف على مرحلتين', 'تقشير لطيف', 'قناع وترطيب'], addons: ['eyes', 'back'] },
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
  review: { by: string; text: string };
}

const SPECIALISTS: Specialist[] = [
  { id: 'noura', name: 'نورة القحطاني', rating: 4.9, count: 212, years: 8, skills: ['hair', 'makeup', 'occasion'], about: 'متخصصة في تسريحات المناسبات ومكياج السهرة.', review: { by: 'ريم', text: 'وصلت قبل الموعد والتسريحة ثبتت إلى آخر الليل.' } },
  { id: 'latifa', name: 'لطيفة الدوسري', rating: 4.8, count: 164, years: 6, skills: ['nails', 'skin'], about: 'هادئة ودقيقة، وتهتم بتعقيم أدواتها أمامك.', review: { by: 'العنود', text: 'شغلها مرتب والطلاء ما تقشر أسبوعين.' } },
  { id: 'amal', name: 'أمل الشهري', rating: 4.7, count: 98, years: 5, skills: ['henna', 'occasion', 'nails'], about: 'ترسم النقوش الخليجية والهندية الناعمة.', review: { by: 'منيرة', text: 'النقشة طلعت مثل الصورة بالضبط.' } },
  { id: 'hessa', name: 'حصة العتيبي', rating: 4.9, count: 143, years: 10, skills: ['skin', 'hair', 'makeup'], about: 'خبرة طويلة في تجهيز العرائس والعناية قبل المناسبة.', review: { by: 'شهد', text: 'نصحتني بلون يناسبني وكانت محقة.' } },
  { id: 'dana', name: 'دانة المطيري', rating: 4.6, count: 71, years: 3, skills: ['makeup', 'hair', 'occasion', 'henna'], about: 'تحب الإطلالات الخفيفة والعمل ضمن فريق.', review: { by: 'غادة', text: 'خفيفة دم وأنجزت مع البنات بسرعة.' } },
];
const specById = new Map(SPECIALISTS.map((p) => [p.id, p]));

const SLOTS = [600, 690, 780, 900, 990, 1080, 1170];
const STAGES = ['تأكد الحجز', 'الأخصائية في الطريق', 'بدأت الجلسة', 'اكتملت'];
const DONE = STAGES.length - 1;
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
  stage: number;
  cancelled: boolean;
  rating: number;
}
interface Contact {
  name: string;
  phone: string;
  district: string;
  details: string;
}

function seedBookings(): Booking[] {
  const t = todayIso();
  return [
    { id: 'ZN-310', serviceId: 'mani', addons: ['art'], people: 1, specialistId: 'latifa', date: addDays(t, 2), time: 990, reward: 0, stage: 0, cancelled: false, rating: 0 },
    { id: 'ZN-284', serviceId: 'evening', addons: ['lashes'], people: 1, specialistId: 'noura', date: addDays(t, -18), time: 1080, reward: 0, stage: DONE, cancelled: false, rating: 0 },
    { id: 'ZN-251', serviceId: 'eid', addons: [], people: 3, specialistId: 'dana', date: addDays(t, -46), time: 600, reward: 0, stage: DONE, cancelled: false, rating: 5 },
  ];
}
const EMPTY_CONTACT: Contact = { name: '', phone: '', district: '', details: '' };

const minsOf = (c: Choice) => {
  const base = serviceById.get(c.serviceId)?.mins ?? 0;
  const extra = c.addons.reduce((a, id) => a + (addonById.get(id)?.mins ?? 0), 0);
  return (base + extra) * Math.ceil(c.people / 2);
};

function priceOf(c: Choice, reward = 0) {
  const unit = (serviceById.get(c.serviceId)?.price ?? 0) + c.addons.reduce((a, id) => a + (addonById.get(id)?.price ?? 0), 0);
  const sub = unit * c.people;
  const fee = sub >= FREE_FROM ? 0 : FEE;
  const off = REWARDS.find((r) => r.cost === reward)?.off ?? 0;
  const total = Math.max(0, sub + fee - off);
  return { sub, fee, off, total, vat: Math.round((total * 15) / 115) };
}

function pointsOf(list: Booking[]) {
  let earned = 0;
  let spent = 0;
  for (const b of list) {
    if (b.cancelled) continue;
    spent += b.reward;
    if (b.stage === DONE) earned += priceOf(b, b.reward).total;
  }
  return { earned, spent, balance: earned - spent };
}

function ratingOf(sp: Specialist, list: Booking[]) {
  const mine = list.filter((b) => b.specialistId === sp.id && b.rating > 0);
  const count = sp.count + mine.length;
  return { value: (sp.rating * sp.count + mine.reduce((a, b) => a + b.rating, 0)) / count, count };
}

const hash = (text: string) => [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

/** slot availability: seeded per specialist and day, plus the visitor's own bookings */
function isTaken(specialistId: string, date: string, time: number, list: Booking[], editing?: string) {
  if (date < todayIso()) return true; // a stored draft can outlive its day
  const now = new Date();
  if (date === todayIso() && time < now.getHours() * 60 + now.getMinutes() + 120) return true;
  if (list.some((b) => !b.cancelled && b.id !== editing && b.specialistId === specialistId && b.date === date && b.time === time)) return true;
  return hash(`${specialistId}${date}${time}`) % 4 === 0;
}

const peopleText = (n: number) => arCount(n, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصاً');
const minsText = (n: number) => arCount(n, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة');

/* ───────── ornaments ───────── */
const ARCH = 'M6 118V58C6 34 24 26 38 20C45 17 48 12 50 4C52 12 55 17 62 20C76 26 94 34 94 58V118Z';

function Motif({ cat }: { cat: Cat }) {
  return (
    <svg className={x.motif} viewBox="0 0 100 120" aria-hidden="true">
      <path className={x.motifBack} d={ARCH} />
      <path className={x.motifLine} d={ARCH} transform="translate(8 11) scale(.84)" />
      <g className={x.motifInk} transform="translate(26 50)">
        {cat === 'hair' && <path d="M10 4c14 10-8 20 4 40M24 2c16 12-8 24 6 42M38 8c10 10-4 20 4 32" />}
        {cat === 'nails' && <path d="M18 44V14a6 10 0 0 1 12 0v30ZM18 24h12M34 44V22a5 8 0 0 1 10 0v22ZM4 44V22a5 8 0 0 1 10 0v22Z" />}
        {cat === 'makeup' && <path d="M17 46V24h14v22ZM20 24V10l8-8v22M2 46h44" />}
        {cat === 'skin' && <path d="M24 4C38 20 42 28 42 33a18 14 0 0 1-36 0C6 28 10 20 24 4ZM16 34c1 5 4 7 8 8" />}
        {cat === 'henna' && <path d="M24 24c-6-10 0-18 0-22c0 4 6 12 0 22c10-6 18 0 22 0c-4 0-12 6-22 0c6 10 0 18 0 22c0-4-6-12 0-22c-10 6-18 0-22 0c4 0 12-6 22 0ZM24 24m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0" />}
        {cat === 'occasion' && <path d="M8 46V26a16 16 0 0 1 32 0v20M24 2v8M4 8l6 6M44 8l-6 6M18 46V30a6 6 0 0 1 12 0v16M2 46h44" />}
      </g>
    </svg>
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
      <span className={s.num}>{value.toFixed(1)}</span>
      <small>(<span className={s.num}>{count}</span> تقييم)</small>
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
      <p>شامل ضريبة القيمة المضافة 15% وقدرها {sar(p.vat)}. الدفع للأخصائية عند انتهاء الجلسة.</p>
    </dl>
  );
}

/* ───────── home ───────── */
function Home({ bookings, go, href, onSpecialist, onRebook }: { bookings: Booking[]; go: Go; href: Href; onSpecialist: (id: string) => void; onRebook: (b: Booking) => void }) {
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [query, setQuery] = useState('');
  const q = query.trim();
  const list = SERVICES.filter((v) => v.cat !== 'occasion' && (cat === 'all' || v.cat === cat) && `${v.name} ${v.blurb}`.includes(q));
  const next = bookings.filter((b) => !b.cancelled && b.stage < DONE).sort((a, b) => a.date.localeCompare(b.date))[0];
  const last = bookings.find((b) => !b.cancelled && b.stage === DONE);
  return (
    <div className={x.page}>
      <header className={x.hero}>
        <svg className={x.heroArches} viewBox="0 0 100 120" preserveAspectRatio="none" aria-hidden="true">
          <path d={ARCH} />
          <path d={ARCH} transform="translate(9 12) scale(.82)" />
          <path d={ARCH} transform="translate(18 24) scale(.64)" />
        </svg>
        <p className={x.brand}>زينة</p>
        <h1>صالونك يأتي إلى بيتك</h1>
        <p>أخصائيات للشعر والأظافر والمكياج والحناء، في الوقت الذي يناسبك.</p>
      </header>
      {next && (
        <Link to={href('bookings', next.id)} go={() => go('bookings', next.id)} className={x.nextCard}>
          <Icon name="calendar" />
          <span>
            <strong>{serviceById.get(next.serviceId)?.name}</strong>
            <small>{gDate(next.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(next.time)}</small>
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      <section aria-labelledby="zina-menu">
        <h2 id="zina-menu">قائمة الخدمات</h2>
        <label className={x.search}>
          <Icon name="search" />
          <span className={x.sr}>ابحثي عن خدمة</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحثي: سشوار، حناء..." />
        </label>
        <div className={x.chips}>
          {[{ id: 'all' as const, label: 'الكل' }, ...CATS].map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {cat === c.id && <Icon name="check" size={14} />}
              {c.label}
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <Empty
            icon="search"
            title="لا توجد خدمة بهذا الاسم"
            hint="جرّبي كلمة أقصر أو اعرضي كل الأقسام."
            action={
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => { setQuery(''); setCat('all'); }}>مسح البحث</button>
            }
          />
        ) : (
          <ul className={x.menu}>
            {list.map((v) => (
              <li key={v.id}>
                <Link to={href('service', v.id)} go={() => go('service', v.id)} className={x.item}>
                  <Motif cat={v.cat} />
                  <span className={x.itemText}>
                    <strong>{v.name}</strong>
                    <small>{v.blurb}</small>
                    <span className={x.itemMeta}>
                      <b>{sar(v.price)}</b>
                      <span>{minsText(v.mins)}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="zina-occ">
        <h2 id="zina-occ">باقات المناسبات للمجموعات</h2>
        <ul className={x.rail}>
          {SERVICES.filter((v) => v.group).map((v) => (
            <li key={v.id}>
              <Link to={href('service', v.id)} go={() => go('service', v.id)} className={x.pack}>
                <Motif cat="occasion" />
                <strong>{v.name}</strong>
                <small>من <span className={s.num}>{v.group?.min}</span> إلى <span className={s.num}>{v.group?.max}</span> أشخاص</small>
                <b>{sar(v.price)} للشخص</b>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="zina-team">
        <h2 id="zina-team">الأخصائيات</h2>
        <ul className={x.rail}>
          {SPECIALISTS.map((sp) => {
            const r = ratingOf(sp, bookings);
            return (
              <li key={sp.id}>
                <button type="button" className={x.person} onClick={() => onSpecialist(sp.id)}>
                  <Portrait sp={sp} big />
                  <strong>{sp.name}</strong>
                  <Rating value={r.value} count={r.count} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {last && (
        <div className={x.again}>
          <span>
            <strong>أعجبتك آخر جلسة؟</strong>
            <small>{serviceById.get(last.serviceId)?.name} مع {specById.get(last.specialistId)?.name}</small>
          </span>
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onRebook(last)}><Icon name="refresh" size={16} /> احجزيها مجدداً</button>
        </div>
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
      <div className={x.cover}>
        <Motif cat={service.cat} />
        <p>{service.blurb}</p>
        <span>{sar(service.price)} للشخص، {minsText(service.mins)}</span>
      </div>
      <section aria-labelledby="zina-inc">
        <h2 id="zina-inc">تشمل الجلسة</h2>
        <ul className={x.includes}>
          {service.includes.map((line) => (
            <li key={line}>
              <Icon name="check" size={16} />
              {line}
            </li>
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
          <small>{service.group ? `الباقة من ${min} إلى ${max} أشخاص` : `حتى ${max} في الزيارة الواحدة`}</small>
        </span>
        <button type="button" aria-label="إنقاص العدد" disabled={people <= min} onClick={() => setPeople(people - 1)}><Icon name="minus" /></button>
        <output className={s.num} aria-live="polite">{people}</output>
        <button type="button" aria-label="زيادة العدد" disabled={people >= max} onClick={() => setPeople(people + 1)}><Icon name="plus" /></button>
      </div>
      <div className={x.dock}>
        <span>
          <strong>{sar(priceOf(choice).sub)}</strong>
          <small>{peopleText(people)}، {minsText(minsOf(choice))}</small>
        </span>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => onContinue(choice)}>اختاري الموعد</button>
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
  const days = Array.from({ length: 12 }, (_, i) => addDays(todayIso(), i));
  const free = SLOTS.filter((t) => !isTaken(draft.specialistId, draft.date, t, bookings, draft.editing));
  const time = draft.time !== null && free.includes(draft.time) ? draft.time : null;
  // points already held by the booking being edited stay spendable
  const balance = pointsOf(bookings.filter((b) => b.id !== draft.editing)).balance;
  const reward = draft.reward <= balance ? draft.reward : 0;
  const errors = {
    time: time === null ? 'اختاري وقتاً للجلسة.' : '',
    name: contact.name.trim().length < 2 ? 'اكتبي اسمك.' : '',
    phone: /^05\d{8}$/.test(contact.phone) ? '' : 'رقم الجوال 10 أرقام ويبدأ بـ 05.',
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
    <label className={s.field}>
      <span>{label}</span>
      <input
        className={s.input}
        value={contact[key]}
        placeholder={placeholder}
        inputMode={mode}
        aria-invalid={tried && key !== 'details' && !!errors[key]}
        onChange={(e) => setContact({ ...contact, [key]: e.target.value })}
      />
      {key !== 'details' && show(key)}
    </label>
  );
  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <Head title={draft.editing ? 'تغيير الموعد' : 'تحديد الموعد'} back="home" go={go} href={href} />
      <div className={x.picked}>
        <Motif cat={service.cat} />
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
              <strong className={s.num}>{Number(d.slice(8))}</strong>
              <small>{gDate(d, { month: 'short' })}</small>
            </button>
          ))}
        </div>
        <p className={x.hint}>الموافق {hijri(draft.date)}</p>
      </fieldset>
      <fieldset className={x.set}>
        <legend>الوقت</legend>
        {free.length === 0 ? (
          <Empty icon="clock" title="لا توجد أوقات متاحة في هذا اليوم" hint="اختاري يوماً آخر أو أخصائية أخرى." />
        ) : (
          <div className={x.slots}>
            {SLOTS.map((t) => {
              const off = !free.includes(t);
              return (
                <button key={t} type="button" disabled={off} aria-pressed={time === t} onClick={() => setDraft({ ...draft, time: t })}>
                  <span>{timeLabel(t)}</span>
                  {off && <small>محجوز</small>}
                  {time === t && <Icon name="check" size={14} />}
                </button>
              );
            })}
          </div>
        )}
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
        <p className={x.hint}>رصيدك <span className={s.num}>{balance}</span> نقطة.</p>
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
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending}>
        {pending ? 'جارٍ تأكيد الحجز...' : draft.editing ? 'حفظ الموعد الجديد' : 'تأكيد الحجز'}
      </button>
    </form>
  );
}

/* ───────── bookings ───────── */
function BookingList({ bookings, go, href, onRebook }: { bookings: Booking[]; go: Go; href: Href; onRebook: (b: Booking) => void }) {
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const list = bookings
    .filter((b) => (b.cancelled || b.stage === DONE) === (tab === 'past'))
    .sort((a, b) => (tab === 'next' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
  return (
    <div className={x.page}>
      <header className={x.head}><h1>حجوزاتي</h1></header>
      <div className={s.segmented}>
        <button type="button" aria-pressed={tab === 'next'} onClick={() => setTab('next')}>القادمة</button>
        <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>السابقة</button>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="calendar"
          title={tab === 'next' ? 'لا توجد مواعيد قادمة' : 'لا توجد جلسات سابقة'}
          hint="اختاري خدمة من القائمة وحددي الوقت المناسب."
          action={
            <Link to={href('home')} go={() => go('home')} className={`${s.btn} ${s.btnPrimary}`}>تصفحي الخدمات</Link>
          }
        />
      ) : (
        <ul className={x.cards}>
          {list.map((b) => (
            <li key={b.id} className={x.card}>
              <Link to={href('bookings', b.id)} go={() => go('bookings', b.id)} className={x.cardMain}>
                <span className={x.dateArch}>
                  <strong className={s.num}>{Number(b.date.slice(8))}</strong>
                  <small>{gDate(b.date, { month: 'short' })}</small>
                </span>
                <span>
                  <strong>{serviceById.get(b.serviceId)?.name}</strong>
                  <small>{specById.get(b.specialistId)?.name}، {timeLabel(b.time)}</small>
                  <span className={`${x.status} ${b.cancelled ? x.statusOff : ''}`}>
                    <Icon name={b.cancelled ? 'x' : b.stage === DONE ? 'check' : 'clock'} size={14} />
                    {b.cancelled ? 'ملغى' : STAGES[b.stage]}
                  </span>
                </span>
                <b>{sar(priceOf(b, b.reward).total)}</b>
              </Link>
              {tab === 'past' && (
                <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onRebook(b)}><Icon name="refresh" size={16} /> إعادة الحجز</button>
              )}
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
  onStage: (id: string) => void;
  onRate: (id: string, stars: number) => void;
  onCancel: (id: string) => void;
  onReschedule: (b: Booking) => void;
  onRebook: (b: Booking) => void;
}

function BookingDetail({ booking: b, go, href, onStage, onRate, onCancel, onReschedule, onRebook }: DetailProps) {
  const [live, setLive] = useState(false);
  const service = serviceById.get(b.serviceId) as Service;
  const sp = specById.get(b.specialistId) as Specialist;
  const done = b.stage === DONE;
  const running = live && !done && !b.cancelled;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => onStage(b.id), 3500);
    return () => clearTimeout(t);
  }, [running, b.id, b.stage, onStage]);
  return (
    <div className={x.page}>
      <Head title={`حجز ${b.id}`} back="bookings" go={go} href={href} />
      {b.cancelled ? (
        <div className={x.banner}>
          <Icon name="x" />
          <span>هذا الحجز ملغى، ولم تُحتسب عليه أي رسوم.</span>
        </div>
      ) : (
        <section className={x.tracker} aria-labelledby="zina-stage">
          <h2 id="zina-stage" aria-live="polite">{STAGES[b.stage]}</h2>
          <ol>
            {STAGES.map((label, i) => (
              <li key={label} className={i <= b.stage ? x.reached : ''} aria-current={i === b.stage ? 'step' : undefined}>
                <span className={x.stageArch}>{i < b.stage || done ? <Icon name="check" size={16} /> : <b className={s.num}>{i + 1}</b>}</span>
                <small>{label}</small>
              </li>
            ))}
          </ol>
          {!done && (
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setLive(!live)}>
              <Icon name={live ? 'pause' : 'play'} size={16} />
              {live ? 'إيقاف مؤقت' : b.stage === 0 ? 'معاينة يوم الموعد' : 'متابعة المعاينة'}
            </button>
          )}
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
            {b.rating ? `اخترتِ ${b.rating} من 5.` : 'تقييمك يظهر ضمن تقييم الأخصائية.'} أضيفت <span className={s.num}>{priceOf(b, b.reward).total}</span> نقطة إلى رصيدك.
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
      </dl>
      <Money choice={b} reward={b.reward} />
      <div className={x.actions}>
        {!b.cancelled && b.stage === 0 && (
          <>
            <button type="button" className={s.btn} onClick={() => onReschedule(b)}><Icon name="edit" size={16} /> تغيير الموعد</button>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => onCancel(b.id)}>إلغاء الحجز</button>
          </>
        )}
        {(done || b.cancelled) && (
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => onRebook(b)}><Icon name="refresh" size={16} /> إعادة الحجز</button>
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
  const pct = next ? ((p.earned - level.at) / (next.at - level.at)) * 100 : 100;
  const history = bookings
    .filter((b) => !b.cancelled && (b.stage === DONE || b.reward > 0))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className={x.page}>
      <header className={x.head}><h1>نقاطي</h1></header>
      <div className={x.wallet}>
        <svg viewBox="0 0 100 120" role="img" aria-label={`اكتمل ${Math.round(pct)}% من الطريق إلى المستوى التالي`}>
          <defs>
            <clipPath id="zina-arch"><path d={ARCH} /></clipPath>
          </defs>
          <path className={x.walletBack} d={ARCH} />
          <g clipPath="url(#zina-arch)"><rect className={x.walletFill} x="0" y="4" width="100" height="114" style={{ transform: `translateY(${(100 - pct) * 1.14}px)` }} /></g>
          <path className={x.walletLine} d={ARCH} />
        </svg>
        <div>
          <strong><span className={s.num}>{p.balance}</span></strong>
          <span>نقطة متاحة</span>
          <p>مستواك {level.name}. {next ? `تبقى ${next.at - p.earned} نقطة لمستوى ${next.name}.` : 'أنتِ في أعلى مستوى.'}</p>
        </div>
      </div>
      <p className={x.hint}>كل ريال تدفعينه في جلسة مكتملة يمنحك نقطة واحدة.</p>
      <section aria-labelledby="zina-rewards">
        <h2 id="zina-rewards">المكافآت</h2>
        <ul className={x.rewards}>
          {REWARDS.map((r) => (
            <li key={r.cost}>
              <Icon name="gift" />
              <span>
                <strong>خصم {sar(r.off)}</strong>
                <small>{p.balance >= r.cost ? 'جاهزة للاستخدام عند الحجز' : `تحتاجين ${r.cost - p.balance} نقطة إضافية`}</small>
              </span>
              <b>{r.cost} نقطة</b>
            </li>
          ))}
        </ul>
        <Link to={href('home')} go={() => go('home')} className={`${s.btn} ${s.btnPrimary} ${x.wide}`}>احجزي واستخدمي نقاطك</Link>
      </section>
      <section aria-labelledby="zina-log">
        <h2 id="zina-log">سجل النقاط</h2>
        {history.length === 0 ? (
          <Empty icon="star" title="لا توجد حركات بعد" hint="تظهر نقاطك هنا بعد أول جلسة مكتملة." />
        ) : (
          <ul className={x.log}>
            {history.map((b) => (
              <li key={b.id}>
                <span>
                  <strong>{serviceById.get(b.serviceId)?.name}</strong>
                  <small>{gDate(b.date)}</small>
                </span>
                <span className={x.delta}>
                  {b.stage === DONE && <b>+{priceOf(b, b.reward).total} مكتسبة</b>}
                  {b.reward > 0 && <em>-{b.reward} مستخدمة</em>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { home: 'الخدمات', service: 'تفاصيل الخدمة', book: 'تحديد الموعد', bookings: 'حجوزاتي', points: 'نقاطي' };

export default function Zina() {
  const { page, param, go, href } = useRoute('zina', PAGES, PAGES[0]);
  const [bookings, setBookings] = usePersisted<Booking[]>('zina:bookings', seedBookings);
  const [draft, setDraft] = usePersisted<Draft | null>('zina:draft', null);
  const [contact, setContact] = usePersisted<Contact>('zina:contact', EMPTY_CONTACT);
  const [toast, notify]: readonly [ReturnType<typeof useToast>[0], Notify] = useToast();
  const [viewing, setViewing] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  useTitle(`${TITLES[page]} — زينة`);
  const [advance] = useState(() => (id: string) => setBookings((list) => list.map((b) => (b.id === id && b.stage < DONE ? { ...b, stage: b.stage + 1 } : b))));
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
      date: keep && keep.date >= todayIso() ? keep.date : addDays(todayIso(), 1),
      time: keep?.time ?? null,
      reward: keep?.reward ?? 0,
      editing: keep?.editing,
      ...extra,
    });
    go('book');
  };
  const rebook = (b: Booking) =>
    startDraft(b, { specialistId: teamFor(b.serviceId, b.specialistId), date: addDays(todayIso(), 1), time: null, reward: 0, editing: undefined });
  const reschedule = (b: Booking) => startDraft(b, { specialistId: b.specialistId, date: b.date < todayIso() ? todayIso() : b.date, time: b.time, reward: b.reward, editing: b.id });
  const confirm = (d: Draft & { time: number }) => {
    const { editing, ...rest } = d;
    const id = editing ?? `ZN-${uid().slice(0, 4).toUpperCase()}`;
    const booking: Booking = { ...rest, id, stage: 0, cancelled: false, rating: 0 };
    setBookings((list) => (editing ? list.map((b) => (b.id === editing ? booking : b)) : [booking, ...list]));
    setDraft(null);
    notify(editing ? 'تم حفظ الموعد الجديد' : 'تم تأكيد الحجز');
    go('bookings', id);
  };
  const rate = (id: string, stars: number) => {
    setBookings((list) => list.map((b) => (b.id === id ? { ...b, rating: stars } : b)));
    notify('شكراً، تم حفظ تقييمك');
  };
  const missing = (title: string, back: Page, label: string, { head = title, icon = 'alert' as 'alert' | 'calendar', hint = 'ربما تغيّر الرابط أو أعيدت البيانات.' } = {}) => (
    <div className={x.page}>
      <header className={x.head}><h1>{head}</h1></header>
      <Empty
        icon={icon}
        title={title}
        hint={hint}
        action={
          <Link to={href(back)} go={() => go(back)} className={`${s.btn} ${s.btnPrimary}`}>{label}</Link>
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
      draft && serviceById.has(draft.serviceId) && (!draft.editing || bookings.some((b) => b.id === draft.editing && !b.cancelled && b.stage === 0)) ? (
        <Book draft={draft} setDraft={setDraft} contact={contact} setContact={setContact} bookings={bookings} go={go} href={href} onConfirm={confirm} onSpecialist={setViewing} />
      ) : (
        missing('لم تختاري خدمة بعد', 'home', 'اختاري خدمة', { head: TITLES.book, icon: 'calendar', hint: 'اختاري خدمة من القائمة لإكمال الحجز.' })
      );
  } else if (page === 'bookings' && param) {
    const booking = bookings.find((b) => b.id === param);
    view = booking ? (
      <BookingDetail key={booking.id} booking={booking} go={go} href={href} onStage={advance} onRate={rate} onCancel={setCancelling} onReschedule={reschedule} onRebook={rebook} />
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
  const upcoming = bookings.filter((b) => !b.cancelled && b.stage < DONE).length;
  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <Motif cat="henna" />
          <p className={x.brand}>زينة</p>
          <p>خدمات تجميل منزلية: اختاري الخدمة، ثم الأخصائية والوقت، وتابعي مراحل الحجز حتى انتهاء الجلسة.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'home', label: 'الخدمات', icon: 'home' },
            { id: 'bookings', label: 'حجوزاتي', icon: 'calendar', count: upcoming },
            { id: 'points', label: 'نقاطي', icon: 'gift' },
          ]}
          current={page === 'service' || page === 'book' ? 'home' : page}
          href={href}
          go={go}
        />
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
                  خبرة {arCount(viewed.years, 'سنة', 'سنتان', 'سنوات', 'سنة')}. تقدّم: {viewed.skills.map((k) => CATS.find((c) => c.id === k)?.label ?? 'باقات المناسبات').join('، ')}.
                </p>
                <blockquote>
                  <p>{viewed.review.text}</p>
                  <cite>{viewed.review.by}</cite>
                </blockquote>
              </div>
            </Sheet>
          )}
          {cancelling && (
            <Dialog title="إلغاء الحجز؟" onClose={() => setCancelling(null)}>
              <p>سيتحرر الموعد، وتعود أي نقاط استخدمتِها إلى رصيدك.</p>
              <div className={x.actions}>
                <button type="button" className={s.btn} onClick={() => setCancelling(null)}>إبقاء الحجز</button>
                <button
                  type="button"
                  className={`${s.btn} ${s.btnDanger}`}
                  onClick={() => {
                    setBookings((list) => list.map((b) => (b.id === cancelling ? { ...b, cancelled: true } : b)));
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
