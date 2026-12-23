import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './khabar.module.css';
import { Empty, PhoneStage, Sheet, TabBar, gDate, hijri, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['feed', 'article', 'brief', 'live', 'saved'] as const;
type Page = (typeof PAGES)[number];
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;

const BRIEF_SECONDS = 12;
const SIZES = [
  { id: 0, label: 'صغير', px: 16 },
  { id: 1, label: 'متوسط', px: 18 },
  { id: 2, label: 'كبير', px: 21 },
  { id: 3, label: 'كبير جداً', px: 24 },
];

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────── content (all fictional) ───────── */
type Topic = 'local' | 'economy' | 'tech' | 'sport' | 'culture' | 'science';
type Scene = 'skyline' | 'coast' | 'palms' | 'court' | 'pages' | 'grid' | 'stars';

const TOPICS: { id: Topic; label: string; note: string }[] = [
  { id: 'local', label: 'محليات', note: 'المدن والأحياء والخدمات' },
  { id: 'economy', label: 'اقتصاد', note: 'المتاجر والعمل والأسعار' },
  { id: 'tech', label: 'تقنية', note: 'التطبيقات والأجهزة' },
  { id: 'sport', label: 'رياضة', note: 'أندية الأحياء والسباقات' },
  { id: 'culture', label: 'ثقافة', note: 'الكتب والمعارض والمسرح' },
  { id: 'science', label: 'علوم', note: 'الفلك والبيئة' },
];
const topicLabel = (id: Topic) => TOPICS.find((t) => t.id === id)?.label ?? '';

interface Story {
  id: string;
  topic: Topic;
  title: string;
  dek: string;
  author: string;
  city: string;
  daysAgo: number;
  at: number;
  minutes: number;
  scene: Scene;
  body: string[];
  points: string;
}

const STORIES: Story[] = [
  {
    id: 'shade-walk', topic: 'local', scene: 'palms', city: 'الرياض', author: 'ريم العتيبي', daysAgo: 0, at: 450, minutes: 4,
    title: 'ممشى مظلل بطول ثلاثة كيلومترات يفتح في حي الندى',
    dek: 'أشجار محلية ومقاعد ونقاط ماء تربط المدارس بالمسجد وسوق الحي.',
    points: 'ممشى جديد في حي الندى يربط المدارس بالسوق، ويبقى مفتوحاً طوال اليوم.',
    body: [
      'افتتحت جمعية ظل الأهلية صباح اليوم المرحلة الأولى من ممشى حي الندى، وهو مسار بطول ثلاثة كيلومترات تغطي معظمه مظلات قماشية وأشجار سدر وطلح.',
      'يقول منسق المشروع ماجد الدوسري إن الفكرة بدأت من شكوى متكررة: الأطفال يمشون إلى المدرسة على رصيف ضيق بلا ظل. وأضاف أن السكان اختاروا مسار الممشى بأنفسهم في ثلاث جلسات مفتوحة.',
      'تتوزع على المسار ست نقاط لشرب الماء وأربع وعشرون مقعداً، وإنارة خافتة تعمل بعد المغرب.',
      'المرحلة الثانية، التي تمتد إلى الحديقة الغربية، مقررة بعد الصيف القادم إذا اكتمل جمع تكلفتها من رعاة محليين.',
    ],
  },
  {
    id: 'night-bus', topic: 'local', scene: 'skyline', city: 'جدة', author: 'سلطان الحربي', daysAgo: 1, at: 1020, minutes: 3,
    title: 'خط حافلات ليلي تجريبي يصل الكورنيش بأحياء الشرق',
    dek: 'رحلة كل عشرين دقيقة في عطلة نهاية الأسبوع لمدة ثلاثة أشهر.',
    points: 'حافلات ليلية تجريبية من الكورنيش إلى شرق جدة مساء الخميس والجمعة.',
    body: [
      'تبدأ شركة مسارات البحر، وهي مشغل نقل خيالي في هذه الحكاية، تشغيل خط ليلي تجريبي يمتد من الكورنيش حتى أحياء شرق المدينة.',
      'تنطلق الرحلة الأولى عند 8:00 مساءً والأخيرة عند 2:00 صباحاً، وسعر التذكرة الواحدة 4 ر.س.',
      'ستقرر الشركة استمرار الخط بعد ثلاثة أشهر بناءً على عدد الركاب وملاحظاتهم.',
    ],
  },
  {
    id: 'loom-shop', topic: 'economy', scene: 'grid', city: 'الأحساء', author: 'هند القحطاني', daysAgo: 0, at: 615, minutes: 5,
    title: 'ورشة نسيج عائلية تتحول إلى متجر يشحن إلى خمس عشرة مدينة',
    dek: 'بدأت بنول واحد في مجلس البيت، واليوم توظف إحدى عشرة حرفية.',
    points: 'ورشة نسيج في الأحساء تنمو إلى متجر وتوظف إحدى عشرة حرفية.',
    body: [
      'في غرفة كانت مجلساً للضيوف، نصبت أم فيصل نولها الأول قبل سبع سنوات. اليوم تحمل الورشة اسم نسيج المدار وتستقبل طلبات من خمس عشرة مدينة.',
      'تقول ابنتها لمى، التي تدير المبيعات، إن أصعب مرحلة كانت تسعير القطعة: ساعات العمل لا تظهر للمشتري، فصرنا نكتبها على البطاقة.',
      'يبلغ متوسط سعر السجادة الصغيرة 340 ر.س شاملاً ضريبة القيمة المضافة 15%، وتستغرق حياكتها أربعة أيام.',
      'تخطط العائلة لتدريب ست حرفيات جديدات خلال العام القادم.',
    ],
  },
  {
    id: 'coffee-price', topic: 'economy', scene: 'skyline', city: 'الدمام', author: 'تركي الشمري', daysAgo: 2, at: 540, minutes: 3,
    title: 'مقاهي الحي تجرب الشراء الجماعي لحبوب البن',
    dek: 'تسعة مقاه صغيرة تطلب معاً لتخفيض تكلفة الشحنة الواحدة.',
    points: 'تسعة مقاه في الدمام تشتري البن معاً لخفض التكلفة.',
    body: [
      'اتفقت تسعة مقاه صغيرة على جمع طلباتها من حبوب البن في شحنة شهرية واحدة.',
      'بحسب أصحابها، انخفضت تكلفة الكيلوغرام من 96 ر.س إلى 81 ر.س خلال التجربة الأولى.',
      'يبقى التحدي في الاتفاق على درجة التحميص، إذ يصر كل مقهى على وصفته.',
    ],
  },
  {
    id: 'offline-maps', topic: 'tech', scene: 'grid', city: 'الرياض', author: 'عبدالعزيز المطيري', daysAgo: 0, at: 700, minutes: 4,
    title: 'طلاب يطورون خريطة للمباني الجامعية تعمل دون اتصال',
    dek: 'مشروع تخرج يرشد الزائر من البوابة إلى القاعة بتعليمات نصية واضحة.',
    points: 'خريطة جامعية من تطوير طلاب تعمل دون إنترنت وتدعم قارئ الشاشة.',
    body: [
      'طور ثلاثة طلاب تطبيقاً يرشد الزائر داخل المباني الجامعية دون الحاجة إلى اتصال بالشبكة.',
      'يعتمد التطبيق على رموز مطبوعة عند المداخل؛ يمسحها المستخدم فيعرف موقعه ثم يتلقى تعليمات من نوع: اصعد طابقاً ثم اتجه يميناً.',
      'اختبرت الفكرة مع طلاب مكفوفين، وأضيف بناءً على ملاحظاتهم وصف لمواضع الأبواب والسلالم.',
      'النسخة الأولى تغطي مبنيين فقط، ويبحث الفريق عن متطوعين لرسم البقية.',
    ],
  },
  {
    id: 'repair-club', topic: 'tech', scene: 'pages', city: 'بريدة', author: 'دانة السبيعي', daysAgo: 3, at: 1140, minutes: 3,
    title: 'نادي الإصلاح يعيد أكثر من مئتي جهاز إلى الخدمة',
    dek: 'لقاء شهري يتعلم فيه الزوار إصلاح أجهزتهم بدلاً من رميها.',
    points: 'نادي تطوعي في بريدة يصلح الأجهزة المنزلية ويعلم أصحابها.',
    body: [
      'في السبت الأول من كل شهر تتحول قاعة المكتبة إلى ورشة صغيرة يجلس فيها المتطوعون خلف مفكاتهم.',
      'أكثر الأعطال تكراراً بحسب المشرفين: أسلاك مقطوعة قرب المقبس، وأزرار عالقة.',
      'القاعدة الوحيدة أن يشارك صاحب الجهاز في الإصلاح بيديه.',
    ],
  },
  {
    id: 'oasis-final', topic: 'sport', scene: 'court', city: 'الأحساء', author: 'فهد الزهراني', daysAgo: 0, at: 1290, minutes: 3,
    title: 'الواحة يحسم نهائي دوري الأحياء بفارق نقطتين',
    dek: 'رمية في الثانية الأخيرة تمنح الفريق لقبه الأول في كرة السلة.',
    points: 'نادي الواحة بطل دوري الأحياء لكرة السلة: 71 مقابل 69.',
    body: [
      'بنتيجة 71 مقابل 69 توج نادي الواحة بلقب دوري الأحياء لكرة السلة أمام نادي النخيل.',
      'ظل الفارق لا يتجاوز أربع نقاط طوال الربع الأخير، قبل أن يسجل الشاب ياسر العمري رمية الفوز.',
      'قال مدرب الواحة إن الفريق تدرب معظم الموسم في ملعب مكشوف بعد صلاة العشاء.',
    ],
  },
  {
    id: 'green-trail', topic: 'sport', scene: 'palms', city: 'أبها', author: 'نورة الغامدي', daysAgo: 1, at: 420, minutes: 3,
    title: 'ماراثون الدرب الأخضر يستقبل ألفاً ومئتي عداء',
    dek: 'ثلاث مسافات بين المدرجات الزراعية، ومسار خاص للعائلات.',
    points: 'سباق جبلي في أبها بثلاث مسافات ومسار للعائلات.',
    body: [
      'أعلن منظمو ماراثون الدرب الأخضر اكتمال التسجيل بألف ومئتي مشارك.',
      'تتوزع المسافات على 5 و10 و21 كيلومتراً، ويمر أطولها بين المدرجات الزراعية.',
      'ينصح المنظمون بالوصول قبل الانطلاق بساعة لأن الطرق المؤدية إلى نقطة البداية ضيقة.',
    ],
  },
  {
    id: 'book-swap', topic: 'culture', scene: 'pages', city: 'المدينة المنورة', author: 'أمل الجهني', daysAgo: 1, at: 960, minutes: 4,
    title: 'رف في محطة الانتظار يتحول إلى مكتبة تبادل',
    dek: 'خذ كتاباً واترك آخر: ثلاثمئة عنوان تدور بين المسافرين.',
    points: 'رف تبادل كتب في محطة انتظار يضم ثلاثمئة عنوان.',
    body: [
      'بدأ الأمر بعشرين كتاباً وضعتها معلمة متقاعدة على رف خشبي، مع ورقة كتبت عليها: خذ كتاباً واترك آخر.',
      'بعد عام تجاوز عدد العناوين ثلاثمئة، وصار المسافرون يتركون ملاحظات صغيرة بين الصفحات.',
      'يتطوع طلاب من الحي لترتيب الرف كل خميس وإصلاح الأغلفة الممزقة.',
    ],
  },
  {
    id: 'roof-stage', topic: 'culture', scene: 'skyline', city: 'الطائف', author: 'بدر السلمي', daysAgo: 4, at: 1200, minutes: 3,
    title: 'مسرح على السطح يقدم عروضه لأربعين متفرجاً فقط',
    dek: 'فرقة شابة تفضل القرب من الجمهور على القاعات الكبيرة.',
    points: 'فرقة مسرحية في الطائف تعرض على سطح لأربعين متفرجاً.',
    body: [
      'على سطح مبنى قديم نصبت فرقة الوردة أربعين كرسياً وستارة واحدة.',
      'يقول مخرج العرض إن صغر المكان يلغي الحاجة إلى مكبرات الصوت ويجعل كل همسة مسموعة.',
      'تباع التذكرة بسعر 35 ر.س، وتنفد عادة خلال يومين.',
    ],
  },
  {
    id: 'dark-sky', topic: 'science', scene: 'stars', city: 'العلا', author: 'سارة العنزي', daysAgo: 0, at: 320, minutes: 5,
    title: 'هواة الفلك يرسمون خريطة لأشد المواقع ظلاماً',
    dek: 'قياسات من ستين نقطة تساعد الزوار على اختيار مكان الرصد.',
    points: 'خريطة أهلية لمواقع رصد النجوم بعيداً عن التلوث الضوئي.',
    body: [
      'على مدى تسعة أشهر قاس أعضاء نادي سهيل للفلك سطوع السماء ليلاً في ستين نقطة.',
      'تظهر الخريطة أن الابتعاد خمسة عشر كيلومتراً عن الإنارة يكفي لمضاعفة عدد النجوم المرئية تقريباً.',
      'يدعو النادي الزوار إلى استخدام إضاءة حمراء خافتة وعدم ترك أي مخلفات في المواقع.',
      'الجلسة المفتوحة القادمة للجمهور في ليلة بلا قمر، والحضور مجاني.',
    ],
  },
  {
    id: 'turtle-beach', topic: 'science', scene: 'coast', city: 'ينبع', author: 'خالد البلوي', daysAgo: 2, at: 780, minutes: 4,
    title: 'متطوعون يرصدون أعشاش السلاحف على الشاطئ الشمالي',
    dek: 'جولات قبل الفجر وأسوار صغيرة تحمي البيض حتى الفقس.',
    points: 'فريق تطوعي يحمي أعشاش السلاحف البحرية قرب ينبع.',
    body: [
      'يمشي المتطوعون ستة كيلومترات قبل الفجر بحثاً عن آثار الزحف على الرمل.',
      'سجل الفريق هذا الموسم سبعة عشر عشاً، ووضع حول كل منها سوراً منخفضاً ولافتة.',
      'يطلب الفريق من المتنزهين إطفاء أضواء السيارات الموجهة نحو البحر لأنها تربك الصغار.',
    ],
  },
];
const byId = new Map(STORIES.map((st) => [st.id, st]));
const freshness = (st: Story) => -st.daysAgo * 1440 + st.at;
const NEWEST = [...STORIES].sort((a, b) => freshness(b) - freshness(a));

const when = (st: Story) =>
  st.daysAgo === 0 ? `اليوم ${timeLabel(st.at)}` : st.daysAgo === 1 ? `أمس ${timeLabel(st.at)}` : gDate(addDays(todayIso(), -st.daysAgo));

const BREAKING = [
  { id: 'oasis-final', text: 'الواحة بطلاً لدوري الأحياء بعد رمية في الثانية الأخيرة' },
  { id: 'shade-walk', text: 'ممشى حي الندى المظلل يستقبل أول زواره' },
  { id: 'green-trail', text: 'اكتمال التسجيل في ماراثون الدرب الأخضر' },
  { id: 'dark-sky', text: 'خريطة جديدة لمواقع رصد النجوم قرب العلا' },
];

interface Update {
  at: number;
  title: string;
  text: string;
  key?: boolean;
}
/* oldest first; the first SEED_LIVE are already published */
const LIVE: Update[] = [
  { at: 330, title: 'الأجواء معتدلة عند خط البداية', text: 'درجة الحرارة 14 مئوية، والمشاركون بدؤوا التوافد إلى ساحة الانطلاق.' },
  { at: 360, title: 'انطلاق سباق 21 كيلومتراً', text: 'أربعمئة وعشرة عدائين يغادرون خط البداية في الدفعة الأولى.', key: true },
  { at: 385, title: 'انطلاق سباق 10 كيلومترات', text: 'الدفعة الثانية على المسار، والمتطوعون يوزعون الماء عند الكيلومتر الثالث.' },
  { at: 402, title: 'ثلاثة عدائين في الصدارة', text: 'مجموعة الصدارة تقطع الكيلومتر العاشر متقاربة، والفارق ثوان قليلة.' },
  { at: 415, title: 'مسار العائلات يفتح', text: 'أطفال وأسر على مسافة 5 كيلومترات بين المزارع.', key: true },
  { at: 428, title: 'إنذار خفيف من الضباب', text: 'ضباب عند المنعطف الجبلي، والمنظمون يضيفون لوحات عاكسة.' },
  { at: 436, title: 'تغير في الصدارة', text: 'العداء سعد الشهراني يتقدم منفرداً عند الكيلومتر السادس عشر.', key: true },
  { at: 447, title: 'أول الواصلين في سباق 10', text: 'لجين عسيري تنهي المسافة في 41 دقيقة.', key: true },
  { at: 458, title: 'الشهراني يعبر خط النهاية', text: 'فوز بسباق 21 كيلومتراً بزمن ساعة و12 دقيقة.', key: true },
  { at: 470, title: 'عائلات تكمل مسارها', text: 'أصغر المشاركين عمره خمس سنوات، وقد حصل على ميدالية المشاركة.' },
  { at: 495, title: 'حفل التتويج', text: 'توزيع الجوائز في ساحة البداية، ويختتم المنظمون يوم السباق.', key: true },
];
const SEED_LIVE = 5;
const LIVE_EVERY = 5000;

interface Correction {
  story: string;
  kind: string;
  text: string;
}

/* ───────── drawings ───────── */
function Art({ scene, className }: { scene: Scene; className?: string }) {
  return (
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" className={`${x.art} ${className ?? ''}`} aria-hidden="true">
      <rect width="320" height="180" className={x.artPaper} />
      {scene === 'skyline' && (
        <>
          <circle cx="248" cy="52" r="26" className={x.artRed} />
          <path d="M0 180V118h34V82h30v36h22V58h38v60h20V96h44v34h26V70h34v48h28V100h44v80z" className={x.artInk} />
          <path d="M96 72h18M96 86h18M96 100h18M220 84h22M220 98h22" className={x.artCut} />
        </>
      )}
      {scene === 'coast' && (
        <>
          <circle cx="70" cy="60" r="30" className={x.artRed} />
          <path d="M0 112q40-18 80 0t80 0t80 0t80 0v68H0z" className={x.artGrey} />
          <path d="M0 142q40-16 80 0t80 0t80 0t80 0v38H0z" className={x.artInk} />
        </>
      )}
      {scene === 'palms' && (
        <>
          <path d="M0 150h320v30H0z" className={x.artGrey} />
          <path d="M80 152q8-50 2-86M226 152q-8-44 0-70" className={x.artLine} />
          <path d="M82 66q-34-22-52 6q30-14 52-6q-8-36-38-36q28 10 38 36q10-34 42-30q-30 6-42 30q30-18 50 8q-26-14-50-8zM226 82q-28-18-44 6q24-12 44-6q-6-30-32-30q24 8 32 30q8-28 36-24q-26 6-36 24q26-14 42 6q-22-10-42-6z" className={x.artInk} />
          <circle cx="160" cy="58" r="20" className={x.artRed} />
        </>
      )}
      {scene === 'court' && (
        <>
          <path d="M20 150h280M160 150V40" className={x.artLine} />
          <circle cx="160" cy="150" r="46" className={x.artLine} />
          <circle cx="212" cy="64" r="28" className={x.artRed} />
          <path d="M184 64h56M212 36v56" className={x.artCut} />
        </>
      )}
      {scene === 'pages' && (
        <>
          <path d="M160 46q-54-24-110-6v104q56-18 110 6q54-24 110-6V40q-56-18-110 6z" className={x.artGrey} />
          <path d="M160 46v104M72 66q34-8 66 4M72 88q34-8 66 4M72 110q34-8 66 4M182 70q32-12 66-4M182 92q32-12 66-4" className={x.artLine} />
          <path d="M222 30h24v58l-12-10l-12 10z" className={x.artRed} />
        </>
      )}
      {scene === 'grid' && (
        <>
          <path d="M40 40h240M40 70h240M40 100h240M40 130h240M70 24v132M130 24v132M190 24v132M250 24v132" className={x.artThin} />
          <path d="M70 130V100h60V70h60V40h60" className={x.artRoute} />
          <circle cx="70" cy="130" r="10" className={x.artInk} />
          <circle cx="250" cy="40" r="12" className={x.artRed} />
        </>
      )}
      {scene === 'stars' && (
        <>
          <rect width="320" height="180" className={x.artInk} />
          <path d="M40 30h3v3h-3zM96 62h4v4h-4zM150 24h3v3h-3zM206 70h3v3h-3zM262 34h4v4h-4zM292 86h3v3h-3zM24 90h3v3h-3zM178 50h2v2h-2z" className={x.artStar} />
          <path d="M0 180v-44l70-34l54 40l52-52l66 56l38-20l40 26v28z" className={x.artGrey} />
          <circle cx="240" cy="50" r="14" className={x.artRed} />
        </>
      )}
    </svg>
  );
}

function Mark({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h12v18l-6-4.5L6 21z" />
    </svg>
  );
}

function SaveButton({ on, title, toggle }: { on: boolean; title: string; toggle: () => void }) {
  return (
    <button type="button" className={`${x.icon} ${on ? x.iconOn : ''}`} aria-pressed={on} aria-label={on ? `إزالة من المحفوظات: ${title}` : `حفظ: ${title}`} onClick={toggle}>
      <Mark filled={on} />
    </button>
  );
}

function Section({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={x.section}>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

function StoryRow({ st, go, href, read, trailing }: { st: Story; go: Go; href: Href; read: boolean; trailing: ReactNode }) {
  return (
    <article className={x.row}>
      <Link to={href('article', st.id)} go={() => go('article', st.id)} className={x.rowLink}>
        <span className={x.rowText}>
          <span className={x.meta}>
            {topicLabel(st.topic)}، <span className={s.num}>{st.minutes}</span> دقائق
            {read && <span className={x.read}><Icon name="check" size={13} /> قرأته</span>}
          </span>
          <strong className={read ? x.titleRead : undefined}>{st.title}</strong>
          <span className={x.meta}>{when(st)}</span>
        </span>
        <Art scene={st.scene} className={x.thumb} />
      </Link>
      {trailing}
    </article>
  );
}

/* ───────── feed ───────── */
function Ticker({ go, href }: { go: Go; href: Href }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(reducedMotion);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % BREAKING.length), 4500);
    return () => clearInterval(t);
  }, [paused]);
  const item = BREAKING[index];
  return (
    <div className={x.ticker}>
      <span className={x.tickerTag}>عاجل</span>
      <Link key={item.id} to={href('article', item.id)} go={() => go('article', item.id)} className={x.tickerText}>
        {item.text}
      </Link>
      <button type="button" className={x.tickerBtn} onClick={() => setPaused((p) => !p)} aria-label={paused ? 'تشغيل الشريط العاجل' : 'إيقاف الشريط العاجل'}>
        <Icon name={paused ? 'play' : 'pause'} size={16} />
      </button>
      <button type="button" className={x.tickerBtn} onClick={() => setIndex((i) => (i + 1) % BREAKING.length)} aria-label="الخبر العاجل التالي">
        <Icon name="chevL" size={18} />
      </button>
    </div>
  );
}

