/**
 * بيانات المهارات — تُعرض كبلاطات على لوحة المهارات (6 أعمدة × صفّان).
 * `level` من 0 إلى 100. `mark` اختصار قصير يُنقش على البلاطة.
 */
export type SkillCategory = 'frontend' | 'ux' | 'design' | 'data';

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
  ux: 'تجربة المستخدم',
  design: 'تصميم',
  data: 'أدوات العمل',
};

export const skills: Skill[] = [
  { id: 'react', name: 'React', mark: 'Re', category: 'frontend', level: 90, note: 'واجهات تفاعلية ومكونات قابلة لإعادة الاستخدام.' },
  { id: 'typescript', name: 'TypeScript', mark: 'TS', category: 'frontend', level: 88, note: 'كود آمن الأنواع وسهل الصيانة.' },
  { id: 'angular', name: 'Angular', mark: 'Ng', category: 'frontend', level: 85, note: 'تطبيقات مؤسسية كبيرة ببنية منظمة.' },
  { id: 'css', name: 'CSS / Animation', mark: 'CSS', category: 'frontend', level: 88, note: 'تخطيطات متجاوبة وحركة ناعمة تدعم RTL.' },
  { id: 'tailwind', name: 'Tailwind CSS', mark: 'Tw', category: 'frontend', level: 88, note: 'بناء واجهات متناسقة بسرعة.' },
  { id: 'threejs', name: 'Three.js', mark: '3D', category: 'frontend', level: 70, note: 'مشاهد ثلاثية الأبعاد تفاعلية على الويب.' },
  { id: 'figma', name: 'Figma', mark: 'Fg', category: 'design', level: 88, note: 'تصميم الواجهات والنماذج التفاعلية.' },
  { id: 'designsystems', name: 'Design Systems', mark: 'DS', category: 'design', level: 84, note: 'مكونات وتوكنز موحّدة بين التصميم والكود.' },
  { id: 'research', name: 'UX Research', mark: 'UX', category: 'ux', level: 82, note: 'مقابلات واختبارات استخدام تقود القرار.' },
  { id: 'prototyping', name: 'Prototyping', mark: 'Pr', category: 'ux', level: 85, note: 'نماذج تفاعلية تُختبر قبل البناء.' },
  { id: 'a11y', name: 'Accessibility', mark: 'A11y', category: 'ux', level: 84, note: 'واجهات تعمل بلوحة المفاتيح وقارئ الشاشة.' },
  { id: 'git', name: 'Git', mark: 'Git', category: 'data', level: 85, note: 'إدارة النسخ والعمل ضمن فريق.' },
];
