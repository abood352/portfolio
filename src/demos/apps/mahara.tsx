import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast, type Tone } from '../ui';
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

const categorySteps: Record<CategoryId, string[]> = {
  design: ['المفاهيم الأولية', 'التصميم النهائي', 'تسليم الملفات'],
  code: ['المخطط والواجهات', 'البرمجة', 'الاختبار والإطلاق'],
  writing: ['الهيكل والنبرة', 'المسودة', 'النسخة النهائية'],
  marketing: ['خطة الحملة', 'إطلاق الحملة', 'التقرير الختامي'],
  video: ['السيناريو', 'المونتاج الأولي', 'النسخة النهائية'],
};

interface Review { by: string; stars: number; text?: string; ago: number; value: number }
interface Work { title: string; client: string; deliverables: string; days: number }
interface Freelancer {
  id: string;
  name: string;
  city?: string;
  category: CategoryId;
  headline: string;
  bio: string;
  rating?: number;
  jobs: number;
  onTime?: number;
  skills: string[];
  portfolio: Work[];
  reviews: Review[];
}

const work = (title: string, client: string, deliverables: string, days: number): Work => ({ title, client, deliverables, days });
const review = (by: string, stars: number, ago: number, value: number, text?: string): Review => ({ by, stars, ago, value, text });

const freelancers: Freelancer[] = [
  { id: 'noura', name: 'نورة العتيبي', city: 'الرياض', category: 'design', headline: 'هويات بصرية', bio: 'هويات للمقاهي والمطاعم. أسلم AI وPDF للمطبعة. لا أنفذ الطباعة.', rating: 4.9, jobs: 37, onTime: 95, skills: ['الهوية البصرية', 'تغليف المنتجات', 'الخط العربي'], portfolio: [work('هوية محمصة قهوة', 'محمصة في حي النرجس', 'شعار، كيس بن 250 جم، بطاقة ولاء', 11), work('تغليف تمور', 'متجر تمور في القصيم', 'علبتان وملف القص', 7), work('لافتات مخبز', 'مخبز حي', 'لافتة واجهة وملصقات أسعار', 5)], reviews: [review('عبدالله السبيعي', 5, 12, 875, 'الملفات وصلت مرتبة وقبلتها المطبعة من أول مرة.'), review('مؤسسة هند بنت عبدالعزيز المطيري للضيافة والتموين', 4, 48, 1610, 'اقترحت مقاس علبة أرخص في الطباعة.'), review('خالد النفيعي', 3, 90, 875, 'الشغل جيد لكن التسليم تأخر 6 أيام.')] },
  { id: 'dima', name: 'ديمة الفيفي', city: 'جازان', category: 'design', headline: 'تغليف ومطبوعات', bio: 'قوائم طعام وأكواب وأكياس. أسلم ملف PDF بمقاسات القص.', rating: 4.6, jobs: 18, onTime: 89, skills: ['المطبوعات', 'التغليف'], portfolio: [work('قائمة طعام', 'مطعم شعبي', 'قائمة من 6 صفحات', 4), work('أكواب ورقية', 'عربة قهوة', 'ثلاثة مقاسات جاهزة للطباعة', 3)], reviews: [review('نايف عسيري', 5, 21, 640), review('أروى الحكمي', 4, 66, 980, 'احتجنا تعديلاً في مقاس الكوب ونفذته.')] },
  { id: 'yara', name: 'يارا السلمي', category: 'design', headline: 'مصممة شعارات', bio: 'خريجة تصميم جرافيك. أقدم شعاراً بصيغ SVG وPNG.', jobs: 0, skills: ['الشعارات'], portfolio: [work('شعار مشتل', 'مشروع تخرج', 'شعار ونسختان مصغرتان', 9)], reviews: [] },
  { id: 'faisal', name: 'فيصل الدوسري', city: 'جدة', category: 'code', headline: 'مواقع ومتاجر إلكترونية', bio: 'متاجر صغيرة ومواقع مكاتب. أسلم الشيفرة وشرحاً مكتوباً. لا أدير الإعلانات.', rating: 4.8, jobs: 29, onTime: 93, skills: ['المتاجر الإلكترونية', 'React', 'ربط الدفع'], portfolio: [work('متجر عسل', 'منحل في الباحة', 'سلة وصفحة منتج ولوحة طلبات', 16), work('حجز مواعيد', 'عيادة أسنان', 'نموذج حجز وتقويم', 10), work('موقع مكتب هندسي', 'مكتب استشارات', 'خمس صفحات ونموذج تواصل', 9)], reviews: [review('سارة الغامدي', 5, 9, 2350, 'أضيف المنتجات من الجوال دون مساعدة.'), review('تركي الشمري', 4, 40, 1500, 'تأخر يومين وأبلغني قبلها.')] },
  { id: 'majed', name: 'ماجد الزهراني', city: 'مكة المكرمة', category: 'code', headline: 'تطبيقات جوال وواجهات', bio: 'واجهات Flutter للتطبيقات الصغيرة. أختبر على جهازي أندرويد وآيفون.', rating: 4.6, jobs: 14, onTime: 86, skills: ['تطبيقات الجوال', 'Flutter', 'تصميم الواجهات'], portfolio: [work('متابعة حلقات', 'حلقة تحفيظ', '9 شاشات', 14), work('طلبات مغسلة', 'مغسلة حي', 'تطبيق للعميل ولوحة للمغسلة', 21)], reviews: [review('ريان الجهني', 5, 17, 1800), review('شهد العمري', 4, 73, 2100, 'احتجنا جولة تعديل ثانية.')] },
  { id: 'reem', name: 'ريم الشهري', city: 'أبها', category: 'writing', headline: 'نصوص المواقع والمتاجر', bio: 'أكتب وصف المنتجات وصفحات المواقع. لا أترجم النصوص القانونية.', rating: 4.9, jobs: 52, onTime: 98, skills: ['كتابة المواقع', 'المدونات', 'النصوص الإعلانية'], portfolio: [work('دليل ضيافة', 'نزل جبلي', '12 صفحة', 8), work('نصوص متجر عطور', 'متجر عطور', '40 وصف منتج', 6)], reviews: [review('ماجد العنزي', 5, 6, 420, 'سلمت قبل الموعد بيوم.'), review('أمل الحارثي', 5, 33, 380)] },
  { id: 'hatem', name: 'حاتم البلوي', city: 'تبوك', category: 'writing', headline: 'محرر ومدقق', bio: 'تدقيق وتحرير للمقالات ونصوص المتاجر. أسلم ملف Word بالتعديلات ظاهرة.', rating: 4.5, jobs: 23, onTime: 91, skills: ['التدقيق', 'التحرير'], portfolio: [work('تدقيق دليل تدريبي', 'معهد تدريب', '60 صفحة مدققة', 5)], reviews: [review('فهد العطوي', 4, 29, 300, 'دقيق، والرد يأخذ يوماً.')] },
  { id: 'sultan', name: 'سلطان القحطاني', city: 'الدمام', category: 'marketing', headline: 'حملات إعلانية', bio: 'حملات على منصات التواصل لمتاجر محلية. ميزانية الإعلان تدفعها أنت للمنصة.', rating: 4.7, jobs: 21, onTime: 90, skills: ['الإعلانات الممولة', 'تحليل النتائج', 'صفحات الهبوط'], portfolio: [work('افتتاح نادٍ رياضي', 'نادي حي', 'خطة و6 إعلانات', 30), work('موسم رمضان', 'متجر حلويات', 'تقرير أسبوعي و4 إعلانات', 30)], reviews: [review('بدر الرشيدي', 5, 25, 1150, 'التقرير يوضح تكلفة كل طلب.'), review('دانة البقمي', 4, 81, 1150, 'النتائج ظهرت بعد الأسبوع الثاني.')] },
  { id: 'abeer', name: 'عبير الخالدي', city: 'الأحساء', category: 'marketing', headline: 'إدارة حسابات التواصل', bio: 'جدول نشر وردود على الرسائل أيام العمل. لا أصور في الموقع.', rating: 4.4, jobs: 16, onTime: 88, skills: ['إدارة الحسابات', 'خطة المحتوى'], portfolio: [work('حساب مطعم', 'مطعم مأكولات بحرية', '20 منشوراً في الشهر', 30)], reviews: [review('حسين البوعلي', 4, 44, 900)] },
  { id: 'lina', name: 'لينا الحربي', city: 'المدينة المنورة', category: 'video', headline: 'مونتاج ومقاطع قصيرة', bio: 'مونتاج من تصويرك أو تصوير داخل المدينة. أسلم MP4 عمودياً وأفقياً.', rating: 4.8, jobs: 34, onTime: 94, skills: ['المونتاج', 'الرسوم المتحركة', 'تلوين الفيديو'], portfolio: [work('قصة مزرعة ورد', 'مزرعة في الطائف', 'مقطع 90 ثانية', 8), work('إعلان متجر أثاث', 'متجر أثاث', 'مقطع 30 ثانية ونسختان', 6)], reviews: [review('يزيد الثقفي', 5, 14, 800, 'الترجمة دقيقة.'), review('منيرة السديري', 5, 52, 560)] },
  { id: 'nawaf', name: 'نواف الشمراني', city: 'الطائف', category: 'video', headline: 'رسوم متحركة', bio: 'شروحات متحركة حتى دقيقتين. التعليق الصوتي بسعر منفصل.', rating: 4.5, jobs: 11, onTime: 82, skills: ['الرسوم المتحركة'], portfolio: [work('شرح تطبيق توصيل', 'تطبيق توصيل محلي', 'مقطع 60 ثانية', 12)], reviews: [review('مشعل المالكي', 4, 37, 950, 'جيد، وتأخرت المسودة الأولى يومين.')] },
];
const person = (id: string) => freelancers.find((f) => f.id === id);

