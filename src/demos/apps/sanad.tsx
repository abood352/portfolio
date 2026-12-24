import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import { useEffect, useRef, useState, type Dispatch, type FormEvent, type KeyboardEvent, type ReactNode, type SetStateAction } from 'react';
import { gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './sanad.module.css';

const pages = ['inbox', 'ticket', 'live', 'kb', 'reports'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { inbox: 'صندوق الوارد', ticket: 'التذكرة', live: 'الدردشة الحية', kb: 'قاعدة المعرفة', reports: 'التقارير' };
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'inbox', label: 'الوارد', icon: 'inbox' },
  { id: 'live', label: 'الدردشة', icon: 'message' },
  { id: 'kb', label: 'المعرفة', icon: 'book' },
  { id: 'reports', label: 'التقارير', icon: 'chart' },
];

const ME = 'نورة العتيبي';
const agents = [ME, 'فهد القحطاني', 'ريم الشهري', 'سلطان الدوسري'];

type Status = 'open' | 'pending' | 'resolved';
type Priority = 'urgent' | 'high' | 'normal';
type Channel = 'email' | 'chat' | 'phone';
type MsgKind = 'customer' | 'agent' | 'note' | 'system';

const statusLabel: Record<Status, string> = { open: 'مفتوحة', pending: 'بانتظار العميل', resolved: 'محلولة' };
const priorityLabel: Record<Priority, string> = { urgent: 'عاجلة', high: 'مرتفعة', normal: 'عادية' };
const channelLabel: Record<Channel, string> = { email: 'بريد', chat: 'دردشة', phone: 'هاتف' };

interface Msg {
  id: string;
  kind: MsgKind;
  author: string;
  text: string;
  at: number;
}
interface Ticket {
  id: string;
  subject: string;
  /** sample customer id, empty for tickets typed in by the visitor (then `contact` is used) */
  customer: string;
  contact?: { name: string; phone: string };
  orderId?: string;
  channel: Channel;
  status: Status;
  priority: Priority;
  assignee: string;
  createdAt: number;
  /** timestamp the first-reply window ends */
  dueAt: number;
  /** milliseconds left when the clock was paused (waiting on the customer) */
  pausedLeft?: number;
  slaTotal: number;
  firstReply: number | null;
  resolvedAt: number | null;
  rating: number;
  messages: Msg[];
}
interface Customer {
  id: string;
  name: string;
  city: string;
  phone: string;
  email: string;
  plan: string;
  since: string;
  orders: { id: string; total: number; state: string }[];
}

const customers: Customer[] = [
  { id: 'c1', name: 'عبدالله الحربي', city: 'الرياض', phone: '0551234870', email: 'abdullah@example.com', plan: 'ذهبية', since: addDays(todayIso(), -640), orders: [{ id: 'ط-118342', total: 1339.75, state: 'قيد الشحن' }, { id: 'ط-117102', total: 287.5, state: 'مُسلّم' }] },
  { id: 'c2', name: 'سارة الغامدي', city: 'جدة', phone: '0504478213', email: 'sara@example.com', plan: 'أساسية', since: addDays(todayIso(), -210), orders: [{ id: 'ط-118507', total: 574.99, state: 'مُسلّم' }] },
  { id: 'c3', name: 'خالد المطيري', city: 'الدمام', phone: '0567789034', email: 'khalid@example.com', plan: 'منشأة', since: addDays(todayIso(), -980), orders: [{ id: 'ط-117699', total: 8613.5, state: 'مُسلّم' }, { id: 'ط-117450', total: 4162.45, state: 'مُسلّم' }] },
  { id: 'c4', name: 'منيرة السبيعي', city: 'المدينة المنورة', phone: '0533012564', email: '', plan: 'أساسية', since: addDays(todayIso(), -45), orders: [{ id: 'ط-118622', total: 203.55, state: 'قيد التجهيز' }] },
  { id: 'c5', name: 'ياسر الزهراني', city: 'الطائف', phone: '', email: 'yasser@example.com', plan: 'ذهبية', since: addDays(todayIso(), -400), orders: [{ id: 'ط-117588', total: 919.8, state: 'مرتجع' }] },
  { id: 'c6', name: 'مؤسسة عبدالرحمن بن محمد السويلم للتكييف والتبريد', city: 'بريدة', phone: '0556190427', email: 'accounts@example.com', plan: 'منشأة', since: addDays(todayIso(), -520), orders: [{ id: 'ط-117936', total: 8613.5, state: 'مُسلّم' }] },
];
const customerOf = (t: Ticket): Customer =>
  customers.find((c) => c.id === t.customer) ?? { id: '', name: t.contact?.name ?? '', phone: t.contact?.phone ?? '', city: '', email: '', plan: '', since: '', orders: [] };

const slaMinutes: Record<Priority, number> = { urgent: 60, high: 240, normal: 480 };

