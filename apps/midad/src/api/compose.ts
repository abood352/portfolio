import { CODE_RULES, SNIPPETS, VOICE, themeOf, type Theme } from './banks';
import { applyDialect } from './tone';
import { normalize, pick, sentences, words } from './text';
import type { GenSettings, Length, Tone } from './types';

const TAG_STOP = new Set(['عن', 'في', 'من', 'على', 'الى', 'الي', 'مع', 'هذا', 'هذه', 'ذلك', 'التي', 'الذي', 'حول', 'بين', 'او', 'ثم', 'لكن', 'جديد', 'جديده']);

/** Compositional writers: each returns markdown for one kind of text. `r` is the seeded random source. */
export type R = () => number;
export type Vals = Record<string, string>;

const sub = (s: string, t: string) => s.replaceAll('{t}', t);
const len = (l: Length, short: number, medium: number, long: number) => (l === 'short' ? short : l === 'medium' ? medium : long);
const byTone = <T,>(tone: Tone, o: Record<Tone, T>) => o[tone];
const shuffle = <T,>(a: readonly T[], r: R) => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};

export const greet = (tone: Tone, to?: string) =>
  byTone(tone, {
    formal: to ? `السيد/ة ${to} المحترم/ة،\n\nتحية طيبة وبعد،` : 'السادة المحترمون،\n\nتحية طيبة وبعد،',
    friendly: to ? `مرحبًا ${to}،\n\nأتمنى أن تكون بخير.` : 'مرحبًا،\n\nأتمنى أن تكون بخير.',
    persuasive: to ? `عزيزي ${to}،\n\nيسعدني أن أتواصل معك بشأن أمر يستحق وقتك.` : 'مرحبًا،\n\nيسعدني أن أتواصل معك بشأن أمر يستحق وقتك.',
    simple: to ? `أهلًا ${to}،` : 'أهلًا،',
  });
export const closing = (tone: Tone, sender?: string) =>
  byTone(tone, {
    formal: `وتفضّلوا بقبول فائق الاحترام والتقدير،${sender ? `\n\n**${sender}**` : ''}`,
    friendly: `مع خالص مودّتي،${sender ? `\n**${sender}**` : ''}`,
    persuasive: `بانتظار ردّك، وأعدك أن النتيجة ستستحق.${sender ? `\n\n**${sender}**` : ''}`,
    simple: `شكرًا لك.${sender ? `\n**${sender}**` : ''}`,
  });

/* ───────── general answer ───────── */

export function answer(topic: string, s: GenSettings, th: Theme, r: R): string {
  const v = VOICE[s.tone];
  const out: string[] = [sub(pick(v.open, r), topic)];
  const intro = sub(pick(th.intro, r), topic);
  if (s.length === 'short') {
    out.push(`${intro} ${sub(shuffle(th.points, r)[0], topic)}`);
    out.push(pick(v.close, r));
    return out.join('\n\n');
  }
  out.push(intro);
  out.push(pick(v.bridge, r));
  out.push(
    shuffle(th.points, r)
      .slice(0, len(s.length, 2, 3, 4))
      .map((p) => `- ${sub(p, topic)}`)
      .join('\n'),
  );
  out.push(`## ${byTone(s.tone, { formal: 'خطوات مقترحة', friendly: 'كيف تبدأ؟', persuasive: 'ابدأ من هنا', simple: 'الخطوات' })}`);
  out.push(
    th.steps
      .slice(0, s.length === 'medium' ? 3 : 4)
      .map((p, i) => `${i + 1}. ${p}`)
      .join('\n'),
  );
  if (s.length === 'long') {
    out.push('## ما الذي يجدر الانتباه له');
    out.push(th.cautions.map((c) => `- ${c}`).join('\n'));
    out.push(`| المحور | السؤال المفيد | ثمرته |\n| --- | --- | --- |\n| الهدف | ماذا أريد من ${topic} تحديدًا؟ | وضوح الاتجاه |\n| الخطة | ما أصغر خطوة أبدأ بها اليوم؟ | بداية فعلية |\n| المتابعة | كيف أعرف أنني أتقدّم؟ | قرارات مبنية على أرقام |`);
  } else if (s.tone === 'persuasive') out.push(`> ${th.cautions[0]}`);
  out.push(pick(v.close, r));
  return out.join('\n\n');
}

export function greetingReply(s: GenSettings, r: R): string {
  return pick(
    byTone(s.tone, {
      formal: ['وعليكم السلام ورحمة الله وبركاته. يسعدني خدمتك؛ بماذا يمكنني مساعدتك اليوم؟', 'أهلًا بك. أنا مِداد، مساعدك في الكتابة العربية. كيف أستطيع خدمتك؟'],
      friendly: ['أهلًا وسهلًا! أنا مِداد، جاهز لأكتب معك أي شيء: رسالة، منشور، ملخص أو حتى فكرة. وش تحتاج اليوم؟', 'هلا والله! كيف أقدر أساعدك في كتابتك اليوم؟'],
      persuasive: ['مرحبًا بك! أنت على بعد دقائق من نص يعجبك فعلًا. أخبرني ماذا تريد أن نكتب معًا؟', 'أهلًا! النصوص الجيدة تبدأ بفكرة بسيطة، فما فكرتك اليوم؟'],
      simple: ['مرحبًا! اكتب لي ما تريد وسأكتبه لك.', 'أهلًا! ماذا تريد أن نكتب اليوم؟'],
    }),
    r,
  );
}

