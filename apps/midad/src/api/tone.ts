import { parseBlocks, toMarkdown, type Block } from './blocks';
import { hash32, isArabic, normalize, pick, sentences, stripDiacritics, words } from './text';
import { rng } from '@pf/core/db';
import type { ChatAction, Dialect } from './types';

/**
 * Deterministic text transforms: dialects, the quick actions on a message (shorten, expand, formalize,
 * casual, rephrase, translate, fix grammar, tashkeel, continue). Each takes markdown and returns markdown;
 * fenced and inline code is never touched. No model: dictionaries and rules, same input → same output.
 */

/* ───────── protecting code ───────── */

const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]+`)/g;
/** apply `fn` to the prose parts of a markdown string only */
export function mapProse(md: string, fn: (prose: string) => string): string {
  return md
    .split(CODE)
    .map((part, i) => (i % 2 ? part : fn(part)))
    .join('');
}

const AR = '\\u0621-\\u064A\\u064B-\\u065F';
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** one-pass whole-word replacement from a table (longest phrase first), so replacements never chain */
function replacer(table: Record<string, string>) {
  const keys = Object.keys(table).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![${AR}])(?:${keys.map(esc).join('|')})(?![${AR}])`, 'g');
  return (s: string, count?: { n: number }) =>
    s.replace(re, (m) => {
      if (count) count.n++;
      return table[m] ?? m;
    });
}

/* ───────── dialects ───────── */

const SAUDI: Record<string, string> = {
  'هل ترغب': 'تبغى',
  'لا يوجد': 'ما فيه',
  'يجب أن': 'لازم',
  'ينبغي أن': 'لازم',
  'الآن': 'الحين',
  'ماذا': 'وش',
  'لماذا': 'ليش',
  'جدًا': 'مرّة',
  'جداً': 'مرّة',
  'أريد': 'أبغى',
  'تريد': 'تبغى',
  'ترغب': 'تبغى',
  'أستطيع': 'أقدر',
  'يمكنك': 'تقدر',
  'يمكنني': 'أقدر',
  'سوف': 'راح',
  'فقط': 'بس',
  'لكن': 'بس',
  'أفضل': 'أحسن',
  'شيء': 'شي',
  'هناك': 'فيه',
  'أيضًا': 'بعد',
  'كثيرًا': 'واجد',
};
const SHAMI: Record<string, string> = {
  'هل ترغب': 'بدّك',
  'لا يوجد': 'ما في',
  'يجب أن': 'لازم',
  'ينبغي أن': 'لازم',
  'الآن': 'هلّق',
  'ماذا': 'شو',
  'لماذا': 'ليش',
  'جدًا': 'كتير',
  'جداً': 'كتير',
  'كثير': 'كتير',
  'كثيرًا': 'كتير',
  'أريد': 'بدّي',
  'تريد': 'بدّك',
  'ترغب': 'بدّك',
  'أستطيع': 'فيني',
  'يمكنك': 'فيك',
  'يمكنني': 'فيني',
  'سوف': 'رح',
  'هذا': 'هاد',
  'هذه': 'هاي',
  'فقط': 'بس',
  'لكن': 'بس',
  'أفضل': 'أحسن',
  'شيء': 'شي',
  'هناك': 'في',
  'أيضًا': 'كمان',
};
const toSaudi = replacer(SAUDI);
const toShami = replacer(SHAMI);

/** MSA → dialect (only the prose; the generator calls this on its finished text) */
export function applyDialect(md: string, dialect: Dialect): string {
  if (dialect === 'msa') return md;
  const f = dialect === 'saudi' ? toSaudi : toShami;
  return mapProse(md, f);
}

