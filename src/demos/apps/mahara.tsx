import '@fontsource/reem-kufi/500.css';
import '@fontsource/reem-kufi/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useState, type CSSProperties, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './mahara.module.css';

/* ───────── البيانات ───────── */
const pages = ['explore', 'service', 'post', 'proposals', 'workspace', 'freelancer'] as const;
type Page = (typeof pages)[number];
type Nav = { go: (p: Page, param?: string) => void; href: (p: Page, param?: string) => string };
type Notify = (text: string, tone?: 'ok' | 'err') => void;
type Ask = (c: { title: string; body: ReactNode; label: string; action: () => void }) => void;

const categories = [
  { id: 'design', name: 'التصميم' },
  { id: 'code', name: 'البرمجة' },
  { id: 'writing', name: 'الكتابة' },
  { id: 'marketing', name: 'التسويق' },
  { id: 'video', name: 'الفيديو' },
] as const;
type CategoryId = (typeof categories)[number]['id'];
const categoryName = (id: CategoryId) => categories.find((c) => c.id === id)?.name ?? '';

const categoryPlan: Record<CategoryId, { includes: string[]; addons: { id: string; name: string; price: number; days: number }[]; steps: string[] }> = {
  design: {
    includes: ['مفهومان للتصميم', 'ملفات المصدر', 'دليل ألوان وخطوط', 'تطبيقات على المطبوعات'],
    addons: [{ id: 'fast', name: 'تسليم مستعجل', price: 150, days: -2 }, { id: 'social', name: 'قوالب للتواصل الاجتماعي', price: 220, days: 2 }, { id: 'motion', name: 'حركة للشعار', price: 300, days: 3 }],
    steps: ['المفاهيم الأولية', 'التصميم النهائي', 'تسليم الملفات'],
  },
  code: {
    includes: ['واجهة متجاوبة', 'ربط نماذج التواصل', 'لوحة تحكم للمحتوى', 'دعم شهر بعد التسليم'],
    addons: [{ id: 'fast', name: 'تسليم مستعجل', price: 400, days: -3 }, { id: 'seo', name: 'تهيئة لمحركات البحث', price: 350, days: 2 }, { id: 'train', name: 'جلسة تدريب على اللوحة', price: 200, days: 1 }],
    steps: ['المخطط والواجهات', 'البرمجة', 'الاختبار والإطلاق'],
  },
  writing: {
    includes: ['بحث عن الجمهور', 'تدقيق لغوي', 'نبرة موحدة للنصوص', 'تقويم محتوى شهري'],
    addons: [{ id: 'fast', name: 'تسليم مستعجل', price: 90, days: -1 }, { id: 'en', name: 'نسخة بالإنجليزية', price: 180, days: 2 }, { id: 'titles', name: 'عشرة عناوين إضافية', price: 60, days: 0 }],
    steps: ['الهيكل والنبرة', 'المسودة', 'النسخة النهائية'],
  },
  marketing: {
    includes: ['دراسة المنافسين', 'خطة إعلانية', 'إعداد الحملة', 'تقرير أسبوعي'],
    addons: [{ id: 'ads', name: 'تصميم إعلانات إضافية', price: 250, days: 2 }, { id: 'land', name: 'صفحة هبوط للحملة', price: 450, days: 4 }, { id: 'call', name: 'اجتماع متابعة أسبوعي', price: 150, days: 0 }],
    steps: ['خطة الحملة', 'إطلاق الحملة', 'التقرير الختامي'],
  },
  video: {
    includes: ['قص ومونتاج', 'تصحيح الألوان', 'ترجمة على الشاشة', 'مقاطع قصيرة للنشر'],
    addons: [{ id: 'fast', name: 'تسليم مستعجل', price: 180, days: -2 }, { id: 'voice', name: 'تعليق صوتي', price: 260, days: 2 }, { id: 'music', name: 'موسيقى مرخصة للمقطع', price: 90, days: 0 }],
    steps: ['السيناريو', 'المونتاج الأولي', 'النسخة النهائية'],
  },
};

interface Freelancer {
  id: string;
  name: string;
  city: string;
  category: CategoryId;
  headline: string;
  bio: string;
  rating: number;
  jobs: number;
  onTime: number;
  skills: string[];
  portfolio: string[];
  reviews: { by: string; stars: number; text: string }[];
}

