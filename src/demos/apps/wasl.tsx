import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { arCount, gDate, timeLabel } from '../gulf';
import { Icon, type IconName } from '../icons';
import { Dialog, Link, Toast } from '../ui';
import x from './wasl.module.css';

/* ───────── types and seed data ───────── */

const pages = ['chat', 'thread', 'inbox', 'search', 'people'] as const;
type Page = (typeof pages)[number];

type Status = 'online' | 'away' | 'off';
interface Person { id: string; name: string; role: string; city?: string; phone: string; status?: Status; female?: boolean; external?: boolean; }
interface Team { name: string; people: Person[]; }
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
  edited?: boolean;
  reactions: Partial<Record<ReactionKey, string[]>>;
}

const ME = 'me';
const GENERAL = 'c-general';
const MAX_LEN = 500;
const UNDO_MS = 6000;
/* message numbers are display only: stored seq plus the office board's running offset */
const msgNo = (seq: number) => seq + 2316;

const sampleTeam: Team = {
  name: 'فريق المنتج',
  people: [
    { id: ME, name: 'ريم العتيبي', role: 'مصممة المنتج', city: 'الرياض', phone: '0551204478', status: 'online', female: true },
    { id: 'p-fahad', name: 'فهد القحطاني', role: 'قائد الفريق', city: 'الرياض', phone: '0503318902', status: 'online' },
    { id: 'p-noura', name: 'نورة الشمري', role: 'مطورة الواجهات', city: 'حائل', phone: '0567741203', status: 'online', female: true },
    { id: 'p-majed', name: 'ماجد الحربي', role: 'مطور الخوادم', city: 'المدينة المنورة', phone: '0542286619', status: 'away' },
    { id: 'p-sara', name: 'سارة الدوسري', role: 'ضمان الجودة', city: 'الدمام', phone: '0589930147', status: 'online', female: true },
    { id: 'p-turki', name: 'تركي الزهراني', role: 'التسويق', city: 'جدة', phone: '0531167425', status: 'off' },
    { id: 'p-lama', name: 'لمى الغامدي', role: 'دعم العملاء', city: 'أبها', phone: '0556602381', status: 'away', female: true },
    { id: 'p-abdulrahman', name: 'عبدالرحمن بن محمد آل الشيخ', role: 'محاسبة', city: 'الرياض', phone: '', status: 'off' },
    { id: 'p-faisal', name: 'Faisal', role: 'مقاول الربط', phone: '0598813360', status: 'away', external: true },
  ],
};

const statusLabel: Record<Status, string> = { online: 'متصل', away: 'بالخارج', off: 'غير متصل' };
const femaleStatusLabel: Record<Status, string> = { online: 'متصلة', away: 'بالخارج', off: 'غير متصلة' };
const statusText = (p: Person) => (p.status ? (p.female ? femaleStatusLabel : statusLabel)[p.status] : '');
const roleText = (p: Person) => [p.role, p.external && 'خارجي', p.city].filter(Boolean).join('، ');

/* everything about people is derived from the current team */
function buildDirectory(team: Team) {
  const byId = new Map(team.people.map((p) => [p.id, p]));
  const firstName = (id: string) => byId.get(id)?.name.split(' ')[0] ?? '';
  return {
    team,
    byId,
    firstName,
    fullName: (id: string) => byId.get(id)?.name ?? 'عضو سابق',
    teammates: team.people.filter((p) => p.id !== ME),
    knownMentions: new Set(team.people.map((p) => `@${p.name.split(' ')[0]}`)),
    mentionsMe: (m: Message) => m.by !== ME && m.text.includes(`@${firstName(ME)}`),
  };
}
const TeamContext = createContext(buildDirectory(sampleTeam));
const useTeam = () => useContext(TeamContext);

const seedChannels: Channel[] = [
  { id: GENERAL, name: 'العام', topic: 'الإجازات ومواعيد الإطلاق', private: false, members: sampleTeam.people.filter((p) => !p.external).map((p) => p.id) },
  { id: 'c-design', name: 'التصميم', topic: 'ملفات Figma تحت المراجعة', private: false, members: [ME, 'p-fahad', 'p-noura', 'p-turki'] },
  { id: 'c-dev', name: 'التطوير', topic: 'إصدار 4.7 · المناوب: ماجد', private: false, members: [ME, 'p-noura', 'p-majed', 'p-sara', 'p-fahad', 'p-faisal'] },
  { id: 'c-support', name: 'دعم-العملاء', topic: 'تذاكر مفتوحة، رد خلال 4 ساعات', private: false, members: [ME, 'p-lama', 'p-sara', 'p-turki'] },
  { id: 'c-leads', name: 'القيادة', topic: 'ميزانية الربع الأول', private: true, members: [ME, 'p-fahad', 'p-turki', 'p-abdulrahman'] },
];

const dmId = (personId: string) => `d-${personId}`;

/* calendar dates in the visitor's own time zone */
function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