const seedTickets = (): Ticket[] => {
  const now = Date.now();
  const at = (mins: number) => now - mins * 60_000;
  const m = (id: string, kind: MsgKind, author: string, mins: number, text: string): Msg => ({ id, kind, author, at: at(mins), text });
  const base = { firstReply: null, resolvedAt: null, rating: 0 };
  /** open or waiting ticket: created `age` minutes ago with `left` minutes of SLA */
  const sla = (age: number, left: number) => ({ createdAt: at(age), dueAt: at(-left), slaTotal: age + left });
  /** older resolved ticket, `days` ago */
  const past = (id: string, days: number, customer: string, subject: string, channel: Channel, priority: Priority, assignee: string, reply: number, rating: number, ask: string, answer: string): Ticket => {
    const age = days * 1440 + 90;
    const name = customers.find((c) => c.id === customer)!.name;
    return {
      id, subject, customer, channel, priority, assignee, status: 'resolved', createdAt: at(age), dueAt: at(age - slaMinutes[priority]), slaTotal: slaMinutes[priority], firstReply: reply, resolvedAt: at(days * 1440), rating,
      messages: [m('m1', 'customer', name, age, ask), m('m2', 'agent', assignee, age - reply, answer), m('m3', 'system', assignee, days * 1440, 'تم حل التذكرة')],
    };
  };
  return [
    {
      ...base, ...sla(48, 12), id: 'SN-24817', subject: 'الشحنة متأخرة عن موعدها', customer: 'c1', orderId: 'ط-118342', channel: 'email', status: 'open', priority: 'urgent', assignee: ME,
      messages: [
        m('m1', 'customer', 'عبدالله الحربي', 48, 'السلام عليكم، طلبي ط-118342 كان المفروض يوصل أمس. رقم البوليصة AWB 4471920385 وما تحرك من يومين.'),
        m('m2', 'customer', 'عبدالله الحربي', 17, 'وين طلبي؟؟ من الأحد وأنا أنتظر'),
      ],
    },
    {
      ...base, ...sla(95, 145), id: 'SN-24809', subject: 'استرجاع مبلغ منتج وصل تالفاً', customer: 'c5', orderId: 'ط-117588', channel: 'chat', status: 'open', priority: 'high', assignee: '',
      messages: [m('m1', 'customer', 'ياسر الزهراني', 95, 'وصلني الجهاز والشاشة مكسورة. رجعته مع المندوب وأبغى أعرف متى يرجع المبلغ.')],
    },
    {
      ...base, ...sla(494, -14), id: 'SN-24786', subject: 'تعديل الرقم الضريبي في الفاتورة', customer: 'c3', orderId: 'ط-117699', channel: 'email', status: 'open', priority: 'normal', assignee: 'فهد القحطاني',
      messages: [
        m('m1', 'customer', 'خالد المطيري', 494, 'الفاتورة الأخيرة طلعت بدون الرقم الضريبي للمنشأة، ونحتاجها لإقرار ضريبة القيمة المضافة 15%.'),
        m('m2', 'note', ME, 300, 'الرقم الضريبي أضيف للحساب بعد إصدار الفاتورة. يلزم إشعار دائن وفاتورة جديدة.'),
        m('m3', 'customer', 'خالد المطيري', 70, 'للمتابعة: هل صدرت الفاتورة المعدلة؟'),
      ],
    },
    {
      ...base, ...sla(20, 220), id: 'SN-24771', subject: 'لا يصلني رمز التحقق', customer: 'c2', channel: 'phone', status: 'open', priority: 'high', assignee: '',
      messages: [m('m1', 'customer', 'سارة الغامدي', 20, 'أحاول أدخل حسابي من الصبح ورمز التحقق ما يوصل على جوالي.')],
    },
    {
      ...base, ...sla(180, 300), pausedLeft: 471 * 60_000, id: 'SN-24752', subject: 'تغيير عنوان التوصيل', customer: 'c4', orderId: 'ط-118622', channel: 'chat', status: 'pending', priority: 'normal', assignee: 'ريم الشهري', firstReply: 9,
      messages: [
        m('m1', 'customer', 'منيرة السبيعي', 180, 'ممكن أغير عنوان التوصيل للطلب ط-118622؟'),
        m('m2', 'agent', 'ريم الشهري', 171, 'ممكن. أرسلي العنوان الوطني المختصر ونحدثه قبل خروج الشحنة.'),
      ],
    },
    {
      ...base, ...sla(400, 80), id: 'SN-24698', subject: 'استفسار عن ضمان المكيف', customer: 'c2', channel: 'email', status: 'resolved', priority: 'normal', assignee: ME, firstReply: 22, resolvedAt: at(150), rating: 5,
      messages: [
        m('m1', 'customer', 'سارة الغامدي', 400, 'كم مدة ضمان المكيف السبليت؟'),
        m('m2', 'agent', ME, 378, 'الضمان سنتان على الجهاز وسبع سنوات على الضاغط.'),
        m('m3', 'system', ME, 150, 'تم حل التذكرة'),
      ],
    },
    past('SN-24655', 1, 'c6', 'موعد تركيب مكيفات المستودع', 'phone', 'high', 'سلطان الدوسري', 35, 4, 'متى يجي فني التركيب؟ المستودع حر مرة.', 'الفني مجدول غداً بين 9 و12 صباحاً.'),
    past('SN-24610', 2, 'c1', 'خصم مكرر على البطاقة', 'email', 'urgent', ME, 18, 2, 'انخصم المبلغ مرتين على نفس الطلب ط-117102.', 'أُلغيت العملية المكررة ويظهر المبلغ خلال 7 أيام عمل.'),
    past('SN-24544', 3, 'c4', 'قطعة ناقصة من الطلب', 'chat', 'high', 'ريم الشهري', 12, 5, 'وصلني الطلب ناقص الريموت.', 'نرسل الريموت مع أقرب مندوب بدون رسوم.'),
    past('SN-24471', 4, 'c5', 'تأخر فحص المرتجع', 'phone', 'normal', 'فهد القحطاني', 64, 1, 'لي أسبوع مرجع الجهاز وما أحد رد علي.', 'اكتمل الفحص اليوم وبدأ إجراء استرجاع المبلغ.'),
    past('SN-24390', 5, 'c3', 'طلب نسخة من فواتير الربع', 'email', 'normal', ME, 41, 4, 'نحتاج فواتير الربع الماضي للمحاسب.', 'أرسلنا الفواتير على البريد المسجل.'),
    past('SN-24322', 6, 'c2', 'تعديل رقم الجوال في الحساب', 'chat', 'normal', 'سلطان الدوسري', 7, 5, 'أبغى أغير رقم جوالي في الحساب.', 'تم التحديث بعد التحقق من الهوية.'),
    past('SN-24255', 11, 'c6', 'كشف حساب المنشأة', 'email', 'normal', 'فهد القحطاني', 52, 3, 'نرجو إرسال كشف الحساب حتى نهاية الشهر.', 'أُرسل الكشف على بريد الحسابات.'),
    past('SN-24187', 18, 'c1', 'استفسار عن توفر قطعة غيار', 'phone', 'normal', 'ريم الشهري', 26, 4, 'عندكم فلتر للمكيف اللي اشتريته؟', 'متوفر، ويمكن طلبه من صفحة المنتج.'),
  ];
};

interface Article {
  id: string;
  title: string;
  category: string;
  summary: string;
  body: string[];
}
const articles: Article[] = [
  { id: 'track', title: 'تتبع الشحنة ومعرفة سبب التأخير', category: 'الشحن', summary: 'رقم التتبع يصل برسالة نصية عند خروج الطلب من المستودع.', body: ['افتح صفحة طلباتي واختر الطلب ثم «تتبع الشحنة».', 'إذا مضى يومان على الموعد دون تحديث، ارفع بلاغ تأخير وسنتواصل مع الناقل خلال 4 ساعات عمل.', 'الشحنات بين المدن الرئيسية تستغرق من يومين إلى أربعة أيام.'] },
  { id: 'address', title: 'تعديل عنوان التوصيل بعد الطلب', category: 'الشحن', summary: 'يمكن تعديل العنوان ما دامت حالة الطلب «قيد التجهيز».', body: ['من صفحة الطلب اختر «تعديل العنوان» وأدخل العنوان الوطني.', 'بعد خروج الشحنة يُطلب التعديل من المندوب هاتفياً.'] },
  { id: 'refund', title: 'مدة استرجاع المبلغ بعد إرجاع المنتج', category: 'المدفوعات', summary: 'يُعاد المبلغ خلال 7 إلى 14 يوم عمل من استلام المنتج وفحصه.', body: ['يُفحص المنتج المرتجع خلال يومي عمل من وصوله للمستودع.', 'المبلغ يعود إلى وسيلة الدفع نفسها شاملاً ضريبة القيمة المضافة.', 'المنتج التالف عند الاستلام لا تُخصم عليه رسوم شحن الإرجاع.'] },
  { id: 'vat', title: 'إضافة الرقم الضريبي للفواتير', category: 'المدفوعات', summary: 'أضف الرقم الضريبي للمنشأة قبل إتمام الطلب ليظهر في الفاتورة.', body: ['من إعدادات الحساب اختر «بيانات المنشأة» وأدخل الرقم المكون من 15 خانة.', 'الفواتير السابقة تُصحح بإشعار دائن وفاتورة جديدة خلال 3 أيام عمل.'] },
  { id: 'otp', title: 'رمز التحقق لا يصل', category: 'الحساب', summary: 'تأكد من رقم الجوال ومن عدم حظر الرسائل الترويجية.', body: ['انتظر دقيقتين ثم اطلب رمزاً جديداً.', 'إن لم يصل بعد ثلاث محاولات يمكننا إرسال الرمز إلى بريدك المسجل.'] },
  { id: 'warranty', title: 'شروط الضمان على الأجهزة المنزلية', category: 'الضمان', summary: 'ضمان سنتين على الأجهزة، ولا يشمل سوء الاستخدام.', body: ['احتفظ بالفاتورة فهي وثيقة الضمان.', 'يُحدد موعد زيارة الفني خلال 3 أيام من فتح البلاغ.'] },
];

