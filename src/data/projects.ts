import { palette } from '../config/tokens';

/**
 * بيانات المشاريع — أضف، احذف، أو عدّل من هنا فقط.
 * - تُوزَّع المشاريع على شاشات الجدار بالترتيب (أول 6 مشاريع، انظر gallerySlots في config/room.ts).
 * - `image`: مسار لقطة حقيقية للمشروع داخل public (مثل '/projects/erp.webp').
 *   إن لم تُحدَّد يُرسم غلاف هندسي بألوان `colors`.
 * - المشاريع التصوّرية (دراسات تصميم لم تُنفَّذ لعميل) يُذكر ذلك في `category` ووصفها.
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
    id: 'portfolio-3d',
    kind: 'app',
    name: 'معرض أعمال ثلاثي الأبعاد',
    category: 'موقع شخصي',
    year: '2026',
    summary: 'هذا الموقع: قاعة دمشقية تتجول فيها الكاميرا مع التمرير.',
    description:
      'معرض أعمالي الشخصي بهوية بصرية سورية: قاعة ثلاثية الأبعاد بمسار كاميرا سينمائي، استوديو ومفروشات منمذجة في Blender، إضاءة تتبع مفتاحاً داخل المشهد، ووضع مبسط كامل للأجهزة الضعيفة.',
    tech: ['React', 'TypeScript', 'Three.js', 'Blender'],
    colors: [forest.base, forest.light],
    links: [{ label: 'معاينة حية', href: 'https://abdulhadi.review/' }],
  },
  {
    id: 'ecommerce',
    kind: 'app',
    name: 'متجر إلكتروني',
    category: 'مشروع تصوّري · تجارة إلكترونية',
    year: '2025',
    summary: 'دراسة تصميم لتجربة شراء سريعة: بحث، سلة، ودفع.',
    description:
      'مشروع تصوّري: واجهة متجر سريعة الاستجابة ببحث فوري وسلة مشتريات، مع تصور للوحة إدارة الطلبات والمنتجات.',
    tech: ['React', 'TypeScript', 'ASP.NET Core'],
    colors: [umber.base, umber.light],
    links: [],
  },
  {
    id: 'erp-dashboard',
    kind: 'system',
    name: 'منصة إدارة الموارد',
    category: 'مشروع تصوّري · نظام مؤسسي',
    year: '2025',
    summary: 'دراسة تصميم للوحة تحكم تدير المخزون والمبيعات والتقارير.',
    description:
      'مشروع تصوّري: نظام ويب مؤسسي للمخزون والفواتير والصلاحيات، مع لوحات مؤشرات قابلة للتخصيص وتقارير دورية.',
    tech: ['Angular', 'ASP.NET Core', 'SQL Server'],
    colors: [wheat.deep, wheat.base],
    links: [],
  },
  {
    id: 'booking-app',
    kind: 'app',
    name: 'تطبيق حجوزات',
    category: 'مشروع تصوّري · تطبيق ويب',
    year: '2024',
    summary: 'دراسة تصميم لحجز المواعيد بتقويم تفاعلي وإشعارات.',
    description:
      'مشروع تصوّري: إدارة المواعيد والحجوزات عبر تقويم تفاعلي، مع إشعارات للعملاء وتقارير إشغال.',
    tech: ['Angular', 'ASP.NET Core', 'SQL Server'],
    colors: [forest.deep, forest.base],
    links: [],
  },
  {
    id: 'design-system',
    kind: 'design',
    name: 'نظام تصميم',
    category: 'مشروع تصوّري · UI / UX',
    year: '2024',
    summary: 'مكتبة مكونات ورموز تصميم موحدة بين Figma والكود.',
    description:
      'مشروع تصوّري: نظام تصميم يوحّد الألوان والخطوط والمكونات بين التصميم والتطوير، على غرار رموز التصميم المستخدمة في هذا الموقع.',
    tech: ['Figma', 'React', 'Tailwind CSS'],
    colors: [charcoal.deep, forest.light],
    links: [],
  },
  {
    id: 'api-platform',
    kind: 'system',
    name: 'منصة واجهات برمجية',
    category: 'مشروع تصوّري · خدمات خلفية',
    year: '2023',
    summary: 'دراسة لبنية واجهات REST موثقة بمصادقة وتحديد معدل.',
    description:
      'مشروع تصوّري: خدمات خلفية تقدم واجهات REST موثقة، بمصادقة JWT ومراقبة وتحديد لمعدل الطلبات.',
    tech: ['ASP.NET Core', 'C#', 'SQL Server'],
    colors: [umber.deep, wheat.deep],
    links: [],
  },
];
