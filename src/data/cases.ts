/**
 * دراسات الحالة للمشاريع المبنية كتطبيقات مستقلة (apps/<slug>، تُنشر على /projects/<slug>/).
 * كل دراسة تُعرض في صفحة كاملة عبر الرابط #case/<id> (انظر src/ui/case).
 *
 * ملاحظة: ألوان `designSystem.colors` هنا هي هوية المشروع نفسه وليست هوية الموقع،
 * لذلك هي القيم السداسية الوحيدة في src الخارجة عن لوحة الدليل السوري — تُعرض كعينات فقط.
 */
export interface StackItem {
  name: string;
  why: string;
}

export interface CaseStudy {
  /** عنوان فرعي قصير بالإنجليزية تحت الاسم */
  tagline: string;
  pitch: string;
  /** مصادر الإلهام من السوق (للسياق، لا علاقة رسمية) */
  inspiredBy: string[];
  targetUsers: { who: string; need: string }[];
  flows: { title: string; steps: string[] }[];
  designSystem: {
    summary: string;
    colors: { name: string; hex: string; role: string }[];
    type: { family: string; use: string; sample: string }[];
    components: string[];
  };
  interactions: { title: string; body: string }[];
  frontend: StackItem[];
  backend: StackItem[];
  /** مخطط مبسّط: طبقات من اليمين إلى اليسار، تفاصيل Mermaid في docs/architecture.md */
  architecture: { title: string; nodes: string[]; built?: boolean }[];
  performance: { label: string; mobile: number; desktop: number }[];
  metrics: { label: string; value: string }[];
  screens: { src: string; caption: string; device: 'desktop' | 'mobile' }[];
  /** مستودع الخادم — يُملأ لاحقاً */
  backendRepo: string | null;
  docsPath: string;
}