function Feed({ go, href, follows, saved, read, toggleSave, openTopics }: {
  go: Go;
  href: Href;
  follows: Topic[];
  saved: string[];
  read: string[];
  toggleSave: (id: string) => void;
  openTopics: () => void;
}) {
  const [filter, setFilter] = useState<Topic | 'all'>('all');
  const active = filter !== 'all' && follows.includes(filter) ? filter : 'all';
  const list = NEWEST.filter((st) => follows.includes(st.topic) && (active === 'all' || st.topic === active));
  const [lead, ...rest] = list;
  const elsewhere = NEWEST.filter((st) => !follows.includes(st.topic)).slice(0, 2);
  const today = todayIso();
  return (
    <>
      <header className={x.masthead}>
        <h1>خبر</h1>
        <p className={x.dateline}>
          <span>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <span>{hijri(today)}</span>
        </p>
      </header>
      <Ticker go={go} href={href} />
      <div className={x.chips} role="group" aria-label="تصفية حسب الموضوع">
        <button type="button" className={x.chip} aria-pressed={active === 'all'} onClick={() => setFilter('all')}>لك</button>
        {TOPICS.filter((t) => follows.includes(t.id)).map((t) => (
          <button key={t.id} type="button" className={x.chip} aria-pressed={active === t.id} onClick={() => setFilter(t.id)}>{t.label}</button>
        ))}
        <button type="button" className={`${x.chip} ${x.chipAdd}`} onClick={openTopics}>
          <Icon name="sliders" size={15} /> موضوعاتي
        </button>
      </div>
      {!lead ? (
        <Empty
          icon="layers"
          title="لا تتابع أي موضوع بعد"
          hint="اختر موضوعاً واحداً على الأقل لتمتلئ صفحتك."
          action={<button type="button" className={s.btnPrimary} onClick={openTopics}>اختيار الموضوعات</button>}
        />
      ) : (
        <>
          <article className={x.lead}>
            <Link to={href('article', lead.id)} go={() => go('article', lead.id)} className={x.leadLink}>
              <Art scene={lead.scene} />
              <h2>{lead.title}</h2>
              <p>{lead.dek}</p>
            </Link>
            <div className={x.leadFoot}>
              <span className={x.meta}>{topicLabel(lead.topic)}، {when(lead)}{read.includes(lead.id) ? '، قرأته' : ''}</span>
              <SaveButton on={saved.includes(lead.id)} title={lead.title} toggle={() => toggleSave(lead.id)} />
            </div>
          </article>
          {rest.map((st) => (
            <StoryRow key={st.id} st={st} go={go} href={href} read={read.includes(st.id)} trailing={<SaveButton on={saved.includes(st.id)} title={st.title} toggle={() => toggleSave(st.id)} />} />
          ))}
        </>
      )}
      {elsewhere.length > 0 && active === 'all' && (
        <>
          <Section title="خارج موضوعاتك" />
          {elsewhere.map((st) => (
            <StoryRow key={st.id} st={st} go={go} href={href} read={read.includes(st.id)} trailing={<SaveButton on={saved.includes(st.id)} title={st.title} toggle={() => toggleSave(st.id)} />} />
          ))}
        </>
      )}
    </>
  );
}