export function identityReply(s: GenSettings): string {
  const base = 'أنا **مِداد**، مساعد كتابة عربي تجريبي. أكتب الرسائل الرسمية والمنشورات والملخصات وخطابات التقديم، وأعيد صياغة نصّك أو أقصّره أو أترجمه.\n\n';
  const note = '> هذا العرض لا يستخدم نموذجًا لغويًا حقيقيًا؛ النصوص تُولَّد من قوالب وقواعد داخل المتصفح لتجربة واجهة الكتابة.';
  return s.length === 'short' ? `${base.trim()}` : base + note;
}

/* ───────── summarise ───────── */

const STOP = new Set(['في', 'من', 'على', 'إلى', 'عن', 'أن', 'إن', 'هذا', 'هذه', 'ذلك', 'التي', 'الذي', 'كان', 'مع', 'كما', 'قد', 'لا', 'ما', 'هو', 'هي', 'أو', 'ثم', 'لكن', 'كل', 'بعد', 'قبل', 'عند', 'بين', 'حتى', 'لقد', 'وقد']);

export function summarize(text: string, s: GenSettings, r: R): string {
  const ss = sentences(text.replace(/\s+/g, ' ').replace(/([.!؟?])\s*/g, '$1\n'));
  if (ss.length === 0) return 'ألصق النص الذي تريد تلخيصه وسأستخرج لك أهم أفكاره.';
  const freq = new Map<string, number>();
  for (const w of words(normalize(text))) {
    const k = w.replace(/[^\p{L}]/gu, '');
    if (k.length > 2 && !STOP.has(k)) freq.set(k, (freq.get(k) ?? 0) + 1);
  }
  const scored = ss.map((x, i) => {
    const ws = words(normalize(x)).map((w) => w.replace(/[^\p{L}]/gu, ''));
    const kw = ws.reduce((a, w) => a + (freq.get(w) ?? 0), 0) / Math.max(4, ws.length);
    const pos = i === 0 ? 1.2 : i === ss.length - 1 ? 0.5 : 0.2;
    return { x, i, score: kw + pos };
  });
  const k = Math.min(ss.length, len(s.length, 2, 3, 5));
  const top = [...scored].sort((a, b) => b.score - a.score).slice(0, k).sort((a, b) => a.i - b.i);
  const head = byTone(s.tone, { formal: '**الخلاصة:**', friendly: '**باختصار:**', persuasive: '**أهم ما في النص:**', simple: '**الفكرة ببساطة:**' });
  const out = [head, top.map((t) => `- ${t.x}`).join('\n')];
  if (s.length !== 'short') out.push(`**الفكرة الرئيسية:** ${top[0].x}`);
  if (s.length === 'long') out.push(`_النص الأصلي ${words(text).length} كلمة، والملخص ${words(top.map((t) => t.x).join(' ')).length} كلمة._`);
  void r;
  return out.join('\n\n');
}

/* ───────── email & letters ───────── */

