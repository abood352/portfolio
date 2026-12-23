import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import { useEffect, useRef, useState, type Dispatch, type FormEvent, type KeyboardEvent, type ReactNode, type SetStateAction } from 'react';
import { arCount, Empty, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Avatar, Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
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
const statusTone: Record<Status, Tone> = { open: 'info', pending: 'warn', resolved: 'ok' };
const priorityLabel: Record<Priority, string> = { urgent: 'عاجلة', high: 'مرتفعة', normal: 'عادية' };
const priorityTone: Record<Priority, Tone> = { urgent: 'bad', high: 'warn', normal: 'info' };
const channelLabel: Record<Channel, string> = { email: 'بريد', chat: 'دردشة', phone: 'هاتف' };
const channelIcon: Record<Channel, IconName> = { email: 'doc', chat: 'message', phone: 'phone' };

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
  customer: string;
  channel: Channel;
  status: Status;
  priority: Priority;
  assignee: string;
  createdAt: number;
  /** minutes of SLA left, counted from the moment the page was opened */
  dueIn: number;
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
  { id: 'c1', name: 'عبدالله الحربي', city: 'الرياض', phone: '0551234870', email: 'abdullah@example.com', plan: 'عضوية ذهبية', since: addDays(todayIso(), -640), orders: [{ id: 'ط-7731', total: 1340, state: 'قيد الشحن' }, { id: 'ط-7102', total: 289, state: 'مُسلّم' }] },
  { id: 'c2', name: 'سارة الغامدي', city: 'جدة', phone: '0504478213', email: 'sara@example.com', plan: 'عضوية أساسية', since: addDays(todayIso(), -210), orders: [{ id: 'ط-7810', total: 575, state: 'مُسلّم' }] },
  { id: 'c3', name: 'خالد المطيري', city: 'الدمام', phone: '0567789034', email: 'khalid@example.com', plan: 'حساب منشأة', since: addDays(todayIso(), -980), orders: [{ id: 'ط-7699', total: 8625, state: 'مُسلّم' }, { id: 'ط-7450', total: 4140, state: 'مُسلّم' }] },
  { id: 'c4', name: 'منيرة السبيعي', city: 'المدينة المنورة', phone: '0533012564', email: 'muneera@example.com', plan: 'عضوية أساسية', since: addDays(todayIso(), -45), orders: [{ id: 'ط-7822', total: 199, state: 'قيد التجهيز' }] },
  { id: 'c5', name: 'ياسر الزهراني', city: 'الطائف', phone: '0598840317', email: 'yasser@example.com', plan: 'عضوية ذهبية', since: addDays(todayIso(), -400), orders: [{ id: 'ط-7588', total: 920, state: 'مرتجع' }] },
];
const customerOf = (id: string) => customers.find((c) => c.id === id) ?? customers[0];