/* ───────── article ───────── */
function BackLink({ go, href }: { go: Go; href: Href }) {
  return (
    <Link to={href('feed')} go={() => go('feed')} className={x.back}>
      <Icon name="arrowR" size={18} /> الصفحة الأولى
    </Link>
  );
}

function Article({ st, go, href, size, setSize, saved, toggleSave, following, toggleFollow, corrections, report, share }: {
  st: Story;
  go: Go;
  href: Href;
  size: number;
  setSize: (n: number) => void;
  saved: boolean;
  toggleSave: () => void;
  following: boolean;
  toggleFollow: () => void;
  corrections: Correction[];
  report: () => void;
  share: () => void;
}) {
  const current = SIZES[size] ?? SIZES[1];
  const related = NEWEST.filter((o) => o.id !== st.id && o.topic === st.topic).slice(0, 2);
  return (
    <>
      <div className={x.toolbar}>
        <BackLink go={go} href={href} />
        <div className={x.sizer} role="group" aria-label="حجم الخط">
          <button type="button" className={x.icon} onClick={() => setSize(current.id - 1)} disabled={current.id === 0} aria-label="تصغير الخط">
            <span className={x.letterSm}>أ</span>
          </button>
          <span className={x.sizeName} aria-live="polite">{current.label}</span>
          <button type="button" className={x.icon} onClick={() => setSize(current.id + 1)} disabled={current.id === SIZES.length - 1} aria-label="تكبير الخط">
            <span className={x.letterLg}>أ</span>
          </button>
        </div>
        <SaveButton on={saved} title={st.title} toggle={toggleSave} />
      </div>
      <article className={x.article}>
        <h1>{st.title}</h1>
        <p className={x.dek}>{st.dek}</p>
        <div className={x.byline}>
          <span>
            <strong>{st.author}</strong>
            <span className={x.meta}>{st.city}، {when(st)}</span>
          </span>
          <button type="button" className={x.follow} aria-pressed={following} onClick={toggleFollow}>
            <Icon name={following ? 'check' : 'plus'} size={15} /> {following ? 'تتابع' : 'تابع'} {topicLabel(st.topic)}
          </button>
        </div>
        <Art scene={st.scene} />
        <div className={x.prose} style={{ fontSize: current.px }}>
          {st.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <div className={x.after}>
          <button type="button" className={s.btn} onClick={share}><Icon name="share" /> نسخ العنوان</button>
          <button type="button" className={s.btn} onClick={report}><Icon name="flag" /> أبلغ عن خطأ</button>
        </div>
        {corrections.map((c, i) => (
          <p key={i} className={x.note}>
            <Icon name="clock" size={15} /> بلاغك ({c.kind}) قيد المراجعة: {c.text}
          </p>
        ))}
      </article>
      {related.length > 0 && (
        <>
          <Section title={`المزيد في ${topicLabel(st.topic)}`} />
          {related.map((o) => (
            <StoryRow key={o.id} st={o} go={go} href={href} read={false} trailing={null} />
          ))}
        </>
      )}
    </>
  );
}

function ReportForm({ send }: { send: (c: Omit<Correction, 'story'>) => void }) {
  const [kind, setKind] = useState('');
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const kindError = !kind ? 'اختر نوع الخطأ.' : '';
  const textError = text.trim().length < 10 ? 'اكتب ما لا يقل عن 10 أحرف تصف الخطأ.' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!kindError && !textError) run(() => send({ kind, text: text.trim() }));
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>نوع الخطأ</span>
        <select className={s.input} value={kind} onChange={(e) => setKind(e.target.value)} aria-invalid={tried && !!kindError}>
          <option value="">اختر</option>
          <option>معلومة غير دقيقة</option>
          <option>خطأ إملائي</option>
          <option>اسم أو رقم</option>
        </select>
        {tried && kindError && <em role="alert">{kindError}</em>}
      </label>
      <label className={s.field}>
        <span>التفاصيل</span>
        <textarea className={s.input} value={text} maxLength={240} onChange={(e) => setText(e.target.value)} aria-invalid={tried && !!textError} />
        {tried && textError && <em role="alert">{textError}</em>}
      </label>
      <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإرسال' : 'إرسال البلاغ'}</button>
    </form>
  );
}