type LetterKind = { re: RegExp; formal: string[]; casual: string[]; ask: [string, string] };
const LETTERS: LetterKind[] = [
  { re: /(اجاز|عطل)/, formal: ['أتقدّم إليكم بطلب الحصول على إجازة، وذلك لظروف تستدعي غيابي عن العمل خلال المدة المطلوبة.', 'وقد حرصت على إنجاز مهامّي الحالية وتسليمها قبل الإجازة، وسأرتّب مع الزملاء ما يضمن استمرار سير العمل دون تأثّر.'], casual: ['حبيت أطلب منك إجازة للفترة اللي أحتاجها.', 'وبرتّب شغلي مع الزملاء قبلها عشان ما يتأثر شيء.'], ask: ['وأرجو التكرّم بالموافقة على الطلب، مع تحديد تاريخ البداية والنهاية.', 'أتمنى توافق، وأخبرك بالتواريخ بالضبط.'] },
  { re: /(شكو|تظلم|اعتراض)/, formal: ['أتقدّم إليكم بشكوى بخصوص مشكلة واجهتني مؤخرًا، وآمل أن تحظى بالعناية اللازمة.', 'وقد حاولت حلّها بالتواصل المباشر دون نتيجة واضحة، لذا رفعتها إليكم.'], casual: ['عندي شكوى حبيت أوصلها لك.', 'حاولت أحلّها بنفسي ولم أصل لنتيجة.'], ask: ['وأرجو النظر في الأمر ومعالجته، وإفادتي بما يتم اتخاذه خلال مدة معقولة.', 'أتمنى تنظرون فيها وتردّون علي بأقرب وقت.'] },
  { re: /(توظيف|وظيف)/, formal: ['أتقدّم إليكم بطلب للانضمام إلى فريقكم، وأرفقت سيرتي الذاتية لتفضّلكم بالاطلاع عليها.', 'وأعتقد أن خبرتي ومهاراتي تتوافق مع متطلبات الوظيفة، وأتطلّع إلى فرصة لخدمة المنشأة.'], casual: ['أرغب بالتقديم على الوظيفة، وأرفقت لك سيرتي الذاتية.', 'أحس أن خبرتي مناسبة، وأتطلع أكون جزءًا من الفريق.'], ask: ['وأرجو منحي فرصة المقابلة الشخصية في الوقت الذي ترونه مناسبًا.', 'يسعدني أقابلكم في أي وقت يناسبكم.'] },
  { re: /(استقال)/, formal: ['أتقدّم إليكم باستقالتي من منصبي الحالي، وذلك بعد تفكير طويل ولظروف خاصة بي.', 'وأشكركم على الفرصة والدعم اللذين لقيتهما خلال فترة عملي، وسأبذل جهدي لتسليم مهامّي بسلاسة خلال فترة الإشعار.'], casual: ['قررت أقدّم استقالتي من عملي الحالي.', 'شكرًا على كل الدعم، وبسلّم مهامي بشكل مرتب قبل ما أمشي.'], ask: ['وأرجو قبول استقالتي وتحديد آخر يوم عمل بما يتوافق مع فترة الإشعار.', 'أتمنى تقبلها وتحدد لي آخر يوم عمل.'] },
  { re: /(شكر|امتنان|تقدير)/, formal: ['أودّ أن أعبّر لكم عن خالص شكري وتقديري لما قدّمتموه من دعم وتعاون.', 'وقد كان لجهودكم أثر طيب ظاهر، وهو محلّ امتناني الدائم.'], casual: ['حبيت أشكرك من القلب على وقفتك معي.', 'كان لها أثر كبير علي وما راح أنساه.'], ask: ['وأسأل الله أن يجزيكم خير الجزاء، وأتطلّع إلى استمرار التعاون.', 'وإن شاء الله أردّها لك في أقرب فرصة.'] },
  { re: /(اجتماع|لقاء|موعد)/, formal: ['أتشرّف بطلب تحديد موعد اجتماع لمناقشة الموضوع المشار إليه وتبادل وجهات النظر حوله.', 'ويمكن أن يكون الاجتماع حضوريًا أو عن بُعد بحسب ما يناسبكم، ولن يستغرق أكثر من نصف ساعة.'], casual: ['أبغى نرتّب اجتماع قصير نتكلم فيه عن الموضوع.', 'يمكن يكون حضوري أو عن بُعد، حسب ما يريحك، ونصف ساعة تكفي.'], ask: ['وأرجو إفادتي بالأوقات المتاحة لديكم خلال هذا الأسبوع.', 'قل لي متى يناسبك وأرتّب نفسي.'] },
  { re: /(عرض سعر|عروض اسعار|تسعير|اسعار)/, formal: ['نرجو التكرّم بتزويدنا بعرض سعر للبنود والخدمات المتفق على مناقشتها.', 'ويُستحسن أن يتضمن العرض الأسعار التفصيلية وشروط الدفع ومدة التسليم وفترة صلاحية العرض.'], casual: ['ممكن ترسل لنا عرض سعر للخدمة؟', 'ويفضّل يكون فيه التفاصيل وطريقة الدفع ومدة التسليم.'], ask: ['وسنكون ممتنين لو وصلنا العرض في أقرب وقت ممكن.', 'أنتظر عرضك بأقرب وقت.'] },
];

/** a believable letter body for a bare topic: known kinds get tailored text, the rest a sensible generic one */
function letterBody(topic: string, s: GenSettings, r: R): string[] {
  const k = LETTERS.find((x) => x.re.test(normalize(topic)));
  const formal = s.tone === 'formal';
  if (k) return [...(formal ? k.formal : k.casual).slice(0, s.length === 'short' ? 1 : 2), k.ask[formal ? 0 : 1]];
  const t = topic;
  return byTone(s.tone, {
    formal: [pick([`أودّ التواصل معكم بشأن ${t}، آملًا التكرّم بالاطلاع على الأمر.`, `يشرّفني أن أعرض عليكم أمر ${t} لما له من أهمية.`], r), 'وأرفقت ما يلزم من معلومات، وأنا على استعداد لتقديم أي إيضاحات إضافية.', 'وأرجو التكرّم بإفادتي بما ترونه مناسبًا.'],
    friendly: [`حبيت أكلمك بخصوص ${t}.`, 'وإذا احتجت أي تفاصيل إضافية أنا حاضر.', 'أتطلع لسماع رأيك.'],
    persuasive: [`${t} فرصة تستحق وقتك، وسأختصر لك الفكرة في سطور.`, 'ما أقترحه عملي وواضح وسهل التنفيذ.', 'أقترح أن نتحدث قريبًا لنبدأ.'],
    simple: [`هذه رسالة بخصوص ${t}.`, 'إذا احتجت معلومة إضافية أخبرني.', 'شكرًا لك.'],
  }).slice(0, s.length === 'short' ? 1 : 3);
}