const seedTickets = (): Ticket[] => {
  const now = Date.now();
  const at = (mins: number) => now - mins * 60_000;
  const m = (id: string, kind: MsgKind, author: string, mins: number, text: string): Msg => ({ id, kind, author, at: at(mins), text });
  const base = { firstReply: null, resolvedAt: null, rating: 0 };
  return [
    {
      ...base, id: 'SN-1042', subject: 'الشحنة متأخرة عن موعدها', customer: 'c1', channel: 'email', status: 'open', priority: 'urgent', assignee: ME, createdAt: at(48), dueIn: 12, slaTotal: 60,
      messages: [m('m1', 'customer', 'عبدالله الحربي', 48, 'السلام عليكم، طلبي ط-7731 كان المفروض يوصل أمس وما وصلني أي تحديث. أحتاجه قبل نهاية الأسبوع.')],
    },
    {
      ...base, id: 'SN-1041', subject: 'استرجاع مبلغ منتج وصل تالفاً', customer: 'c5', channel: 'chat', status: 'open', priority: 'high', assignee: '', createdAt: at(95), dueIn: 145, slaTotal: 240,
      messages: [m('m1', 'customer', 'ياسر الزهراني', 95, 'وصلني الجهاز والشاشة مكسورة. أرجعته مع المندوب وأبغى أعرف متى يرجع المبلغ.')],
    },
    {
      ...base, id: 'SN-1040', subject: 'تعديل الرقم الضريبي في الفاتورة', customer: 'c3', channel: 'email', status: 'open', priority: 'normal', assignee: 'فهد القحطاني', createdAt: at(560), dueIn: -14, slaTotal: 480,
      messages: [
        m('m1', 'customer', 'خالد المطيري', 560, 'الفاتورة الأخيرة صدرت بدون الرقم الضريبي للمنشأة، ونحتاجها لإقرار ضريبة القيمة المضافة 15%.'),
        m('m2', 'note', ME, 300, 'تأكدت من الحساب: الرقم الضريبي مضاف بعد إصدار الفاتورة. يلزم إصدار إشعار وفاتورة جديدة.'),
      ],
    },
    {
      ...base, id: 'SN-1039', subject: 'لا يصلني رمز التحقق', customer: 'c2', channel: 'phone', status: 'open', priority: 'high', assignee: '', createdAt: at(20), dueIn: 100, slaTotal: 120,
      messages: [m('m1', 'customer', 'سارة الغامدي', 20, 'أحاول أدخل حسابي من الصباح ورمز التحقق ما يوصل على جوالي.')],
    },
    {
      ...base, id: 'SN-1038', subject: 'تغيير عنوان التوصيل', customer: 'c4', channel: 'chat', status: 'pending', priority: 'normal', assignee: 'ريم الشهري', createdAt: at(180), dueIn: 300, slaTotal: 480, firstReply: 9,
      messages: [
        m('m1', 'customer', 'منيرة السبيعي', 180, 'ممكن أغير عنوان التوصيل للطلب ط-7822؟'),
        m('m2', 'agent', 'ريم الشهري', 171, 'أكيد، أرسلي لنا العنوان الوطني المختصر ونحدثه قبل خروج الشحنة.'),
      ],
    },
    {
      ...base, id: 'SN-1037', subject: 'استفسار عن ضمان المكيف', customer: 'c2', channel: 'email', status: 'resolved', priority: 'normal', assignee: ME, createdAt: at(400), dueIn: 0, slaTotal: 480, firstReply: 22, resolvedAt: at(150), rating: 5,
      messages: [
        m('m1', 'customer', 'سارة الغامدي', 400, 'كم مدة ضمان المكيف السبليت؟'),
        m('m2', 'agent', ME, 378, 'الضمان سنتان على الجهاز وسبع سنوات على الضاغط.'),
        m('m3', 'system', ME, 150, 'تم حل التذكرة'),
      ],
    },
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
  { key: 'ترحيب', title: 'ترحيب', text: 'أهلاً {الاسم}، معك {الموظف}. استلمت طلبك رقم {التذكرة} وأتابعه الآن.' },
  { key: 'تأخير', title: 'تأخر الشحنة', text: 'أهلاً {الاسم}، نعتذر عن تأخر الطلب {الطلب}. راجعنا الناقل وسيصل إلى {المدينة} خلال يومي عمل.' },
  { key: 'استرجاع', title: 'استرجاع المبلغ', text: 'أهلاً {الاسم}، يعود مبلغ الطلب {الطلب} خلال 7 إلى 14 يوم عمل من فحص المنتج.' },
  { key: 'تحقق', title: 'رمز التحقق', text: '{الاسم}، أرسلنا رمزاً جديداً إلى جوالك المسجل. جرّب الآن وأخبرنا بالنتيجة.' },
  { key: 'إغلاق', title: 'إغلاق التذكرة', text: 'سعدنا بخدمتك يا {الاسم}. سنغلق التذكرة {التذكرة}، ويمكنك الرد عليها متى شئت.' },
];
const fill = (text: string, t: Ticket) => {
  const c = customerOf(t.customer);
  const values: Record<string, string> = { الاسم: c.name.split(' ')[0], التذكرة: t.id, المدينة: c.city, الطلب: c.orders[0]?.id ?? '', الموظف: ME.split(' ')[0] };
  return text.replace(/\{([^}]+)\}/g, (all, k: string) => values[k] ?? all);
};