export const cases: Record<string, CaseStudy> = {
  raff: {
    tagline: 'Raff — a handmade Saudi crafts store + merchant dashboard',
    pitch:
      'متجر إلكتروني كامل لحِرف سعودية مصنوعة يدوياً: كتالوج بفلاتر وبحث عربي ذكي، صفحة منتج تتلوّن مع اللون المختار، سلة تحسب الضريبة والشحن من الخادم، دفع بثلاث خطوات مع مدى و3-D Secure وApple Pay والتقسيط، ولوحة تاجر لإدارة الطلبات والمخزون والأكواد.',
    inspiredBy: ['Salla', 'Zid', 'Tamara / Tabby (للتقسيط)'],
    targetUsers: [
      { who: 'متسوّق سعودي على الجوال', need: 'يريد أن يعرف السعر النهائي شاملاً الضريبة والشحن قبل الدفع، ويدفع بمدى أو Apple Pay أو بالتقسيط.' },
      { who: 'حرفي أو علامة محلية صغيرة', need: 'ينتقل من البيع عبر رسائل التواصل إلى متجر يُغني عن سؤال «كم السعر؟» وتأكيد اللون والعنوان يدوياً.' },
      { who: 'مدير المتجر', need: 'يرى ما يحتاج قراره اليوم: طلبات تنتظر التجهيز، مخزون ينفد، وأداء الأكواد.' },
    ],
    flows: [
      { title: 'من الاكتشاف إلى السلة', steps: ['الرئيسية أو البحث المقترح', 'فلترة بالحرفة والسعر واللون', 'صفحة المنتج واختيار اللون', 'إضافة تطير إلى السلة'] },
      { title: 'الدفع', steps: ['العنوان الوطني والجوال', 'الشحن (يُخفي السريع خارج مدنه)', 'مدى/بطاقة/Apple Pay/تقسيط/عند الاستلام', 'تحقق 3-D Secure', 'تأكيد وتتبّع'] },
      { title: 'التاجر', steps: ['نظرة عامة بفترات 7/30/90 يوماً', 'نقل الطلب بين الحالات المسموحة فقط', 'تعديل المخزون والأسعار مع تراجع فوري', 'إنشاء أكواد خصم'] },
    ],
    designSystem: {
      summary: 'هوية «معرض حِرف» لا «سوق»: ورق دافئ، طين محروق، أخضر سعف وأحمر سدو. كل منتج مرسوم بنظام SVG واحد ويقف على «رفّ» داخل قوس نجدي، وشريط مثلثات السدو هو الفاصل المميز.',
      colors: [
        { name: 'Paper', hex: '#f3ede2', role: 'الخلفية' },
        { name: 'Clay', hex: '#b4532c', role: 'الإجراء الأساسي' },
        { name: 'Palm', hex: '#4f5c27', role: 'النجاح والشحن المجاني' },
        { name: 'Sadu', hex: '#9b2a24', role: 'الزخرفة' },
        { name: 'Saffron', hex: '#d4962b', role: 'التقييم والتنبيه' },
        { name: 'Ink', hex: '#231d19', role: 'النص' },
        { name: 'Night', hex: '#1a1613', role: 'خلفية الوضع الداكن' },
      ],
      type: [
        { family: 'Reem Kufi', use: 'العناوين — كوفي هندسي يناسب الحِرف', sample: 'قطع تحكي حكاية' },
        { family: 'IBM Plex Sans Arabic', use: 'النصوص والأرقام — واضح في الأحجام الصغيرة', sample: 'شامل ضريبة القيمة المضافة 15%' },
      ],
      components: ['بطاقة منتج بقوس ورفّ', 'مبدّل ألوان يعيد تلوين الرسم', 'درج السلة مع شريط الشحن المجاني', 'خطوات الدفع', 'خيارات الدفع والشحن', 'خط زمني للطلب', 'هياكل التحميل', 'حالات الفراغ والخطأ', 'إشعارات مع تراجع', 'جداول ولوحات التاجر'],
    },
    interactions: [
      { title: 'الطيران إلى السلة', body: 'نقطة بلون المنتج تقطع قوساً من الزر إلى أيقونة السلة ثم يقفز العدّاد — Web Animations API بلا مكتبات.' },
      { title: 'انتقال العنصر المشترك', body: 'رسم المنتج في البطاقة يتحوّل إلى صورة صفحة المنتج عبر View Transitions API.' },
      { title: 'واجهة متفائلة', body: 'القلب يمتلئ فوراً، وحذف المنتج في لوحة التاجر يختفي فوراً مع زر «تراجع» لست ثوانٍ؛ وعند فشل الخادم يعود كل شيء مع رسالة.' },
      { title: 'أسعار لا تومض', body: 'كل تعديل في السلة يعيد التسعير من الخادم، والأرقام القديمة تبقى خافتة حتى تصل الجديدة بدل هيكل تحميل.' },
      { title: 'نثار السدو', body: 'عند نجاح الطلب تتطاير مثلثات بألوان السدو، وختم أخضر يرسم علامة الصح.' },
      { title: 'لوحة المطوّر', body: 'شريط صغير يبطئ «الشبكة» أو يجعلها تفشل عمداً، فيمكن لأي مراجع رؤية حالات التحميل والخطأ وإعادة المحاولة.' },
    ],
    frontend: [
      { name: 'React 19 + TypeScript', why: 'مكوّنات مكتوبة الأنواع، ونفس أنواع الـAPI تصلح للخادم' },
      { name: 'Vite 7', why: 'بناء سريع وتقسيم الكود لكل صفحة' },
      { name: '@pf/core (حزمة مشتركة)', why: 'موجّه hash، طبقة بيانات بكاش وتحديث متفائل، i18n، ثيم، محاكي خادم' },
      { name: 'CSS Modules + Design Tokens', why: 'خصائص منطقية تقلب RTL/LTR من ملف واحد، ووضع داكن بمتغيرات' },
      { name: 'View Transitions + Scroll-driven CSS', why: 'حركة ناعمة بلا أي مكتبة' },
      { name: 'SVG إجرائي', why: 'صور المنتجات مرسومة: مئات البايتات وتتلوّن مع الاختيار' },
      { name: 'Prerender + Hydration', why: 'الشاشة الأولى HTML جاهز فيظهر المحتوى قبل JavaScript' },
      { name: 'Intl (Umm al-Qura)', why: 'ريال سعودي، تاريخ هجري وميلادي بلا مكتبات' },
    ],
    backend: [
      { name: 'NestJS (Node 22, TypeScript)', why: 'وحدات تطابق أقسام العقد، وحراس للأدوار، وتحقق يُرجع أخطاء الحقول بالصيغة نفسها' },
      { name: 'PostgreSQL 16', why: 'حجز المخزون بمعاملة واحدة، بحث نصي عربي وإنجليزي، وعروض مجمّعة للوحة' },
      { name: 'Redis + BullMQ', why: 'حدود الطلبات، كاش التسعير، ومهام الإشعارات والـwebhooks' },
      { name: 'JWT + Refresh Token', why: 'جلسات آمنة بكوكي httpOnly وتشفير argon2id' },
      { name: 'Moyasar / Tap', why: 'مدى وفيزا وApple Pay و3-D Secure بحقول مستضافة (PCI SAQ-A)' },
      { name: 'Tamara / Tabby', why: 'الشراء الآن والدفع لاحقاً' },
      { name: 'SPL · Aramex · SMSA', why: 'بوالص الشحن والتتبع والعنوان الوطني' },
      { name: 'ZATCA Fatoora', why: 'الفوترة الإلكترونية (المرحلة الثانية)' },
      { name: 'Cloudflare R2 + Images', why: 'صور المنتجات الحقيقية بصيغ AVIF/WebP' },
      { name: 'Unifonic / Taqnyat', why: 'رسائل SMS بمعرّف مرسل سعودي' },
    ],
    architecture: [
      { title: 'الواجهة (مبنية)', built: true, nodes: ['React 19 · Vite', 'طبقة الخدمات', 'محاكي الخادم ← VITE_USE_MOCK'] },
      { title: 'الحافة', nodes: ['Cloudflare', 'WAF · حدود · كاش'] },
      { title: 'الخادم', nodes: ['NestJS API', 'BullMQ Workers'] },
      { title: 'البيانات', nodes: ['PostgreSQL', 'Redis', 'R2'] },
      { title: 'تكاملات', nodes: ['Moyasar · Tap', 'Tamara · Tabby', 'SPL · Aramex', 'ZATCA', 'SMS'] },
    ],
    performance: [
      { label: 'الأداء', mobile: 91, desktop: 100 },
      { label: 'الوصولية', mobile: 100, desktop: 100 },
      { label: 'أفضل الممارسات', mobile: 100, desktop: 100 },
      { label: 'SEO', mobile: 100, desktop: 100 },
    ],
    metrics: [
      { label: 'شاشة', value: '14' },
      { label: 'نقطة API', value: '35' },
      { label: 'منتجاً بمتغيراتها', value: '35' },
      { label: 'JS أولي (gzip)', value: '105 KB' },
    ],
    screens: [
      { src: '/cases/raff/home.webp', caption: 'الرئيسية: الرفّ داخل قوس نجدي والوعود الثلاثة', device: 'desktop' },
      { src: '/cases/raff/shop.webp', caption: 'المتجر: فلاتر متعددة وترتيب، والرابط يحفظ كل اختيار', device: 'desktop' },
      { src: '/cases/raff/product.webp', caption: 'صفحة المنتج: الرسم يتلوّن مع اللون، والتقسيط ظاهر قبل السلة', device: 'desktop' },
      { src: '/cases/raff/checkout.webp', caption: 'الدفع: خطوات واضحة، كود خصم، وضريبة محسوبة من الخادم', device: 'desktop' },
      { src: '/cases/raff/admin.webp', caption: 'لوحة التاجر: مبيعات يومية، حالة الطلبات، الأعلى مبيعاً والمخزون المنخفض', device: 'desktop' },
      { src: '/cases/raff/product-dark-en.webp', caption: 'الإنجليزية والوضع الداكن: الواجهة تنقلب LTR من نفس الأنماط', device: 'desktop' },
      { src: '/cases/raff/m-home.webp', caption: 'الجوال أولاً', device: 'mobile' },
      { src: '/cases/raff/m-product.webp', caption: 'منتج على الجوال', device: 'mobile' },
      { src: '/cases/raff/m-cart.webp', caption: 'درج السلة والشحن المجاني', device: 'mobile' },
    ],
    backendRepo: null,
    docsPath: 'apps/raff/docs',
  },
  sufra: {
    tagline: 'Sufra — food delivery with live tracking and a restaurant tablet',
    pitch:
      'تطبيق توصيل طعام كامل يعمل في المتصفح: مطاعم مرتبة حسب موقعك وسعر التوصيل والوقت الفعلي، قوائم بخيارات إجبارية واختيارية، سلة لمطعم واحد بكوبونات وإكرامية للمندوب، تسجيل برقم الجوال ورمز تحقق، وتتبّع مباشر للمندوب على الخريطة. ولوحة للمطعم تستقبل الطلب في تبويب آخر لحظة إرساله، فيقبله المطعم ويحدد وقت التجهيز ويراه العميل يتحرك.',
    inspiredBy: ['Jahez', 'HungerStation', 'Keeta', 'Foodics (للوحة المطعم)'],
    targetUsers: [
      { who: 'عميل جائع على الجوال', need: 'يعرف بسرعة ما يوصل لعنوانه الآن، بكم، ومتى — ثم يتابع طلبه دون أن يتصل بأحد.' },
      { who: 'مطعم محلي', need: 'شاشة واحدة في المطبخ: يسمع الطلب الجديد، يقبله بوقت تجهيز واقعي، ويعرف متى يصل المندوب.' },
      { who: 'مدير التشغيل', need: 'يرى متوسط وقت التجهيز والأكثر طلباً اليوم، ويوقف الاستقبال مؤقتاً وقت الضغط.' },
    ],
    flows: [
      { title: 'من الجوع إلى الطلب', steps: ['تحديد الموقع على الخريطة أو عنوان محفوظ', 'مطبخ وفلاتر (مفتوح، توصيل مجاني، عروض)', 'قائمة المطعم بتبويبات تتبع التمرير', 'خيارات الطبق وملاحظة للمطبخ', 'سلة بكوبون وإكرامية وطريقة دفع'] },
      { title: 'تتبّع الطلب', steps: ['بانتظار موافقة المطعم (إلغاء ممكن)', 'المطبخ يجهز بعدّاد', 'المندوب يستلم ويتحرك على الخريطة', 'وصل ← تقييم الأكل والتوصيل', 'اطلبه مرة ثانية بلمسة'] },
      { title: 'المطعم', steps: ['تنبيه صوتي بطلب جديد', 'قبول بوقت تجهيز أو اعتذار بسبب', 'شريط تقدم التجهيز ثم «جاهز للاستلام»', 'إيقاف مؤقت، تعديل الأسعار ونفاد الأصناف'] },
    ],
    designSystem: {
      summary: 'هوية «شهية وسرعة»: ذهبي الزعفران مع نص بني التمر الهندي (تباين عالٍ وبعيد عن أحمر المنافسين)، أحمر الفلفل للعروض، أخضر النعناع لكل ما هو «في الطريق»، وخلفية كريمية دافئة. خط مستدير للعناوين وخط واضح للنصوص، وكل شيء على شكل حبوب بحجم الإبهام لأن المنتج للجوال أولاً.',
      colors: [
        { name: 'Saffron', hex: '#ffb800', role: 'الإجراء الأساسي' },
        { name: 'Tamarind', hex: '#2b1d14', role: 'النص وعلى الذهبي' },
        { name: 'Chili', hex: '#c2321f', role: 'العروض والتنبيهات' },
        { name: 'Mint', hex: '#0f7a57', role: 'في الطريق / تم' },
        { name: 'Cream', hex: '#fff8ee', role: 'الخلفية' },
        { name: 'Night', hex: '#17110d', role: 'الوضع الداكن' },
      ],
      type: [
        { family: 'Baloo Bhaijaan 2', use: 'العناوين — مستدير وودود', sample: 'وش نطلب اليوم؟' },
        { family: 'Tajawal', use: 'النصوص والأسعار والأرقام', sample: 'يوصلك خلال 29–39 دقيقة' },
      ],
      components: ['بطاقة مطعم بغلاف بلون العلامة', 'شريط المطابخ', 'شريط السلة العائم', 'ورقة خيارات الطبق', 'تبويبات القائمة اللاصقة', 'منتقي الموقع على الخريطة', 'خريطة التتبع', 'خطوات الطلب', 'بطاقة المندوب', 'لوحة الطلبات بأعمدة ملوّنة', 'شريط التبويب السفلي'],
    },
    interactions: [
      { title: 'تبويبان، طلب واحد', body: 'العميل في تبويب والمطعم في آخر بجلستين منفصلتين؛ قبول الطلب في لوحة المطعم يحدّث شاشة العميل فوراً عبر حدث التخزين بين التبويبات — بديل الـWebSocket في النسخة الحية.' },
      { title: 'مندوب يتحرك فعلاً', body: 'المسار يتبع الشوارع، ومكان المندوب يُحسب من وقت الاستلام والوقت المتوقع ثم يُنعّم كل إطار، مع أثر أخضر لما قطعه.' },
      { title: 'ساعة مضغوطة', body: 'دورة الطلب كاملة (قبول، تجهيز، استلام، توصيل) تجري أسرع 20 مرة ليُشاهد العرض في دقيقتين.' },
      { title: 'قبول تلقائي', body: 'إن لم يرد المطعم خلال نافذته يقبل «جهاز المطعم» تلقائياً كما في التطبيقات الحقيقية، والعدّاد ظاهر على البطاقة.' },
      { title: 'نغمة المطبخ', body: 'كل طلب جديد يصدر نغمتين عبر WebAudio وتنبض بطاقته بالأحمر، بلا أي ملف صوتي.' },
      { title: 'تبويبات تتبع التمرير', body: 'تبويب القسم الظاهر يضيء ويتمركز تلقائياً أثناء تمرير القائمة (IntersectionObserver).' },
    ],
    frontend: [
      { name: 'React 19 + TypeScript + Vite', why: 'نفس القاعدة المشتركة مع بقية المشاريع' },
      { name: '@pf/core + مزامنة التبويبات', why: 'محاكي خادم تتزامن بياناته بين التبويبات، واستعلامات تتجدد دورياً' },
      { name: 'خريطة SVG مرسومة', why: 'أحياء وشوارع ومسارات بلا مزوّد خرائط ولا مفتاح API، وتتبع الثيم' },
      { name: 'رسوم أطباق SVG', why: '14 طبقاً تتلوّن بلون كل مطعم' },
      { name: 'Web Animations + WebAudio', why: 'الطيران إلى السلة، دبوس الموقع، ونغمة الطلب الجديد' },
      { name: 'Prerender + Hydration', why: 'الشاشة الأولى HTML جاهز، و119 KB فقط JS أولي' },
    ],
    backend: [
      { name: 'NestJS (Node 22)', why: 'REST وبوابة WebSocket في نفس المشروع وبنفس الأنواع' },
      { name: 'PostgreSQL 16 + PostGIS', why: 'مناطق التوصيل كمضلعات، والمسافات والمسارات' },
      { name: 'Redis GEO + BullMQ', why: 'مواقع المندوبين الحية، ومؤقتات القبول التلقائي والإرسال والتحصيل' },
      { name: 'Socket.IO + Redis adapter', why: 'تحديثات الطلب وموقع المندوب لحظياً عبر عدة خوادم' },
      { name: 'OSRM + MapLibre', why: 'طول المسار والوقت المتوقع، وخرائط حقيقية في الواجهة' },
      { name: 'Unifonic / Taqnyat', why: 'رمز التحقق برسالة بمعرّف سعودي' },
      { name: 'Moyasar / Tap', why: 'تفويض عند الطلب وتحصيل عند التسليم، مدى وApple Pay' },
      { name: 'FCM / APNs', why: 'إشعارات حالة الطلب' },
      { name: 'ZATCA Fatoora', why: 'فاتورة إلكترونية لكل طلب' },
    ],
    architecture: [
      { title: 'الواجهة (مبنية)', built: true, nodes: ['تطبيق العميل', 'لوحة المطعم', 'محاكي الخادم ← VITE_USE_MOCK'] },
      { title: 'الخادم', nodes: ['NestJS REST', 'بوابة WebSocket'] },
      { title: 'البيانات', nodes: ['PostgreSQL + PostGIS', 'Redis GEO'] },
      { title: 'مهام الخلفية', nodes: ['BullMQ', 'إرسال المندوب', 'تحصيل الدفع'] },
      { title: 'تكاملات', nodes: ['OSRM', 'Moyasar · Tap', 'Unifonic', 'FCM', 'ZATCA'] },
    ],
    performance: [
      { label: 'الأداء', mobile: 96, desktop: 100 },
      { label: 'الوصولية', mobile: 100, desktop: 100 },
      { label: 'أفضل الممارسات', mobile: 100, desktop: 100 },
      { label: 'SEO', mobile: 100, desktop: 100 },
    ],
    metrics: [
      { label: 'شاشة', value: '15' },
      { label: 'نقطة API', value: '30' },
      { label: 'مطعماً بقوائمها', value: '12' },
      { label: 'JS أولي (gzip)', value: '119 KB' },
    ],
    screens: [
      { src: '/cases/sufra/home.webp', caption: 'الرئيسية: مطابخ، عروض، ومطاعم مرتبة حسب موقعك', device: 'desktop' },
      { src: '/cases/sufra/restaurant.webp', caption: 'صفحة المطعم: تبويبات لاصقة تتبع التمرير وإضافة سريعة', device: 'desktop' },
      { src: '/cases/sufra/item.webp', caption: 'خيارات الطبق: إجبارية واختيارية والسعر يتحدث فوراً', device: 'desktop' },
      { src: '/cases/sufra/cart.webp', caption: 'السلة: كوبون، إكرامية للمندوب، وضريبة لا تشمل الإكرامية', device: 'desktop' },
      { src: '/cases/sufra/partner.webp', caption: 'لوحة المطعم: الطلب يصل لحظة إرساله من التبويب الآخر', device: 'desktop' },
      { src: '/cases/sufra/track.webp', caption: 'التتبع: المندوب يتحرك على مسار الشوارع والوقت يعدّ تنازلياً', device: 'desktop' },
      { src: '/cases/sufra/partner-stats.webp', caption: 'إحصاءات اليوم: المبيعات، الطلبات بالساعة، والأكثر طلباً', device: 'desktop' },
      { src: '/cases/sufra/home-dark-en.webp', caption: 'الإنجليزية والوضع الداكن', device: 'desktop' },
      { src: '/cases/sufra/m-home.webp', caption: 'الجوال: شريط تبويب سفلي', device: 'mobile' },
      { src: '/cases/sufra/m-restaurant.webp', caption: 'قائمة المطعم', device: 'mobile' },
      { src: '/cases/sufra/m-track.webp', caption: 'التتبع المباشر', device: 'mobile' },
    ],
    backendRepo: null,
    docsPath: 'apps/sufra/docs',
  },
};