type Addon = { id: string; name: string; price: number; days: number };
interface Service { id: string; by: string; title: string; price: number; days: number; blurb: string; includes: string[]; addons: Addon[] }
const addon = (id: string, name: string, price: number, days: number): Addon => ({ id, name, price, days });
const fast = (price: number, days: number) => addon('fast', 'تسليم مستعجل', price, days);
const services: Service[] = [
  { id: 'identity', by: 'noura', title: 'هوية بصرية لمقهى أو مطعم', price: 875, days: 8, blurb: 'شعار وألوان وخطوط، مع ملفات المطبعة.', includes: ['مفهومان للشعار', 'ملفات AI وPDF', 'دليل ألوان وخطوط', 'تطبيق على القائمة والأكواب'], addons: [fast(150, -2), addon('social', 'قوالب للتواصل الاجتماعي', 220, 2), addon('sign', 'تصميم لافتة الواجهة', 180, 2)] },
  { id: 'packaging', by: 'noura', title: 'تغليف منتج غذائي', price: 650, days: 6, blurb: 'علبة أو كيس بملف القص والمقاسات. لا يشمل الطباعة.', includes: ['تصميم لمقاس واحد', 'ملف القص', 'صورة معاينة ثلاثية الأبعاد', 'ملصق المكونات'], addons: [fast(150, -2), addon('size', 'مقاس إضافي', 140, 1), addon('flavor', 'نسخة لنكهة أخرى', 90, 1)] },
  { id: 'store', by: 'faisal', title: 'متجر إلكتروني صغير', price: 2350, days: 14, blurb: 'متجر عربي بسلة ولوحة منتجات، ودفع على بيئة الاختبار.', includes: ['صفحات المنتجات والسلة', 'ربط بوابة دفع', 'لوحة للمنتجات والطلبات', 'دعم شهر بعد التسليم'], addons: [fast(400, -3), addon('seo', 'تهيئة لمحركات البحث', 350, 2), addon('train', 'جلسة تدريب على اللوحة', 200, 1)] },
  { id: 'website', by: 'faisal', title: 'موقع تعريفي لمكتب', price: 1500, days: 10, blurb: 'حتى خمس صفحات تعرض خدماتك وطرق التواصل.', includes: ['واجهة متجاوبة', 'نموذج تواصل', 'تعديل النصوص من لوحة', 'دعم شهر بعد التسليم'], addons: [fast(300, -3), addon('en', 'نسخة إنجليزية', 450, 3), addon('map', 'صفحة فروع بخريطة', 150, 1)] },
  { id: 'app', by: 'majed', title: 'واجهات تطبيق جوال', price: 1800, days: 12, blurb: 'مخطط ثم شاشات قابلة للتجربة بالعربية.', includes: ['حتى 8 شاشات', 'نموذج تفاعلي', 'ملف تصميم للمطور', 'اختبار على أندرويد وآيفون'], addons: [fast(350, -3), addon('screens', 'خمس شاشات إضافية', 500, 3), addon('dark', 'الوضع الداكن', 250, 2)] },
  { id: 'copy', by: 'reem', title: 'نصوص موقعك', price: 420, days: 5, blurb: 'نصوص الصفحة الرئيسية وصفحات الخدمات.', includes: ['حتى 4 صفحات', 'تدقيق لغوي', 'عناوين بديلة', 'وصف لمحركات البحث'], addons: [fast(90, -1), addon('en', 'نسخة بالإنجليزية', 180, 2), addon('page', 'صفحة إضافية', 80, 1)] },
  { id: 'articles', by: 'reem', title: 'أربع مقالات شهرياً', price: 380, days: 7, blurb: 'مقالات من 600 كلمة حسب أسئلة عملائك.', includes: ['أربع مقالات', 'تدقيق لغوي', 'اقتراح العناوين', 'صورة مقترحة لكل مقال'], addons: [fast(90, -1), addon('extra', 'مقال خامس', 95, 1), addon('publish', 'رفع المقالات إلى موقعك', 60, 0)] },
  { id: 'ads', by: 'sultan', title: 'إدارة حملة إعلانية لشهر', price: 1150, days: 30, blurb: 'خطة وإطلاق ومتابعة. ميزانية الإعلان منفصلة.', includes: ['خطة الحملة', 'إعداد الإعلانات', 'تقرير أسبوعي', 'تقرير ختامي'], addons: [addon('ads', 'تصميم إعلانات إضافية', 250, 2), addon('land', 'صفحة هبوط للحملة', 450, 4), addon('call', 'اجتماع متابعة أسبوعي', 150, 0)] },
  { id: 'promo', by: 'lina', title: 'مقطع ترويجي لمدة دقيقة', price: 800, days: 7, blurb: 'سيناريو ومونتاج وترجمة على الشاشة.', includes: ['سيناريو', 'مونتاج وتصحيح ألوان', 'ترجمة على الشاشة', 'نسخة عمودية'], addons: [fast(180, -2), addon('voice', 'تعليق صوتي', 260, 2), addon('music', 'موسيقى مرخصة', 90, 0)] },
  { id: 'reels', by: 'lina', title: 'ثمانية مقاطع قصيرة من تصويرك', price: 560, days: 6, blurb: 'أرسل اللقطات الخام واستلم مقاطع جاهزة للنشر.', includes: ['ثمانية مقاطع', 'ترجمة على الشاشة', 'تصحيح ألوان', 'غلاف لكل مقطع'], addons: [fast(140, -2), addon('four', 'أربعة مقاطع إضافية', 240, 3), addon('music', 'موسيقى مرخصة', 90, 0)] },
  { id: 'menu', by: 'dima', title: 'قائمة طعام جاهزة للطباعة', price: 340, days: 4, blurb: 'حتى ست صفحات بالعربية مع ملف القص.', includes: ['حتى 6 صفحات', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(61, -1), addon('source', 'الملفات المصدرية', 41, 0)] },
  { id: 'cups', by: 'dima', title: 'رسمة أكواب وأكياس لعربة قهوة', price: 275, days: 3, blurb: 'ثلاثة مقاسات للمطبعة. الطباعة على حسابك.', includes: ['ثلاثة مقاسات', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(50, -1), addon('source', 'الملفات المصدرية', 33, 0)] },
  { id: 'logo', by: 'yara', title: 'شعار لمشروع منزلي', price: 190, days: 6, blurb: 'شعاران للاختيار ثم تعديل واحد على المختار.', includes: ['ملفات SVG وPNG', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(34, -1), addon('source', 'الملفات المصدرية', 23, 0)] },
  { id: 'landing', by: 'faisal', title: 'صفحة هبوط لمنتج واحد', price: 870, days: 5, blurb: 'صفحة عربية سريعة بنموذج طلب.', includes: ['نموذج طلب يصلك بالبريد', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(157, -1), addon('source', 'الملفات المصدرية', 104, 0)] },
  { id: 'booking', by: 'majed', title: 'نموذج حجز مواعيد للعيادة أو الصالون', price: 2275, days: 18, blurb: 'العميل يختار الوقت وأنت ترى الجدول من الجوال.', includes: ['تقويم ولوحة للحجوزات', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(410, -1), addon('source', 'الملفات المصدرية', 273, 0)] },
  { id: 'products', by: 'reem', title: 'وصف 30 منتجاً لمتجرك', price: 465, days: 6, blurb: 'وصف قصير لكل منتج مع المقاس والمكونات.', includes: ['وصف لكل منتج', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(84, -1), addon('source', 'الملفات المصدرية', 56, 0)] },
  { id: 'proof', by: 'hatem', title: 'تدقيق ملف حتى 5000 كلمة', price: 135, days: 2, blurb: 'ملف Word والتعديلات ظاهرة لتقبلها أو ترفضها.', includes: ['تدقيق إملائي ونحوي', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(24, -1), addon('source', 'الملفات المصدرية', 16, 0)] },
  { id: 'editing', by: 'hatem', title: 'تحرير مقالات المدونة', price: 290, days: 4, blurb: 'إعادة ترتيب الفقرات واختصار الحشو.', includes: ['حتى خمس مقالات', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(52, -1), addon('source', 'الملفات المصدرية', 35, 0)] },
  { id: 'social', by: 'abeer', title: 'إدارة حساب مطعم لشهر', price: 1340, days: 30, blurb: 'جدول نشر ورد على الرسائل أيام العمل.', includes: ['16 منشوراً', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(241, -1), addon('source', 'الملفات المصدرية', 161, 0)] },
  { id: 'plan', by: 'abeer', title: 'خطة محتوى لشهر واحد', price: 385, days: 5, blurb: 'جدول بالمواعيد والأفكار، والتنفيذ عليك.', includes: ['جدول من 20 فكرة', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(69, -1), addon('source', 'الملفات المصدرية', 46, 0)] },
  { id: 'explainer', by: 'nawaf', title: 'شرح متحرك لمدة دقيقة', price: 1465, days: 12, blurb: 'سيناريو مصور ثم تحريك. التعليق الصوتي منفصل.', includes: ['لوحة مشاهد قبل التحريك', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(264, -1), addon('source', 'الملفات المصدرية', 176, 0)] },
  { id: 'intro', by: 'nawaf', title: 'مقدمة متحركة لقناتك', price: 315, days: 4, blurb: 'خمس ثوانٍ بشعارك بنسختين.', includes: ['نسخة أفقية وأخرى عمودية', 'تسليم الملفات النهائية', 'دليل استخدام مختصر', 'دعم أسبوعين بعد التسليم'], addons: [fast(57, -1), addon('source', 'الملفات المصدرية', 38, 0)] },
];