const clockTime = (ms: number) => {
  const d = new Date(ms);
  return timeLabel(d.getHours() * 60 + d.getMinutes());
};
const span = (mins: number) => {
  const n = Math.round(Math.abs(mins));
  return n >= 60 ? `${Math.floor(n / 60)} س ${n % 60} د` : `${n} د`;
};

/** Seconds since the demo was opened, ticking once a second. */
function useElapsed() {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return Math.floor((now - start) / 1000);
}

/* ───────── SLA ring ───────── */
function slaState(t: Ticket, elapsed: number) {
  if (t.status === 'resolved') return { tone: 'done', fraction: 1, short: 'تم', text: 'محلولة' };
  if (t.status === 'pending') return { tone: 'paused', fraction: 1, short: 'معلّق', text: 'المهلة متوقفة بانتظار العميل' };
  const left = t.dueIn * 60 - elapsed;
  if (left < 0) return { tone: 'late', fraction: 1, short: 'متأخرة', text: `متأخرة ${span(left / 60)}` };
  const fraction = Math.min(1, left / (t.slaTotal * 60));
  const short = left < 900 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left >= 3600 ? `${Math.floor(left / 3600)} س` : `${Math.floor(left / 60)} د`;
  return { tone: fraction < 0.3 ? 'soon' : 'fine', fraction, short, text: `متبقي ${span(Math.floor(left / 60))} على الرد` };
}
function Ring({ t, elapsed }: { t: Ticket; elapsed: number }) {
  const st = slaState(t, elapsed);
  return (
    <span className={`${x.ring} ${x[`ring_${st.tone}`]}`} role="img" aria-label={st.text}>
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="19" className={x.ringTrack} />
        <circle cx="22" cy="22" r="19" className={x.ringArc} pathLength={100} strokeDasharray={`${st.fraction * 100} 100`} />
      </svg>
      <b aria-hidden="true">{st.short}</b>
    </span>
  );
}