/** colloquial → MSA */
const COLLOQUIAL: Record<string, string> = {
  'ما فيه': 'لا يوجد',
  'ما في': 'لا يوجد',
  'عشان كذا': 'لذلك',
  'الحين': 'الآن',
  'هلّق': 'الآن',
  'هلق': 'الآن',
  'وش': 'ماذا',
  'شو': 'ماذا',
  'ليش': 'لماذا',
  'مرّة': 'جدًا',
  'كتير': 'كثير',
  'واجد': 'كثيرًا',
  'أبغى': 'أريد',
  'ابغى': 'أريد',
  'تبغى': 'تريد',
  'بدّي': 'أريد',
  'بدّك': 'تريد',
  'أقدر': 'أستطيع',
  'تقدر': 'يمكنك',
  'فيك': 'يمكنك',
  'فيني': 'يمكنني',
  'راح': 'سوف',
  'رح': 'سوف',
  'لازم': 'يجب أن',
  'بس': 'فقط',
  'أحسن': 'أفضل',
  'شي': 'شيء',
  'كمان': 'أيضًا',
  'هاد': 'هذا',
  'هاي': 'هذه',
  'عشان': 'لأجل',
  'أكيد': 'بالتأكيد',
  'طيب': 'حسنًا',
  'تمام': 'حسنًا',
  'خلّني': 'دعني',
  'خلني': 'دعني',
  'أهلًا': 'مرحبًا',
  'شكرًا': 'أشكرك',
  'هذي': 'هذه',
};
const toFormal = replacer(COLLOQUIAL);

const FORMAL_TO_CASUAL: Record<string, string> = {
  'بالتأكيد': 'أكيد',
  'حسنًا': 'طيب',
  'دعني': 'خلّني',
  'يرجى': 'لو سمحت',
  'لذلك': 'عشان كذا',
  'ولذلك': 'وعشان كذا',
  'ومع ذلك': 'وبرضه',
  'علاوة على ذلك': 'وبعد',
  'إليك': 'هذي',
  'نظرًا لأن': 'عشان',
  'من الضروري': 'لازم',
  'يُرجى': 'لو سمحت',
  'أشكرك': 'شكرًا لك',
};
const toCasualFormal = replacer(FORMAL_TO_CASUAL);

const EMOJI = /[\u{1F300}-\u{1FAFF}☀-➿]/gu;
const GREETING = /^(?:تحية|السلام|السيد|السادة|الأستاذ|الاستاذ|مرحب|حضرة)/;