export function email(v: Vals, s: GenSettings, r: R): string {
  if (!v.purpose && v.subject && !v.details) {
    return [`**الموضوع:** ${v.subject}`, greet(s.tone, v.to), ...letterBody(v.subject, s, r), closing(s.tone, v.sender)].join('\n\n');
  }
  const purpose = v.purpose || v.subject || 'الموضوع المطروح';
  const subject = v.subject || purpose;
  const p1 = byTone(s.tone, {
    formal: [`أكتب إليكم بخصوص ${purpose}، آملًا أن تجد رسالتي هذه الاهتمام اللازم.`, `يشرفني التواصل معكم بشأن ${purpose}.`],
    friendly: [`حبيت أكتب لك بخصوص ${purpose}، وأتمنى أن يكون الوقت مناسبًا.`, `كتبت لك بشأن ${purpose}، وأرجو أن يهمّك الأمر.`],
    persuasive: [`أكتب إليك لأن ${purpose} فرصة حقيقية لا ينبغي تفويتها، وسأوضح السبب باختصار.`, `بشأن ${purpose}: لديّ ما يستحق أن تطّلع عليه الآن.`],
    simple: [`أكتب لك بخصوص ${purpose}.`, `هذه رسالة عن ${purpose}.`],
  });
  const body = [pick(p1, r)];
  if (v.details) body.push(`${byTone(s.tone, { formal: 'وفي هذا السياق، أودّ الإشارة إلى الآتي:', friendly: 'وهذه التفاصيل المهمة:', persuasive: 'وهذه أبرز التفاصيل التي تهمّك:', simple: 'التفاصيل:' })} ${v.details}`);
  if (s.length !== 'short') body.push(byTone(s.tone, { formal: 'ولتيسير الأمر، أنا على استعداد لتقديم أي معلومات أو مستندات إضافية تلزمكم.', friendly: 'ولو احتجت أي معلومة إضافية، أنا حاضر في أي وقت.', persuasive: 'وأنا مستعد لتسهيل كل خطوة حتى يكون القرار سهلًا عليك.', simple: 'إذا احتجت معلومة إضافية أخبرني.' }));
  if (s.length === 'long') body.push(`**النقاط المطلوبة منكم:**\n- تأكيد استلام الرسالة\n- ${v.deadline ? `الرد قبل ${v.deadline}` : 'تحديد موعد مناسب للمتابعة'}\n- إرسال أي ملاحظات لديكم`);
  else if (v.deadline) body.push(`وأكون ممتنًا لو وصلني ردّكم قبل ${v.deadline}.`);
  return [`**الموضوع:** ${subject}`, greet(s.tone, v.to), ...body, closing(s.tone, v.sender)].join('\n\n');
}

export function meetingRequest(v: Vals, s: GenSettings, r: R): string {
  return email({ ...v, subject: `طلب اجتماع: ${v.topic ?? ''}`.trim(), purpose: `ترتيب اجتماع لمناقشة ${v.topic || 'الموضوع'}`, details: v.when ? `الوقت المقترح: ${v.when}.${v.duration ? ` المدة المتوقعة ${v.duration} دقيقة.` : ''}` : v.duration ? `المدة المتوقعة ${v.duration} دقيقة.` : '' }, s, r);
}

export function complaint(v: Vals, s: GenSettings, r: R): string {
  return email({ ...v, subject: `شكوى بخصوص ${v.issue ?? ''}`.trim(), purpose: `تقديم شكوى بخصوص ${v.issue || 'الخدمة'}`, details: `${v.what ?? ''}${v.ask ? ` وأرجو ${v.ask}.` : ''}`.trim() }, s, r);
}