interface Saved {
  key: string;
  title: string;
  text: string;
}
const savedReplies: Saved[] = [
  { key: 'ترحيب', title: 'ترحيب', text: 'أهلاً {الاسم}، معك {الموظف}. استلمت التذكرة {التذكرة} وأتابعها.' },
  { key: 'تأخير', title: 'تأخر الشحنة', text: 'أهلاً {الاسم}، نعتذر عن تأخر الطلب {الطلب}. راجعنا الناقل وسيصل إلى {المدينة} خلال يومي عمل.' },
  { key: 'استرجاع', title: 'استرجاع المبلغ', text: 'أهلاً {الاسم}، يعود مبلغ الطلب {الطلب} خلال 7 إلى 14 يوم عمل من فحص المنتج.' },
  { key: 'تحقق', title: 'رمز التحقق', text: '{الاسم}، أرسلنا رمزاً جديداً إلى جوالك المسجل. جرّب الآن وأخبرنا بالنتيجة.' },
  { key: 'إغلاق', title: 'إغلاق التذكرة', text: '{الاسم}، سنغلق التذكرة {التذكرة}. الرد عليها يعيد فتحها.' },
];
// organisation names are used in full, people by first name
const firstName = (name: string) => (name.startsWith('مؤسسة') ? name : name.split(' ')[0]);
const fill = (text: string, t: Ticket) => {
  const c = customerOf(t);
  const values: Record<string, string> = { الاسم: firstName(c.name), التذكرة: t.id, المدينة: c.city || 'مدينتك', الطلب: t.orderId ?? c.orders[0]?.id ?? '', الموظف: ME.split(' ')[0] };
  return text.replace(/\{([^}]+)\}/g, (all, k: string) => values[k] ?? all);
};

const clockTime = (ms: number) => {
  const d = new Date(ms);
  return timeLabel(d.getHours() * 60 + d.getMinutes());
};
const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
/** time only for today, date and time for older messages */
const stamp = (ms: number) => (sameDay(ms, Date.now()) ? clockTime(ms) : `${gDate(new Date(ms).toISOString())}، ${clockTime(ms)}`);
const minutesSince = (from: number, to: number) => Math.max(1, Math.round((to - from) / 60_000));
const span = (mins: number) => {
  const n = Math.round(Math.abs(mins));
  return n >= 60 ? `${Math.floor(n / 60)} س ${n % 60} د` : `${n} د`;
};

/** Current time, ticking once a second. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/* ───────── SLA deadline ───────── */
/** `fraction` is the share of the reply window that is still left */
function slaState(t: Ticket, now: number) {
  if (t.status === 'resolved') return { tone: 'done', fraction: 0, short: 'محلولة', text: 'محلولة' };
  const share = (ms: number) => Math.min(1, Math.max(0, ms / (t.slaTotal * 60_000)));
  if (t.status === 'pending') {
    const ms = t.pausedLeft ?? 0;
    const late = ms < 0;
    const time = span(ms / 60_000);
    return { tone: 'paused', fraction: share(ms), short: late ? `متوقفة، متأخرة ${time}` : `متوقفة، باقي ${time}`, text: 'المهلة متوقفة بانتظار العميل' };
  }
  const left = Math.round((t.dueAt - now) / 1000);
  if (left < 0) return { tone: 'late', fraction: 0, short: `متأخرة ${span(left / 60)}`, text: `متأخرة ${span(left / 60)} عن مهلة الرد` };
  const fraction = share(left * 1000);
  const short = left < 900 ? `باقي ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `باقي ${span(Math.floor(left / 60))}`;
  return { tone: fraction < 0.3 ? 'soon' : 'fine', fraction, short, text: `متبقي ${span(Math.floor(left / 60))} على الرد` };
}
/** the bottom separator of a row doubles as its deadline: it grows as the reply window is used up */
function Deadline({ t, now }: { t: Ticket; now: number }) {
  const st = slaState(t, now);
  if (st.tone === 'done') return null;
  return <i className={`${x.sla} ${x[`sla_${st.tone}`]}`} style={{ inlineSize: `${(1 - st.fraction) * 100}%` }} aria-hidden="true" />;
}

/** reply time still available: frozen while waiting, a full window again after resolving */
const timeLeft = (t: Ticket) => (t.status === 'resolved' ? t.slaTotal * 60_000 : t.status === 'pending' ? (t.pausedLeft ?? 0) : t.dueAt - Date.now());
/** Arabic keyboards type Arabic-Indic digits */
const latinDigits = (v: string) => v.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));

/* ───────── composer ───────── */
function Composer({
  ticket,
  draft,
  setDraft,
  onSend,
  onCopy,
}: {
  onCopy: (text: string) => void;
  ticket: Ticket;
  draft: string;
  setDraft: (v: string) => void;
  onSend: (mode: 'reply' | 'note', text: string) => void;
}) {
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [error, setError] = useState('');
  const [pick, setPick] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [q, setQ] = useState('');
  const [pending, run] = usePending();
  const area = useRef<HTMLTextAreaElement>(null);

  const slash = mode === 'reply' && !dismissed ? /(^|\s)\/([^\s/]*)$/.exec(draft) : null;
  const matches = slash ? savedReplies.filter((r) => r.title.includes(slash[2]) || r.key.startsWith(slash[2])) : [];
  const active = Math.min(pick, Math.max(0, matches.length - 1));

  const change = (v: string) => {
    setDraft(v);
    setError('');
    setPick(0);
    setDismissed(false);
  };
  const insert = (r: Saved) => {
    change(draft.replace(/(^|\s)\/[^\s/]*$/, '$1') + fill(r.text, ticket));
    area.current?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!slash) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setDismissed(true);
    } else if (matches.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setPick((active + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
    } else if (matches.length && (e.key === 'Enter' || e.key === 'Tab')) {
      e.preventDefault();
      insert(matches[active]);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (text.length < 3) {
      setError(mode === 'reply' ? 'اكتب نص الرد قبل الإرسال (3 أحرف على الأقل).' : 'اكتب نص الملاحظة قبل الحفظ.');
      area.current?.focus();
      return;
    }
    run(() => onSend(mode, text), 600);
  };
  const found = articles.filter((a) => `${a.title} ${a.summary}`.includes(q.trim()));
  const inputId = `reply-${ticket.id}`;
  const phone = customerOf(ticket).phone;

  return (
    <>
      <form className={`${x.composer} ${mode === 'note' ? x.composerNote : ''}`} onSubmit={submit} noValidate>
        <div className={x.modes}>
          <button type="button" aria-pressed={mode === 'reply'} onClick={() => setMode('reply')}>
            رد على العميل
          </button>
          <button type="button" aria-pressed={mode === 'note'} onClick={() => setMode('note')}>
            <Icon name="lock" size={14} /> ملاحظة داخلية
          </button>
        </div>
        {slash && (
          <ul className={x.slash} role="listbox" aria-label="الردود المحفوظة">
            {matches.map((r, i) => (
              <li key={r.key} role="option" aria-selected={i === active}>
                <button type="button" onClick={() => insert(r)}>
                  <strong>/{r.key}</strong>
                  <span>{fill(r.text, ticket)}</span>
                </button>
              </li>
            ))}
            {!matches.length && <li className={x.slashNone}>لا يوجد رد محفوظ بهذا الاسم</li>}
          </ul>
        )}
        <label className={x.srOnly} htmlFor={inputId}>
          {mode === 'reply' ? 'نص الرد' : 'نص الملاحظة'}
        </label>
        <div className={x.fieldRow}>
          <textarea
            id={inputId}
            ref={area}
            className={`${x.input} ${x.area}`}
            rows={3}
            value={draft}
            placeholder={mode === 'reply' ? 'اكتب ردك، أو اكتب / للردود المحفوظة' : 'ملاحظة يراها الفريق فقط'}
            aria-invalid={!!error}
            aria-describedby={error ? `${inputId}-err` : undefined}
            onChange={(e) => change(e.target.value)}
            onKeyDown={onKey}
          />
          <button type="submit" className={`${x.btnPrimary} ${x.tap}`} disabled={pending}>
            {pending ? 'جارٍ الإرسال…' : mode === 'reply' ? 'إرسال الرد' : 'حفظ الملاحظة'}
          </button>
        </div>
        {error && (
          <p id={`${inputId}-err`} className={x.error} role="alert">
            {error}
          </p>
        )}
        <div className={x.composerBar}>
          {mode === 'reply' && (
            <>
              <button type="button" className={`${x.btn} ${x.tap}`} onClick={() => change(`${draft}${draft && !/\s$/.test(draft) ? ' ' : ''}/`)}>
                ردود محفوظة
              </button>
              <button type="button" className={`${x.btn} ${x.tap}`} onClick={() => setBrowsing(true)}>
                إدراج مقال
              </button>
            </>
          )}
          <button type="button" className={`${x.btn} ${x.tap}`} disabled={!draft.trim()} onClick={() => onCopy(draft)}>
            نسخ
          </button>
          {mode === 'reply' && phone && (
            <a className={`${x.btn} ${x.tap} ${x.wa}`} href={`https://wa.me/966${phone.slice(1)}?text=${encodeURIComponent(draft)}`} target="_blank" rel="noreferrer">
              فتح في واتساب
            </a>
          )}
        </div>
      </form>
      {browsing && (
        <Dialog title="إدراج مقال في الرد" onClose={() => setBrowsing(false)}>
          <input className={x.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في المقالات" aria-label="ابحث في المقالات" />
          <ul className={x.pickList}>
            {found.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => {
                    change(`${draft.trim() ? `${draft.trimEnd()}\n\n` : `أهلاً ${firstName(customerOf(ticket).name)}،\n`}${a.summary}`);
                    setBrowsing(false);
                    setTimeout(() => area.current?.focus(), 0);
                  }}
                >
                  <strong>{a.title}</strong>
                  <span>{a.summary}</span>
                </button>
              </li>
            ))}
          </ul>
          {!found.length && <NoResults onClear={() => setQ('')} />}
          <button type="button" className={`${x.btn} ${x.tap}`} onClick={() => setBrowsing(false)}>
            إغلاق
          </button>
        </Dialog>
      )}
    </>
  );
}

