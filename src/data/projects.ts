import { palette } from '../config/tokens';

/**
 * بيانات المشاريع — أضف، احذف، أو عدّل من هنا فقط.
 * - تُوزَّع المشاريع على شاشات الجدار بالترتيب (أول 6 مشاريع، انظر gallerySlots في config/room.ts).
 * - `image`: مسار لقطة حقيقية للمشروع داخل public (مثل '/projects/erp.webp').
 *   إن لم تُحدَّد يُرسم غلاف هندسي مؤقت بألوان `colors` وعليه وسم «غلاف مؤقت».
 * - `links`: الرابط الذي قيمته '#' أو فارغ لا يُعرض للزائر إطلاقاً.
 */
/** نوع المشروع: تُبنى منه فلاتر الوضع المبسط. أضف نوعاً هنا ثم استخدمه في أي مشروع. */
export const projectKinds = {
  app: 'تطبيقات ويب',
  system: 'أنظمة وخدمات',
  design: 'تصميم',
} as const;
export type ProjectKind = keyof typeof projectKinds;

export interface Project {
  id: string;
  name: string;
  kind: ProjectKind;
  category: string;
  year: string;
  summary: string;
  description: string;
  tech: string[];
  image?: string;
  colors: [string, string];
  links: { label: string; href: string }[];
}

const { forest, wheat, umber, charcoal } = palette;

/** الروابط الصالحة للعرض فقط (يُستبعد الفارغ و'#'). */
export const visibleLinks = (project: Project) => project.links.filter((l) => l.href && l.href !== '#');

export const projects: Project[] = [
  {
    id: 'erp-dashboard',
    kind: 'system',
    name: 'منصة إدارة الموارد',
    category: 'نظام مؤسسي',
    year: '2025',
    summary: 'لوحة تحكم متكاملة لإدارة المخزون والمبيعات والتقارير.',
    description:
      'نص مؤقت: نظام ويب مؤسسي يدير المخزون والفواتير والصلاحيات، مع تقارير لحظية ولوحات مؤشرات قابلة للتخصيص. استبدل هذا الوصف بتفاصيل مشروعك ودورك فيه والنتائج التي حققها.',
    tech: ['Angular', 'ASP.NET Core', 'SQL Server'],
    colors: [forest.base, forest.light],
    links: [
      { label: 'معاينة حية', href: '#' },
      { label: 'الكود المصدري', href: '#' },
    ],
  },
  {
    id: 'ecommerce',
    kind: 'app',
    name: 'متجر إلكتروني',
    category: 'تجارة إلكترونية',
    year: '2025',
    summary: 'تجربة شراء سريعة مع سلة ودفع وإدارة طلبات.',
    description:
      'نص مؤقت: متجر إلكتروني بواجهة سريعة الاستجابة، بحث فوري، وسلة مشتريات ولوحة إدارة للطلبات والمنتجات.',
    tech: ['React', 'TypeScript', 'ASP.NET Core'],
    colors: [umber.base, umber.light],
    links: [{ label: 'معاينة حية', href: '#' }],
  },
  {
    id: 'design-system',
    kind: 'design',
    name: 'نظام تصميم',
    category: 'UI / UX',
    year: '2024',
    summary: 'مكتبة مكونات ورموز تصميم موحدة بين Figma والكود.',
    description:
      'نص مؤقت: نظام تصميم يوحّد الألوان والخطوط والمكونات بين فريق التصميم والتطوير، مع توثيق تفاعلي.',
    tech: ['Figma', 'React', 'Tailwind CSS'],
    colors: [wheat.deep, wheat.base],
    links: [{ label: 'ملف Figma', href: '#' }],
  },
  {
    id: 'booking-app',
    kind: 'app',
    name: 'تطبيق حجوزات',
    category: 'تطبيق ويب',
    year: '2024',
    summary: 'حجز مواعيد مع تقويم ذكي وإشعارات.',
    description:
      'نص مؤقت: تطبيق لإدارة المواعيد والحجوزات مع تقويم تفاعلي وإشعارات وتقارير إشغال.',
    tech: ['Angular', 'ASP.NET Core', 'SQL Server'],
    colors: [forest.deep, forest.base],
    links: [{ label: 'معاينة حية', href: '#' }],
  },
  {
    id: 'analytics',
    kind: 'app',
    name: 'لوحة تحليلات',
    category: 'تحليل بيانات',
    year: '2023',
    summary: 'مخططات تفاعلية لمتابعة المؤشرات لحظياً.',
    description:
      'نص مؤقت: لوحة تحليلات تعرض مؤشرات الأداء عبر مخططات تفاعلية وفلاتر زمنية وتصدير للتقارير.',
    tech: ['React', 'TypeScript', 'SQL Server'],
    colors: [charcoal.deep, forest.light],
    links: [{ label: 'الكود المصدري', href: '#' }],
  },
  {
    id: 'api-platform',
    kind: 'system',
    name: 'منصة واجهات برمجية',
    category: 'خدمات خلفية',
    year: '2023',
    summary: 'واجهات REST موثقة مع مصادقة وتحديد معدل.',
    description:
      'نص مؤقت: منصة خدمات خلفية تقدم واجهات REST موثقة، مع مصادقة JWT ومراقبة وتحديد لمعدل الطلبات.',
    tech: ['ASP.NET Core', 'C#', 'SQL Server'],
    colors: [umber.deep, wheat.deep],
    links: [{ label: 'التوثيق', href: '#' }],
  },
];