export function coverLetter(v: Vals, s: GenSettings, r: R): string {
  const job = v.job || 'الوظيفة المعلنة';
  const skills = (v.skills || '').split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);
  const years = v.years ? `بخبرة تقارب ${v.years} سنوات` : 'بشغف كبير للتعلّم';
  const p = [
    greet(s.tone === 'friendly' ? 'formal' : s.tone, v.company ? `فريق التوظيف في ${v.company}` : undefined),
    byTone(s.tone, {
      formal: `يسرّني التقدّم لوظيفة **${job}**${v.company ? ` لدى ${v.company}` : ''}، ${years}، وإيمانًا مني بأن خبرتي تتوافق مع متطلبات الدور.`,
      friendly: `أكتب لأتقدّم لوظيفة **${job}**${v.company ? ` في ${v.company}` : ''}، ${years}، وأتحمّس لأن أكون جزءًا من الفريق.`,
      persuasive: `إن كنتم تبحثون عن **${job}** يضيف قيمة منذ اليوم الأول، فأنا الخيار الذي يستحق مقابلتكم${v.company ? ` في ${v.company}` : ''}؛ ${years}.`,
      simple: `أتقدّم لوظيفة **${job}**${v.company ? ` في ${v.company}` : ''}، ${years}.`,
    }),
  ];
  if (skills.length) p.push(`${s.length === 'short' ? 'من أبرز مهاراتي' : 'أستطيع أن أضيف إلى فريقكم من خلال المهارات التالية'}:\n${skills.slice(0, len(s.length, 3, 4, 6)).map((x) => `- ${x}`).join('\n')}`);
  if (s.length !== 'short') p.push(pick(['وقد حرصت دائمًا على تسليم العمل بجودة عالية وفي موعده، والعمل ضمن فريق يتبادل الدعم والمعرفة.', 'وتعلّمت من تجاربي السابقة أن النتائج الجيدة تأتي من التخطيط الواضح والتواصل المستمر مع الزملاء.'], r));
  if (s.length === 'long') p.push('ويسعدني أن أشارككم أمثلة من أعمالي السابقة، وأن أناقش كيف يمكنني المساهمة في أهدافكم خلال الأشهر الأولى.');
  p.push('أشكر لكم وقتكم، وأتطلع إلى فرصة لقائكم.', closing(s.tone === 'friendly' ? 'formal' : s.tone, v.name));
  return p.join('\n\n');
}

export function resignation(v: Vals, s: GenSettings): string {
  const lines = [
    byTone(s.tone, { formal: `السيد/ة ${v.to || 'المدير'} المحترم/ة،\n\nتحية طيبة وبعد،`, friendly: `الأستاذ/ة ${v.to || 'المدير'} المحترم/ة،\n\nأتمنى أن تكونوا بخير.`, persuasive: `الأستاذ/ة ${v.to || 'المدير'} المحترم/ة،\n\nأكتب إليكم بقرار اتخذته بعد تفكير طويل.`, simple: `${v.to || 'المدير'}،` }),
    `أتقدّم إليكم باستقالتي من منصب **${v.job || 'عملي الحالي'}**${v.company ? ` في ${v.company}` : ''}، على أن يكون آخر يوم عمل لي **${v.lastDay || 'بعد انتهاء فترة الإشعار'}**.`,
  ];
  if (s.length !== 'short') lines.push(`أودّ أن أعبّر عن شكري وتقديري لكم ولزملائي على الفرصة والدعم اللذين لقيتهما خلال فترة عملي.${v.reason ? ` وقد جاء قراري ${v.reason}.` : ''}`);
  if (s.length === 'long') lines.push('وسأبذل ما في وسعي لضمان انتقال سلس لمهامّي، وتسليم ما بين يديّ من أعمال وملفات قبل مغادرتي.');
  lines.push(closing('formal', v.name));
  return lines.join('\n\n');
}

export function thanks(v: Vals, s: GenSettings, r: R): string {
  const body = [
    greet(s.tone, v.to),
    pick([`أكتب لأشكرك من القلب على ${v.reason || 'مساعدتك ودعمك'}.`, `لا يسعني إلا أن أشكرك على ${v.reason || 'ما قدّمته لي'}.`], r),
    ...(s.length === 'short' ? [] : [`${v.detail ? v.detail + ' ' : ''}كان لذلك أثر حقيقي، وسأتذكره دائمًا.`]),
    ...(s.length === 'long' ? ['وأتطلع إلى أن أردّ لك الجميل في أقرب فرصة، وإلى استمرار تعاوننا.'] : []),
    closing(s.tone, v.sender),
  ];
  return body.join('\n\n');
}

/* ───────── marketing ───────── */