/* [id, conversation, sender, days ago, minutes, text, extra], oldest first */
type SeedRow = [string, string, string, number, number, string, Partial<Message>?];
const seedRows: SeedRow[] = [
  ['s1', 'c-leads', 'p-abdulrahman', 17, 615, 'رفعت كشف مصروفات نوفمبر، الإجمالي 48,320 ر.س'],
  ['s2', GENERAL, 'p-fahad', 16, 540, 'إجازة منتصف العام تبدأ 8 يناير. سجلوا أيامكم قبل الأحد'],
  ['s3', 'c-design', 'p-noura', 15, 700, 'بدأت ملف شاشة الطلبات في Figma'],
  ['s4', 'c-dev', 'p-majed', 14, 905, 'فرع 4.7 جاهز، أي PR جديد يروح عليه'],
  ['s5', 'c-support', 'p-lama', 13, 560, 'تذكرة #2290: مطعم في جدة ما يوصله إيصال الدفع على الجوال'],
  ['s6', 'c-support', 'p-sara', 13, 590, 'كررتها على أندرويد 11، الإيصال يتأخر وأحيانا ما يوصل', { parent: 's5' }],
  ['s7', 'd-p-majed', ME, 12, 660, 'كم باقي على API الفواتير؟'],
  ['s8', 'd-p-majed', 'p-majed', 12, 672, 'يومين، باقي ترقيم الفواتير'],
  ['s9', 'c-leads', 'p-fahad', 11, 980, 'مسودة ميزانية الربع الأول في الملف المشترك. سقف الإعلانات 35,000 ر.س، الملف: budget-Q1-v3.xlsx', { pinned: true }],
  ['s10', 'c-leads', 'p-turki', 9, 610, 'عدلت بند الإعلانات، صار 32,500 ر.س'],
  ['s11', GENERAL, 'p-sara', 10, 500, 'بكرا أداوم عن بعد'],
  ['s12', 'c-dev', 'p-faisal', 9, 840, 'ربط الدفع على staging شغال، باقي مفاتيح الإنتاج'],
  ['s13', 'c-design', 'p-fahad', 8, 650, 'نعتمد الوضع الداكن في 4.8 مو 4.7'],
  ['s14', GENERAL, 'p-abdulrahman', 7, 870, 'آخر موعد لرفع فواتير المصاريف يوم 28'],
  ['s15', 'c-dev', 'p-noura', 7, 930, 'رفعت PR 471 لصفحة الإعدادات'],
  ['s16', 'c-dev', 'p-majed', 7, 960, 'راجعته، ملاحظتين على التحقق من رقم الجوال', { parent: 's15' }],
  ['s17', 'c-support', 'p-lama', 6, 545, '#2290 متأخرة 6 أيام، العميل اتصل مرتين. مين ماسكها؟', { pinned: true }],
  ['s18', 'd-p-sara', 'p-sara', 6, 720, 'أرسلت لك تسجيل الشاشة للخطأ'],
  ['s19', 'd-p-sara', ME, 6, 735, 'وصل، أشوفه بعد الاجتماع'],
  ['s20', 'c-design', 'p-turki', 5, 610, 'أحتاج مقاس 1080 في 1350 لإعلان العيادات'],
  ['s21', 'c-design', ME, 5, 640, 'رفعته في صفحة التسويق', { parent: 's20' }],
  ['s22', GENERAL, 'p-fahad', 4, 555, 'اجتماع المتابعة صار الأحد والأربعاء 9:30'],
  ['s23', 'c-dev', 'p-sara', 4, 1010, 'خطة اختبار 4.7.2: الدخول، الطلبات، الفاتورة، الإشعارات. باقي تجربة الدفع على iOS 16 وأندرويد 11، وأحتاج حساب تاجر فيه أكثر من 500 طلب عشان أقيس البطء، وحساب ثاني فاضي للحالات الأولى. اللي عنده جهاز قديم يمرني الأحد قبل الظهر'],
  ['s24', 'd-p-noura', ME, 3, 830, 'أرسلت لك قياسات الأيقونات'],
  ['s25', 'd-p-noura', 'p-noura', 3, 845, 'وصلت'],
  ['s26', 'd-p-lama', 'p-lama', 3, 900, 'نص الرسالة التلقائية للتذاكر يحتاج مراجعتك'],
  ['m7', 'c-design', 'p-noura', 2, 700, 'بطاقة الطلب v3 في Figma، padding صار 12 بدل 14', { pinned: true, reactions: { heart: [ME] } }],
  ['s27', 'c-design', ME, 2, 722, 'باقي تباين النص الثانوي، أعدل الدرجة'],
  ['m1', GENERAL, 'p-fahad', 1, 540, 'إطلاق 4.7.2 الأحد 6 الصبح. تجميد الدمج من الخميس 3 العصر', { pinned: true, reactions: { check: ['p-noura', 'p-sara', ME], eye: ['p-majed'] } }],
  ['m2', GENERAL, 'p-lama', 1, 602, '3 تذاكر بطء في شاشة الطلبات: #2318 #2321 #2327'],
  ['m3', GENERAL, 'p-noura', 1, 618, 'أشوفها بعد الظهر', { parent: 'm2' }],
  ['m4', GENERAL, 'p-majed', 1, 640, 'استعلام الطلبات بدون index. من 6.8 ثانية إلى 0.9 بعد التعديل', { parent: 'm2', reactions: { thumb: ['p-lama', 'p-fahad'] } }],
  ['m11', 'c-dev', 'p-majed', 1, 900, 'دمجت PR 482 على staging', { reactions: { check: ['p-sara'] } }],
  ['s28', 'c-leads', 'p-fahad', 9, 990, 'نكمل الميزانية بعد الإطلاق'],
  ['s29', 'd-p-fahad', 'p-fahad', 0, 485, 'عندك 10 دقايق نراجع تدفق التسجيل؟'],
  ['s30', 'c-dev', 'p-sara', 0, 488, 'جربت 482: الدخول تمام، رسالة انتهاء الجلسة تطلع مرتين'],
  ['m13', 'c-support', 'p-lama', 0, 500, 'عيادة في الدمام تطلب تصدير Excel، فاتورة INV-2026-0917 بمبلغ 1,284.50 ر.س معلقة عليه'],
  ['s31', 'c-design', 'p-fahad', 0, 510, '@ريم شريط سفلي للجوال أو قائمة جانبية؟'],
  ['s32', 'c-design', 'p-noura', 0, 516, 'أميل للسفلي، أسهل بيد وحدة', { parent: 's31' }],
  ['s33', GENERAL, 'p-turki', 0, 525, '@ريم نحتاج صورتين للإعلان من الشاشة الرئيسية قبل الظهر'],
];
const seedUnread = new Set(['m1', 'm2', 'm3', 'm4', 's29', 'm13', 's31', 's32', 's33']);

