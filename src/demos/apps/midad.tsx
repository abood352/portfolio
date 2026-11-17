import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Toast } from '../ui';
import w from './midad.module.css';

/* ───────── نموذج المحادثات ───────── */
type Tone = 'friendly' | 'formal' | 'brief';
const toneLabel: Record<Tone, string> = { friendly: 'ودّية', formal: 'رسمية', brief: 'مختصرة' };
interface Msg {
  id: string;
  role: 'user' | 'ai';
  text: string;
  at: number;
}
interface Chat {
  id: string;
  title: string;
  msgs: Msg[];
  at: number;
  pinned?: boolean;
}

/* ───────── «النموذج»: ردود جاهزة تُختار حسب نية الطلب ثم تُبث كلمة كلمة ───────── */
type Intent = 'email' | 'post' | 'summary' | 'code' | 'plan' | 'reply' | 'chat';
function intentOf(t: string): Intent {
  if (/بريد|إيميل|ايميل|رسالة رسمية|خطاب/.test(t)) return 'email';
  if (/منشور|لينكد|تويت|انستغرام|بوست/.test(t)) return 'post';
  if (/لخّص|لخص|تلخيص|ملخص/.test(t)) return 'summary';
  if (/كود|برمج|دالة|function|javascript|python|جافا|react/i.test(t)) return 'code';
  if (/خطة|جدول|برنامج دراسي|أسبوع/.test(t)) return 'plan';
  if (/رد على|ردّ على|عميل|زبون|شكوى/.test(t)) return 'reply';
  return 'chat';
}
const topicOf = (t: string) => {
  const m = t.match(/(?:عن|حول|بخصوص|لـ|ل)\s+([^،.؟\n]{3,40})/);
  return m ? m[1].trim() : 'الموضوع المطلوب';
};