export function socialPost(v: Vals, s: GenSettings, r: R): string {
  const topic = v.topic || 'منتجنا الجديد';
  const platform = v.platform || 'x';
  const hook = byTone(s.tone, {
    formal: [`يسرّنا أن نعلن عن ${topic}.`, `نقدّم لكم اليوم ${topic}.`],
    friendly: [`جاهزين نقول لكم عن ${topic}!`, `عندنا لكم خبر حلو: ${topic}.`],
    persuasive: [`ماذا لو كان ${topic} هو ما كنت تنتظره؟`, `لا تفوّت ${topic}؛ الفرصة لا تنتظر.`],
    simple: [`${topic}، ببساطة.`, `تعرّف على ${topic}.`],
  });
  const benefit = pick([`صُمّم ليوفّر وقتك ويمنحك نتيجة تلمسها من أول استخدام.`, `بسيط في الاستخدام، قوي في النتيجة، ومناسب لك أينما كنت.`, `جودة تثق بها وتجربة تستحق أن تُشارك.`], r);
  const cta = v.goal ? `**${v.goal}**` : pick(['جرّبه اليوم', 'تواصل معنا الآن', 'احجز مكانك قبل الجميع'], r);
  const tags = (v.tags || topic).split(/[\s,،]+/).map((t) => t.replace(/^#/, '')).filter((t) => (t.match(/\p{L}/gu) ?? []).length >= 3 && !TAG_STOP.has(normalize(t))).slice(0, 3).map((t) => `#${t.replace(/^#/, '')}`);
  if (platform === 'x') return [pick(hook, r), s.length === 'short' ? '' : benefit, `${cta} ${tags.join(' ')}`].filter(Boolean).join('\n\n').slice(0, 900);
  const body = [pick(hook, r), benefit];
  if (s.length !== 'short') body.push(`- سهل وسريع\n- مصمّم لاحتياجك\n- ${pick(['دعم متواصل', 'ضمان رضاك', 'تجربة بلا تعقيد'], r)}`);
  if (s.length === 'long') body.push(`قصة صغيرة: بدأنا بفكرة بسيطة، وكبرت لأن أناسًا مثلك آمنوا بها.`);
  body.push(`${cta}\n\n${tags.join(' ')}`);
  return body.join('\n\n');
}

export function productDescription(v: Vals, s: GenSettings, r: R): string {
  const name = v.name || 'المنتج';
  const feats = (v.features || '').split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);
  const out = [
    `## ${name}`,
    byTone(s.tone, {
      formal: `${name}: ${v.audience ? `حلّ متكامل مخصّص لـ${v.audience}` : 'حلّ متكامل'} يجمع بين الجودة وسهولة الاستخدام.`,
      friendly: `${name} ${v.audience ? `مصمّم خصيصًا لـ${v.audience}` : 'مصمّم لك'}، ويعطيك راحة من أول يوم.`,
      persuasive: `لماذا تتردد؟ ${name} ${v.audience ? `هو اختيار ${v.audience} الذكي` : 'هو الخيار الأذكى'}، وكل ما فيه صُنع ليُقنعك من أول تجربة.`,
      simple: `${name} منتج سهل ومفيد${v.audience ? ` لـ${v.audience}` : ''}.`,
    }),
  ];
  if (feats.length) out.push(`**المزايا:**\n${feats.slice(0, len(s.length, 3, 4, 8)).map((f) => `- ${f}`).join('\n')}`);
  if (s.length !== 'short') out.push(pick(['مصنوع بعناية وبمواد موثوقة، ليدوم معك طويلًا.', 'تصميم عملي يناسب الاستخدام اليومي دون تعقيد.'], r));
  if (s.length === 'long') out.push(`| الجانب | التفاصيل |\n| --- | --- |\n| الجودة | معايير اختبار صارمة قبل التسليم |\n| الضمان | ${v.warranty || 'ضمان استبدال مجاني خلال 14 يومًا'} |\n| التوصيل | سريع داخل المملكة |`);
  out.push(byTone(s.tone, { formal: 'للطلب أو الاستفسار، يرجى التواصل معنا.', friendly: 'اطلبه الآن وجرّبه بنفسك.', persuasive: '**اطلبه اليوم** قبل نفاد الكمية.', simple: 'اطلبه الآن.' }));
  return out.join('\n\n');
}

export function slogans(v: Vals, s: GenSettings, r: R): string {
  const b = v.brand || 'علامتك';
  const topic = v.topic || 'ما تقدّمه';
  const all = [`${b}: ${topic} كما يجب أن يكون.`, `مع ${b}، البداية أسهل.`, `${b}... لأنك تستحق الأفضل.`, `${topic}؟ اترك الباقي على ${b}.`, `${b} يصنع الفرق.`, `خطوة واحدة، و${b} يتكفّل بالباقي.`, `ثقتك بدايتنا، و${b} نهايتها الجميلة.`, `${b}: بساطة تُحسّها وجودة تعرفها.`];
  return `## أفكار شعارات لـ${b}\n\n${shuffle(all, r).slice(0, len(s.length, 3, 5, 8)).map((x, i) => `${i + 1}. ${x}`).join('\n')}\n\nأخبرني أي اتجاه يعجبك لأصقله لك.`;
}

/* ───────── academic ───────── */

export function academicIntro(v: Vals, s: GenSettings, r: R): string {
  const t = v.topic || 'الموضوع';
  const out = [
    `يُعدّ موضوع **${t}** من القضايا التي حظيت باهتمام متزايد في الأوساط الأكاديمية والعملية خلال السنوات الأخيرة، لما له من أثر مباشر في ${v.field || 'المجال'}.`,
    s.length === 'short' ? '' : pick([`وتتمثل مشكلة الدراسة في الحاجة إلى فهم أعمق لأبعاد ${t} وعوامله المؤثرة.`, `وقد برزت الحاجة إلى دراسة ${t} دراسة منهجية تجمع بين الإطار النظري والتطبيق العملي.`], r),
    s.length === 'long' ? `وتهدف هذه الورقة إلى: (1) استعراض الأدبيات المتصلة بـ${t}، (2) تحليل أبرز التحديات، (3) اقتراح توصيات قابلة للتطبيق.` : '',
    `وانطلاقًا مما سبق، تسعى هذه الدراسة إلى الإجابة عن السؤال الآتي: ما أثر ${t} في ${v.field || 'المجال المدروس'}؟`,
  ].filter(Boolean);
  return out.join('\n\n');
}

export function researchPlan(v: Vals, s: GenSettings): string {
  const t = v.topic || 'الموضوع';
  const secs = ['المقدمة وتحديد المشكلة', 'الإطار النظري والدراسات السابقة', 'المنهجية وأدوات جمع البيانات', 'النتائج والتحليل', 'المناقشة والتوصيات', 'الخاتمة والمراجع'];
  const detail = [`عرض خلفية ${t} وأهميته، وصياغة السؤال البحثي.`, 'مراجعة 8 إلى 12 مصدرًا حديثًا وتصنيفها بحسب المحاور.', `اختيار المنهج (${v.method || 'وصفي تحليلي'}) وتحديد العيّنة والأدوات.`, 'عرض البيانات بجداول ورسوم موجزة وتفسيرها.', 'ربط النتائج بالأدبيات وتقديم توصيات عملية.', 'تلخيص الإجابة عن السؤال وتوثيق المراجع.'];
  const n = len(s.length, 4, 6, 6);
  return [`## خطة بحث: ${t}`, secs.slice(0, n).map((x, i) => `${i + 1}. **${x}** — ${detail[i]}`).join('\n'), s.length === 'long' ? `| المرحلة | المدة المقترحة |\n| --- | --- |\n| القراءة والتخطيط | أسبوعان |\n| جمع البيانات | ثلاثة أسابيع |\n| التحليل والكتابة | ثلاثة أسابيع |\n| المراجعة والتدقيق | أسبوع |` : ''].filter(Boolean).join('\n\n');
}

/* ───────── bio ───────── */

export function bio(v: Vals, s: GenSettings, r: R): string {
  const skills = (v.skills || '').split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);
  const y = v.years ? `بخبرة ${v.years} سنوات` : 'بشغف واضح بالتعلّم';
  const first = byTone(s.tone, {
    formal: `${v.name || 'صاحب الملف'} ${v.job || 'مهني'} ${y}، يتميّز بالدقة والالتزام وجودة التنفيذ.`,
    friendly: `أنا ${v.name || ''} ${v.job || ''}، ${y}، وأحب أن أحوّل الأفكار إلى نتائج.`.replace(/\s+،/, '،'),
    persuasive: `${v.name || 'أنا'}: ${v.job || 'مهني'} ${y}، وأعرف كيف أضيف قيمة من اليوم الأول.`,
    simple: `${v.name || 'أنا'} ${v.job || 'مهني'} ${y}.`,
  });
  const out = [first];
  if (skills.length) out.push(`${s.length === 'short' ? 'يعمل في' : 'تشمل مهاراتي'}: ${skills.slice(0, len(s.length, 3, 5, 8)).join('، ')}.`);
  if (s.length !== 'short') out.push(pick(['أؤمن بأن العمل الجيد يبدأ بالإصغاء وينتهي بالتسليم في الموعد.', 'أسعى دائمًا إلى التعلّم المستمر وتطوير ما أقدّمه.'], r));
  if (v.contact && s.length === 'long') out.push(`للتواصل: ${v.contact}`);
  return out.join('\n\n');
}