const tiers = [
  { id: 'basic', name: 'أساسية', mult: 1, dayMult: 1, includes: 2, revisions: 1 },
  { id: 'plus', name: 'متقدمة', mult: 1.8, dayMult: 1.3, includes: 3, revisions: 3 },
  { id: 'full', name: 'شاملة', mult: 3, dayMult: 1.7, includes: 4, revisions: 5 },
] as const;
type TierId = (typeof tiers)[number]['id'];
const tierPrice = (base: number, mult: number) => (mult === 1 ? base : Math.round((base * mult) / 10) * 10);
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
const stubText: Record<Status, string> = { pending: 'غير ممولة', funded: 'محجوز', delivered: 'محجوز حتى تعتمد', approved: 'محجوز ومعتمد', released: 'صُرف' };

interface Milestone { id: string; title: string; amount: number; due: string; status: Status; delivery?: string; log?: { date: string; text: string }[] }
/** `by` is empty for a party the user added by hand; `vendor` then holds the name. */
interface Contract { id: string; ref: string; title: string; by: string; vendor?: string; created: string; revisions: number; scope?: string; sample?: boolean; milestones: Milestone[] }
interface Offer { id: string; by: string; name?: string; phone?: string; price: number; days: number; revisions: number; note: string; steps: string[] }
interface Project { id: string; ref: string; title: string; category: CategoryId; description: string; budget: number; days: number; created: string; offers: Offer[]; contractId?: string; accepted?: string; sample?: boolean }

const vendorName = (by: string, name?: string) => person(by)?.name ?? name ?? '';
const newRef = () => `MH-${todayIso().slice(2, 4)}${todayIso().slice(5, 7)}-${Math.floor(1000 + Math.random() * 9000)}`;

/** Splits the amount over the stages; the last one takes the remainder so the sum matches. */
function makeMilestones(total: number, days: number, titles: string[], start = todayIso()): Milestone[] {
  const share = titles.length === 2 ? [0.5, 0.5] : [0.3, 0.4, 0.3];
  let used = 0;
  return titles.map((title, i) => {
    const last = i === titles.length - 1;
    const amount = last ? total - used : Math.round(total * share[i]);
    used += amount;
    return { id: `m${i + 1}`, title, amount, due: addDays(start, Math.max(1, Math.round((days * (i + 1)) / titles.length))), status: 'pending' };
  });
}

const offer = (id: string, by: string, category: CategoryId, price: number, days: number, revisions: number, note: string): Offer => ({ id, by, price, days, revisions, note, steps: categorySteps[category] });

const seedProjects = (): Project[] => [
  { id: 'p-cafe', ref: 'MH-2611-0473', sample: true, title: 'هوية لمقهى مختص في حي الملقا', category: 'design', description: 'مقهى صغير يقدم قهوة مختصة وحلويات منزلية. نحتاج شعاراً وتصميم أكواب وقائمة.', budget: 1650, days: 12, created: addDays(todayIso(), -2), offers: [
    offer('o1', 'yara', 'design', 1435, 14, 2, 'أقدم شعارين للاختيار. القائمة صفحة واحدة.'),
    offer('o2', 'dima', 'design', 1720, 10, 3, 'السعر لا يشمل طباعة الأكواب. أرسل ملف القص لثلاثة مقاسات.'),
    offer('o3', 'noura', 'design', 2030, 12, 3, 'يشمل دليل استخدام من 6 صفحات وزيارة للمقهى قبل البدء.'),
  ] },
  { id: 'p-dates', ref: 'MH-2611-0391', sample: true, title: 'وصف منتجات لمتجر تمور', category: 'writing', description: 'نحتاج وصفاً لـ 25 منتجاً بين تمور ومعمول، مع ذكر الوزن ومدة الصلاحية.', budget: 500, days: 7, created: addDays(todayIso(), -19), offers: [] },
  { id: 'p-honey', ref: 'MH-2611-0258', sample: true, title: 'متجر إلكتروني للعسل الجبلي', category: 'code', description: 'متجر لمنحل عائلي، 12 منتجاً وشحن داخل المملكة.', budget: 2500, days: 24, created: addDays(todayIso(), -41), accepted: 'o1', contractId: 'c-honey', offers: [
    offer('o1', 'faisal', 'code', 2350, 24, 3, 'الاستضافة والنطاق على حسابك، وأتولى الإعداد.'),
    offer('o2', 'majed', 'code', 2780, 30, 2, 'أبنيه كتطبيق ويب. بوابة الدفع تحتاج سجلاً تجارياً.'),
  ] },
];
const seedContracts = (): Contract[] => {
  const created = addDays(todayIso(), -19);
  const m = makeMilestones(2350, 24, categorySteps.code, created);
  m[0] = { ...m[0], status: 'released', delivery: 'مخطط الصفحات في ملف PDF' };
  m[1] = { ...m[1], status: 'funded', due: addDays(todayIso(), -3), log: [{ date: addDays(todayIso(), -6), text: 'أضف حقل رقم الجوال في صفحة الطلب' }] };
  return [{ id: 'c-honey', ref: 'MH-2611-0258', sample: true, title: 'متجر إلكتروني للعسل الجبلي', by: 'faisal', created, revisions: 3, milestones: m }];
};

/** Folds Arabic spelling variants so search matches أ/ا, ة/ه and ى/ي. */
const normalize = (text: string) => text.toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();

/* ───────── عناصر صغيرة ───────── */
/** A count with its noun in the right Arabic form; 1 and 2 are words, so they carry no digit. */
const counted = (n: number, one: string, two: string, few: string, many: string) =>
  n === 1 || n === 2 ? arCount(n, one, two, few, many) : <><span className={x.num}>{n}</span> {n % 100 >= 3 && n % 100 <= 10 ? few : many}</>;