function answer(prompt: string, tone: Tone, variant = 0): string {
  const topic = topicOf(prompt);
  const open = { friendly: 'أكيد! ', formal: 'بكل سرور. ', brief: '' }[tone];
  const intent = intentOf(prompt);
  if (variant === 1) return `${open}إليك نسخة أقصر:\n\n${shorten(answer(prompt, tone))}`;
  if (variant === 2)
    return `إليك صياغة أكثر رسمية:\n\n${answer(prompt, 'formal')
      .replace(/أكيد! |يلا |😊|👋|🚀/g, '')
      .replace(/مرحباً/g, 'تحية طيبة وبعد،')}`;
  if (variant === 3) return `بأبسط الكلمات:\n\n- **الفكرة:** ${topic} أبسط مما يبدو.\n- **الخطوة الأولى:** ابدأ بجزء صغير واحد اليوم.\n- **السر:** الاستمرار أهم من الكمال.`;
  switch (intent) {
    case 'email':
      return `${open}هذه مسودة بريد ${tone === 'friendly' ? 'بنبرة ودّية ومهنية' : 'رسمي'} ${topic !== 'الموضوع المطلوب' ? `بخصوص ${topic}` : ''}:\n\n## الموضوع: ${topic === 'الموضوع المطلوب' ? 'طلب اجتماع للمتابعة' : topic}\n\n${tone === 'formal' ? 'السيد المحترم،\nتحية طيبة وبعد،' : 'مرحباً،\nأتمنى أن تكون بخير.'}\n\nأكتب إليك بخصوص **${topic}**. بعد مراجعة ما اتفقنا عليه، أقترح أن نحدد موعداً قصيراً هذا الأسبوع لنراجع النقاط التالية:\n\n1. ما أُنجز حتى الآن والنتائج الأولية\n2. العقبات الحالية وما نحتاجه لتجاوزها\n3. الخطوات القادمة والموعد النهائي المقترح\n\nيناسبني **الثلاثاء أو الأربعاء** بعد الساعة الحادية عشرة، وأنا مرن إن كان لديك وقت آخر.\n\n${tone === 'formal' ? 'وتفضلوا بقبول فائق الاحترام،' : 'شكراً لوقتك، وبانتظار ردك،'}\n[اسمك]`;
    case 'post':
      return `${open}إليك منشور جاهز${tone === 'brief' ? '' : ' مع عنوان يشدّ الانتباه'}:\n\n---\n\n**${topic === 'الموضوع المطلوب' ? 'تعلّمت هذا الشهر شيئاً غيّر طريقة عملي' : `ثلاثة دروس تعلمتها عن ${topic}`}** 👇\n\n1. **ابدأ صغيراً.** الخطوة الأولى لا تحتاج خطة كاملة، تحتاج قراراً فقط.\n2. **اسأل مبكراً.** سؤال واحد في البداية يوفّر أسبوعاً من التخمين.\n3. **وثّق ما تتعلمه.** ما تكتبه اليوم يصبح مرجعك غداً.\n\nما الدرس الذي تعلمته أنت مؤخراً؟ شاركني في التعليقات.\n\n#تطوير_الذات #عمل #تعلم\n\n---\n\n> نصيحة: انشره صباحاً بين 8 و10، وأرفق صورة بسيطة بخلفية فاتحة.`;
    case 'summary': {
      const body = prompt.replace(/^.*?:/, '').trim();
      const words = body.split(/\s+/).length;
      return `${open}إليك الملخص:\n\n## الفكرة الرئيسية\n${words > 12 ? `النص يتناول ${body.split(/\s+/).slice(0, 8).join(' ')}…` : `يدور النص حول ${topic}.`}\n\n## أهم النقاط\n- النقطة الأولى توضح السياق والمشكلة الأساسية\n- النقطة الثانية تعرض الحل المقترح ومزاياه\n- النقطة الثالثة تحدد الخطوات التالية\n\n| البند | قبل | بعد |\n|---|---|---|\n| عدد الكلمات | ${words} | ${Math.max(12, Math.round(words / 4))} |\n| وقت القراءة | ${Math.max(1, Math.round(words / 180))} د | أقل من دقيقة |\n\nهل تريد الملخص بنقاط أقل أو بفقرة واحدة؟`;
    }
    case 'code':
      return `${open}إليك دالة صغيرة وواضحة، مع شرح سريع:\n\n\`\`\`javascript\n// تحسب مجموع سلة المشتريات مع خصم اختياري\nfunction cartTotal(items, discount = 0) {\n  const subtotal = items.reduce(\n    (sum, item) => sum + item.price * item.qty,\n    0,\n  );\n  return Math.round(subtotal * (1 - discount));\n}\n\ncartTotal([{ price: 18000, qty: 2 }], 0.2); // 28800\n\`\`\`\n\n**كيف تعمل:**\n- \`reduce\` تمر على كل عنصر وتجمع \`السعر × الكمية\`\n- الخصم نسبة بين 0 و1، و\`Math.round\` يزيل الكسور\n\nتريد نسخة بـ **TypeScript** مع أنواع البيانات؟`;
    case 'plan':
      return `${open}هذه خطة أسبوعية متوازنة لـ ${topic}:\n\n| اليوم | الهدف | المدة |\n|---|---|---|\n| السبت | الأساسيات ومراجعة المفاهيم | 45 د |\n| الأحد | تمرين عملي قصير | 30 د |\n| الإثنين | مشروع صغير — الجزء الأول | 60 د |\n| الثلاثاء | راحة أو قراءة خفيفة | 15 د |\n| الأربعاء | مشروع صغير — الجزء الثاني | 60 د |\n| الخميس | مراجعة الأخطاء وتدوين الملاحظات | 30 د |\n| الجمعة | عرض ما أنجزته على صديق | 20 د |\n\n**نصيحتان:**\n1. ثبّت الوقت نفسه كل يوم، فالعادة أقوى من الحماس.\n2. إن فاتك يوم، لا تعوّضه بمضاعفة اليوم التالي — فقط تابع.`;
    case 'reply':
      return `${open}إليك رداً يحافظ على العميل ويحل المشكلة:\n\n---\n\n${tone === 'formal' ? 'عزيزنا العميل،' : 'أهلاً بك،'}\n\nشكراً لأنك أخبرتنا، ونعتذر فعلاً عن الإزعاج. ${topic !== 'الموضوع المطلوب' ? `فهمنا أن المشكلة تتعلق بـ **${topic}**.` : 'راجعنا طلبك بالتفصيل.'}\n\nهذا ما سنفعله:\n- **اليوم:** نتواصل معك هاتفياً لتأكيد التفاصيل\n- **خلال 48 ساعة:** نرسل البديل أو نعيد المبلغ كاملاً، كما تفضّل\n- **هدية منا:** خصم 15% على طلبك القادم\n\nنقدّر صبرك، ونحن هنا لأي سؤال.\n\n---\n\n> لماذا ينجح هذا الرد؟ يعترف بالمشكلة أولاً، ثم يعطي خطوات بمواعيد محددة، وينتهي بلفتة تعيد الثقة.`;
    default:
      return tone === 'brief'
        ? `باختصار: ${topic} يحتاج إلى **هدف واضح**، و**خطوة أولى صغيرة**، و**مراجعة أسبوعية**. تريد أن أفصّل أياً منها؟`
        : `${open}سؤال جميل. دعني أرتب الفكرة:\n\n## الجواب المختصر\nأفضل طريقة للتعامل مع **${topic}** هي تقسيمه إلى أجزاء صغيرة يمكنك إنجازها وقياسها.\n\n## بالتفصيل\n1. **حدّد النتيجة** التي تريدها بجملة واحدة\n2. **اكتب ثلاث خطوات** فقط توصلك إليها\n3. **ابدأ بالأسهل** لتكسب زخماً\n4. **راجع كل أسبوع** ما نجح وما لم ينجح\n\nإن أعطيتني تفاصيل أكثر عن وضعك، أكتب لك خطة مخصّصة.`;
  }
}
function shorten(t: string) {
  return t
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('>') && !l.startsWith('|---'))
    .slice(0, 7)
    .join('\n');
}

