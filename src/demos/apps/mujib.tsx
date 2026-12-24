import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './mujib.module.css';

/* ───────── نموذج البيانات ───────── */
type Kind = 'message' | 'question' | 'condition' | 'handoff';
interface Option {
  id: string;
  label: string;
  next: string;
}
interface FlowNode {
  id: string;
  type: Kind;
  title: string;
  text: string;
  x: number;
  y: number;
  next: string;
  options: Option[];
  field: 'hours' | 'choice';
  value: string;
  no: string;
  team: string;
}
interface Biz {
  days: number[]; // 0 = Sunday
  from: string; // HH:MM, Riyadh time
  to: string;
}
interface Flow {
  name: string;
  nodes: FlowNode[];
  biz?: Biz; // set once the visitor builds a flow for their own business
}
interface Line {
  from: 'bot' | 'user' | 'sys' | 'agent';
  text: string;
}
type Channel = 'واتساب' | 'إنستقرام' | 'المعاينة';
interface Handoff {
  id: string;
  ref: string;
  time: string;
  channel: Channel;
  name: string;
  mobile: string;
  team: string;
  date: string;
  open: boolean;
  lines: Line[];
}
interface Live {
  visits: Record<string, number>;
  exits: Record<string, number>;
  runs: number;
}

const kinds: Record<Kind, { label: string; icon: IconName }> = {
  message: { label: 'رسالة', icon: 'message' },
  question: { label: 'سؤال بأزرار', icon: 'grid' },
  condition: { label: 'شرط', icon: 'swap' },
  handoff: { label: 'تحويل لموظف', icon: 'users' },
};
const kindList = Object.keys(kinds) as Kind[];
const newTitles: Record<Kind, string> = { message: 'رسالة جديدة', question: 'سؤال جديد', condition: 'شرط جديد', handoff: 'تحويل جديد' };
const teams = ['خدمة العملاء', 'المبيعات', 'المرتجعات', 'الحجوزات'];

function node(type: Kind, id: string, title: string, text: string, px: number, py: number, extra: Partial<FlowNode> = {}): FlowNode {
  return { id, type, title, text, x: px, y: py, next: '', options: [], field: 'hours', value: '', no: '', team: teams[0], ...extra };
}
const opts = (...pairs: [string, string][]): Option[] => pairs.map(([label, next], i) => ({ id: `o${i + 1}`, label, next }));

interface Template {
  id: string;
  title: string;
  about: string;
  tag: string;
  make: () => Flow;
}

const templates: Template[] = [
  {
    id: 'store',
    title: 'دعم متجر إلكتروني',
    about: 'تتبع الطلبات والإرجاع مع تحويل لموظف في أوقات العمل.',
    tag: 'تجزئة',
    make: () => ({
      name: 'دعم متجر نسمة للعطور',
      nodes: [
        node('message', 'welcome', 'الترحيب', 'هلا بك في نسمة للعطور. اختر من القائمة.', 388, 24, { next: 'menu' }),
        node('question', 'menu', 'القائمة الرئيسية', 'كيف أقدر أخدمك اليوم؟', 388, 184, { options: opts(['تتبع طلبي', 'track'], ['إرجاع منتج', 'when'], ['موظف', 'hours']) }),
        node('message', 'track', 'حالة الطلب', 'أرسل رقم الطلب. الشحن للرياض 1-2 يوم عمل، وباقي المناطق 3-5.', 760, 350, { next: 'helped' }),
        node('question', 'helped', 'هل أفادك الرد؟', 'هل وصلتك المعلومة التي تحتاجها؟', 760, 510, { options: opts(['نعم', 'bye'], ['لا', 'hours']) }),
        node('message', 'bye', 'الختام', 'تم. نرجع لك إذا تغير شي.', 760, 680),
        node('question', 'when', 'مدة الاستلام', 'متى استلمت الطلب؟', 388, 350, { options: opts(['خلال 7 أيام', 'returns'], ['أكثر من 7 أيام', 'policy']) }),
        node('handoff', 'returns', 'فريق المرتجعات', 'أحولك الآن لفريق المرتجعات لترتيب الاستلام.', 512, 510, { team: 'المرتجعات' }),
        node('message', 'policy', 'انتهاء المهلة', 'انتهت مهلة الإرجاع وهي 7 أيام من الاستلام.', 264, 510),
        node('condition', 'hours', 'أوقات العمل', 'التحقق من أوقات العمل', 124, 680, { field: 'hours', next: 'agent', no: 'later' }),
        node('handoff', 'agent', 'خدمة العملاء', 'لحظات ويرد عليك موظف.', 264, 840),
        node('message', 'later', 'خارج الدوام', 'فريقنا متاح من 9 صباحاً إلى 6 مساءً. اكتب لنا غداً.', 16, 840),
      ],
    }),
  },
  {
    id: 'salon',
    title: 'حجز مواعيد صالون',
    about: 'اختيار الخدمة ثم تأكيد الوقت وتحويل الحجز.',
    tag: 'حجوزات',
    make: () => ({
      name: 'حجوزات صالون رواق',
      nodes: [
        node('message', 'welcome', 'الترحيب', 'حياك الله في صالون رواق.', 390, 24, { next: 'service' }),
        node('question', 'service', 'اختيار الخدمة', 'أي خدمة تريد حجزها؟', 390, 184, { options: opts(['قص شعر', 'time'], ['عناية بالبشرة', 'time'], ['الأسعار', 'prices']) }),
        node('question', 'time', 'الوقت المناسب', 'أي فترة تناسبك؟', 530, 350, { options: opts(['صباحاً', 'book'], ['مساءً', 'book']) }),
        node('message', 'prices', 'الأسعار', 'قص الشعر 60 ر.س، العناية بالبشرة 180 ر.س شاملة الضريبة.', 180, 350, { next: 'service' }),
        node('handoff', 'book', 'تأكيد الحجز', 'سيؤكد لك موظف الحجوزات الموعد.', 530, 520, { team: 'الحجوزات' }),
      ],
    }),
  },
  {
    id: 'dining',
    title: 'حجز طاولة مطعم',
    about: 'عدد الضيوف ومسار خاص للمجموعات الكبيرة.',
    tag: 'ضيافة',
    make: () => ({
      name: 'طاولات مطعم السدرة',
      nodes: [
        node('question', 'guests', 'عدد الضيوف', 'أهلاً بك في مطعم السدرة. كم عدد الضيوف؟', 390, 24, { options: opts(['2 إلى 5', 'size'], ['6 فأكثر', 'size']) }),
        node('condition', 'size', 'مجموعة كبيرة؟', 'التحقق من اختيار العميل', 390, 200, { field: 'choice', value: '6 فأكثر', next: 'events', no: 'done' }),
        node('handoff', 'events', 'منسق المناسبات', 'سيتواصل معك منسق المناسبات لترتيب القاعة.', 570, 370, { team: 'المبيعات' }),
        node('message', 'done', 'تم الحجز', 'سجلنا طلبك، وستصلك رسالة التأكيد.', 210, 370),
      ],
    }),
  },
  {
    id: 'estate',
    title: 'تأهيل عملاء عقار',
    about: 'يسأل عن نوع العقار ثم يسلّم الطلب للمبيعات.',
    tag: 'مبيعات',
    make: () => ({
      name: 'استفسارات مكتب الأفق العقاري',
      nodes: [
        node('question', 'type', 'نوع العقار', 'أهلاً بك. ماذا تبحث عنه؟', 390, 24, { options: opts(['شقة', 'city'], ['فيلا', 'city']) }),
        node('question', 'city', 'المدينة', 'في أي مدينة؟', 390, 200, { options: opts(['الرياض', 'sales'], ['جدة', 'sales'], ['غير ذلك', 'sorry']) }),
        node('handoff', 'sales', 'مستشار المبيعات', 'سيتابع معك مستشار المبيعات خلال اليوم.', 550, 380, { team: 'المبيعات' }),
        node('message', 'sorry', 'خارج التغطية', 'نعمل حالياً في الرياض وجدة فقط.', 220, 380),
      ],
    }),
  },
];

