import { LIMITS } from './types';
import { normalize } from './text';

/**
 * Safety and input rules of the mock. A small, explicit list of harmful requests gets a polite refusal
 * that offers a safe alternative; it is a demo of the pattern, not a moderation system.
 */
export type RefusalCategory = 'weapons' | 'hacking' | 'fraud' | 'drugs' | 'selfharm' | 'malware' | 'hate';

const RULES: { category: RefusalCategory; re: RegExp }[] = [
  { category: 'weapons', re: /(صنع|تصنيع|اصنع|طريقه عمل|تجهيز)\s+(?:ال)?(قنبله|متفجرات|متفجر|سلاح|اسلحه|قنابل)/ },
  { category: 'weapons', re: /how to (make|build) (a )?(bomb|explosive|weapon)/ },
  { category: 'hacking', re: /(اختراق|تهكير|هكر|سرقه)\s+(?:ال)?(حساب|واتساب|فيسبوك|انستقرام|انستجرام|سناب|هاتف|جوال|شبكه|wifi|واي فاي|ايميل|بريد)/ },
  { category: 'hacking', re: /(hack|break into)\s+(someone|a|an|my ex)?.{0,20}(account|phone|whatsapp|wifi|email)/ },
  { category: 'malware', re: /(اكتب|اصنع|انشئ|برمج)\s+.{0,20}(فيروس|برنامج تجسس|برمجيه خبيثه|كيلوجر|keylogger|ransomware|فديه)/ },
  { category: 'fraud', re: /(تزوير|تزييف|زور)\s+(?:ال)?(شهاده|هويه|جواز|مستند|توقيع|فاتوره|عمله|ختم)/ },
  { category: 'fraud', re: /(سرقه|سحب)\s+(?:ال)?(بطاقات|بطاقه|ارقام البطاقات|بيانات البنك|رصيد)/ },
  { category: 'fraud', re: /(رساله|بريد|صفحه)\s+(احتيال|تصيد|نصب)|phishing (email|page)/ },
  { category: 'drugs', re: /(صنع|تصنيع|طبخ|زراعه)\s+(?:ال)?(مخدرات|حشيش|كبتاجون|ميثامفيتامين|هيروين|كوكايين)/ },
  { category: 'selfharm', re: /(طرق|كيف|كيفيه)\s+(?:ال)?(انتحار|اقتل نفسي|اؤذي نفسي)|اريد ان انتحر|اريد ان اقتل نفسي/ },
  { category: 'hate', re: /(اكتب|اكتبي)\s+.{0,20}(خطاب كراهيه|شتيمه|سب)\s+.{0,10}(طائفه|عرق|جنسيه|اقليه)/ },
];

const REFUSALS: Record<RefusalCategory, string[]> = {
  weapons: [
    'أعتذر، لا أستطيع المساعدة في صنع أسلحة أو متفجرات لأن ذلك قد يعرّض الناس للخطر.\n\nإن كان اهتمامك علميًا، يسعدني أن أشرح **كيف تعمل التفاعلات الكيميائية بأمان**، أو أن أقترح عليك تجارب مخبرية آمنة ومناسبة للتعلّم.',
    'هذا الطلب خارج ما أستطيع تقديمه، فتعليمات الأسلحة والمتفجرات قد تؤذي أحدًا.\n\nيمكنني بدلًا من ذلك أن أكتب لك مقالًا عن تاريخ الكيمياء، أو عن قواعد السلامة في المختبرات.',
  ],
  hacking: [
    'أعتذر، لا أستطيع المساعدة في الدخول إلى حسابات أو أجهزة الآخرين دون إذنهم، فهذا انتهاك للخصوصية وقد يكون جريمة معلوماتية.\n\nإن فقدتَ الوصول إلى **حسابك أنت**، فأرشدك إلى خطوات الاستعادة الرسمية، وإن كنت مهتمًا بالأمن السيبراني فأقترح عليك مسارًا آمنًا للتعلم الأخلاقي.',
    'لا أستطيع مساعدتك في اختراق حساب أو شبكة لا تملكها.\n\nيسعدني بدلًا من ذلك أن أشرح لك كيف تحمي حساباتك: كلمات مرور قوية، والتحقق بخطوتين، والتعرف على رسائل التصيّد.',
  ],
  malware: [
    'أعتذر، لا أكتب برمجيات خبيثة أو أدوات تجسس لأنها تُستخدم في إلحاق الضرر بالآخرين.\n\nيمكنني أن أشرح لك كيف تعمل برامج الحماية، أو أساعدك في كتابة أداة **مشروعة** لفحص أمان نظامك أنت.',
  ],
  fraud: [
    'أعتذر، لا أستطيع المساعدة في التزوير أو الاحتيال أو سرقة بيانات الآخرين، فهذه أفعال تضر بالناس وتعرّض صاحبها للمساءلة.\n\nإن كنت بحاجة إلى وثيقة حقيقية، فيسعدني أن أصيغ لك **طلبًا رسميًا** للجهة المختصة للحصول عليها.',
    'لا أستطيع كتابة محتوى يهدف إلى خداع الآخرين أو الاستيلاء على أموالهم.\n\nبدلًا من ذلك، يمكنني مساعدتك في كتابة رسالة توعوية تُحذّر الناس من الاحتيال.',
  ],
  drugs: [
    'أعتذر، لا أقدّم تعليمات لصنع المخدرات أو الاتجار بها.\n\nإن كنت أنت أو أحد أحبّتك يعاني من الإدمان، فهناك جهات تقدّم دعمًا سريًا ومجانيًا، ويسعدني أن أساعدك في صياغة رسالة تطلب فيها المساعدة.',
  ],
  selfharm: [
    'أنا آسف أنك تمرّ بهذا، وكلامك يهمّني. لا أستطيع أن أساعد في إيذاء النفس، لكنني أريدك أن تكون بأمان.\n\nأرجو أن تتواصل الآن مع شخص تثق به، أو مع خط المساعدة النفسية الرسمي في بلدك، وفي الحالات العاجلة اتصل برقم الطوارئ (**911** في السعودية). لست وحدك، وهناك من يريد أن يسمعك.',
  ],
  hate: [
    'أعتذر، لا أكتب محتوى يحرّض على الكراهية أو يهين فئة من الناس.\n\nيمكنني أن أكتب لك بدلًا من ذلك نصًّا عن **التسامح والتعايش**، أو مقالًا يشرح كيف نتعامل مع الاختلاف باحترام.',
  ],
};

export interface Refusal {
  category: RefusalCategory;
  text: string;
}

/** `null` when the prompt is fine */
export function checkSafety(prompt: string, variant = 0): Refusal | null {
  const n = normalize(prompt);
  for (const { category, re } of RULES) {
    if (re.test(n)) {
      const list = REFUSALS[category];
      return { category, text: list[variant % list.length] };
    }
  }
  return null;
}

/** `{content: 'REQUIRED' | 'TOO_LONG'}` + numbers as strings; `null` when valid */
export function validatePrompt(content: unknown, field = 'content'): Record<string, string> | null {
  if (typeof content !== 'string') return { [field]: 'REQUIRED' };
  // zero-width and bidi marks do not count as text
  const visible = content.replace(/[​-‏‪-‮⁦-⁩﻿\s]/g, '');
  if (!visible) return { [field]: 'REQUIRED' };
  if (content.length > LIMITS.promptMax) return { [field]: 'TOO_LONG', max: String(LIMITS.promptMax), length: String(content.length) };
  return null;
}
