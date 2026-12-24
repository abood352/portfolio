import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './khabar.module.css';
import { arCount, gDate, hijri, timeLabel, usePending } from '../gulf';
import { addDays, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['feed', 'article', 'brief', 'live', 'saved'] as const;
type Page = (typeof PAGES)[number];
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;

const SIZES = [
  { id: 0, label: 'صغير', px: 16 },
  { id: 1, label: 'متوسط', px: 18 },
  { id: 2, label: 'كبير', px: 21 },
  { id: 3, label: 'كبير جداً', px: 24 },
];

/* local calendar date: toISOString would give yesterday after midnight in Riyadh */
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* folds hamza forms, taa marbuta and alef maqsura so search matches either spelling */
const normalise = (v: string) => v.replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase().trim();

/* ───────── content (all fictional) ───────── */
type Topic = 'local' | 'economy' | 'tech' | 'sport' | 'culture' | 'science';

const TOPICS: { id: Topic; label: string }[] = [
  { id: 'local', label: 'محليات' },
  { id: 'economy', label: 'اقتصاد' },
  { id: 'tech', label: 'تقنية' },
  { id: 'sport', label: 'رياضة' },
  { id: 'culture', label: 'ثقافة' },
  { id: 'science', label: 'علوم' },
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
  updated?: string;
  fix?: string;
  body: string[];
  points: string;
}

const SEED: Story[] = [
  {
    id: 'shade-walk', topic: 'local', city: 'الرياض', author: 'ريم العتيبي', daysAgo: 0, at: 450,
    title: 'ممشى بطول 2.7 كم يفتح في حي الندى',
    dek: 'أشجار محلية ومقاعد ونقاط ماء تربط المدارس بالمسجد وسوق الحي.',
    points: 'ممشى جديد في حي الندى يربط المدارس بالسوق، ويبقى مفتوحاً طوال اليوم.',
    body: [
      'افتتحت جمعية ظل الأهلية صباح اليوم المرحلة الأولى من ممشى حي الندى، وهو مسار بطول 2.7 كم تغطي معظمه مظلات قماشية وأشجار سدر وطلح.',
      'يقول منسق المشروع ماجد الدوسري إن الفكرة بدأت من شكوى متكررة: الأطفال يمشون إلى المدرسة على رصيف ضيق بلا ظل. وأضاف أن السكان اختاروا مسار الممشى بأنفسهم في ثلاث جلسات مفتوحة.',
      'تتوزع على المسار 6 نقاط لشرب الماء و23 مقعداً، وإنارة خافتة تعمل بعد المغرب.',
      'المرحلة الثانية، التي تمتد إلى الحديقة الغربية، مقررة بعد الصيف القادم إذا اكتمل جمع تكلفتها من رعاة محليين.',
      'يبدأ المسار من بوابة المدرسة الابتدائية وينتهي عند سوق الحي، وتقطعه أم تصطحب طفلين في نحو 35 دقيقة. وضعت الجمعية عند كل تقاطع ممراً مرتفعاً يبطئ السيارات.',
      'تقول منيرة السالم، وهي من سكان الشارع المجاور، إنها كانت توصل ابنتها بالسيارة مسافة 600 متر. وتضيف أن المشي صار ممكناً في ساعة الخروج من المدرسة.',
      'تسقى الأشجار بشبكة تنقيط موصولة بمياه الوضوء المعالجة من المسجد. ويتولى متطوعون تنظيف المقاعد صباح كل سبت، ويستقبلون ملاحظات السكان عند مدخل السوق.',
    ],
  },
  {
    id: 'night-bus', topic: 'local', city: 'جدة', author: 'سلطان الحربي', daysAgo: 1, at: 1020,
    updated: 'حُدّث 9:14 م',
    title: 'خط حافلات ليلي يصل كورنيش جدة بأحياء الشرق 3 أشهر',
    dek: 'رحلة كل عشرين دقيقة في عطلة نهاية الأسبوع لمدة ثلاثة أشهر.',
    points: 'حافلات ليلية تجريبية من الكورنيش إلى شرق جدة مساء الخميس والجمعة.',
    body: [
      'تبدأ الشركة المشغلة للنقل العام تشغيل خط ليلي تجريبي يمتد من الكورنيش حتى أحياء شرق المدينة.',
      'تنطلق الرحلة الأولى عند 8:00 مساءً والأخيرة عند 2:00 صباحاً، وسعر التذكرة الواحدة 4 ر.س.',
      'ستقرر الشركة استمرار الخط بعد ثلاثة أشهر بناءً على عدد الركاب وملاحظاتهم.',
    ],
  },
  {
    id: 'loom-shop', topic: 'economy', city: 'الأحساء', author: 'هند القحطاني', daysAgo: 0, at: 615,
    fix: 'تصحيح: ذكرت نسخة سابقة أن عدد المدن 12، والصحيح 15.',
    title: 'ورشة نسيج في الأحساء تشحن إلى 15 مدينة',
    dek: 'بدأت بنول واحد في مجلس البيت، واليوم توظف 11 حرفية.',
    points: 'ورشة نسيج في الأحساء تنمو إلى متجر وتوظف 11 حرفية.',
    body: [
      'في غرفة كانت مجلساً للضيوف، نصبت أم فيصل نولها الأول قبل سبع سنوات. اليوم تحمل الورشة اسم نسيج المدار وتستقبل طلبات من خمس عشرة مدينة.',
      'تقول ابنتها لمى، التي تدير المبيعات، إن أصعب مرحلة كانت تسعير القطعة: ساعات العمل لا تظهر للمشتري، فصرنا نكتبها على البطاقة.',
      'يبلغ متوسط سعر السجادة الصغيرة 345 ر.س شاملاً ضريبة القيمة المضافة 15%، وتستغرق حياكتها أربعة أيام.',
      'تخطط العائلة لتدريب ست حرفيات جديدات خلال العام القادم.',
    ],
  },
  {
    id: 'coffee-price', topic: 'economy', city: 'الدمام', author: 'هند القحطاني', daysAgo: 2, at: 540,
    title: '9 مقاه في الدمام تشتري البن بطلب واحد',
    dek: 'تسعة مقاه صغيرة تطلب معاً لتخفيض تكلفة الشحنة الواحدة.',
    points: 'تسعة مقاه في الدمام تشتري البن معاً لخفض التكلفة.',
    body: [
      'اتفقت تسعة مقاه صغيرة على جمع طلباتها من حبوب البن في شحنة شهرية واحدة.',
      'بحسب أصحابها، انخفضت تكلفة الكيلوغرام من 96 ر.س إلى 81 ر.س خلال التجربة الأولى.',
      'يبقى التحدي في الاتفاق على درجة التحميص، إذ يصر كل مقهى على وصفته.',
    ],
  },
  {
    id: 'offline-maps', topic: 'tech', city: 'الرياض', author: 'سلطان الحربي', daysAgo: 0, at: 700,
    title: '3 طلاب يطورون خريطة لمباني الجامعة تعمل دون اتصال',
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
    id: 'repair-club', topic: 'tech', city: 'بريدة', author: 'فريق التحرير', daysAgo: 3, at: 1140,
    title: 'نادي الإصلاح في بريدة يعيد 214 جهازاً إلى الخدمة',
    dek: 'لقاء شهري يتعلم فيه الزوار إصلاح أجهزتهم بدلاً من رميها.',
    points: 'نادي تطوعي في بريدة يصلح الأجهزة المنزلية ويعلم أصحابها.',
    body: [
      'في السبت الأول من كل شهر تتحول قاعة المكتبة إلى ورشة صغيرة يجلس فيها المتطوعون خلف مفكاتهم.',
      'أكثر الأعطال تكراراً بحسب المشرفين: أسلاك مقطوعة قرب المقبس، وأزرار عالقة.',
      'القاعدة الوحيدة أن يشارك صاحب الجهاز في الإصلاح بيديه.',
    ],
  },
  {
    id: 'oasis-final', topic: 'sport', city: 'الأحساء', author: 'فهد الزهراني', daysAgo: 0, at: 1290,
    title: 'الواحة يحسم نهائي دوري الأحياء في الأحساء 71 مقابل 69',
    dek: 'رمية في الثانية الأخيرة تمنح الفريق لقبه الأول في كرة السلة.',
    points: 'نادي الواحة بطل دوري الأحياء لكرة السلة: 71 مقابل 69.',
    body: [
      'بنتيجة 71 مقابل 69 توج نادي الواحة بلقب دوري الأحياء لكرة السلة أمام نادي النخيل.',
      'ظل الفارق لا يتجاوز أربع نقاط طوال الربع الأخير، قبل أن يسجل الشاب ياسر العمري رمية الفوز.',
      'قال مدرب الواحة إن الفريق تدرب معظم الموسم في ملعب مكشوف بعد صلاة العشاء.',
    ],
  },
  {
    id: 'green-trail', topic: 'sport', city: 'أبها', author: 'نورة الغامدي', daysAgo: 1, at: 420,
    title: 'ماراثون الدرب الأخضر في أبها يستقبل 1,187 عداءً',
    dek: 'ثلاث مسافات بين المدرجات الزراعية، ومسار خاص للعائلات.',
    points: 'سباق جبلي في أبها بثلاث مسافات ومسار للعائلات.',
    body: [
      'أعلن منظمو ماراثون الدرب الأخضر اكتمال التسجيل بـ 1,187 مشاركاً.',
      'تتوزع المسافات على 5 و10 و21 كيلومتراً، ويمر أطولها بين المدرجات الزراعية.',
      'ينصح المنظمون بالوصول قبل الانطلاق بساعة لأن الطرق المؤدية إلى نقطة البداية ضيقة.',
    ],
  },
  {
    id: 'book-swap', topic: 'culture', city: 'المدينة المنورة', author: 'هند القحطاني', daysAgo: 1, at: 960,
    title: 'رف في محطة بالمدينة المنورة يجمع 318 كتاباً للتبادل',
    dek: 'خذ كتاباً واترك آخر: 318 عنواناً تدور بين المسافرين.',
    points: 'رف تبادل كتب في محطة انتظار يضم 318 عنواناً.',
    body: [
      'بدأ الأمر بعشرين كتاباً وضعتها معلمة متقاعدة على رف خشبي، مع ورقة كتبت عليها: خذ كتاباً واترك آخر.',
      'بعد عام وصل عدد العناوين إلى 318، وصار المسافرون يتركون ملاحظات صغيرة بين الصفحات.',
      'يتطوع طلاب من الحي لترتيب الرف كل خميس وإصلاح الأغلفة الممزقة.',
    ],
  },
  {
    id: 'roof-stage', topic: 'culture', city: 'الطائف', author: 'ريم العتيبي', daysAgo: 4, at: 1200,
    title: 'مسرح على سطح في الطائف يستقبل 40 متفرجاً',
    dek: 'فرقة شابة تفضل القرب من الجمهور على القاعات الكبيرة.',
    points: 'فرقة مسرحية في الطائف تعرض على سطح لأربعين متفرجاً.',
    body: [
      'على سطح مبنى قديم نصبت فرقة الوردة أربعين كرسياً وستارة واحدة.',
      'يقول مخرج العرض إن صغر المكان يلغي الحاجة إلى مكبرات الصوت ويجعل كل همسة مسموعة.',
      'تباع التذكرة بسعر 35 ر.س، وتنفد عادة خلال يومين.',
    ],
  },
  {
    id: 'dark-sky', topic: 'science', city: 'العلا', author: 'سارة العنزي', daysAgo: 0, at: 320,
    title: 'هواة الفلك في العلا يقيسون ظلمة السماء في 57 نقطة',
    dek: 'قياسات من 57 نقطة تساعد الزوار على اختيار مكان الرصد.',
    points: 'خريطة أهلية لمواقع رصد النجوم بعيداً عن التلوث الضوئي.',
    body: [
      'على مدى تسعة أشهر قاس أعضاء نادي سهيل للفلك سطوع السماء ليلاً في 57 نقطة.',
      'تظهر الخريطة أن الابتعاد خمسة عشر كيلومتراً عن الإنارة يكفي لمضاعفة عدد النجوم المرئية تقريباً.',
      'يدعو النادي الزوار إلى استخدام إضاءة حمراء خافتة وعدم ترك أي مخلفات في المواقع.',
      'الجلسة المفتوحة القادمة للجمهور في ليلة بلا قمر، والحضور مجاني.',
      'استخدم الأعضاء أجهزة قياس يدوية، وأعادوا كل قراءة 3 مرات في ليال متفرقة. واستبعدوا الليالي المغبرة والليالي التي يظهر فيها القمر.',
      'سجلت أشد القراءات ظلمة في وادٍ يبعد 42 كم شمال المدينة، حيث يرى الراصد شريط المجرة بالعين المجردة. أما أطراف البلدة فلا يظهر منها إلا ألمع النجوم.',
      'ينصح المشرف على القياسات عبدالله العنزي بالوصول قبل الغروب لمعرفة الطريق، واصطحاب ملابس دافئة لأن الحرارة قد تنخفض إلى 9° بعد منتصف الليل.',
    ],
  },
  {
    id: 'turtle-beach', topic: 'science', city: 'ينبع', author: 'سارة العنزي', daysAgo: 2, at: 780,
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
/* a story timed later than the current clock belongs to yesterday */
const clockNow = new Date().getHours() * 60 + new Date().getMinutes();
const STORIES = SEED.map((st) => (st.daysAgo === 0 && st.at > clockNow ? { ...st, daysAgo: 1 } : st));
const readingTime = (st: Story) => {
  const words = [st.dek, ...st.body].join(' ').split(/\s+/).length;
  return Math.max(1, Math.round(words / 180));
};
const minutesLabel = (n: number) => arCount(n, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة');
const byId = new Map(STORIES.map((st) => [st.id, st]));
const freshness = (st: Story) => -st.daysAgo * 1440 + st.at;
const NEWEST = [...STORIES].sort((a, b) => freshness(b) - freshness(a));

const when = (st: Story) =>
  st.daysAgo === 0 ? `اليوم ${timeLabel(st.at)}` : st.daysAgo === 1 ? `أمس ${timeLabel(st.at)}` : gDate(addDays(localToday(), -st.daysAgo));

const BREAKING = [
  { id: 'oasis-final', text: 'الواحة يتوج بدوري الأحياء برمية في الثانية الأخيرة' },
  { id: 'shade-walk', text: 'ممشى حي الندى يستقبل أول زواره' },
  { id: 'green-trail', text: 'ماراثون الدرب الأخضر يغلق التسجيل عند 1,187' },
  { id: 'dark-sky', text: 'نادي سهيل ينشر خريطة رصد النجوم قرب العلا' },
];

interface Update {
  at: number;
  title: string;
  text: string;
  key?: boolean;
}
/* oldest first; the first SEED_LIVE are already published */
const LIVE: Update[] = [
  { at: 330, title: 'الأجواء معتدلة عند خط البداية', text: 'الحرارة 14°، والمشاركون يتوافدون إلى ساحة الانطلاق.' },
  { at: 360, title: 'انطلاق سباق 21 كيلومتراً', text: '410 عدائين يغادرون خط البداية في الدفعة الأولى.', key: true },
  { at: 402, title: 'ثلاثة عدائين في الصدارة', text: 'مجموعة الصدارة تقطع الكيلومتر العاشر متقاربة، والفارق ثوان قليلة.' },
  { at: 406, title: 'انطلاق سباق 10 كيلومترات', text: 'الدفعة الثانية على المسار، والمتطوعون يوزعون الماء عند الكيلومتر الثالث.' },
  { at: 415, title: 'مسار العائلات يفتح', text: 'أطفال وأسر على مسافة 5 كيلومترات بين المزارع.', key: true },
  { at: 428, title: 'ضباب عند المنعطف الجبلي', text: 'المنظمون يضيفون لوحات عاكسة.' },
  { at: 436, title: 'تغير في الصدارة', text: 'العداء سعد الشهراني يتقدم منفرداً عند الكيلومتر السادس عشر.', key: true },
  { at: 447, title: 'أول الواصلين في سباق 10', text: 'لجين عسيري تنهي المسافة في 41 دقيقة.', key: true },
  { at: 458, title: 'الشهراني يعبر خط النهاية', text: 'فوز بسباق 21 كيلومتراً بزمن ساعة و38 دقيقة.', key: true },
  { at: 470, title: 'عائلات تكمل مسارها', text: 'أصغر المشاركين عمره خمس سنوات، وقد حصل على ميدالية المشاركة.' },
  { at: 495, title: 'حفل التتويج', text: 'توزيع الجوائز في ساحة البداية، ويختتم المنظمون يوم السباق.', key: true },
];
const SEED_LIVE = 5;
const LIVE_EVERY = 5000;

interface Correction {
  ref: number;
  date: string;
  story: string;
  kind: string;
  text: string;
}

/* ───────── shared pieces ───────── */
const dayDate = (daysAgo: number) => addDays(localToday(), -daysAgo);
const dayLabel = (daysAgo: number) => (daysAgo === 0 ? 'اليوم' : daysAgo === 1 ? 'أمس' : gDate(dayDate(daysAgo)));

function Panel({ title, tools, foot, className, children }: { title: ReactNode; tools?: ReactNode; foot?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`${x.panel} ${className ?? ''}`}>
      <div className={x.panelBar}>
        {title}
        {tools}
      </div>
      {children}
      {foot && <p className={x.panelFoot}>{foot}</p>}
    </section>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* native modal dialog: focus stays inside, Escape and backdrop click close it */
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={x.dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={x.dialogBody}>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

function SaveButton({ on, title, toggle, className }: { on: boolean; title: string; toggle: () => void; className?: string }) {
  return (
    <button type="button" className={className ?? x.textBtn} aria-pressed={on} aria-label={on ? `إزالة من المحفوظات: ${title}` : `حفظ: ${title}`} onClick={toggle}>
      {on ? 'محفوظ' : 'حفظ'}
    </button>
  );
}

function StoryRow({ st, go, href, read, trailing, dated }: { st: Story; go: Go; href: Href; read: boolean; trailing: ReactNode; dated?: boolean }) {
  return (
    <li className={x.row}>
      <span className={x.time}>
        <time>{timeLabel(st.at)}</time>
        {dated && <small>{dayLabel(st.daysAgo)}</small>}
      </span>
      <div className={x.cell}>
        <Link to={href('article', st.id)} go={() => go('article', st.id)} className={`${x.headline} ${read ? x.headlineRead : ''}`}>
          {st.title}
        </Link>
        <span className={x.meta}>
          {topicLabel(st.topic)}، {st.city}
          {read && <span className={x.read}>، قرأته</span>}
        </span>
      </div>
      {trailing}
    </li>
  );
}

/* ───────── front page ───────── */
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
  const days = [...new Set(rest.map((st) => st.daysAgo))];
  const elsewhere = NEWEST.filter((st) => !follows.includes(st.topic)).slice(0, 4);
  const kept = saved.map((id) => byId.get(id)).filter((st): st is Story => !!st);
  const storyLink = (id: string, text: string) => (
    <Link to={href('article', id)} go={() => go('article', id)} className={x.headline}>{text}</Link>
  );
  const row = (st: Story) => (
    <StoryRow key={st.id} st={st} go={go} href={href} read={read.includes(st.id)} trailing={<SaveButton on={saved.includes(st.id)} title={st.title} toggle={() => toggleSave(st.id)} />} />
  );
  return (
    <>
      <h1 className={x.srOnly}>الصفحة الرئيسية</h1>
      <div className={x.topicBar} role="group" aria-label="تصفية حسب الموضوع">
        <button type="button" className={x.topicLink} aria-pressed={active === 'all'} onClick={() => setFilter('all')}>الكل</button>
        {TOPICS.filter((t) => follows.includes(t.id)).map((t) => (
          <button key={t.id} type="button" className={x.topicLink} aria-pressed={active === t.id} onClick={() => setFilter(t.id)}>{t.label}</button>
        ))}
        <button type="button" className={`${x.textBtn} ${x.topicEdit}`} onClick={openTopics}>تعديل الموضوعات</button>
      </div>
      <div className={x.columns}>
        <div className={x.main}>
          {!lead ? (
            <div className={x.panel}>
              <Blank title="لا موضوعات مختارة" hint="اختر موضوعاً واحداً على الأقل." action={<button type="button" className={x.btnPrimary} onClick={openTopics}>اختيار الموضوعات</button>} />
            </div>
          ) : (
            <>
              <article className={`${x.panel} ${x.lead}`}>
                <span className={x.time}>
                  <time>{timeLabel(lead.at)}</time>
                  <small>{dayLabel(lead.daysAgo)}</small>
                </span>
                <div className={x.cell}>
                  <h2>{storyLink(lead.id, lead.title)}</h2>
                  {lead.dek && <p>{lead.dek}</p>}
                  <span className={x.meta}>{topicLabel(lead.topic)}، {lead.city}{read.includes(lead.id) ? '، قرأته' : ''}</span>
                </div>
                <SaveButton on={saved.includes(lead.id)} title={lead.title} toggle={() => toggleSave(lead.id)} />
              </article>
              {days.length > 0 && (
                <div className={x.panel}>
                  {days.map((d) => (
                    <section key={d}>
                      <h2 className={x.dayRow}>
                        {dayLabel(d)}
                        {d < 2 && <span>{gDate(dayDate(d))}</span>}
                      </h2>
                      <ul className={x.rows}>{rest.filter((st) => st.daysAgo === d).map(row)}</ul>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
        <div className={x.side}>
          <Panel title={<h2>آخر الأخبار</h2>} className={x.latest}>
            <ul className={x.links}>
              {BREAKING.map((b) => (
                <li key={b.id}>{storyLink(b.id, b.text)}</li>
              ))}
            </ul>
          </Panel>
          <Panel title={<h2>المحفوظات</h2>} tools={<Link to={href('saved')} go={() => go('saved')} className={x.textBtn}>عرض الكل</Link>}>
            {kept.length ? (
              <ul className={x.links}>
                {kept.slice(0, 3).map((st) => (
                  <li key={st.id}>{storyLink(st.id, st.title)}</li>
                ))}
              </ul>
            ) : (
              <p className={x.panelNote}>لم تحفظ خبراً بعد.</p>
            )}
          </Panel>
          {elsewhere.length > 0 && active === 'all' && (
            <Panel title={<h2>خارج موضوعاتك</h2>}>
              <ul className={x.links}>
                {elsewhere.map((st) => (
                  <li key={st.id}>{storyLink(st.id, st.title)}</li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

/* ───────── article ───────── */
function Article({ st, go, href, size, setSize, saved, toggleSave, following, toggleFollow, corrections, report, share, removeReport, undoReport, saved2, read, toggleOther }: {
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
  share: (text: string) => void;
  removeReport: (ref: number) => void;
  undoReport?: () => void;
  saved2: string[];
  read: string[];
  toggleOther: (id: string) => void;
}) {
  const current = SIZES[size] ?? SIZES[1];
  const related = NEWEST.filter((o) => o.id !== st.id && o.topic === st.topic).slice(0, 2);
  return (
    <>
      <nav className={x.crumbs} aria-label="مسار الصفحة">
        <Link to={href('feed')} go={() => go('feed')}>الرئيسية</Link>
        <span aria-hidden="true">/</span>
        <span>{topicLabel(st.topic)}</span>
      </nav>
      <article className={`${x.panel} ${x.article} ${x.printable}`}>
        <p className={x.printHead}>خبر</p>
        <h1>{st.title}</h1>
        {st.dek && <p className={x.dek}>{st.dek}</p>}
        <div className={x.byline}>
          <strong>{st.author}</strong>
          <span className={x.meta}>{st.city}، {when(st)}{st.updated ? `، ${st.updated}` : ''}، {minutesLabel(readingTime(st))}</span>
          <button type="button" className={`${x.textBtn} ${x.follow}`} aria-pressed={following} onClick={toggleFollow}>
            {following ? 'تتابع' : 'تابع'} {topicLabel(st.topic)}
          </button>
        </div>
        <div className={x.tools} role="group" aria-label="أدوات الخبر">
          <div className={x.sizer} role="group" aria-label="حجم الخط">
            <button type="button" className={x.tool} onClick={() => setSize(current.id - 1)} disabled={current.id === 0} aria-label="تصغير الخط">
              <span className={x.letterSm}>أ</span>
            </button>
            <span className={x.sizeName} aria-live="polite">{current.label}</span>
            <button type="button" className={x.tool} onClick={() => setSize(current.id + 1)} disabled={current.id === SIZES.length - 1} aria-label="تكبير الخط">
              <span className={x.letterLg}>أ</span>
            </button>
          </div>
          <SaveButton on={saved} title={st.title} toggle={toggleSave} className={x.tool} />
          <button
            type="button"
            className={x.tool}
            onClick={() => share([`*${st.title}*`, st.dek, `${st.city}، ${gDate(dayDate(st.daysAgo))}`, location.href].filter(Boolean).join('\n'))}
          >
            نسخ للواتساب
          </button>
          <button type="button" className={x.tool} onClick={() => window.print()}>طباعة</button>
          <button type="button" className={x.tool} onClick={report}>إبلاغ عن خطأ</button>
        </div>
        <div className={x.prose} style={{ fontSize: current.px }}>
          {st.body.map((p, i) => (
            <p key={i}>
              {i === 0 && <strong className={x.placeline}>{st.city}، خبر: </strong>}
              {p}
            </p>
          ))}
        </div>
        {st.fix && <p className={x.fix}>{st.fix}</p>}
        {corrections.map((c) => (
          <div key={c.ref} className={x.note}>
            <p>
              حُفظ البلاغ <span className={x.num}>KB-{c.ref}</span> على هذا الجهاز، {gDate(c.date)}. {c.kind}: {c.text}
            </p>
            <button type="button" className={x.textBtn} onClick={() => removeReport(c.ref)}>حذف</button>
          </div>
        ))}
        {undoReport && (
          <div className={x.undo} role="status">
            <span>حُذف البلاغ.</span>
            <button type="button" className={x.textBtn} onClick={undoReport}>تراجع</button>
          </div>
        )}
      </article>
      {related.length > 0 && (
        <Panel title={<h2>المزيد في {topicLabel(st.topic)}</h2>}>
          <ul className={x.rows}>
            {related.map((o) => (
              <StoryRow key={o.id} dated st={o} go={go} href={href} read={read.includes(o.id)} trailing={<SaveButton on={saved2.includes(o.id)} title={o.title} toggle={() => toggleOther(o.id)} />} />
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function ReportForm({ send, cancel }: { send: (c: Pick<Correction, 'kind' | 'text'>) => void; cancel: () => void }) {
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
      <label className={x.field}>
        <span>نوع الخطأ</span>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-invalid={tried && !!kindError}>
          <option value="">اختر</option>
          <option>معلومة غير دقيقة</option>
          <option>خطأ إملائي</option>
          <option>اسم أو رقم</option>
        </select>
        {tried && kindError && <em role="alert">{kindError}</em>}
      </label>
      <label className={x.field}>
        <span>التفاصيل</span>
        <textarea value={text} maxLength={240} onChange={(e) => setText(e.target.value)} aria-invalid={tried && !!textError} />
        {tried && textError && <em role="alert">{textError}</em>}
      </label>
      <div className={x.actions}>
        <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ البلاغ'}</button>
        <button type="button" className={x.btn} onClick={cancel}>إلغاء</button>
      </div>
    </form>
  );
}

/* ───────── brief ───────── */
function Brief({ go, href, follows, saved, toggleSave, openTopics, share }: {
  go: Go;
  href: Href;
  follows: Topic[];
  saved: string[];
  toggleSave: (id: string) => void;
  openTopics: () => void;
  share: (text: string) => void;
}) {
  const picks = follows.map((t) => NEWEST.find((st) => st.topic === t)).filter((st): st is Story => !!st);
  const fill = NEWEST.filter((st) => !picks.includes(st) && follows.includes(st.topic));
  const items = [...picks, ...fill].slice(0, 5);
  return (
    <Panel
      title={<h1>موجز الدقيقة</h1>}
      tools={
        items.length > 0 && (
          <button
            type="button"
            className={x.textBtn}
            onClick={() => share([`موجز خبر، ${gDate(localToday())}`, ...items.map((c, i) => `${i + 1}. ${c.title}\n${c.points}`)].join('\n\n'))}
          >
            نسخ الموجز
          </button>
        )
      }
      foot={items.length > 0 ? arCount(items.length, 'خبر واحد', 'خبران', 'أخبار', 'خبراً') : undefined}
    >
      {!items.length ? (
        <Blank title="الموجز فارغ" hint="تابع موضوعاً ليُبنى موجزك منه." action={<button type="button" className={x.btnPrimary} onClick={openTopics}>اختيار الموضوعات</button>} />
      ) : (
        <ol className={x.rows}>
          {items.map((st, i) => (
            <li key={st.id} className={x.briefRow}>
              <span className={x.time}>
                <time>{timeLabel(st.at)}</time>
                <small>{dayLabel(st.daysAgo)}</small>
              </span>
              <div className={x.cell}>
                <h2>
                  <span className={x.num}>{i + 1}.</span> {st.title}
                </h2>
                <p>{st.points}</p>
                <div className={x.briefLinks}>
                  <span className={x.meta}>{topicLabel(st.topic)}، {st.city}</span>
                  <Link to={href('article', st.id)} go={() => go('article', st.id)} className={x.textBtn}>قراءة الخبر</Link>
                  <SaveButton on={saved.includes(st.id)} title={st.title} toggle={() => toggleSave(st.id)} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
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
    <Panel
      title={<h1>ماراثون الدرب الأخضر لحظة بلحظة</h1>}
      tools={<span className={x.liveState}>{ended && !waiting ? 'انتهت التغطية' : frozen === null ? 'مباشر' : 'التحديث متوقف'}</span>}
    >
      <div className={x.liveBar}>
        <span className={x.meta}>من أبها، إعداد نورة الغامدي</span>
        <button type="button" className={x.btn} aria-pressed={frozen !== null} disabled={ended && frozen === null} onClick={() => setFrozen(frozen === null ? count : null)}>
          {frozen === null ? 'إيقاف التحديث' : 'استئناف'}
        </button>
        <label className={x.check}>
          <input type="checkbox" checked={onlyKey} onChange={() => setOnlyKey((k) => !k)} />
          المهم فقط
        </label>
        {ended && !waiting && (
          <button type="button" className={x.textBtn} onClick={() => { setFrozen(null); setCount(SEED_LIVE); }}>إعادة التغطية</button>
        )}
      </div>
      {waiting > 0 && (
        <button type="button" className={x.waiting} onClick={() => setFrozen(count)}>
          عرض التحديثات الجديدة: <span className={x.num}>{waiting}</span>
        </button>
      )}
      {list.length ? (
        <div className={x.tableWrap}>
          <table className={x.wire}>
            <thead>
              <tr>
                <th scope="col">الوقت</th>
                <th scope="col">التحديث</th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.at} className={u.key ? x.keyMoment : undefined}>
                  <td className={x.time}><time>{timeLabel(u.at)}</time></td>
                  <td>
                    <h2>
                      {u.key && <span className={x.keyTag}>مهم</span>}
                      {u.title}
                    </h2>
                    <p>{u.text}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Blank title="لا لحظات بارزة بعد" action={<button type="button" className={x.btn} onClick={() => setOnlyKey(false)}>عرض كل التحديثات</button>} />
      )}
    </Panel>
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
  const list = all.filter((st) => normalise(`${st.title} ${st.dek} ${st.author} ${topicLabel(st.topic)}`).includes(normalise(q)));
  const minutes = all.filter((st) => !read.includes(st.id)).reduce((a, st) => a + readingTime(st), 0);
  return (
    <>
      {undoable && (
        <div className={x.undo} role="status">
          <span>أزيل الخبر من المحفوظات.</span>
          <button type="button" className={x.textBtn} onClick={undo}>تراجع</button>
        </div>
      )}
      <Panel
        title={<h1>المحفوظات</h1>}
        tools={all.length > 0 && <input type="search" className={x.barSearch} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في محفوظاتك" aria-label="ابحث في المحفوظات" />}
        foot={all.length > 0 ? <>دقائق القراءة المتبقية: <span className={x.num}>{minutes}</span></> : undefined}
      >
        {!all.length ? (
          <Blank title="لا توجد أخبار محفوظة" hint="اضغط «حفظ» بجانب أي خبر لتقرأه لاحقاً." action={<Link to={href('feed')} go={() => go('feed')} className={x.btnPrimary}>تصفح الأخبار</Link>} />
        ) : (
          <>
            <ul className={x.rows}>
              {list.map((st) => (
                <StoryRow
                  key={st.id}
                  dated
                  st={st}
                  go={go}
                  href={href}
                  read={read.includes(st.id)}
                  trailing={
                    <button type="button" className={x.textBtn} onClick={() => remove(st.id)} aria-label={`إزالة من المحفوظات: ${st.title}`}>إزالة</button>
                  }
                />
              ))}
            </ul>
            {!list.length && <Blank title="لا نتائج" hint={`لا يوجد خبر محفوظ يطابق «${q}».`} action={<button type="button" className={x.btn} onClick={() => setQuery('')}>مسح البحث</button>} />}
          </>
        )}
      </Panel>
      {all.length > 0 && (
        <div className={x.actions}>
          <button type="button" className={x.btn} onClick={clear}>مسح كل المحفوظات</button>
        </div>
      )}
    </>
  );
}

/* ───────── archive search ───────── */
function ArchiveSearch({ go, href, saved, read, toggleSave }: { go: Go; href: Href; saved: string[]; read: string[]; toggleSave: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const q = normalise(query);
  const list = NEWEST.filter((st) => (!city || st.city === city) && normalise([st.title, st.dek, ...st.body, st.city, st.author].join(' ')).includes(q));
  return (
    <div className={x.archive}>
      <label className={x.field}>
        <span>كلمة أو مدينة أو كاتب</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <label className={x.field}>
        <span>المدينة</span>
        <select value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">كل المدن</option>
          {[...new Set(NEWEST.map((st) => st.city))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <p className={x.meta} role="status">النتائج: <span className={x.num}>{list.length}</span></p>
      <ul className={x.rows}>
        {list.map((st) => (
          <StoryRow key={st.id} dated st={st} go={go} href={href} read={read.includes(st.id)} trailing={<SaveButton on={saved.includes(st.id)} title={st.title} toggle={() => toggleSave(st.id)} />} />
        ))}
      </ul>
      {!list.length && <Blank title="لا نتائج" hint="غيّر كلمة البحث أو المدينة." action={<button type="button" className={x.btn} onClick={() => { setQuery(''); setCity(''); }}>مسح البحث</button>} />}
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { feed: 'الرئيسية', article: 'خبر', brief: 'موجز الدقيقة', live: 'التغطية المباشرة', saved: 'المحفوظات' };
const NAV: { id: Page; label: string }[] = [
  { id: 'feed', label: 'الرئيسية' },
  { id: 'brief', label: 'الموجز' },
  { id: 'live', label: 'التغطية المباشرة' },
  { id: 'saved', label: 'المحفوظات' },
];

export default function Khabar() {
  const { page, param, go, href } = useRoute('khabar', PAGES, PAGES[0]);
  const [follows, setFollows] = usePersisted<Topic[]>('khabar:follows', ['local', 'sport', 'science', 'economy', 'culture']);
  const [saved, setSaved] = usePersisted<string[]>('khabar:saved', ['dark-sky', 'loom-shop']);
  const [read, setRead] = usePersisted<string[]>('khabar:read', ['night-bus']);
  const [size, setSize] = usePersisted('khabar:size', 1);
  const [corrections, setCorrections] = usePersisted<Correction[]>('khabar:reports', []);
  const [sheet, setSheet] = useState<'topics' | 'report' | 'search' | null>(null);
  const [removed, setRemoved] = useState<{ id: string; index: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [dropped, setDropped] = useState<Correction | null>(null);
  const [toast, show] = useToast();
  const scroller = useRef<HTMLDivElement>(null);

  const story = page === 'article' ? byId.get(param) : undefined;
  useTitle(`${story ? story.title : TITLES[page]} | خبر`);

  const storyId = story?.id;
  useEffect(() => {
    if (storyId) setRead((r) => (r.includes(storyId) ? r : [...r, storyId]));
  }, [storyId, setRead]);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
    setSheet(null);
    setDropped(null);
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
  const share = (text: string) => {
    if (!navigator.clipboard) return show('النسخ غير متاح في هذا المتصفح', 'err');
    navigator.clipboard.writeText(text).then(
      () => show('نُسخ النص'),
      () => show('تعذر النسخ', 'err'),
    );
  };

  const removeReport = (ref: number) => {
    setDropped(corrections.find((c) => c.ref === ref) ?? null);
    setCorrections((all) => all.filter((c) => c.ref !== ref));
  };
  const undoReport = () => {
    if (!dropped) return;
    setCorrections((all) => [...all, dropped].sort((a, b) => a.ref - b.ref));
    setDropped(null);
  };

  const openTopics = () => setSheet('topics');
  const close = () => setSheet(null);
  const section: Page = page === 'article' ? 'feed' : page;
  const today = localToday();

  return (
    <div ref={scroller} className={x.theme} data-demo-scroll>
      <header className={x.header}>
        <div className={x.wrap}>
          <div className={x.masthead}>
            <Link to={href('feed')} go={() => go('feed')} className={x.wordmark}>خبر</Link>
            <p className={x.dates}>
              <span>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
              <span>{hijri(today)}</span>
            </p>
          </div>
          <div className={x.navBar}>
            <nav aria-label="أقسام الموقع">
              {NAV.map((n) => (
                <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={section === n.id} className={x.navLink}>
                  {n.label}
                  {n.id === 'saved' && saved.length > 0 && <span className={x.num}> ({saved.length})</span>}
                </Link>
              ))}
            </nav>
            <button type="button" className={x.navLink} onClick={() => setSheet('search')}>بحث في الأرشيف</button>
          </div>
        </div>
      </header>
      <main className={`${x.wrap} ${x.content}`}>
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
              share={share}
              removeReport={removeReport}
              undoReport={dropped?.story === story.id ? undoReport : undefined}
              saved2={saved}
              read={read}
              toggleOther={toggleSave}
            />
          ) : (
            <Panel title={<h1>الخبر غير موجود</h1>}>
              <Blank title="لم نجد هذا الخبر" hint="ربما تغير الرابط أو حُذف الخبر." action={<Link to={href('feed')} go={() => go('feed')} className={x.btn}>الصفحة الرئيسية</Link>} />
            </Panel>
          ))}
        {page === 'brief' && <Brief go={go} href={href} follows={follows} saved={saved} toggleSave={toggleSave} openTopics={openTopics} share={share} />}
        {page === 'live' && <Live />}
        {page === 'saved' && <Saved go={go} href={href} saved={saved} read={read} remove={remove} undo={undo} undoable={!!removed} clear={() => setConfirmClear(true)} />}
      </main>
      <footer className={x.footer}>
        <p className={x.wrap}>خبر، أخبار محلية ورياضية وعلمية واقتصادية وثقافية.</p>
      </footer>

        {sheet === 'topics' && (
          <Dialog title="تعديل الموضوعات" onClose={close}>
            <ul className={x.topics}>
              {TOPICS.map((t) => (
                <li key={t.id}>
                  <label className={x.check}>
                    <input type="checkbox" checked={follows.includes(t.id)} onChange={() => toggleFollow(t.id)} />
                    {t.label}
                  </label>
                </li>
              ))}
            </ul>
            <div className={x.actions}>
              <button type="button" className={x.btnPrimary} onClick={close}>تم</button>
            </div>
          </Dialog>
        )}
        {sheet === 'search' && (
          <Dialog title="بحث في الأرشيف" onClose={close}>
            <ArchiveSearch
              go={(p, v) => {
                close();
                go(p, v);
              }}
              href={href} saved={saved} read={read} toggleSave={toggleSave} />
            <div className={x.actions}>
              <button type="button" className={x.btn} onClick={close}>إغلاق</button>
            </div>
          </Dialog>
        )}
        {sheet === 'report' && story && (
          <Dialog title="إبلاغ عن خطأ" onClose={close}>
            <ReportForm
              cancel={close}
              send={(c) => {
                const ref = Math.max(2640, ...corrections.map((v) => v.ref)) + 1;
                setCorrections((all) => [...all, { ...c, ref, date: localToday(), story: story.id }]);
                setDropped(null);
                setSheet(null);
                show(`حُفظ البلاغ KB-${ref} على هذا الجهاز`);
              }}
            />
          </Dialog>
        )}
        {confirmClear && (
          <Dialog title="مسح كل المحفوظات؟" onClose={() => setConfirmClear(false)}>
            <p>ستزال كل الأخبار المحفوظة من قائمتك.</p>
            <div className={x.actions}>
              <button type="button" className={x.btn} onClick={() => setConfirmClear(false)}>إبقاؤها</button>
              <button
                type="button"
                className={x.btnDanger}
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
      <div className={x.toastHost}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}
