import * as C from './compose';
import { seeded } from './tone';
import { applyDialect } from './tone';
import type { GenSettings, Template, TemplateCategory, TemplateField } from './types';

/** The template library: typed fields + a composer each. The UI renders `fields`; the server runs `compose`. */
type Compose = (v: C.Vals, s: GenSettings, r: C.R) => string;
interface Def extends Template {
  compose: Compose;
}

const f = (key: string, ar: string, en: string, o: Partial<TemplateField> = {}): TemplateField => ({ key, type: 'text', label: { ar, en }, ...o });
const area = (key: string, ar: string, en: string, o: Partial<TemplateField> = {}) => f(key, ar, en, { type: 'textarea', max: 2000, ...o });
const t = (id: string, category: TemplateCategory, icon: string, ar: string, en: string, dAr: string, dEn: string, fields: TemplateField[], compose: Compose): Def => ({
  id,
  category,
  icon,
  name: { ar, en },
  description: { ar: dAr, en: dEn },
  fields,
  compose,
});

const DEFS: Def[] = [
  t('email-formal', 'email', 'mail', 'بريد رسمي', 'Formal email', 'رسالة رسمية مرتّبة بتحية وخاتمة مناسبتين', 'A tidy formal email with greeting and closing', [f('to', 'المرسَل إليه', 'Recipient', { placeholder: { ar: 'مثال: أ. محمد العتيبي', en: 'e.g. Mr. Alotaibi' } }), f('subject', 'الموضوع', 'Subject', { required: true }), area('purpose', 'الغرض من الرسالة', 'Purpose', { required: true }), area('details', 'تفاصيل إضافية', 'Details'), f('deadline', 'موعد الرد', 'Reply by'), f('sender', 'اسمك', 'Your name')], C.email),
  t('email-meeting', 'email', 'calendar', 'طلب اجتماع', 'Meeting request', 'بريد لطلب موعد اجتماع مع تفاصيل الوقت', 'An email asking for a meeting', [f('to', 'المرسَل إليه', 'Recipient'), f('topic', 'موضوع الاجتماع', 'Meeting topic', { required: true }), f('when', 'الوقت المقترح', 'Proposed time'), f('duration', 'المدة (دقيقة)', 'Duration (min)', { type: 'number' }), f('sender', 'اسمك', 'Your name')], C.meetingRequest),
  t('email-complaint', 'email', 'alert', 'شكوى أو متابعة', 'Complaint or follow-up', 'بريد مهذّب لتقديم شكوى أو متابعة طلب متأخر', 'A polite complaint or follow-up email', [f('to', 'الجهة', 'To'), f('issue', 'موضوع الشكوى', 'Issue', { required: true }), area('what', 'ما الذي حدث؟', 'What happened?', { required: true }), f('ask', 'ماذا تطلب؟', 'What do you ask?'), f('sender', 'اسمك', 'Your name')], C.complaint),
  t('post-social', 'marketing', 'megaphone', 'منشور تسويقي', 'Social post', 'منشور جاهز لمنصّات التواصل مع وسوم ودعوة لاتخاذ إجراء', 'A ready social post with hashtags and CTA', [f('topic', 'الموضوع أو المنتج', 'Topic or product', { required: true }), { key: 'platform', type: 'select', label: { ar: 'المنصة', en: 'Platform' }, options: [{ value: 'x', label: { ar: 'إكس (قصير)', en: 'X (short)' } }, { value: 'instagram', label: { ar: 'إنستغرام (أطول)', en: 'Instagram (longer)' } }], default: 'x' }, f('goal', 'الدعوة لاتخاذ إجراء', 'Call to action'), f('tags', 'وسوم', 'Hashtags')], C.socialPost),
  t('product-desc', 'marketing', 'tag', 'وصف منتج', 'Product description', 'وصف جذّاب للمنتج مع المزايا والضمان', 'An appealing product description', [f('name', 'اسم المنتج', 'Product name', { required: true }), f('audience', 'الفئة المستهدفة', 'Audience'), area('features', 'المزايا (افصل بفاصلة)', 'Features (comma separated)'), f('warranty', 'الضمان', 'Warranty')], C.productDescription),
  t('slogans', 'marketing', 'sparkle', 'أفكار شعارات', 'Slogan ideas', 'قائمة شعارات قصيرة لعلامتك', 'A list of short slogans', [f('brand', 'اسم العلامة', 'Brand', { required: true }), f('topic', 'ما الذي تقدّمه؟', 'What you offer')], C.slogans),
  t('academic-intro', 'academic', 'book', 'مقدمة أكاديمية', 'Academic introduction', 'فقرة افتتاحية لبحث أو ورقة علمية', 'An opening paragraph for a paper', [f('topic', 'موضوع البحث', 'Research topic', { required: true }), f('field', 'المجال', 'Field')], C.academicIntro),
  t('research-plan', 'academic', 'list', 'خطة بحث', 'Research outline', 'هيكل بحث مرتّب بمراحله وتفاصيل كل مرحلة', 'A structured research outline', [f('topic', 'موضوع البحث', 'Topic', { required: true }), f('method', 'المنهج', 'Method', { placeholder: { ar: 'وصفي تحليلي', en: 'Descriptive' } })], C.researchPlan),
  t('code-explain', 'code', 'code', 'شرح كود', 'Explain code', 'شرح مبسّط لما يفعله الكود سطرًا بسطر', 'A line-by-line explanation of code', [area('code', 'الكود', 'Code', { required: true, max: 3000 })], (v, s) => C.explainCode(v.code ?? '', s)),
  t('code-write', 'code', 'bolt', 'كتابة دالة', 'Write a function', 'دالة جاهزة مع شرح (عكس نص، فيبوناتشي، ترتيب…)', 'A ready function with notes', [f('task', 'ماذا تريد أن تفعل الدالة؟', 'What should it do?', { required: true, placeholder: { ar: 'عكس نص / جمع أرقام / فيبوناتشي', en: 'reverse text / sum / fibonacci' } }), { key: 'lang', type: 'select', label: { ar: 'اللغة', en: 'Language' }, options: [{ value: 'javascript', label: { ar: 'جافاسكربت', en: 'JavaScript' } }, { value: 'python', label: { ar: 'بايثون', en: 'Python' } }], default: 'javascript' }], (v, s) => C.writeCode(v.task ?? '', v.lang ?? 'javascript', s)),
  t('summary-text', 'summary', 'file', 'تلخيص نص', 'Summarise text', 'استخراج أهم الجمل من نصّ ألصقتَه', 'Pull the key sentences from pasted text', [area('text', 'النص', 'Text', { required: true, max: 4000 })], (v, s, r) => C.summarize(v.text ?? '', s, r)),
  t('meeting-minutes', 'summary', 'clipboard', 'محضر اجتماع', 'Meeting minutes', 'تحويل ملاحظاتك إلى محضر بنقاط ومهام', 'Turn notes into minutes with action items', [f('title', 'عنوان الاجتماع', 'Title'), f('date', 'التاريخ', 'Date'), area('notes', 'ملاحظاتك', 'Your notes', { required: true })], (v, s) => C.minutes(v, s)),
  t('bio-short', 'bio', 'user', 'نبذة تعريفية', 'Professional bio', 'نبذة قصيرة عنك لملفك على لينكدإن أو موقعك', 'A short bio for LinkedIn or your site', [f('name', 'الاسم', 'Name', { required: true }), f('job', 'المسمى', 'Job title', { required: true }), f('years', 'سنوات الخبرة', 'Years', { type: 'number' }), area('skills', 'المهارات', 'Skills'), f('contact', 'التواصل', 'Contact')], C.bio),
  t('cv', 'bio', 'file', 'سيرة ذاتية مختصرة', 'Short CV', 'سيرة ذاتية بعناوين واضحة', 'A CV with clear headings', [f('name', 'الاسم', 'Name', { required: true }), f('job', 'المسمى', 'Job title', { required: true }), f('years', 'سنوات الخبرة', 'Years', { type: 'number' }), area('experience', 'الخبرات (سطر لكل خبرة)', 'Experience (one per line)'), area('skills', 'المهارات', 'Skills'), f('contact', 'التواصل', 'Contact')], (v, s) => C.cv(v, s)),
  t('cover-letter', 'letter', 'mail', 'خطاب تقديم وظيفي', 'Cover letter', 'خطاب تقديم يبرز مهاراتك للوظيفة', 'A cover letter highlighting your skills', [f('job', 'الوظيفة', 'Job', { required: true }), f('company', 'الشركة', 'Company'), f('years', 'سنوات الخبرة', 'Years', { type: 'number' }), area('skills', 'المهارات', 'Skills'), f('name', 'اسمك', 'Your name')], C.coverLetter),
  t('resignation', 'letter', 'door', 'خطاب استقالة', 'Resignation letter', 'خطاب استقالة محترم ومختصر', 'A respectful resignation letter', [f('to', 'إلى', 'To'), f('job', 'منصبك', 'Your role'), f('company', 'الجهة', 'Company'), f('lastDay', 'آخر يوم عمل', 'Last day'), f('reason', 'السبب (اختياري)', 'Reason (optional)'), f('name', 'اسمك', 'Your name')], (v, s) => C.resignation(v, s)),
  t('thanks', 'letter', 'heart', 'خطاب شكر', 'Thank-you note', 'رسالة امتنان صادقة', 'A sincere thank-you note', [f('to', 'إلى', 'To'), f('reason', 'على ماذا تشكره؟', 'Thank them for', { required: true }), area('detail', 'تفصيل', 'Detail'), f('sender', 'اسمك', 'Your name')], C.thanks),
];