/* ───────── one-minute brief ───────── */
function Brief({ go, href, follows, saved, toggleSave, markRead, openTopics }: {
  go: Go;
  href: Href;
  follows: Topic[];
  saved: string[];
  toggleSave: (id: string) => void;
  markRead: (id: string) => void;
  openTopics: () => void;
}) {
  const picks = follows.map((t) => NEWEST.find((st) => st.topic === t)).filter((st): st is Story => !!st);
  const fill = NEWEST.filter((st) => !picks.includes(st) && follows.includes(st.topic));
  const cards = [...picks, ...fill].slice(0, 5);
  const [clock, setClock] = useState({ card: 0, sec: 0 });
  const [paused, setPaused] = useState(reducedMotion);
  const count = cards.length;
  const done = clock.card >= count;

  useEffect(() => {
    if (paused || done) return;
    const t = setInterval(() => setClock((c) => (c.sec + 1 >= BRIEF_SECONDS ? { card: c.card + 1, sec: 0 } : { card: c.card, sec: c.sec + 1 })), 1000);
    return () => clearInterval(t);
  }, [paused, done]);

  if (!count) {
    return (
      <>
        <h1 className={x.pageTitle}>موجز الدقيقة</h1>
        <Empty icon="zap" title="الموجز فارغ" hint="تابع موضوعاً ليُبنى موجزك منه." action={<button type="button" className={s.btnPrimary} onClick={openTopics}>اختيار الموضوعات</button>} />
      </>
    );
  }
  const card = cards[Math.min(clock.card, count - 1)];
  const move = (n: number) => setClock({ card: Math.max(0, Math.min(count, n)), sec: 0 });
  const left = Math.max(0, (count - clock.card) * BRIEF_SECONDS - clock.sec);
  return (
    <div className={x.brief}>
      <div className={x.briefHead}>
        <h1 className={x.pageTitle}>موجز الدقيقة</h1>
        <span className={x.meta}>باقي <span className={s.num}>{left}</span> ثانية</span>
      </div>
      <div className={x.segments} role="img" aria-label={done ? 'اكتمل الموجز' : `البطاقة ${clock.card + 1} من ${count}`}>
        {cards.map((c, i) => (
          <span key={c.id}>
            <i style={{ transform: `scaleX(${i < clock.card ? 1 : i === clock.card ? (clock.sec + 1) / BRIEF_SECONDS : 0})` }} />
          </span>
        ))}
      </div>
      {done ? (
        <div className={x.card}>
          <Empty
            icon="check"
            title="أنهيت موجزك"
            hint={`قرأت ${count} من عناوين موضوعاتك.`}
            action={<button type="button" className={s.btnPrimary} onClick={() => move(0)}><Icon name="refresh" /> من البداية</button>}
          />
        </div>
      ) : (
        <article key={card.id} className={x.card}>
          <Art scene={card.scene} />
          <div className={x.cardBody}>
            <span className={x.meta}>{topicLabel(card.topic)}، {card.city}</span>
            <h2>{card.title}</h2>
            <p>{card.points}</p>
            <div className={x.cardFoot}>
              <Link
                to={href('article', card.id)}
                go={() => {
                  markRead(card.id);
                  go('article', card.id);
                }}
                className={s.btnPrimary}
              >
                اقرأ الخبر كاملاً
              </Link>
              <SaveButton on={saved.includes(card.id)} title={card.title} toggle={() => toggleSave(card.id)} />
            </div>
          </div>
        </article>
      )}
      <div className={x.controls}>
        <button type="button" className={s.btn} onClick={() => move(clock.card - 1)} disabled={clock.card === 0}><Icon name="chevR" /> السابق</button>
        <button type="button" className={s.btn} onClick={() => setPaused((p) => !p)} disabled={done} aria-pressed={paused}>
          <Icon name={paused ? 'play' : 'pause'} /> {paused ? 'استئناف' : 'إيقاف'}
        </button>
        <button type="button" className={s.btn} onClick={() => move(clock.card + 1)} disabled={done}>التالي <Icon name="chevL" /></button>
      </div>
    </div>
  );
}