function seedMessages(): Message[] {
  /* early in the morning the newest rows would be in the future: move the whole history back a day */
  const now = nowMinutes();
  const shift = seedRows.some((r) => r[3] === 0 && r[4] > now) ? 1 : 0;
  return [...seedRows]
    .sort((a, b) => b[3] - a[3] || a[4] - b[4])
    .map(([id, conv, by, ago, min, text, extra], i) => ({ id, conv, by, date: daysAgo(ago + shift), min, text, seq: i + 1, reactions: {}, ...extra }));
}

function seedRead() {
  const read: Record<string, number> = {};
  for (const m of seedMessages()) if (!seedUnread.has(m.id)) read[m.conv] = Math.max(read[m.conv] ?? 0, m.seq);
  return read;
}

const reactionMeta: { key: ReactionKey; icon: IconName; label: string }[] = [
  { key: 'thumb', icon: 'thumb', label: 'موافق' },
  { key: 'heart', icon: 'heart', label: 'أعجبني' },
  { key: 'check', icon: 'check', label: 'تم' },
  { key: 'eye', icon: 'eye', label: 'أطلع عليه' },
];

/* ───────── helpers ───────── */

const dayLabel = (iso: string) => (iso === daysAgo(0) ? 'اليوم' : iso === daysAgo(1) ? 'أمس' : gDate(iso));
const msgCount = (n: number) => arCount(n, 'رسالة واحدة', 'رسالتين', 'رسائل', 'رسالة');

/* search ignores diacritics, hamza forms, taa marbuta and alef maqsura */
const fold = (text: string) =>
  text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و');

/* wraps folded matches while keeping the original spelling */
function highlight(part: string, query: string): ReactNode {
  const q = fold(query.trim());
  if (!q) return part;
  let plain = '';
  const at: number[] = [];
  for (let i = 0; i < part.length; i++) {
    const ch = fold(part[i]);
    if (ch) {
      plain += ch;
      at.push(i);
    }
  }
  const out: ReactNode[] = [];
  let done = 0;
  for (let hit = plain.indexOf(q); hit >= 0; hit = plain.indexOf(q, hit + q.length)) {
    const start = at[hit];
    const end = at[hit + q.length - 1] + 1;
    out.push(part.slice(done, start), <mark key={start}>{part.slice(start, end)}</mark>);
    done = end;
  }
  out.push(part.slice(done));
  return out;
}

function RichText({ text, query = '' }: { text: string; query?: string }) {
  const { knownMentions } = useTeam();
  return (
    <>
      {text.split(/(@[^\s،.؟!]+)/).map((part, i) =>
        knownMentions.has(part) ? (
          <span key={i} className={x.mention}>
            {part}
          </span>
        ) : (
          <span key={i}>{highlight(part, query)}</span>
        ),
      )}
    </>
  );
}

/* square initial: one neutral fill for everyone */
function Face({ name }: { name: string }) {
  return (
    <span className={x.face} aria-hidden="true">
      {name.trim()[0]}
    </span>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <p>
        <strong>{title}</strong>
        {hint && <span> {hint}</span>}
      </p>
      {action}
    </div>
  );
}

function StatusMark({ person }: { person?: Person }) {
  const status = person?.status;
  if (!person || !status) return <span className={x.status} aria-hidden="true" />;
  const label = statusText(person);
  return <span className={`${x.status} ${x[status]}`} role="img" aria-label={label} title={label} />;
}

interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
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
  const { teammates, mentionsMe } = useTeam();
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
              <span className={x.num}>{list.length}</span>
              <span className={x.srOnly}>{mentioned ? ' غير مقروءة، فيها إشارة إليك' : ' غير مقروءة'}</span>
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

interface MessageActions { onEdit: (id: string, text: string) => void; onReact: (id: string, key: ReactionKey) => void; onPin: (id: string) => void; onDelete: (id: string) => void; }

