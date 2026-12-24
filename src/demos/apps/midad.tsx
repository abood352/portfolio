import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/almarai/800.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { arCount } from '../gulf';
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
  tone?: Tone;
}
interface Chat {
  id: string;
  title: string;
  msgs: Msg[];
  at: number;
  pinned?: boolean;
}

/* ───────── بيانات المرسل ───────── */
interface Me {
  name: string;
  business: string;
  phone: string;
  signature: string;
}
const defaultMe: Me = { name: 'سلمان العتيبي', business: 'مؤسسة سطر للتوريدات', phone: '', signature: '' };
const signOff = (me: Me) =>
  me.signature.trim() || [me.name || '[اسمك]', me.business || '[اسم النشاط]', me.phone || '[رقم الهاتف]'].join('\n');

/* ───────── صياغة المسودات من قوالب جاهزة حسب نية الطلب ───────── */
type Intent = 'remind' | 'email' | 'post' | 'summary' | 'code' | 'plan' | 'reply' | 'note';
function intentOf(t: string): Intent {
  // the instruction comes before the first colon, so pasted text never changes the intent
  const head = t.split(':')[0];
  if (/^\s*(لخّص|لخص|تلخيص|ملخص)/.test(head)) return 'summary';
  if (/^\s*(ذكّر|ذكر |تذكير)|تذكير بدفعة|دفعة متأخرة/.test(head)) return 'remind';
  if (/رد على|ردّ على|عميل|زبون|شكوى/.test(head)) return 'reply';
  if (/منشور|لينكد|تويت|انستغرام|بوست/.test(head)) return 'post';
  if (/بريد|إيميل|ايميل|رسالة رسمية|خطاب|عرض سعر|اعتذار/.test(head)) return 'email';
  if (/كود|برمج|دالة|function|javascript|python/i.test(head)) return 'code';
  if (/خطة|جدول|أسبوع/.test(head)) return 'plan';
  return 'note';
}
// prepositions must be whole words: the final letter of «اعمل» is not «ل»
const topicOf = (t: string) => {
  const m = t.match(/(?:^|\s)(?:عن|حول|بخصوص|بشأن|لـ|ل)\s+([^،؟\n]{3,60})/) ?? t.match(/(?:^|\s)ل(تعلم\s[^،؟\n]{2,50})/);
  return m ? m[1].replace(/[.\s]+$/, '') : '';
};

const stopWords = new Set(['في', 'من', 'على', 'إلى', 'الى', 'عن', 'أن', 'ان', 'إن', 'التي', 'الذي', 'هذا', 'هذه', 'ذلك', 'مع', 'ما', 'لا', 'كان', 'قد', 'أو', 'ثم', 'كل', 'بعد', 'قبل', 'هو', 'هي', 'لم', 'لن']);
const wordsOf = (t: string) => t.split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x));
const stem = (x: string) => x.replace(/[^\p{L}\p{N}]/gu, '').replace(/^(و|ف|ب)?ال/, '');
const count = (n: number) => arCount(n, 'كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة');