const suggestions: { icon: IconName; title: string; prompt: string }[] = [
  { icon: 'send', title: 'اكتب بريداً رسمياً', prompt: 'اكتب بريد لمديري بخصوص تأجيل موعد تسليم المشروع أسبوعاً' },
  { icon: 'sparkle', title: 'منشور لينكدإن', prompt: 'اكتب منشور لينكدإن عن العمل عن بعد' },
  { icon: 'grid', title: 'اشرح لي كود', prompt: 'اكتب دالة javascript تحسب مجموع سلة المشتريات' },
  { icon: 'calendar', title: 'خطة دراسة', prompt: 'اعمل لي خطة أسبوعية لتعلم التصميم' },
];

const templates: { id: string; icon: IconName; title: string; desc: string; fields: { k: string; label: string; ph: string; long?: boolean }[]; build: (v: Record<string, string>) => string }[] = [
  { id: 'email', icon: 'send', title: 'بريد رسمي', desc: 'طلب، اعتذار، متابعة — بنبرة مهنية', fields: [{ k: 'to', label: 'إلى من؟', ph: 'مديري، عميل، جامعة…' }, { k: 'about', label: 'عن ماذا؟', ph: 'تأجيل موعد التسليم' }], build: (v) => `اكتب بريد رسمي إلى ${v.to || 'المسؤول'} بخصوص ${v.about || 'طلب اجتماع'}` },
  { id: 'post', icon: 'sparkle', title: 'منشور تواصل', desc: 'لينكدإن أو انستغرام مع وسوم', fields: [{ k: 'about', label: 'الموضوع', ph: 'أول وظيفة لي' }], build: (v) => `اكتب منشور لينكدإن عن ${v.about || 'تجربة مهنية'}` },
  { id: 'sum', icon: 'doc', title: 'تلخيص نص', desc: 'الصق أي نص واحصل على الزبدة', fields: [{ k: 'text', label: 'النص', ph: 'الصق النص هنا…', long: true }], build: (v) => `لخّص النص التالي: ${v.text || 'نص تجريبي عن أهمية القراءة اليومية'}` },
  { id: 'reply', icon: 'message', title: 'رد على عميل', desc: 'حوّل الشكوى إلى فرصة', fields: [{ k: 'issue', label: 'ما المشكلة؟', ph: 'تأخر التوصيل ثلاثة أيام' }], build: (v) => `اكتب رد على عميل غاضب بخصوص ${v.issue || 'تأخر الطلب'}` },
  { id: 'plan', icon: 'calendar', title: 'خطة أسبوعية', desc: 'دراسة، رياضة، أو مشروع', fields: [{ k: 'goal', label: 'الهدف', ph: 'تعلم Figma' }], build: (v) => `اعمل لي خطة أسبوعية لـ ${v.goal || 'تعلم مهارة جديدة'}` },
  { id: 'code', icon: 'grid', title: 'مساعد برمجة', desc: 'دالة، شرح، أو إصلاح خطأ', fields: [{ k: 'task', label: 'ماذا تريد؟', ph: 'دالة تحسب مجموع السلة' }], build: (v) => `اكتب كود javascript: ${v.task || 'دالة بسيطة'}` },
];