export function cv(v: Vals, s: GenSettings): string {
  const skills = (v.skills || '').split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);
  const exp = (v.experience || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const out = [`# ${v.name || 'الاسم'}`, `**${v.job || 'المسمى الوظيفي'}**${v.contact ? ` · ${v.contact}` : ''}`, '## نبذة مهنية', `${v.job || 'مهني'} ${v.years ? `بخبرة ${v.years} سنوات` : 'طموح'} يركّز على الجودة والتعاون وتحقيق نتائج قابلة للقياس.`];
  if (exp.length) out.push('## الخبرات', exp.map((e) => `- ${e}`).join('\n'));
  if (skills.length) out.push('## المهارات', skills.map((e) => `- ${e}`).join('\n'));
  if (s.length === 'long') out.push('## اللغات', '- العربية: لغة الأم\n- الإنجليزية: جيد');
  return out.join('\n\n');
}

export function minutes(v: Vals, s: GenSettings): string {
  const notes = (v.notes || '').split(/\n+|[.؟!]\s+/).map((x) => x.trim()).filter(Boolean);
  const actions = notes.filter((n) => /(سي|يجب|على|مطلوب|يتولى|مسؤول|قبل)/.test(n));
  const out = [`## محضر اجتماع: ${v.title || 'اجتماع الفريق'}`, v.date ? `**التاريخ:** ${v.date}` : '', '### أبرز النقاط', notes.slice(0, len(s.length, 3, 5, 8)).map((n) => `- ${n}`).join('\n') || '- لم تُدخل ملاحظات بعد.'];
  if (actions.length) out.push('### المهام المطلوبة', actions.slice(0, 5).map((n, i) => `${i + 1}. ${n}`).join('\n'));
  out.push('_تم إعداد المحضر تلقائيًا؛ يُرجى مراجعته قبل اعتماده._');
  return out.filter(Boolean).join('\n\n');
}