const freelancers: Freelancer[] = [
  { id: 'noura', name: 'نورة العتيبي', city: 'الرياض', category: 'design', headline: 'مصممة هويات بصرية للمشاريع المحلية', bio: 'أبني هويات تُقرأ من بعيد وتعيش على العلبة والشاشة معاً. أبدأ بفهم المحل وزبائنه قبل رسم أي خط.', rating: 4.9, jobs: 132, onTime: 98, skills: ['الهوية البصرية', 'تغليف المنتجات', 'الخط العربي'], portfolio: ['هوية محمصة قهوة', 'تغليف تمور فاخرة', 'لافتات مخبز حي', 'قائمة طعام مطعم'], reviews: [{ by: 'عبدالله السبيعي', stars: 5, text: 'فهمت المطلوب من أول اجتماع، والملفات وصلت مرتبة وجاهزة للمطبعة.' }, { by: 'هند المطيري', stars: 5, text: 'اقترحت حلاً للتغليف وفّر علينا تكلفة الطباعة.' }] },
  { id: 'faisal', name: 'فيصل الدوسري', city: 'جدة', category: 'code', headline: 'مطور مواقع ومتاجر إلكترونية', bio: 'أكتب مواقع سريعة وسهلة التعديل، وأسلمك شرحاً مكتوباً تستطيع الرجوع إليه.', rating: 4.8, jobs: 87, onTime: 94, skills: ['المتاجر الإلكترونية', 'React', 'ربط الدفع'], portfolio: ['متجر عسل ومنتجات جبلية', 'حجز مواعيد لعيادة', 'موقع مكتب هندسي', 'لوحة طلبات لمطبخ'], reviews: [{ by: 'سارة الغامدي', stars: 5, text: 'المتجر خفيف على الجوال وتعلمت إضافة المنتجات في دقائق.' }, { by: 'تركي الشمري', stars: 4, text: 'عمل متقن، تأخر يومين وأبلغني مسبقاً.' }] },
  { id: 'reem', name: 'ريم الشهري', city: 'أبها', category: 'writing', headline: 'كاتبة محتوى ونصوص تسويقية', bio: 'أكتب بعربية واضحة تشبه كلام زبونك، دون حشو ولا مبالغة.', rating: 4.9, jobs: 204, onTime: 99, skills: ['كتابة المواقع', 'المدونات', 'النصوص الإعلانية'], portfolio: ['دليل ضيافة لنزل جبلي', 'نصوص متجر عطور', 'رسائل ترحيب لتطبيق', 'مقالات صحية مبسطة'], reviews: [{ by: 'ماجد العنزي', stars: 5, text: 'النصوص زادت من استفسارات العملاء بشكل ملحوظ.' }, { by: 'أمل الحارثي', stars: 5, text: 'دقيقة في المواعيد ومتعاونة في التعديلات.' }] },
  { id: 'sultan', name: 'سلطان القحطاني', city: 'الدمام', category: 'marketing', headline: 'مدير حملات إعلانية رقمية', bio: 'أربط كل ريال في الإعلان بنتيجة يمكنك قراءتها، وأوقف ما لا يعمل مبكراً.', rating: 4.7, jobs: 61, onTime: 92, skills: ['الإعلانات الممولة', 'تحليل النتائج', 'صفحات الهبوط'], portfolio: ['افتتاح نادٍ رياضي', 'موسم رمضان لمتجر حلويات', 'تسجيل دورات تدريبية', 'إطلاق خدمة توصيل'], reviews: [{ by: 'بدر الرشيدي', stars: 5, text: 'تقاريره مفهومة ويشرح سبب كل تغيير.' }, { by: 'دانة البقمي', stars: 4, text: 'نتائج جيدة بعد الأسبوع الثاني.' }] },
  { id: 'lina', name: 'لينا الحربي', city: 'المدينة المنورة', category: 'video', headline: 'صانعة أفلام قصيرة ومونتاج', bio: 'أحول ساعات التصوير إلى دقيقة يشاهدها الناس حتى النهاية.', rating: 4.8, jobs: 75, onTime: 96, skills: ['المونتاج', 'الرسوم المتحركة', 'تلوين الفيديو'], portfolio: ['قصة مزرعة ورد', 'إعلان متجر أثاث', 'تغطية معرض حرفي', 'شرح متحرك لتطبيق'], reviews: [{ by: 'يزيد الثقفي', stars: 5, text: 'الإيقاع ممتاز والترجمة دقيقة.' }, { by: 'منيرة السديري', stars: 5, text: 'استوعبت هوية المتجر وظهرت في كل لقطة.' }] },
  { id: 'majed', name: 'ماجد الزهراني', city: 'مكة المكرمة', category: 'code', headline: 'مطور تطبيقات جوال وواجهات', bio: 'أهتم بتفاصيل الاستخدام بيد واحدة، وأختبر على أجهزة حقيقية.', rating: 4.6, jobs: 43, onTime: 90, skills: ['تطبيقات الجوال', 'Flutter', 'تصميم الواجهات'], portfolio: ['تطبيق متابعة حلقات', 'طلبات مغسلة', 'دليل حجاج مبسط', 'سجل صيانة سيارات'], reviews: [{ by: 'ريان الجهني', stars: 5, text: 'التطبيق سلس وسريع.' }, { by: 'شهد العمري', stars: 4, text: 'احتجنا جولة تعديلات إضافية ولبّاها دون تردد.' }] },
];
const person = (id: string) => freelancers.find((f) => f.id === id) ?? freelancers[0];

interface Service { id: string; by: string; title: string; price: number; days: number; blurb: string }
const services: Service[] = [
  { id: 'identity', by: 'noura', title: 'هوية بصرية كاملة لمشروعك', price: 900, days: 8, blurb: 'شعار وألوان وخطوط ودليل استخدام، مع تطبيقات على ما تطبعه فعلاً.' },
  { id: 'packaging', by: 'noura', title: 'تصميم تغليف منتج غذائي', price: 650, days: 6, blurb: 'علبة أو كيس جاهز للمطبعة مع ملف القص والمقاسات.' },
  { id: 'store', by: 'faisal', title: 'متجر إلكتروني جاهز للبيع', price: 2400, days: 14, blurb: 'متجر عربي متجاوب مع سلة ودفع تجريبي ولوحة لإدارة المنتجات.' },
  { id: 'website', by: 'faisal', title: 'موقع تعريفي لمكتب أو شركة', price: 1500, days: 10, blurb: 'صفحات واضحة وسريعة تعرض خدماتك وطرق التواصل معك.' },
  { id: 'app', by: 'majed', title: 'واجهات تطبيق جوال', price: 1800, days: 12, blurb: 'من المخطط إلى شاشات قابلة للتجربة بالعربية.' },
  { id: 'copy', by: 'reem', title: 'كتابة نصوص موقعك كاملة', price: 450, days: 5, blurb: 'نصوص تشرح ما تقدمه بجملة واحدة قبل أي تفصيل.' },
  { id: 'articles', by: 'reem', title: 'أربع مقالات متخصصة شهرياً', price: 380, days: 7, blurb: 'مقالات مبنية على أسئلة عملائك الحقيقية.' },
  { id: 'ads', by: 'sultan', title: 'إدارة حملة إعلانية لشهر', price: 1200, days: 30, blurb: 'خطة وإطلاق ومتابعة يومية بميزانية تحددها أنت.' },
  { id: 'promo', by: 'lina', title: 'مقطع ترويجي لمدة دقيقة', price: 800, days: 7, blurb: 'سيناريو ومونتاج وترجمة، مع نسخ عمودية للنشر.' },
  { id: 'reels', by: 'lina', title: 'ثمانية مقاطع قصيرة من تصويرك', price: 560, days: 6, blurb: 'أرسل اللقطات الخام واستلم مقاطع جاهزة للنشر.' },
];

const tiers = [
  { id: 'basic', name: 'أساسية', mult: 1, dayMult: 1, includes: 1, revisions: 1 },
  { id: 'plus', name: 'متقدمة', mult: 1.8, dayMult: 1.3, includes: 3, revisions: 3 },
  { id: 'full', name: 'شاملة', mult: 3, dayMult: 1.7, includes: 4, revisions: 5 },
] as const;
type TierId = (typeof tiers)[number]['id'];
const tierPrice = (base: number, mult: number) => Math.round((base * mult) / 10) * 10;
const VAT = 0.15;
const withVat = (n: number) => n * (1 + VAT);

