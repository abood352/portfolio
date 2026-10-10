/**
 * بيانات المهارات — تُعرض كبلاطات على لوحة المهارات (6 أعمدة × صفّان).
 * `level` من 0 إلى 100. `mark` اختصار قصير يُنقش على البلاطة.
 */
export type SkillCategory = 'frontend' | 'backend' | 'design' | 'data';

export interface Skill {
  id: string;
  name: string;
  mark: string;
  category: SkillCategory;
  level: number;
  note: string;
}

export const categoryLabels: Record<SkillCategory, string> = {
  frontend: 'واجهات أمامية',
  backend: 'أنظمة خلفية',
  design: 'تصميم',
  data: 'بيانات وأدوات',
};

export const skills: Skill[] = [
  { id: 'react', name: 'React', mark: 'Re', category: 'frontend', level: 90, note: 'واجهات تفاعلية ومكونات قابلة لإعادة الاستخدام.' },
  { id: 'angular', name: 'Angular', mark: 'Ng', category: 'frontend', level: 85, note: 'تطبيقات مؤسسية كبيرة ببنية منظمة.' },
  { id: 'typescript', name: 'TypeScript', mark: 'TS', category: 'frontend', level: 88, note: 'كود آمن الأنواع وسهل الصيانة.' },
  { id: 'aspnet', name: 'ASP.NET Core', mark: '.NET', category: 'backend', level: 86, note: 'واجهات برمجية وخدمات خلفية عالية الأداء.' },
  { id: 'csharp', name: 'C#', mark: 'C#', category: 'backend', level: 86, note: 'منطق الأعمال والبنية النظيفة.' },
  { id: 'sqlserver', name: 'SQL Server', mark: 'SQL', category: 'data', level: 80, note: 'تصميم قواعد البيانات وتحسين الاستعلامات.' },
  { id: 'figma', name: 'Figma', mark: 'Fg', category: 'design', level: 84, note: 'تصميم الواجهات والنماذج التفاعلية.' },
  { id: 'uiux', name: 'UI / UX', mark: 'UX', category: 'design', level: 82, note: 'تجارب استخدام واضحة مبنية على البحث.' },
  { id: 'threejs', name: 'Three.js', mark: '3D', category: 'frontend', level: 70, note: 'مشاهد ثلاثية الأبعاد تفاعلية على الويب.' },
  { id: 'tailwind', name: 'Tailwind CSS', mark: 'Tw', category: 'frontend', level: 88, note: 'بناء واجهات متناسقة بسرعة.' },
  { id: 'rest', name: 'REST APIs', mark: 'API', category: 'backend', level: 85, note: 'تصميم وتوثيق واجهات برمجية واضحة.' },
  { id: 'git', name: 'Git', mark: 'Git', category: 'data', level: 85, note: 'إدارة النسخ والعمل ضمن فريق.' },
];