/** Extractive summary: the three sentences with the most frequent words, kept in their original order. */
function summarize(body: string): string {
  const total = wordsOf(body).length;
  if (total < 40) return '## لم يُلخّص النص\nطول النص المرسل ' + count(total) + '. الصق 40 كلمة أو أكثر.';
  const freq = new Map<string, number>();
  wordsOf(body).map(stem).filter((x) => x.length > 2 && !stopWords.has(x)).forEach((x) => freq.set(x, (freq.get(x) ?? 0) + 1));
  const sentences = body.split(/(?:[.!؟?]+(?=\s|$)|\n)+/).map((x) => x.trim()).filter((x) => wordsOf(x).length > 2);
  const top = sentences
    .map((text, i) => {
      const ws = wordsOf(text).map(stem);
      return { text, i, score: ws.reduce((n, x) => n + (freq.get(x) ?? 0), 0) / Math.sqrt(ws.length) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .sort((a, b) => a.i - b.i);
  const kept = top.reduce((n, x) => n + wordsOf(x.text).length, 0);
  return '## أهم الجمل\n' + top.map((x) => '- ' + x.text).join('\n') + '\n\nالأصل ' + count(total) + '، والملخص ' + count(kept) + '.';
}

function reminder(customer: string, invoice: string, amount: string, due: string, me: Me): string {
  const late = due ? daysBetween(due, todayIso()) : 0;
  const days = arCount(Math.abs(late), 'يوم واحد', 'يومين', 'أيام', 'يوماً');
  const state = !due ? 'تاريخ استحقاقها [تاريخ الاستحقاق]' : late > 0 ? 'استحقت بتاريخ ' + due + ' ومتأخرة ' + days : late === 0 ? 'تستحق اليوم' : 'تستحق بعد ' + days;
  const body =
    late > 14
      ? 'لم يصلنا سداد المبلغ حتى الآن. نرجو التحويل قبل [الموعد]، أو الرد بموعد السداد. بعده نوقف الطلبات الآجلة إلى حين التسوية.'
      : 'ربما فاتكم الموعد وسط الأعمال. نرجو التحويل عند أقرب فرصة، وإن كان قد تم فأرسلوا لنا إيصال التحويل.';
  return '## الموضوع: تذكير بالفاتورة ' + invoice + '\n\nالسادة ' + customer + '،\nالسلام عليكم،\n\nالفاتورة ' + invoice + ' بقيمة **' + amount + ' ر.س** ' + state + '.\n\n' + body + '\n\nمع التحية،\n' + signOff(me);
}

function codeFor(task: string): string {
  const snippets: [RegExp, string][] = [
    [/ضريبة/, "// adds 15% VAT and rounds to halalas\nfunction withVat(amount) {\n  return Math.round(amount * 1.15 * 100) / 100;\n}\n\nwithVat(200); // 230"],
    [/سلة|مجموع/, "// cart total in SAR\nfunction cartTotal(items) {\n  return items.reduce((sum, item) => sum + item.price * item.qty, 0);\n}\n\ncartTotal([{ price: 45, qty: 2 }]); // 90"],
    [/جوال|هاتف|رقم/, "// Saudi mobile: 05 followed by 8 digits\nfunction isMobile(value) {\n  return /^05\\d{8}$/.test(value);\n}"],
    [/تاريخ|أيام|تأخر/, "// whole days between two ISO dates\nfunction daysBetween(from, to) {\n  return Math.round((new Date(to) - new Date(from)) / 86400000);\n}"],
  ];
  const hit = snippets.find(([re]) => re.test(task));
  const fence = String.fromCharCode(96).repeat(3);
  if (hit) return '## ' + task + '\n\n' + fence + 'javascript\n' + hit[1] + '\n' + fence;
  return '## لا يوجد قالب جاهز لهذه المهمة\nالمهمة: ' + task + '\n\nالقوالب المتاحة: مجموع السلة، ضريبة القيمة المضافة، التحقق من رقم الجوال، عدد الأيام بين تاريخين.';
}

function answer(prompt: string, tone: Tone, me: Me): string {
  const topic = topicOf(prompt);
  const hello = tone === 'formal' ? 'السلام عليكم ورحمة الله،' : 'مرحباً،';
  const bye = tone === 'formal' ? 'وتفضلوا بقبول فائق الاحترام،' : 'مع التحية،';
  switch (intentOf(prompt)) {
    case 'summary':
      return summarize(prompt.slice(prompt.indexOf(':') + 1).trim());
    case 'remind':
      return reminder(
        prompt.match(/^ذكّر\s+(.+?)\s+بدفعة/)?.[1] ?? '[اسم العميل]',
        prompt.match(/الفاتورة\s+([A-Za-z0-9][\w/-]*)/)?.[1] ?? prompt.match(/INV-[\w-]+/)?.[0] ?? '[رقم الفاتورة]',
        prompt.match(/بقيمة\s+([\d,.]*\d)/)?.[1] ?? '[المبلغ]',
        prompt.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '',
        me,
      );
    case 'email': {
      const to = prompt.match(/(?:إلى\s+|\sل(?=مدير))(.+?)\s+بخصوص/)?.[1];
      const subject = topic || '[موضوع الرسالة]';
      return '## الموضوع: ' + subject + '\n\n' + (to ? 'إلى ' + to + '،\n' : '') + hello + '\n\nأكتب إليكم بخصوص ' + subject + '.\n\nالتفاصيل: [ما حدث أو ما تطلبه]\n\nأرجو الرد قبل [الموعد] لنرتب الخطوة التالية.\n\n' + bye + '\n' + signOff(me);
    }
    case 'reply':
      return hello + '\n\nنعتذر عن ' + (topic || 'ما حدث') + '.\n\nراجعنا طلبكم رقم [رقم الطلب]، والموعد الجديد هو [الموعد]. التعويض: [التعويض].\n\nإن كان الموعد لا يناسبكم فأبلغونا لنرتب بديلاً.\n\n' + bye + '\n' + signOff(me);
    case 'post':
      return (topic || '[عنوان المنشور]') + '\n\n' + (me.business || '[اسم النشاط]') + ' تبلغكم بالتفاصيل:\n- التاريخ: [من ... إلى ...]\n- الأوقات: [ساعات العمل]\n- للتواصل: ' + (me.phone || '[رقم الهاتف]');
    case 'code':
      return codeFor(prompt.replace(/^[^:]*:\s*/, ''));
    case 'plan':
      return '## خطة أسبوع: ' + (topic || '[الهدف]') + '\n\n| اليوم | المهمة | المدة |\n|---|---|---|\n| الأحد | تحديد النتيجة المطلوبة | 30 دقيقة |\n| الإثنين | جمع المراجع والأدوات | 45 دقيقة |\n| الثلاثاء | تطبيق أول | 60 دقيقة |\n| الأربعاء | تصحيح الأخطاء | 45 دقيقة |\n| الخميس | تطبيق ثانٍ ومتابعة | 60 دقيقة |';
    default:
      return hello + '\n\nبخصوص ' + (topic || prompt.trim()) + ':\n\n[التفاصيل]\n\n' + bye + '\n' + signOff(me);
  }
}

/* ───────── تعديلات على المسودة الحالية ───────── */
const formalPairs: [string, string][] = [
  ['مرحباً،', 'السلام عليكم ورحمة الله،'],
  ['مع التحية،', 'وتفضلوا بقبول فائق الاحترام،'],
  ['نعتذر عن', 'نتقدم إليكم بالاعتذار عن'],
  ['أرجو الرد', 'نأمل التكرم بالرد'],
  ['نرجو التحويل', 'نأمل التكرم بالتحويل'],
  ['أكتب إليكم', 'نكتب إليكم'],
];
const swap = (t: string, pairs: [string, string][]) => pairs.reduce((s, [a, b]) => s.split(a).join(b), t);
const rewrites: { label: string; tone: Tone; run: (t: string) => string }[] = [
  {
    label: 'أقصر',
    tone: 'brief',
    run: (t) => {
      // keep subject, greeting, first body paragraph and signature
      const blocks = t.split('\n\n');
      const body = blocks[0].startsWith('## ') ? 3 : 2;
      return blocks.length > body + 1 ? [...blocks.slice(0, body), blocks[blocks.length - 1]].join('\n\n') : t;
    },
  },
  { label: 'أرسمي', tone: 'formal', run: (t) => swap(t, formalPairs) },
  { label: 'أبسط', tone: 'friendly', run: (t) => swap(t, [...formalPairs.map(([a, b]): [string, string] => [b, a]), ['إلى حين التسوية', 'حتى السداد'], ['عند أقرب فرصة', 'قريباً']]) },
];

/* ───────── تصدير المسودة كنص عادي ───────── */
const subjectOf = (t: string, fallback: string) => t.match(/^## الموضوع: (.+)$/m)?.[1] ?? fallback;
const plain = (t: string) =>
  t
    .split('\n')
    .filter((l) => !l.startsWith('## الموضوع:') && !l.startsWith(String.fromCharCode(96).repeat(3)) && !/^\|[-|\s]+\|$/.test(l))
    .map((l) => (l.startsWith('|') ? l.split('|').map((c) => c.trim()).filter(Boolean).join('، ') : l.replace(/^## /, '')))
    .join('\n')
    .trim();
const forWhatsApp = (t: string) => plain(t).replace(/\*\*/g, '*');
function downloadTxt(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]/g, ' ') + '.txt';
  a.click();
  URL.revokeObjectURL(url);
}

const suggestions: { title: string; prompt: string }[] = [
  { title: 'بريد لمديرك', prompt: 'اكتب بريد إلى مديري بخصوص تأجيل تسليم جرد المستودع أسبوعاً' },
  { title: 'إعلان للمحل', prompt: 'اكتب منشور عن دوام رمضان في المحل' },
  { title: 'رد على زبون', prompt: 'اكتب رد على زبون بخصوص تأخر الطلبية 2417 يومين' },
  { title: 'تذكير بدفعة', prompt: 'ذكّر مكتبة الواحة بدفعة الفاتورة INV-0938 بقيمة 1,284.50' },
];

type Field = { k: string; label: string; ph: string; long?: boolean; type?: string };
const templates: { id: string; title: string; fields: Field[]; build: (v: Record<string, string>) => string }[] = [
  { id: 'email', title: 'بريد رسمي', fields: [{ k: 'to', label: 'المرسل إليه', ph: 'مديري، قسم المشتريات' }, { k: 'about', label: 'الموضوع', ph: 'تأجيل موعد التسليم' }], build: (v) => 'اكتب بريد رسمي إلى ' + (v.to || '[المرسل إليه]') + ' بخصوص ' + (v.about || '[الموضوع]') },
  { id: 'remind', title: 'تذكير بدفعة', fields: [{ k: 'who', label: 'العميل', ph: 'مكتبة الواحة' }, { k: 'no', label: 'رقم الفاتورة', ph: 'INV-0938' }, { k: 'amount', label: 'المبلغ (ر.س)', ph: '1,284.50' }, { k: 'due', label: 'تاريخ الاستحقاق', ph: '', type: 'date' }], build: (v) => 'ذكّر ' + (v.who || '[اسم العميل]') + ' بدفعة الفاتورة ' + (v.no || '[رقم الفاتورة]') + ' بقيمة ' + (v.amount || '[المبلغ]') + ' ر.س، استحقاقها ' + (v.due || '[التاريخ]') },
  { id: 'reply', title: 'رد على عميل', fields: [{ k: 'issue', label: 'المشكلة', ph: 'تأخر التوصيل ثلاثة أيام' }], build: (v) => 'اكتب رد على عميل بخصوص ' + (v.issue || 'تأخر الطلب') },
  { id: 'sum', title: 'تلخيص نص', fields: [{ k: 'text', label: 'النص (40 كلمة أو أكثر)', ph: 'الصق النص هنا', long: true }], build: (v) => 'لخّص النص التالي: ' + (v.text || '') },
  { id: 'post', title: 'إعلان أو منشور', fields: [{ k: 'about', label: 'الموضوع', ph: 'دوام العيد' }], build: (v) => 'اكتب منشور عن ' + (v.about || '[الموضوع]') },
  { id: 'plan', title: 'خطة أسبوعية', fields: [{ k: 'goal', label: 'الهدف', ph: 'ترتيب المستودع' }], build: (v) => 'اعمل لي خطة أسبوعية عن ' + (v.goal || '[الهدف]') },
  { id: 'code', title: 'دالة برمجية', fields: [{ k: 'task', label: 'المهمة', ph: 'حساب ضريبة القيمة المضافة' }], build: (v) => 'اكتب كود javascript: ' + (v.task || 'مجموع السلة') },
];

const seedChats = (): Chat[] => {
  const now = Date.now();
  const min = 60_000;
  const day = 86_400_000;
  const chat = (id: string, title: string, ago: number, prompt: string, reply: string, pinned?: boolean, tone: Tone = 'friendly'): Chat => ({
    id,
    title,
    pinned,
    at: now - ago,
    msgs: [
      { id: id + 'u', role: 'user', text: prompt, at: now - ago },
      { id: id + 'a', role: 'ai', text: reply, at: now - ago, tone },
    ],
  });
  const due = addDays(todayIso(), -12);
  const remind = 'ذكّر مكتبة الواحة بدفعة الفاتورة INV-0938 بقيمة 1,284.50 ر.س، استحقاقها ' + due;
  const sign = signOff(defaultMe);
  // a long request, stopped while the draft was still being written
  const order = 'اكتب بريد رسمي إلى مدير المشتريات في شركة الأفق بخصوص تعديل كمية أمر الشراء PO-3381 قبل الشحن';
  const full = answer(order, 'formal', defaultMe);
  const partial = full.slice(0, full.indexOf('كمية', full.indexOf('أكتب')) + 4) + ' …';
  return [
    chat('c1', 'رد على أم عبد الرحمن: طلبية 2417 تأخرت يومين', 40 * min, 'اكتب رد على أم عبد الرحمن، طلبية 2417 تأخرت يومين', 'مرحباً أم عبد الرحمن،\n\nنعتذر عن تأخر الطلبية 2417 يومين.\n\nالموعد الجديد للتسليم هو [الموعد]، والتعويض: [التعويض].\n\nإن كان الموعد لا يناسبك فأبلغينا لنرتب بديلاً.\n\nمع التحية،\n' + sign),
    chat('c2', 'عرض سعر لمطبعة الشام الحديثة، 1,500 بروشور', 5 * 60 * min, 'اكتب عرض سعر لمطبعة الشام الحديثة، 1,500 بروشور', '## الموضوع: عرض سعر 1,500 بروشور\n\nالسادة مطبعة الشام الحديثة،\nالسلام عليكم،\n\nنقدم لكم عرض السعر التالي:\n- الكمية: 1,500 بروشور\n- المقاس والورق: [المقاس والوزن]\n- سعر النسخة: [السعر] ر.س، تضاف ضريبة القيمة المضافة 15%\n- التسليم: [الموعد]\n\nالعرض صالح حتى [التاريخ].\n\nمع التحية،\n' + sign, true, 'formal'),
    chat('c3', 'تذكير دفعة متأخرة، فاتورة INV-0938 بقيمة 1,284.50', day, remind, answer(remind, 'friendly', defaultMe)),
    chat('c7', order.slice(0, 60) + '…', 2 * day + 7 * 60 * min, order, partial, false, 'formal'),
    chat('c4', 'اعتذار عن تأجيل اجتماع الأحد', 4 * day, 'اكتب اعتذار عن تأجيل اجتماع الأحد', '## الموضوع: تأجيل اجتماع الأحد\n\nمرحباً،\n\nأعتذر عن تأجيل اجتماع الأحد بسبب [السبب].\n\nأقترح يوم [اليوم] الساعة [الوقت]. إن لم يناسبك فأرسل الوقت الأقرب لك.\n\nمع التحية،\n' + sign),
    chat('c5', 'منشور: دوام رمضان في المحل', 9 * day, 'اكتب منشور عن دوام رمضان في المحل', 'دوام رمضان في المحل\n\n- صباحاً: من 10 إلى 3\n- مساءً: من 9 إلى 1 بعد منتصف الليل\n- الجمعة: المساء فقط\n\nطلبات الطباعة المستعجلة تُستلم قبل [الموعد].'),
    chat('c6', 'ملخص اجتماع المورد', 19 * day, 'اكتب ملخص متابعة بعد اجتماع المورد', '## الموضوع: متابعة اجتماع المورد\n\nمرحباً،\n\nاتفقنا في الاجتماع على التالي:\n- توريد ورق A4 على دفعتين\n- الدفعة الأولى تصل [الموعد]\n- الأسعار ثابتة حتى [التاريخ]\n\nللتأكيد يرجى الرد على هذه الرسالة أو الاتصال على [رقم الهاتف].\n\nمع التحية،\n' + defaultMe.name),
  ];
};

const pages = ['chat', 'templates', 'me'] as const;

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

// history rows show the time for today and the day otherwise
const dayFmt = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
const rowDate = (at: number) => (new Date(at).toDateString() === new Date().toDateString() ? timeFmt : dayFmt).format(at);

/* ───────── التطبيق ───────── */
export default function Midad() {
  const { page, param, go } = useRoute('midad', pages, 'chat');
  const [chats, setChats] = usePersisted<Chat[]>('midad:chats:v2', seedChats);
  const [tone, setTone] = usePersisted<Tone>('midad:tone', 'friendly');
  const [me, setMe] = usePersisted<Me>('midad:me', defaultMe);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [resend, setResend] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ text: string; chats: Chat[] } | null>(null);
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState('');
  const [stream, setStream] = useState<{ chat: string; id: string; full: string; shown: number; thinking: boolean } | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const [toast, show] = useToast();
  const active = chats.find((c) => c.id === param);
  const heading = page === 'templates' ? 'القوالب' : page === 'me' ? 'بياناتي' : active?.title ?? 'مسودة جديدة';
  useTitle(`${heading} | مِداد`);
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
    setChats((all) => all.map((c) => (c.id === stream.chat ? { ...c, msgs: c.msgs.map((m) => (m.id === stream.id ? { ...m, text: cut.trim() ? cut + ' …' : '' } : m)) } : c)));
    setStream(null);
  };

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(t);
  }, [undo]);

  const newDraft = () => {
    go('chat');
    setDraft('');
    setResend(null);
    setSideOpen(false);
    setTimeout(() => input.current?.focus(), 50);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault();
        newDraft();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const send = (text: string, chatId = active?.id) => {
    const t = text.trim().slice(0, 4000);
    if (!t || stream) return;
    const now = Date.now();
    const aiId = uid();
    const replaces = !!resend && !!chats.find((c) => c.id === chatId)?.msgs.some((m) => m.id === resend);
    // an older snapshot must not undo past this message
    setUndo(replaces ? { text: 'استُبدل الطلب', chats } : null);
    const full = answer(t, tone, me);
    const msgs: Msg[] = [
      { id: uid(), role: 'user', text: t, at: now },
      { id: aiId, role: 'ai', text: '', at: now, tone },
    ];
    let id = chatId;
    if (!id) {
      id = uid();
      const title = t.length > 60 ? t.slice(0, 60) + '…' : t;
      setChats((all) => [{ id: id!, title, at: now, msgs }, ...all]);
      go('chat', id);
    } else {
      setChats((all) =>
        all.map((c) => {
          if (c.id !== id) return c;
          // an edited request replaces itself and everything after it
          const cut = resend ? c.msgs.findIndex((m) => m.id === resend) : -1;
          return { ...c, at: now, msgs: [...(cut >= 0 ? c.msgs.slice(0, cut) : c.msgs), ...msgs] };
        }),
      );
    }
    setStream({ chat: id, id: aiId, full, shown: 0, thinking: true });
    setDraft('');
    setResend(null);
  };
  const setText = (chatId: string, msgId: string, text: string, next?: Tone) =>
    setChats((all) => all.map((c) => (c.id === chatId ? { ...c, msgs: c.msgs.map((m) => (m.id === msgId ? { ...m, text, tone: next ?? m.tone } : m)) } : c)));
  // writes a draft that was stopped before its first word
  const retry = (chat: Chat, idx: number) => {
    const request = chat.msgs[idx - 1];
    const m = chat.msgs[idx];
    if (stream || !request) return;
    setStream({ chat: chat.id, id: m.id, full: answer(request.text, m.tone ?? tone, me), shown: 0, thinking: true });
  };
  const removeChats = (next: Chat[], text: string) => {
    setUndo({ text, chats });
    setChats(next);
    if (!next.some((c) => c.id === param) && page === 'chat' && param) go('chat');
  };
  // seeded chats have ids c1..c7 and the sender profile starts filled; the visitor's own stay
  useStartBlank(() => {
    const seeded = (id: string) => /^c\d$/.test(id);
    setStream(null);
    setUndo(null);
    setEditing(null);
    setResend(null);
    setChats((all) => all.filter((c) => !seeded(c.id)));
    setMe((v) => (v.name === defaultMe.name && v.business === defaultMe.business ? { ...v, name: '', business: '' } : v));
    if (page === 'chat' && seeded(param)) go('chat');
  });
  const copy = (t: string) => {
    if (!navigator.clipboard) return show('تعذر النسخ في هذا المتصفح', 'err');
    navigator.clipboard.writeText(t).then(
      () => show('نُسخ النص'),
      () => show('تعذر النسخ', 'err'),
    );
  };

  const filtered = chats.filter((c) => !q.trim() || c.title.includes(q.trim()) || c.msgs.some((m) => m.text.includes(q.trim())));
  const messages = chats.reduce((n, c) => n + c.msgs.length, 0);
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

  const composer = <Composer inputRef={input} value={draft} setValue={setDraft} busy={!!stream} onSend={() => send(draft)} onStop={stop} />;

  return (
    <div className={w.theme}>
      <aside className={`${w.side} ${sideOpen ? w.sideOpen : ''}`}>
        <div className={w.sideTop}>
          <span className={w.brand}>
            مِداد
          </span>
          <button className={w.ghost} onClick={() => setSideOpen(false)} aria-label="إغلاق القائمة">
            <Icon name="x" size={18} />
          </button>
        </div>
        <button className={w.newChat} onClick={newDraft}>
          <Icon name="plus" size={16} /> مسودة جديدة
          <kbd>Ctrl K</kbd>
        </button>
        <button className={`${w.sideLink} ${page === 'templates' ? w.sideOn : ''}`} onClick={() => (go('templates'), setSideOpen(false))}>
          مكتبة القوالب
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
                    <div key={c.id} className={`${w.hItem} ${c.id === param && page === 'chat' ? w.current : ''}`}>
                      <button className={w.hTitle} aria-current={c.id === param && page === 'chat' ? 'page' : undefined} onClick={() => (go('chat', c.id), setSideOpen(false))}>
                        {c.title}
                      </button>
                      <span className={w.hDate}>{rowDate(c.at)}</span>
                      <span className={w.hActs}>
                        <button className={w.hAct} title={c.pinned ? 'إلغاء التثبيت' : 'تثبيت'} aria-label={(c.pinned ? 'ألغِ تثبيت ' : 'ثبّت ') + c.title} onClick={() => setChats(chats.map((x) => (x.id === c.id ? { ...x, pinned: !x.pinned } : x)))}>
                          <Icon name="pin" size={14} />
                        </button>
                        <button className={w.hAct} title="حذف" aria-label={'احذف ' + c.title} onClick={() => removeChats(chats.filter((x) => x.id !== c.id), 'حُذفت المحادثة')}>
                          <Icon name="trash" size={14} />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              ),
          )}
          {!filtered.length && <p className={w.noHits}>{chats.length ? 'لا نتائج لـ «' + q + '»' : 'لا توجد محادثات. ابدأ مسودة جديدة.'}</p>}
        </div>
        <div className={w.sideFoot}>
          <button className={w.profile} onClick={() => (go('me'), setSideOpen(false))}>
            <b>{me.name || 'أضف اسمك'}</b>
            <span>بياناتي</span>
          </button>
          <p>
            {arCount(chats.length, 'محادثة واحدة', 'محادثتان', 'محادثات', 'محادثة')}، {arCount(messages, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة')}
          </p>
        </div>
      </aside>
      {sideOpen && <div className={w.scrim} onClick={() => setSideOpen(false)} />}

      <section className={w.stage}>
        <header className={w.bar}>
          <button className={w.menuBtn} onClick={() => setSideOpen(true)}>
            القائمة
          </button>
          <b className={w.barTitle}>{heading}</b>
          <div className={w.toneSwitch} role="radiogroup" aria-label="نبرة الكتابة">
            {(Object.keys(toneLabel) as Tone[]).map((t) => (
              <button key={t} role="radio" aria-checked={tone === t} onClick={() => setTone(t)}>
                {toneLabel[t]}
              </button>
            ))}
          </div>
        </header>

        {page === 'me' ? (
          <Profile key={me.name + me.business} me={me} onSave={(v) => (setMe(v), show('حُفظت بياناتك'))} />
        ) : page === 'templates' ? (
          <Templates
            onUse={(prompt) => {
              go('chat');
              setTimeout(() => send(prompt, ''), 30);
            }}
          />
        ) : (
          <>
            <div className={w.scroll} ref={scroller}>
              {!active ? (
                <div className={w.welcome}>
                  <h1>ماذا تريد أن تكتب؟</h1>
                  {composer}
                  <ul className={w.sugs}>
                    {suggestions.map((sg) => (
                      <li key={sg.title}>
                        <button onClick={() => send(sg.prompt)}>
                          <b>{sg.title}</b>
                          <span>{sg.prompt}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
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
                          <span className={w.userTag}>الطلب</span>
                          <p>{m.text}</p>
                          <button
                            className={w.chip}
                            onClick={() => {
                              setDraft(m.text);
                              setResend(m.id);
                              input.current?.focus();
                            }}
                            aria-label="عدّل الطلب"
                          >
                            عدّل
                          </button>
                        </div>
                      );
                    const number = active.msgs.slice(0, idx + 1).filter((x) => x.role === 'ai').length;
                    const stopped = !live && !m.text;
                    return (
                      <div key={m.id} className={w.ai}>
                        <div className={w.margin}>
                          <span className={w.draftNo} title="رقم المسودة">
                            {number}
                          </span>
                          {m.tone && <span>{toneLabel[m.tone]}</span>}
                          {!!text && !(live && stream.thinking) && <span>{count(wordsOf(plain(text).replace(/…/g, '')).length)}</span>}
                        </div>
                        <div className={w.aiBody}>
                          {live && stream.thinking ? (
                            <p className={w.thinking} role="status">يكتب المسودة</p>
                          ) : stopped ? (
                            <p className={w.thinking}>
                              توقفت الكتابة قبل أن تبدأ{' '}
                              <button className={w.chip} onClick={() => retry(active, idx)}>
                                أعد المحاولة
                              </button>
                            </p>
                          ) : editing?.id === m.id ? (
                            <div className={w.sheet}>
                              <textarea className={w.sheetEdit} aria-label="نص المسودة" rows={12} maxLength={4000} value={editing.text} onChange={(e) => setEditing({ id: m.id, text: e.target.value })} autoFocus />
                              <div className={w.actions}>
                                <button className={w.chip} onClick={() => (setText(active.id, m.id, editing.text), setEditing(null))}>
                                  احفظ
                                </button>
                                <button className={w.chip} onClick={() => setEditing(null)}>
                                  ألغِ
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className={`${w.sheet} ${w.prose} ${live ? w.streaming : ''}`}>
                              <Markdown text={text} onCopy={copy} />
                            </div>
                          )}
                          {!live && !stopped && editing?.id !== m.id && (
                            <div className={w.actions}>
                              <button className={w.chip} onClick={() => copy(plain(m.text))}>
                                انسخ
                              </button>
                              <button className={w.chip} onClick={() => copy(forWhatsApp(m.text))}>
                                نسخ لواتساب
                              </button>
                              <a className={w.chip} href={'mailto:?subject=' + encodeURIComponent(subjectOf(m.text, active.title)) + '&body=' + encodeURIComponent(plain(m.text).replace(/\*\*/g, ''))}>
                                فتح في البريد
                              </a>
                              <button className={w.chip} onClick={() => downloadTxt(active.title, plain(m.text).replace(/\*\*/g, ''))}>
                                تنزيل .txt
                              </button>
                              <button className={w.chip} onClick={() => setEditing({ id: m.id, text: m.text })}>
                                عدّل
                              </button>
                              {last &&
                                rewrites.map((r) => (
                                  <button
                                    key={r.label}
                                    className={w.chip}
                                    onClick={() => {
                                      const next = r.run(m.text);
                                      if (next === m.text) return show('لا تغيير على هذه المسودة', 'err');
                                      setUndo({ text: 'عُدّلت المسودة', chats });
                                      setText(active.id, m.id, next, r.tone);
                                    }}
                                  >
                                    {r.label}
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {active && composer}
          </>
        )}
      </section>
      {undo && (
        <div className={w.undo} role="status">
          <span>{undo.text}</span>
          <button onClick={() => (stream && !undo.chats.some((c) => c.msgs.some((m) => m.id === stream.id)) && setStream(null), setChats(undo.chats), setUndo(null))}>تراجع</button>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}

function Profile({ me, onSave }: { me: Me; onSave: (v: Me) => void }) {
  const [v, setV] = useState(me);
  const fields: [keyof Me, string, string][] = [
    ['name', 'الاسم', 'سلمان العتيبي'],
    ['business', 'اسم النشاط', 'مؤسسة سطر للتوريدات'],
    ['phone', 'رقم الجوال', '05xxxxxxxx'],
  ];
  return (
    <div className={w.scroll}>
      <form
        className={`${w.tplWrap} ${w.tplForm} ${w.profileForm}`}
        onSubmit={(e) => {
          e.preventDefault();
          onSave(v);
        }}
      >
        <h1>بياناتي</h1>
        <p>تظهر في توقيع مسودات البريد والردود الجديدة، وتُحفظ في هذا المتصفح فقط.</p>
        {fields.map(([k, label, ph]) => (
          <label key={k}>
            <span>{label}</span>
            <input value={v[k]} placeholder={ph} inputMode={k === 'phone' ? 'tel' : undefined} pattern={k === 'phone' ? '05[0-9]{8}' : undefined} title={k === 'phone' ? '10 أرقام تبدأ بـ 05' : undefined} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </label>
        ))}
        <label>
          <span>التوقيع (يحل محل الأسطر أعلاه)</span>
          <textarea rows={3} value={v.signature} onChange={(e) => setV({ ...v, signature: e.target.value })} />
        </label>
        <button className={w.useBtn}>احفظ</button>
      </form>
    </div>
  );
}

function Composer({
  inputRef,
  value,
  setValue,
  busy,
  onSend,
  onStop,
}: {
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  setValue: (v: string) => void;
  busy: boolean;
  onSend: () => void;
  onStop: () => void;
}) {
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(200, el.scrollHeight)}px`;
  }, [value, inputRef]);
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
          maxLength={4000}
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
          <span className={w.count}>{value.length > 0 && <span dir="ltr">{value.length}/4000</span>}</span>
          {busy ? (
            <button type="button" className={`${w.sendBtn} ${w.stopBtn}`} onClick={onStop}>
              أوقف
            </button>
          ) : (
            <button className={w.sendBtn} disabled={!value.trim()}>
              اكتب
            </button>
          )}
        </div>
      </form>
      <p className={w.disclaimer}>الردود من قوالب جاهزة وليست من نموذج ذكاء اصطناعي. راجع النص قبل إرساله.</p>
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
        </div>
        <div className={w.tplGrid}>
          {templates.map((t) => {
            const on = open === t.id;
            return (
              <div key={t.id} className={`${w.tpl} ${on ? w.tplOn : ''}`}>
                <button className={w.tplTop} onClick={() => (setOpen(on ? null : t.id), setVals({}))} aria-expanded={on}>
                  <b>{t.title}</b>
                  <Icon name="chevD" size={16} style={{ transform: on ? 'rotate(180deg)' : undefined }} />
                </button>
                {on && (
                  <form
                    className={w.tplForm}
                    onSubmit={(e) => {
                      e.preventDefault();
                      onUse(t.build(vals));
                    }}
                  >
                    {t.fields.map((f, i) => (
                      <label key={f.k}>
                        <span>{f.label}</span>
                        {f.long ? (
                          <textarea rows={4} maxLength={4000} required value={vals[f.k] ?? ''} onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} placeholder={f.ph} />
                        ) : (
                          <input type={f.type} value={vals[f.k] ?? ''} onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} placeholder={f.ph} autoFocus={i === 0} />
                        )}
                      </label>
                    ))}
                    <p className={w.preview}>
                      <b>نص الطلب:</b> {t.build(vals)}
                    </p>
                    <button className={w.useBtn}>
                      اكتب المسودة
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