function MessageItem({ m, replies, replyTo, nav, actions, inThread }: {
  m: Message;
  replies: Message[];
  replyTo?: number;
  nav: Nav;
  actions: MessageActions;
  inThread?: boolean;
}) {
  const { fullName, firstName, mentionsMe } = useTeam();
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const saveEdit = (e: FormEvent) => {
    e.preventDefault();
    const value = draft?.trim();
    if (!value) return;
    if (value !== m.text) actions.onEdit(m.id, value);
    setDraft(null);
  };
  const last = replies[replies.length - 1];
  const used = reactionMeta.filter((r) => m.reactions[r.key]?.length);
  const rootId = m.parent ?? m.id;
  const number = (
    <Link to={nav.href('thread', rootId)} go={() => nav.go('thread', rootId)} className={x.msgNo}>
      <span className={x.srOnly}>رسالة رقم </span>
      {msgNo(m.seq)}
    </Link>
  );
  return (
    <article className={`${x.msg} ${inThread ? x.msgThread : ''} ${mentionsMe(m) ? x.forMe : ''}`} aria-label={`رسالة من ${fullName(m.by)}`}>
      <div className={x.gutter}>{inThread ? number : <Face name={fullName(m.by)} />}</div>
      <div className={x.msgBody}>
        <header className={x.msgHead}>
          {!inThread && number}
          <strong>{fullName(m.by)}</strong>
          <time>{timeLabel(m.min)}</time>
          {replyTo !== undefined && <span className={x.replyTo}>رد على <span className={x.num}>{replyTo}</span></span>}
        </header>
        {m.pinned && (
          <p className={x.pinnedFlag}>
            <Icon name="pin" size={13} /> مثبتة
          </p>
        )}
        {draft === null ? (
          <p className={x.text}>
            <RichText text={m.text} />
            {m.edited && <small className={x.edited}> (معدلة)</small>}
          </p>
        ) : (
          <form className={x.editBox} onSubmit={saveEdit}>
            <textarea rows={3} autoFocus value={draft} maxLength={MAX_LEN} aria-label="تعديل الرسالة" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setDraft(null)} />
            <button type="submit" className={`${x.btn} ${x.primary}`} disabled={!draft.trim()}>حفظ</button>
            <button type="button" className={x.btn} onClick={() => setDraft(null)}>إلغاء</button>
          </form>
        )}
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
                  <span className={x.num}>{who.length}</span>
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
          <button type="button" className={x.iconBtn} aria-label="تعديل الرسالة" title="تعديل" onClick={() => setDraft(m.text)}>
            <Icon name="edit" size={15} />
          </button>
        )}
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
  const { fullName, firstName } = useTeam();
  const [picker, setPicker] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const typed = /@([^\s@]*)$/.exec(text);
  const options = members.filter((id) => id !== ME && (!typed || firstName(id).startsWith(typed[1])));
  const showMentions = (picker || !!typed) && options.length > 0;
  const over = text.length > MAX_LEN;
  const canSend = text.trim().length > 0 && !over;

  const mention = (id: string) => {
    const base = text.replace(/@[^\s@]*$/, '');
    setText(`${base}${base && !/\s$/.test(base) ? ' ' : ''}@${firstName(id)} `);
    setPicker(false);
    box.current?.focus();
  };
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;
    onSend(text.trim());
    setText('');
    setPicker(false);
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
                <Face name={fullName(id)} />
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
              الرسالة أطول من <span className={x.num}>{MAX_LEN}</span> حرف، اختصرها قبل الإرسال
            </span>
          ) : (
            <span className={x.hint}>Enter للإرسال، Shift مع Enter لسطر جديد</span>
          )}
          <button type="submit" className={x.send} disabled={!canSend}>
            <Icon name="send" size={16} />
            إرسال
          </button>
        </div>
      </div>
    </form>
  );
}

/* ───────── message stream ───────── */

function Stream({ list, all, unreadAfter, nav, actions }: {
  list: Message[];
  all: Message[];
  unreadAfter: number;
  nav: Nav;
  actions: MessageActions;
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
  }, [list.length]);

  return (
    <div className={x.stream} ref={box} tabIndex={0} role="region" aria-label="الرسائل">
      {list.length === 0 && <Blank title="لا رسائل بعد." hint="ابدأ بأول رسالة." />}
      {list.map((m, i) => {
        const prev = list[i - 1];
        const newDay = !prev || prev.date !== m.date;
        const isFirstUnread = m.id === firstUnread;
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
            <MessageItem m={m} replies={all.filter((r) => r.parent === m.id)} nav={nav} actions={actions} />
          </div>
        );
      })}
    </div>
  );
}

function NotFound({ what, nav }: { what: string; nav: Nav }) {
  return (
    <div className={x.page}>
      <h1 className={x.pageTitle}>{what} غير موجودة</h1>
      <Blank
        title="ربما حذفت أو تغير الرابط."
        action={
          <Link to={nav.href('chat', GENERAL)} go={() => nav.go('chat', GENERAL)} className={`${x.btn} ${x.primary}`}>العودة إلى القناة العامة</Link>
        }
      />
    </div>
  );
}

/* ───────── side pane ───────── */