/* ───────── live blog ───────── */
function Live() {
  const [count, setCount] = usePersisted('khabar:live', SEED_LIVE);
  const [frozen, setFrozen] = useState<number | null>(null);
  const [onlyKey, setOnlyKey] = useState(false);
  const ended = count >= LIVE.length;
  useEffect(() => {
    if (ended) return;
    const t = setTimeout(() => setCount((c) => Math.min(LIVE.length, c + 1)), LIVE_EVERY);
    return () => clearTimeout(t);
  }, [count, ended, setCount]);
  const shown = frozen ?? count;
  const waiting = count - shown;
  const list = LIVE.slice(0, shown).filter((u) => !onlyKey || u.key).reverse();
  return (
    <>
      <header className={x.liveHead}>
        <span className={x.liveState}>
          <i className={!ended && frozen === null ? x.pulse : undefined} />
          {ended && !waiting ? 'انتهت التغطية' : frozen === null ? 'تغطية حية (محاكاة)' : 'التحديث متوقف'}
        </span>
        <h1>ماراثون الدرب الأخضر لحظة بلحظة</h1>
        <p className={x.meta}>من أبها، إعداد نورة الغامدي</p>
      </header>
      <div className={x.liveBar}>
        <button type="button" className={s.btn} aria-pressed={frozen !== null} disabled={ended && frozen === null} onClick={() => setFrozen(frozen === null ? count : null)}>
          <Icon name={frozen === null ? 'pause' : 'play'} /> {frozen === null ? 'إيقاف التحديث' : 'استئناف'}
        </button>
        <button type="button" className={x.chip} aria-pressed={onlyKey} onClick={() => setOnlyKey((k) => !k)}>
          <Icon name="star" size={15} /> أبرز اللحظات
        </button>
        {ended && !waiting && (
          <button type="button" className={x.icon} onClick={() => { setFrozen(null); setCount(SEED_LIVE); }} aria-label="إعادة محاكاة التغطية">
            <Icon name="refresh" />
          </button>
        )}
      </div>
      {waiting > 0 && (
        <button type="button" className={x.waiting} onClick={() => setFrozen(count)}>
          تحديثات جديدة بانتظارك: <span className={s.num}>{waiting}</span>. اعرضها
        </button>
      )}
      <ol className={x.timeline}>
        {list.map((u) => (
          <li key={u.at} className={u.key ? x.keyMoment : undefined}>
            <time>{timeLabel(u.at)}</time>
            <h2>{u.title}</h2>
            {u.key && <span className={x.keyTag}><Icon name="star" size={12} /> لحظة بارزة</span>}
            <p>{u.text}</p>
          </li>
        ))}
      </ol>
      {!list.length && <Empty icon="clock" title="لا لحظات بارزة بعد" action={<button type="button" className={s.btn} onClick={() => setOnlyKey(false)}>عرض كل التحديثات</button>} />}
    </>
  );
}

