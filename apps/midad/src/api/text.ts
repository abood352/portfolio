/**
 * Pure text helpers shared by the mock generator and the UI: Arabic-aware normalisation (search is
 * forgiving about hamza, ya/alef-maqsura, ta marbuta and diacritics), tokens, sentences, hashing.
 */
export const DIACRITICS = /[ً-ٰٟـ]/g;

export const stripDiacritics = (s: string) => s.replace(DIACRITICS, '');

/** lower-case, no diacritics or tatweel, unified alef (incl. wasla) / waw-hamza / ya (incl. ya-hamza, alef-maqsura) / ta marbuta, Arabic-Indic and Latin digits, collapsed spaces */
export const normalize = (s: string) =>
  stripDiacritics(s.toLowerCase())
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/\s+/g, ' ')
    .trim();

export const isArabic = (s: string) => {
  const ar = (s.match(/[؀-ۿ]/g) ?? []).length;
  const la = (s.match(/[A-Za-z]/g) ?? []).length;
  return ar >= la;
};

export const words = (s: string) => s.match(/\S+/g) ?? [];
export const wordCount = (s: string) => words(s.replace(/[`*#>|_-]+/g, ' ')).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/**
 * A stand-in for a model tokenizer: Arabic words cost about one token per 2.6 letters, Latin per 4,
 * punctuation and newlines one each. Good enough for a usage meter, and the same everywhere.
 */
export function countTokens(s: string): number {
  let n = 0;
  for (const w of words(s)) {
    const letters = w.replace(/[^\p{L}\p{N}]/gu, '').length;
    const per = /[؀-ۿ]/.test(w) ? 2.6 : 4;
    n += Math.max(1, Math.ceil(letters / per)) + (letters < w.length ? 1 : 0);
  }
  return n + (s.match(/\n/g)?.length ?? 0);
}

/** sentences, keeping their terminal punctuation; newlines also end a sentence */
export function sentences(s: string): string[] {
  return s
    .split(/(?<=[.!?؟…])\s+|\n+/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** `word + trailing whitespace` pieces: joined they are exactly the input (what the stream sends) */
export const chunkWords = (s: string) => s.match(/\S+\s*|\s+/g) ?? [];

export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function clip(s: string, max: number) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).trim() + '…';
}

const COMMANDS = [
  'من فضلك', 'لو سمحت', 'ممكن', 'أرجوك', 'اكتب لي', 'اكتب', 'أريد', 'اريد', 'ابغى', 'أبغى', 'بدي', 'أعطني', 'اعطني', 'اشرح لي', 'اشرح', 'وضح', 'وضّح', 'تكلم عن', 'حدثني عن',
  'ماذا تعرف عن', 'ما هو', 'ما هي', 'ما هم', 'قدم لي', 'قدّم لي', 'ساعدني في', 'ساعدني', 'أخبرني عن', 'اخبرني عن', 'اقترح لي', 'اقترح', 'وش', 'شرح',
];
/** the subject of a prompt: "اكتب لي عن فوائد النوم" → "فوائد النوم" */
export function topicOf(prompt: string, max = 60): string {
  let s = prompt.replace(/[\r\n]+/g, ' ').trim();
  for (let i = 0; i < 4; i++) {
    const before = s;
    for (const c of COMMANDS) if (s.startsWith(c + ' ')) s = s.slice(c.length).trim();
    s = s.replace(/^(?:عن|حول|بخصوص|في موضوع|موضوع|لي|عني)\s+/, '');
    if (s === before) break;
  }
  s = stripFrame(s).replace(/\s+(?:باختصار|بالتفصيل|بالسعودي|بالشامي|بالفصحى|بشكل (?:مختصر|مفصل)|ب(?:أسلوب|اسلوب|لهجة|صيغة) \S+)$/u, '');
  s = s.replace(/[؟?!.،,:؛\s]+$/u, '').trim();
  return clip(s || prompt.trim(), max).replace(/…$/, '');
}

/** document nouns and their adjectives (normalised) that form the request frame, not the topic */
const FRAME_NOUNS = new Set(['رساله', 'رسالة', 'بريد', 'ايميل', 'منشور', 'خطاب', 'تغريده', 'بوست', 'نص', 'مقال', 'فقره', 'مذكره', 'تغريدات', 'ملخص', 'وصف', 'نبذه', 'تدوينه', 'اعلان', 'عنوان', 'شعار', 'تعليق', 'كابشن']);
const FRAME_ADJ = new Set(['رسمي', 'رسميه', 'ودي', 'وديه', 'مقنع', 'مقنعه', 'اقناعي', 'اقناعيه', 'مبسط', 'مبسطه', 'بسيط', 'بسيطه', 'مختصر', 'مختصره', 'قصير', 'قصيره', 'مفصل', 'مفصله', 'طويل', 'طويله', 'الكتروني', 'احترافي', 'احترافيه', 'لطيف', 'لطيفه', 'جميل', 'جميله', 'صغير', 'صغيره', 'سريع', 'سريعه', 'سعودي', 'شامي', 'عامي', 'عاميه']);
const FRAME_PREP = new Set(['ل', 'عن', 'بخصوص', 'حول', 'بشان', 'بشأن', 'في', 'الى', 'الي', 'بعنوان', 'على']);

/** "رسالة رسمية لطلب إجازة" → "طلب إجازة": drop the leading document noun, its adjectives and the linking preposition */
export function stripFrame(s: string): string {
  const ws = s.split(' ');
  while (ws.length > 1 && /^(?:كتابه|صياغه|تحرير|انشاء|عمل)$/.test(normalize(ws[0]))) ws.shift();
  // tanwin-fatha on the noun ("منشورًا", "منشورا", "رسالةً") normalises to a trailing alef: drop it for matching
  const n = (i: number) => {
    const w = normalize(ws[i] ?? '').replace(/[^\p{L}]/gu, '');
    return w.length > 3 && w.endsWith('ا') && !FRAME_NOUNS.has(w) && !FRAME_ADJ.has(w) ? w.slice(0, -1) : w;
  };
  if (!FRAME_NOUNS.has(n(0))) return ws.join(' ');
  let i = 1;
  while (i < ws.length && FRAME_ADJ.has(n(i))) i++;
  if (i < ws.length && FRAME_PREP.has(n(i))) i++;
  else if (i < ws.length && ws[i].length > 3 && ws[i].startsWith('ل') && !ws[i].startsWith('لل')) ws[i] = ws[i].slice(1);
  const rest = ws.slice(i).join(' ').trim();
  return rest ? rest : s;
}

/** tone / length / dialect the prompt itself asks for; explicit wording beats saved settings */
export function inferOverrides(prompt: string): Partial<{ tone: 'formal' | 'friendly' | 'persuasive' | 'simple'; length: 'short' | 'medium' | 'long'; dialect: 'msa' | 'saudi' | 'shami' }> {
  const n = normalize(prompt);
  const o: ReturnType<typeof inferOverrides> = {};
  if (/(?:^| )(?:رسمي|رسميه|بصيغه رسميه|اسلوب رسمي)(?: |$)/.test(n)) o.tone = 'formal';
  else if (/(?:^| )(?:ودي|وديه|صديق|بصيغه وديه|لصديقي|لصديقتي)(?: |$)/.test(n)) o.tone = 'friendly';
  else if (/(?:^| )(?:مقنع|مقنعه|اقناعي|اقناعيه|تسويقي|تسويقيه)(?: |$)/.test(n)) o.tone = 'persuasive';
  else if (/(?:^| )(?:مبسط|مبسطه|بسيط|بسيطه|ببساطه)(?: |$)/.test(n)) o.tone = 'simple';
  if (/(?:^| )(?:مختصر|مختصره|قصير|قصيره|موجز|موجزه|باختصار|سطرين)(?: |$)/.test(n)) o.length = 'short';
  else if (/(?:^| )(?:مفصل|مفصله|طويل|طويله|بالتفصيل|شامل|شامله)(?: |$)/.test(n)) o.length = 'long';
  if (/سعودي|لهجه سعوديه|بالسعودي|نجدي|حجازي|خليجي/.test(n)) o.dialect = 'saudi';
  else if (/شامي|سوري|لبناني|اردني|فلسطيني|لهجه شاميه/.test(n)) o.dialect = 'shami';
  else if (/فصحى|فصيحه/.test(n)) o.dialect = 'msa';
  return o;
}

/** a short conversation title from the first message */
export function titleOf(prompt: string, max = 40): string {
  if (/```/.test(prompt)) return /اشرح|explain/i.test(prompt) ? 'شرح كود' : 'سؤال عن كود';
  const t = topicOf(prompt, 200);
  const ws = words(t).slice(0, 6).join(' ');
  return clip(ws || t, max).replace(/[«»"]/g, '') || 'محادثة جديدة';
}

export function pick<T>(arr: readonly T[], r: () => number): T {
  return arr[Math.floor(r() * arr.length) % arr.length];
}