const Rating = ({ value }: { value?: number }) =>
  value === undefined ? (
    <span className={x.noRating}>لا تقييم بعد</span>
  ) : (
    <span className={x.rating}>
      <Icon name="star" size={15} />
      <span className={x.num}>{value.toFixed(1)}</span>
      <span className={x.srOnly}>من 5</span>
    </span>
  );
const Reviews = ({ items }: { items: Review[] }) =>
  items.length === 0 ? (
    <p className={x.none}>لا توجد آراء بعد.</p>
  ) : (
    <ul className={x.reviews}>
      {items.map((r) => (
        <li key={r.by}>
          <div className={x.spread}>
            <strong>{r.by}</strong>
            <Rating value={r.stars} />
          </div>
          <small className={x.reviewMeta}>{gDate(addDays(todayIso(), -r.ago))}، طلب بقيمة {sar(r.value)}</small>
          {r.text && <p>{r.text}</p>}
        </li>
      ))}
    </ul>
  );
const copyText = (text: string, notify: Notify) => {
  if (!navigator.clipboard) return notify('تعذر النسخ في هذا المتصفح', 'err');
  navigator.clipboard.writeText(text).then(() => notify('نُسخ النص'), () => notify('تعذر النسخ في هذا المتصفح', 'err'));
};
function Missing({ title, nav, to, label }: { title: string; nav: Nav; to: Page; label: string }) {
  return (
    <div className={x.blank}>
      <h1>{title}</h1>
      <Link to={nav.href(to)} go={() => nav.go(to)} className={x.primary}>{label}</Link>
    </div>
  );
}

/** Native modal dialog: the browser traps focus and returns it on close. */
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (node && !node.open) node.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog ref={ref} className={x.dialog} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={x.dialogBody}>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