/* ───────── composer ───────── */
function Composer({
  ticket,
  draft,
  setDraft,
  onSend,
}: {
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
        <textarea
          id={inputId}
          ref={area}
          className={`${s.input} ${x.area}`}
          rows={3}
          value={draft}
          placeholder={mode === 'reply' ? 'اكتب ردك، أو اكتب / للردود المحفوظة' : 'ملاحظة يراها الفريق فقط'}
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-err` : undefined}
          onChange={(e) => change(e.target.value)}
          onKeyDown={onKey}
        />
        {error && (
          <p id={`${inputId}-err`} className={x.error} role="alert">
            {error}
          </p>
        )}
        <div className={x.composerBar}>
          {mode === 'reply' && (
            <>
              <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => change(`${draft}${draft && !/\s$/.test(draft) ? ' ' : ''}/`)}>
                <Icon name="zap" size={16} /> ردود محفوظة
              </button>
              <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setBrowsing(true)}>
                <Icon name="book" size={16} /> إدراج مقال
              </button>
            </>
          )}
          <button type="submit" className={`${s.btnPrimary} ${x.tap} ${x.send}`} disabled={pending}>
            {pending ? 'جارٍ الإرسال…' : mode === 'reply' ? 'إرسال الرد' : 'حفظ الملاحظة'}
          </button>
        </div>
      </form>
      {browsing && (
        <Dialog title="إدراج مقال في الرد" onClose={() => setBrowsing(false)}>
          <input className={s.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في المقالات" aria-label="ابحث في المقالات" />
          <ul className={x.pickList}>
            {found.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => {
                    change(`${draft ? `${draft.trimEnd()}\n\n` : ''}${a.title}: ${a.summary}`);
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
          <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setBrowsing(false)}>
            إغلاق
          </button>
        </Dialog>
      )}
    </>
  );
}

function NoResults({ onClear }: { onClear: () => void }) {
  return (
    <Empty
      icon="search"
      title="لا نتائج مطابقة"
      hint="جرّب كلمة أقصر أو امسح البحث."
      action={
        <button type="button" className={`${s.btn} ${x.tap}`} onClick={onClear}>
          مسح البحث
        </button>
      }
    />
  );
}

/* ───────── conversation + customer ───────── */
interface DeskProps {
  ticket: Ticket;
  elapsed: number;
  draft: string;
  setDraft: (v: string) => void;
  onSend: (mode: 'reply' | 'note', text: string) => void;
  onStatus: (status: Status) => void;
  onAssign: (who: string) => void;
}
function Conversation({ ticket, elapsed, draft, setDraft, onSend, onStatus, onAssign, back, onCustomer }: DeskProps & { back: ReactNode; onCustomer: () => void }) {
  const st = slaState(ticket, elapsed);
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
          <Ring t={ticket} elapsed={elapsed} />
          <div className={s.grow}>
            <h2>{ticket.subject}</h2>
            <p>
              <span className={s.num}>{ticket.id}</span> <span>{st.text}</span>
            </p>
          </div>
          <button type="button" className={`${s.btn} ${x.tap} ${x.onlyNarrow}`} onClick={onCustomer}>
            <Icon name="user" size={16} /> العميل
          </button>
        </div>
        <div className={x.controls}>
          <Tag t={statusTone[ticket.status]}>{statusLabel[ticket.status]}</Tag>
          <Tag t={priorityTone[ticket.priority]}>{priorityLabel[ticket.priority]}</Tag>
          <label>
            <span>المسؤول</span>
            <select className={s.input} value={ticket.assignee} onChange={(e) => onAssign(e.target.value)}>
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
            <select className={s.input} value={ticket.status} onChange={(e) => onStatus(e.target.value as Status)}>
              {(Object.keys(statusLabel) as Status[]).map((k) => (
                <option key={k} value={k}>
                  {statusLabel[k]}
                </option>
              ))}
            </select>
          </label>
          {ticket.status === 'resolved' ? (
            <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => onStatus('open')}>
              <Icon name="refresh" size={16} /> إعادة فتح
            </button>
          ) : (
            <button type="button" className={x.resolve} onClick={() => onStatus('resolved')}>
              <Icon name="check" size={16} /> حل التذكرة
            </button>
          )}
        </div>
      </header>
      <div className={x.thread}>
        {ticket.messages.map((m) =>
          m.kind === 'system' ? (
            <p key={m.id} className={x.system}>
              {m.text} بواسطة {m.author} <span>{clockTime(m.at)}</span>
            </p>
          ) : (
            <article key={m.id} className={`${x.msg} ${x[`msg_${m.kind}`]}`}>
              <header>
                <strong>{m.author}</strong>
                {m.kind === 'note' && <em>ملاحظة داخلية</em>}
                <span>{clockTime(m.at)}</span>
              </header>
              <p>{m.text}</p>
            </article>
          ),
        )}
        <div ref={end} />
      </div>
      <Composer key={ticket.id} ticket={ticket} draft={draft} setDraft={setDraft} onSend={onSend} />
    </section>
  );
}

function CustomerPane({ ticket, tickets, go, href, onClose }: { ticket: Ticket; tickets: Ticket[]; go: (p: Page, id?: string) => void; href: (p: Page, id?: string) => string; onClose: () => void }) {
  const c = customerOf(ticket.customer);
  const others = tickets.filter((t) => t.customer === c.id && t.id !== ticket.id);
  return (
    <aside className={x.customer} aria-label="بيانات العميل">
      <button type="button" className={`${s.btn} ${x.tap} ${x.onlyNarrow}`} onClick={onClose}>
        <Icon name="arrowR" size={16} /> العودة للمحادثة
      </button>
      <div className={x.who}>
        <Avatar name={c.name} />
        <div>
          <h3>{c.name}</h3>
          <p>
            {c.city}، {c.plan}
          </p>
        </div>
      </div>
      <dl className={x.facts}>
        <dt>الجوال</dt>
        <dd className={s.num}>{c.phone}</dd>
        <dt>البريد</dt>
        <dd className={s.num}>{c.email}</dd>
        <dt>عميل منذ</dt>
        <dd>{gDate(c.since, { month: 'long', year: 'numeric' })}</dd>
        <dt>القناة</dt>
        <dd>{channelLabel[ticket.channel]}</dd>
      </dl>
      <h4>الطلبات</h4>
      <ul className={x.orders}>
        {c.orders.map((o) => (
          <li key={o.id}>
            <strong>{o.id}</strong>
            <span>{o.state}</span>
            <b>{sar(o.total)}</b>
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
        <p className={s.small}>هذه أول تذكرة مسجلة لهذا العميل.</p>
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
const urgency = (t: Ticket) => (t.status === 'open' ? t.dueIn : t.status === 'pending' ? 1e6 : 2e6);

function Queue({
  tickets,
  elapsed,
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
  elapsed: number;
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
      <div className={x.views}>
        {views.map((v) => (
          <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}>
            {v.label}
            <b className={s.num}>{tickets.filter(v.test).length}</b>
          </button>
        ))}
      </div>
      <input className={s.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالعنوان أو العميل أو الرقم" aria-label="ابحث في التذاكر" />
      {list.length ? (
        <ul className={x.tickets}>
          {list.map((t) => (
            <li key={t.id}>
              <Link to={href('inbox', t.id)} go={() => go('inbox', t.id)} current={t.id === selected} className={x.ticket}>
                <Ring t={t} elapsed={elapsed} />
                <span className={x.ticketText}>
                  <strong>{t.subject}</strong>
                  <span>{customerOf(t.customer).name}</span>
                  <small>
                    <Icon name={channelIcon[t.channel]} size={13} /> {channelLabel[t.channel]}
                    <span>أولوية {priorityLabel[t.priority]}</span>
                    <span>{t.assignee ? t.assignee.split(' ')[0] : 'غير مسندة'}</span>
                  </small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : q ? (
        <NoResults onClear={() => setQ('')} />
      ) : (
        <Empty icon="check" title="لا تذاكر في هذا العرض" hint="كل شيء تحت السيطرة. اختر عرضاً آخر من الأعلى." />
      )}
    </section>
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
    script: ['متى يوصل طلبي ط-7822؟', 'أنا خارج المدينة يوم الخميس، ينفع يوصل قبله؟', 'ممتاز، يعطيكم العافية.'],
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
  const [paused, setPaused] = useState(false);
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
    if (!typing || paused) return;
    const t = setTimeout(() => setChats((all) => ({ ...all, [v.id]: [...(all[v.id] ?? []), { from: 'visitor', text: v.script[said], at: Date.now() }] })), said ? 2200 : 1400);
    return () => clearTimeout(t);
  }, [typing, paused, said, v, setChats]);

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
      <section className={x.visitors} aria-label="الزوار الآن">
        <h2>زوار ينتظرون</h2>
        <ul>
          {visitors.map((i) => {
            const last = chats[i.id]?.at(-1);
            return (
              <li key={i.id}>
                <button type="button" aria-pressed={i.id === v.id} onClick={() => { setVid(i.id); setText(''); setError(''); }}>
                  <Avatar name={i.name} />
                  <span>
                    <strong>{i.name}</strong>
                    <small>{last ? last.text : `يتصفح ${i.page}`}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section className={x.chat} aria-label={`محادثة ${v.name}`}>
        <header className={x.chatHead}>
          <div className={s.grow}>
            <h2>{v.name}</h2>
            <p>
              {v.city}، يتصفح الآن: {v.page}
            </p>
          </div>
          <button type="button" className={`${s.btn} ${x.tap}`} aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
            <Icon name={paused ? 'play' : 'pause'} size={16} /> {paused ? 'استئناف' : 'إيقاف مؤقت'}
          </button>
        </header>
        <div className={x.thread} ref={log} role="log" aria-live="polite">
          {!msgs.length && !typing && <Empty icon="message" title="لم تبدأ المحادثة" />}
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
            <p className={x.typing}>
              {!paused && (
                <span aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              )}
              {paused ? 'المحاكاة متوقفة مؤقتاً' : `${v.name.split(' ')[0]} يكتب الآن`}
            </p>
          )}
          {ended && <p className={x.system}>انتهت المحادثة التجريبية. يمكنك تحويلها إلى تذكرة.</p>}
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
              <Icon name="sparkle" size={15} /> {v.suggestions[replied]}
            </button>
          )}
          <div className={x.liveRow}>
            <input className={s.input} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} placeholder="اكتب رسالتك" aria-label="رسالة للزائر" aria-invalid={!!error} />
            <button type="submit" className={`${s.btnPrimary} ${x.tap}`} disabled={typing}>
              <Icon name="send" size={16} /> إرسال
            </button>
          </div>
          {error && (
            <p className={x.error} role="alert">
              {error}
            </p>
          )}
          <div className={x.composerBar}>
            <button type="button" className={`${s.btn} ${x.tap}`} disabled={!said} onClick={() => onConvert(v, msgs)}>
              <Icon name="plus" size={16} /> تحويل إلى تذكرة
            </button>
            <button type="button" className={`${s.btn} ${x.tap}`} disabled={!msgs.length} onClick={() => setChats((all) => ({ ...all, [v.id]: [] }))}>
              <Icon name="refresh" size={16} /> إعادة المحادثة
            </button>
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
    if (!a) return <div className={x.page}><Empty icon="book" title="المقال غير موجود" action={back} /></div>;
    return (
      <article className={`${x.page} ${x.article}`}>
        {back}
        <h2>{a.title}</h2>
        <p className={x.lead}>{a.summary}</p>
        {a.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <div className={x.vote}>
          <span>هل أفادك المقال؟</span>
          {(['yes', 'no'] as const).map((v) => (
            <button key={v} type="button" className={`${s.btn} ${x.tap}`} aria-pressed={votes[a.id] === v} onClick={() => setVotes((all) => ({ ...all, [a.id]: v }))}>
              {votes[a.id] === v && <Icon name="check" size={15} />} {v === 'yes' ? 'نعم' : 'لا'}
            </button>
          ))}
          {votes[a.id] && <em role="status">سُجّل رأيك.</em>}
        </div>
      </article>
    );
  }
  const cats = ['الكل', ...new Set(articles.map((a) => a.category))];
  const list = articles.filter((a) => (cat === 'الكل' || a.category === cat) && `${a.title} ${a.summary} ${a.body.join(' ')}`.includes(q.trim()));
  return (
    <div className={x.page}>
      <div className={x.kbHero}>
        <h2>ما الذي يسأل عنه العميل؟</h2>
        <input className={s.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="مثال: استرجاع المبلغ" aria-label="ابحث في قاعدة المعرفة" />
        <div className={x.cats}>
          {cats.map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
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
const history = [
  { resolved: 14, reply: 31, rating: 4.3 },
  { resolved: 18, reply: 27, rating: 4.4 },
  { resolved: 11, reply: 38, rating: 4.0 },
  { resolved: 21, reply: 24, rating: 4.6 },
  { resolved: 17, reply: 26, rating: 4.5 },
  { resolved: 19, reply: 22, rating: 4.5 },
];
const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

function Chart({ label, values, unit, kind }: { label: string; values: number[]; unit: [string, string, string, string]; kind: 'bar' | 'line' }) {
  const max = Math.max(...values, 1) * 1.2;
  const px = (i: number) => 30 + i * 50;
  const py = (v: number) => 130 - (v / max) * 108;
  const days = values.map((_, i) => (i === values.length - 1 ? 'اليوم' : gDate(addDays(todayIso(), i - values.length + 1), { weekday: 'short' })));
  return (
    <figure className={x.chart}>
      <figcaption>{label}</figcaption>
      <svg viewBox="0 0 360 160" role="img" aria-label={`${label}: ${values.map((v, i) => `${days[i]} ${arCount(Math.round(v), ...unit)}`).join('، ')}`}>
        <line x1="8" x2="352" y1="130" y2="130" className={x.axis} />
        {kind === 'line' && <polyline className={x.line} points={values.map((v, i) => `${px(i)},${py(v)}`).join(' ')} />}
        {values.map((v, i) => (
          <g key={i} className={i === values.length - 1 ? x.today : undefined}>
            {kind === 'bar' ? <rect x={px(i) - 14} y={py(v)} width="28" height={130 - py(v)} rx="5" className={x.barRect} /> : <circle cx={px(i)} cy={py(v)} r="5" className={x.dot} />}
            <text x={px(i)} y={py(v) - 9} className={x.value}>
              {Math.round(v)}
            </text>
            <text x={px(i)} y="150" className={x.tick}>
              {days[i]}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

function Reports({ tickets, elapsed }: { tickets: Ticket[]; elapsed: number }) {
  const resolved = tickets.filter((t) => t.status === 'resolved');
  const replies = tickets.flatMap((t) => (t.firstReply === null ? [] : [t.firstReply]));
  const ratings = resolved.filter((t) => t.rating).map((t) => t.rating);
  const todayReply = avg(replies);
  const todayRating = avg(ratings);
  const late = tickets.filter((t) => slaState(t, elapsed).tone === 'late').length;
  const open = tickets.filter((t) => t.status !== 'resolved').length;
  const stars = [5, 4, 3].map((n) => ({ n, count: ratings.filter((r) => r === n).length }));
  return (
    <div className={x.page}>
      <dl className={x.summary}>
        <div>
          <dt>محلولة اليوم</dt>
          <dd className={s.num}>{resolved.length}</dd>
        </div>
        <div>
          <dt>متوسط أول رد</dt>
          <dd>{span(todayReply)}</dd>
        </div>
        <div>
          <dt>رضا العملاء من 5</dt>
          <dd className={s.num}>{ratings.length ? todayRating.toFixed(1) : 'لا يوجد'}</dd>
        </div>
        <div>
          <dt>قيد المعالجة</dt>
          <dd className={s.num}>{open}</dd>
        </div>
        <div className={late ? x.alarm : undefined}>
          <dt>تجاوزت المهلة</dt>
          <dd className={s.num}>{late}</dd>
        </div>
      </dl>
      <div className={x.charts}>
        <Chart kind="bar" label="التذاكر المحلولة خلال 7 أيام" unit={['تذكرة واحدة', 'تذكرتان', 'تذاكر', 'تذكرة']} values={[...history.map((h) => h.resolved), resolved.length]} />
        <Chart kind="line" label="متوسط زمن أول رد بالدقائق" unit={['دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة']} values={[...history.map((h) => h.reply), todayReply]} />
      </div>
      <div className={x.charts}>
        <section className={x.panel}>
          <h2>تقييمات اليوم التجريبية</h2>
          {stars.map((row) => (
            <div key={row.n} className={x.starRow}>
              <span>{row.n} من 5</span>
              <i>
                <b style={{ inlineSize: `${ratings.length ? (row.count / ratings.length) * 100 : 0}%` }} />
              </i>
              <span className={s.num}>{row.count}</span>
            </div>
          ))}
        </section>
        <section className={x.panel}>
          <h2>حِمل الفريق</h2>
          <div className={x.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th scope="col">الموظف</th>
                  <th scope="col">قيد المعالجة</th>
                  <th scope="col">محلولة</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a}>
                    <th scope="row">{a}</th>
                    <td className={s.num}>{tickets.filter((t) => t.assignee === a && t.status !== 'resolved').length}</td>
                    <td className={s.num}>{resolved.filter((t) => t.assignee === a).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ───────── root ───────── */
export default function Sanad() {
  const { page, param, go, href } = useRoute('sanad', pages, 'inbox');
  const [tickets, setTickets] = usePersisted<Ticket[]>('sanad:tickets', seedTickets);
  const [chats, setChats] = usePersisted<Chats>('sanad:chats', {});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [view, setView] = useState<ViewId>('active');
  const [q, setQ] = useState('');
  const [info, setInfo] = useState('');
  const [toast, show] = useToast();
  const elapsed = useElapsed();
  useTitle(`${pageTitle[page]} — سند`);

  const list = tickets
    .filter(views.find((v) => v.id === view)!.test)
    .filter((t) => `${t.id} ${t.subject} ${customerOf(t.customer).name}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => urgency(a) - urgency(b));
  // on wide screens the first ticket of the queue is open until one is chosen
  const [first, setFirst] = useState(() => list[0]?.id ?? '');
  const selectedId = page === 'inbox' ? param || first : param;
  const ticket = tickets.find((t) => t.id === selectedId);
  const openCount = tickets.filter((t) => t.status === 'open').length;

  const update = (id: string, change: (t: Ticket) => Ticket) => setTickets((all) => all.map((t) => (t.id === id ? change(t) : t)));
  const note = (kind: MsgKind, text: string): Msg => ({ id: uid(), kind, author: ME, text, at: Date.now() });

  const desk = (t: Ticket): DeskProps => ({
    ticket: t,
    elapsed,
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
              resolvedAt: null,
              assignee: old.assignee || ME,
              // ticket age on the demo clock, so it agrees with the SLA ring
              firstReply: old.firstReply ?? Math.max(1, Math.round(old.slaTotal - old.dueIn + elapsed / 60)),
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
        // simulated customer rating so the satisfaction report has something to move
        rating: status === 'resolved' ? (slaState(old, elapsed).tone === 'late' ? 3 : old.priority === 'urgent' ? 4 : 5) : 0,
        dueIn: status === 'open' && old.status !== 'open' ? Math.ceil(elapsed / 60) + old.slaTotal : old.dueIn,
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

  const convert = (v: Visitor, msgs: ChatMsg[]) => {
    const existing = tickets.find((t) => t.subject === v.topic && t.status !== 'resolved');
    if (existing) {
      show(`هذه المحادثة محوّلة مسبقاً إلى ${existing.id}`, 'err');
      go('inbox', existing.id);
      return;
    }
    const id = `SN-${Math.max(...tickets.map((t) => Number(t.id.slice(3)))) + 1}`;
    const now = Date.now();
    setTickets((all) => [
      {
        id, subject: v.topic, customer: v.customer, channel: 'chat', status: 'open', priority: 'high', assignee: ME, createdAt: now,
        dueIn: Math.ceil(elapsed / 60) + 60, slaTotal: 60, firstReply: null, resolvedAt: null, rating: 0,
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
      <Empty
        icon="search"
        title={selectedId ? 'لا توجد تذكرة بهذا الرقم' : 'اختر تذكرة من القائمة'}
        action={
          <Link to={href('inbox')} go={() => go('inbox')} className={x.back}>
            <Icon name="arrowR" size={16} /> العودة إلى الوارد
          </Link>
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
            <Icon name={n.icon} size={21} />
            <span>{n.label}</span>
            {n.id === 'inbox' && openCount > 0 && <b className={x.badge}>{openCount}</b>}
          </Link>
        ))}
      </nav>
      <div className={x.body}>
        <header className={x.top}>
          <h1>{pageTitle[page]}</h1>
          <span className={x.agent}>
            <span>{ME}</span>
            <Avatar name={ME} />
          </span>
        </header>
        <main className={x.main}>
          {(page === 'inbox' || page === 'ticket') && (
            <div className={`${x.desk} ${page === 'ticket' ? x.deskSolo : ''} ${showInfo ? x.stepInfo : param ? x.stepTalk : x.stepQueue}`}>
              {page === 'inbox' && <Queue tickets={tickets} elapsed={elapsed} view={view} setView={(v) => setView(v)} q={q} setQ={setQ} list={list} selected={selectedId} go={go} href={href} />}
              {deskView}
            </div>
          )}
          {page === 'live' && <Live chats={chats} setChats={setChats} onConvert={convert} />}
          {page === 'kb' && <Kb param={param} go={go} href={href} />}
          {page === 'reports' && <Reports tickets={tickets} elapsed={elapsed} />}
        </main>
      </div>
      <Toast toast={toast} />
    </div>
  );
}