function Blank({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <p>{title}</p>
      {action}
    </div>
  );
}

function NoResults({ onClear }: { onClear: () => void }) {
  return (
    <Blank
      title="لا نتائج مطابقة"
      action={
        <button type="button" className={`${x.btn} ${x.tap}`} onClick={onClear}>
          مسح البحث
        </button>
      }
    />
  );
}

/* ───────── conversation + customer ───────── */
interface DeskProps {
  ticket: Ticket;
  now: number;
  draft: string;
  onCopy: (text: string) => void;
  setDraft: (v: string) => void;
  onSend: (mode: 'reply' | 'note', text: string) => void;
  onStatus: (status: Status) => void;
  onAssign: (who: string) => void;
}
function Conversation({ ticket, now, draft, setDraft, onSend, onStatus, onAssign, onCopy, back, onCustomer }: DeskProps & { back: ReactNode; onCustomer: () => void }) {
  const st = slaState(ticket, now);
  const end = useRef<HTMLDivElement>(null);
  const count = ticket.messages.length;
  useEffect(() => {
    const box = end.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [count]);
  return (
    <section className={x.convo} aria-label="المحادثة">
      <header className={x.convoHead}>
        <div className={x.convoTitle}>
          {back}
          <div className={x.grow}>
            <h2>{ticket.subject}</h2>
            <p>
              <span className={x.num}>{ticket.id}</span> <span className={x[`time_${st.tone}`]}>{st.text}</span>{' '}
              <button
                type="button"
                className={x.linkBtn}
                onClick={() => onCopy(`${ticket.id}\n${ticket.subject}\nالعميل: ${customerOf(ticket).name}\nالحالة: ${statusLabel[ticket.status]}`)}
              >
                نسخ الملخص
              </button>
            </p>
          </div>
          <button type="button" className={`${x.btn} ${x.tap} ${x.onlyNarrow}`} onClick={onCustomer}>
            <Icon name="user" size={16} /> العميل
          </button>
        </div>
        <div className={x.controls}>
          <span className={`${x.priority} ${x[`priority_${ticket.priority}`]}`}>أولوية {priorityLabel[ticket.priority]}</span>
          <label>
            <span>إسناد</span>
            <select className={x.input} value={ticket.assignee} onChange={(e) => onAssign(e.target.value)}>
              <option value="">غير مسندة</option>
              {agents.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>الحالة</span>
            <select className={x.input} value={ticket.status} onChange={(e) => onStatus(e.target.value as Status)}>
              {(Object.keys(statusLabel) as Status[]).map((k) => (
                <option key={k} value={k}>
                  {statusLabel[k]}
                </option>
              ))}
            </select>
          </label>
          {ticket.status === 'resolved' ? (
            <button type="button" className={`${x.btn} ${x.tap}`} onClick={() => onStatus('open')}>
              إعادة فتح
            </button>
          ) : (
            <button type="button" className={x.resolve} onClick={() => onStatus('resolved')}>
              حل التذكرة
            </button>
          )}
        </div>
        <Deadline t={ticket} now={now} />
      </header>
      <div className={x.thread}>
        {ticket.messages.map((m) =>
          m.kind === 'system' ? (
            <p key={m.id} className={x.system}>
              {m.text} بواسطة {m.author} <span>{stamp(m.at)}</span>
            </p>
          ) : (
            <article key={m.id} className={`${x.msg} ${x[`msg_${m.kind}`]}`}>
              <header>
                <strong>{m.author}</strong>
                {m.kind === 'note' && <em>ملاحظة داخلية</em>}
                <span>{stamp(m.at)}</span>
              </header>
              <p>{m.text}</p>
            </article>
          ),
        )}
        <div ref={end} />
      </div>
      <Composer key={ticket.id} ticket={ticket} draft={draft} setDraft={setDraft} onSend={onSend} onCopy={onCopy} />
    </section>
  );
}

function CustomerPane({ ticket, tickets, go, href, onClose }: { ticket: Ticket; tickets: Ticket[]; go: (p: Page, id?: string) => void; href: (p: Page, id?: string) => string; onClose: () => void }) {
  const c = customerOf(ticket);
  const others = tickets.filter((t) => t.id !== ticket.id && (c.id ? t.customer === c.id : !!c.phone && t.contact?.phone === c.phone));
  return (
    <aside className={x.customer} aria-label="بيانات العميل">
      <button type="button" className={`${x.btn} ${x.tap} ${x.onlyNarrow}`} onClick={onClose}>
        <Icon name="arrowR" size={16} /> العودة للمحادثة
      </button>
      <div className={x.who}>
        <h3>{c.name}</h3>
        <p>{c.id ? `${c.city}، باقة ${c.plan}` : 'عميل جديد'}</p>
      </div>
      <dl className={x.facts}>
        <dt>الجوال</dt>
        <dd className={c.phone ? x.num : undefined}>{c.phone || 'غير مسجل'}</dd>
        <dt>البريد</dt>
        <dd className={c.email ? x.num : undefined}>{c.email || 'غير مسجل'}</dd>
        {c.since && (
          <>
            <dt>عميل منذ</dt>
            <dd>{gDate(c.since, { month: 'long', year: 'numeric' })}</dd>
          </>
        )}
        <dt>القناة</dt>
        <dd>{channelLabel[ticket.channel]}</dd>
      </dl>
      <h4>الطلبات</h4>
      {!c.orders.length && <p className={x.small}>لا توجد طلبات.</p>}
      <ul className={x.orders}>
        {c.orders.map((o) => (
          <li key={o.id}>
            <strong>{o.id}</strong>
            <span>{o.state}</span>
            <b>{sar(o.total, 2)}</b>
          </li>
        ))}
      </ul>
      <h4>تذاكر أخرى</h4>
      {others.length ? (
        <ul className={x.related}>
          {others.map((t) => (
            <li key={t.id}>
              <Link to={href('ticket', t.id)} go={() => go('ticket', t.id)}>
                <span>{t.subject}</span>
                <small>{statusLabel[t.status]}</small>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={x.small}>لا توجد تذاكر أخرى.</p>
      )}
    </aside>
  );
}

/* ───────── queue ───────── */
const views = [
  { id: 'active', label: 'المفتوحة', test: (t: Ticket) => t.status === 'open' },
  { id: 'mine', label: 'المسندة لي', test: (t: Ticket) => t.status !== 'resolved' && t.assignee === ME },
  { id: 'free', label: 'غير مسندة', test: (t: Ticket) => t.status !== 'resolved' && !t.assignee },
  { id: 'pending', label: 'بانتظار العميل', test: (t: Ticket) => t.status === 'pending' },
  { id: 'resolved', label: 'المحلولة', test: (t: Ticket) => t.status === 'resolved' },
] as const;
type ViewId = (typeof views)[number]['id'];
const urgency = (t: Ticket) => (t.status === 'open' ? t.dueAt : t.status === 'pending' ? 1e14 : 2e14 - (t.resolvedAt ?? 0));

function Queue({
  tickets,
  now,
  onNew,
  view,
  setView,
  q,
  setQ,
  list,
  selected,
  go,
  href,
}: {
  tickets: Ticket[];
  now: number;
  onNew: () => void;
  view: ViewId;
  setView: (v: ViewId) => void;
  q: string;
  setQ: (v: string) => void;
  list: Ticket[];
  selected: string;
  go: (p: Page, id?: string) => void;
  href: (p: Page, id?: string) => string;
}) {
  return (
    <section className={x.queue} aria-label="قائمة التذاكر">
      <div className={x.queueHead}>
        <button type="button" className={`${x.btnPrimary} ${x.tap}`} onClick={onNew}>
          تذكرة جديدة
        </button>
      </div>
      <div className={x.views}>
        {views.map((v) => (
          <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}>
            {v.label}
            <b className={x.num}>{tickets.filter(v.test).length}</b>
          </button>
        ))}
      </div>
      <input className={x.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالعنوان أو العميل أو الرقم" aria-label="ابحث في التذاكر" />
      {list.length ? (
        <ul className={x.tickets}>
          {list.map((t) => (
            <li key={t.id}>
              <Link to={href('inbox', t.id)} go={() => go('inbox', t.id)} current={t.id === selected} className={x.ticket}>
                <span className={x.rowTop}>
                  <strong>{customerOf(t).name}</strong>
                  <span className={x[`time_${slaState(t, now).tone}`]}>{slaState(t, now).short}</span>
                </span>
                <span className={x.rowSubject}>{t.subject}</span>
                <span className={x.rowMeta}>
                  <span>{channelLabel[t.channel]}</span>
                  <span>{t.assignee ? t.assignee.split(' ')[0] : 'غير مسندة'}</span>
                  {t.priority !== 'normal' && <span className={x[`priority_${t.priority}`]}>{priorityLabel[t.priority]}</span>}
                </span>
                <Deadline t={t} now={now} />
              </Link>
            </li>
          ))}
        </ul>
      ) : q ? (
        <NoResults onClear={() => setQ('')} />
      ) : (
        <Blank title={tickets.length ? 'لا توجد تذاكر هنا.' : 'لا توجد تذاكر. سجّل أول مكالمة أو رسالة.'} />
      )}
    </section>
  );
}

/* ───────── new ticket ───────── */
interface NewTicket {
  name: string;
  phone: string;
  subject: string;
  channel: Channel;
  priority: Priority;
  text: string;
}
function NewTicketDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (v: NewTicket) => void }) {
  const [v, setV] = useState<NewTicket>({ name: '', phone: '', subject: '', channel: 'phone', priority: 'normal', text: '' });
  const [tried, setTried] = useState(false);
  const errors = {
    name: v.name.trim().length < 2 ? 'اكتب اسم العميل.' : '',
    phone: /^05\d{8}$/.test(v.phone.trim()) ? '' : 'رقم الجوال 10 أرقام يبدأ بـ 05.',
    subject: v.subject.trim().length < 3 ? 'اكتب موضوع التذكرة.' : '',
    text: v.text.trim().length < 3 ? 'اكتب نص الرسالة.' : '',
  };
  const set = (patch: Partial<NewTicket>) => setV((old) => ({ ...old, ...patch }));
  const error = (k: keyof typeof errors) =>
    tried && errors[k] ? (
      <em id={`nt-${k}`} className={x.error} role="alert">
        {errors[k]}
      </em>
    ) : null;
  const field = (k: keyof typeof errors) => ({
    className: x.input,
    value: v[k],
    'aria-invalid': tried && !!errors[k],
    'aria-describedby': tried && errors[k] ? `nt-${k}` : undefined,
  });
  return (
    <Dialog title="تذكرة جديدة" onClose={onClose}>
      <form
        className={x.newForm}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (Object.values(errors).some(Boolean)) return;
          onCreate({ ...v, name: v.name.trim(), phone: v.phone.trim(), subject: v.subject.trim(), text: v.text.trim() });
        }}
      >
        <label className={x.field}>
          <span>اسم العميل</span>
          <input {...field('name')} onChange={(e) => set({ name: e.target.value })} />
          {error('name')}
        </label>
        <label className={x.field}>
          <span>الجوال</span>
          <input {...field('phone')} type="tel" inputMode="numeric" dir="ltr" placeholder="05xxxxxxxx" onChange={(e) => set({ phone: latinDigits(e.target.value) })} />
          {error('phone')}
        </label>
        <label className={x.field}>
          <span>الموضوع</span>
          <input {...field('subject')} onChange={(e) => set({ subject: e.target.value })} />
          {error('subject')}
        </label>
        <label className={x.field}>
          <span>القناة</span>
          <select className={x.input} value={v.channel} onChange={(e) => set({ channel: e.target.value as Channel })}>
            {(Object.keys(channelLabel) as Channel[]).map((k) => (
              <option key={k} value={k}>
                {channelLabel[k]}
              </option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>الأولوية</span>
          <select className={x.input} value={v.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>
            {(Object.keys(priorityLabel) as Priority[]).map((k) => (
              <option key={k} value={k}>
                {priorityLabel[k]}، أول رد خلال {slaMinutes[k] / 60} س
              </option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>الرسالة</span>
          <textarea {...field('text')} rows={3} onChange={(e) => set({ text: e.target.value })} />
          {error('text')}
        </label>
        <div className={x.composerBar}>
          <button type="submit" className={`${x.btnPrimary} ${x.tap}`}>
            إنشاء
          </button>
          <button type="button" className={`${x.btn} ${x.tap}`} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── live chat ───────── */
interface Visitor {
  id: string;
  name: string;
  city: string;
  page: string;
  customer: string;
  topic: string;
  script: string[];
  suggestions: string[];
}
const visitors: Visitor[] = [
  {
    id: 'v1', name: 'سارة الغامدي', city: 'جدة', page: 'صفحة الدفع', customer: 'c2', topic: 'فشل الدفع عند إتمام الطلب',
    script: ['مرحباً، أحاول أدفع ويطلع لي أن العملية لم تكتمل.', 'بطاقة بنكية، وجربتها مرتين.', 'ما انخصم شيء من حسابي الحمد لله.', 'تمام، ضبطت الحين. شكراً لكم.'],
    suggestions: ['أهلاً سارة، أي وسيلة دفع تستخدمين؟', 'هل خُصم أي مبلغ من حسابك؟', 'فعّلي الشراء عبر الإنترنت من تطبيق البنك ثم أعيدي المحاولة.', 'يسعدنا ذلك، يومك سعيد.'],
  },
  {
    id: 'v2', name: 'خالد المطيري', city: 'الدمام', page: 'عروض الأجهزة', customer: 'c3', topic: 'طلب عرض سعر لكمية',
    script: ['السلام عليكم، عندكم خصم للكميات؟', 'نحتاج 12 مكيف سبليت لمبنى إداري.', 'نعم أرسلوا العرض على البريد المسجل.'],
    suggestions: ['وعليكم السلام، نعم. كم الكمية المطلوبة؟', 'ممتاز، هل أرسل لكم عرض السعر شاملاً الضريبة 15%؟', 'سيصلكم العرض خلال يوم عمل.'],
  },
  {
    id: 'v3', name: 'منيرة السبيعي', city: 'المدينة المنورة', page: 'طلباتي', customer: 'c4', topic: 'موعد وصول الطلب',
    script: ['متى يوصل طلبي ط-118622؟', 'أنا خارج المدينة يوم الخميس، ينفع يوصل قبله؟', 'ممتاز، يعطيكم العافية.'],
    suggestions: ['أهلاً منيرة، طلبك قيد التجهيز ويصل خلال يومين.', 'سنجدول التسليم الأربعاء ونرسل لك رسالة تأكيد.', 'الله يعافيك.'],
  },
];
interface ChatMsg {
  from: 'visitor' | 'agent';
  text: string;
  at: number;
}
type Chats = Record<string, ChatMsg[]>;

function Live({ chats, setChats, onConvert }: { chats: Chats; setChats: Dispatch<SetStateAction<Chats>>; onConvert: (v: Visitor, msgs: ChatMsg[]) => void }) {
  const [vid, setVid] = useState('v1');
  const [undo, setUndo] = useState<{ vid: string; msgs: ChatMsg[] } | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const v = visitors.find((i) => i.id === vid) ?? visitors[0];
  const msgs = chats[v.id] ?? [];
  const said = msgs.filter((m) => m.from === 'visitor').length;
  const replied = msgs.filter((m) => m.from === 'agent').length;
  const typing = said < v.script.length && said <= replied;
  const ended = said === v.script.length && replied >= said;

  useEffect(() => {
    if (!typing) return;
    const t = setTimeout(() => setChats((all) => ({ ...all, [v.id]: [...(all[v.id] ?? []), { from: 'visitor', text: v.script[said], at: Date.now() }] })), said ? 2200 : 1400);
    return () => clearTimeout(t);
  }, [typing, said, v, setChats]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [msgs.length, typing, vid]);

  const send = (value: string) => {
    const clean = value.trim();
    if (!clean) {
      setError('اكتب رسالة قبل الإرسال.');
      return;
    }
    setChats((all) => ({ ...all, [v.id]: [...(all[v.id] ?? []), { from: 'agent', text: clean, at: Date.now() }] }));
    setText('');
    setError('');
  };

  return (
    <div className={x.live}>
      <section className={x.visitors} aria-label="المحادثات">
        <h2>المحادثات ({visitors.length})</h2>
        <ul>
          {visitors.map((i) => {
            const last = chats[i.id]?.at(-1);
            return (
              <li key={i.id}>
                <button type="button" className={x.ticket} aria-pressed={i.id === v.id} onClick={() => { setVid(i.id); setText(''); setError(''); }}>
                  <span className={x.rowTop}>
                    <strong>{i.name}</strong>
                    {last && <span className={x.num}>{clockTime(last.at)}</span>}
                  </span>
                  <span className={x.rowSubject}>{last ? last.text : i.topic}</span>
                  <span className={x.rowMeta}>
                    <span>{i.city}</span>
                    <span>{i.page}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section className={x.chat} aria-label={`محادثة ${v.name}`}>
        <header className={x.chatHead}>
          <div className={x.grow}>
            <h2>{v.name}</h2>
            <p>
              {v.city}، يتصفح الآن: {v.page}
            </p>
          </div>
        </header>
        <div className={x.thread} ref={log} role="log" aria-live="polite">
          {!msgs.length && !typing && <Blank title="لم تبدأ المحادثة" />}
          {msgs.map((m, i) => (
            <article key={i} className={`${x.msg} ${m.from === 'agent' ? x.msg_agent : x.msg_customer}`}>
              <header>
                <strong>{m.from === 'agent' ? 'أنت' : v.name}</strong>
                <span>{clockTime(m.at)}</span>
              </header>
              <p>{m.text}</p>
            </article>
          ))}
          {typing && (
            <p className={x.typing}>{v.name.split(' ')[0]} يكتب الآن</p>
          )}
          {ended && <p className={x.system}>أنهى العميل المحادثة</p>}
        </div>
        <form
          className={x.composer}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          {!typing && !ended && v.suggestions[replied] && (
            <button type="button" className={x.suggest} onClick={() => send(v.suggestions[replied])}>
              <b>رد مقترح</b> {v.suggestions[replied]}
            </button>
          )}
          <div className={x.liveRow}>
            <input className={x.input} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} placeholder="اكتب رسالتك" aria-label="رسالة للزائر" aria-invalid={!!error} />
            <button type="submit" className={`${x.btnPrimary} ${x.tap}`} disabled={typing}>
              إرسال الرد
            </button>
          </div>
          {error && (
            <p className={x.error} role="alert">
              {error}
            </p>
          )}
          <div className={x.composerBar}>
            <button type="button" className={`${x.btn} ${x.tap}`} disabled={!said} onClick={() => onConvert(v, msgs)}>
              تحويل إلى تذكرة
            </button>
            <button type="button" className={`${x.btn} ${x.tap}`} disabled={!msgs.length} onClick={() => { setUndo({ vid: v.id, msgs }); setChats((all) => ({ ...all, [v.id]: [] })); }}>
              إعادة المحادثة
            </button>
            {undo?.vid === v.id && (
              <button
                type="button"
                className={`${x.btn} ${x.tap}`}
                onClick={() => {
                  setChats((all) => ({ ...all, [v.id]: undo.msgs }));
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}

/* ───────── knowledge base ───────── */
function Kb({ param, go, href }: { param: string; go: (p: Page, id?: string) => void; href: (p: Page, id?: string) => string }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('الكل');
  const [votes, setVotes] = usePersisted<Record<string, 'yes' | 'no'>>('sanad:votes', {});
  const back = (
    <Link to={href('kb')} go={() => go('kb')} className={x.back}>
      <Icon name="arrowR" size={16} /> كل المقالات
    </Link>
  );
  if (param) {
    const a = articles.find((i) => i.id === param);
    if (!a) return <div className={x.page}><Blank title="المقال غير موجود" action={back} /></div>;
    return (
      <article className={`${x.page} ${x.article}`}>
        {back}
        <h2>{a.title}</h2>
        <p className={x.lead}>{a.summary}</p>
        {a.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <div className={x.vote}>
          <span>المقال محدّث؟</span>
          {(['yes', 'no'] as const).map((v) => (
            <button key={v} type="button" className={`${x.btn} ${x.tap}`} aria-pressed={votes[a.id] === v} onClick={() => setVotes((all) => ({ ...all, [a.id]: v }))}>
              {votes[a.id] === v && <Icon name="check" size={15} />} {v === 'yes' ? 'نعم' : 'لا'}
            </button>
          ))}
          {votes[a.id] && <em role="status">سُجّلت الملاحظة</em>}
        </div>
      </article>
    );
  }
  const cats = ['الكل', ...new Set(articles.map((a) => a.category))];
  const list = articles.filter((a) => (cat === 'الكل' || a.category === cat) && `${a.title} ${a.summary} ${a.body.join(' ')}`.includes(q.trim()));
  return (
    <div className={x.page}>
      <input className={x.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث، مثال: استرجاع المبلغ" aria-label="ابحث في قاعدة المعرفة" />
      <div className={x.cats}>
        {cats.map((c) => (
          <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      {list.length ? (
        <ul className={x.kbList}>
          {list.map((a) => (
            <li key={a.id}>
              <Link to={href('kb', a.id)} go={() => go('kb', a.id)}>
                <strong>{a.title}</strong>
                <span>{a.summary}</span>
                <small>{a.category}</small>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <NoResults onClear={() => { setQ(''); setCat('الكل'); }} />
      )}
    </div>
  );
}

/* ───────── reports ───────── */
const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

function exportCsv(tickets: Ticket[]) {
  const head = ['الرقم', 'تاريخ الفتح', 'العميل', 'الجوال', 'الموضوع', 'القناة', 'الأولوية', 'الموظف', 'الحالة', 'أول رد (دقيقة)'];
  const rows = tickets.map((t) => {
    const c = customerOf(t);
    const d = new Date(t.createdAt);
    const opened = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${d.toTimeString().slice(0, 5)}`;
    return [t.id, opened, c.name, c.phone, t.subject, channelLabel[t.channel], priorityLabel[t.priority], t.assignee, statusLabel[t.status], t.firstReply ?? ''];
  });
  // a leading quote stops spreadsheet apps from running typed text as a formula
  const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(['\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `sanad-tickets-${todayIso()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Reports({ tickets, now }: { tickets: Ticket[]; now: number }) {
  const resolved = tickets.filter((t) => t.status === 'resolved');
  const week = Array.from({ length: 7 }, (_, i) => now - (6 - i) * 86_400_000);
  const dayResolved = week.map((day) => resolved.filter((t) => t.resolvedAt !== null && sameDay(t.resolvedAt, day)).length);
  const replyList = (list: Ticket[]) => list.flatMap((t) => (t.firstReply === null ? [] : [t.firstReply]));
  const dayReply = week.map((day) => {
    const list = replyList(tickets.filter((t) => sameDay(t.createdAt, day)));
    return list.length ? avg(list) : null;
  });
  const inWeek = (ms: number) => week.some((day) => sameDay(ms, day));
  const replies = replyList(tickets.filter((t) => inWeek(t.createdAt)));
  const ratings = resolved.filter((t) => t.rating && t.resolvedAt !== null && inWeek(t.resolvedAt)).map((t) => t.rating);
  const late = tickets.filter((t) => slaState(t, now).tone === 'late').length;
  const open = tickets.filter((t) => t.status !== 'resolved').length;
  const days = week.map((day, i) => {
    const done = resolved.filter((t) => t.resolvedAt !== null && sameDay(t.resolvedAt, day));
    const rated = done.filter((t) => t.rating).map((t) => t.rating);
    return {
      key: day,
      label: i === week.length - 1 ? 'اليوم' : gDate(addDays(todayIso(), i - week.length + 1), { weekday: 'long', day: 'numeric', month: 'short' }),
      resolved: dayResolved[i],
      reply: dayReply[i],
      rating: rated.length ? avg(rated) : null,
    };
  });
  const weekReply = replies.length ? span(avg(replies)) : 'لا يوجد';
  return (
    <div className={x.page}>
      <div className={x.exportRow}>
        <p>
          تذاكر غير محلولة: <b className={x.num}>{open}</b>، متأخرة عن المهلة: <b className={`${x.num} ${late ? x.time_late : ''}`}>{late}</b>
        </p>
        <button type="button" className={`${x.btn} ${x.tap}`} disabled={!tickets.length} onClick={() => exportCsv(tickets)}>
          <Icon name="down" size={16} /> تصدير CSV
        </button>
      </div>
      <section>
        <h2>الفريق</h2>
        <div className={x.tableWrap}>
          <table>
            <thead>
              <tr>
                <th scope="col">الموظف</th>
                <th scope="col">قيد المعالجة</th>
                <th scope="col">محلولة</th>
                <th scope="col">متوسط أول رد</th>
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => {
                const mine = replyList(tickets.filter((t) => t.assignee === a));
                return (
                  <tr key={a}>
                    <th scope="row">{a}</th>
                    <td className={x.figure}>{tickets.filter((t) => t.assignee === a && t.status !== 'resolved').length}</td>
                    <td className={x.figure}>{resolved.filter((t) => t.assignee === a).length}</td>
                    <td className={x.figure}>{mine.length ? span(avg(mine)) : 'لا يوجد'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2>آخر 7 أيام</h2>
        <div className={x.tableWrap}>
          <table>
            <thead>
              <tr>
                <th scope="col">اليوم</th>
                <th scope="col">محلولة</th>
                <th scope="col">أول رد</th>
                <th scope="col">التقييم من 5</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.key}>
                  <th scope="row">{d.label}</th>
                  <td className={x.figure}>{d.resolved}</td>
                  <td className={x.figure}>{d.reply === null ? 'لا يوجد' : span(d.reply)}</td>
                  <td className={x.figure}>{d.rating === null ? 'لا يوجد' : d.rating.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">الأسبوع</th>
                <td className={x.figure}>{dayResolved.reduce((a, b) => a + b, 0)}</td>
                <td className={x.figure}>{weekReply}</td>
                <td className={x.figure}>{ratings.length ? avg(ratings).toFixed(1) : 'لا يوجد'}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ───────── root ───────── */
export default function Sanad() {
  const { page, param, go, href } = useRoute('sanad', pages, 'inbox');
  const [tickets, setTickets] = usePersisted<Ticket[]>('sanad:tickets-v2', seedTickets);
  const [chats, setChats] = usePersisted<Chats>('sanad:chats', {});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [view, setView] = useState<ViewId>('active');
  const [q, setQ] = useState('');
  const [info, setInfo] = useState('');
  const [toast, show] = useToast();
  const now = useNow();
  const [dialog, setDialog] = useState<'new' | null>(null);
  useTitle(`${pageTitle[page]} | سند`);

  const list = tickets
    .filter(views.find((v) => v.id === view)!.test)
    .filter((t) => `${t.id} ${t.subject} ${customerOf(t).name}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => urgency(a) - urgency(b));
  // on wide screens the first ticket of the queue is open until one is chosen
  const [first, setFirst] = useState(() => list[0]?.id ?? '');
  const selectedId = page === 'inbox' ? param || first : param;
  const ticket = tickets.find((t) => t.id === selectedId);
  const openCount = tickets.filter((t) => t.status === 'open').length;

  // drop the seeded tickets and live chats, keep tickets the visitor opened
  useStartBlank(() => {
    const seeded = new Set(seedTickets().map((t) => t.id));
    setTickets((all) => all.filter((t) => !seeded.has(t.id)));
    setChats({});
    setDrafts({});
    setFirst('');
    setInfo('');
    setDialog(null);
    go('inbox');
  });

  const update = (id: string, change: (t: Ticket) => Ticket) => setTickets((all) => all.map((t) => (t.id === id ? change(t) : t)));
  const note = (kind: MsgKind, text: string): Msg => ({ id: uid(), kind, author: ME, text, at: Date.now() });

  const desk = (t: Ticket): DeskProps => ({
    ticket: t,
    now,
    onCopy: (text) => {
      const failed = () => show('تعذّر النسخ', 'err');
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => show('نُسخ النص'), failed);
      else failed();
    },
    draft: drafts[t.id] ?? '',
    setDraft: (value) => setDrafts((all) => ({ ...all, [t.id]: value })),
    onSend: (mode, text) => {
      // keep the ticket on screen even when it leaves the current queue view
      setFirst(t.id);
      update(t.id, (old) =>
        mode === 'note'
          ? { ...old, messages: [...old.messages, note('note', text)] }
          : {
              ...old,
              status: 'pending',
              pausedLeft: timeLeft(old),
              resolvedAt: null,
              assignee: old.assignee || ME,
              firstReply: old.firstReply ?? minutesSince(old.createdAt, Date.now()),
              messages: [...old.messages, note('agent', text)],
            },
      );
      setDrafts((all) => ({ ...all, [t.id]: '' }));
      show(mode === 'note' ? 'حُفظت الملاحظة للفريق' : 'أُرسل الرد، والتذكرة الآن بانتظار العميل');
    },
    onStatus: (status) => {
      if (status === t.status) return;
      setFirst(t.id);
      update(t.id, (old) => ({
        ...old,
        status,
        resolvedAt: status === 'resolved' ? Date.now() : null,
        pausedLeft: status === 'pending' ? timeLeft(old) : undefined,
        // waiting time is not counted; reopening a resolved ticket starts a new window
        dueAt: status === 'open' ? Date.now() + timeLeft(old) : old.dueAt,
        messages: [...old.messages, note('system', status === 'resolved' ? 'تم حل التذكرة' : status === 'open' ? 'أُعيد فتح التذكرة' : 'حُوّلت إلى انتظار العميل')],
      }));
      show(status === 'resolved' ? `حُلّت التذكرة ${t.id}` : `الحالة الآن: ${statusLabel[status]}`);
    },
    onAssign: (who) => {
      setFirst(t.id);
      update(t.id, (old) => ({ ...old, assignee: who }));
      show(who ? `أُسندت إلى ${who}` : 'أُلغي الإسناد');
    },
  });

  const nextId = () => `SN-${Math.max(1000, ...tickets.map((t) => Number(t.id.slice(3)))) + 1}`;

  const create = (v: NewTicket) => {
    const id = nextId();
    const createdAt = Date.now();
    const total = slaMinutes[v.priority];
    setTickets((all) => [
      {
        id, subject: v.subject, customer: '', contact: { name: v.name, phone: v.phone }, channel: v.channel, status: 'open', priority: v.priority, assignee: '', createdAt,
        dueAt: createdAt + total * 60_000, slaTotal: total, firstReply: null, resolvedAt: null, rating: 0,
        messages: [{ id: uid(), kind: 'customer', author: v.name, text: v.text, at: createdAt }],
      },
      ...all,
    ]);
    setDialog(null);
    setView('active');
    setQ('');
    setFirst(id);
    show(`أُنشئت التذكرة ${id}`);
    go('inbox', id);
  };

  const convert = (v: Visitor, msgs: ChatMsg[]) => {
    const existing = tickets.find((t) => t.subject === v.topic && t.status !== 'resolved');
    if (existing) {
      show(`هذه المحادثة محوّلة مسبقاً إلى ${existing.id}`, 'err');
      go('inbox', existing.id);
      return;
    }
    const id = nextId();
    const createdAt = msgs[0]?.at ?? Date.now();
    const answer = msgs.find((m) => m.from === 'agent');
    setTickets((all) => [
      {
        id, subject: v.topic, customer: v.customer, orderId: v.id === 'v3' ? 'ط-118622' : undefined, channel: 'chat', status: 'open', priority: 'high', assignee: ME, createdAt,
        dueAt: createdAt + slaMinutes.high * 60_000, slaTotal: slaMinutes.high, firstReply: answer ? minutesSince(createdAt, answer.at) : null, resolvedAt: null, rating: 0,
        messages: msgs.map((m) => ({ id: uid(), kind: m.from === 'agent' ? 'agent' : 'customer', author: m.from === 'agent' ? ME : v.name, text: m.text, at: m.at })),
      },
      ...all,
    ]);
    setView('active');
    setQ('');
    show(`أُنشئت التذكرة ${id}`);
    go('inbox', id);
  };

  const backToQueue = (
    <Link to={href('inbox')} go={() => go('inbox')} className={`${x.back} ${page === 'inbox' ? x.onlyPhone : ''}`}>
      <Icon name="arrowR" size={16} /> الوارد
    </Link>
  );
  const showInfo = !!ticket && info === ticket.id;
  const deskView = ticket ? (
    <>
      <Conversation {...desk(ticket)} back={backToQueue} onCustomer={() => setInfo(ticket.id)} />
      <CustomerPane ticket={ticket} tickets={tickets} go={go} href={href} onClose={() => setInfo('')} />
    </>
  ) : (
    <div className={x.missing}>
      <Blank
        title={selectedId ? 'لا توجد تذكرة بهذا الرقم' : 'اختر تذكرة من القائمة'}
        action={
          selectedId || page === 'ticket' ? (
            <Link to={href('inbox')} go={() => go('inbox')} className={x.back}>
              <Icon name="arrowR" size={16} /> العودة إلى الوارد
            </Link>
          ) : undefined
        }
      />
    </div>
  );

  return (
    <div className={`${x.theme} ${page === 'inbox' || page === 'ticket' || page === 'live' ? x.fixed : ''}`}>
      <nav className={x.rail} aria-label="أقسام سند">
        <span className={x.logo}>سند</span>
        {nav.map((n) => (
          <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (page === 'ticket' && n.id === 'inbox')} className={x.navLink}>
            <Icon name={n.icon} size={18} />
            <span>{n.label}</span>
            {n.id === 'inbox' && openCount > 0 && <b className={x.badge}>{openCount}</b>}
          </Link>
        ))}
      </nav>
      <div className={x.body}>
        <header className={x.top}>
          <h1>{pageTitle[page]}</h1>
          <span className={x.agent}>{ME}</span>
        </header>
        <main className={x.main}>
          {(page === 'inbox' || page === 'ticket') && (
            <div className={`${x.desk} ${page === 'ticket' ? x.deskSolo : ''} ${showInfo ? x.stepInfo : param ? x.stepTalk : x.stepQueue}`}>
              {page === 'inbox' && <Queue tickets={tickets} now={now} onNew={() => setDialog('new')} view={view} setView={(v) => setView(v)} q={q} setQ={setQ} list={list} selected={selectedId} go={go} href={href} />}
              {deskView}
            </div>
          )}
          {page === 'live' && <Live chats={chats} setChats={setChats} onConvert={convert} />}
          {page === 'kb' && <Kb param={param} go={go} href={href} />}
          {page === 'reports' && <Reports tickets={tickets} now={now} />}
        </main>
      </div>
      {dialog === 'new' && <NewTicketDialog onClose={() => setDialog(null)} onCreate={create} />}
      <Toast toast={toast} />
    </div>
  );
}