type Status = 'pending' | 'funded' | 'delivered' | 'approved' | 'released';
const statusMeta: Record<Status, { label: string; tone: Tone }> = {
  pending: { label: 'بانتظار التمويل', tone: 'warn' },
  funded: { label: 'ممولة وقيد التنفيذ', tone: 'info' },
  delivered: { label: 'بانتظار اعتمادك', tone: 'warn' },
  approved: { label: 'معتمدة وبانتظار التحرير', tone: 'info' },
  released: { label: 'تم تحرير الدفعة', tone: 'ok' },
};
const steps: { id: Status; label: string }[] = [
  { id: 'funded', label: 'التمويل' },
  { id: 'delivered', label: 'التسليم' },
  { id: 'approved', label: 'الاعتماد' },
  { id: 'released', label: 'تحرير الدفعة' },
];
const rank: Record<Status, number> = { pending: 0, funded: 1, delivered: 2, approved: 3, released: 4 };

interface Milestone { id: string; title: string; amount: number; due: string; status: Status }
interface Contract { id: string; title: string; by: string; created: string; milestones: Milestone[] }
interface Offer { id: string; by: string; price: number; days: number; revisions: number; note: string; steps: string[] }
interface Project { id: string; title: string; category: CategoryId; description: string; budget: number; days: number; created: string; offers: Offer[]; contractId?: string; accepted?: string }

/** يقسم المبلغ على المراحل ويضع الباقي في الأخيرة حتى يطابق المجموع السعر. */
function makeMilestones(total: number, days: number, titles: string[]): Milestone[] {
  const share = titles.length === 2 ? [0.5, 0.5] : [0.3, 0.4, 0.3];
  let used = 0;
  return titles.map((title, i) => {
    const last = i === titles.length - 1;
    const amount = last ? total - used : Math.round(total * share[i]);
    used += amount;
    return { id: `m${i + 1}`, title, amount, due: addDays(todayIso(), Math.max(1, Math.round((days * (i + 1)) / titles.length))), status: 'pending' };
  });
}

const notes = [
  'قرأت وصفك كاملاً. أقترح البدء بجلسة قصيرة لنتفق على المطلوب ثم أرسل لك نموذجاً أولياً خلال يومين.',
  'سبق أن نفذت أعمالاً قريبة من طلبك. السعر يشمل جولات التعديل المذكورة وتسليم الملفات كاملة.',
  'أقدم لك نسخة موسعة بجودة أعلى وتوثيق مفصل، مع متابعة أسبوعية حتى التسليم.',
];

function makeOffers(p: { category: CategoryId; budget: number; days: number }): Offer[] {
  const ranked = [...freelancers].sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category) || b.rating - a.rating);
  const price = [0.85, 1, 1.18];
  const time = [1.2, 1, 0.75];
  const titles = categoryPlan[p.category].steps;
  return ranked.slice(0, 3).map((f, i) => ({
    id: `o${i + 1}`,
    by: f.id,
    price: Math.round((p.budget * price[i]) / 10) * 10,
    days: Math.max(2, Math.round(p.days * time[i])),
    revisions: [2, 3, 5][i],
    note: notes[i],
    steps: i === 0 ? [titles[0], titles[titles.length - 1]] : titles,
  }));
}

const seedProjects = (): Project[] => [
  { id: 'p-cafe', title: 'هوية لمقهى مختص في حي الملقا', category: 'design', description: 'مقهى صغير يقدم قهوة مختصة وحلويات منزلية، نحتاج شعاراً وأكواباً وقائمة.', budget: 1600, days: 12, created: addDays(todayIso(), -3), offers: makeOffers({ category: 'design', budget: 1600, days: 12 }) },
];
const seedContracts = (): Contract[] => {
  const m = makeMilestones(2400, 18, categoryPlan.code.steps);
  m[0].status = 'released';
  m[1].status = 'delivered';
  return [{ id: 'c-honey', title: 'متجر إلكتروني للعسل الجبلي', by: 'faisal', created: addDays(todayIso(), -9), milestones: m }];
};

/* ───────── رسوم تجريدية ثابتة لكل معرّف ───────── */
function seeded(text: string) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const inks = ['#3a2f8f', '#ff8fab', '#f7f7f2', '#1d1845', '#b7aef0'];
function Art({ seed, className }: { seed: string; className?: string }) {
  const r = seeded(seed);
  const tiles = Array.from({ length: 12 }, (_, i) => {
    const bg = Math.floor(r() * inks.length);
    const fg = (bg + 1 + Math.floor(r() * (inks.length - 1))) % inks.length;
    const shape = Math.floor(r() * 5);
    const turn = Math.floor(r() * 4) * 90;
    return (
      <g key={i} transform={`translate(${(i % 4) * 100} ${Math.floor(i / 4) * 100})`}>
        <rect width="100" height="100" fill={inks[bg]} />
        <g transform={`rotate(${turn} 50 50)`} fill={inks[fg]}>
          {shape === 0 && <path d="M0 0H100A100 100 0 0 1 0 100Z" />}
          {shape === 1 && <path d="M0 50A50 50 0 0 1 100 50Z" />}
          {shape === 2 && <circle cx="50" cy="50" r="26" />}
          {shape === 3 && <path d="M0 0H33V67H67V33H100V100H0Z" />}
        </g>
      </g>
    );
  });
  return (
    <svg className={className} viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {tiles}
    </svg>
  );
}

/* ───────── عناصر صغيرة ───────── */
/** A count with its noun in the right Arabic form; 1 and 2 are words, so they carry no digit. */
const counted = (n: number, one: string, two: string, few: string, many: string) =>
  n === 1 || n === 2 ? arCount(n, one, two, few, many) : <><span className={s.num}>{n}</span> {n % 100 >= 3 && n % 100 <= 10 ? few : many}</>;