/* ───────── استكشف ───────── */
const daysLabel = (n: number) => counted(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
const featured = ['landing', 'identity'];
const cities = [...new Set(services.map((v) => person(v.by)!.city).filter((c): c is string => !!c))];

function ServiceRow({ v, nav, ad }: { v: Service; nav: Nav; ad?: boolean }) {
  const f = person(v.by)!;
  return (
    <li className={ad ? `${x.row} ${x.featured}` : x.row}>
      <div className={x.rowMain}>
        <h2>
          <Link to={nav.href('service', v.id)} go={() => nav.go('service', v.id)}>{v.title}</Link>
        </h2>
        <p className={x.blurb}>{v.blurb}</p>
        <p className={x.meta}>
          {ad && <b>إعلان مميز</b>}
          <Link to={nav.href('freelancer', f.id)} go={() => nav.go('freelancer', f.id)}>{f.name}</Link>
          {f.city && <span>{f.city}</span>}
          <Rating value={f.rating} />
        </p>
      </div>
      <span className={x.rowDays}>{daysLabel(v.days)}</span>
      <b className={x.rowPrice}>{sar(v.price)}</b>
    </li>
  );
}

/** The filter panel is always open on wide screens and collapsible on phones. */
function useWide() {
  const query = '(min-width: 800px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const change = () => setWide(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  return wide;
}

function Explore({ nav }: { nav: Nav }) {
  const [q, setQ] = useState('');
  const [cats, setCats] = useState<string[]>([]);
  const [towns, setTowns] = useState<string[]>([]);
  const [max, setMax] = useState(0);
  const [days, setDays] = useState(0);
  const [sort, setSort] = useState<'top' | 'price' | 'fast'>('top');
  const wide = useWide();
  const [shown, setShown] = useState(false);
  const needle = normalize(q);
  const list = services
    .filter((v) => {
      const f = person(v.by)!;
      return (!cats.length || cats.includes(f.category)) && (!towns.length || towns.includes(f.city ?? '')) && (!max || v.price <= max) && (!days || v.days <= days) && normalize(`${v.title} ${v.blurb} ${f.name} ${f.skills.join(' ')}`).includes(needle);
    })
    .sort((a, b) => Number(featured.includes(b.id)) - Number(featured.includes(a.id)) || (sort === 'price' ? a.price - b.price : sort === 'fast' ? a.days - b.days : (person(b.by)!.rating ?? 0) - (person(a.by)!.rating ?? 0)));
  const reset = () => {
    setQ('');
    setCats([]);
    setTowns([]);
    setMax(0);
    setDays(0);
  };
  const check = (key: string, label: string, count: number, on: string[], set: Dispatch<SetStateAction<string[]>>) => (
    <label key={key} className={x.check}>
      <input type="checkbox" checked={on.includes(key)} onChange={(e) => set((l) => (e.target.checked ? [...l, key] : l.filter((i) => i !== key)))} />
      <span>{label}</span>
      <span className={x.num}>{count}</span>
    </label>
  );
  return (
    <div className={x.wrap}>
      <h1>الخدمات المعروضة</h1>
      <label className={x.search}>
        <Icon name="search" size={18} />
        <span className={x.srOnly}>ابحث عن خدمة</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="شعار، متجر، مقال، مونتاج" />
      </label>
      <div className={x.market}>
        <details className={x.filters} open={wide || shown} onToggle={(e) => !wide && setShown(e.currentTarget.open)}>
          <summary>تصفية النتائج</summary>
          <fieldset>
            <legend>المجال</legend>
            {categories.map((c) => check(c.id, c.name, services.filter((v) => person(v.by)!.category === c.id).length, cats, setCats))}
          </fieldset>
          <fieldset>
            <legend>المدينة</legend>
            {cities.map((c) => check(c, c, services.filter((v) => person(v.by)!.city === c).length, towns, setTowns))}
          </fieldset>
          <label className={x.field}>
            <span>أعلى سعر</span>
            <select className={x.input} value={max} onChange={(e) => setMax(Number(e.target.value))}>
              <option value={0}>أي سعر</option>
              {[500, 1000, 2000].map((n) => <option key={n} value={n}>حتى {sar(n)}</option>)}
            </select>
          </label>
          <label className={x.field}>
            <span>مدة التسليم</span>
            <select className={x.input} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={0}>أي مدة</option>
              <option value={7}>خلال 7 أيام</option>
              <option value={14}>خلال 14 يوماً</option>
            </select>
          </label>
        </details>
        <section className={x.results}>
          <div className={x.resultsHead}>
            <p role="status">عدد الخدمات: <span className={x.num}>{list.length}</span></p>
            <label>
              <span>الترتيب</span>
              <select className={x.input} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="top">الأعلى تقييماً</option>
                <option value="price">الأقل سعراً</option>
                <option value="fast">الأسرع تسليماً</option>
              </select>
            </label>
          </div>
          {list.length === 0 ? (
            <div className={x.blank}>
              <h2>لا توجد خدمة بهذه الشروط</h2>
              <p>وسّع السعر أو المدة، أو أنشئ مشروعاً جديداً.</p>
              <button type="button" className={x.primary} onClick={reset}>مسح البحث والتصفية</button>
            </div>
          ) : (
            <ul className={x.rows}>
              {list.map((v) => <ServiceRow key={v.id} v={v} nav={nav} ad={featured.includes(v.id)} />)}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────── الخدمة ───────── */
function ServiceView({ service, nav, ask, order }: { service: Service; nav: Nav; ask: Ask; order: (c: Contract) => void }) {
  const f = person(service.by)!;
  const [tier, setTier] = useState<TierId>('basic');
  const [extra, setExtra] = useState<string[]>([]);
  const pack = tiers.find((t) => t.id === tier) ?? tiers[0];
  const chosen = service.addons.filter((a) => extra.includes(a.id));
  const price = tierPrice(service.price, pack.mult) + chosen.reduce((sum, a) => sum + a.price, 0);
  const days = Math.max(1, Math.round(service.days * pack.dayMult) + chosen.reduce((sum, a) => sum + a.days, 0));

  const buy = () =>
    ask({
      title: 'تأكيد طلب الخدمة',
      body: <p>تُنشأ مساحة عمل مع {f.name} بمبلغ {sar(price)} قبل الضريبة. لا يُحجز شيء قبل تمويل المرحلة.</p>,
      label: 'تأكيد الطلب',
      action: () => {
        const stages = categorySteps[f.category];
        const scope = [`باقة ${pack.name}`, ...service.includes.slice(0, pack.includes), ...chosen.map((a) => a.name)].join('، ');
        order({ id: `c-${uid()}`, ref: newRef(), title: service.title, by: f.id, created: todayIso(), revisions: pack.revisions, scope, milestones: makeMilestones(price, days, [stages[0], stages[stages.length - 1]]) });
      },
    });

  return (
    <div className={`${x.wrap} ${x.split}`}>
      <article className={x.main}>
        <h1>{service.title}</h1>
        <p>{service.blurb}</p>
        <p className={x.meta}>
          <Link to={nav.href('freelancer', f.id)} go={() => nav.go('freelancer', f.id)}>{f.name}</Link>
          <span>{f.headline}</span>
          {f.city && <span>{f.city}</span>}
          <Rating value={f.rating} />
        </p>

        <h2>اختر الباقة</h2>
        <div className={x.scroller}>
          <table className={x.tiers}>
            <thead>
              <tr>
                <th scope="col"><span className={x.srOnly}>البند</span></th>
                {tiers.map((t) => (
                  <th key={t.id} scope="col" data-on={tier === t.id}>
                    <label>
                      <input type="radio" name="tier" checked={tier === t.id} onChange={() => setTier(t.id)} />
                      {t.name}
                    </label>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">السعر</th>
                {tiers.map((t) => <td key={t.id} data-on={tier === t.id}><b className={x.price}>{sar(tierPrice(service.price, t.mult))}</b></td>)}
              </tr>
              <tr>
                <th scope="row">التسليم</th>
                {tiers.map((t) => <td key={t.id} data-on={tier === t.id}>{daysLabel(Math.round(service.days * t.dayMult))}</td>)}
              </tr>
              <tr>
                <th scope="row">جولات التعديل</th>
                {tiers.map((t) => <td key={t.id} data-on={tier === t.id}><span className={x.num}>{t.revisions}</span></td>)}
              </tr>
              {service.includes.map((item, i) => (
                <tr key={item}>
                  <th scope="row">{item}</th>
                  {tiers.map((t) => (
                    <td key={t.id} data-on={tier === t.id}>
                      {i < t.includes ? <><Icon name="check" size={16} /><span className={x.srOnly}>مشمول</span></> : <span className={x.muted}>لا</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2>إضافات اختيارية</h2>
        <ul className={x.addons}>
          {service.addons.map((a) => (
            <li key={a.id}>
              <label>
                <input type="checkbox" checked={extra.includes(a.id)} onChange={(e) => setExtra((l) => (e.target.checked ? [...l, a.id] : l.filter((i) => i !== a.id)))} />
                <span>{a.name}</span>
                <b className={x.price}>{sar(a.price)}</b>
              </label>
            </li>
          ))}
        </ul>

        <h2>آراء العملاء</h2>
        <Reviews items={f.reviews} />
      </article>

      <aside className={x.voucher} aria-label="ملخص السعر">
        <h2>طلبك</h2>
        <dl>
          <div><dt>باقة {pack.name}</dt><dd>{sar(tierPrice(service.price, pack.mult))}</dd></div>
          {chosen.map((a) => <div key={a.id}><dt>{a.name}</dt><dd>{sar(a.price)}</dd></div>)}
          <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(price * VAT, 2)}</dd></div>
          <div><dt>التسليم خلال</dt><dd>{counted(days, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}</dd></div>
        </dl>
        <p className={x.stubTotal} aria-live="polite">
          <span>الإجمالي، يُحجز عند التمويل</span>
          <b>{sar(withVat(price), 2)}</b>
        </p>
        <button type="button" className={x.primary} onClick={buy}>اطلب الخدمة</button>
      </aside>
    </div>
  );
}

/* ───────── اطرح مشروعك ───────── */
const emptyDraft = { title: '', category: 'design' as CategoryId, description: '', budget: '', days: '' };
type Draft = typeof emptyDraft;
function checkDraft(d: Draft) {
  const e: Partial<Record<keyof Draft, string>> = {};
  if (d.title.trim().length < 8) e.title = 'اكتب عنواناً من 8 أحرف على الأقل';
  if (d.description.trim().length < 20) e.description = 'صف المشروع بعشرين حرفاً على الأقل';
  const b = Number(d.budget);
  const n = Number(d.days);
  if (!(b >= 200 && b <= 100000)) e.budget = 'أدخل ميزانية بين 200 و100,000 ر.س';
  if (!(Number.isInteger(n) && n >= 2 && n <= 90)) e.days = 'أدخل مدة بين يومين و90 يوماً';
  return e;
}

function Post({ draft, setDraft, publish }: { draft: Draft; setDraft: Dispatch<SetStateAction<Draft>>; publish: (p: Project) => void }) {
  const [errors, setErrors] = useState<ReturnType<typeof checkDraft>>({});
  const [pending, run] = usePending();
  const form = useRef<HTMLFormElement>(null);
  const set = (key: keyof Draft, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const submit = () => {
    const found = checkDraft(draft);
    setErrors(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    run(() => {
      const base = { category: draft.category, budget: Number(draft.budget), days: Number(draft.days) };
      setDraft(emptyDraft);
      publish({ ...base, id: `p-${uid()}`, ref: newRef(), title: draft.title.trim(), description: draft.description.trim(), created: todayIso(), offers: [] });
    });
  };
  const error = (key: keyof Draft) => errors[key] && <em className={x.error} id={`err-${key}`}>{errors[key]}</em>;
  const invalid = (key: keyof Draft) => ({ 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? `err-${key}` : undefined });

  return (
    <div className={`${x.wrap} ${x.narrow}`}>
      <h1>مشروع جديد</h1>
      <form ref={form} className={x.form} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <fieldset>
          <legend>المطلوب</legend>
          <label className={x.field}>
            <span>المجال</span>
            <select className={x.input} value={draft.category} onChange={(e) => set('category', e.target.value)}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className={x.field}>
            <span>عنوان المشروع</span>
            <input className={x.input} value={draft.title} maxLength={80} onChange={(e) => set('title', e.target.value)} placeholder="مثال: متجر صغير لبيع التمور" {...invalid('title')} />
            {error('title')}
          </label>
        </fieldset>
        <fieldset>
          <legend>التفاصيل</legend>
          <label className={x.field}>
            <span>ماذا تريد بالضبط؟</span>
            <textarea className={x.input} rows={5} maxLength={600} value={draft.description} onChange={(e) => set('description', e.target.value)} placeholder="من زبائنك، وما الذي تنتظر استلامه، وأي أمثلة تعجبك" {...invalid('description')} />
            {error('description')}
          </label>
        </fieldset>
        <fieldset>
          <legend>الميزانية والمدة</legend>
          <label className={x.field}>
            <span>الميزانية التقريبية بالريال، قبل الضريبة</span>
            <input className={x.input} type="number" inputMode="numeric" value={draft.budget} onChange={(e) => set('budget', e.target.value)} placeholder="1350" {...invalid('budget')} />
            {error('budget')}
          </label>
          <label className={x.field}>
            <span>المدة المتاحة بالأيام</span>
            <input className={x.input} type="number" inputMode="numeric" value={draft.days} onChange={(e) => set('days', e.target.value)} placeholder="14" {...invalid('days')} />
            {error('days')}
          </label>
        </fieldset>
        <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ النشر' : 'انشر المشروع'}</button>
      </form>
    </div>
  );
}

/* ───────── مقارنة العروض ───────── */
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const daysText = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
/** Genitive/accusative form, for use after "خلال" or "متأخرة". */
const daysAfter = (n: number) => arCount(n, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً');
const emptyOffer = { name: '', phone: '', price: '', days: '', revisions: '2', note: '' };

function OfferForm({ category, onSave, onClose }: { category: CategoryId; onSave: (o: Offer) => void; onClose: () => void }) {
  const [v, setV] = useState(emptyOffer);
  const [errors, setErrors] = useState<Partial<typeof emptyOffer>>({});
  const save = () => {
    const found: Partial<typeof emptyOffer> = {};
    if (v.name.trim().length < 2) found.name = 'اكتب اسم مقدم العرض';
    if (v.phone && !/^05\d{8}$/.test(v.phone)) found.phone = 'رقم الجوال من 10 أرقام ويبدأ بـ 05';
    if (!(Number(v.price) > 0)) found.price = 'أدخل السعر';
    if (!(Number.isInteger(Number(v.days)) && Number(v.days) > 0)) found.days = 'أدخل المدة بالأيام';
    if (!(v.revisions !== '' && Number.isInteger(Number(v.revisions)) && Number(v.revisions) >= 0)) found.revisions = 'أدخل عدد الجولات';
    setErrors(found);
    if (Object.keys(found).length) return;
    onSave({ id: `o-${uid()}`, by: '', name: v.name.trim(), phone: v.phone, price: Number(v.price), days: Number(v.days), revisions: Number(v.revisions), note: v.note.trim(), steps: categorySteps[category] });
  };
  const field = (key: keyof typeof emptyOffer, label: string, type = 'text') => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} type={type} inputMode={type === 'number' || type === 'tel' ? 'numeric' : undefined} value={v[key]} aria-invalid={!!errors[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} />
      {errors[key] && <em className={x.error}>{errors[key]}</em>}
    </label>
  );
  return (
    <Dialog title="أضف عرضاً وصلك" onClose={onClose}>
      <form className={x.form} noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        {field('name', 'اسم مقدم العرض')}
        {field('phone', 'الجوال (اختياري)', 'tel')}
        {field('price', 'السعر قبل الضريبة', 'number')}
        {field('days', 'المدة بالأيام', 'number')}
        {field('revisions', 'جولات التعديل', 'number')}
        {field('note', 'ملاحظة')}
        <div className={x.actions}>
          <button type="submit" className={x.primary}>احفظ</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function Proposals({ projects, param, nav, ask, accept, addOffer, remove, notify }: { projects: Project[]; param: string; nav: Nav; ask: Ask; accept: (p: Project, o: Offer) => void; addOffer: (pid: string, o: Offer) => void; remove: (p: Project) => void; notify: Notify }) {
  const [adding, setAdding] = useState(false);
  if (!projects.length) return <Missing title="لا توجد مشاريع" nav={nav} to="post" label="مشروع جديد" />;
  const project = param ? projects.find((p) => p.id === param) : projects[0];
  if (!project) return <Missing title="هذا المشروع غير موجود" nav={nav} to="proposals" label="عرض مشاريعك" />;
  const offers = project.offers;
  const low = Math.min(...offers.map((o) => o.price));
  const quick = Math.min(...offers.map((o) => o.days));
  const comparison = () =>
    [`${project.title} (${project.ref})`, `الميزانية ${money(project.budget)} قبل الضريبة`, '', ...offers.map((o, i) => `${i + 1}. ${vendorName(o.by, o.name)}: ${money(o.price)} قبل الضريبة، ${money(withVat(o.price))} شامل الضريبة، ${daysText(o.days)}، جولات التعديل ${o.revisions}${o.note ? `\n${o.note}` : ''}`)].join('\n');
  return (
    <div className={x.wrap}>
      <h1>العروض ({offers.length})</h1>
      {projects.length > 1 && (
        <nav className={x.switcher} aria-label="مشاريعك">
          {projects.map((p) => (
            <Link key={p.id} to={nav.href('proposals', p.id)} go={() => nav.go('proposals', p.id)} current={p.id === project.id}>{p.title}</Link>
          ))}
        </nav>
      )}
      <div className={x.brief}>
        <h2>{project.title}</h2>
        <p>{project.description}</p>
        <p className={x.small}>
          <span className={x.num}>{project.ref}</span>، نُشر في {gDate(project.created)}. الميزانية <b>{money(project.budget)}</b> قبل الضريبة خلال {daysAfter(project.days)}.
        </p>
      </div>
      <div className={x.tools}>
        {!project.sample && !project.accepted && <button type="button" className={x.btn} onClick={() => setAdding(true)}>أضف عرضاً وصلك</button>}
        {offers.length > 0 && <button type="button" className={x.btn} onClick={() => copyText(comparison(), notify)}>نسخ المقارنة</button>}
        {!project.accepted && <button type="button" className={x.btn} onClick={() => remove(project)}>احذف المشروع</button>}
      </div>
      {offers.length === 0 && <p className={x.blank}>لا عروض على هذا المشروع حتى الآن.</p>}
      {offers.length > 0 && (
        <div className={x.scroller}>
          <table className={x.compare}>
            <thead>
              <tr>
                <th scope="col"><span className={x.srOnly}>البند</span></th>
                {offers.map((o) => {
                  const f = person(o.by);
                  const name = vendorName(o.by, o.name);
                  return (
                    <th key={o.id} scope="col" data-won={project.accepted === o.id}>
                      {f ? <Link to={nav.href('freelancer', f.id)} go={() => nav.go('freelancer', f.id)}>{name}</Link> : name}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {([
                ['السعر قبل الضريبة', (o: Offer) => <span className={offers.length > 1 && o.price === low ? `${x.price} ${x.best}` : x.price}>{money(o.price)}</span>],
                ['شامل الضريبة', (o: Offer) => money(withVat(o.price))],
                ['مقارنة بالميزانية', (o: Offer) => (o.price === project.budget ? 'مطابق' : `${o.price > project.budget ? 'أعلى' : 'أقل'} بمقدار ${money(Math.abs(o.price - project.budget))}`)],
                ['التسليم', (o: Offer) => <span className={offers.length > 1 && o.days === quick ? x.best : undefined}>{daysText(o.days)}</span>],
                ['التقييم', (o: Offer) => (person(o.by) ? <Rating value={person(o.by)!.rating} /> : 'غير مسجل')],
                ['أعمال منجزة أو الجوال', (o: Offer) => <span className={x.num}>{person(o.by)?.jobs ?? (o.phone || 'لا يوجد')}</span>],
                ['جولات التعديل', (o: Offer) => <span className={x.num}>{o.revisions}</span>],
                ['المراحل', (o: Offer) => <ol>{o.steps.map((step) => <li key={step}>{step}</li>)}</ol>],
                ['ملاحظة', (o: Offer) => o.note || <span className={x.muted}>لا توجد</span>],
              ] as [string, (o: Offer) => ReactNode][]).map(([label, cell]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {offers.map((o) => <td key={o.id} data-won={project.accepted === o.id}>{cell(o)}</td>)}
                </tr>
              ))}
              <tr>
                <th scope="row">القرار</th>
                {offers.map((o) => {
                  const name = vendorName(o.by, o.name);
                  const won = project.accepted === o.id;
                  return (
                    <td key={o.id} data-won={won}>
                      {won && project.contractId ? (
                        <Link to={nav.href('workspace', project.contractId)} go={() => nav.go('workspace', project.contractId)} className={x.primary}>افتح مساحة العمل</Link>
                      ) : (
                        <button
                          type="button"
                          className={x.primary}
                          disabled={!!project.accepted}
                          onClick={() => ask({ title: `قبول عرض ${name}`, body: <p>المبلغ {money(o.price)} قبل الضريبة على {counted(o.steps.length, 'مرحلة واحدة', 'مرحلتين', 'مراحل', 'مرحلة')}. لا يُحجز شيء قبل تمويل المرحلة الأولى.</p>, label: 'اقبل', action: () => accept(project, o) })}
                        >
                          {project.accepted ? 'اختير عرض آخر' : 'اقبل العرض'}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {adding && <OfferForm category={project.category} onClose={() => setAdding(false)} onSave={(o) => { addOffer(project.id, o); setAdding(false); notify('أُضيف العرض'); }} />}
    </div>
  );
}

/* ───────── مساحة العمل ───────── */
const lateDays = (m: Milestone) => (m.status === 'pending' || m.status === 'funded' ? Math.max(0, daysBetween(m.due, todayIso())) : 0);

function agreement(c: Contract) {
  const total = c.milestones.reduce((a, m) => a + m.amount, 0);
  const done = c.milestones.every((m) => m.status === 'released');
  const started = c.milestones.some((m) => m.status !== 'pending');
  return [
    `اتفاق رقم ${c.ref}`,
    c.title,
    `الأطراف: صاحب المشروع (العميل)، و${vendorName(c.by, c.vendor)} (المستقل)`,
    `تاريخ البدء: ${gDate(c.created)}`,
    ...(c.scope ? [`النطاق: ${c.scope}`] : []),
    `جولات التعديل: ${c.revisions}`,
    '',
    ...c.milestones.map((m, i) => `المرحلة ${i + 1}: ${m.title}. ${money(m.amount)} قبل الضريبة. الموعد ${gDate(m.due)}. ${statusMeta[m.status].label}`),
    '',
    `المجموع قبل الضريبة: ${money(total)}`,
    `ضريبة القيمة المضافة 15%: ${money(total * VAT)}`,
    `الإجمالي شامل الضريبة: ${money(withVat(total))}`,
    `الحالة: ${done ? 'مكتمل' : started ? 'قيد التنفيذ' : 'بانتظار التمويل'}`,
  ].join('\n');
}

type Update = (cid: string, mid: string, patch: Partial<Milestone>) => void;

/** Actions of the active milestone: fund, record a delivery, approve or ask for a change, release. */
function StageActions({ contract, m, ask, update, notify }: { contract: Contract; m: Milestone; ask: Ask; update: Update; notify: Notify }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false);
  const used = contract.milestones.reduce((a, i) => a + (i.log?.length ?? 0), 0);
  const primary = x.primary;
  const send = (missing: string, patch: Partial<Milestone>, done: string) => {
    if (!text.trim()) return setError(missing);
    update(contract.id, m.id, patch);
    setText('');
    setError('');
    setAsking(false);
    notify(done);
  };
  const field = (label: string) => (
    <label className={x.field}>
      <span>{label}</span>
      <textarea className={x.input} rows={2} maxLength={300} value={text} aria-invalid={!!error} onChange={(e) => { setText(e.target.value); setError(''); }} />
      {error && <em className={x.error}>{error}</em>}
    </label>
  );
  if (m.status === 'pending')
    return (
      <div className={x.actions}>
        <button type="button" className={primary} onClick={() => ask({ title: 'تمويل المرحلة', body: <p>يُحجز {money(withVat(m.amount))} شامل الضريبة حتى تعتمد التسليم.</p>, label: 'موّل', action: () => { update(contract.id, m.id, { status: 'funded' }); notify('مُوّلت المرحلة'); } })}>موّل المرحلة</button>
      </div>
    );
  if (m.status === 'funded')
    return (
      <form className={x.form} noValidate onSubmit={(e) => { e.preventDefault(); send('اكتب رابط التسليم أو ملاحظة', { status: 'delivered', delivery: text.trim() }, 'سُجّل التسليم'); }}>
        {field('رابط التسليم أو ملاحظة')}
        <button type="submit" className={primary}>تسجيل التسليم</button>
      </form>
    );
  if (m.status === 'approved')
    return (
      <div className={x.actions}>
        <button type="button" className={primary} onClick={() => ask({ title: 'تحرير الدفعة', body: <p>يُحرَّر {money(withVat(m.amount))} شامل الضريبة إلى {vendorName(contract.by, contract.vendor)}. لا يمكن التراجع بعد التحرير.</p>, label: 'حرّر', action: () => { update(contract.id, m.id, { status: 'released' }); notify('حُرّرت الدفعة'); } })}>حرّر الدفعة</button>
      </div>
    );
  if (asking)
    return (
      <form className={x.form} noValidate onSubmit={(e) => { e.preventDefault(); send('اكتب التعديل المطلوب', { status: 'funded', log: [...(m.log ?? []), { date: todayIso(), text: text.trim() }] }, 'أُرسل طلب التعديل'); }}>
        {field('التعديل المطلوب')}
        <div className={x.actions}>
          <button type="submit" className={primary}>أرسل</button>
          <button type="button" className={x.btn} onClick={() => setAsking(false)}>إلغاء</button>
        </div>
      </form>
    );
  return (
    <div className={x.actions}>
      <button type="button" className={primary} onClick={() => { update(contract.id, m.id, { status: 'approved' }); notify('اعتُمد التسليم'); }}>اعتمد التسليم</button>
      <button type="button" className={x.btn} disabled={used >= contract.revisions} onClick={() => setAsking(true)}>اطلب تعديلاً</button>
      {used >= contract.revisions && <span className={x.small}>استُخدمت كل جولات التعديل.</span>}
    </div>
  );
}

function Workspace({ contracts, param, nav, ask, update, notify, cancel }: { contracts: Contract[]; param: string; nav: Nav; ask: Ask; update: Update; notify: Notify; cancel: (c: Contract) => void }) {
  if (!contracts.length) return <Missing title="لا توجد أعمال جارية" nav={nav} to="explore" label="تصفح الخدمات" />;
  const contract = param ? contracts.find((c) => c.id === param) : contracts[0];
  if (!contract) return <Missing title="مساحة العمل غير موجودة" nav={nav} to="workspace" label="عرض أعمالك" />;
  const f = person(contract.by);
  const total = contract.milestones.reduce((a, m) => a + m.amount, 0);
  const released = contract.milestones.filter((m) => m.status === 'released').reduce((a, m) => a + m.amount, 0);
  const held = contract.milestones.filter((m) => m.status !== 'released' && m.status !== 'pending').reduce((a, m) => a + m.amount, 0);
  const active = contract.milestones.find((m) => m.status !== 'released');
  let changes = 0;

  return (
    <div className={x.wrap}>
      <h1>مساحة العمل</h1>
      {contracts.length > 1 && (
        <nav className={x.switcher} aria-label="أعمالك">
          {contracts.map((c) => (
            <Link key={c.id} to={nav.href('workspace', c.id)} go={() => nav.go('workspace', c.id)} current={c.id === contract.id}>{c.title}</Link>
          ))}
        </nav>
      )}
      <div className={x.brief}>
        <h2>{contract.title}</h2>
        <p className={x.small}>
          <span className={x.num}>{contract.ref}</span>، مع {f ? <Link to={nav.href('freelancer', f.id)} go={() => nav.go('freelancer', f.id)} className={x.inline}>{f.name}</Link> : <b>{contract.vendor}</b>}، بدأ في {gDate(contract.created)}
        </p>
      </div>
      <div className={x.tools}>
        <button type="button" className={x.btn} onClick={() => copyText(agreement(contract), notify)}>نسخ الاتفاق</button>
        <button type="button" className={x.btn} onClick={() => window.print()}>طباعة</button>
        {contract.milestones.every((m) => m.status === 'pending') && <button type="button" className={x.btn} onClick={() => cancel(contract)}>إلغاء العقد</button>}
      </div>
      <pre className={x.printDoc}>{agreement(contract)}</pre>

      {!active && (
        <p className={x.done} role="status"><Icon name="check" size={24} />اكتمل العقد وحُررت كل الدفعات.</p>
      )}

      <table className={x.milestones}>
        <thead>
          <tr>
            <th scope="col">المرحلة</th>
            <th scope="col">الموعد</th>
            <th scope="col">الإجراء</th>
            <th scope="col">المبلغ والحالة</th>
          </tr>
        </thead>
        <tbody>
          {contract.milestones.map((m, i) => (
            <tr key={m.id} data-active={m === active}>
              <td>
                <b><span className={x.num}>{i + 1}</span>. {m.title}</b>
                {m.delivery && <p className={x.small}>التسليم: {m.delivery}</p>}
                {!!m.log?.length && (
                  <ul className={x.log}>
                    {m.log.map((entry) => {
                      changes += 1;
                      return <li key={changes}>تعديل {changes} من {contract.revisions}، {gDate(entry.date)}: {entry.text}</li>;
                    })}
                  </ul>
                )}
              </td>
              <td>
                <span className={x.dueLabel}>الموعد: </span>
                {gDate(m.due)}
                {lateDays(m) > 0 && <span className={x.late}>متأخرة {daysAfter(lateDays(m))}</span>}
              </td>
              <td>
                <p className={x[statusMeta[m.status].tone]}>{statusMeta[m.status].label}</p>
                {m === active && <StageActions key={`${contract.id}-${m.id}-${m.status}`} contract={contract} m={m} ask={ask} update={update} notify={notify} />}
                {m !== active && m.status === 'pending' && <p className={x.small}>تبدأ بعد تحرير المرحلة السابقة.</p>}
              </td>
              <td className={x.stub} data-released={m.status === 'released'}>
                <b className={x.price}>{money(m.amount)}</b>
                <span>{stubText[m.status]}</span>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><th scope="row" colSpan={3}>قيمة العقد قبل الضريبة</th><td>{money(total)}</td></tr>
          <tr><th scope="row" colSpan={3}>محجوز شامل الضريبة</th><td>{money(withVat(held))}</td></tr>
          <tr><th scope="row" colSpan={3}>صُرف شامل الضريبة</th><td>{money(withVat(released))}</td></tr>
        </tfoot>
      </table>
    </div>
  );
}

/* ───────── المستقل ───────── */
function Profile({ f, nav, hire }: { f: Freelancer; nav: Nav; hire: (category: CategoryId) => void }) {
  const own = services.filter((v) => v.by === f.id);
  return (
    <div className={x.wrap}>
      <h1>{f.name}</h1>
      <p className={x.meta}>
        <span>{f.headline}</span>
        {f.city && <span>{f.city}</span>}
        <Rating value={f.rating} />
        <span>أعمال منجزة: <span className={x.num}>{f.jobs}</span></span>
        <span>التسليم في الموعد: {f.onTime === undefined ? 'لا بيانات' : <span className={x.num}>{f.onTime}%</span>}</span>
      </p>
      <p>{f.bio}</p>
      <p className={x.small}>المهارات: {f.skills.join('، ')}</p>
      <button type="button" className={x.primary} onClick={() => hire(f.category)}>مشروع جديد في {categoryName(f.category)}</button>
      <h2>الخدمات</h2>
      {own.length ? (
        <ul className={x.rows}>
          {own.map((v) => <ServiceRow key={v.id} v={v} nav={nav} />)}
        </ul>
      ) : (
        <p className={x.muted}>لا توجد خدمات جاهزة حالياً.</p>
      )}
      <h2>أعمال سابقة</h2>
      <ul className={x.works}>
        {f.portfolio.map((p) => (
          <li key={p.title}>
            <b>{p.title}</b>
            <span>{p.client}. {p.deliverables}. المدة {daysLabel(p.days)}.</span>
          </li>
        ))}
      </ul>
      <h2>آراء العملاء</h2>
      <Reviews items={f.reviews} />
      <h2>مستقلون آخرون</h2>
      <nav className={x.others} aria-label="مستقلون آخرون">
        {freelancers.filter((o) => o.id !== f.id).map((o) => (
          <Link key={o.id} to={nav.href('freelancer', o.id)} go={() => nav.go('freelancer', o.id)}>{o.name}</Link>
        ))}
      </nav>
    </div>
  );
}

/* ───────── الجذر ───────── */
const titles: Record<Page, string> = { explore: 'استكشف الخدمات', service: 'تفاصيل الخدمة', post: 'مشروع جديد', proposals: 'العروض', workspace: 'مساحة العمل', freelancer: 'ملف المستقل' };

export default function Mahara() {
  const { page, param, go, href } = useRoute('mahara', pages, pages[0]);
  const nav: Nav = { go, href };
  const [projects, setProjects] = usePersisted<Project[]>('mahara:projects-v2', seedProjects);
  const [contracts, setContracts] = usePersisted<Contract[]>('mahara:contracts-v2', seedContracts);
  const [draft, setDraft] = usePersisted<Draft>('mahara:draft', emptyDraft);
  const [toast, notify] = useToast();
  const [confirm, setConfirm] = useState<Parameters<Ask>[0] | null>(null);
  const [pending, run] = usePending();
  useTitle(`${titles[page]} | مهارة`);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  /** Applies a destructive change and offers one undo that puts back only what was removed. */
  const removeWithUndo = (text: string, change: () => void, restore: () => void) => {
    change();
    setUndo({ text, restore: () => { restore(); setUndo(null); } });
  };
  const putBack = <T,>(list: T[], item: T, at: number) => [...list.slice(0, at), item, ...list.slice(at)];
  useStartBlank(() => {
    setProjects((l) => l.filter((p) => !p.sample));
    setContracts((l) => l.filter((c) => !c.sample));
    setConfirm(null);
    setUndo(null);
    // drop a route param that may point at a removed record
    if (page === 'proposals' || page === 'workspace') go(page);
  });
  const removeProject = (p: Project) => {
    const at = projects.indexOf(p);
    removeWithUndo(
      'حُذف المشروع',
      () => {
        setProjects((l) => l.filter((i) => i.id !== p.id));
        go('proposals');
      },
      () => setProjects((l) => putBack(l, p, at)),
    );
  };
  const cancelContract = (c: Contract) => {
    const at = contracts.indexOf(c);
    const linked = projects.find((p) => p.contractId === c.id);
    removeWithUndo(
      'أُلغي العقد',
      () => {
        setContracts((l) => l.filter((i) => i.id !== c.id));
        setProjects((l) => l.map((p) => (p.contractId === c.id ? { ...p, accepted: undefined, contractId: undefined } : p)));
        go('workspace');
      },
      () => {
        setContracts((l) => putBack(l, c, at));
        if (linked) setProjects((l) => l.map((p) => (p.id === linked.id ? { ...p, accepted: linked.accepted, contractId: c.id } : p)));
      },
    );
  };
  const addOffer = (pid: string, o: Offer) => setProjects((l) => l.map((p) => (p.id === pid ? { ...p, offers: [...p.offers, o] } : p)));

  const openContract = (c: Contract, text: string) => {
    setContracts((l) => [c, ...l]);
    notify(text);
    go('workspace', c.id);
  };
  const accept = (p: Project, o: Offer) => {
    const c: Contract = { id: `c-${uid()}`, ref: p.ref, sample: p.sample, title: p.title, by: o.by, vendor: o.name, created: todayIso(), revisions: o.revisions, scope: o.note, milestones: makeMilestones(o.price, o.days, o.steps) };
    setProjects((l) => l.map((i) => (i.id === p.id ? { ...i, accepted: o.id, contractId: c.id } : i)));
    openContract(c, 'قُبل العرض. موّل المرحلة الأولى');
  };
  const update: Update = (cid, mid, patch) =>
    setContracts((l) => l.map((c) => (c.id === cid ? { ...c, milestones: c.milestones.map((m) => (m.id === mid ? { ...m, ...patch } : m)) } : c)));
  const hire = (category: CategoryId) => {
    setDraft((d) => ({ ...d, category }));
    go('post');
  };

  const waiting = projects.filter((p) => !p.accepted).length;
  const links: { id: Page; label: string; count?: number }[] = [
    { id: 'explore', label: 'استكشف' },
    { id: 'post', label: 'مشروع جديد' },
    { id: 'proposals', label: 'العروض', count: waiting },
    { id: 'workspace', label: 'مساحة العمل' },
  ];

  const service = param ? services.find((v) => v.id === param) : services[0];
  const freelancer = param ? person(param) : freelancers[0];

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <div className={x.wrap}>
          <Link to={href('explore')} go={() => go('explore')} className={x.logo}>
            مهارة
          </Link>
          <nav aria-label="أقسام الموقع">
            {links.map((l) => (
              <Link key={l.id} to={href(l.id)} go={() => go(l.id)} current={page === l.id}>
                {l.label}
                {!!l.count && <span className={x.num}><span className={x.srOnly}>مشاريع تنتظر قرارك: </span>({l.count})</span>}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main key={`${page}/${param}`}>
        {page === 'explore' && <Explore nav={nav} />}
        {page === 'service' && (service ? <ServiceView key={service.id} service={service} nav={nav} ask={setConfirm} order={(c) => openContract(c, 'أُنشئ الطلب')} /> : <Missing title="هذه الخدمة غير موجودة" nav={nav} to="explore" label="العودة إلى الخدمات" />)}
        {page === 'post' && <Post draft={draft} setDraft={setDraft} publish={(p) => { setProjects((l) => [p, ...l]); notify('نُشر المشروع'); go('proposals', p.id); }} />}
        {page === 'proposals' && <Proposals projects={projects} param={param} nav={nav} ask={setConfirm} accept={accept} addOffer={addOffer} remove={removeProject} notify={notify} />}
        {page === 'workspace' && <Workspace contracts={contracts} param={param} nav={nav} ask={setConfirm} update={update} notify={notify} cancel={cancelContract} />}
        {page === 'freelancer' && (freelancer ? <Profile key={freelancer.id} f={freelancer} nav={nav} hire={hire} /> : <Missing title="لم نجد هذا المستقل" nav={nav} to="explore" label="العودة إلى الخدمات" />)}
      </main>

      <footer className={x.footer}>لا تُسحب أي مبالغ. بياناتك تبقى في متصفحك.</footer>
      {undo && (
        <div className={x.undo} role="status">
          <span>{undo.text}</span>
          <button type="button" onClick={undo.restore}>تراجع</button>
          <button type="button" onClick={() => setUndo(null)}>إخفاء</button>
        </div>
      )}

      {confirm && (
        <Dialog title={confirm.title} onClose={() => !pending && setConfirm(null)}>
          {confirm.body}
          <div className={x.actions}>
            <button type="button" className={x.primary} disabled={pending} onClick={() => run(() => { setConfirm(null); confirm.action(); })}>
              {pending ? 'جارٍ التنفيذ' : confirm.label}
            </button>
            <button type="button" className={x.btn} disabled={pending} onClick={() => setConfirm(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