export function formalize(md: string): string {
  let out = mapProse(md, (p) => toFormal(p).replace(EMOJI, '').replace(/ ?!{2,}/g, '!').replace(/\bيا (?=[ء-ي])/g, ''));
  if (!GREETING.test(out.trim()) && !/^#|^```/.test(out.trim())) out = `تحية طيبة،\n\n${out}`;
  return out;
}

export function casual(md: string): string {
  let out = mapProse(md, (p) => toSaudi(toCasualFormal(p)));
  out = out.replace(/^(?:تحية طيبة وبعد|تحية طيبة)[،,]?\s*\n*/, '');
  if (!/^(?:أبشر|يا هلا|هلا)/.test(out.trim()) && !/^#|^```/.test(out.trim())) out = `أبشر، ${out}`;
  return out;
}

/* ───────── rephrase ───────── */

/** [source, alternative…]: the variant picks which alternative to use */
const SYN: string[][] = [
  ['من الضروري', 'من المهم', 'ينبغي'],
  ['يمكنك', 'بإمكانك', 'في وسعك'],
  ['إليك', 'وفيما يلي', 'هذه هي'],
  ['أيضًا', 'كذلك', 'علاوة على ذلك'],
  ['لكن', 'غير أن', 'إلا أن'],
  ['لذلك', 'ولهذا السبب', 'ومن هنا'],
  ['بالتأكيد', 'بكل تأكيد', 'دون شك'],
  ['جدًا', 'للغاية', 'بدرجة كبيرة'],
  ['مفيد', 'نافع', 'ذو فائدة'],
  ['سهل', 'يسير', 'بسيط'],
  ['ابدأ', 'استهلّ', 'انطلق'],
  ['حدّد', 'عيّن', 'اختر'],
  ['قِس', 'قيّم', 'تابع'],
  ['مهم', 'جوهري', 'أساسي'],
  ['كثير', 'عديد', 'وفير'],
  ['أفضل', 'أنسب', 'أجدى'],
  ['تجنّب', 'ابتعد عن', 'احذر'],
  ['خطوة', 'مرحلة', 'خطوة'],
  ['هدف', 'غاية', 'مقصد'],
  ['مشكلة', 'تحدٍّ', 'عقبة'],
];

export function rephrase(md: string, variant = 0): { text: string; changes: number } {
  const count = { n: 0 };
  const table: Record<string, string> = {};
  for (const [src, ...alts] of SYN) table[src] = alts[variant % alts.length];
  const f = replacer(table);
  let text = mapProse(md, (p) => f(p, count));
  if (count.n === 0) text = mapProse(md, (p) => (p.trim() ? p.replace(/^(\s*)([^\n#|>*\-\d])/, '$1وبعبارة أخرى، $2') : p));
  return { text, changes: count.n };
}

/* ───────── shorten / expand / continue ───────── */

const closingQuestion = (b: Block) => b.type === 'p' && /[؟?]\s*$/.test(b.text);

export function shorten(md: string): string {
  const blocks = parseBlocks(md);
  const out: Block[] = [];
  blocks.forEach((b, i) => {
    switch (b.type) {
      case 'p': {
        if (closingQuestion(b) && i > 0 && i === blocks.length - 1) return;
        const ss = sentences(b.text);
        const keep = ss.length <= 1 ? 1 : Math.min(2, Math.ceil(ss.length / 2));
        out.push({ type: 'p', text: ss.slice(0, keep).join(' ') });
        break;
      }
      case 'ul':
      case 'ol':
        out.push({ ...b, items: b.items.slice(0, 3) });
        break;
      case 'table':
        out.push({ ...b, rows: b.rows.slice(0, 3) });
        break;
      default:
        out.push(b);
    }
  });
  return toMarkdown(out);
}

const ELABORATE = [
  'وللتوضيح أكثر: الفكرة لا تحتاج إلى تعقيد، فخطوة صغيرة تُنفَّذ بانتظام تتفوّق على خطة كبيرة تبقى حبرًا على ورق.',
  'ويمكن النظر إلى الأمر من زاوية عملية: ماذا ستفعل غدًا صباحًا لتطبّق ما سبق؟ اكتب الإجابة في سطر واحد وابدأ بها.',
  'وكثيرًا ما يغفل الناس عن عامل الزمن هنا؛ فالنتائج الحقيقية تظهر بعد التكرار لا بعد المحاولة الأولى.',
  'ومن المفيد كذلك أن تُشرك شخصًا تثق به في المراجعة، فالعين الثانية ترى ما لا تراه العين التي كتبت.',
  'ولا تنسَ أن تقيس الأثر بمؤشر واضح، فما لا يُقاس يصعب تحسينه.',
  'وتتضح الفائدة أكثر حين تقارن بين الوضع قبل التطبيق وبعده بأرقام بسيطة وملموسة.',
  'وفي الحالات التي يكثر فيها التردد، يكفي أن تبدأ بالأسهل؛ فالزخم الذي يتولّد من أول إنجاز يحمل بقية الطريق.',
  'كما أن توثيق ما تتعلمه أثناء التنفيذ يوفّر عليك الرجوع إلى نقطة الصفر في كل مرة.',
];
const CLOSERS: Record<string, string> = {
  formal: '**خلاصة القول:** الوضوح في الهدف والانتظام في التنفيذ هما أساس أي نتيجة يُعتدّ بها.',
  friendly: '**باختصار:** ابدأ صغيرًا، وكرّر، ولا تنتظر الظروف المثالية.',
  persuasive: '**الخلاصة:** القرار الذي تؤجّله اليوم هو الفرصة التي ستتمنى لو استثمرتها، فابدأ الآن.',
  simple: '**ببساطة:** خطوة صغيرة كل يوم تكفي.',
};

export function expand(md: string, tone = 'friendly'): string {
  const blocks = parseBlocks(md);
  const h = hash32(md);
  let used = 0;
  const out: Block[] = [];
  blocks.forEach((b, i) => {
    out.push(b);
    if (b.type === 'p' && words(b.text).length >= 8 && used < 3 && !closingQuestion(b)) {
      out.push({ type: 'p', text: ELABORATE[(h + i * 3) % ELABORATE.length] });
      used++;
    }
  });
  if (used === 0) out.push({ type: 'p', text: ELABORATE[h % ELABORATE.length] });
  out.push({ type: 'p', text: CLOSERS[tone] ?? CLOSERS.friendly });
  return toMarkdown(out);
}

export function continueText(md: string): string {
  const h = hash32(md);
  const more = [0, 1, 2].map((k) => ELABORATE[(h + k * 2) % ELABORATE.length]);
  return `${md.trimEnd()}\n\n${more.join(' ')}`;
}

/* ───────── fix grammar & punctuation ───────── */

const FIX: Record<string, string> = {
  'انشاء الله': 'إن شاء الله',
  'ان شاء الله': 'إن شاء الله',
  'انشاءالله': 'إن شاء الله',
  'لاكن': 'لكن',
  'هاذا': 'هذا',
  'هاذه': 'هذه',
  'هاذي': 'هذه',
  'ذالك': 'ذلك',
  'اذا': 'إذا',
  'الى': 'إلى',
  'انا': 'أنا',
  'انت': 'أنت',
  'انتم': 'أنتم',
  'اكثر': 'أكثر',
  'افضل': 'أفضل',
  'اول': 'أول',
  'الاول': 'الأول',
  'اخر': 'آخر',
  'الان': 'الآن',
  'مثلا': 'مثلًا',
  'جدا': 'جدًا',
  'دائما': 'دائمًا',
  'غالبا': 'غالبًا',
  'ايضا': 'أيضًا',
  'اولا': 'أولًا',
  'ثانيا': 'ثانيًا',
  'ثالثا': 'ثالثًا',
  'شكرا': 'شكرًا',
  'عفوا': 'عفوًا',
  'اصبح': 'أصبح',
  'احد': 'أحد',
  'احب': 'أحب',
  'اريد': 'أريد',
  'اعتقد': 'أعتقد',
  'اعرف': 'أعرف',
  'ارجو': 'أرجو',
  'ارسل': 'أرسل',
  'اتمنى': 'أتمنى',
  'امس': 'أمس',
  'انه': 'أنه',
  'انها': 'أنها',
  'لانه': 'لأنه',
  'لانها': 'لأنها',
  'لان': 'لأن',
  'الاهم': 'الأهم',
  'الاسباب': 'الأسباب',
  'الاعمال': 'الأعمال',
  'الاشخاص': 'الأشخاص',
  'استاذ': 'أستاذ',
  'ابدا': 'أبدًا',
  'فقط': 'فقط',
  'اللة': 'الله',
  'مسؤول': 'مسؤول',
  'مسئول': 'مسؤول',
  'التى': 'التي',
  'الذى': 'الذي',
  'علي': 'علي',
};
const fixer = replacer(FIX);

export function fixGrammar(md: string): { text: string; changes: number } {
  const count = { n: 0 };
  const bump = (re: RegExp, to: string | ((m: string, ...g: string[]) => string), s: string) =>
    s.replace(re, (...a) => {
      count.n++;
      return typeof to === 'function' ? to(...(a as [string, ...string[]])) : to;
    });
  const text = mapProse(md, (p) => {
    let s = fixer(p, count);
    s = bump(new RegExp(`([${AR}]) ?,`, 'g'), '$1،', s);
    s = bump(new RegExp(`([${AR}]) ?\\?`, 'g'), '$1؟', s);
    s = bump(new RegExp(`([${AR}]) ?;`, 'g'), '$1؛', s);
    s = bump(/ +([،؟؛.!:])/g, '$1', s);
    s = bump(new RegExp(`([،؛؟!:])(?=[${AR}\\d])`, 'g'), '$1 ', s);
    s = bump(/(?<=\S)[ \t]{2,}(?=\S)/g, ' ', s);
    // a paragraph line that runs on without a full stop gets one (lists, headings, tables and quotes are left alone)
    s = s
      .split('\n')
      .map((l) => {
        if (!l.trim() || /^\s*(?:[-*•>|#]|\d+[.)])/.test(l) || /[.!؟?:؛…)»"*]\s*$/.test(l)) return l;
        if (words(l).length < 4) return l;
        count.n++;
        return l.replace(/\s*$/, '.');
      })
      .join('\n');
    return s;
  });
  return { text, changes: count.n };
}

/* ───────── tashkeel ───────── */

const TASHKEEL: Record<string, string> = {
  'في': 'فِي', 'من': 'مِنْ', 'على': 'عَلَى', 'إلى': 'إِلَى', 'عن': 'عَنْ', 'أن': 'أَنْ', 'إن': 'إِنَّ', 'كان': 'كَانَ', 'هذا': 'هَذَا', 'هذه': 'هَذِهِ',
  'ذلك': 'ذَلِكَ', 'التي': 'الَّتِي', 'الذي': 'الَّذِي', 'هو': 'هُوَ', 'هي': 'هِيَ', 'لا': 'لَا', 'ما': 'مَا', 'كل': 'كُلُّ', 'بعض': 'بَعْضُ', 'مع': 'مَعَ',
  'بين': 'بَيْنَ', 'بعد': 'بَعْدَ', 'قبل': 'قَبْلَ', 'عند': 'عِنْدَ', 'أو': 'أَوْ', 'ثم': 'ثُمَّ', 'لكن': 'لَكِنْ', 'قد': 'قَدْ', 'حتى': 'حَتَّى', 'كما': 'كَمَا',
  'الله': 'اللَّهُ', 'نحن': 'نَحْنُ', 'أنا': 'أَنَا', 'أنت': 'أَنْتَ', 'هم': 'هُمْ', 'كيف': 'كَيْفَ', 'لماذا': 'لِمَاذَا', 'ماذا': 'مَاذَا', 'أين': 'أَيْنَ', 'متى': 'مَتَى',
  'العلم': 'الْعِلْمُ', 'الكتاب': 'الْكِتَابُ', 'القراءة': 'الْقِرَاءَةُ', 'الكتابة': 'الْكِتَابَةُ', 'الحياة': 'الْحَيَاةُ', 'الإنسان': 'الْإِنْسَانُ', 'العمل': 'الْعَمَلُ',
  'الوقت': 'الْوَقْتُ', 'المعرفة': 'الْمَعْرِفَةُ', 'النجاح': 'النَّجَاحُ', 'الصحة': 'الصِّحَّةُ', 'التعليم': 'التَّعْلِيمُ', 'اللغة': 'اللُّغَةُ', 'العربية': 'الْعَرَبِيَّةُ',
  'مدرسة': 'مَدْرَسَةٌ', 'طالب': 'طَالِبٌ', 'معلم': 'مُعَلِّمٌ', 'كتاب': 'كِتَابٌ', 'قلم': 'قَلَمٌ', 'بيت': 'بَيْتٌ', 'مدينة': 'مَدِينَةٌ', 'صباح': 'صَبَاحٌ',
  'الصباح': 'الصَّبَاحُ', 'المساء': 'الْمَسَاءُ', 'اليوم': 'الْيَوْمَ', 'غدًا': 'غَدًا', 'أمس': 'أَمْسِ', 'الآن': 'الْآنَ', 'دائمًا': 'دَائِمًا', 'أيضًا': 'أَيْضًا',
  'جدًا': 'جِدًّا', 'كثير': 'كَثِيرٌ', 'قليل': 'قَلِيلٌ', 'جديد': 'جَدِيدٌ', 'كبير': 'كَبِيرٌ', 'صغير': 'صَغِيرٌ', 'جميل': 'جَمِيلٌ', 'مهم': 'مُهِمٌّ',
  'يكتب': 'يَكْتُبُ', 'يقرأ': 'يَقْرَأُ', 'يعمل': 'يَعْمَلُ', 'يتعلم': 'يَتَعَلَّمُ', 'يساعد': 'يُسَاعِدُ', 'يمكن': 'يُمْكِنُ', 'يجب': 'يَجِبُ', 'ابدأ': 'اِبْدَأْ',
  'شكرًا': 'شُكْرًا', 'مرحبًا': 'مَرْحَبًا', 'أهلًا': 'أَهْلًا', 'تحية': 'تَحِيَّةٌ', 'طيبة': 'طَيِّبَةٌ', 'وبعد': 'وَبَعْدُ', 'السلام': 'السَّلَامُ', 'عليكم': 'عَلَيْكُمْ',
  'ورحمة': 'وَرَحْمَةُ', 'وبركاته': 'وَبَرَكَاتُهُ', 'الفكرة': 'الْفِكْرَةُ', 'الهدف': 'الْهَدَفُ', 'الخطوة': 'الْخُطْوَةُ', 'الفريق': 'الْفَرِيقُ', 'المشروع': 'الْمَشْرُوعُ',
  'الرسالة': 'الرِّسَالَةُ', 'النص': 'النَّصُّ', 'الكلمة': 'الْكَلِمَةُ', 'الجملة': 'الْجُمْلَةُ', 'الموضوع': 'الْمَوْضُوعُ', 'المقال': 'الْمَقَالُ', 'الحل': 'الْحَلُّ',
};
const tashkeeler = replacer(TASHKEEL);

export function addTashkeel(md: string): { text: string; changes: number } {
  const count = { n: 0 };
  return { text: mapProse(md, (p) => tashkeeler(stripDiacritics(p), count)), changes: count.n };
}

/* ───────── translation (ar ↔ en, phrase dictionary) ───────── */

const DICT: [string, string][] = [
  ['السلام عليكم', 'peace be upon you'], ['مرحبًا', 'hello'], ['أهلًا', 'welcome'], ['شكرًا', 'thank you'], ['شكرًا لك', 'thank you'], ['من فضلك', 'please'], ['صباح الخير', 'good morning'],
  ['مساء الخير', 'good evening'], ['مع السلامة', 'goodbye'], ['كيف حالك', 'how are you'], ['تحية طيبة', 'kind regards'], ['وتفضلوا بقبول فائق الاحترام', 'with sincere respect'],
  ['أنا', 'i'], ['أنت', 'you'], ['نحن', 'we'], ['هو', 'he'], ['هي', 'she'], ['هم', 'they'], ['هذا', 'this'], ['هذه', 'this'], ['ذلك', 'that'],
  ['في', 'in'], ['من', 'from'], ['إلى', 'to'], ['على', 'on'], ['عن', 'about'], ['مع', 'with'], ['بين', 'between'], ['بعد', 'after'], ['قبل', 'before'], ['أو', 'or'], ['ثم', 'then'], ['لكن', 'but'],
  ['لأن', 'because'], ['إذا', 'if'], ['كل', 'every'], ['بعض', 'some'], ['كثير', 'many'], ['قليل', 'few'], ['جدًا', 'very'], ['أيضًا', 'also'], ['دائمًا', 'always'], ['أحيانًا', 'sometimes'],
  ['اليوم', 'today'], ['غدًا', 'tomorrow'], ['أمس', 'yesterday'], ['الآن', 'now'], ['دائم', 'permanent'], ['نعم', 'yes'], ['لا', 'no'], ['ما', 'what'], ['ماذا', 'what'], ['كيف', 'how'], ['لماذا', 'why'],
  ['متى', 'when'], ['أين', 'where'], ['من', 'who'],
  ['عمل', 'work'], ['وقت', 'time'], ['يوم', 'day'], ['أسبوع', 'week'], ['شهر', 'month'], ['سنة', 'year'], ['فريق', 'team'], ['مشروع', 'project'], ['شركة', 'company'], ['عميل', 'customer'],
  ['عملاء', 'customers'], ['منتج', 'product'], ['خدمة', 'service'], ['جودة', 'quality'], ['سعر', 'price'], ['خطوة', 'step'], ['هدف', 'goal'], ['فكرة', 'idea'], ['مشكلة', 'problem'],
  ['حل', 'solution'], ['نتيجة', 'result'], ['نجاح', 'success'], ['تعلم', 'learning'], ['تعليم', 'education'], ['صحة', 'health'], ['نوم', 'sleep'], ['طعام', 'food'], ['ماء', 'water'], ['كتاب', 'book'],
  ['قراءة', 'reading'], ['كتابة', 'writing'], ['لغة', 'language'], ['عربية', 'arabic'], ['إنجليزية', 'english'], ['مدرسة', 'school'], ['جامعة', 'university'], ['طالب', 'student'], ['معلم', 'teacher'],
  ['مدينة', 'city'], ['بيت', 'house'], ['سيارة', 'car'], ['سفر', 'travel'], ['رحلة', 'trip'], ['فندق', 'hotel'], ['مطار', 'airport'], ['مطعم', 'restaurant'], ['قهوة', 'coffee'], ['شاي', 'tea'],
  ['مال', 'money'], ['ادخار', 'saving'], ['ميزانية', 'budget'], ['تقنية', 'technology'], ['برنامج', 'program'], ['تطبيق', 'app'], ['بيانات', 'data'], ['موقع', 'website'], ['رسالة', 'message'],
  ['بريد', 'email'], ['اجتماع', 'meeting'], ['موعد', 'appointment'], ['تقرير', 'report'], ['طلب', 'request'], ['شكوى', 'complaint'], ['فاتورة', 'invoice'], ['عقد', 'contract'],
  ['جديد', 'new'], ['كبير', 'big'], ['صغير', 'small'], ['جميل', 'beautiful'], ['مهم', 'important'], ['سهل', 'easy'], ['صعب', 'difficult'], ['سريع', 'fast'], ['أفضل', 'best'], ['جيد', 'good'],
  ['أريد', 'i want'], ['أحب', 'i like'], ['أعرف', 'i know'], ['أتمنى', 'i hope'], ['يمكنني', 'i can'], ['يمكنك', 'you can'], ['ساعدني', 'help me'], ['اكتب', 'write'], ['اقرأ', 'read'], ['ابدأ', 'start'],
  ['يجب', 'must'], ['يحتاج', 'needs'], ['يساعد', 'helps'], ['يعمل', 'works'], ['يكتب', 'writes'], ['يتعلم', 'learns'], ['فوائد', 'benefits'], ['نصائح', 'tips'], ['أسباب', 'reasons'],
  ['المملكة العربية السعودية', 'saudi arabia'], ['الرياض', 'riyadh'], ['جدة', 'jeddah'],
];
const norm = (w: string) => normalize(w);
const AR_EN = new Map<string, string>();
const EN_AR = new Map<string, string>();
for (const [ar, en] of DICT) {
  if (!AR_EN.has(norm(ar))) AR_EN.set(norm(ar), en);
  if (!EN_AR.has(en)) EN_AR.set(en, ar);
}
const PUNCT_AR_EN: Record<string, string> = { '،': ',', '؟': '?', '؛': ';' };
const PUNCT_EN_AR: Record<string, string> = { ',': '،', '?': '؟', ';': '؛' };
const TOKEN = /[\p{L}\p{M}\p{N}]+|[^\s\p{L}\p{M}\p{N}]/gu;

function translateLine(line: string, toEn: boolean): string {
  const toks = line.match(TOKEN) ?? [];
  const map = toEn ? AR_EN : EN_AR;
  const out: string[] = [];
  for (let i = 0; i < toks.length; ) {
    let hit: string | undefined;
    let len = 1;
    for (let n = Math.min(4, toks.length - i); n >= 1 && hit === undefined; n--) {
      const slice = toks.slice(i, i + n);
      if (slice.some((t) => !/[\p{L}\p{N}]/u.test(t))) continue;
      const key = toEn ? slice.map(norm).join(' ') : slice.join(' ').toLowerCase();
      let v = map.get(key);
      if (v === undefined && toEn && n === 1) {
        // clitics: ال (the) and و (and)
        const w = norm(slice[0]);
        const stem = w.startsWith('ال') ? map.get(w.slice(2)) : undefined;
        if (stem) v = `the ${stem}`;
        else if (w.startsWith('و') && map.get(w.slice(1))) v = `and ${map.get(w.slice(1))}`;
        else if (w.startsWith('ب') && map.get(w.slice(1))) v = `with ${map.get(w.slice(1))}`;
        else if (w.startsWith('ل') && map.get(w.slice(1))) v = `for ${map.get(w.slice(1))}`;
      }
      if (v === undefined && !toEn && n === 1 && slice[0].toLowerCase() === 'the') v = '';
      if (v !== undefined) {
        hit = v;
        len = n;
      }
    }
    if (hit === undefined) {
      const t = toks[i];
      out.push(/[\p{L}]/u.test(t) ? (toEn ? `«${t}»` : t) : toEn ? (PUNCT_AR_EN[t] ?? t) : (PUNCT_EN_AR[t] ?? t));
    } else if (hit) out.push(hit);
    i += len;
  }
  let s = out.join(' ').replace(/ ([,.;:!?،؛؟)»])/g, '$1').replace(/([(«]) /g, '$1');
  if (toEn) s = s.replace(/(^|[.!?]\s+)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  return s;
}

/** translate markdown line by line, keeping list/heading/table markers and leaving code untouched */
export function translate(md: string): { text: string; to: 'en' | 'ar' } {
  const toEn = isArabic(md);
  const text = mapProse(md, (p) =>
    p
      .split('\n')
      .map((l) => {
        const m = l.match(/^(\s*(?:#{1,3}\s+|[-*•]\s+|\d+[.)]\s+|>\s*)?)(.*)$/);
        const prefix = m?.[1] ?? '';
        const body = m?.[2] ?? l;
        if (body.includes('|')) return prefix + body.split('|').map((c) => (/^\s*:?-{2,}:?\s*$/.test(c) || !c.trim() ? c : ` ${translateLine(c.trim(), toEn)} `)).join('|');
        return prefix + translateLine(body, toEn);
      })
      .join('\n'),
  );
  return { text, to: toEn ? 'en' : 'ar' };
}

/* ───────── entry point ───────── */

export function applyAction(action: ChatAction, md: string, opts: { variant?: number; tone?: string } = {}): { text: string; changes: number } {
  switch (action) {
    case 'shorten':
      return { text: shorten(md), changes: 0 };
    case 'expand':
      return { text: expand(md, opts.tone), changes: 0 };
    case 'formalize':
      return { text: formalize(md), changes: 0 };
    case 'casual':
      return { text: casual(md), changes: 0 };
    case 'rephrase':
      return rephrase(md, opts.variant ?? 0);
    case 'translate':
      return { text: translate(md).text, changes: 0 };
    case 'fix':
      return fixGrammar(md);
    case 'tashkeel':
      return addTashkeel(md);
    case 'continue':
      return { text: continueText(md), changes: 0 };
  }
}

/** seeded random source for a prompt + variant: same input → same output; regenerate rotates the variant */
export const seeded = (key: string, variant: number) => rng(hash32(key) + Math.imul(variant + 1, 0x9e3779b1));
export { pick };