const Face = ({ name, big }: { name: string; big?: boolean }) => (
  <span className={big ? `${x.face} ${x.faceBig}` : x.face} aria-hidden="true">{name[0]}</span>
);
const Rating = ({ value }: { value: number }) => (
  <span className={x.rating}>
    <Icon name="star" size={15} />
    <span className={s.num}>{value.toFixed(1)}</span>
    <span className={x.srOnly}>من 5</span>
  </span>
);
const Reviews = ({ items }: { items: Freelancer['reviews'] }) => (
  <ul className={x.reviews}>
    {items.map((r) => (
      <li key={r.by}>
        <div className={s.spread}>
          <strong>{r.by}</strong>
          <Rating value={r.stars} />
        </div>
        <p>{r.text}</p>
      </li>
    ))}
  </ul>
);
function Missing({ title, nav, to, label }: { title: string; nav: Nav; to: Page; label: string }) {
  return (
    <div className={x.blank}>
      <h1>{title}</h1>
      <Link to={nav.href(to)} go={() => nav.go(to)} className={`${s.btn} ${s.btnPrimary}`}>{label}</Link>
    </div>
  );
}

/* ───────── استكشف ───────── */
function Explore({ nav }: { nav: Nav }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CategoryId | 'all'>('all');
  const [max, setMax] = useState(0);
  const [days, setDays] = useState(0);
  const [sort, setSort] = useState<'top' | 'price' | 'fast'>('top');
  const needle = q.trim().toLowerCase();
  const list = services
    .filter((v) => {
      const f = person(v.by);
      return (cat === 'all' || f.category === cat) && (!max || v.price <= max) && (!days || v.days <= days) && `${v.title} ${v.blurb} ${f.name} ${f.skills.join(' ')}`.toLowerCase().includes(needle);
    })
    .sort((a, b) => (sort === 'price' ? a.price - b.price : sort === 'fast' ? a.days - b.days : person(b.by).rating - person(a.by).rating));
  const reset = () => {
    setQ('');
    setCat('all');
    setMax(0);
    setDays(0);
  };
  return (
    <>
      <section className={x.hero}>
        <div className={x.wrap}>
          <h1>اطلب المهارة، وادفع حين ترى العمل</h1>
          <p>خدمات جاهزة بسعر واضح، أو مشروع تصفه ويأتيك العرض. المبلغ يبقى محجوزاً حتى تعتمد كل مرحلة.</p>
          <label className={x.search}>
            <Icon name="search" />
            <span className={x.srOnly}>ابحث عن خدمة</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="شعار، متجر، مقال، مونتاج" />
          </label>
        </div>
        <Art seed="mahara-hero" className={x.heroArt} />
      </section>

      <div className={x.wrap}>
        <div className={x.chips} role="group" aria-label="تصفية حسب المجال">
          {[{ id: 'all' as const, name: 'كل المجالات' }, ...categories].map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>
          ))}
        </div>
        <div className={x.filters}>
          <label className={s.field}>
            <span>أعلى سعر</span>
            <select className={s.input} value={max} onChange={(e) => setMax(Number(e.target.value))}>
              <option value={0}>أي سعر</option>
              {[500, 1000, 2000].map((n) => <option key={n} value={n}>حتى {sar(n)}</option>)}
            </select>
          </label>
          <label className={s.field}>
            <span>مدة التسليم</span>
            <select className={s.input} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={0}>أي مدة</option>
              <option value={7}>خلال 7 أيام</option>
              <option value={14}>خلال 14 يوماً</option>
            </select>
          </label>
          <label className={s.field}>
            <span>الترتيب</span>
            <select className={s.input} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
              <option value="top">الأعلى تقييماً</option>
              <option value="price">الأقل سعراً</option>
              <option value="fast">الأسرع تسليماً</option>
            </select>
          </label>
          <p className={x.count} role="status">عدد الخدمات: <span className={s.num}>{list.length}</span></p>
        </div>

        {list.length === 0 ? (
          <div className={x.blank}>
            <h2>لا توجد خدمة بهذه الشروط</h2>
            <p>وسّع السعر أو المدة، أو اطرح مشروعك ليأتيك العرض.</p>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={reset}>مسح البحث والتصفية</button>
          </div>
        ) : (
          <ul className={x.grid}>
            {list.map((v) => {
              const f = person(v.by);
              return (
                <li key={v.id}>
                  <Link to={nav.href('service', v.id)} go={() => nav.go('service', v.id)} className={x.card}>
                    <Art seed={v.id} className={x.cardArt} />
                    <span className={x.cardTitle}>{v.title}</span>
                    <span className={x.by}><Face name={f.name} />{f.name}<Rating value={f.rating} /></span>
                    <span className={x.cardFoot}>
                      <span>يبدأ من <b>{sar(v.price)}</b></span>
                      <span>{counted(v.days, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

/* ───────── الخدمة ───────── */
function ServiceView({ service, nav, ask, order }: { service: Service; nav: Nav; ask: Ask; order: (c: Contract) => void }) {
  const f = person(service.by);
  const plan = categoryPlan[f.category];
  const [tier, setTier] = useState<TierId>('plus');
  const [extra, setExtra] = useState<string[]>([]);
  const pack = tiers.find((t) => t.id === tier) ?? tiers[0];
  const chosen = plan.addons.filter((a) => extra.includes(a.id));
  const price = tierPrice(service.price, pack.mult) + chosen.reduce((sum, a) => sum + a.price, 0);
  const days = Math.max(1, Math.round(service.days * pack.dayMult) + chosen.reduce((sum, a) => sum + a.days, 0));

  const buy = () =>
    ask({
      title: 'تأكيد طلب الخدمة',
      body: <p>ستُنشأ مساحة عمل مع {f.name} بمبلغ {sar(price)} قبل الضريبة. الدفع محاكاة، ولن يُسحب أي مبلغ.</p>,
      label: 'تأكيد الطلب',
      action: () => order({ id: `c-${uid()}`, title: service.title, by: f.id, created: todayIso(), milestones: makeMilestones(price, days, [plan.steps[0], plan.steps[plan.steps.length - 1]]) }),
    });

  return (
    <div className={`${x.wrap} ${x.split}`}>
      <article className={x.main}>
        <Art seed={service.id} className={x.banner} />
        <h1>{service.title}</h1>
        <p className={x.lead}>{service.blurb}</p>
        <Link to={nav.href('freelancer', f.id)} go={() => nav.go('freelancer', f.id)} className={x.seller}>
          <Face name={f.name} />
          <span><strong>{f.name}</strong><small>{f.headline}</small></span>
          <Rating value={f.rating} />
        </Link>

        <h2>اختر الباقة</h2>
        <div className={x.tiers} role="group" aria-label="الباقات">
          {tiers.map((t) => (
            <button key={t.id} type="button" aria-pressed={tier === t.id} onClick={() => setTier(t.id)}>
              <span className={x.tierName}>{t.name}{tier === t.id && <Icon name="check" size={18} />}</span>
              <b>{sar(tierPrice(service.price, t.mult))}</b>
              <span>تسليم خلال {counted(Math.round(service.days * t.dayMult), 'يوم واحد', 'يومين', 'أيام', 'يوماً')}</span>
              <span>جولات التعديل: <span className={s.num}>{t.revisions}</span></span>
              <span className={x.includes}>
                {plan.includes.slice(0, t.includes).map((i) => <span key={i}><Icon name="check" size={14} />{i}</span>)}
              </span>
            </button>
          ))}
        </div>

        <h2>إضافات اختيارية</h2>
        <ul className={x.addons}>
          {plan.addons.map((a) => (
            <li key={a.id}>
              <label>
                <input type="checkbox" checked={extra.includes(a.id)} onChange={(e) => setExtra((l) => (e.target.checked ? [...l, a.id] : l.filter((i) => i !== a.id)))} />
                <span>{a.name}</span>
                <b>{sar(a.price)}</b>
              </label>
            </li>
          ))}
        </ul>

        <h2>آراء العملاء</h2>
        <Reviews items={f.reviews} />
      </article>

      <aside className={x.ticket} aria-label="ملخص السعر">
        <h2>طلبك</h2>
        <dl>
          <div><dt>باقة {pack.name}</dt><dd>{sar(tierPrice(service.price, pack.mult))}</dd></div>
          {chosen.map((a) => <div key={a.id}><dt>{a.name}</dt><dd>{sar(a.price)}</dd></div>)}
          <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(price * VAT, 2)}</dd></div>
        </dl>
        <p className={x.total} aria-live="polite"><span>الإجمالي</span><b>{sar(withVat(price), 2)}</b></p>
        <p className={s.small}>التسليم خلال {counted(days, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}</p>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={buy}>اطلب الخدمة</button>
        <p className={x.hint}><Icon name="shield" size={16} />الدفع محاكاة لأغراض العرض فقط.</p>
      </aside>
    </div>
  );
}

/* ───────── اطرح مشروعك ───────── */
const emptyDraft = { title: '', category: 'design' as CategoryId, description: '', budget: '', days: '' };
type Draft = typeof emptyDraft;
const stepNames = ['المطلوب', 'الميزانية والمدة', 'المراجعة'];

function checkStep(d: Draft, step: number) {
  const e: Partial<Record<keyof Draft, string>> = {};
  if (step === 0) {
    if (d.title.trim().length < 8) e.title = 'اكتب عنواناً من 8 أحرف على الأقل';
    if (d.description.trim().length < 20) e.description = 'صف المشروع بعشرين حرفاً على الأقل';
  }
  if (step === 1) {
    const b = Number(d.budget);
    const n = Number(d.days);
    if (!(b >= 200 && b <= 100000)) e.budget = 'أدخل ميزانية بين 200 و100,000 ر.س';
    if (!(Number.isInteger(n) && n >= 2 && n <= 90)) e.days = 'أدخل مدة بين يومين و90 يوماً';
  }
  return e;
}

function Post({ draft, setDraft, publish }: { draft: Draft; setDraft: Dispatch<SetStateAction<Draft>>; publish: (p: Project) => void }) {
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<ReturnType<typeof checkStep>>({});
  const [pending, run] = usePending();
  const set = (key: keyof Draft, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const submit = () => {
    const found = checkStep(draft, step);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (step < 2) return setStep(step + 1);
    run(() => {
      const base = { category: draft.category, budget: Number(draft.budget), days: Number(draft.days) };
      setDraft(emptyDraft);
      publish({ ...base, id: `p-${uid()}`, title: draft.title.trim(), description: draft.description.trim(), created: todayIso(), offers: makeOffers(base) });
    });
  };
  const error = (key: keyof Draft) => errors[key] && <em className={x.error} id={`err-${key}`}>{errors[key]}</em>;
  const invalid = (key: keyof Draft) => ({ 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? `err-${key}` : undefined });

  return (
    <div className={`${x.wrap} ${x.narrow}`}>
      <h1>صف مشروعك مرة واحدة</h1>
      <p className={x.lead}>تصلك ثلاثة عروض تجريبية فور النشر، تقارنها جنباً إلى جنب.</p>
      <ol className={x.wizardSteps}>
        {stepNames.map((n, i) => (
          <li key={n} aria-current={i === step ? 'step' : undefined} data-done={i < step}>
            <span className={s.num}>{i < step ? <Icon name="check" size={16} /> : i + 1}</span>{n}
          </li>
        ))}
      </ol>
      <form className={x.form} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {step === 0 && (
          <>
            <label className={s.field}>
              <span>المجال</span>
              <select className={s.input} value={draft.category} onChange={(e) => set('category', e.target.value)}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className={s.field}>
              <span>عنوان المشروع</span>
              <input className={s.input} value={draft.title} maxLength={80} onChange={(e) => set('title', e.target.value)} placeholder="مثال: متجر صغير لبيع التمور" {...invalid('title')} />
              {error('title')}
            </label>
            <label className={s.field}>
              <span>ماذا تريد بالضبط؟</span>
              <textarea className={s.input} rows={5} maxLength={600} value={draft.description} onChange={(e) => set('description', e.target.value)} placeholder="من زبائنك، وما الذي تنتظر استلامه، وأي أمثلة تعجبك" {...invalid('description')} />
              {error('description')}
            </label>
          </>
        )}
        {step === 1 && (
          <>
            <label className={s.field}>
              <span>الميزانية التقريبية بالريال، قبل الضريبة</span>
              <input className={s.input} type="number" inputMode="numeric" value={draft.budget} onChange={(e) => set('budget', e.target.value)} placeholder="1500" {...invalid('budget')} />
              {error('budget')}
            </label>
            <label className={s.field}>
              <span>المدة المتاحة بالأيام</span>
              <input className={s.input} type="number" inputMode="numeric" value={draft.days} onChange={(e) => set('days', e.target.value)} placeholder="14" {...invalid('days')} />
              {error('days')}
            </label>
          </>
        )}
        {step === 2 && (
          <div className={x.review}>
            <h2>{draft.title}</h2>
            <p>{draft.description}</p>
            <dl>
              <div><dt>المجال</dt><dd>{categoryName(draft.category)}</dd></div>
              <div><dt>الميزانية</dt><dd>{sar(Number(draft.budget))}</dd></div>
              <div><dt>المدة</dt><dd>{counted(Number(draft.days), 'يوم واحد', 'يومان', 'أيام', 'يوماً')}</dd></div>
            </dl>
          </div>
        )}
        <div className={s.spread}>
          <button type="button" className={s.btn} disabled={step === 0 || pending} onClick={() => setStep(step - 1)}>السابق</button>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>
            {step < 2 ? 'التالي' : pending ? 'جارٍ النشر' : 'انشر المشروع'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ───────── مقارنة العروض ───────── */
function Proposals({ projects, param, nav, ask, accept }: { projects: Project[]; param: string; nav: Nav; ask: Ask; accept: (p: Project, o: Offer) => void }) {
  if (!projects.length) return <Missing title="لم تطرح أي مشروع بعد" nav={nav} to="post" label="اطرح مشروعك" />;
  const project = param ? projects.find((p) => p.id === param) : projects[0];
  if (!project) return <Missing title="هذا المشروع غير موجود" nav={nav} to="proposals" label="عرض مشاريعك" />;
  const low = Math.min(...project.offers.map((o) => o.price));
  const fast = Math.min(...project.offers.map((o) => o.days));
  const top = Math.max(...project.offers.map((o) => person(o.by).rating));
  return (
    <div className={x.wrap}>
      <h1>قارن العروض</h1>
      {projects.length > 1 && (
        <nav className={x.chips} aria-label="مشاريعك">
          {projects.map((p) => (
            <Link key={p.id} to={nav.href('proposals', p.id)} go={() => nav.go('proposals', p.id)} current={p.id === project.id}>{p.title}</Link>
          ))}
        </nav>
      )}
      <div className={x.brief}>
        <h2>{project.title}</h2>
        <p>{project.description}</p>
        <p className={s.small}>
          ميزانيتك <b>{sar(project.budget)}</b> خلال {counted(project.days, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}. نُشر في {gDate(project.created)}.
        </p>
      </div>
      <ul className={x.compare} style={{ '--cols': project.offers.length } as CSSProperties}>
        {project.offers.map((o) => {
          const f = person(o.by);
          const won = project.accepted === o.id;
          const diff = o.price - project.budget;
          return (
            <li key={o.id} className={x.offer} data-won={won}>
              <div className={x.offerHead}>
                <Face name={f.name} />
                <Link to={nav.href('freelancer', f.id)} go={() => nav.go('freelancer', f.id)} className={x.offerName}>{f.name}</Link>
                <span className={x.flags}>
                  {o.price === low && <span>الأقل سعراً</span>}
                  {o.days === fast && <span>الأسرع</span>}
                  {f.rating === top && <span>الأعلى تقييماً</span>}
                </span>
              </div>
              <p className={x.price}><b>{sar(o.price)}</b><small>{diff === 0 ? 'مطابق لميزانيتك' : `${diff > 0 ? 'أعلى' : 'أقل'} من ميزانيتك بمقدار ${sar(Math.abs(diff))}`}</small></p>
              <p className={x.fact}><span>التسليم</span><b>{counted(o.days, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}</b></p>
              <p className={x.fact}><span>التقييم</span><Rating value={f.rating} /></p>
              <p className={x.fact}><span>أعمال منجزة</span><b className={s.num}>{f.jobs}</b></p>
              <p className={x.fact}><span>جولات التعديل</span><b className={s.num}>{o.revisions}</b></p>
              <ol className={x.plan} aria-label="مراحل العرض">
                {o.steps.map((t) => <li key={t}>{t}</li>)}
              </ol>
              <p className={x.note}>{o.note}</p>
              {won && project.contractId ? (
                <Link to={nav.href('workspace', project.contractId)} go={() => nav.go('workspace', project.contractId)} className={`${s.btn} ${s.btnPrimary}`}>افتح مساحة العمل</Link>
              ) : (
                <button
                  type="button"
                  className={`${s.btn} ${s.btnPrimary}`}
                  disabled={!!project.accepted}
                  onClick={() => ask({ title: `قبول عرض ${f.name}`, body: <p>المبلغ {sar(o.price)} قبل الضريبة على {counted(o.steps.length, 'مرحلة واحدة', 'مرحلتين', 'مراحل', 'مرحلة')}. لا يُحجز شيء حتى تموّل أول مرحلة.</p>, label: 'قبول العرض', action: () => accept(project, o) })}
                >
                  {project.accepted ? 'اخترت عرضاً آخر' : 'اقبل هذا العرض'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────── مساحة العمل ───────── */
function Workspace({ contracts, param, nav, ask, update, notify }: { contracts: Contract[]; param: string; nav: Nav; ask: Ask; update: (cid: string, mid: string, status: Status) => void; notify: Notify }) {
  const [pending, run] = usePending();
  if (!contracts.length) return <Missing title="لا توجد أعمال جارية" nav={nav} to="explore" label="استكشف الخدمات" />;
  const contract = param ? contracts.find((c) => c.id === param) : contracts[0];
  if (!contract) return <Missing title="مساحة العمل غير موجودة" nav={nav} to="workspace" label="عرض أعمالك" />;
  const f = person(contract.by);
  const total = contract.milestones.reduce((a, m) => a + m.amount, 0);
  const released = contract.milestones.filter((m) => m.status === 'released').reduce((a, m) => a + m.amount, 0);
  const held = contract.milestones.filter((m) => m.status !== 'released' && m.status !== 'pending').reduce((a, m) => a + m.amount, 0);
  const active = contract.milestones.find((m) => m.status !== 'released');

  const move = (m: Milestone, status: Status, text: string) => run(() => { update(contract.id, m.id, status); notify(text); });
  const action = (m: Milestone) => {
    const primary = `${s.btn} ${s.btnPrimary}`;
    switch (m.status) {
      case 'pending':
        return (
          <button type="button" className={primary} disabled={pending} onClick={() => ask({ title: 'تمويل المرحلة', body: <p>يُحجز {sar(withVat(m.amount), 2)} شاملاً ضريبة 15% حتى تعتمد العمل. هذا دفع محاكى.</p>, label: 'موّل المرحلة', action: () => { update(contract.id, m.id, 'funded'); notify('تم تمويل المرحلة (محاكاة)'); } })}>موّل المرحلة</button>
        );
      case 'funded':
        return (
          <button type="button" className={primary} disabled={pending} onClick={() => move(m, 'delivered', 'وصل التسليم، راجعه ثم اعتمده')}>{pending ? 'جارٍ التسليم' : 'محاكاة تسليم المستقل'}</button>
        );
      case 'delivered':
        return (
          <>
            <button type="button" className={primary} disabled={pending} onClick={() => move(m, 'approved', 'تم اعتماد التسليم')}>{pending ? 'جارٍ التنفيذ' : 'اعتمد التسليم'}</button>
            <button type="button" className={s.btn} disabled={pending} onClick={() => move(m, 'funded', 'أُرسل طلب التعديل إلى المستقل')}>اطلب تعديلاً</button>
          </>
        );
      case 'approved':
        return (
          <button type="button" className={primary} disabled={pending} onClick={() => ask({ title: 'تحرير الدفعة', body: <p>سيُحوَّل {sar(m.amount)} إلى {f.name}. لا يمكن التراجع بعد التحرير.</p>, label: 'حرّر الدفعة', action: () => { update(contract.id, m.id, 'released'); notify('تم تحرير الدفعة (محاكاة)'); } })}>حرّر الدفعة</button>
        );
      case 'released':
        return null;
    }
  };

  return (
    <div className={x.wrap}>
      <h1>مساحة العمل</h1>
      {contracts.length > 1 && (
        <nav className={x.chips} aria-label="أعمالك">
          {contracts.map((c) => (
            <Link key={c.id} to={nav.href('workspace', c.id)} go={() => nav.go('workspace', c.id)} current={c.id === contract.id}>{c.title}</Link>
          ))}
        </nav>
      )}
      <div className={x.ledger}>
        <h2>{contract.title}</h2>
        <p>مع <Link to={nav.href('freelancer', f.id)} go={() => nav.go('freelancer', f.id)} className={x.inline}>{f.name}</Link>، بدأ في {gDate(contract.created)}</p>
        <div className={x.meter} role="img" aria-label={`محرر ${sar(released)} ومحجوز ${sar(held)} من ${sar(total)}`}>
          <i data-kind="released" style={{ width: `${(released / total) * 100}%` }} />
          <i data-kind="held" style={{ width: `${(held / total) * 100}%` }} />
        </div>
        <dl>
          <div><dt>قيمة العقد قبل الضريبة</dt><dd>{sar(total)}</dd></div>
          <div data-kind="held"><dt>محجوز في الضمان</dt><dd>{sar(held)}</dd></div>
          <div data-kind="released"><dt>محرر للمستقل</dt><dd>{sar(released)}</dd></div>
        </dl>
        <p className={x.hint}><Icon name="lock" size={16} />جميع المدفوعات محاكاة داخل متصفحك.</p>
      </div>

      {!active && (
        <p className={x.done} role="status"><Icon name="award" size={28} />اكتمل المشروع وحُررت كل الدفعات.</p>
      )}

      <ol className={x.milestones}>
        {contract.milestones.map((m, i) => (
          <li key={m.id} data-active={m === active}>
            <div className={x.milestoneHead}>
              <h3>المرحلة <span className={s.num}>{i + 1}</span>: {m.title}</h3>
              <b>{sar(m.amount)}</b>
            </div>
            <div className={s.row}>
              <Tag t={statusMeta[m.status].tone}>{statusMeta[m.status].label}</Tag>
              <span className={s.small}>الموعد {gDate(m.due)}</span>
            </div>
            <ol className={x.stepper} aria-label="خطوات الضمان">
              {steps.map((st) => {
                const done = rank[m.status] >= rank[st.id];
                return (
                  <li key={st.id} data-done={done} aria-current={rank[st.id] === rank[m.status] ? 'step' : undefined}>
                    <span>{done && <Icon name="check" size={14} />}</span>
                    {st.label}
                    <span className={x.srOnly}>{done ? 'تمت' : 'لم تتم'}</span>
                  </li>
                );
              })}
            </ol>
            {m === active && <div className={s.row}>{action(m)}</div>}
            {m !== active && m.status === 'pending' && <p className={s.small}>تبدأ بعد تحرير المرحلة السابقة.</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ───────── المستقل ───────── */
function Profile({ f, nav, hire }: { f: Freelancer; nav: Nav; hire: (category: CategoryId) => void }) {
  const [work, setWork] = useState<string | null>(null);
  return (
    <>
      <header className={x.profile}>
        <div className={x.wrap}>
          <Face name={f.name} big />
          <h1>{f.name}</h1>
          <p>{f.headline}، {f.city}</p>
          <dl>
            <div><dt>التقييم</dt><dd><Rating value={f.rating} /></dd></div>
            <div><dt>أعمال منجزة</dt><dd><span className={s.num}>{f.jobs}</span></dd></div>
            <div><dt>التسليم في الموعد</dt><dd><span className={s.num}>{f.onTime}%</span></dd></div>
          </dl>
          <button type="button" className={`${s.btn} ${x.pink}`} onClick={() => hire(f.category)}>اطرح مشروعاً في {categoryName(f.category)}</button>
        </div>
      </header>
      <div className={x.wrap}>
        <p className={x.lead}>{f.bio}</p>
        <ul className={x.skills} aria-label="المهارات">
          {f.skills.map((k) => <li key={k}>{k}</li>)}
        </ul>
        <h2>من أعماله</h2>
        <ul className={x.gallery}>
          {f.portfolio.map((p) => (
            <li key={p}>
              <button type="button" onClick={() => setWork(p)}>
                <Art seed={`${f.id}-${p}`} />
                <span>{p}</span>
              </button>
            </li>
          ))}
        </ul>
        <h2>خدماته</h2>
        <ul className={x.rows}>
          {services.filter((v) => v.by === f.id).map((v) => (
            <li key={v.id}>
              <Link to={nav.href('service', v.id)} go={() => nav.go('service', v.id)}>
                <span>{v.title}</span><b>{sar(v.price)}</b><Icon name="chevL" size={18} />
              </Link>
            </li>
          ))}
          {!services.some((v) => v.by === f.id) && <li className={x.none}>لا توجد خدمات جاهزة حالياً.</li>}
        </ul>
        <h2>آراء العملاء</h2>
        <Reviews items={f.reviews} />
        <h2>مستقلون آخرون</h2>
        <nav className={x.chips} aria-label="مستقلون آخرون">
          {freelancers.filter((o) => o.id !== f.id).map((o) => (
            <Link key={o.id} to={nav.href('freelancer', o.id)} go={() => nav.go('freelancer', o.id)}>{o.name}</Link>
          ))}
        </nav>
      </div>
      {work && (
        <Dialog title={work} onClose={() => setWork(null)}>
          <Art seed={`${f.id}-${work}`} className={x.banner} />
          <p>عمل توضيحي ضمن معرض {f.name}.</p>
          <button type="button" className={s.btn} onClick={() => setWork(null)}>إغلاق</button>
        </Dialog>
      )}
    </>
  );
}

/* ───────── الجذر ───────── */
const titles: Record<Page, string> = { explore: 'استكشف الخدمات', service: 'تفاصيل الخدمة', post: 'اطرح مشروعك', proposals: 'العروض', workspace: 'مساحة العمل', freelancer: 'ملف المستقل' };

export default function Mahara() {
  const { page, param, go, href } = useRoute('mahara', pages, pages[0]);
  const nav: Nav = { go, href };
  const [projects, setProjects] = usePersisted<Project[]>('mahara:projects', seedProjects);
  const [contracts, setContracts] = usePersisted<Contract[]>('mahara:contracts', seedContracts);
  const [draft, setDraft] = usePersisted<Draft>('mahara:draft', emptyDraft);
  const [toast, notify] = useToast();
  const [confirm, setConfirm] = useState<Parameters<Ask>[0] | null>(null);
  const [pending, run] = usePending();
  useTitle(`${titles[page]} — مهارة`);

  const openContract = (c: Contract, text: string) => {
    setContracts((l) => [c, ...l]);
    notify(text);
    go('workspace', c.id);
  };
  const accept = (p: Project, o: Offer) => {
    const c: Contract = { id: `c-${uid()}`, title: p.title, by: o.by, created: todayIso(), milestones: makeMilestones(o.price, o.days, o.steps) };
    setProjects((l) => l.map((i) => (i.id === p.id ? { ...i, accepted: o.id, contractId: c.id } : i)));
    openContract(c, 'قبلت العرض، موّل المرحلة الأولى لتبدأ');
  };
  const update = (cid: string, mid: string, status: Status) =>
    setContracts((l) => l.map((c) => (c.id === cid ? { ...c, milestones: c.milestones.map((m) => (m.id === mid ? { ...m, status } : m)) } : c)));
  const hire = (category: CategoryId) => {
    setDraft((d) => ({ ...d, category }));
    go('post');
  };

  const waiting = projects.filter((p) => !p.accepted).length;
  const links: { id: Page; label: string; count?: number }[] = [
    { id: 'explore', label: 'استكشف' },
    { id: 'post', label: 'اطرح مشروعك' },
    { id: 'proposals', label: 'العروض', count: waiting },
    { id: 'workspace', label: 'مساحة العمل' },
  ];

  const service = param ? services.find((v) => v.id === param) : services[0];
  const freelancer = param ? freelancers.find((f) => f.id === param) : freelancers[0];

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <div className={x.wrap}>
          <Link to={href('explore')} go={() => go('explore')} className={x.logo}>
            <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
              <path d="M2 2H30A28 28 0 0 1 2 30Z" fill="#ff8fab" />
              <path d="M16 16H30V30H16Z" fill="#3a2f8f" />
            </svg>
            مهارة
          </Link>
          <nav aria-label="أقسام الموقع">
            {links.map((l) => (
              <Link key={l.id} to={href(l.id)} go={() => go(l.id)} current={page === l.id}>
                {l.label}
                {!!l.count && <span className={x.badge}><span className={x.srOnly}>مشاريع تنتظر قرارك: </span>{l.count}</span>}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main key={`${page}/${param}`}>
        {page === 'explore' && <Explore nav={nav} />}
        {page === 'service' && (service ? <ServiceView key={service.id} service={service} nav={nav} ask={setConfirm} order={(c) => openContract(c, 'تم إنشاء طلبك (محاكاة)')} /> : <Missing title="هذه الخدمة غير موجودة" nav={nav} to="explore" label="العودة إلى الخدمات" />)}
        {page === 'post' && <Post draft={draft} setDraft={setDraft} publish={(p) => { setProjects((l) => [p, ...l]); notify('نُشر مشروعك ووصلت ثلاثة عروض'); go('proposals', p.id); }} />}
        {page === 'proposals' && <Proposals projects={projects} param={param} nav={nav} ask={setConfirm} accept={accept} />}
        {page === 'workspace' && <Workspace contracts={contracts} param={param} nav={nav} ask={setConfirm} update={update} notify={notify} />}
        {page === 'freelancer' && (freelancer ? <Profile key={freelancer.id} f={freelancer} nav={nav} hire={hire} /> : <Missing title="لم نجد هذا المستقل" nav={nav} to="explore" label="العودة إلى الخدمات" />)}
      </main>

      <footer className={x.footer}>مهارة نموذج واجهة تجريبي. الأسماء والأعمال والمدفوعات كلها محاكاة.</footer>

      {confirm && (
        <Dialog title={confirm.title} onClose={() => !pending && setConfirm(null)}>
          {confirm.body}
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={pending} onClick={() => run(() => { setConfirm(null); confirm.action(); })}>
              {pending ? 'جارٍ التنفيذ' : confirm.label}
            </button>
            <button type="button" className={s.btn} disabled={pending} onClick={() => setConfirm(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
