import { projects } from './projects';
import { categoryLabels, skills } from './skills';

/** البيانات الشخصية — تُعدَّل من هذا الملف فقط. الأرقام تُحسب من ملفي المشاريع والمهارات. */
export const profile = {
  name: 'عبدالهادي المحمد',
  monogram: 'ع',
  role: 'مهندس ومصمم برمجيات',
  roleLatin: 'Software Engineer & Designer',
  location: 'سوريا',
  tagline: 'أبني منتجات رقمية تجمع بين الهندسة المتينة والتصميم المدروس.',
  bio: 'مهندس برمجيات أعمل على الواجهات والأنظمة الخلفية معاً. أهتم بتحويل الأفكار إلى منتجات واضحة، سريعة، وسهلة الاستخدام، من أول مخطط في Figma حتى النشر.',
  stats: [
    { value: String(skills.length), label: 'تقنية أساسية' },
    { value: String(projects.length), label: 'مشاريع في المعرض' },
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
