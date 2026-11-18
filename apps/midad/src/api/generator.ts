import * as C from './compose';
import { themeOf } from './banks';
import { applyAction, applyDialect, seeded } from './tone';
import { inferOverrides, normalize, topicOf } from './text';
import type { ChatAction, GenSettings } from './types';

/**
 * The mock "model": a deterministic, template-driven Arabic writer. `generate` picks an intent from the
 * prompt (email, post, summary, code, comparison, list, greeting …) and composes markdown from banks.
 * Same prompt + settings + variant → same text; regenerate bumps the variant to rotate wording.
 */
export type Intent = 'followup' | 'translate' | 'summary' | 'email' | 'cover' | 'post' | 'product' | 'code-explain' | 'code' | 'compare' | 'list' | 'greeting' | 'identity' | 'thanks' | 'general';

const FOLLOWUPS: [RegExp, ChatAction][] = [
  [/^(?:اختصر|قصر|لخص|اقصر|اختصرها|قصرها)/, 'shorten'],
  [/^(?:اطل|وسع|زد|فصل|اشرح اكثر|وضح اكثر)/, 'expand'],
  [/^(?:ترجم|translate)/, 'translate'],
  [/^(?:اعد (?:ال)?صياغه|اعد كتابه|صغها|غير الصياغه|rephrase)/, 'rephrase'],
  [/^(?:اجعل(?:ها|ه)? رسمي|رسمي)/, 'formalize'],
  [/^(?:اجعل(?:ها|ه)? ودي|عامي|بسط)/, 'casual'],
  [/^(?:صحح|دقق)/, 'fix'],
  [/^(?:شكل|تشكيل)/, 'tashkeel'],
  [/^(?:اكمل|تابع|كمل)/, 'continue'],
];