const day = (n: number) => addDays(todayIso(), n);
const seedHandoffs = (): Handoff[] => [
  { id: 'h-4471', ref: 'MJ-4187', name: 'نورة القحطاني', mobile: '0551234870', team: 'المرتجعات', channel: 'واتساب', date: day(0), time: '10:47', open: true, lines: [{ from: 'bot', text: 'متى استلمت الطلب؟' }, { from: 'user', text: 'خلال 7 أيام' }, { from: 'user', text: 'وصلني عطر 100 مل والبخاخ مكسور، طلب 30918' }, { from: 'bot', text: 'أحولك الآن لفريق المرتجعات لترتيب الاستلام.' }] },
  { id: 'h-4468', ref: 'MJ-4184', name: 'ماجد العتيبي', mobile: '0542096617', team: 'خدمة العملاء', channel: 'المعاينة', date: day(-1), time: '23:08', open: true, lines: [{ from: 'user', text: 'طلبي 31044 له 6 أيام ما تحرك' }, { from: 'bot', text: 'لحظات ويرد عليك موظف.' }] },
  { id: 'h-4452', ref: 'MJ-4181', name: 'أبو تركي', mobile: '', team: 'خدمة العملاء', channel: 'إنستقرام', date: day(-3), time: '21:15', open: true, lines: [{ from: 'user', text: 'انخصم المبلغ مرتين 287.50' }, { from: 'bot', text: 'لحظات ويرد عليك موظف.' }] },
  { id: 'h-4449', ref: 'MJ-4176', name: 'عبدالرحمن بن محمد آل عبداللطيف', mobile: '0509876142', team: 'المبيعات', channel: 'واتساب', date: day(-4), time: '13:20', open: false, lines: [{ from: 'user', text: 'أبغى 35 علبة هدايا لزواج' }, { from: 'agent', text: 'أرسلنا لك عرض السعر على الواتساب.' }] },
  { id: 'h-4437', ref: 'MJ-4169', name: 'ريم', mobile: '0588413095', team: 'المرتجعات', channel: 'واتساب', date: day(-6), time: '11:52', open: false, lines: [{ from: 'user', text: 'وصلني مقاس 50 مل وطلبت 100' }, { from: 'agent', text: 'نرسل لك المقاس الصحيح مع المندوب.' }] },
  { id: 'h-4431', ref: 'MJ-4152', name: 'Hessa A.', mobile: '0533320918', team: 'خدمة العملاء', channel: 'واتساب', date: day(-7), time: '09:35', open: false, lines: [{ from: 'user', text: 'أبغى أغير عنوان التوصيل' }, { from: 'agent', text: 'تم تحديث عنوان التوصيل.' }] },
  { id: 'h-4418', ref: 'MJ-4147', name: 'سلطان الشهري', mobile: '0567781203', team: 'المرتجعات', channel: 'واتساب', date: day(-11), time: '16:05', open: false, lines: [{ from: 'user', text: 'إرجاع منتج' }, { from: 'agent', text: 'رتبنا استلام العبوة يوم الأحد.' }] },
  { id: 'h-4402', ref: 'MJ-4139', name: 'أم فيصل الدوسري', mobile: '0504460271', team: 'المبيعات', channel: 'إنستقرام', date: day(-12), time: '19:41', open: false, lines: [{ from: 'user', text: 'هل عندكم عينات قبل الشراء؟' }, { from: 'agent', text: 'نضيف عينتين مع أي طلب فوق 200 ر.س.' }] },
  { id: 'h-4397', ref: 'MJ-4131', name: 'يزيد الحربي', mobile: '0559038826', team: 'خدمة العملاء', channel: 'واتساب', date: day(-19), time: '08:12', open: false, lines: [{ from: 'user', text: 'الفاتورة الضريبية لو سمحت' }, { from: 'agent', text: 'أرسلناها على بريدك.' }] },
];

/* ───────── hours, formatting and export ───────── */
const weekDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const defaultBiz: Biz = { days: [0, 1, 2, 3, 4], from: '09:00', to: '18:00' };

