/**
 * بياناتك الشخصية — عدّل هذا الملف فقط.
 * الاسم وروابط التواصل حقيقية. النبذة والإحصاءات والشعار النصي ما زالت نصوصاً مؤقتة.
 */

/**
 * ما دامت القيمة true تظهر شارة «محتوى تجريبي» في الواجهة ليبقى واضحاً أن
 * البيانات ليست نهائية. اجعلها false بعد إدخال بياناتك الحقيقية.
 */
export const contentIsDraft = true;
export const profile = {
  name: 'عبدالهادي المحمد',
  monogram: 'ع',
  role: 'مهندس ومصمم برمجيات',
  roleLatin: 'Software Engineer & Designer',
  location: 'سوريا',
  tagline: 'أبني منتجات رقمية تجمع بين الهندسة المتينة والتصميم المدروس.',
  bio: 'مهندس برمجيات أعمل على الواجهات والأنظمة الخلفية معاً. أهتم بتحويل الأفكار إلى منتجات واضحة، سريعة، وسهلة الاستخدام، من أول مخطط في Figma حتى النشر.',
  stats: [
    { value: '5+', label: 'سنوات خبرة' },
    { value: '20+', label: 'مشروعاً منجزاً' },
    { value: '12', label: 'تقنية أساسية' },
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