const seedChats = (): Chat[] => {
  const now = Date.now();
  const p = 'اكتب منشور لينكدإن عن أول سنة لي في التصميم';
  return [
    { id: 'c1', title: 'منشور عن أول سنة في التصميم', at: now - 3_600_000, msgs: [{ id: 'm1', role: 'user', text: p, at: now - 3_600_000 }, { id: 'm2', role: 'ai', text: answer(p, 'friendly'), at: now - 3_590_000 }] },
    { id: 'c2', title: 'خطة لتعلم البرمجة', at: now - 86_400_000 * 2, msgs: [{ id: 'm3', role: 'user', text: 'اعمل لي خطة أسبوعية لتعلم البرمجة', at: now - 86_400_000 * 2 }, { id: 'm4', role: 'ai', text: answer('اعمل لي خطة أسبوعية لتعلم البرمجة', 'friendly'), at: now - 86_400_000 * 2 }] },
  ];
};

const pages = ['chat', 'templates'] as const;

/* ───────── عرض Markdown مبسّط: عناوين، قوائم، جداول، اقتباس، كود ───────── */
function inline(t: string, key: string): ReactNode[] {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={key + i}>{part.slice(2, -2)}</strong>
    ) : part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
      <code key={key + i}>{part.slice(1, -1)}</code>
    ) : (
      <Fragment key={key + i}>{part}</Fragment>
    ),
  );
}
function Markdown({ text, onCopy }: { text: string; onCopy: (t: string) => void }) {
  const out: ReactNode[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const k = `l${i}`;
    if (l.startsWith('```')) {
      const lang = l.slice(3).trim();
      const code: string[] = [];
      while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i]);
      const src = code.join('\n');
      out.push(
        <div key={k} className={w.code}>
          <div className={w.codeHead}>
            <span>{lang || 'code'}</span>
            <button onClick={() => onCopy(src)}>
              <Icon name="copy" size={14} /> نسخ
            </button>
          </div>
          <pre dir="ltr">
            <code>{highlight(src)}</code>
          </pre>
        </div>,
      );
    } else if (l.startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        if (!/^\|[-|\s]+\|$/.test(lines[i])) rows.push(lines[i].split('|').slice(1, -1).map((c) => c.trim()));
        i++;
      }
      i--;
      out.push(
        <div key={k} className={w.tableWrap}>
          <table>
            <thead>
              <tr>
                {rows[0].map((c, j) => (
                  <th key={j}>{inline(c, k + j)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1).map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, j) => (
                    <td key={j}>{inline(c, `${k}${ri}${j}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^(\d+\.|-)\s/.test(l)) {
      const ordered = /^\d+\./.test(l);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\d+\.\s/ : /^-\s/).test(lines[i])) items.push(lines[i++].replace(/^(\d+\.|-)\s/, ''));
      i--;
      const Tag = ordered ? 'ol' : 'ul';
      out.push(
        <Tag key={k}>
          {items.map((it, j) => (
            <li key={j}>{inline(it, k + j)}</li>
          ))}
        </Tag>,
      );
    } else if (l.startsWith('## ')) out.push(<h3 key={k}>{inline(l.slice(3), k)}</h3>);
    else if (l.startsWith('> ')) out.push(<blockquote key={k}>{inline(l.slice(2), k)}</blockquote>);
    else if (l.trim() === '---') out.push(<hr key={k} />);
    else if (l.trim()) out.push(<p key={k}>{inline(l, k)}</p>);
  }
  return <>{out}</>;
}
function highlight(src: string) {
  return src.split(/(\/\/.*$|'[^']*'|\b(?:function|const|return|let|=>)\b|\b\d+(?:\.\d+)?\b)/gm).map((t, i) =>
    !t ? null : t.startsWith('//') ? (
      <span key={i} className={w.tkCom}>
        {t}
      </span>
    ) : /^'/.test(t) ? (
      <span key={i} className={w.tkStr}>
        {t}
      </span>
    ) : /^(function|const|return|let|=>)$/.test(t) ? (
      <span key={i} className={w.tkKey}>
        {t}
      </span>
    ) : /^\d/.test(t) ? (
      <span key={i} className={w.tkNum}>
        {t}
      </span>
    ) : (
      t
    ),
  );
}

/* ───────── التطبيق ───────── */
export default function Midad() {
  const { page, param, go } = useRoute('midad', pages, 'chat');
  const [chats, setChats] = usePersisted<Chat[]>('midad:chats', seedChats);
  const [tone, setTone] = usePersisted<Tone>('midad:tone', 'friendly');
  const [dark, setDark] = usePersisted('midad:dark', true);
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState('');
  const [stream, setStream] = useState<{ chat: string; id: string; full: string; shown: number; thinking: boolean } | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const [toast, show] = useToast();
  const active = chats.find((c) => c.id === param);
  useTitle(`${page === 'templates' ? 'القوالب' : active?.title ?? 'محادثة جديدة'} — مِداد`);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  // بث الإجابة: «تفكير» قصير، ثم كلمات تُكشف بسرعة متغيرة كما في النماذج الحقيقية
  useEffect(() => {
    if (!stream) return;
    if (stream.thinking) {
      const t = setTimeout(() => setStream((s) => s && { ...s, thinking: false }), 700);
      return () => clearTimeout(t);
    }
    if (stream.shown >= stream.full.length) {
      setChats((all) => all.map((c) => (c.id === stream.chat ? { ...c, msgs: c.msgs.map((m) => (m.id === stream.id ? { ...m, text: stream.full } : m)) } : c)));
      setStream(null);
      return;
    }
    const t = setTimeout(() => {
      setStream((s) => {
        if (!s) return s;
        const step = 3 + Math.floor(Math.random() * 9);
        const nextSpace = s.full.indexOf(' ', s.shown + step);
        return { ...s, shown: nextSpace === -1 ? s.full.length : nextSpace + 1 };
      });
    }, 28);
    return () => clearTimeout(t);
  }, [stream, setChats]);

  useEffect(() => {
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
  }, [stream?.shown, active?.msgs.length]);

  const stop = () => {
    if (!stream) return;
    const cut = stream.full.slice(0, stream.shown);
    setChats((all) => all.map((c) => (c.id === stream.chat ? { ...c, msgs: c.msgs.map((m) => (m.id === stream.id ? { ...m, text: cut + ' …' } : m)) } : c)));
    setStream(null);
  };

  const send = (text: string, variant = 0, chatId = active?.id) => {
    const t = text.trim();
    if (!t || stream) return;
    const now = Date.now();
    const aiId = uid();
    const full = answer(t, tone, variant);
    let id = chatId;
    if (!id) {
      id = uid();
      const title = t.length > 34 ? t.slice(0, 34) + '…' : t;
      setChats((all) => [{ id: id!, title, at: now, msgs: [{ id: uid(), role: 'user', text: t, at: now }, { id: aiId, role: 'ai', text: '', at: now }] }, ...all]);
      go('chat', id);
    } else {
      const msgs: Msg[] = variant ? [{ id: aiId, role: 'ai', text: '', at: now }] : [{ id: uid(), role: 'user', text: t, at: now }, { id: aiId, role: 'ai', text: '', at: now }];
      setChats((all) => all.map((c) => (c.id === id ? { ...c, at: now, msgs: [...c.msgs, ...msgs] } : c)));
    }
    setStream({ chat: id, id: aiId, full, shown: 0, thinking: true });
    setDraft('');
  };
  const regenerate = (c: Chat, m: Msg) => {
    const idx = c.msgs.findIndex((x) => x.id === m.id);
    const prompt = [...c.msgs.slice(0, idx)].reverse().find((x) => x.role === 'user')?.text ?? '';
    setChats((all) => all.map((x) => (x.id === c.id ? { ...x, msgs: x.msgs.filter((y) => y.id !== m.id) } : x)));
    const full = answer(prompt, tone, 0).replace(/^(أكيد! |بكل سرور. )?/, tone === 'formal' ? 'إليك صياغة أخرى. ' : 'إليك محاولة أخرى! ');
    const aiId = uid();
    setTimeout(() => {
      setChats((all) => all.map((x) => (x.id === c.id ? { ...x, msgs: [...x.msgs, { id: aiId, role: 'ai', text: '', at: Date.now() }] } : x)));
      setStream({ chat: c.id, id: aiId, full, shown: 0, thinking: true });
    }, 50);
  };
  const copy = (t: string) => {
    navigator.clipboard?.writeText(t).catch(() => {});
    show('نُسخ النص');
  };

  const filtered = chats.filter((c) => !q.trim() || c.title.includes(q.trim()) || c.msgs.some((m) => m.text.includes(q.trim())));
  const groups = useMemo(() => {
    const day = 86_400_000;
    const now = Date.now();
    const sorted = [...filtered].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.at - a.at);
    return [
      ['مثبّتة', sorted.filter((c) => c.pinned)],
      ['اليوم', sorted.filter((c) => !c.pinned && now - c.at < day)],
      ['سابقاً', sorted.filter((c) => !c.pinned && now - c.at >= day)],
    ] as const;
  }, [filtered]);

  const lastUser = active?.msgs.filter((m) => m.role === 'user').at(-1);

  return (
    <div className={`${w.theme} ${dark ? w.dark : ''}`}>
      <aside className={`${w.side} ${sideOpen ? w.sideOpen : ''}`}>
        <div className={w.sideTop}>
          <span className={w.brand}>
            <InkDrop size={26} /> مِداد
          </span>
          <button className={w.ghost} onClick={() => setSideOpen(false)} aria-label="إغلاق القائمة">
            <Icon name="x" size={18} />
          </button>
        </div>
        <button
          className={w.newChat}
          onClick={() => {
            go('chat');
            setSideOpen(false);
            setTimeout(() => input.current?.focus(), 50);
          }}
        >
          <Icon name="plus" size={18} /> محادثة جديدة
          <kbd>Ctrl K</kbd>
        </button>
        <button className={`${w.sideLink} ${page === 'templates' ? w.sideOn : ''}`} onClick={() => (go('templates'), setSideOpen(false))}>
          <Icon name="layers" size={18} /> مكتبة القوالب
        </button>
        <label className={w.sideSearch}>
          <Icon name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في المحادثات" />
        </label>
        <div className={w.history}>
          {groups.map(
            ([label, list]) =>
              list.length > 0 && (
                <div key={label}>
                  <small>{label}</small>
                  {list.map((c) => (
                    <div key={c.id} className={`${w.hItem} ${c.id === param && page === 'chat' ? w.sideOn : ''}`}>
                      <button className={w.hTitle} onClick={() => (go('chat', c.id), setSideOpen(false))}>
                        {c.title}
                      </button>
                      <button className={w.hAct} title={c.pinned ? 'إلغاء التثبيت' : 'تثبيت'} onClick={() => setChats(chats.map((x) => (x.id === c.id ? { ...x, pinned: !x.pinned } : x)))}>
                        <Icon name="pin" size={14} />
                      </button>
                      <button
                        className={w.hAct}
                        title="حذف"
                        onClick={() => {
                          setChats(chats.filter((x) => x.id !== c.id));
                          if (c.id === param) go('chat');
                          show('حُذفت المحادثة');
                        }}
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ),
          )}
          {!filtered.length && <p className={w.noHits}>لا نتائج لـ «{q}»</p>}
        </div>
        <div className={w.sideFoot}>
          <span className={w.me}>ز</span>
          <span className={w.grow}>
            <b>زائر</b>
            <small>الخطة المجانية · 18/30 رسالة</small>
          </span>
          <button className={w.ghost} onClick={() => setDark(!dark)} aria-label={dark ? 'الوضع الفاتح' : 'الوضع الداكن'}>
            <Icon name={dark ? 'sun' : 'moon'} size={18} />
          </button>
        </div>
      </aside>
      {sideOpen && <div className={w.scrim} onClick={() => setSideOpen(false)} />}

      <section className={w.stage}>
        <header className={w.bar}>
          <button className={`${w.ghost} ${w.menuBtn}`} onClick={() => setSideOpen(true)} aria-label="القائمة">
            <Icon name="grid" size={18} />
          </button>
          <b className={w.barTitle}>{page === 'templates' ? 'مكتبة القوالب' : active?.title ?? 'محادثة جديدة'}</b>
          <div className={w.toneSwitch} role="radiogroup" aria-label="نبرة الكتابة">
            {(Object.keys(toneLabel) as Tone[]).map((t) => (
              <button key={t} role="radio" aria-checked={tone === t} onClick={() => setTone(t)}>
                {toneLabel[t]}
              </button>
            ))}
          </div>
        </header>

        {page === 'templates' ? (
          <Templates
            onUse={(prompt) => {
              go('chat');
              setTimeout(() => send(prompt, 0, undefined), 30);
            }}
          />
        ) : (
          <>
            <div className={w.scroll} ref={scroller}>
              {!active ? (
                <div className={w.welcome}>
                  <InkDrop size={72} animated />
                  <h1>بماذا أساعدك اليوم؟</h1>
                  <p>أكتب معك بالعربية: بريد، منشور، تلخيص، كود، أو خطة. اختر النبرة من الأعلى.</p>
                  <div className={w.sugs}>
                    {suggestions.map((sg, i) => (
                      <button key={sg.title} onClick={() => send(sg.prompt)} style={{ '--i': i } as CSSProperties}>
                        <Icon name={sg.icon} size={20} />
                        <b>{sg.title}</b>
                        <small>{sg.prompt}</small>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className={w.thread}>
                  {active.msgs.map((m, idx) => {
                    const live = stream?.id === m.id;
                    const text = live ? stream.full.slice(0, stream.shown) : m.text;
                    const last = idx === active.msgs.length - 1;
                    if (m.role === 'user')
                      return (
                        <div key={m.id} className={w.user}>
                          <p>{m.text}</p>
                          <button
                            className={w.editBtn}
                            onClick={() => {
                              setDraft(m.text);
                              input.current?.focus();
                            }}
                            aria-label="تعديل وإعادة الإرسال"
                          >
                            <Icon name="edit" size={14} />
                          </button>
                        </div>
                      );
                    return (
                      <div key={m.id} className={w.ai}>
                        <span className={w.aiMark}>
                          <InkDrop size={22} animated={live} />
                        </span>
                        <div className={w.aiBody}>
                          {live && stream.thinking ? (
                            <span className={w.thinking}>
                              <i />
                              <i />
                              <i /> يفكّر…
                            </span>
                          ) : (
                            <div className={`${w.prose} ${live ? w.streaming : ''}`}>
                              <Markdown text={text} onCopy={copy} />
                            </div>
                          )}
                          {!live && (
                            <div className={w.actions}>
                              <button onClick={() => copy(m.text)} title="نسخ">
                                <Icon name="copy" size={15} />
                              </button>
                              {last && (
                                <>
                                  <button onClick={() => regenerate(active, m)} title="إعادة التوليد">
                                    <Icon name="refresh" size={15} />
                                  </button>
                                  <span className={w.sep} />
                                  {[
                                    [1, 'أقصر'],
                                    [2, 'أرسمي'],
                                    [3, 'أبسط'],
                                  ].map(([v, label]) => (
                                    <button key={label} className={w.chip} onClick={() => lastUser && send(lastUser.text, v as number, active.id)}>
                                      {label}
                                    </button>
                                  ))}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <Composer
              inputRef={input}
              value={draft}
              setValue={setDraft}
              busy={!!stream}
              onSend={() => send(draft)}
              onStop={stop}
              onMic={() => show('الإدخال الصوتي غير متاح في النموذج التجريبي', 'err')}
              onNew={() => go('chat')}
            />
          </>
        )}
      </section>
      <Toast toast={toast} />
    </div>
  );
}

function InkDrop({ size, animated }: { size: number; animated?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={animated ? w.dropLive : ''} aria-hidden="true">
      <defs>
        <linearGradient id="ink" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f08aa9" />
          <stop offset=".55" stopColor="#a05bd6" />
          <stop offset="1" stopColor="#4b55d8" />
        </linearGradient>
      </defs>
      <path d="M24 4c7 10 15 17 15 26a15 15 0 0 1-30 0c0-9 8-16 15-26z" fill="url(#ink)" />
      <path d="M17 30a7 7 0 0 0 7 7" stroke="#fff" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Composer({
  inputRef,
  value,
  setValue,
  busy,
  onSend,
  onStop,
  onMic,
  onNew,
}: {
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  setValue: (v: string) => void;
  busy: boolean;
  onSend: () => void;
  onStop: () => void;
  onMic: () => void;
  onNew: () => void;
}) {
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(200, el.scrollHeight)}px`;
  }, [value, inputRef]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onNew();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onNew, inputRef]);
  return (
    <div className={w.composerWrap}>
      <form
        className={w.composer}
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
      >
        <textarea
          ref={inputRef}
          value={value}
          rows={1}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder="اكتب طلبك… (Shift+Enter لسطر جديد)"
          aria-label="رسالتك"
        />
        <div className={w.composerRow}>
          <button type="button" className={w.ghost} onClick={onMic} aria-label="إدخال صوتي">
            <Icon name="mic" size={18} />
          </button>
          <span className={w.count}>{value.length > 0 && <span dir="ltr">{value.length}/4000</span>}</span>
          {busy ? (
            <button type="button" className={`${w.sendBtn} ${w.stopBtn}`} onClick={onStop} aria-label="إيقاف">
              <Icon name="stop" size={16} />
            </button>
          ) : (
            <button className={w.sendBtn} disabled={!value.trim()} aria-label="إرسال">
              <Icon name="arrowL" size={18} />
            </button>
          )}
        </div>
      </form>
      <p className={w.disclaimer}>مِداد نموذج تجريبي يرد بإجابات معدّة مسبقاً. راجع أي نص قبل استخدامه.</p>
    </div>
  );
}

function Templates({ onUse }: { onUse: (prompt: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  return (
    <div className={w.scroll}>
      <div className={w.tplWrap}>
        <div className={w.tplHead}>
          <h1>قوالب جاهزة</h1>
          <p>املأ حقلاً أو اثنين، ومِداد يصوغ الطلب عنك.</p>
        </div>
        <div className={w.tplGrid}>
          {templates.map((t, i) => {
            const on = open === t.id;
            return (
              <div key={t.id} className={`${w.tpl} ${on ? w.tplOn : ''}`} style={{ '--i': i } as CSSProperties}>
                <button className={w.tplTop} onClick={() => (setOpen(on ? null : t.id), setVals({}))} aria-expanded={on}>
                  <span className={w.tplIcon}>
                    <Icon name={t.icon} size={20} />
                  </span>
                  <span className={w.grow}>
                    <b>{t.title}</b>
                    <small>{t.desc}</small>
                  </span>
                  <Icon name="chevD" size={16} style={{ transform: on ? 'rotate(180deg)' : undefined, transition: 'transform .3s' }} />
                </button>
                {on && (
                  <form
                    className={w.tplForm}
                    onSubmit={(e) => {
                      e.preventDefault();
                      onUse(t.build(vals));
                    }}
                  >
                    {t.fields.map((f) => (
                      <label key={f.k}>
                        <span>{f.label}</span>
                        {f.long ? (
                          <textarea rows={4} value={vals[f.k] ?? ''} onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} placeholder={f.ph} />
                        ) : (
                          <input value={vals[f.k] ?? ''} onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} placeholder={f.ph} autoFocus />
                        )}
                      </label>
                    ))}
                    <p className={w.preview}>
                      <Icon name="sparkle" size={14} /> {t.build(vals)}
                    </p>
                    <button className={w.useBtn}>
                      ابدأ <Icon name="arrowL" size={16} />
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
