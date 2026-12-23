import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { arCount, Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { Avatar, Dialog, Link, s, Toast } from '../ui';
import x from './wasl.module.css';

/* ───────── types and seed data ───────── */

const pages = ['chat', 'thread', 'inbox', 'search', 'people'] as const;
type Page = (typeof pages)[number];

type Status = 'online' | 'away' | 'off';
interface Person { id: string; name: string; role: string; city: string; phone: string; status: Status; female?: boolean; }
interface Channel { id: string; name: string; topic: string; private: boolean; members: string[]; }
type ReactionKey = 'thumb' | 'heart' | 'check' | 'eye';
interface Message {
  id: string;
  seq: number;
  conv: string;
  by: string;
  date: string;
  min: number;
  text: string;
  parent?: string;
  pinned?: boolean;
  reactions: Partial<Record<ReactionKey, string[]>>;
}
interface Queued { conv: string; parent?: string; by: string; text: string; }

const ME = 'me';
const MAX_LEN = 500;

const people: Person[] = [
  { id: ME, name: 'ريم العتيبي', role: 'مصممة المنتج', city: 'الرياض', phone: '0551204478', status: 'online', female: true },
  { id: 'p-fahad', name: 'فهد القحطاني', role: 'قائد الفريق', city: 'الرياض', phone: '0503318902', status: 'online' },
  { id: 'p-noura', name: 'نورة الشمري', role: 'مطورة الواجهات', city: 'حائل', phone: '0567741203', status: 'online', female: true },
  { id: 'p-majed', name: 'ماجد الحربي', role: 'مطور الخوادم', city: 'المدينة المنورة', phone: '0542286619', status: 'away' },
  { id: 'p-sara', name: 'سارة الدوسري', role: 'ضمان الجودة', city: 'الدمام', phone: '0589930147', status: 'online', female: true },
  { id: 'p-turki', name: 'تركي الزهراني', role: 'التسويق', city: 'جدة', phone: '0531167425', status: 'off' },
  { id: 'p-lama', name: 'لمى الغامدي', role: 'دعم العملاء', city: 'أبها', phone: '0556602381', status: 'away', female: true },
];
const personById = new Map(people.map((p) => [p.id, p]));
const firstName = (id: string) => personById.get(id)?.name.split(' ')[0] ?? '';
const fullName = (id: string) => personById.get(id)?.name ?? 'عضو سابق';
const teammates = people.filter((p) => p.id !== ME);

const statusLabel: Record<Status, string> = { online: 'متصل', away: 'بالخارج', off: 'غير متصل' };
const femaleStatusLabel: Record<Status, string> = { online: 'متصلة', away: 'بالخارج', off: 'غير متصلة' };
const statusText = (p: Person) => (p.female ? femaleStatusLabel : statusLabel)[p.status];

const seedChannels: Channel[] = [
  { id: 'c-general', name: 'العام', topic: 'إعلانات الفريق وما يهم الجميع', private: false, members: people.map((p) => p.id) },
  { id: 'c-design', name: 'التصميم', topic: 'مراجعة الشاشات والمكونات قبل التنفيذ', private: false, members: [ME, 'p-fahad', 'p-noura', 'p-turki'] },
  { id: 'c-dev', name: 'التطوير', topic: 'الإصدارات والأعطال وطلبات الدمج', private: false, members: [ME, 'p-noura', 'p-majed', 'p-sara', 'p-fahad'] },
  { id: 'c-support', name: 'دعم-العملاء', topic: 'ملاحظات العملاء وما يحتاج متابعة', private: false, members: [ME, 'p-lama', 'p-sara', 'p-turki'] },
  { id: 'c-leads', name: 'القيادة', topic: 'تخطيط الربع القادم', private: true, members: [ME, 'p-fahad', 'p-turki'] },
];

const dmId = (personId: string) => `d-${personId}`;

function seedMessages(): Message[] {
  const today = todayIso();
  const yesterday = addDays(today, -1);
  const rows: [string, string, string, string, number, string, Partial<Message>?][] = [
    ['m1', 'c-general', 'p-fahad', yesterday, 540, 'صباح الخير. موعد إطلاق النسخة الجديدة يوم الأحد القادم إن لم يظهر عطل مانع.', { pinned: true, reactions: { check: ['p-noura', 'p-sara', ME], eye: ['p-majed'] } }],
    ['m2', 'c-general', 'p-lama', yesterday, 602, 'وصلتنا ثلاث ملاحظات عن بطء شاشة الطلبات، جمعتها في قناة الدعم.'],
    ['m3', 'c-general', 'p-noura', yesterday, 618, 'سأنظر فيها بعد الظهر.', { parent: 'm2' }],
    ['m4', 'c-general', 'p-majed', yesterday, 640, 'السبب استعلام واحد ثقيل، أصلحه اليوم.', { parent: 'm2', reactions: { thumb: ['p-lama', 'p-fahad'] } }],
    ['m5', 'c-general', 'p-sara', today, 505, 'خطة الاختبار جاهزة. من لديه جهاز أندرويد قديم يعيرني إياه؟'],
    ['m6', 'c-general', 'p-turki', today, 531, '@ريم نحتاج صورتين للإعلان من الشاشة الرئيسية قبل الظهر.'],
    ['m7', 'c-design', 'p-noura', yesterday, 700, 'رفعت مكون البطاقة الجديد. المسافات صارت من مضاعفات 4.', { pinned: true, reactions: { heart: [ME] } }],
    ['m8', 'c-design', ME, yesterday, 722, 'ممتاز. بقي تباين النص الثانوي، سأعدل الدرجة.'],
    ['m9', 'c-design', 'p-fahad', today, 560, '@ريم هل تعتمدين شريط التنقل السفلي للجوال أم القائمة الجانبية؟'],
    ['m10', 'c-design', 'p-noura', today, 566, 'أميل للسفلي، الوصول إليه أسهل بيد واحدة.', { parent: 'm9' }],
    ['m11', 'c-dev', 'p-majed', yesterday, 900, 'دمجت إصلاح تسجيل الدخول. جربوه على بيئة الاختبار.', { reactions: { check: ['p-sara'] } }],
    ['m12', 'c-dev', 'p-sara', today, 488, 'يعمل. وجدت خطأ صغيرا في رسالة انتهاء الجلسة.'],
    ['m13', 'c-support', 'p-lama', today, 520, 'عميلة من الدمام تسأل عن تصدير التقارير. هل هو ضمن هذا الإصدار؟'],
    ['m14', 'c-leads', 'p-fahad', yesterday, 980, 'مسودة أهداف الربع في الملف المشترك، راجعوها قبل الأربعاء.', { pinned: true }],
    ['m15', dmId('p-fahad'), 'p-fahad', today, 575, 'عندك عشر دقائق نراجع تدفق التسجيل؟'],
    ['m16', dmId('p-noura'), ME, yesterday, 830, 'أرسلت لك قياسات الأيقونات.'],
    ['m17', dmId('p-noura'), 'p-noura', yesterday, 845, 'وصلت، شكرا.'],
  ];
  return rows.map(([id, conv, by, date, min, text, extra], i) => ({ id, conv, by, date, min, text, seq: i + 1, reactions: {}, ...extra }));
}

/* everything up to m4 is read, plus a few conversations that were already opened */
const seedRead: Record<string, number> = { 'c-general': 4, 'c-design': 8, 'c-dev': 11, 'c-support': 12, 'c-leads': 14, 'd-p-noura': 17 };

const ambientScript: Queued[] = [
  { conv: 'c-dev', by: 'p-noura', text: 'انتهيت من صفحة الإعدادات، تنتظر المراجعة.' },
  { conv: 'c-support', by: 'p-lama', text: '@ريم العميل يريد نسخة أكبر من الخط في الفاتورة، هل هذا ممكن؟' },
  { conv: 'c-general', by: 'p-fahad', text: 'اجتماع المتابعة اليوم الساعة 2 ظهرا.' },
  { conv: 'c-design', by: 'p-turki', text: 'أعجبتني الألوان الجديدة، واضحة جدا على الجوال.' },
  { conv: 'c-dev', by: 'p-majed', text: 'زمن تحميل الطلبات نزل إلى أقل من ثانية.' },
];

const replyLines = ['تمام، سأتابع الموضوع.', 'واضح. أعود إليك بعد قليل.', 'أتفق معك.', 'سأجربها وأخبرك بالنتيجة.', 'فكرة جيدة، لنعرضها في اجتماع الغد.'];

const reactionMeta: { key: ReactionKey; icon: IconName; label: string }[] = [
  { key: 'thumb', icon: 'thumb', label: 'موافق' },
  { key: 'heart', icon: 'heart', label: 'أعجبني' },
  { key: 'check', icon: 'check', label: 'تم' },
  { key: 'eye', icon: 'eye', label: 'أطلع عليه' },
];

/* ───────── helpers ───────── */

const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const dayLabel = (iso: string) => (iso === todayIso() ? 'اليوم' : iso === addDays(todayIso(), -1) ? 'أمس' : gDate(iso));
const mentionsMe = (m: Message) => m.by !== ME && m.text.includes(`@${firstName(ME)}`);
const knownMentions = new Set(people.map((p) => `@${p.name.split(' ')[0]}`));

function RichText({ text, query = '' }: { text: string; query?: string }) {
  const q = query.trim();
  const mark = (part: string, key: number): ReactNode => {
    if (!q) return part;
    const bits = part.split(q);
    return bits.flatMap((b, i) => (i === 0 ? [b] : [<mark key={`${key}-${i}`}>{q}</mark>, b]));
  };
  return (
    <>
      {text.split(/(@[^\s،.؟!]+)/).map((part, i) =>
        knownMentions.has(part) ? (
          <span key={i} className={x.mention}>
            {part}
          </span>
        ) : (
          <span key={i}>{mark(part, i)}</span>
        ),
      )}
    </>
  );
}

function StatusMark({ person }: { person?: Person }) {
  const status = person?.status ?? 'off';
  const label = person ? statusText(person) : statusLabel.off;
  return <span className={`${x.status} ${x[status]}`} role="img" aria-label={label} title={label} />;
}

interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function convName(id: string, channels: Channel[]) {
  if (id.startsWith('d-')) return fullName(id.slice(2));
  return channels.find((c) => c.id === id)?.name ?? '';
}

/* ───────── conversation list (rail on desktop, inbox on mobile) ───────── */

function ConvList({ channels, messages, read, current, nav, onNewChannel }: {
  channels: Channel[];
  messages: Message[];
  read: Record<string, number>;
  current: string;
  nav: Nav;
  onNewChannel: () => void;
}) {
  const unread = (id: string) => messages.filter((m) => m.conv === id && m.by !== ME && m.seq > (read[id] ?? 0));
  const row = (id: string, label: string, lead: ReactNode) => {
    const list = unread(id);
    const mentioned = list.some(mentionsMe);
    return (
      <li key={id}>
        <Link to={nav.href('chat', id)} go={() => nav.go('chat', id)} current={current === id} className={`${x.conv} ${list.length ? x.convUnread : ''}`}>
          {lead}
          <span className={x.convName}>{label}</span>
          {list.length > 0 && (
            <span className={`${x.count} ${mentioned ? x.countMention : ''}`}>
              {mentioned && <b>@</b>}
              <span className={s.num}>{list.length}</span>
              <span className={x.srOnly}>{mentioned ? ' رسائل غير مقروءة فيها إشارة إليك' : ' رسائل غير مقروءة'}</span>
            </span>
          )}
        </Link>
      </li>
    );
  };
  return (
    <div className={x.convLists}>
      <section aria-label="القنوات">
        <div className={x.groupHead}>
          <h2>القنوات</h2>
          <button type="button" className={x.iconBtn} onClick={onNewChannel} aria-label="قناة جديدة" title="قناة جديدة"> <Icon name="plus" size={16} /></button>
        </div>
        <ul>
          {channels.map((c) =>
            row(c.id, c.name, <span className={x.hash}>{c.private ? <Icon name="lock" size={14} /> : '#'}</span>),
          )}
        </ul>
      </section>
      <section aria-label="الرسائل المباشرة">
        <div className={x.groupHead}>
          <h2>الرسائل المباشرة</h2>
        </div>
        <ul>
          {teammates.map((p) =>
            row(
              dmId(p.id),
              p.name,
              <span className={x.hash}>
                <StatusMark person={p} />
              </span>,
            ),
          )}
        </ul>
      </section>
    </div>
  );
}

/* ───────── one message ───────── */

interface MessageActions { onReact: (id: string, key: ReactionKey) => void; onPin: (id: string) => void; onDelete: (id: string) => void; }

function MessageItem({ m, replies, grouped, nav, actions, inThread }: {
  m: Message;
  replies: Message[];
  grouped: boolean;
  nav: Nav;
  actions: MessageActions;
  inThread?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  const last = replies[replies.length - 1];
  const used = reactionMeta.filter((r) => m.reactions[r.key]?.length);
  return (
    <article className={`${x.msg} ${grouped ? x.grouped : ''} ${mentionsMe(m) ? x.forMe : ''}`} aria-label={`رسالة من ${fullName(m.by)}`}>
      <div className={x.gutter}>{grouped ? <time className={x.sideTime}>{timeLabel(m.min)}</time> : <Avatar name={fullName(m.by)} />}</div>
      <div className={x.msgBody}>
        {!grouped && (
          <header className={x.msgHead}>
            <strong>{fullName(m.by)}</strong>
            <time>{timeLabel(m.min)}</time>
          </header>
        )}
        {m.pinned && (
          <p className={x.pinnedFlag}>
            <Icon name="pin" size={13} /> مثبتة
          </p>
        )}
        <p className={x.text}>
          <RichText text={m.text} />
        </p>
        {used.length > 0 && (
          <div className={x.reactions}>
            {used.map((r) => {
              const who = m.reactions[r.key] ?? [];
              return (
                <button
                  key={r.key}
                  type="button"
                  className={x.chip}
                  aria-pressed={who.includes(ME)}
                  aria-label={`${r.label}: ${who.length}`}
                  title={who.map(fullName).join('، ')}
                  onClick={() => actions.onReact(m.id, r.key)}
                >
                  <Icon name={r.icon} size={14} />
                  <span className={s.num}>{who.length}</span>
                </button>
              );
            })}
          </div>
        )}
        {!inThread && last && (
          <Link to={nav.href('thread', m.id)} go={() => nav.go('thread', m.id)} className={x.replies}>
            <strong>{arCount(replies.length, 'رد واحد', 'ردان', 'ردود', 'ردا')}</strong>
            <span>
              آخرها من {firstName(last.by)}، {timeLabel(last.min)}
            </span>
          </Link>
        )}
      </div>
      <div className={x.tools}>
        {picking &&
          reactionMeta.map((r) => (
            <button
              key={r.key}
              type="button"
              className={x.iconBtn}
              aria-label={r.label}
              title={r.label}
              onClick={() => {
                actions.onReact(m.id, r.key);
                setPicking(false);
              }}
            >
              <Icon name={r.icon} size={15} />
            </button>
          ))}
        <button type="button" className={x.iconBtn} aria-expanded={picking} aria-label="إضافة تفاعل" title="إضافة تفاعل" onClick={() => setPicking((v) => !v)}>
          <Icon name={picking ? 'x' : 'thumb'} size={15} />
        </button>
        {!inThread && (
          <Link to={nav.href('thread', m.id)} go={() => nav.go('thread', m.id)} className={x.iconBtn}>
            <Icon name="message" size={15} />
            <span className={x.srOnly}>رد في سلسلة</span>
          </Link>
        )}
        <button type="button" className={x.iconBtn} aria-pressed={!!m.pinned} aria-label={m.pinned ? 'إلغاء التثبيت' : 'تثبيت'} title={m.pinned ? 'إلغاء التثبيت' : 'تثبيت'} onClick={() => actions.onPin(m.id)}>
          <Icon name="pin" size={15} />
        </button>
        {m.by === ME && (
          <button type="button" className={x.iconBtn} aria-label="حذف الرسالة" title="حذف الرسالة" onClick={() => actions.onDelete(m.id)}>
            <Icon name="trash" size={15} />
          </button>
        )}
      </div>
    </article>
  );
}

/* ───────── composer ───────── */

function Composer({ label, members, onSend }: { label: string; members: string[]; onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const [picker, setPicker] = useState(false);
  const [pending, run] = usePending();
  const box = useRef<HTMLTextAreaElement>(null);
  const typed = /@([^\s@]*)$/.exec(text);
  const options = members.filter((id) => id !== ME && (!typed || firstName(id).startsWith(typed[1])));
  const showMentions = (picker || !!typed) && options.length > 0;
  const over = text.length > MAX_LEN;
  const canSend = text.trim().length > 0 && !over && !pending;

  const mention = (id: string) => {
    const base = text.replace(/@[^\s@]*$/, '');
    setText(`${base}${base && !/\s$/.test(base) ? ' ' : ''}@${firstName(id)} `);
    setPicker(false);
    box.current?.focus();
  };
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;
    const value = text.trim();
    run(() => {
      onSend(value);
      setText('');
      setPicker(false);
    }, 300);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') setPicker(false);
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (typed && options.length) mention(options[0]);
      else submit();
    }
  };

  return (
    <form className={x.composer} onSubmit={submit}>
      {showMentions && (
        <ul className={x.mentionList} aria-label="اختر من تشير إليه">
          {options.map((id) => (
            <li key={id}>
              <button type="button" onClick={() => mention(id)}>
                <Avatar name={fullName(id)} />
                {fullName(id)}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={`${x.composeBox} ${over ? x.composeBad : ''}`}>
        <textarea ref={box} rows={2} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder={label} aria-label={label} aria-invalid={over} />
        <div className={x.composeBar}>
          <button type="button" className={x.iconBtn} aria-expanded={showMentions} aria-label="إشارة إلى زميل" title="إشارة إلى زميل" onClick={() => setPicker((v) => !v)}>
            @
          </button>
          {over ? (
            <span className={x.error} role="alert">
              الرسالة أطول من <span className={s.num}>{MAX_LEN}</span> حرف، اختصرها قبل الإرسال
            </span>
          ) : (
            <span className={x.hint}>Enter للإرسال، Shift مع Enter لسطر جديد</span>
          )}
          <button type="submit" className={x.send} disabled={!canSend}>
            <Icon name="send" size={16} />
            {pending ? 'جار الإرسال' : 'إرسال'}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ───────── message stream ───────── */

function Stream({ list, all, unreadAfter, nav, actions, typing }: {
  list: Message[];
  all: Message[];
  unreadAfter: number;
  nav: Nav;
  actions: MessageActions;
  typing: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const firstUnread = list.find((m) => m.by !== ME && m.seq > unreadAfter)?.id;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const mark = el.querySelector<HTMLElement>('[data-unread]');
    if (firstRender.current && mark) el.scrollTop = mark.offsetTop - 40;
    else el.scrollTop = el.scrollHeight;
    firstRender.current = false;
  }, [list.length, typing]);

  return (
    <div className={x.stream} ref={box} tabIndex={0} role="region" aria-label="الرسائل">
      {list.length === 0 && <Empty icon="message" title="لا رسائل بعد" hint="اكتب أول رسالة من الصندوق في الأسفل." />}
      {list.map((m, i) => {
        const prev = list[i - 1];
        const newDay = !prev || prev.date !== m.date;
        const isFirstUnread = m.id === firstUnread;
        const grouped = !newDay && !isFirstUnread && prev.by === m.by && Math.abs(m.min - prev.min) < 8;
        return (
          <div key={m.id}>
            {newDay && (
              <div className={x.day}>
                <span>{dayLabel(m.date)}</span>
              </div>
            )}
            {isFirstUnread && (
              <div className={x.newLine} data-unread>
                <span>رسائل جديدة</span>
              </div>
            )}
            <MessageItem m={m} grouped={grouped} replies={all.filter((r) => r.parent === m.id)} nav={nav} actions={actions} />
          </div>
        );
      })}
      <p className={x.typing} aria-live="polite">
        {typing && (
          <>
            {typing} يكتب الآن
            <i />
            <i />
            <i />
          </>
        )}
      </p>
    </div>
  );
}

function NotFound({ what, nav }: { what: string; nav: Nav }) {
  return (
    <div className={x.page}>
      <h1 className={x.pageTitle}>{what} غير موجودة</h1>
      <Empty
        icon="compass"
        title="ربما حذفت أو تغير الرابط"
        action={
          <Link to={nav.href('chat', 'c-general')} go={() => nav.go('chat', 'c-general')} className={`${s.btn} ${s.btnPrimary}`}>العودة إلى القناة العامة</Link>
        }
      />
    </div>
  );
}

/* ───────── side pane ───────── */

function PinnedList({ pins, nav, onPin }: { pins: Message[]; nav: Nav; onPin: (id: string) => void }) {
  if (!pins.length) return <p className={x.paneEmpty}>لا رسائل مثبتة. ثبت رسالة من أدواتها لتجدها هنا.</p>;
  return (
    <ul className={x.pins}>
      {pins.map((m) => (
        <li key={m.id}>
          <Link to={nav.href('thread', m.id)} go={() => nav.go('thread', m.id)} className={x.pinCard}>
            <strong>{fullName(m.by)}</strong>
            <span>{m.text}</span>
            <small>{dayLabel(m.date)}</small>
          </Link>
          <button type="button" className={x.iconBtn} aria-label={`إلغاء تثبيت رسالة ${fullName(m.by)}`} onClick={() => onPin(m.id)}> <Icon name="x" size={15} /></button>
        </li>
      ))}
    </ul>
  );
}

/* ───────── pages ───────── */

type Filter = 'all' | 'mentions' | 'pinned' | 'mine';
const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'mentions', label: 'تشير إلي' },
  { id: 'pinned', label: 'المثبتة' },
  { id: 'mine', label: 'رسائلي' },
];

function Result({ m, channels, query, nav }: { m: Message; channels: Channel[]; query?: string; nav: Nav }) {
  const root = m.parent ?? m.id;
  return (
    <li>
      <Link to={nav.href('thread', root)} go={() => nav.go('thread', root)} className={x.result}>
        <Avatar name={fullName(m.by)} />
        <span>
          <span className={x.resultHead}>
            <strong>{fullName(m.by)}</strong>
            <small>
              {m.conv.startsWith('d-') ? 'محادثة مع ' : 'في '}
              {convName(m.conv, channels)}، {dayLabel(m.date)} {timeLabel(m.min)}
            </small>
          </span>
          <span className={x.text}>
            <RichText text={m.text} query={query} />
          </span>
        </span>
      </Link>
    </li>
  );
}

function SearchPage({ messages, channels, nav }: { messages: Message[]; channels: Channel[]; nav: Nav }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const q = query.trim();
  const found = messages
    .filter((m) => (filter === 'mentions' ? mentionsMe(m) : filter === 'pinned' ? m.pinned : filter === 'mine' ? m.by === ME : true))
    .filter((m) => !q || m.text.includes(q) || fullName(m.by).includes(q))
    .sort((a, b) => b.seq - a.seq);
  return (
    <div className={x.page}>
      <h1 className={x.pageTitle}>البحث في الرسائل</h1>
      <label className={x.searchBox}>
        <Icon name="search" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="كلمة من الرسالة أو اسم المرسل" aria-label="نص البحث" />
      </label>
      <div className={s.segmented} role="group" aria-label="تصفية النتائج">
        {filters.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>
      <p className={x.muted} aria-live="polite">
        {found.length ? arCount(found.length, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة') : ''}
      </p>
      {found.length ? (
        <ul className={x.results}>
          {found.map((m) => (
            <Result key={m.id} m={m} channels={channels} query={query} nav={nav} />
          ))}
        </ul>
      ) : (
        <Empty
          icon="search"
          title="لا نتائج مطابقة"
          hint="جرب كلمة أقصر أو أزل التصفية."
          action={
            <button
              type="button"
              className={s.btn}
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              مسح البحث
            </button>
          }
        />
      )}
    </div>
  );
}

function PeoplePage({ nav }: { nav: Nav }) {
  const [query, setQuery] = useState('');
  const q = query.trim();
  const found = teammates.filter((p) => !q || p.name.includes(q) || p.role.includes(q) || p.city.includes(q));
  return (
    <div className={x.page}>
      <h1 className={x.pageTitle}>أعضاء الفريق</h1>
      <label className={x.searchBox}>
        <Icon name="search" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="الاسم أو الدور أو المدينة" aria-label="البحث في الأعضاء" />
      </label>
      {found.length ? (
        <ul className={x.people}>
          {found.map((p) => (
            <li key={p.id}>
              <Avatar name={p.name} />
              <div className={s.grow}>
                <strong>{p.name}</strong>
                <span className={x.muted}>
                  {p.role}، {p.city}
                </span>
                <span className={x.presence}>
                  <StatusMark person={p} />
                  {statusText(p)}
                  <span className={s.num} dir="ltr">
                    {p.phone}
                  </span>
                </span>
              </div>
              <Link to={nav.href('chat', dmId(p.id))} go={() => nav.go('chat', dmId(p.id))} className={`${s.btn} ${x.tap}`}>مراسلة</Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty
          icon="users"
          title="لا عضو بهذا الوصف"
          action={
            <button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>
          }
        />
      )}
    </div>
  );
}

function ChannelDialog({ channels, onClose, onCreate }: { channels: Channel[]; onClose: () => void; onCreate: (c: Channel) => void }) {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const slug = name.trim().replace(/\s+/g, '-');
  const nameError = slug.length < 2 ? 'اكتب اسما من حرفين على الأقل' : channels.some((c) => c.name === slug) ? 'توجد قناة بهذا الاسم' : '';
  const memberError = members.length === 0 ? 'اختر زميلا واحدا على الأقل' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || memberError) return;
    run(() => onCreate({ id: `c-${uid()}`, name: slug, topic: topic.trim() || 'قناة جديدة', private: false, members: [ME, ...members] }));
  };
  return (
    <Dialog title="قناة جديدة" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>اسم القناة</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={30} aria-invalid={tried && !!nameError} />
          {tried && nameError && <em className={x.error}>{nameError}</em>}
        </label>
        <label className={s.field}>
          <span>موضوعها (اختياري)</span>
          <input className={s.input} value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={80} />
        </label>
        <fieldset className={x.checks}>
          <legend>الأعضاء</legend>
          {teammates.map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                checked={members.includes(p.id)}
                onChange={(e) => setMembers((list) => (e.target.checked ? [...list, p.id] : list.filter((id) => id !== p.id)))}
              />
              {p.name}
            </label>
          ))}
        </fieldset>
        {tried && memberError && <em className={x.error}>{memberError}</em>}
        <div className={s.row}>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جار الإنشاء' : 'إنشاء القناة'}</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── app ───────── */

export default function Wasl() {
  const { page, param, go, href } = useRoute('wasl', pages, pages[0]);
  const nav: Nav = { href, go };
  const [messages, setMessages] = usePersisted<Message[]>('wasl:messages', seedMessages);
  const [channels, setChannels] = usePersisted<Channel[]>('wasl:channels', seedChannels);
  const [read, setRead] = usePersisted<Record<string, number>>('wasl:read', seedRead);
  const [ambient, setAmbient] = usePersisted('wasl:ambient', 0);
  const [paused, setPaused] = usePersisted('wasl:paused', false);
  const [queued, setQueued] = useState<Queued | null>(null);
  const [panel, setPanel] = useState<'info' | 'pins' | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [toast, showToast] = useToast();

  const root = page === 'thread' ? messages.find((m) => m.id === param) : undefined;
  const convId = page === 'thread' ? (root?.conv ?? '') : page === 'chat' ? param || 'c-general' : '';
  const channel = channels.find((c) => c.id === convId);
  const partner = convId.startsWith('d-') ? teammates.find((p) => dmId(p.id) === convId) : undefined;
  const exists = !!channel || !!partner;
  const title = channel ? channel.name : (partner?.name ?? '');
  const members = channel ? channel.members : partner ? [ME, partner.id] : [];
  const inConv = messages.filter((m) => m.conv === convId);
  const top = inConv.filter((m) => !m.parent);
  const pins = inConv.filter((m) => m.pinned);
  const lastSeq = inConv.reduce((max, m) => Math.max(max, m.seq), 0);

  /* remember where reading stopped when the conversation was opened, then mark it read */
  const [entry, setEntry] = useState(() => ({ conv: convId, after: read[convId] ?? 0 }));
  if (entry.conv !== convId) {
    setEntry({ conv: convId, after: read[convId] ?? 0 });
    setPanel(null);
  }
  useEffect(() => {
    if (!exists || lastSeq <= (read[convId] ?? 0)) return;
    setRead((r) => ({ ...r, [convId]: lastSeq }));
  }, [convId, exists, lastSeq, read, setRead]);

  const append = (q: Queued) =>
    setMessages((list) => [
      ...list,
      { ...q, id: `m-${uid()}`, seq: list.reduce((max, m) => Math.max(max, m.seq), 0) + 1, date: todayIso(), min: nowMinutes(), reactions: {} },
    ]);
  const appendRef = useRef(append);
  useEffect(() => {
    appendRef.current = append;
  });

  /* simulated teammate reply */
  useEffect(() => {
    if (!queued || paused) return;
    const t = setTimeout(() => {
      appendRef.current(queued);
      setQueued(null);
    }, 2400);
    return () => clearTimeout(t);
  }, [queued, paused]);

  /* occasional messages from the team so unread markers move */
  useEffect(() => {
    if (paused || ambient >= ambientScript.length) return;
    const t = setTimeout(() => {
      appendRef.current(ambientScript[ambient]);
      setAmbient(ambient + 1);
    }, 16000);
    return () => clearTimeout(t);
  }, [ambient, paused, setAmbient]);

  const send = (text: string, parent?: string) => {
    append({ conv: convId, by: ME, text, parent });
    const others = members.filter((id) => id !== ME);
    const mentioned = others.find((id) => text.includes(`@${firstName(id)}`));
    const by = mentioned ?? others[messages.length % others.length];
    if (by) setQueued({ conv: convId, parent, by, text: replyLines[messages.length % replyLines.length] });
  };

  const actions: MessageActions = {
    onReact: (id, key) =>
      setMessages((list) =>
        list.map((m) => {
          if (m.id !== id) return m;
          const who = m.reactions[key] ?? [];
          return { ...m, reactions: { ...m.reactions, [key]: who.includes(ME) ? who.filter((p) => p !== ME) : [...who, ME] } };
        }),
      ),
    onPin: (id) => {
      const pinned = messages.find((m) => m.id === id)?.pinned;
      setMessages((list) => list.map((m) => (m.id === id ? { ...m, pinned: !m.pinned } : m)));
      showToast(pinned ? 'أزيل تثبيت الرسالة' : 'ثبتت الرسالة');
    },
    onDelete: setDeleting,
  };

  const confirmDelete = () => {
    const wasRoot = !!root && (deleting === root.id || deleting === root.parent);
    if (queued?.parent && queued.parent === deleting) setQueued(null);
    setMessages((list) => list.filter((m) => m.id !== deleting && m.parent !== deleting));
    setDeleting(null);
    showToast('حذفت الرسالة');
    if (wasRoot) go('chat', convId);
  };

  const unreadTotal = messages.filter((m) => m.by !== ME && m.conv !== convId && m.seq > (read[m.conv] ?? 0));
  const mentions = messages.filter(mentionsMe).sort((a, b) => b.seq - a.seq);
  const pageName: Record<Page, string> = { chat: title || 'محادثة', thread: 'سلسلة ردود', inbox: 'الوارد', search: 'البحث', people: 'الأعضاء' };
  useTitle(`${pageName[page]} — وصل`);

  const typing = queued && !paused && queued.conv === convId ? queued : null;
  const newChannel = () => setCreating(true);

  const navItems: { id: Page; label: string; icon: IconName; count?: number }[] = [
    { id: 'inbox', label: 'الوارد', icon: 'inbox', count: unreadTotal.length },
    { id: 'chat', label: 'المحادثة', icon: 'message' },
    { id: 'search', label: 'البحث', icon: 'search' },
    { id: 'people', label: 'الأعضاء', icon: 'users' },
  ];
  const navLinks = navItems.map((n) => (
    <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (n.id === 'chat' && page === 'thread')} className={x.navLink}>
      <Icon name={n.icon} size={18} />
      <span>{n.label}</span>
      {!!n.count && <b className={`${x.count} ${s.num}`}>{n.count}</b>}
    </Link>
  ));

  let body: ReactNode;
  if (page === 'search') body = <SearchPage messages={messages} channels={channels} nav={nav} />;
  else if (page === 'people') body = <PeoplePage nav={nav} />;
  else if (page === 'inbox')
    body = (
      <div className={x.page}>
        <h1 className={x.pageTitle}>الوارد</h1>
        <div className={x.mobileConvs}>
          <ConvList channels={channels} messages={messages} read={read} current={convId} nav={nav} onNewChannel={newChannel} />
        </div>
        <section>
          <div className={s.spread}>
            <h2 className={x.subTitle}>إشارات إليك</h2>
            <button
              type="button"
              className={s.btn}
              disabled={!unreadTotal.length}
              onClick={() => {
                setRead((r) => messages.reduce((acc, m) => ({ ...acc, [m.conv]: Math.max(acc[m.conv] ?? 0, m.seq) }), r));
                showToast('صارت كل الرسائل مقروءة');
              }}
            >
              تعليم الكل كمقروء
            </button>
          </div>
          {mentions.length ? (
            <ul className={x.results}>
              {mentions.map((m) => (
                <Result key={m.id} m={m} channels={channels} nav={nav} />
              ))}
            </ul>
          ) : (
            <Empty icon="bell" title="لم يشر إليك أحد بعد" />
          )}
        </section>
      </div>
    );
  else if (!exists) body = <NotFound what={page === 'thread' ? 'الرسالة' : 'المحادثة'} nav={nav} />;
  else {
    const threadRoot = root?.parent ? messages.find((m) => m.id === root.parent) : root;
    const threadReplies = threadRoot ? inConv.filter((m) => m.parent === threadRoot.id) : [];
    /* the thread owns the h1: the conversation column is hidden on narrow screens */
    const ConvTitle = page === 'thread' ? 'h2' : 'h1';
    body = (
      <div className={`${x.split} ${page === 'thread' ? x.hasThread : ''} ${panel ? x.hasPanel : ''}`}>
        <section className={x.main} aria-label="المحادثة">
          <header className={x.head}>
            <div className={s.grow}>
              <ConvTitle>
                {channel ? <span className={x.hash}>{channel.private ? <Icon name="lock" size={15} /> : '#'}</span> : partner && <StatusMark person={partner} />}
                {title}
              </ConvTitle>
              <p>{channel ? channel.topic : partner && `${partner.role}، ${statusText(partner)}`}</p>
            </div>
            <button type="button" className={x.headBtn} aria-pressed={panel === 'pins'} onClick={() => setPanel(panel === 'pins' ? null : 'pins')}>
              <Icon name="pin" size={16} />
              <span className={s.num}>{pins.length}</span>
              <span className={x.srOnly}>رسائل مثبتة</span>
            </button>
            <button type="button" className={x.headBtn} aria-pressed={panel === 'info'} onClick={() => setPanel(panel === 'info' ? null : 'info')}>
              <Icon name="users" size={16} />
              <span className={s.num}>{members.length}</span>
              <span className={x.srOnly}>الأعضاء</span>
            </button>
          </header>
          <Stream key={`stream-${convId}`} list={top} all={inConv} unreadAfter={entry.after} nav={nav} actions={actions} typing={typing && !typing.parent ? firstName(typing.by) : ''} />
          <Composer key={`composer-${convId}`} label={`اكتب رسالة إلى ${title}`} members={members} onSend={(t) => send(t)} />
        </section>

        {page === 'thread' && threadRoot ? (
          <aside className={x.pane} aria-label="سلسلة الردود">
            <header className={x.paneHead}>
              <Link to={href('chat', convId)} go={() => go('chat', convId)} className={x.iconBtn}>
                <Icon name="arrowR" size={16} />
                <span className={x.srOnly}>إغلاق السلسلة</span>
              </Link>
              <h1>سلسلة الردود</h1>
              <span className={x.muted}>{title}</span>
            </header>
            <div className={x.paneScroll}>
              <MessageItem m={threadRoot} replies={[]} grouped={false} nav={nav} actions={actions} inThread />
              <div className={x.day}>
                <span>{threadReplies.length ? arCount(threadReplies.length, 'رد واحد', 'ردان', 'ردود', 'ردا') : 'لا ردود بعد'}</span>
              </div>
              <div className={x.spine}>
                {threadReplies.map((m) => (
                  <MessageItem key={m.id} m={m} replies={[]} grouped={false} nav={nav} actions={actions} inThread />
                ))}
              </div>
              <p className={x.typing} aria-live="polite">
                {typing?.parent === threadRoot.id && `${firstName(typing.by)} يكتب الآن`}
              </p>
            </div>
            <Composer key={threadRoot.id} label="اكتب ردا" members={members} onSend={(t) => send(t, threadRoot.id)} />
          </aside>
        ) : (
          <aside className={x.pane} aria-label={panel === 'pins' ? 'الرسائل المثبتة' : 'تفاصيل المحادثة'}>
            <header className={x.paneHead}>
              <h2>{panel === 'pins' ? 'الرسائل المثبتة' : 'تفاصيل المحادثة'}</h2>
              {panel && (
                <button type="button" className={`${x.iconBtn} ${x.paneClose}`} aria-label="إغلاق اللوحة" onClick={() => setPanel(null)}>
                  <Icon name="x" size={16} />
                </button>
              )}
            </header>
            <div className={x.paneScroll}>
              {panel !== 'pins' && (
                <>
                  <h3 className={x.paneTitle}>الأعضاء</h3>
                  <ul className={x.members}>
                    {members.map((id) => (
                      <li key={id}>
                        <StatusMark person={personById.get(id)} />
                        <span>{fullName(id)}</span>
                        <small>{id === ME ? 'أنت' : personById.get(id)?.role}</small>
                      </li>
                    ))}
                  </ul>
                  <h3 className={x.paneTitle}>المثبتة</h3>
                </>
              )}
              <PinnedList pins={pins} nav={nav} onPin={actions.onPin} />
            </div>
          </aside>
        )}
      </div>
    );
  }

  return (
    <div className={x.theme}>
      <div className={x.shell}>
        <aside className={x.rail}>
          <div className={x.brand}>
            <span>وصل</span>
            <small>فريق المنتج</small>
          </div>
          <nav className={x.railNav} aria-label="أقسام التطبيق">
            {navLinks}
          </nav>
          <div className={x.railScroll}>
            <ConvList channels={channels} messages={messages} read={read} current={convId} nav={nav} onNewChannel={newChannel} />
          </div>
          <div className={x.me}>
            <Avatar name={fullName(ME)} />
            <span>
              <strong>{fullName(ME)}</strong>
              <small>متصلة</small>
            </span>
          </div>
        </aside>

        <div className={x.content}>
          <div className={x.simBar}>
            <span>{paused ? 'ردود الزملاء متوقفة' : 'ردود الزملاء محاكاة داخل المتصفح'}</span>
            <button type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>
              <Icon name={paused ? 'play' : 'pause'} size={13} />
              {paused ? 'استئناف' : 'إيقاف مؤقت'}
            </button>
          </div>
          <main className={x.view}>{body}</main>
          <nav className={x.bottomNav} aria-label="أقسام التطبيق">
            {navLinks}
          </nav>
        </div>
      </div>

      {creating && (
        <ChannelDialog
          channels={channels}
          onClose={() => setCreating(false)}
          onCreate={(c) => {
            setChannels((list) => [...list, c]);
            setCreating(false);
            showToast(`أنشئت قناة ${c.name}`);
            go('chat', c.id);
          }}
        />
      )}
      {deleting && (
        <Dialog title="حذف الرسالة" onClose={() => setDeleting(null)}>
          <p>ستحذف الرسالة وردودها ولا يمكن استرجاعها.</p>
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={confirmDelete}>حذف</button>
            <button type="button" className={s.btn} onClick={() => setDeleting(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