const time12 = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`;
};
function daysText(days: number[]) {
  const d = [...days].sort((a, b) => a - b);
  if (d.length === 7) return 'كل يوم';
  const run = d.length > 2 && d.every((v, i) => !i || v === d[i - 1] + 1);
  return run ? `${weekDays[d[0]]} إلى ${weekDays[d[d.length - 1]]}` : d.map((v) => weekDays[v]).join('، ');
}
const hoursText = (b: Biz) => `${daysText(b.days)}، من ${time12(b.from)} إلى ${time12(b.to)}`;

function riyadhNow() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Riyadh', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday')), time: `${get('hour')}:${get('minute')}` };
}
function isOpenNow(b: Biz) {
  const now = riyadhNow();
  return b.days.includes(now.day) && now.time >= b.from && now.time < b.to;
}

/** First-use flow: a lone greeting. Carrying `biz` keeps the stats limited to real preview runs. */
function blankFlow(): Flow {
  return { name: 'مسار جديد', biz: defaultBiz, nodes: [node('message', 'welcome', 'الترحيب', 'هلا بك. كيف أقدر أخدمك؟', 390, 24)] };
}

/** Flow built from the visitor's own business details. */
function ownFlow(name: string, biz: Biz): Flow {
  return {
    name: `دعم ${name}`,
    biz,
    nodes: [
      node('message', 'welcome', 'الترحيب', `هلا بك في ${name}. اختر من القائمة.`, 390, 24, { next: 'menu' }),
      node('question', 'menu', 'القائمة الرئيسية', 'كيف أقدر أخدمك؟', 390, 184, { options: opts(['أوقات الدوام', 'times'], ['موظف', 'hours']) }),
      node('message', 'times', 'أوقات الدوام', `دوامنا ${hoursText(biz)}.`, 620, 350),
      node('condition', 'hours', 'داخل الدوام؟', '', 240, 350, { next: 'agent', no: 'later' }),
      node('handoff', 'agent', 'خدمة العملاء', 'لحظات ويرد عليك موظف.', 390, 520),
      node('message', 'later', 'خارج الدوام', `إحنا خارج الدوام. نرد عليك ${hoursText(biz)}.`, 130, 520),
    ],
  };
}

/** The flow as a numbered WhatsApp menu a team can paste and follow. */
function scriptFor(flow: Flow) {
  const live = reachable(flow);
  const titleOf = (id: string) => flow.nodes.find((n) => n.id === id)?.title || 'نهاية المحادثة';
  const out = [`مسار: ${flow.name}`, `الدوام: ${hoursText(flow.biz ?? defaultBiz)}`];
  for (const n of flow.nodes.filter((q) => live.has(q.id))) {
    out.push('', `[${n.title}]`);
    if (n.type === 'condition') {
      out.push(`${n.field === 'hours' ? 'إذا داخل الدوام' : `إذا اختار «${n.value}»`}: ${titleOf(n.next)}`, `غير كذا: ${titleOf(n.no)}`);
      continue;
    }
    out.push(n.text);
    if (n.type === 'question') n.options.forEach((o, i) => out.push(`${i + 1}) ${o.label} ← ${titleOf(o.next)}`));
    if (n.type === 'message' && n.next) out.push(`بعدها: ${titleOf(n.next)}`);
    if (n.type === 'handoff') out.push(`تحويل إلى فريق ${n.team}`);
  }
  return out.join('\n');
}

/** Returns a safe Flow from an imported JSON file, or null when the shape is wrong. */
function parseFlow(raw: string): Flow | null {
  try {
    const data = JSON.parse(raw) as Partial<Flow>;
    if (typeof data.name !== 'string' || !Array.isArray(data.nodes) || !data.nodes.length) return null;
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(10, v) : 10);
    const nodes: FlowNode[] = [];
    for (const n of data.nodes) {
      if (!n || !str(n.id) || !kindList.includes(n.type) || nodes.some((q) => q.id === n.id)) return null;
      const options = Array.isArray(n.options) ? n.options.slice(0, 3).map((o, i) => ({ id: `o${i + 1}`, label: str(o?.label), next: str(o?.next) })) : [];
      nodes.push(node(n.type, n.id, str(n.title), str(n.text), num(n.x), num(n.y), { options, next: str(n.next), no: str(n.no), value: str(n.value), field: n.field === 'choice' ? 'choice' : 'hours', team: teams.includes(n.team) ? n.team : teams[0] }));
    }
    const b = data.biz;
    const biz = b && Array.isArray(b.days) && b.days.every((d) => weekDays[d]) && /^\d\d:\d\d$/.test(str(b.from)) && /^\d\d:\d\d$/.test(str(b.to)) ? { days: b.days, from: b.from, to: b.to } : undefined;
    return { name: data.name.slice(0, 40), nodes, biz };
  } catch {
    return null;
  }
}

function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvFor(rows: Handoff[]) {
  // leading = + - @ would run as a formula in spreadsheet apps
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const head = ['المرجع', 'الاسم', 'الجوال', 'الفريق', 'القناة', 'التاريخ', 'الوقت', 'الحالة', 'آخر رسالة'];
  const body = rows.map((h) => [h.ref, h.name, h.mobile, h.team, h.channel, h.date, h.time, h.open ? 'مفتوحة' : 'مغلقة', h.lines[h.lines.length - 1]?.text ?? '']);
  return '\uFEFF' + [head, ...body].map((r) => r.map(cell).join(',')).join('\r\n');
}

const summaryFor = (h: Handoff) =>
  [`تحويل ${h.ref}`, `العميل: ${h.name}${h.mobile ? ` (${h.mobile})` : ''}`, `الفريق: ${h.team}، القناة: ${h.channel}`, `الوقت: ${gDate(h.date)} ${time12(h.time)}`, `الحالة: ${h.open ? 'مفتوحة' : 'مغلقة'}`, ...h.lines.filter((l) => l.from !== 'sys').map((l) => `${l.from === 'user' ? 'العميل' : 'الرد'}: ${l.text}`)].join('\n');

const overdue = (h: Handoff) => h.open && h.date < day(-1);

/* ───────── منطق المسار ───────── */
interface Edge {
  to: string;
  label: string;
}
function outputs(n: FlowNode): Edge[] {
  if (n.type === 'message') return [{ to: n.next, label: '' }];
  if (n.type === 'question') return n.options.map((o) => ({ to: o.next, label: o.label }));
  if (n.type === 'condition') return [{ to: n.next, label: 'نعم' }, { to: n.no, label: 'لا' }];
  return [];
}

function reachable(flow: Flow) {
  const seen = new Set<string>();
  const queue = flow.nodes[0] ? [flow.nodes[0].id] : [];
  while (queue.length) {
    const id = queue.shift() as string;
    if (seen.has(id)) continue;
    const n = flow.nodes.find((q) => q.id === id);
    if (!n) continue;
    seen.add(id);
    outputs(n).forEach((o) => o.to && queue.push(o.to));
  }
  return seen;
}

interface Issue {
  node: string;
  text: string;
  error: boolean;
}
function findIssues(flow: Flow): Issue[] {
  const ids = new Set(flow.nodes.map((n) => n.id));
  const live = reachable(flow);
  const list: Issue[] = [];
  for (const n of flow.nodes) {
    const add = (text: string, error = true) => list.push({ node: n.id, text: `${n.title || 'خطوة بلا اسم'}: ${text}`, error });
    if (!n.title.trim()) add('اكتب اسم الخطوة');
    if (n.type !== 'condition' && !n.text.trim()) add('نص الرسالة فارغ');
    if (n.type === 'question' && n.options.some((o) => !o.label.trim())) add('زر بلا نص');
    if (n.type === 'question' && n.options.some((o) => !ids.has(o.next))) add('زر غير موصول بخطوة');
    if (n.type === 'condition' && (!ids.has(n.next) || !ids.has(n.no))) add('أحد فرعي الشرط غير موصول');
    if (n.type === 'condition' && n.field === 'choice' && !n.value.trim()) add('حدد الاختيار المطلوب');
    if (!live.has(n.id)) add('لا يصل إليها أي مسار', false);
  }
  return list;
}

const weekly = [163, 187, 142, 171, 209, 118, 74];
const sampleStarts = weekly.reduce((a, b) => a + b, 0);

/* Example figures derived from the flow shape, plus real preview runs. A visitor's own flow counts real runs only. */
function statsFor(flow: Flow, liveData: Live) {
  const visits: Record<string, number> = {};
  const exits: Record<string, number> = {};
  const done = new Set<string>();
  const queue: string[] = [];
  if (flow.nodes[0]) { visits[flow.nodes[0].id] = flow.biz ? 0 : sampleStarts; queue.push(flow.nodes[0].id); }
  while (queue.length) {
    const id = queue.shift() as string;
    const n = flow.nodes.find((q) => q.id === id);
    if (!n || done.has(id)) continue;
    done.add(id);
    const out = outputs(n).filter((o) => o.to);
    if (!out.length) continue;
    const seedN = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const ratio = n.type === 'question' ? 0.08 + (seedN % 17) / 100 : n.type === 'condition' ? 0 : 0.02 + (seedN % 5) / 100;
    exits[id] = Math.round(visits[id] * ratio);
    const rest = visits[id] - exits[id];
    const weights = out.map((_, i) => out.length - i + 1);
    const sum = weights.reduce((a, b) => a + b, 0);
    out.forEach((o, i) => {
      if (done.has(o.to)) return;
      visits[o.to] = (visits[o.to] ?? 0) + Math.round((rest * weights[i]) / sum);
      queue.push(o.to);
    });
  }
  for (const n of flow.nodes) {
    visits[n.id] = (visits[n.id] ?? 0) + (liveData.visits[n.id] ?? 0);
    exits[n.id] = (exits[n.id] ?? 0) + (liveData.exits[n.id] ?? 0);
  }
  return { visits, exits };
}

/* ───────── لوحة العقد ───────── */
const NW = 220;
const NH = 108;

// first branch leaves from the right, matching the reading direction
const portX = (n: FlowNode, i: number, total: number) => n.x + (NW * (total - i)) / (total + 1);

function wirePath(nodes: FlowNode[], n: FlowNode, t: FlowNode, sx: number) {
  const sy = n.y + NH;
  const tx = t.x + NW / 2;
  const ty = t.y - 3;
  const lane = sy + 56;
  const curve = (end: number, bend: number) => `M${sx} ${sy} C${sx} ${sy + bend} ${tx} ${end - bend} ${tx} ${end}`;
  // a skip-level wire turns in the first gap and drops straight down, when that column is free
  const drop = ty - sy > NH + 56 && !nodes.some((q) => q !== t && q !== n && tx > q.x - 12 && tx < q.x + NW + 12 && q.y < ty && q.y + NH > lane);
  return drop ? `${curve(lane, 36)} V${ty}` : curve(ty, Math.max(48, Math.abs(ty - sy) / 2));
}

function Canvas({
  flow,
  selected,
  trail,
  active,
  onPick,
  onMove,
}: {
  flow: Flow;
  selected?: string;
  trail?: string[];
  active?: string;
  onPick?: (id: string) => void;
  onMove?: (id: string, px: number, py: number) => void;
}) {
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const start = useRef({ px: 0, py: 0, x: 0, y: 0, moved: false });
  const box = useRef<HTMLDivElement>(null);
  const focusId = active ?? selected ?? flow.nodes[0]?.id;
  const nodes = flow.nodes.map((n) => (drag?.id === n.id ? { ...n, x: drag.x, y: drag.y } : n));
  const width = Math.max(...nodes.map((n) => n.x + NW), 700) + 40;
  const height = Math.max(...nodes.map((n) => n.y + NH), 400) + 80;

  // keep the node in focus visible inside the scrolling surface
  useEffect(() => {
    const el = box.current;
    const n = flow.nodes.find((q) => q.id === focusId);
    if (!el || !n) return;
    el.scrollLeft = n.x + NW / 2 - el.clientWidth / 2;
    el.scrollTop = Math.max(0, n.y - el.clientHeight / 3);
    // only when focus changes, not while dragging
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  function down(e: ReactPointerEvent<HTMLButtonElement>, n: FlowNode) {
    start.current = { px: e.clientX, py: e.clientY, x: n.x, y: n.y, moved: false };
    if (!onMove || e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id: n.id, x: n.x, y: n.y });
  }
  function move(e: ReactPointerEvent) {
    if (!drag) return;
    const dx = e.clientX - start.current.px;
    const dy = e.clientY - start.current.py;
    if (Math.abs(dx) + Math.abs(dy) > 5) start.current.moved = true;
    setDrag({ id: drag.id, x: Math.max(10, start.current.x + dx), y: Math.max(10, start.current.y + dy) });
  }
  const snap = (v: number) => Math.max(20, Math.round(v / 20) * 20);
  function up() { if (drag && start.current.moved) onMove?.(drag.id, snap(drag.x), snap(drag.y)); setDrag(null); }

  const lit = new Set(trail);
  return (
    <div className={x.surface} ref={box} role="group" aria-label={`لوحة المسار: ${arCount(flow.nodes.length, 'خطوة واحدة', 'خطوتان', 'خطوات', 'خطوة')}`}>
      <div className={x.plane} style={{ width, height }}>
        <svg className={x.wires} width="100%" height="100%" aria-hidden="true">
          <defs><pattern id="mujib-dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" className={x.dot} /></pattern><marker id="mujib-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z" className={x.tip} /></marker></defs>
          <rect width="100%" height="100%" fill="url(#mujib-dots)" />
          {nodes.flatMap((n) => {
            const out = outputs(n);
            return out.map((o, i) => {
              const t = nodes.find((q) => q.id === o.to);
              const sx = portX(n, i, out.length);
              const sy = n.y + NH;
              if (!t) {
                return (
                  <g key={`${n.id}-${i}`} className={x.stub}>
                    <path d={`M${sx} ${sy} v30`} />
                    <circle cx={sx} cy={sy} r="3" />
                    <text x={sx} y={sy + 44} textAnchor="middle">{o.label ? `${o.label}: بلا وجهة` : 'بلا وجهة'}</text>
                  </g>
                );
              }
              const on = lit.has(n.id) && lit.has(t.id);
              return (
                <g key={`${n.id}-${i}`} className={on ? x.wireOn : x.wire}>
                  <path d={wirePath(nodes, n, t, sx)} markerEnd="url(#mujib-arrow)" />
                  <circle cx={sx} cy={sy} r="4" />
                  {o.label && (<text x={sx} y={sy + 20} textAnchor="middle">{o.label}</text>)}
                </g>
              );
            });
          })}
        </svg>
        {nodes.map((n, i) => (
          <div key={n.id} className={x.spot} style={{ transform: `translate(${n.x}px, ${n.y}px)` }}>
            <button
              type="button"
              className={[x.node, x[n.type], selected === n.id ? x.picked : '', lit.has(n.id) ? x.visited : '', active === n.id ? x.active : ''].join(' ')}
              aria-pressed={onPick ? selected === n.id : undefined}
              disabled={!onPick}
              onPointerDown={(e) => down(e, n)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => setDrag(null)}
              onClick={() => !start.current.moved && onPick?.(n.id)}
              onKeyDown={() => (start.current.moved = false)}
            >
              <span className={x.nodeHead}><Icon name={kinds[n.type].icon} size={14} />{n.title || 'بلا اسم'}{i === 0 && <em>البداية</em>}{active === n.id && <em>هنا الآن</em>}</span>
              <span className={x.nodeText}>{n.type === 'condition' ? (n.field === 'hours' ? 'هل الوقت داخل الدوام؟' : `هل اختار العميل «${n.value || '...'}»؟`) : n.text || 'لا يوجد نص بعد'}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────── محرر الخطوة ───────── */
const nudges: { label: string; icon: IconName; dx: number; dy: number; up?: boolean }[] = [
  { label: 'حرك لليمين', icon: 'chevR', dx: 40, dy: 0 },
  { label: 'حرك للأعلى', icon: 'chevD', dx: 0, dy: -40, up: true },
  { label: 'حرك للأسفل', icon: 'chevD', dx: 0, dy: 40 },
  { label: 'حرك لليسار', icon: 'chevL', dx: -40, dy: 0 },
];
function Target({ label, value, nodes, self, onChange }: { label: string; value: string; nodes: FlowNode[]; self: string; onChange: (v: string) => void }) {
  const missing = !nodes.some((n) => n.id === value);
  return (
    <label className={x.field}>
      <span>{label}</span>
      <select className={x.input} value={missing ? '' : value} onChange={(e) => onChange(e.target.value)}>
        <option value="">بلا وجهة (نهاية)</option>
        {nodes.filter((n) => n.id !== self).map((n) => (
          <option key={n.id} value={n.id}>{n.title || 'بلا اسم'}</option>
        ))}
      </select>
    </label>
  );
}

function Editor({
  n,
  nodes,
  isStart,
  onChange,
  onDelete,
}: {
  n: FlowNode;
  nodes: FlowNode[];
  isStart: boolean;
  onChange: (patch: Partial<FlowNode>) => void;
  onDelete: () => void;
}) {
  const setOpt = (id: string, patch: Partial<Option>) => onChange({ options: n.options.map((o) => (o.id === id ? { ...o, ...patch } : o)) });
  const nudge = (dx: number, dy: number) => onChange({ x: Math.max(10, n.x + dx), y: Math.max(10, n.y + dy) });
  return (
    <div className={x.stack}>
      <label className={x.field}>
        <span>اسم الخطوة</span>
        <input className={x.input} value={n.title} maxLength={30} aria-invalid={!n.title.trim()} onChange={(e) => onChange({ title: e.target.value })} />
        {!n.title.trim() && <small className={x.err}>الاسم مطلوب ليظهر في قوائم الربط.</small>}
      </label>
      {n.type !== 'condition' && (
        <label className={x.field}>
          <span>{n.type === 'question' ? 'نص السؤال' : 'ما يقوله المساعد'}</span>
          <textarea className={x.input} rows={3} maxLength={200} value={n.text} aria-invalid={!n.text.trim()} onChange={(e) => onChange({ text: e.target.value })} />
          {!n.text.trim() && <small className={x.err}>ما تنحفظ النسخة ونص هذه الخطوة فارغ.</small>}
        </label>
      )}
      {n.type === 'message' && <Target label="بعدها ينتقل إلى" value={n.next} nodes={nodes} self={n.id} onChange={(next) => onChange({ next })} />}
      {n.type === 'question' && (
        <fieldset className={x.group}>
          <legend>أزرار الرد</legend>
          {n.options.map((o, i) => (
            <div key={o.id} className={x.optRow}>
              <label className={x.field}>
                <span>نص الزر {i + 1}</span>
                <input className={x.input} value={o.label} maxLength={18} aria-invalid={!o.label.trim()} onChange={(e) => setOpt(o.id, { label: e.target.value })} />
              </label>
              <Target label="يذهب إلى" value={o.next} nodes={nodes} self={n.id} onChange={(next) => setOpt(o.id, { next })} />
              <button type="button" className={x.iconBtn} aria-label={`حذف الزر ${o.label || i + 1}`} disabled={n.options.length < 2} onClick={() => onChange({ options: n.options.filter((q) => q.id !== o.id) })}>
                <Icon name="x" size={16} />
              </button>
              {!o.label.trim() && <small className={x.err}>اكتب نصاً للزر.</small>}
            </div>
          ))}
          <button type="button" className={x.btn} disabled={n.options.length >= 3} onClick={() => onChange({ options: [...n.options, { id: uid(), label: 'خيار جديد', next: '' }] })}>
            <Icon name="plus" size={14} /> أضف زراً {n.options.length >= 3 && '(الحد 3)'}
          </button>
        </fieldset>
      )}
      {n.type === 'condition' && (
        <>
          <label className={x.field}>
            <span>نوع الشرط</span>
            <select className={x.input} value={n.field} onChange={(e) => onChange({ field: e.target.value === 'choice' ? 'choice' : 'hours' })}>
              <option value="hours">الوقت داخل الدوام</option>
              <option value="choice">آخر زر ضغطه العميل</option>
            </select>
          </label>
          {n.field === 'choice' && (
            <label className={x.field}>
              <span>نص الزر المطلوب</span>
              <input className={x.input} value={n.value} aria-invalid={!n.value.trim()} onChange={(e) => onChange({ value: e.target.value })} />
              {!n.value.trim() && <small className={x.err}>اكتب نص الزر كما يظهر للعميل.</small>}
            </label>
          )}
          <Target label="إذا تحقق" value={n.next} nodes={nodes} self={n.id} onChange={(next) => onChange({ next })} />
          <Target label="إذا لم يتحقق" value={n.no} nodes={nodes} self={n.id} onChange={(no) => onChange({ no })} />
        </>
      )}
      {n.type === 'handoff' && (
        <label className={x.field}>
          <span>الفريق المستلم</span>
          <select className={x.input} value={n.team} onChange={(e) => onChange({ team: e.target.value })}>
            {teams.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      <div className={x.spread}>
        <span className={x.muted}>موضع الخطوة</span>
        <div className={x.nudges}>
          {nudges.map((m) => (
            <button key={m.label} type="button" className={x.iconBtn} aria-label={m.label} onClick={() => nudge(m.dx, m.dy)}>
              <span className={m.up ? x.up : undefined}><Icon name={m.icon} size={16} /></span>
            </button>
          ))}
        </div>
      </div>
      <button type="button" className={x.danger} disabled={isStart} onClick={onDelete}>
        <Icon name="trash" size={14} /> {isStart ? 'خطوة البداية لا تحذف' : 'احذف الخطوة'}
      </button>
    </div>
  );
}

/* ───────── محاكي المحادثة ───────── */
const speakers = { bot: 'المساعد', user: 'العميل', agent: 'الموظف', sys: '' };
function Bubble({ line }: { line: Line }) {
  return (
    <p className={`${x.line} ${x[line.from]}`}>
      {line.from !== 'sys' && <b>{speakers[line.from]}</b>}
      <span>{line.text}</span>
    </p>
  );
}
type NewHandoff = Pick<Handoff, 'name' | 'mobile' | 'team' | 'lines'>;
interface Session {
  checks: string[];
  lines: Line[];
  at: string;
  status: 'typing' | 'waiting' | 'form' | 'done';
  choice: string;
  trail: string[];
}

function Tester({ flow, onCount, onHandoff, href, go }: { flow: Flow; onCount: (kind: keyof Live, id: string) => void; onHandoff: (h: NewHandoff) => void; href: string; go: () => void }) {
  const [ses, setSes] = useState<Session | null>(null);
  const [clock, setClock] = useState<'auto' | 'in' | 'out'>('auto');
  const hours = clock === 'auto' ? isOpenNow(flow.biz ?? defaultBiz) : clock === 'in';
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState(false);
  const [pending, run] = usePending();
  const log = useRef<HTMLDivElement>(null);
  const current = flow.nodes.find((n) => n.id === ses?.at);
  const nameErr = name.trim().length < 2 ? 'اكتب الاسم.' : '';
  const mobileErr = /^05\d{8}$/.test(mobile) ? '' : 'رقم من 10 خانات يبدأ بـ 05.';

  useEffect(() => {
    if (!ses || ses.status !== 'typing') return;
    const t = setTimeout(() => {
      const n = flow.nodes.find((q) => q.id === ses.at);
      if (!n || ses.trail.length > 30) {
        setSes({ ...ses, status: 'done', lines: [...ses.lines, { from: 'sys', text: n ? 'توقفت المعاينة: المسار يدور على نفسه.' : 'انتهت المحادثة.' }] });
        return;
      }
      onCount('visits', n.id);
      const trail = [...ses.trail, n.id];
      if (n.type === 'condition') {
        const yes = n.field === 'hours' ? hours : ses.choice === n.value;
        setSes({ ...ses, trail, at: yes ? n.next : n.no, checks: [...ses.checks, `فحص «${n.title}»: ${yes ? 'تحقق' : 'لم يتحقق'}`] });
        return;
      }
      const lines: Line[] = [...ses.lines, { from: 'bot', text: n.text || '...' }];
      if (n.type === 'message') setSes({ ...ses, trail, lines, at: n.next, status: n.next ? 'typing' : 'done' });
      else setSes({ ...ses, trail, lines, status: n.type === 'question' ? 'waiting' : 'form' });
    }, 600);
    return () => clearTimeout(t);
  }, [ses, flow, hours, onCount]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [ses]);

  function begin() {
    if (ses?.status === 'waiting') onCount('exits', ses.at);
    onCount('runs', '');
    setTried(false);
    setSent(false);
    setName('');
    setMobile('');
    setSes({ lines: [], checks: [], at: flow.nodes[0]?.id ?? '', status: 'typing', choice: '', trail: [] });
  }
  function answer(o: Option) {
    if (!ses) return;
    setSes({ ...ses, choice: o.label, at: o.next, status: o.next ? 'typing' : 'done', lines: [...ses.lines, { from: 'user', text: o.label }] });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (nameErr || mobileErr || !ses || !current) return;
    run(() => {
      onHandoff({ name: name.trim(), mobile, team: current.team, lines: ses.lines });
      setSent(true);
      setSes({ ...ses, status: 'done', lines: [...ses.lines, { from: 'sys', text: `وصل الطلب إلى فريق ${current.team}.` }] });
    });
  }

  return (
    <div className={x.tester}>
      <section className={x.chat} aria-label="محادثة المعاينة">
        <header className={x.chatHead}>
          <div className={x.grow}><strong>{flow.name}</strong><small>معاينة، ما توصل للعملاء</small></div>
          {ses && (<button type="button" className={x.btn} onClick={begin}><Icon name="refresh" size={14} /> من البداية</button>)}
        </header>
        <div className={x.log} ref={log} role="log" aria-live="polite">
          {!ses && (
            <div className={x.blank}>
              <p>ابدأ المحادثة كأنك عميل، وتتلون الخطوات التي تمر بها على اللوحة.</p>
              <button type="button" className={x.primary} onClick={begin}><Icon name="play" size={14} /> ابدأ المحادثة</button>
            </div>
          )}
          {ses?.lines.map((l, i) => (
            <Bubble key={i} line={l} />
          ))}
          {ses?.status === 'typing' && <p className={x.typing}>يكتب...</p>}
        </div>
        {ses?.status === 'waiting' && current && (
          <div className={x.replies}>
            {current.options.map((o) => (
              <button key={o.id} type="button" className={x.btn} onClick={() => answer(o)}>{o.label}</button>
            ))}
          </div>
        )}
        {ses?.status === 'form' && (
          <form className={x.contact} onSubmit={submit} noValidate>
            <label className={x.field}>
              <span>الاسم</span>
              <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameErr} />
              {tried && nameErr && <small className={x.err}>{nameErr}</small>}
            </label>
            <label className={x.field}>
              <span>رقم الجوال</span>
              <input className={x.input} dir="ltr" inputMode="numeric" maxLength={10} placeholder="05XXXXXXXX" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!mobileErr} />
              {tried && mobileErr && <small className={x.err}>{mobileErr}</small>}
            </label>
            <button type="submit" className={x.primary} disabled={pending}>{pending ? 'يُرسل...' : 'أرسل للفريق'}</button>
          </form>
        )}
        {ses?.status === 'done' && (
          <div className={x.replies}>
            {sent && (<Link to={href} go={go} className={x.textLink}>اعرض الطلب في صندوق التحويلات</Link>)}
            <button type="button" className={x.btn} onClick={begin}>أعد المحادثة</button>
          </div>
        )}
      </section>
      <section className={x.mirror} aria-label="أثر المحادثة على المسار">
        <label className={`${x.field} ${x.switch}`}>
          <span>الدوام في المعاينة</span>
          <select className={x.input} value={clock} onChange={(e) => setClock(e.target.value as 'auto' | 'in' | 'out')}>
            <option value="auto">حسب الساعة الآن بتوقيت الرياض ({isOpenNow(flow.biz ?? defaultBiz) ? 'داخل الدوام' : 'خارج الدوام'})</option>
            <option value="in">داخل الدوام</option>
            <option value="out">خارج الدوام</option>
          </select>
        </label>
        {!!ses?.checks.length && (<ul className={x.checks}>{ses.checks.map((t, i) => (<li key={i}>{t}</li>))}</ul>)}
        <Canvas flow={flow} trail={ses?.trail} active={ses && ses.status !== 'done' ? ses.at : undefined} />
      </section>
    </div>
  );
}

/* ───────── الصفحات ───────── */
const pages = ['build', 'test', 'analytics', 'templates', 'inbox'] as const;
type Page = (typeof pages)[number];
const pageTitles: Record<Page, string> = {
  build: 'المسار',
  test: 'المعاينة',
  analytics: 'التحليلات',
  templates: 'القوالب',
  inbox: 'التحويلات',
};
const noLive: Live = { visits: {}, exits: {}, runs: 0 };
interface Snapshot {
  flow: Flow;
  handoffs?: Handoff[];
  live?: Live;
}

export default function Mujib() {
  const { page, param, go, href } = useRoute('mujib', pages, 'build');
  const [flow, setFlow] = usePersisted<Flow>('mujib:flow', templates[0].make);
  const [previous, setPrevious] = usePersisted<Snapshot | null>('mujib:undo', null);
  const [published, setPublished] = usePersisted<string>('mujib:published', () => JSON.stringify(templates[0].make()));
  const [handoffs, setHandoffs] = usePersisted<Handoff[]>('mujib:slips', seedHandoffs);
  const [live, setLive] = usePersisted<Live>('mujib:live', noLive);
  const [toast, say] = useToast();
  const [view, setView] = useState<'canvas' | 'list'>(() => (matchMedia('(max-width: 900px)').matches ? 'list' : 'canvas'));
  const [doomed, setDoomed] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Template | null>(null);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'open' | 'closed'>('all');
  const [reply, setReply] = useState('');
  const [replyErr, setReplyErr] = useState('');
  const [exporting, setExporting] = useState(false);
  const [setup, setSetup] = useState(false);
  const [biz, setBiz] = useState({ name: '', ...defaultBiz });
  const [bizTried, setBizTried] = useState(false);
  const [publishing, runPublish] = usePending();
  const [replying, runReply] = usePending();
  useTitle(`${pageTitles[page]} | مجيب`);

  const issues = findIssues(flow);
  const errors = issues.filter((i) => i.error).length;
  const dirty = JSON.stringify(flow) !== published;
  const openCount = handoffs.filter((h) => h.open).length;

  useStartBlank(() => {
    const seeded = new Set(seedHandoffs().map((h) => h.id));
    // an untouched template is sample content; an edited flow is the visitor's and stays
    const untouched = templates.some((t) => JSON.stringify(t.make()) === JSON.stringify(flow));
    const next = untouched ? blankFlow() : { ...flow, biz: flow.biz ?? defaultBiz };
    setFlow(next);
    setPublished(JSON.stringify(next));
    setHandoffs((list) => list.filter((h) => !seeded.has(h.id)));
    setLive(noLive);
    setPrevious(null);
    go('build');
  });

  // stable identity so the tester's typing timer is not restarted by parent renders
  const count = useRef((kind: keyof Live, id: string) => {
    setLive((l) => (kind === 'runs' ? { ...l, runs: l.runs + 1 } : { ...l, [kind]: { ...l[kind], [id]: (l[kind][id] ?? 0) + 1 } }));
  }).current;

  // any later edit retires the undo offer, so undo never wipes newer work
  const editFlow = (update: (f: Flow) => Flow) => {
    setPrevious(null);
    setFlow(update);
  };
  const patch = (id: string, p: Partial<FlowNode>) => editFlow((f) => ({ ...f, nodes: f.nodes.map((n) => (n.id === id ? { ...n, ...p } : n)) }));

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      say(done);
    } catch {
      say('ما قدرنا ننسخ. حدد النص وانسخه يدوياً.', 'err');
    }
  }
  async function importFlow(file: File | undefined) {
    if (!file) return;
    const next = file.size < 200_000 ? parseFlow(await file.text()) : null;
    if (!next) {
      say('الملف مو مسار صالح من مجيب.', 'err');
      return;
    }
    setPrevious({ flow, live });
    setFlow(next);
    setLive(noLive);
    setExporting(false);
    go('build');
    say('استوردنا المسار.');
  }
  const bizErr = biz.name.trim().length < 2 ? 'اكتب اسم النشاط.' : !biz.days.length ? 'اختر يوم دوام واحد على الأقل.' : !(biz.from && biz.to && biz.from < biz.to) ? 'وقت النهاية لازم يكون بعد وقت البداية.' : '';
  function createOwn(e: FormEvent) {
    e.preventDefault();
    setBizTried(true);
    if (bizErr) return;
    setFlow(ownFlow(biz.name.trim(), { days: biz.days, from: biz.from, to: biz.to }));
    setHandoffs([]);
    setLive(noLive);
    setPrevious(null);
    setSetup(false);
    go('build');
    say('جهزنا مسار نشاطك. عدّل الردود على كيفك.');
  }

  function addNode(type: Kind) {
    const id = `n-${uid()}`;
    const base = flow.nodes.find((n) => n.id === param) ?? flow.nodes[flow.nodes.length - 1];
    let px = base ? base.x + 40 : 390;
    let py = base ? base.y + 150 : 24;
    while (flow.nodes.some((n) => Math.abs(n.x - px) < 60 && Math.abs(n.y - py) < 60)) {
      px += 40;
      py += 80;
    }
    const extra = type === 'question' ? { options: opts(['نعم', ''], ['لا', '']) } : {};
    editFlow(() => ({ ...flow, nodes: [...flow.nodes, node(type, id, newTitles[type], type === 'condition' ? 'شرط' : '', px, py, extra)] }));
    go('build', id);
    say('أضيفت الخطوة. اربطها من خطوة سابقة.');
  }
  function removeNode() {
    if (!doomed) return;
    const clear = (v: string) => (v === doomed ? '' : v);
    setPrevious({ flow });
    setFlow({ ...flow, nodes: flow.nodes.filter((n) => n.id !== doomed).map((n) => ({ ...n, next: clear(n.next), no: clear(n.no), options: n.options.map((o) => ({ ...o, next: clear(o.next) })) })) });
    setDoomed(null);
    go('build');
    say('حذفت الخطوة، ويمكنك التراجع.');
  }
  function applyTemplate() {
    if (!chosen) return;
    setPrevious({ flow, handoffs, live });
    setFlow(chosen.make());
    setHandoffs(chosen.id === 'store' ? seedHandoffs() : []);
    setLive(noLive);
    setChosen(null);
    go('build');
    say('حُمّل القالب إلى اللوحة.');
  }
  function addHandoff(h: NewHandoff) {
    const id = `h-${Math.max(4471, ...handoffs.map((q) => Number(q.id.slice(2)) || 0)) + 1}`;
    const ref = `MJ-${Math.max(4187, ...handoffs.map((q) => Number(q.ref.slice(3)))) + 1}`;
    setPrevious(null);
    setHandoffs((list) => [{ ...h, id, ref, channel: 'المعاينة', time: riyadhNow().time, date: todayIso(), open: true }, ...list]);
    say('وصل طلب جديد إلى التحويلات.');
  }

  const selected = page === 'build' ? flow.nodes.find((n) => n.id === param) : undefined;

  function renderBuild() {
    return (
      <div className={x.builder}>
        <section className={x.stage} aria-label="محرر المسار">
          <div className={x.toolbar}>
            <div className={x.addRow} role="group" aria-label="أضف خطوة">
              {kindList.map((k) => (
                <button key={k} type="button" className={`${x.add} ${x[k]}`} onClick={() => addNode(k)}><Icon name={kinds[k].icon} size={14} />{kinds[k].label}</button>
              ))}
            </div>
            <div className={x.seg} role="group" aria-label="طريقة العرض">
              <button type="button" aria-pressed={view === 'canvas'} onClick={() => setView('canvas')}>لوحة</button>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>قائمة</button>
            </div>
          </div>
          {view === 'canvas' ? (
            <Canvas flow={flow} selected={param} onPick={(id) => go('build', id)} onMove={(id, px, py) => patch(id, { x: px, y: py })} />
          ) : (
            <ol className={x.list}>
              {flow.nodes.map((n) => (
                <li key={n.id}>
                  <Link to={href('build', n.id)} go={() => go('build', n.id)} current={n.id === param} className={`${x.item} ${x[n.type]}`}>
                    <span className={x.kind}>{kinds[n.type].label}</span>
                    <span className={x.grow}>
                      <strong>{n.title || 'بلا اسم'}</strong>
                      <small>
                        {outputs(n).length ? outputs(n).map((o) => `${o.label ? `${o.label}: ` : 'التالي: '}${flow.nodes.find((q) => q.id === o.to)?.title ?? 'نهاية'}`).join('، ') : `تحويل إلى ${n.team}`}
                      </small>
                    </span>
                    <Icon name="chevL" size={16} />
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
        <aside className={`${x.panel} ${param ? x.panelFirst : ''}`} aria-label="تفاصيل الخطوة">
          {param && !selected ? (
            <div className={x.empty}><p>هذه الخطوة غير موجودة، ربما حذفت أو تغير القالب.</p><Link to={href('build')} go={() => go('build')} className={x.btn}>العودة للمسار</Link></div>
          ) : selected ? (
            <>
              <div className={x.spread}>
                <h2>{kinds[selected.type].label}</h2>
                <button type="button" className={x.iconBtn} aria-label="أغلق المحرر" onClick={() => go('build')}><Icon name="x" size={16} /></button>
              </div>
              <Editor n={selected} nodes={flow.nodes} isStart={flow.nodes[0]?.id === selected.id} onChange={(p) => patch(selected.id, p)} onDelete={() => setDoomed(selected.id)} />
            </>
          ) : (
            <div className={x.stack}>
              <button type="button" className={`${x.btn} ${x.own}`} onClick={() => { setBizTried(false); setSetup(true); }}>أنشئ مساراً لنشاطك</button>
              <h2>فحص المسار</h2>
              <label className={x.field}>
                <span>اسم المسار</span>
                <input className={x.input} value={flow.name} maxLength={40} onChange={(e) => editFlow((f) => ({ ...f, name: e.target.value }))} />
                {!flow.name.trim() && <small className={x.err}>اكتب اسماً للمسار قبل الحفظ.</small>}
              </label>
              {!issues.length ? (
                <p className={x.clean}>لا توجد مشاكل. المسار جاهز.</p>
              ) : (
                <ul className={x.issues}>
                  {issues.map((i, k) => (
                    <li key={k}>
                      <Link to={href('build', i.node)} go={() => go('build', i.node)}><span className={`${x.mark} ${i.error ? x.markBad : ''}`}>{i.error ? 'خطأ' : 'تنبيه'}</span><span>{i.text}</span></Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className={x.hint}>اختر خطوة لتعديلها. في اللوحة يمكنك سحبها بالفأرة أو تحريكها بأزرار الأسهم.</p>
            </div>
          )}
          {previous && (
            <button type="button" className={`${x.btn} ${x.undo}`} onClick={() => { setFlow(previous.flow); if (previous.handoffs) setHandoffs(previous.handoffs); if (previous.live) setLive(previous.live); setPrevious(null); say('استعدنا النسخة السابقة.'); }} ><Icon name="refresh" size={14} /> تراجع عن آخر حذف أو قالب</button>
          )}
        </aside>
      </div>
    );
  }

  function renderAnalytics() {
    const { visits, exits } = statsFor(flow, live);
    const startVisits = visits[flow.nodes[0]?.id] ?? 0;
    const rows = flow.nodes.filter((n) => visits[n.id] > 0);
    const rate = (id: string) => (visits[id] ? Math.min(100, Math.round((exits[id] / visits[id]) * 100)) : 0);
    const worst = [...rows].sort((a, b) => exits[b.id] - exits[a.id])[0];
    const reached = flow.nodes.filter((n) => n.type === 'handoff').reduce((a, n) => a + visits[n.id], 0);
    const bars = flow.biz ? [0, 0, 0, 0, 0, 0, live.runs] : [...weekly.slice(0, 6), weekly[6] + live.runs];
    const top = Math.max(1, ...bars);
    const share = startVisits ? Math.min(100, Math.round((reached / startVisits) * 100)) : 0;
    const leaking = worst && exits[worst.id] > 0 ? worst.id : '';
    return (
      <div className={x.wrap}>
        <p className={x.hint}>{flow.biz ? 'الأرقام من تجاربك في المعاينة فقط.' : 'أرقام آخر سبعة أيام، وتشمل تجاربك في المعاينة.'}</p>
        {!rows.length ? (
          <div className={x.empty}><p>ما فيه محادثات على هذا المسار بعد.</p><Link to={href('test')} go={() => go('test')} className={x.btn}>جرّب المعاينة</Link></div>
        ) : !leaking && <p className={x.empty}>لا يوجد تسرب مسجل لهذا المسار.</p>}
        <div className={x.scroller}>
          <table className={x.table}>
            <thead>
              <tr><th scope="col">الخطوة</th><th scope="col">وصلوا</th><th scope="col">غادروا</th><th scope="col">النسبة</th></tr>
            </thead>
            <tbody>
              {rows.map((n) => (
                <tr key={n.id} className={n.id === leaking ? x.worst : undefined}>
                  <th scope="row">
                    {n.id === leaking ? (
                      <>
                        {n.title}
                        <Link to={href('build', n.id)} go={() => go('build', n.id)} className={x.fix}>عدّل</Link>
                      </>
                    ) : (
                      <Link to={href('build', n.id)} go={() => go('build', n.id)}>{n.title}</Link>
                    )}
                  </th>
                  <td className={x.num}>{fmt(visits[n.id])}</td>
                  <td className={x.num}>{fmt(exits[n.id])}</td>
                  <td className={x.num}>{rate(n.id)}%</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row">محادثات بدأت</th><td className={x.num} colSpan={3}>{fmt(startVisits)}</td></tr>
              <tr><th scope="row">وصلت لموظف</th><td className={x.num} colSpan={3}>{fmt(reached)} ({share}%)</td></tr>
              <tr><th scope="row">تجاربك في المعاينة</th><td className={x.num} colSpan={3}>{fmt(live.runs)}</td></tr>
            </tfoot>
          </table>
        </div>
        <section className={x.daily}>
          <h2>المحادثات خلال 7 أيام</h2>
          <svg className={x.chart} viewBox="0 0 420 160" role="img" aria-label={`المحادثات اليومية من الأقدم: ${bars.join('، ')}`}>
            {bars.map((v, i) => (
              <g key={i} transform={`translate(${(6 - i) * 60 + 12} 0)`}>
                <rect x="0" y={130 - (v / top) * 108} width="36" height={(v / top) * 108} />
                <text x="18" y={122 - (v / top) * 108} textAnchor="middle">{v}</text>
                <text x="18" y="150" textAnchor="middle">{gDate(day(i - 6), { day: 'numeric', month: 'numeric' })}</text>
              </g>
            ))}
          </svg>
        </section>
      </div>
    );
  }

  function renderTemplates() {
    const found = templates.filter((t) => `${t.title} ${t.about} ${t.tag}`.includes(search.trim()));
    return (
      <div className={x.wrap}>
        <label className={x.field}>
          <span>ابحث في القوالب</span>
          <input className={x.input} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="حجز، متجر، مبيعات" />
        </label>
        {!found.length && (<div className={x.empty}><p>لا يوجد قالب يطابق «{search}».</p><button type="button" className={x.btn} onClick={() => setSearch('')}>امسح البحث</button></div>)}
        <ul className={x.templates}>
          {found.map((t) => {
            const f = t.make();
            const left = Math.min(...f.nodes.map((n) => n.x)) - 20;
            const top = Math.min(...f.nodes.map((n) => n.y)) - 20;
            const wide = Math.max(...f.nodes.map((n) => n.x + NW)) + 20 - left;
            const tall = Math.max(...f.nodes.map((n) => n.y + NH)) + 20 - top;
            return (
              <li key={t.id} className={x.template}>
                <svg viewBox={`${left} ${top} ${wide} ${tall}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`شكل المسار: ${arCount(f.nodes.length, 'خطوة واحدة', 'خطوتان', 'خطوات', 'خطوة')}`}>
                  {f.nodes.flatMap((n) =>
                    outputs(n).map((o, i, out) => {
                      const to = f.nodes.find((q) => q.id === o.to);
                      return to ? <path key={`${n.id}${i}`} d={to.y > n.y ? wirePath(f.nodes, n, to, portX(n, i, out.length)) : `M${n.x + NW / 2} ${n.y + NH / 2} L${to.x + NW / 2} ${to.y + NH / 2}`} /> : null;
                    }),
                  )}
                  {f.nodes.map((n) => (
                    <rect key={n.id} className={x[n.type]} x={n.x} y={n.y} width={NW} height={NH} rx="6" />
                  ))}
                </svg>
                <div>
                  <h2>{t.title}</h2>
                  <p>{t.about}</p>
                  <span className={x.category}>{t.tag}</span>
                </div>
                <button type="button" className={x.btn} onClick={() => setChosen(t)}>استخدم القالب</button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  function renderInbox() {
    const found = handoffs.filter((h) => (status === 'all' || h.open === (status === 'open')) && `${h.ref} ${h.name} ${h.mobile} ${h.team}`.includes(query.trim()));
    const item = handoffs.find((h) => h.id === param);
    const update = (id: string, p: (h: Handoff) => Handoff) => {
      setPrevious(null); // undoing a template switch must not drop this reply or status change
      setHandoffs((list) => list.map((h) => (h.id === id ? p(h) : h)));
    };
    function send(e: FormEvent) {
      e.preventDefault();
      if (!item) return;
      if (reply.trim().length < 2) { setReplyErr('اكتب رداً قبل الإرسال.'); return; }
      runReply(() => {
        update(item.id, (h) => ({ ...h, lines: [...h.lines, { from: 'agent', text: reply.trim() }] }));
        setReply('');
        say('أضيف ردك إلى المحادثة.');
      });
    }
    return (
      <div className={`${x.inbox} ${param ? x.reading : ''}`}>
        <section className={x.queue} aria-label="طلبات التحويل">
          <input className={x.input} type="search" aria-label="ابحث بالاسم أو الجوال" placeholder="اسم أو جوال أو فريق" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className={x.seg} role="group" aria-label="الحالة">
            {(['all', 'open', 'closed'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)}>{k === 'all' ? 'الكل' : k === 'open' ? 'مفتوحة' : 'مغلقة'}</button>
            ))}
          </div>
          <button type="button" className={x.btn} disabled={!found.length} onClick={() => download('mujib-handoffs.csv', csvFor(found), 'text/csv;charset=utf-8')}>تصدير CSV</button>
          {!handoffs.length && (<div className={x.empty}><p>ما فيه تحويلات بعد</p><Link to={href('test')} go={() => go('test')} className={x.btn}>جرّب المعاينة</Link></div>)}
          {!!handoffs.length && !found.length && (
            <div className={x.empty}>
              <p>لا توجد طلبات مطابقة.</p>
              <button type="button" className={x.btn} onClick={() => { setQuery(''); setStatus('all'); }} >امسح التصفية</button>
            </div>
          )}
          <ul>
            {found.map((h) => (
              <li key={h.id}>
                <Link to={href('inbox', h.id)} go={() => { setReply(''); setReplyErr(''); go('inbox', h.id); }} current={h.id === param} className={x.ticket} >
                  <span className={x.stubEnd}>
                    <b>{h.ref}</b>
                    <span>{gDate(h.date)}</span>
                    <span>{time12(h.time)}</span>
                  </span>
                  <span className={x.slip}>
                    <strong>{h.name}</strong>
                    <small className={x.num}>{h.mobile || 'لم يترك رقماً'}</small>
                    <span className={x.slipFoot}>
                      <small>{h.team}، {h.channel}</small>
                      {h.open ? <span className={`${x.waiting} ${overdue(h) ? x.late : ''}`}>{overdue(h) ? 'تجاوز المهلة' : 'بانتظار الرد'}</span> : <span className={x.stamp}>أغلق</span>}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className={x.thread} aria-label="المحادثة">
          {!item ? (
            <div className={x.blank}>
              <p>{param ? 'هذا الطلب غير موجود.' : 'اختر طلباً لقراءة المحادثة والرد عليها.'}</p>
              {param && (<Link to={href('inbox')} go={() => go('inbox')} className={x.btn}>كل الطلبات</Link>)}
            </div>
          ) : (
            <>
              <header className={x.threadHead}>
                <Link to={href('inbox')} go={() => go('inbox')} className={x.back}><Icon name="arrowR" size={16} /> الطلبات</Link>
                <div className={x.grow}><h2>{item.name}</h2><small className={x.num}>{item.ref}، {item.mobile || 'لم يترك رقماً'}</small></div>
                <button type="button" className={x.btn} onClick={() => { update(item.id, (h) => ({ ...h, open: !h.open })); say(item.open ? 'الطلب الآن مغلق. تقدر تعيد فتحه.' : 'أعيد فتح الطلب.'); }} >{item.open ? 'أغلق الطلب' : 'أعد الفتح'}</button>
              </header>
              <div className={x.actions}>
                <button type="button" className={x.btn} onClick={() => copy(summaryFor(item), 'نسخنا الملخص.')}>انسخ الملخص</button>
                {/^05\d{8}$/.test(item.mobile) && (<a className={x.btn} href={`https://wa.me/966${item.mobile.slice(1)}`} target="_blank" rel="noreferrer">افتح واتساب</a>)}
              </div>
              <div className={x.log}>
                {item.lines.map((l, i) => (
                  <Bubble key={i} line={l} />
                ))}
              </div>
              {item.open ? (
                <form className={x.replyForm} onSubmit={send} noValidate>
                  <label className={`${x.field} ${x.grow}`}>
                    <span>ردك</span>
                    <input className={x.input} value={reply} aria-invalid={!!replyErr} onChange={(e) => { setReply(e.target.value); setReplyErr(''); }} />
                    {replyErr && <small className={x.err}>{replyErr}</small>}
                  </label>
                  <button type="submit" className={x.primary} disabled={replying}><Icon name="send" size={14} /> {replying ? 'يُرسل...' : 'أرسل'}</button>
                </form>
              ) : (
                <p className={x.hint}>الطلب مغلق. أعد فتحه للرد.</p>
              )}
            </>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>مجيب</span>
        <nav className={x.tabs} aria-label="أقسام مجيب">
          {pages.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={page === p}>
              {pageTitles[p]}
              {p === 'inbox' && openCount > 0 && <b className={x.num}>{openCount}</b>}
            </Link>
          ))}
        </nav>
        <div className={x.publish}>
          <small>{errors ? arCount(errors, 'خطأ واحد', 'خطآن', 'أخطاء', 'خطأً') : dirty ? 'تعديلات غير محفوظة' : 'النسخة محفوظة'}</small>
          <button type="button" className={x.primary} disabled={!dirty || errors > 0 || !flow.name.trim() || publishing} onClick={() => runPublish(() => { setPublished(JSON.stringify(flow)); say('حفظنا النسخة في هذا المتصفح.'); }, 900) } >{publishing ? 'يحفظ...' : 'احفظ النسخة'}</button>
          <button type="button" className={x.btn} onClick={() => setExporting(true)}>صدّر</button>
        </div>
      </header>
      <main className={x.main}>
        <h1 className={page === 'build' || page === 'test' ? x.flowTitle : x.pageTitle}>{page === 'build' || page === 'test' ? flow.name || 'مسار بلا اسم' : page === 'analytics' ? 'المغادرة حسب الخطوة' : page === 'templates' ? 'القوالب' : 'التحويلات'}</h1>
        {page === 'build' && renderBuild()}
        {page === 'test' && <Tester flow={flow} onCount={count} onHandoff={addHandoff} href={href('inbox', handoffs[0]?.id)} go={() => go('inbox', handoffs[0]?.id)} />}
        {page === 'analytics' && renderAnalytics()}
        {page === 'templates' && renderTemplates()}
        {page === 'inbox' && renderInbox()}
      </main>
      {doomed && (
        <Dialog title="حذف الخطوة" onClose={() => setDoomed(null)}>
          <p>ستحذف الخطوة وتنقطع الوصلات المتجهة إليها.</p>
          <div className={x.row}>
            <button type="button" className={x.danger} onClick={removeNode}>احذف</button>
            <button type="button" className={x.btn} onClick={() => setDoomed(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      {chosen && (
        <Dialog title={`استخدام قالب ${chosen.title}`} onClose={() => setChosen(null)}>
          <p>يحل القالب محل المسار الحالي، وتتصفر تجارب المعاينة، وتتبدل التحويلات. تقدر تتراجع من صفحة المسار قبل أي تعديل.</p>
          <div className={x.row}>
            <button type="button" className={x.primary} onClick={applyTemplate}>استبدل المسار</button>
            <button type="button" className={x.btn} onClick={() => setChosen(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      {exporting && (
        <Dialog title="صدّر المسار" onClose={() => setExporting(false)}>
          <label className={x.field}>
            <span>قائمة واتساب المرقمة</span>
            <textarea className={`${x.input} ${x.script}`} rows={12} readOnly value={scriptFor(flow)} />
          </label>
          <div className={x.row}>
            <button type="button" className={x.primary} onClick={() => copy(scriptFor(flow), 'نسخنا القائمة.')}>انسخ النص</button>
            <button type="button" className={x.btn} onClick={() => download('mujib-flow.json', JSON.stringify(flow, null, 2), 'application/json')}>نزّل JSON</button>
          </div>
          <label className={x.field}>
            <span>استورد مسار من ملف JSON</span>
            <input className={x.input} type="file" accept="application/json,.json" onChange={(e) => { void importFlow(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <button type="button" className={x.btn} onClick={() => setExporting(false)}>أغلق</button>
        </Dialog>
      )}
      {setup && (
        <Dialog title="مسار جديد لنشاطك" onClose={() => setSetup(false)}>
          <form className={x.stack} onSubmit={createOwn} noValidate>
            <label className={x.field}>
              <span>اسم النشاط</span>
              <input className={x.input} value={biz.name} maxLength={30} onChange={(e) => setBiz({ ...biz, name: e.target.value })} />
            </label>
            <fieldset className={x.group}>
              <legend>أيام الدوام</legend>
              <div className={x.days}>
                {weekDays.map((d, i) => (
                  <label key={d}>
                    <input type="checkbox" checked={biz.days.includes(i)} onChange={(e) => setBiz({ ...biz, days: e.target.checked ? [...biz.days, i] : biz.days.filter((v) => v !== i) })} />
                    {d}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className={x.row}>
              <label className={x.field}><span>من</span><input className={x.input} type="time" value={biz.from} onChange={(e) => setBiz({ ...biz, from: e.target.value })} /></label>
              <label className={x.field}><span>إلى</span><input className={x.input} type="time" value={biz.to} onChange={(e) => setBiz({ ...biz, to: e.target.value })} /></label>
            </div>
            {bizTried && bizErr && <small className={x.err} role="alert">{bizErr}</small>}
            <p className={x.hint}>يحل المسار الجديد محل الحالي، وتنمسح التحويلات والأرقام الحالية بلا تراجع.</p>
            <div className={x.row}>
              <button type="submit" className={x.primary}>أنشئ المسار</button>
              <button type="button" className={x.btn} onClick={() => setSetup(false)}>إلغاء</button>
            </div>
          </form>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