export const TEMPLATES: Template[] = DEFS.map(({ compose: _c, ...rest }) => (void _c, rest));
export const getTemplate = (id: string) => DEFS.find((d) => d.id === id);

/** `null` fields missing → `{key: 'REQUIRED'}`; too long → `TOO_LONG` */
export function validateFields(tpl: Template, values: Record<string, unknown>): Record<string, string> | null {
  const bad: Record<string, string> = {};
  for (const fd of tpl.fields) {
    const v = typeof values[fd.key] === 'string' ? (values[fd.key] as string) : values[fd.key] == null ? '' : String(values[fd.key]);
    if (fd.required && !v.trim()) bad[fd.key] = 'REQUIRED';
    else if (v.length > (fd.max ?? 300)) bad[fd.key] = 'TOO_LONG';
    else if (fd.type === 'select' && v && !fd.options?.some((o) => o.value === v)) bad[fd.key] = 'INVALID';
  }
  return Object.keys(bad).length ? bad : null;
}

/** the visible "prompt" a template run stores as the user's message */
export function promptOf(tpl: Template, values: Record<string, string>): string {
  const lines = tpl.fields.filter((fd) => values[fd.key]?.trim()).map((fd) => `- ${fd.label.ar}: ${values[fd.key].trim()}`);
  return `${tpl.name.ar}\n${lines.join('\n')}`;
}

export function runTemplate(id: string, values: Record<string, string>, s: GenSettings, variant = 0): string {
  const d = DEFS.find((x) => x.id === id);
  if (!d) throw new Error('unknown template');
  const r = seeded(`${id}|${JSON.stringify(values)}|${s.tone}|${s.length}|${s.dialect}`, variant);
  return applyDialect(d.compose(values, s, r), s.dialect);
}