function PinnedList({ pins, nav, onPin }: { pins: Message[]; nav: Nav; onPin: (id: string) => void }) {
  const { fullName } = useTeam();
  if (!pins.length) return <p className={x.paneEmpty}>لا رسائل مثبتة</p>;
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

const convName = (conv: string, channels: Channel[], fullName: (id: string) => string) =>
  conv.startsWith('d-') ? fullName(conv.slice(2)) : `#${channels.find((c) => c.id === conv)?.name ?? ''}`;

/* gridded message list: a table on wide screens, stacked rows on phones */
function MessageTable({ list, channels, query, read, nav }: { list: Message[]; channels: Channel[]; query?: string; read?: Record<string, number>; nav: Nav }) {
  const { fullName } = useTeam();
  return (
    <div className={x.tableWrap}>
      <table className={x.table}>
        <thead>
          <tr>
            <th scope="col">المرسل</th>
            <th scope="col">الرسالة</th>
            <th scope="col">المحادثة</th>
            <th scope="col">الوقت</th>
          </tr>
        </thead>
        <tbody>
          {list.map((m) => {
            const root = m.parent ?? m.id;
            const unread = !!read && m.seq > (read[m.conv] ?? 0);
            return (
              <tr key={m.id} className={unread ? x.rowUnread : undefined}>
                <td className={x.cellName}>
                  {fullName(m.by)}
                  {unread && <span className={x.srOnly}> (غير مقروءة)</span>}
                </td>
                <td className={x.cellText}>
                  <Link to={nav.href('thread', root)} go={() => nav.go('thread', root)} className={x.cellLink}>
                    <span className={x.text}>
                      <RichText text={m.text} query={query} />
                    </span>
                  </Link>
                </td>
                <td className={x.cellMeta}>{convName(m.conv, channels, fullName)}</td>
                <td className={x.cellMeta}>
                  {dayLabel(m.date)} {timeLabel(m.min)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SearchPage({ messages, channels, nav }: { messages: Message[]; channels: Channel[]; nav: Nav }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const { fullName, mentionsMe } = useTeam();
  const q = fold(query.trim());
  const found = messages
    .filter((m) => (filter === 'mentions' ? mentionsMe(m) : filter === 'pinned' ? m.pinned : filter === 'mine' ? m.by === ME : true))
    .filter((m) => !q || fold(m.text).includes(q) || fold(fullName(m.by)).includes(q))
    .sort((a, b) => b.seq - a.seq);
  return (
    <div className={x.page}>
      <h1 className={x.pageTitle}>البحث في الرسائل</h1>
      <div className={x.toolbar}>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="كلمة من الرسالة أو اسم المرسل" aria-label="نص البحث" />
        <div className={x.filters} role="group" aria-label="تصفية النتائج">
          {filters.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
          ))}
        </div>
      </div>
      <section className={x.box}>
        <div className={x.boxHead}>
          <h2>النتائج</h2>
          <span aria-live="polite">{found.length ? arCount(found.length, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة') : ''}</span>
        </div>
        {found.length ? (
          <MessageTable list={found} channels={channels} query={query} nav={nav} />
        ) : (
          <Blank
            title={messages.length ? 'لا نتائج مطابقة.' : 'لا رسائل بعد.'}
            hint={messages.length ? 'جرب كلمة أقصر أو أزل التصفية.' : undefined}
            action={
              <button
                type="button"
                className={x.btn}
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
      </section>
    </div>
  );
}

function PeoplePage({ nav }: { nav: Nav }) {
  const [query, setQuery] = useState('');
  const { teammates } = useTeam();
  const q = fold(query.trim());
  const found = teammates.filter((p) => !q || fold(`${p.name} ${roleText(p)}`).includes(q));
  return (
    <div className={x.page}>
      <h1 className={x.pageTitle}>أعضاء الفريق</h1>
      <div className={x.toolbar}>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="الاسم أو الدور أو المدينة" aria-label="البحث في الأعضاء" />
      </div>
      {found.length ? (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">الاسم</th>
                <th scope="col">الدور</th>
                <th scope="col">المدينة</th>
                <th scope="col">الجوال</th>
                <th scope="col">الحالة</th>
                <th scope="col"><span className={x.srOnly}>مراسلة</span></th>
              </tr>
            </thead>
            <tbody>
              {found.map((p) => (
                <tr key={p.id}>
                  <td className={x.cellName}>{p.name}</td>
                  <td>{[p.role, p.external && 'خارجي'].filter(Boolean).join('، ')}</td>
                  <td>{p.city}</td>
                  <td>
                    {p.phone ? (
                      <a className={`${x.phone} ${x.num}`} dir="ltr" href={`tel:${p.phone.replace(/\s/g, '')}`}>
                        {p.phone}
                      </a>
                    ) : (
                      <span className={x.muted}>غير مسجل</span>
                    )}
                  </td>
                  <td>
                    {p.status && (
                      <span className={x.presence}>
                        <StatusMark person={p} />
                        {statusText(p)}
                      </span>
                    )}
                  </td>
                  <td>
                    <Link to={nav.href('chat', dmId(p.id))} go={() => nav.go('chat', dmId(p.id))} className={x.textLink}>مراسلة</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Blank title="لا عضو بهذا الوصف." action={<button type="button" className={x.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
      )}
    </div>
  );
}

function ChannelDialog({ channel, channels, onClose, onSave, onLeave, onDelete }: {
  channel?: Channel;
  channels: Channel[];
  onClose: () => void;
  onSave: (c: Channel) => void;
  onLeave: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const { teammates } = useTeam();
  const [name, setName] = useState(channel?.name ?? '');
  const [topic, setTopic] = useState(channel?.topic ?? '');
  const [secret, setSecret] = useState(channel?.private ?? false);
  const [members, setMembers] = useState<string[]>(channel?.members.filter((id) => id !== ME) ?? []);
  const [tried, setTried] = useState(false);
  const [sure, setSure] = useState(false);
  const general = channel?.id === GENERAL;
  const slug = name.trim().replace(/\s+/g, '-');
  const nameError = slug.length < 2 ? 'اكتب اسما من حرفين على الأقل' : channels.some((c) => c.id !== channel?.id && c.name === slug) ? 'توجد قناة بهذا الاسم' : '';
  const memberError = members.length === 0 ? 'اختر زميلا واحدا على الأقل' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || memberError) return;
    onSave({ id: channel?.id ?? `c-${uid()}`, name: slug, topic: topic.trim(), private: secret, members: [ME, ...members] });
  };
  return (
    <Dialog title={channel ? 'تعديل القناة' : 'قناة جديدة'} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>اسم القناة</span>
          <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={30} disabled={general} aria-invalid={tried && !!nameError} />
          {tried && nameError && <em className={x.error}>{nameError}</em>}
        </label>
        <label className={x.field}>
          <span>موضوعها (اختياري)</span>
          <input className={x.input} value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={80} />
        </label>
        {!general && (
          <>
            <label className={x.toggle}>
              <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
              قناة خاصة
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
          </>
        )}
        {tried && memberError && <em className={x.error}>{memberError}</em>}
        <div className={x.row}>
          <button type="submit" className={`${x.btn} ${x.primary}`}>{channel ? 'حفظ' : 'إنشاء'}</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
          {channel && !general && (
            <>
              <button type="button" className={x.btn} onClick={() => onLeave(channel.id)}>مغادرة</button>
              <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => (sure ? onDelete(channel.id) : setSure(true))}>
                {sure ? 'تأكيد الحذف' : 'حذف'}
              </button>
            </>
          )}
        </div>
      </form>
    </Dialog>
  );
}

const latinDigits = (text: string) => text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));

/* "my team": my name, team name, one colleague per line as "name، role، mobile" */
function TeamDialog({ custom, onClose, onSave }: { custom: boolean; onClose: () => void; onSave: (t: Team) => void }) {
  const { team, byId, teammates } = useTeam();
  const [myName, setMyName] = useState(byId.get(ME)?.name ?? '');
  const [teamName, setTeamName] = useState(team.name);
  const [lines, setLines] = useState(() => teammates.map((p) => [p.name, p.role, p.phone].filter(Boolean).join('، ')).join('\n'));
  const [tried, setTried] = useState(false);

  const rows = lines.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const [name = '', ...rest] = line.split(/[،,]/).map((part) => part.trim());
    const last = latinDigits(rest[rest.length - 1] ?? '');
    const phone = /^\+?[\d\s-]{8,}$/.test(last) ? last : '';
    return { name, role: (phone ? rest.slice(0, -1) : rest).filter(Boolean).join('، '), phone };
  });
  const listError = !rows.length ? 'أضف زميلا واحدا على الأقل' : rows.some((r) => r.name.length < 2) ? 'كل سطر يبدأ باسم من حرفين على الأقل' : new Set(rows.map((r) => r.name)).size < rows.length ? 'اسم مكرر في القائمة' : '';
  const valid = myName.trim().length > 1 && teamName.trim().length > 1 && !listError;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!valid) return;
    const me = byId.get(ME);
    onSave({
      name: teamName.trim(),
      people: [
        { ...(me && me.name === myName.trim() ? me : { id: ME, role: '', phone: '' }), name: myName.trim() },
        ...rows.map((r) => {
          const known = teammates.find((p) => p.name === r.name);
          return known ? { ...known, ...r } : { id: `p-${uid()}`, ...r };
        }),
      ],
    });
  };
  return (
    <Dialog title="فريقي" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>اسمي</span>
          <input className={x.input} value={myName} onChange={(e) => setMyName(e.target.value)} maxLength={40} aria-invalid={tried && myName.trim().length < 2} />
          {tried && myName.trim().length < 2 && <em className={x.error}>اكتب اسمك</em>}
        </label>
        <label className={x.field}>
          <span>اسم الفريق</span>
          <input className={x.input} value={teamName} onChange={(e) => setTeamName(e.target.value)} maxLength={30} aria-invalid={tried && teamName.trim().length < 2} />
          {tried && teamName.trim().length < 2 && <em className={x.error}>اكتب اسم الفريق</em>}
        </label>
        <label className={x.field}>
          <span>الاسم، الدور، الجوال (سطر لكل زميل)</span>
          <textarea className={`${x.input} ${x.teamLines}`} rows={7} value={lines} onChange={(e) => setLines(e.target.value)} aria-invalid={tried && !!listError} />
          {tried && listError && <em className={x.error}>{listError}</em>}
        </label>
        {!custom && <p className={x.muted}>الحفظ يبدأ مساحة عمل جديدة ويمسح الرسائل والقنوات الحالية</p>}
        <div className={x.row}>
          <button type="submit" className={`${x.btn} ${x.primary}`}>حفظ</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── app ───────── */

export default function Wasl() {
  const { page, param, go, href } = useRoute('wasl', pages, pages[0]);
  const nav: Nav = { href, go };
  const [allMessages, setMessages] = usePersisted<Message[]>('wasl:v2:messages', seedMessages);
  const [allChannels, setChannels] = usePersisted<Channel[]>('wasl:v2:channels', seedChannels);
  const [read, setRead] = usePersisted<Record<string, number>>('wasl:v2:read', seedRead);
  const [team, setTeam] = usePersisted<Team | null>('wasl:v2:team', null);
  const directory = useMemo(() => buildDirectory(team ?? sampleTeam), [team]);
  const { byId, fullName, teammates, mentionsMe } = directory;
  const [panel, setPanel] = useState<'info' | 'pins' | null>(null);
  const [channelForm, setChannelForm] = useState<{ channel?: Channel } | null>(null);
  const [editingTeam, setEditingTeam] = useState(false);
  const [removed, setRemoved] = useState<Message[] | null>(null);
  const [toast, showToast] = useToast();

  /* channels I left are hidden together with their messages */
  const channels = allChannels.filter((c) => c.members.includes(ME));
  const messages = allMessages.filter((m) => (m.conv.startsWith('d-') ? byId.has(m.conv.slice(2)) : channels.some((c) => c.id === m.conv)));

  const root = page === 'thread' ? messages.find((m) => m.id === param) : undefined;
  const convId = page === 'thread' ? (root?.conv ?? '') : page === 'chat' ? param || GENERAL : '';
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

  const send = (text: string, parent?: string) =>
    setMessages((list) => [
      ...list,
      { id: `m-${uid()}`, seq: list.reduce((max, m) => Math.max(max, m.seq), 0) + 1, conv: convId, by: ME, date: daysAgo(0), min: nowMinutes(), text, parent, reactions: {} },
    ]);

  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [removed]);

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
    onEdit: (id, text) => setMessages((list) => list.map((m) => (m.id === id ? { ...m, text, edited: true } : m))),
    onDelete: (id) => {
      const gone = (m: Message) => m.id === id || m.parent === id;
      setRemoved(allMessages.filter(gone));
      setMessages((list) => list.filter((m) => !gone(m)));
      if (page === 'thread' && (id === root?.id || id === root?.parent)) go('chat', convId);
    },
  };

  const undoDelete = () => {
    if (!removed) return;
    setMessages((list) => [...list, ...removed].sort((a, b) => a.seq - b.seq));
    setRemoved(null);
  };

  const copyForWhatsapp = (list: Message[]) => {
    const name = channel ? `#${channel.name}` : title;
    const body = list.map((m) => `- ${fullName(m.by)}: ${m.text.replace(/\s*\n\s*/g, ' ')}`);
    const text = [`*${name} · ${gDate(daysAgo(0))}*`, ...body].join('\n');
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => showToast(`نسخ ${msgCount(list.length)}`),
        () => showToast('تعذر النسخ من هذا المتصفح', 'err'),
      );
  };
  const copyButton = (list: Message[]) => (
    <button type="button" className={x.copyBtn} disabled={!list.length} onClick={() => copyForWhatsapp(list)}>
      <Icon name="copy" size={15} />
      نسخ للواتساب
    </button>
  );
  const togglePanel = (next: 'info' | 'pins') => {
    if (page === 'thread') {
      go('chat', convId);
      setPanel(next);
    } else setPanel(panel === next ? null : next);
  };

  /* swapping the whole team starts from a clean workspace */
  const saveTeam = (next: Team) => {
    const ids = next.people.map((p) => p.id);
    if (team) {
      setChannels((list) => list.map((c) => ({ ...c, members: c.id === GENERAL ? ids : c.members.filter((id) => ids.includes(id)) })));
    } else {
      setMessages([]);
      setRead({});
      setChannels([{ id: GENERAL, name: 'العام', topic: '', private: false, members: ids }]);
      go('chat', GENERAL);
    }
    setTeam(next);
    setRemoved(null);
    setEditingTeam(false);
    showToast('حفظت بيانات الفريق');
  };
  /* drop the starting records and keep what was written or created here */
  useStartBlank(() => {
    // a saved team already means the workspace holds only its owner's records
    if (team) return;
    const own = allMessages.filter((m) => m.id.startsWith('m-') && !m.conv.startsWith('d-'));
    const keptIds = new Set(own.map((m) => m.id));
    const kept = allChannels.filter((c) => c.id === GENERAL || !seedChannels.some((s) => s.id === c.id) || own.some((m) => m.conv === c.id));
    setTeam({ name: 'فريقي', people: [{ id: ME, name: 'أنا', role: '', phone: '' }] });
    setChannels(kept.map((c) => ({ ...c, topic: seedChannels.some((s) => s.id === c.id) ? '' : c.topic, members: [ME] })));
    setMessages(own.map((m) => ({ ...m, parent: m.parent && keptIds.has(m.parent) ? m.parent : undefined, reactions: {} })));
    setRead({});
    setRemoved(null);
    setChannelForm(null);
    setEditingTeam(false);
    setPanel(null);
    go('chat', GENERAL);
  });
  const closeChannel = (text: string) => {
    setChannelForm(null);
    showToast(text);
    go('chat', GENERAL);
  };

  const unreadTotal = messages.filter((m) => m.by !== ME && m.conv !== convId && m.seq > (read[m.conv] ?? 0));
  const mentions = messages.filter(mentionsMe).sort((a, b) => b.seq - a.seq);
  const pageName: Record<Page, string> = { chat: title || 'محادثة', thread: 'سلسلة ردود', inbox: 'الوارد', search: 'البحث', people: 'الأعضاء' };
  useTitle(`وصل | ${pageName[page]}`);

  const newChannel = () => setChannelForm({});
  const teamButton = (
    <button type="button" className={x.teamBtn} onClick={() => setEditingTeam(true)}>
      فريقي
    </button>
  );

  const navItems: { id: Page; label: string; icon: IconName; count?: number }[] = [
    { id: 'inbox', label: 'الوارد', icon: 'inbox', count: unreadTotal.length },
    { id: 'chat', label: 'المحادثة', icon: 'message' },
    { id: 'search', label: 'البحث', icon: 'search' },
    { id: 'people', label: 'الأعضاء', icon: 'users' },
  ];
  const navLinks = navItems.map((n) => (
    <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (n.id === 'chat' && page === 'thread')} className={x.navLink}>
      <span className={x.navIcon}><Icon name={n.icon} size={18} /></span>
      <span>{n.label}</span>
      {!!n.count && <b className={`${x.count} ${x.num}`}>{n.count}</b>}
    </Link>
  ));

  let body: ReactNode;
  if (page === 'search') body = <SearchPage messages={messages} channels={channels} nav={nav} />;
  else if (page === 'people') body = <PeoplePage nav={nav} />;
  else if (page === 'inbox')
    body = (
      <div className={x.page}>
        <div className={x.pageHead}>
          <h1 className={x.pageTitle}>الوارد</h1>
          <span className={x.mobileOnly}>{teamButton}</span>
        </div>
        <div className={x.mobileConvs}>
          <ConvList channels={channels} messages={messages} read={read} current={convId} nav={nav} onNewChannel={newChannel} />
        </div>
        <section className={x.box}>
          <div className={x.boxHead}>
            <h2>إشارات إليك</h2>
            <button
              type="button"
              className={x.textLink}
              disabled={!unreadTotal.length}
              onClick={() => {
                setRead((r) => messages.reduce((acc, m) => ({ ...acc, [m.conv]: Math.max(acc[m.conv] ?? 0, m.seq) }), r));
                showToast('صارت كل الرسائل مقروءة');
              }}
            >
              تعليم الكل كمقروء
            </button>
          </div>
          {mentions.length ? <MessageTable list={mentions} channels={channels} read={read} nav={nav} /> : <Blank title="لم يشر إليك أحد بعد." />}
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
            <div className={x.grow}>
              <ConvTitle>
                {channel ? <span className={x.hash}>{channel.private ? <Icon name="lock" size={15} /> : '#'}</span> : partner && <StatusMark person={partner} />}
                {title}
              </ConvTitle>
              <p>{channel ? channel.topic : partner && [partner.role, statusText(partner)].filter(Boolean).join('، ')}</p>
            </div>
            {channel && (
              <button type="button" className={x.headBtn} aria-label="تعديل القناة" title="تعديل" onClick={() => setChannelForm({ channel })}>
                <Icon name="edit" size={16} />
              </button>
            )}
            <button type="button" className={x.headBtn} aria-pressed={panel === 'pins'} onClick={() => togglePanel('pins')}>
              <Icon name="pin" size={16} />
              <span className={x.num}>{pins.length}</span>
              <span className={x.srOnly}>رسائل مثبتة</span>
            </button>
            <button type="button" className={`${x.headBtn} ${page !== 'thread' && panel !== 'pins' ? x.headMembers : ''}`} aria-pressed={panel === 'info'} onClick={() => togglePanel('info')}>
              <Icon name="users" size={16} />
              <span className={x.num}>{members.length}</span>
              <span className={x.srOnly}>الأعضاء</span>
            </button>
          </header>
          <Stream key={`stream-${convId}`} list={top} all={inConv} unreadAfter={entry.after} nav={nav} actions={actions} />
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
              {copyButton([threadRoot, ...threadReplies])}
            </header>
            <div className={x.paneScroll}>
              <div className={threadReplies.length ? x.threadRoot : undefined}>
                <MessageItem m={threadRoot} replies={[]} nav={nav} actions={actions} inThread />
              </div>
              <div className={threadReplies.length ? x.spine : undefined}>
                <p className={x.replyCount}>{threadReplies.length ? arCount(threadReplies.length, 'رد واحد', 'ردان', 'ردود', 'ردا') : 'لا ردود بعد'}</p>
                {threadReplies.map((m) => (
                  <div key={m.id} className={x.branch}>
                    <MessageItem m={m} replies={[]} replyTo={msgNo(threadRoot.seq)} nav={nav} actions={actions} inThread />
                  </div>
                ))}
              </div>
            </div>
            <Composer key={threadRoot.id} label="اكتب ردا" members={members} onSend={(t) => send(t, threadRoot.id)} />
          </aside>
        ) : (
          <aside className={x.pane} aria-label={panel === 'pins' ? 'الرسائل المثبتة' : 'تفاصيل المحادثة'}>
            <header className={x.paneHead}>
              <h2>{panel === 'pins' ? 'الرسائل المثبتة' : 'تفاصيل المحادثة'}</h2>
              {copyButton(pins)}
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
                        <StatusMark person={byId.get(id)} />
                        <span>{fullName(id)}</span>
                        <small>{id === ME ? 'أنت' : byId.get(id)?.role}</small>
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
    <TeamContext.Provider value={directory}>
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.wordmark}>وصل</span>
        <span className={x.teamName}>{directory.team.name}</span>
        <nav className={x.topNav} aria-label="أقسام التطبيق">
          {navLinks}
        </nav>
        <span className={x.topTeam}>{teamButton}</span>
        <strong className={x.myName}>{fullName(ME)}</strong>
      </header>
      <div className={x.shell}>
        <aside className={x.rail}>
          <ConvList channels={channels} messages={messages} read={read} current={convId} nav={nav} onNewChannel={newChannel} />
        </aside>

        <div className={x.content}>
          <main className={x.view}>{body}</main>
          <nav className={x.bottomNav} aria-label="أقسام التطبيق">
            {navLinks}
          </nav>
        </div>
      </div>

      {channelForm && (
        <ChannelDialog
          channel={channelForm.channel}
          channels={allChannels}
          onClose={() => setChannelForm(null)}
          onSave={(c) => {
            const isNew = !channelForm.channel;
            setChannels((list) => (isNew ? [...list, c] : list.map((old) => (old.id === c.id ? c : old))));
            setChannelForm(null);
            showToast(isNew ? `أنشئت قناة ${c.name}` : 'حفظت القناة');
            if (isNew) go('chat', c.id);
          }}
          onLeave={(id) => {
            setChannels((list) => list.map((c) => (c.id === id ? { ...c, members: c.members.filter((m) => m !== ME) } : c)));
            closeChannel('غادرت القناة');
          }}
          onDelete={(id) => {
            setChannels((list) => list.filter((c) => c.id !== id));
            setMessages((list) => list.filter((m) => m.conv !== id));
            closeChannel('حذفت القناة');
          }}
        />
      )}
      {editingTeam && <TeamDialog custom={!!team} onClose={() => setEditingTeam(false)} onSave={saveTeam} />}
      {removed && (
        <div className={x.undoBar} role="status">
          <span>حذفت الرسالة</span>
          <button type="button" onClick={undoDelete}>تراجع</button>
        </div>
      )}
      <Toast toast={toast} />
    </div>
    </TeamContext.Provider>
  );
}
