import { projects } from './projects';
import { categoryLabels, skills } from './skills';

/** البيانات الشخصية — تُعدَّل من هذا الملف فقط. الأرقام تُحسب من ملفي المشاريع والمهارات. */
export const profile = {
  name: 'عبدالهادي المحمد',
  monogram: 'ع',
  role: 'مطور واجهات أمامية ومصمم UI/UX',
  roleLatin: 'Front-end Developer & UI/UX Designer',
  location: 'سوريا',
  tagline: 'أصمم منتجات رقمية واضحة وسهلة الاستخدام، وأعرف كيف تُبنى.',
  bio: 'مطور واجهات أمامية ومصمم UI/UX. أصمم تجارب الاستخدام في Figma ثم أبنيها بنفسي بـReact وTypeScript، فيصل التصميم إلى المتصفح كما رُسم: متجاوباً وسريعاً وسهل الوصول.',
  stats: [
    { value: String(skills.length), label: 'تقنية أساسية' },
    { value: String(projects.length), label: 'مشروعاً في المعرض' },
    { value: String(Object.keys(categoryLabels).length), label: 'مجالات عمل' },
  ],
  available: 'متاح لمشاريع جديدة',
} as const;

export interface ContactLink {
  id: string;
  label: string;
  value: string;
  href: string;
}

export const contactLinks: ContactLink[] = [
  { id: 'email', label: 'البريد الإلكتروني', value: 'aboshkar38@gmail.com', href: 'mailto:aboshkar38@gmail.com' },
  { id: 'whatsapp', label: 'واتساب', value: '+963 996 710 002', href: 'https://wa.me/963996710002' },
  { id: 'telegram', label: 'تيليغرام', value: '@Abood_352', href: 'https://t.me/Abood_352' },
  { id: 'instagram', label: 'إنستغرام', value: 'engineer_352', href: 'https://www.instagram.com/engineer_352' },
];