/* ───────── code ───────── */

export function writeCode(task: string, lang: string, s: GenSettings): string {
  const n = normalize(task);
  const sn = SNIPPETS.find((x) => x.keys.some((k) => n.includes(normalize(k)))) ?? SNIPPETS[2];
  const py = /py|بايثون/i.test(lang) || /بايثون|python/i.test(task);
  const out = [`${byTone(s.tone, { formal: 'إليك الحلّ المطلوب', friendly: 'تفضّل الحل', persuasive: 'هذا حلّ نظيف وجاهز للاستخدام', simple: 'هذا الكود' })}: **${sn.title}**.`, '```' + (py ? 'python' : 'javascript') + '\n' + (py ? sn.py : sn.js) + '\n```'];
  if (s.length !== 'short') out.push('**كيف يعمل؟**\n' + sn.notes.map((x) => `- ${x}`).join('\n'));
  if (s.length === 'long') out.push(`| الجانب | التفصيل |\n| --- | --- |\n| التعقيد | خطي في حجم المُدخل |\n| الحالات الحدّية | قائمة أو نصّ فارغ |\n| الاختبار | جرّب القيم الصغيرة والكبيرة والفارغة |`);
  return out.join('\n\n');
}

export function explainCode(code: string, s: GenSettings): string {
  const lines = code.split('\n').filter((l) => l.trim() && !/^\s*(\/\/|#|\}|\{|\)|\]|;)\s*$/.test(l));
  const notes: string[] = [];
  for (const l of lines) {
    for (const rule of CODE_RULES) {
      const m = l.match(rule.re);
      if (m) {
        notes.push(`\`${l.trim().slice(0, 48)}\` — ${rule.say(m)}`);
        break;
      }
    }
    if (notes.length >= len(s.length, 3, 5, 9)) break;
  }
  const out = ['هذا شرح الكود سطرًا بسطر تقريبًا:'];
  out.push(notes.length ? notes.map((x, i) => `${i + 1}. ${x}`).join('\n') : 'لم أتعرّف على بنية واضحة؛ تأكد من لصق الكود كاملًا.');
  if (s.length !== 'short') out.push('**ملاحظة:** هذا شرح مبني على أنماط شائعة في الكود وليس تحليلًا كاملًا لتنفيذه.');
  return out.join('\n\n');
}

/* ───────── comparison table ───────── */

export function comparison(a: string, b: string, s: GenSettings): string {
  const rows = [
    ['التعريف', `الفكرة الأساسية في ${a}`, `الفكرة الأساسية في ${b}`],
    ['أبرز المزايا', `بساطة وسرعة في البدء مع ${a}`, `عمق ومرونة أكبر مع ${b}`],
    ['أبرز العيوب', `قد يضيق عند التوسّع في ${a}`, `قد يحتاج ${b} إلى وقت أطول للإتقان`],
    ['الأنسب لـ', `من يريد نتيجة سريعة`, `من يخطط للمدى البعيد`],
    ['التكلفة', 'تختلف بحسب الاستخدام', 'تختلف بحسب الاستخدام'],
  ].slice(0, len(s.length, 3, 4, 5));
  return [`مقارنة موجزة بين **${a}** و**${b}**:`, `| الجانب | ${a} | ${b} |\n| --- | --- | --- |\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`, `**الخلاصة:** لا يوجد خيار أفضل بإطلاق؛ اختر بحسب هدفك وميزانيتك ووقتك.`].join('\n\n');
}

export function listOf(topic: string, th: Theme, s: GenSettings, r: R, kind: 'tips' | 'steps' | 'ideas'): string {
  const src = kind === 'steps' ? th.steps : th.points;
  const n = len(s.length, 3, 5, 7);
  const items = [...src, ...th.steps, ...th.cautions].map((x) => sub(x, topic));
  const head = kind === 'steps' ? `خطوات عملية بخصوص ${topic}` : kind === 'ideas' ? `أفكار حول ${topic}` : `نصائح بخصوص ${topic}`;
  return `## ${head}\n\n${items.slice(0, n).map((x, i) => `${i + 1}. ${x}`).join('\n')}\n\n${pick(VOICE[s.tone].close, r)}`;
}

export const dialectOut = (md: string, s: GenSettings) => applyDialect(md, s.dialect);
export { themeOf };