export function detectIntent(prompt: string, hasPrevious = false): Intent {
  const n = normalize(prompt);
  if (hasPrevious && n.length <= 40) for (const [re] of FOLLOWUPS) if (re.test(n)) return 'followup';
  if (/^(?:ترجم|translate)|ترجم (?:هذا|لي|الى|إلى)/.test(n)) return 'translate';
  if (/(لخص|تلخيص|ملخص|اختصر لي|summari[sz]e)/.test(n)) return 'summary';
  if (/(اشرح (?:لي )?(?:هذا )?(?:ال)?كود|explain (?:this )?code)|```/.test(n) && /```|function|def |=>|const |print\(|console\./.test(prompt)) return 'code-explain';
  if (/(خطاب تقديم|رساله تقديم|cover letter)/.test(n)) return 'cover';
  if (/(بريد|ايميل|email|(?:^| )(?:رساله|خطاب)(?: |$))/.test(n)) return 'email';
  if (/(وصف (?:ل)?منتج|وصف (?:ال)?منتج|product description)/.test(n)) return 'product';
  if (/(منشور|تغريده|بوست|اعلان|انستقرام|انستجرام|post)/.test(n)) return 'post';
  if (/(كود|برنامج|دال[هة]|function|بايثون|python|جافاسكربت|javascript|برمج)/.test(n) && /(اكتب|اعطني|انشئ|ابني|اصنع|write|احسب|ارني|مثال)/.test(n)) return 'code';
  if (/(قارن|مقارنه|الفرق بين|جدول)/.test(n)) return 'compare';
  if (/(نصائح|افكار|خطوات|قائمه|اقتراحات)/.test(n)) return 'list';
  if (/(شكرا|مشكور|يعطيك العافيه)/.test(n) && n.length < 30) return 'thanks';
  if (/(من انت|ما اسمك|وش اسمك|شو اسمك|عرف بنفسك)/.test(n)) return 'identity';
  if (/^(?:مرحبا|اهلا|هلا|السلام عليكم|صباح الخير|مساء الخير|هاي|hi|hello)/.test(n) && n.length < 40) return 'greeting';
  return 'general';
}

/** the text to work on in a prompt like "لخّص: <text>" (everything after the first colon, else the whole rest) */
const payload = (prompt: string) => {
  const m = prompt.match(/[:：]\s*([\s\S]+)$/);
  if (m) return m[1].trim();
  const lines = prompt.split('\n');
  return lines.length > 1 ? lines.slice(1).join('\n').trim() : '';
};

export function generate(prompt: string, saved: GenSettings, variant = 0, previous?: string): string {
  const intent = detectIntent(prompt, !!previous);
  /* wording in the prompt ("رسالة رسمية", "باختصار", "بالسعودي") beats the saved settings; short follow-ups keep them */
  const s: GenSettings = intent === 'followup' ? saved : { ...saved, ...inferOverrides(prompt) };
  const r = seeded(`${prompt}|${s.tone}|${s.length}|${s.dialect}`, variant);
  const topic = topicOf(prompt);
  const th = themeOf(normalize(prompt));
  let md: string;
  switch (intent) {
    case 'followup': {
      const n = normalize(prompt);
      const action = FOLLOWUPS.find(([re]) => re.test(n))![1];
      md = applyAction(action, previous!, { variant, tone: s.tone }).text;
      break;
    }
    case 'translate': {
      const text = payload(prompt) || previous || '';
      md = text ? `${applyAction('translate', text).text}` : 'ألصق النص بعد كلمة «ترجم» وسأترجمه بين العربية والإنجليزية.';
      if (text) md += '\n\n> ترجمة تقريبية قائمة على قاموس عبارات داخل العرض التجريبي؛ الكلمات بين «» لم تُترجم.';
      break;
    }
    case 'summary':
      md = C.summarize(payload(prompt) || previous || '', s, r);
      break;
    case 'code-explain': {
      const fence = prompt.match(/```\w*\n?([\s\S]*?)```/);
      md = C.explainCode(fence ? fence[1] : payload(prompt), s);
      break;
    }
    case 'cover':
      md = C.coverLetter({ job: topic.replace(/^.*?(?:وظيفه|وظيفة|منصب)\s+/, ''), company: '' }, s, r);
      break;
    case 'email':
      md = C.email({ subject: topic }, s, r);
      break;
    case 'product':
      md = C.productDescription({ name: topic.replace(/^(?:وصف\s*)?(?:ل|لـ)?(?:ال)?منتج\s*(?:ل|لـ|عن)?\s*/, '').replace(/^ل(?=\S{4})/, '') || 'المنتج' }, s, r);
      break;
    case 'post':
      md = C.socialPost({ topic: topic.replace(/^(?:منشور|تغريدة|بوست|إعلان)\s*(?:عن|حول)?\s*/, '').replace(/^(?:ل|لـ)(?=\S{3})/, '').replace(/\s+(?:في|على|عبر)\s+(?:انستقرام|انستجرام|إنستغرام|تويتر|اكس)$/, '') || topic, platform: /انستقرام|انستجرام|instagram/.test(normalize(prompt)) ? 'instagram' : 'x' }, s, r);
      break;
    case 'code': {
      const lang = /بايثون|python/i.test(prompt) ? 'python' : 'javascript';
      md = C.writeCode(prompt, lang, s);
      break;
    }
    case 'compare': {
      const m = prompt.match(/بين\s+(.+?)\s+(?:و|and)\s*(.+?)[؟?.]?$/) ?? prompt.match(/(?:قارن)\s+(.+?)\s+(?:مع|و|ب)\s*(.+?)[؟?.]?$/);
      md = m ? C.comparison(m[1].trim(), m[2].trim(), s) : C.answer(topic, s, th, r);
      break;
    }
    case 'list': {
      const n = normalize(prompt);
      md = C.listOf(topic.replace(/^(?:نصائح|أفكار|افكار|خطوات|قائمة)\s*(?:عن|حول|ل|في)?\s*/, '') || topic, th, s, r, /خطوات/.test(n) ? 'steps' : /افكار|اقتراحات/.test(n) ? 'ideas' : 'tips');
      break;
    }
    case 'greeting':
      md = C.greetingReply(s, r);
      break;
    case 'identity':
      md = C.identityReply(s);
      break;
    case 'thanks':
      md = 'العفو! يسعدني أنني ساعدتك. إن احتجت أي تعديل على النص، قل لي فقط.';
      break;
    default:
      md = C.answer(topic, s, th, r);
  }
  return applyDialect(md, s.dialect);
}