/* ───────── saved ───────── */
function Saved({ go, href, saved, read, remove, undo, undoable, clear }: {
  go: Go;
  href: Href;
  saved: string[];
  read: string[];
  remove: (id: string) => void;
  undo: () => void;
  undoable: boolean;
  clear: () => void;
}) {
  const [query, setQuery] = useState('');
  const all = saved.map((id) => byId.get(id)).filter((st): st is Story => !!st);
  const q = query.trim();
  const list = all.filter((st) => !q || `${st.title} ${st.dek} ${st.author} ${topicLabel(st.topic)}`.includes(q));
  const minutes = all.filter((st) => !read.includes(st.id)).reduce((a, st) => a + st.minutes, 0);
  return (
    <>
      <div className={x.savedHead}>
        <h1 className={x.pageTitle}>المحفوظات</h1>
        {all.length > 0 && <span className={x.meta}>دقائق القراءة المتبقية: <span className={s.num}>{minutes}</span></span>}
      </div>
      {undoable && (
        <div className={x.undo} role="status">
          <span>أزيل الخبر من المحفوظات.</span>
          <button type="button" onClick={undo}>تراجع</button>
        </div>
      )}
      {!all.length ? (
        <Empty
          icon="book"
          title="لا توجد أخبار محفوظة"
          hint="اضغط علامة الحفظ بجانب أي خبر لتقرأه لاحقاً."
          action={<Link to={href('feed')} go={() => go('feed')} className={s.btnPrimary}>تصفح الأخبار</Link>}
        />
      ) : (
        <>
          <label className={x.search}>
            <Icon name="search" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في محفوظاتك" aria-label="ابحث في المحفوظات" />
          </label>
          {list.map((st) => (
            <StoryRow
              key={st.id}
              st={st}
              go={go}
              href={href}
              read={read.includes(st.id)}
              trailing={
                <button type="button" className={x.icon} onClick={() => remove(st.id)} aria-label={`إزالة من المحفوظات: ${st.title}`}>
                  <Icon name="trash" />
                </button>
              }
            />
          ))}
          {!list.length && <Empty icon="search" title="لا نتائج" hint={`لا يوجد خبر محفوظ يطابق «${q}».`} action={<button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>} />}
          <div className={x.after}>
            <button type="button" className={s.btn} onClick={clear}>مسح كل المحفوظات</button>
          </div>
        </>
      )}
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { feed: 'لك', article: 'خبر', brief: 'موجز الدقيقة', live: 'مباشر', saved: 'المحفوظات' };

export default function Khabar() {
  const { page, param, go, href } = useRoute('khabar', PAGES, PAGES[0]);
  const [follows, setFollows] = usePersisted<Topic[]>('khabar:follows', ['local', 'sport', 'science', 'economy', 'culture']);
  const [saved, setSaved] = usePersisted<string[]>('khabar:saved', ['dark-sky', 'loom-shop']);
  const [read, setRead] = usePersisted<string[]>('khabar:read', ['night-bus']);
  const [size, setSize] = usePersisted('khabar:size', 1);
  const [corrections, setCorrections] = usePersisted<Correction[]>('khabar:corrections', []);
  const [sheet, setSheet] = useState<'topics' | 'report' | null>(null);
  const [removed, setRemoved] = useState<{ id: string; index: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [toast, show] = useToast();

  const story = page === 'article' ? byId.get(param) : undefined;
  useTitle(`${story ? story.title : TITLES[page]} — خبر`);

  const markRead = (id: string) => setRead((r) => (r.includes(id) ? r : [...r, id]));
  const storyId = story?.id;
  useEffect(() => {
    if (storyId) setRead((r) => (r.includes(storyId) ? r : [...r, storyId]));
  }, [storyId, setRead]);
  useEffect(() => {
    setSheet(null);
    if (page !== 'saved') setRemoved(null);
  }, [page, param]);

  const toggleSave = (id: string) => {
    const on = saved.includes(id);
    setSaved(on ? saved.filter((v) => v !== id) : [id, ...saved]);
    show(on ? 'أزيل من المحفوظات' : 'حُفظ الخبر');
  };
  const remove = (id: string) => {
    setRemoved({ id, index: saved.indexOf(id) });
    setSaved(saved.filter((v) => v !== id));
  };
  const undo = () => {
    if (!removed) return;
    const next = saved.filter((v) => v !== removed.id);
    next.splice(removed.index, 0, removed.id);
    setSaved(next);
    setRemoved(null);
  };
  const toggleFollow = (t: Topic) => setFollows((f) => (f.includes(t) ? f.filter((v) => v !== t) : [...f, t]));
  const share = (title: string) => {
    if (!navigator.clipboard) return show('النسخ غير متاح في هذا المتصفح', 'err');
    navigator.clipboard.writeText(title).then(
      () => show('نُسخ العنوان'),
      () => show('تعذر النسخ', 'err'),
    );
  };

  const openTopics = () => setSheet('topics');
  const tab: Page = page === 'article' ? 'feed' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideName}>خبر</p>
          <p className={x.asideLead}>صحيفة صغيرة في جيبك: موضوعاتك أولاً، وموجز في دقيقة، وتغطية حية توقفها متى شئت.</p>
          <p className={x.asideNote}>نموذج واجهة تفاعلي. الأخبار والأسماء والجهات كلها متخيلة.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tab}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'feed', label: 'لك', icon: 'home' },
            { id: 'brief', label: 'الموجز', icon: 'zap' },
            { id: 'live', label: 'مباشر', icon: 'activity' },
            { id: 'saved', label: 'المحفوظات', icon: 'book', count: saved.length },
          ]}
        />
      }
      overlay={
        <>
          {sheet === 'topics' && (
            <Sheet title="موضوعاتي" onClose={() => setSheet(null)}>
              <ul className={x.topics}>
                {TOPICS.map((t) => {
                  const on = follows.includes(t.id);
                  return (
                    <li key={t.id}>
                      <span>
                        <strong>{t.label}</strong>
                        <span className={x.meta}>{t.note}</span>
                      </span>
                      <button type="button" className={x.follow} aria-pressed={on} aria-label={`متابعة ${t.label}`} onClick={() => toggleFollow(t.id)}>
                        <Icon name={on ? 'check' : 'plus'} size={15} /> {on ? 'تتابع' : 'تابع'}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={() => setSheet(null)}>تم</button>
            </Sheet>
          )}
          {sheet === 'report' && story && (
            <Sheet title="أبلغ عن خطأ" onClose={() => setSheet(null)}>
              <ReportForm
                send={(c) => {
                  setCorrections((all) => [...all, { ...c, story: story.id }]);
                  setSheet(null);
                  show('وصل بلاغك');
                }}
              />
            </Sheet>
          )}
          {confirmClear && (
            <Dialog title="مسح كل المحفوظات؟" onClose={() => setConfirmClear(false)}>
              <p>ستزال كل الأخبار المحفوظة من قائمتك.</p>
              <div className={x.after}>
                <button type="button" className={s.btn} onClick={() => setConfirmClear(false)}>إبقاؤها</button>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    setSaved([]);
                    setRemoved(null);
                    setConfirmClear(false);
                    show('مُسحت المحفوظات');
                  }}
                >
                  مسح الكل
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'feed' && <Feed go={go} href={href} follows={follows} saved={saved} read={read} toggleSave={toggleSave} openTopics={openTopics} />}
      {page === 'article' &&
        (story ? (
          <Article
            st={story}
            go={go}
            href={href}
            size={size}
            setSize={setSize}
            saved={saved.includes(story.id)}
            toggleSave={() => toggleSave(story.id)}
            following={follows.includes(story.topic)}
            toggleFollow={() => toggleFollow(story.topic)}
            corrections={corrections.filter((c) => c.story === story.id)}
            report={() => setSheet('report')}
            share={() => share(story.title)}
          />
        ) : (
          <>
            <h1 className={x.pageTitle}>الخبر غير موجود</h1>
            <Empty icon="search" title="لم نجد هذا الخبر" hint="ربما تغير الرابط أو حُذف الخبر." action={<BackLink go={go} href={href} />} />
          </>
        ))}
      {page === 'brief' && <Brief go={go} href={href} follows={follows} saved={saved} toggleSave={toggleSave} markRead={markRead} openTopics={openTopics} />}
      {page === 'live' && <Live />}
      {page === 'saved' && <Saved go={go} href={href} saved={saved} read={read} remove={remove} undo={undo} undoable={!!removed} clear={() => setConfirmClear(true)} />}
    </PhoneStage>
  );
}
