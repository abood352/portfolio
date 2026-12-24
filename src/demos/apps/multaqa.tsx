import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/el-messiri/600.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './multaqa.module.css';
import { PhoneStage, Sheet, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['agenda', 'session', 'mine', 'people', 'map', 'badge'] as const;
type Page = (typeof PAGES)[number];
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

/* ───────── conference data ───────── */
type TrackId = 'main' | 'tech' | 'design' | 'product' | 'lead';
const TRACKS: Record<TrackId, string> = { main: 'عامة', tech: 'تقنية', design: 'تصميم', product: 'منتجات', lead: 'قيادة' };
const TRACK_IDS = Object.keys(TRACKS) as TrackId[];

type RoomId = 'grand' | 'nakheel' | 'waha' | 'lab' | 'court';
const ROOMS: { id: RoomId; name: string; floor: string; hint: string; x: number; y: number; w: number; h: number }[] = [
  { id: 'grand', name: 'القاعة الكبرى', floor: 'الدور الأرضي', hint: 'أمام المدخل الرئيسي مباشرة.', x: 90, y: 14, w: 156, h: 92 },
  { id: 'nakheel', name: 'قاعة النخيل', floor: 'الدور الأرضي', hint: 'على يسار القاعة الكبرى، الباب الثاني.', x: 14, y: 14, w: 68, h: 92 },
  { id: 'waha', name: 'قاعة الواحة', floor: 'الدور الأرضي', hint: 'آخر الممر الأيمن.', x: 254, y: 14, w: 72, h: 92 },
  { id: 'lab', name: 'معمل التجارب', floor: 'الدور الأرضي', hint: 'يسار المدخل، بجوار المصلى والمصاعد.', x: 14, y: 140, w: 110, h: 68 },
  { id: 'court', name: 'ساحة التعارف', floor: 'الدور الأرضي', hint: 'يمين المدخل فوق مكتب التسجيل. القهوة من 8:00 ص.', x: 172, y: 140, w: 154, h: 68 },
];
const roomOf = (id: RoomId) => ROOMS.find((r) => r.id === id) ?? ROOMS[0];
interface Speaker {
  id: string;
  name: string;
  title: string;
  org: string;
  city: string;
  bio: string;
}
const SPEAKERS: Speaker[] = [
  { id: 'noura', name: 'نورة القحطاني', title: 'مديرة تصميم المنتجات', org: 'مختبر سهيل', city: 'الرياض', bio: 'مديرة التصميم في مختبر سهيل منذ 2020، وقادت إعادة بناء تطبيق حجز المواعيد بواجهة عربية.' },
  { id: 'faisal', name: 'فيصل الدوسري', title: 'مهندس أنظمة', org: 'منصة رواسي', city: 'الدمام', bio: 'مهندس أنظمة في منصة رواسي منذ 2019، مسؤول عن خدمة الطلبات في موسم رمضان.' },
  { id: 'reem', name: 'ريم الغامدي', title: 'باحثة تجربة مستخدم', org: 'استوديو مدار', city: 'جدة', bio: 'باحثة في استوديو مدار منذ 2021، وأجرت أكثر من 60 جلسة ملاحظة لتطبيقات الدفع والتوصيل.' },
  { id: 'abdullah', name: 'عبدالله الشهري', title: 'رئيس المنتج', org: 'شركة أفنان', city: 'أبها', bio: 'رئيس المنتج في شركة أفنان منذ 2022، ومسؤول عن باقات الاشتراك للمنشآت الصغيرة.' },
  { id: 'lama', name: 'لمى العتيبي', title: 'مطورة واجهات', org: 'مختبر سهيل', city: 'الرياض', bio: 'مطورة واجهات في مختبر سهيل منذ 2020، وتعمل على الأداء وإمكانية الوصول.' },
  { id: 'sultan', name: 'سلطان المطيري', title: 'مؤسس ومدير تنفيذي', org: 'بيت ثمار', city: 'القصيم', bio: 'أسس ثلاث شركات ناشئة منذ 2014، أغلق اثنتين ويدير الثالثة في القصيم.' },
  { id: 'hind', name: 'هند الزهراني', title: 'قائدة فريق بيانات', org: 'منصة رواسي', city: '', bio: 'تقود فريق البيانات في منصة رواسي منذ 2021، ومسؤولة عن تجارب صفحة الدفع.' },
  { id: 'abdulrahman', name: 'د. عبدالرحمن بن محمد آل الشيخ مبارك', title: 'أستاذ هندسة البرمجيات المشارك', org: '', city: 'المدينة المنورة', bio: 'يدرّس هندسة البرمجيات منذ 2012، ويشرف على مشاريع التخرج المشتركة مع الشركات.' },
];
const speakerOf = (id: string) => SPEAKERS.find((p) => p.id === id);
interface Session {
  id: string;
  day: number;
  start: number;
  end: number;
  track: TrackId;
  room: RoomId;
  title: string;
  desc: string;
  speakers: string[];
  full?: boolean;
  notice?: string;
}
const T = (h: number, m = 0) => h * 60 + m;
const mk = (id: string, day: number, start: number, end: number, track: TrackId, room: RoomId, title: string, speakers: string[], desc: string): Session => ({ id, day, start, end, track, room, title, speakers, desc });

const SESSIONS: Session[] = [
  mk('open', 0, T(9, 10), T(9, 55), 'main', 'grand', 'الافتتاح وبرنامج الأيام الثلاثة', ['sultan'], 'كلمة ترحيب، ثم عرض البرنامج وأماكن القاعات، وثلاثة أسئلة تناقشها جلسة الختام.'),
  mk('rtl', 0, T(10, 5), T(11), 'design', 'nakheel', 'واجهات عربية من اليمين دون ترقيع', ['noura'], 'نمط عمل يبدأ من الخصائص المنطقية بدل قلب التصميم في آخر المشروع.'),
  mk('peak', 0, T(10, 35), T(11, 30), 'tech', 'waha', 'النجاة من ذروة الموسم', ['faisal'], 'اختبار الحمل قبل الموسم، وحدود الطلبات، ورسائل الرفض التي تظهر للعميل.'),
  mk('metric', 0, T(11, 45), T(12, 30), 'product', 'nakheel', 'مقياس واحد يكفي هذا الربع', ['abdullah'], 'اختيار مقياس يقود القرارات، وكيف تعرف أنه صار يضللك.'),
  { ...mk('a11y', 0, T(13, 40), T(14, 30), 'tech', 'lab', 'ورشة: الوصول يبدأ من لوحة المفاتيح', ['lama'], 'ورشة عملية تنقل نموذجاً كاملاً بلا فأرة. أحضر حاسوبك.'), full: true },
  mk('trust', 0, T(14, 45), T(15, 30), 'lead', 'waha', 'الثقة داخل الفريق الموزع', ['hind', 'sultan'], 'حوار مفتوح عن القرارات غير المتزامنة وكيف تبقى واضحة.'),
  mk('listen', 1, T(9, 35), T(10, 20), 'design', 'grand', 'الإصغاء قبل الرسم', ['reem'], 'طرق رخيصة للبحث مع المستخدمين في أسبوع واحد.'),
  mk('offline', 1, T(10, 30), T(11, 30), 'tech', 'lab', 'تطبيقات تعمل بلا شبكة', ['faisal', 'lama'], 'المزامنة المؤجلة وحل التعارضات بأمثلة من الميدان.'),
  { ...mk('pricing', 1, T(11), T(12), 'product', 'waha', 'التسعير كجزء من التصميم', ['abdullah'], 'صفحة الأسعار: ترتيب الباقات، وعرض الضريبة، والأسئلة قبل الدفع.'), notice: 'تغيرت القاعة: من قاعة النخيل إلى قاعة الواحة' },
  mk('hire', 1, T(13, 10), T(14), 'lead', 'nakheel', 'أول عشرة موظفين', ['sultan'], 'من توظف أولاً، ومتى تؤجل التوظيف.'),
  mk('motion', 1, T(14, 20), T(15, 10), 'design', 'nakheel', 'الحركة في الواجهة: 6 أمثلة من تطبيق توصيل', ['noura', 'reem'], 'ستة انتقالات من تطبيق توصيل، ما بقي منها وما حُذف بعد الاختبار.'),
  mk('data', 2, T(9, 20), T(10, 25), 'product', 'grand', 'قراءة التجارب دون خداع النفس', ['hind'], 'حجم العينة والإيقاف المبكر وأخطاء شائعة في التفسير.'),
  mk('speed', 2, T(10, 50), T(11, 45), 'tech', 'waha', 'من 7.4 إلى 2.1 ثانية على هاتف بذاكرة 3GB', ['lama'], 'ميزانية أداء واقعية، وما تحذفه أولاً.'),
  mk('panel', 2, T(13), T(14), 'main', 'grand', 'الختام: جلسة أسئلة مفتوحة', ['noura', 'faisal', 'abdullah', 'abdulrahman'], 'نعود إلى أسئلة الافتتاح بإجابات جمعناها من الحضور.'),
];
const sessionOf = (id: string) => SESSIONS.find((q) => q.id === id);
const DAY_NAMES = ['اليوم الأول', 'اليوم الثاني', 'اليوم الثالث'];
/** the conference opens today if today is Sunday to Tuesday, otherwise next Sunday */
const firstDay = () => {
  const today = todayIso();
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  return weekday <= 2 ? today : addDays(today, 7 - weekday);
};
const dayIso = (d: number) => addDays(firstDay(), d);

/* registration, prayer and coffee rows: shown in the programme, not bookable */
interface Break {
  day: number;
  start: number;
  end: number;
  title: string;
  place: string;
}
const br = (day: number, start: number, end: number, title: string, place: string): Break => ({ day, start, end, title, place });
const BREAKS: Break[] = [
  ...[0, 1, 2].map((d) => br(d, T(8), T(9), 'التسجيل', 'مكتب التسجيل، الدور الأرضي')),
  br(0, T(12, 30), T(13, 30), 'الصلاة والغداء', 'المصلى وساحة التعارف'),
  br(0, T(14, 30), T(14, 45), 'استراحة قهوة', 'ساحة التعارف'),
  br(1, T(12), T(13), 'الصلاة والغداء', 'المصلى وساحة التعارف'),
  br(1, T(14), T(14, 15), 'استراحة قهوة', 'ساحة التعارف'),
  br(2, T(10, 30), T(10, 45), 'استراحة قهوة', 'ساحة التعارف'),
  br(2, T(11, 45), T(13), 'الصلاة والغداء', 'المصلى وساحة التعارف'),
];
const span = (q: Session) => `${timeLabel(q.start)} إلى ${timeLabel(q.end)}`;
const overlaps = (a: Session, b: Session) => a.id !== b.id && a.day === b.day && a.start < b.end && b.start < a.end;
const clashesOf = (q: Session, ids: string[]) => ids.map(sessionOf).filter((o): o is Session => !!o && overlaps(q, o));
/* ───────── people nearby, questions, profile ───────── */
interface Attendee {
  code: string;
  name: string;
  role: string;
  org: string;
  phone: string;
}
const ATTENDEES: Attendee[] = [
  { code: 'MQ-4821', name: 'تركي السبيعي', role: 'مطور تطبيقات', org: 'بيت ثمار', phone: '0551204821' },
  { code: 'MQ-3177', name: 'أروى الحربي', role: 'مصممة واجهات', org: 'استوديو مدار', phone: '0503913177' },
  { code: 'MQ-9054', name: 'ماجد العنزي', role: 'محلل أعمال', org: 'شركة أفنان', phone: '0564409054' },
  { code: 'MQ-6602', name: 'شهد البقمي', role: 'طالبة حاسب', org: 'جامعة المدينة', phone: '' },
];
interface Contact {
  code: string;
  note: string;
  /* set only for people added by hand */
  name?: string;
  org?: string;
  phone?: string;
}
const personOf = (c: Contact) => (c.name ? { name: c.name, role: '', org: c.org ?? '', phone: c.phone ?? '' } : ATTENDEES.find((a) => a.code === c.code));
interface Question {
  id: string;
  session: string;
  text: string;
  by: string;
  votes: number;
  at: number;
  mine?: boolean;
}
const q = (id: string, session: string, by: string, votes: number, minutes: number, text: string): Question => ({ id, session, by, votes, text, at: Date.now() - minutes * 60_000 });
const SEED_QUESTIONS: Question[] = [
  q('q1', 'open', 'بدون اسم', 3, 47, 'هل تُنشر عروض الجلسات بعد الملتقى؟'),
  q('q2', 'rtl', 'أروى الحربي', 24, 95, 'كيف تتعاملون مع الرسوم البيانية داخل واجهة من اليمين؟'),
  q('q3', 'rtl', 'تركي السبيعي', 3, 12, 'هل تقلبون أيقونة التشغيل أيضاً؟'),
  q('q8', 'rtl', 'بدون اسم', 0, 4, 'وش تسوون مع أرقام الجوال داخل جملة عربية؟'),
  q('q4', 'peak', 'بدون اسم', 9, 33, 'متى يصبح اختبار الحمل أغلى من العطل نفسه؟'),
  q('q5', 'metric', 'ماجد العنزي', 3, 21, 'ماذا لو اختلف الفريقان على المقياس؟'),
  q('q6', 'offline', 'تركي السبيعي', 14, 180, 'من يفوز عند تعديل السجل نفسه من جهازين؟'),
  q('q7', 'panel', 'أروى الحربي', 24, 260, 'ما الشيء الذي ستتوقفون عن فعله بعد الملتقى؟'),
];
const ago = (at: number) => {
  const min = Math.floor((Date.now() - at) / 60_000);
  if (min < 1) return 'الآن';
  if (min < 60) return `قبل ${min} د`;
  if (min < 1440) return `قبل ${Math.floor(min / 60)} س`;
  return `قبل ${arCount(Math.floor(min / 1440), 'يوم', 'يومين', 'أيام', 'يوماً')}`;
};

/* ───────── input and export helpers ───────── */
const latinDigits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));
const fold = (v: string) =>
  latinDigits(v)
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
const normCode = (v: string) => {
  const t = latinDigits(v).toUpperCase().replace(/\s/g, '');
  const digits = /^(?:MQ-?)?(\d{4})$/.exec(t);
  return digits ? `MQ-${digits[1]}` : t;
};
function download(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const speakerNames = (k: Session) => k.speakers.map((id) => speakerOf(id)?.name).join(' و');

/** session times are Riyadh local (UTC+3); calendar files carry UTC */
function toIcs(list: Session[]) {
  const stamp = (day: number, min: number) => `${dayIso(day).replace(/-/g, '')}T${String(Math.floor((min - 180) / 60)).padStart(2, '0')}${String(min % 60).padStart(2, '0')}00Z`;
  const esc = (v: string) => v.replace(/[\\;,]/g, '\\$&');
  const events = list.flatMap((k) => [
    'BEGIN:VEVENT',
    `UID:${k.id}@multaqa.example`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${stamp(k.day, k.start)}`,
    `DTEND:${stamp(k.day, k.end)}`,
    `SUMMARY:${esc(k.title)}`,
    `LOCATION:${esc(roomOf(k.room).name)}`,
    `DESCRIPTION:${esc(speakerNames(k))}`,
    'END:VEVENT',
  ]);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//multaqa//schedule//AR', ...events, 'END:VCALENDAR', ''].join('\r\n');
}
const toText = (list: Session[]) =>
  DAY_NAMES.map((name, d) => {
    const inDay = list.filter((k) => k.day === d);
    return inDay.length ? [`${name}، ${gDate(dayIso(d), { weekday: 'long', day: 'numeric', month: 'long' })}`, ...inDay.map((k) => `${timeLabel(k.start)} ${k.title} (${roomOf(k.room).name})`)].join('\n') : '';
  })
    .filter(Boolean)
    .join('\n\n');
function toCsv(contacts: Contact[]) {
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const rows = contacts.map((c) => {
    const p = personOf(c);
    return p ? [p.name, p.phone, p.org, c.note] : null;
  });
  return '\uFEFF' + [['الاسم', 'الجوال', 'الجهة', 'ملاحظة'], ...rows.filter((r): r is string[] => !!r)].map((r) => r.map(cell).join(',')).join('\r\n');
}

interface Profile {
  name: string;
  role: string;
  org: string;
  phone: string;
}
const SEED_PROFILE: Profile = { name: 'سارة الشمري', role: 'مهندسة منتجات', org: 'استوديو مدار', phone: '0550183724' };
const MY_CODE = 'MQ-7315';
const SEED_CONTACT: Contact = { code: 'MQ-3177', note: 'مهتمة بتصميم الواجهات العربية' };

function AddButton({ q: item, added, onToggle }: { q: Session; added: boolean; onToggle: (item: Session) => void }) {
  return (
    <button type="button" disabled={item.full && !added} className={added ? `${x.add} ${x.added}` : x.add} aria-pressed={added} aria-label={added ? `إزالة ${item.title} من جدولي` : `إضافة ${item.title} إلى جدولي`} onClick={() => onToggle(item)}>
      <Icon name={added ? 'check' : 'plus'} size={18} />
    </button>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <b>{title}</b>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* printed hall timetable: one column per room, 5-minute rows, cell height is the true duration */
const GRID_FROM = T(9);
const GRID_TO = T(16);
const gridRow = (start: number, end: number) => `${(start - GRID_FROM) / 5 + 2} / ${(end - GRID_FROM) / 5 + 2}`;
const HALF_HOURS = Array.from({ length: (GRID_TO - GRID_FROM) / 30 }, (_, i) => GRID_FROM + i * 30);

function Timetable({ items, breaks, plan, picked, onPick, onOpen }: { items: Session[]; breaks: Break[]; plan: string[]; picked: string | null; onPick: (id: string) => void; onOpen: (id: string) => void }) {
  return (
    <div className={x.sheetScroll} role="region" aria-label="جدول القاعات" tabIndex={0}>
      <div className={x.grid}>
        <span className={x.corner}>الوقت</span>
        {ROOMS.map((r, i) => (
          <span key={r.id} className={x.colHead} style={{ gridColumn: i + 2 }}>
            {r.name}
          </span>
        ))}
        {HALF_HOURS.map((m) => (
          <span key={m} className={x.line} style={{ gridRow: gridRow(m, m + 30) }} />
        ))}
        {ROOMS.map((r, i) => (
          <span key={r.id} className={x.column} style={{ gridColumn: i + 2 }} />
        ))}
        {HALF_HOURS.map((m) => (
          <span key={m} className={x.hour} style={{ gridRow: gridRow(m, m + 30) }}>
            {Math.floor(m / 60) % 12 || 12}:{String(m % 60).padStart(2, '0')}
          </span>
        ))}
        {breaks
          .filter((b) => b.start >= GRID_FROM)
          .map((b) => (
            <span key={b.start} className={x.pause} style={{ gridColumn: '2 / 6', gridRow: gridRow(b.start, b.end) }}>
              {b.title}
            </span>
          ))}
        <div className={x.hospitality} style={{ gridRow: gridRow(GRID_FROM, GRID_TO) }}>
          <span>ضيافة وقهوة</span>
        </div>
        {items.map((k) => {
          const added = plan.includes(k.id);
          const clash = added && clashesOf(k, plan).length > 0;
          return (
            <button
              key={k.id}
              type="button"
              className={[x.cell, added && x.cellOn, clash && x.cellClash].filter(Boolean).join(' ')}
              style={{ gridColumn: ROOMS.findIndex((r) => r.id === k.room) + 2, gridRow: gridRow(k.start, k.end) }}
              aria-pressed={picked === k.id}
              aria-label={`${k.title}، ${span(k)}، ${roomOf(k.room).name}${added ? '، في جدولي' : ''}${clash ? '، تعارض' : ''}`}
              onClick={() => onPick(k.id)}
              onDoubleClick={() => onOpen(k.id)}
            >
              {clash && <em>تعارض</em>}
              {k.full && <em>اكتملت المقاعد</em>}
              {k.notice && <em>تغيرت القاعة</em>}
              <b>{k.title}</b>
              <small>{speakerNames(k)}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ListProps {
  items: Session[];
  plan: string[];
  href: Href;
  go: Go;
  onToggle: (item: Session) => void;
}
function Timeline({ items, plan, href, go, onToggle, breaks = [] }: ListProps & { breaks?: Break[] }) {
  const rows = [...items, ...breaks].sort((a, b) => a.start - b.start);
  return (
    <ol className={x.timeline}>
      {rows.map((k) => {
        if (!('id' in k))
          return (
            <li key={`break-${k.start}`} className={`${x.slot} ${x.breakSlot}`}>
              <span className={x.time}>{timeLabel(k.start)}</span>
              <p className={x.breakRow}>
                {k.title}
                <small>{k.place}</small>
              </p>
            </li>
          );
        const added = plan.includes(k.id);
        const clash = added && clashesOf(k, plan).length > 0;
        return (
          <li key={k.id} className={added ? `${x.slot} ${x.slotOn}` : x.slot}>
            <span className={x.time}>
              {timeLabel(k.start)}
              <small>{k.end - k.start} د</small>
            </span>
            <Link to={href('session', k.id)} go={() => go('session', k.id)} className={x.rowTitle}>
              <h3>{k.title}</h3>
              <small>{speakerNames(k)}</small>
              {k.notice && <span className={x.flag}>{k.notice}</span>}
              {k.full && <span className={x.flag}>اكتملت المقاعد (30)</span>}
              {clash && <span className={x.flag}>تعارض مع جلسة في جدولك</span>}
            </Link>
            <span className={x.rowRoom}>{roomOf(k.room).name}</span>
            <AddButton q={k} added={added} onToggle={onToggle} />
          </li>
        );
      })}
    </ol>
  );
}

/** timelines split under a heading per day */
function DayGroups({ items, ...list }: ListProps) {
  return DAY_NAMES.map((name, d) => {
    const inDay = items.filter((k) => k.day === d);
    return (
      inDay.length > 0 && (
        <section key={name}>
          <h3 className={x.dayTitle}>{name}</h3>
          <Timeline items={inDay} {...list} />
        </section>
      )
    );
  });
}

function DayTabs({ day, onPick }: { day: number; onPick: (d: number) => void }) {
  return (
    <div className={x.days} role="group" aria-label="أيام الملتقى">
      {DAY_NAMES.map((name, i) => (
        <button key={name} type="button" aria-pressed={day === i} onClick={() => onPick(i)}>
          <b>{name}</b>
          <small>{gDate(dayIso(i), { weekday: 'long', day: 'numeric' })}</small>
        </button>
      ))}
    </div>
  );
}

function Back({ to, go, label }: { to: string; go: () => void; label: string }) {
  return (
    <Link to={to} go={go} className={x.back}>
      <Icon name="arrowR" size={18} /> {label}
    </Link>
  );
}

function Missing({ what, to, go }: { what: string; to: string; go: () => void }) {
  return (
    <>
      <h1 className={x.srOnly}>{what}</h1>
      <Blank
        title={what}
        hint="ارجع إلى القائمة واختر من جديد."
        action={
          <Link to={to} go={go} className={x.btn}>
            العودة
          </Link>
        }
      />
    </>
  );
}

/* ───────── Q&A ───────── */
function Questions({ session, list, votes, onVote, onAsk, onDelete }: { session: string; list: Question[]; votes: string[]; onVote: (id: string) => void; onAsk: (session: string, text: string) => void; onDelete: (id: string) => void }) {
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const score = (item: Question) => item.votes + (votes.includes(item.id) ? 1 : 0);
  const shown = list.filter((item) => item.session === session).sort((a, b) => (sort === 'top' ? score(b) - score(a) : b.at - a.at));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (value.length < 8) {
      setError('اكتب سؤالاً من 8 أحرف على الأقل.');
      return;
    }
    setError('');
    run(() => {
      onAsk(session, value);
      setText('');
    });
  };

  return (
    <section className={x.section} aria-labelledby="mq-qa">
      <div className={x.sectionHead}>
        <h2 id="mq-qa">أسئلة الحضور</h2>
        <div className={x.sort} role="group" aria-label="ترتيب الأسئلة">
          <button type="button" aria-pressed={sort === 'top'} onClick={() => setSort('top')}>
            الأعلى
          </button>
          <button type="button" aria-pressed={sort === 'new'} onClick={() => setSort('new')}>
            الأحدث
          </button>
        </div>
      </div>
      <form onSubmit={submit} noValidate className={x.ask}>
        <label className={s.field}>
          <span>سؤالك للمتحدث ({text.length} من 140)</span>
          <textarea className={s.input} rows={2} maxLength={140} value={text} aria-invalid={!!error} aria-describedby={error ? 'mq-ask-err' : undefined} onChange={(e) => setText(e.target.value)} />
        </label>
        {error && (
          <p id="mq-ask-err" className={x.error} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={x.primary} disabled={pending}>
          <Icon name="send" size={18} /> {pending ? 'جارٍ الإرسال' : 'أرسل السؤال'}
        </button>
      </form>
      {shown.length === 0 ? (
        <Blank title="لا أسئلة بعد" hint="اكتب سؤالك في الحقل أعلاه." />
      ) : (
        <ul className={x.questions}>
          {shown.map((item) => (
            <li key={item.id}>
              <button type="button" className={x.vote} aria-pressed={votes.includes(item.id)} aria-label={`تأييد السؤال، ${arCount(score(item), 'صوت واحد', 'صوتان', 'أصوات', 'صوتاً')}`} onClick={() => onVote(item.id)}>
                <span className={x.chevUp} aria-hidden="true" />
                <b className={s.num}>{score(item)}</b>
              </button>
              <div>
                <p>{item.text}</p>
                <small>
                  {item.mine ? 'سؤالك' : item.by}، {ago(item.at)}
                </small>
              </div>
              {item.mine && (
                <button type="button" className={x.iconBtn} aria-label="حذف سؤالي" onClick={() => onDelete(item.id)}>
                  <Icon name="trash" size={18} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ───────── profile sheet ───────── */
function ProfileForm({ value, onSave }: { value: Profile; onSave: (p: Profile) => void }) {
  const [form, setForm] = useState(value);
  const [errors, setErrors] = useState<Partial<Record<keyof Profile, string>>>({});
  const [pending, run] = usePending();
  const fields: { key: keyof Profile; label: string; ltr?: boolean }[] = [
    { key: 'name', label: 'الاسم' },
    { key: 'role', label: 'المسمى' },
    { key: 'org', label: 'الجهة' },
    { key: 'phone', label: 'رقم الجوال', ltr: true },
  ];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Partial<Record<keyof Profile, string>> = {};
    if (form.name.trim().length < 3) next.name = 'اكتب اسمك كما تريد ظهوره على البطاقة.';
    if (!form.role.trim()) next.role = 'المسمى مطلوب.';
    if (!form.org.trim()) next.org = 'الجهة مطلوبة.';
    const phone = latinDigits(form.phone).replace(/\s/g, '');
    if (!/^05\d{8}$/.test(phone)) next.phone = 'اكتب رقماً من 10 خانات يبدأ بـ 05.';
    setErrors(next);
    if (Object.keys(next).length === 0) run(() => onSave({ name: form.name.trim(), role: form.role.trim(), org: form.org.trim(), phone }), 500);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      {fields.map((f) => (
        <label key={f.key} className={s.field}>
          <span>{f.label}</span>
          <input className={s.input} dir={f.ltr ? 'ltr' : undefined} inputMode={f.ltr ? 'numeric' : undefined} value={form[f.key]} aria-invalid={!!errors[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
          {errors[f.key] && (
            <em className={x.error} role="alert">
              {errors[f.key]}
            </em>
          )}
        </label>
      ))}
      <button type="submit" className={x.primary} disabled={pending}>
        {pending ? 'جارٍ الحفظ' : 'حفظ البطاقة'}
      </button>
    </form>
  );
}

function ExchangeForm({ contacts, onAdd }: { contacts: Contact[]; onAdd: (a: Attendee) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const has = (c: string) => contacts.some((k) => k.code === c);
  const exchange = (value: string) => {
    const found = ATTENDEES.find((a) => a.code === value);
    if (!found) return setError(value === MY_CODE ? 'هذا رمز بطاقتك أنت.' : 'لا يوجد حاضر بهذا الرمز. تأكد من الرقم أسفل البطاقة.');
    if (has(value)) return setError('بطاقته محفوظة لديك من قبل.');
    setError('');
    run(() => {
      onAdd(found);
      setCode('');
    });
  };
  const nearby = ATTENDEES.filter((a) => !has(a.code));
  return (
    <div className={x.form}>
      <form
        className={x.codeForm}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          exchange(normCode(code));
        }}
      >
        <label className={s.field}>
          <span>رمز بطاقة الطرف الآخر</span>
          <input className={s.input} dir="ltr" placeholder="MQ-0000" value={code} aria-invalid={!!error} onChange={(e) => setCode(e.target.value)} />
        </label>
        <button type="submit" className={x.primary} disabled={pending}>
          {pending ? 'جارٍ التبادل' : 'تبادل'}
        </button>
      </form>
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <h4 className={x.sub}>مسجلون في الملتقى</h4>
      {nearby.length === 0 ? (
        <p className={x.muted}>حفظت بطاقات كل من في القائمة.</p>
      ) : (
        <ul className={x.rows}>
          {nearby.map((a) => (
            <li key={a.code}>
              <div>
                <b>{a.name}</b>
                <small>{a.role}</small>
              </div>
              <button type="button" className={x.btn} disabled={pending} onClick={() => exchange(a.code)}>
                تبادل
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ContactForm({ onSave }: { onSave: (c: Contact) => void }) {
  const [form, setForm] = useState({ name: '', phone: '', org: '', note: '' });
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const fields: { key: keyof typeof form; label: string; ltr?: boolean }[] = [
    { key: 'name', label: 'الاسم' },
    { key: 'phone', label: 'رقم الجوال (اختياري)', ltr: true },
    { key: 'org', label: 'الجهة (اختياري)' },
    { key: 'note', label: 'ملاحظة (اختياري)' },
  ];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const phone = latinDigits(form.phone).replace(/\s/g, '');
    const next: { name?: string; phone?: string } = {};
    if (name.length < 2) next.name = 'اكتب اسم الشخص.';
    if (phone && !/^05\d{8}$/.test(phone)) next.phone = 'اكتب رقماً من 10 خانات يبدأ بـ 05، أو اترك الحقل فارغاً.';
    setErrors(next);
    if (!next.name && !next.phone) onSave({ code: uid(), name, phone, org: form.org.trim(), note: form.note.trim() });
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      {fields.map((f) => {
        const error = f.key === 'name' || f.key === 'phone' ? errors[f.key] : undefined;
        return (
          <label key={f.key} className={s.field}>
            <span>{f.label}</span>
            <input className={s.input} dir={f.ltr ? 'ltr' : undefined} inputMode={f.ltr ? 'tel' : undefined} maxLength={80} value={form[f.key]} aria-invalid={!!error} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            {error && (
              <em className={x.error} role="alert">
                {error}
              </em>
            )}
          </label>
        );
      })}
      <button type="submit" className={x.primary}>
        أضف
      </button>
    </form>
  );
}

/** what is on now and what comes next in my schedule, during the conference */
function NowNext({ mine, href, go }: { mine: Session[]; href: Href; go: Go }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, []);
  const today = todayIso();
  if (today < dayIso(0)) return <p className={x.nowNext}>يبدأ {gDate(dayIso(0), { weekday: 'long' })} 8:00 ص</p>;
  const day = [0, 1, 2].find((d) => dayIso(d) === today);
  if (day === undefined) return null;
  const clock = new Date();
  const minute = clock.getHours() * 60 + clock.getMinutes();
  const inDay = mine.filter((k) => k.day === day);
  const now = inDay.find((k) => k.start <= minute && minute < k.end);
  const next = inDay.find((k) => k.start > minute);
  const wait = next ? next.start - minute : 0;
  const rows = [now && { label: 'الآن', item: now }, next && { label: wait < 60 ? `التالي بعد ${wait} د` : `التالي ${timeLabel(next.start)}`, item: next }];
  return (
    <>
      {rows.map(
        (row) =>
          row && (
            <p key={row.label} className={x.nowNext}>
              <b>{row.label}</b>
              <span>{row.item.title}</span>
              <Link to={href('map', row.item.room)} go={() => go('map', row.item.room)} className={x.roomLink}>
                <Icon name="pin" size={16} /> {roomOf(row.item.room).name}
              </Link>
            </p>
          ),
      )}
    </>
  );
}

/* ───────── app ───────── */
const TAB_LABELS = { agenda: 'البرنامج', mine: 'جدولي', people: 'المتحدثون', map: 'الخريطة', badge: 'بطاقتي' };

export default function Multaqa() {
  const { page, param, go, href } = useRoute('multaqa', PAGES, PAGES[0]);
  const [plan, setPlan] = usePersisted<string[]>('multaqa:v2:plan', ['open', 'rtl', 'peak']);
  const [questions, setQuestions] = usePersisted<Question[]>('multaqa:v2:questions', SEED_QUESTIONS);
  const [votes, setVotes] = usePersisted<string[]>('multaqa:v2:votes', []);
  const [profile, setProfile] = usePersisted<Profile>('multaqa:v2:profile', SEED_PROFILE);
  const [contacts, setContacts] = usePersisted<Contact[]>('multaqa:v2:contacts', [SEED_CONTACT]);
  const [toast, showToast] = useToast();
  const [day, setDay] = useState(0);
  const [track, setTrack] = useState<TrackId | 'all'>('all');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [clashFor, setClashFor] = useState<Session | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'profile' | 'exchange' | 'manual' | null>(null);
  const [undo, setUndo] = useState<{ label: string; plan?: string[]; contacts?: Contact[] } | null>(null);
  useStartBlank(() => {
    setPlan([]);
    // keep the visitor's own questions and contacts
    setQuestions((list) => list.filter((k) => k.mine));
    setVotes([]);
    setContacts((list) => list.filter((k) => k.code !== SEED_CONTACT.code));
    setUndo(null);
    setClashFor(null);
    setDeleting(null);
  });
  const session = page === 'session' ? sessionOf(param) : undefined;
  const speaker = page === 'people' && param ? speakerOf(param) : undefined;
  const titles: Record<Page, string> = { agenda: 'البرنامج', session: session?.title ?? 'الجلسة', mine: 'جدولي', people: speaker?.name ?? 'المتحدثون', map: 'الخريطة', badge: 'بطاقتي' };
  useTitle(`${titles[page]} | ملتقى`);
  const mine = plan
    .map(sessionOf)
    .filter((k): k is Session => !!k)
    .sort((a, b) => a.day - b.day || a.start - b.start);
  const conflicts = mine.flatMap((a, i) => mine.slice(i + 1).filter((b) => overlaps(a, b)).map((b) => [a, b] as const));
  const add = (item: Session) => {
    setPlan((list) => [...list, item.id]);
    setUndo(null);
    showToast('أضيفت إلى جدولك');
  };
  const toggle = (item: Session) => {
    if (plan.includes(item.id)) {
      setUndo({ label: `أزيلت «${item.title}»`, plan });
      setPlan((list) => list.filter((id) => id !== item.id));
    } else if (item.full) {
      showToast('اكتملت المقاعد، اختر ورشة أخرى', 'err');
    } else if (clashesOf(item, plan).length) {
      setClashFor(item);
    } else add(item);
  };
  const drop = (item: Session) => {
    setUndo({ label: `أزيلت «${item.title}» وحُل التعارض`, plan });
    setPlan((list) => list.filter((id) => id !== item.id));
  };
  const vote = (id: string) => setVotes((v) => (v.includes(id) ? v.filter((k) => k !== id) : [...v, id]));
  const ask = (sessionId: string, text: string) => {
    setQuestions((list) => [...list, { id: uid(), session: sessionId, text, by: profile.name, votes: 0, at: Date.now(), mine: true }]);
    showToast('أضيف سؤالك إلى قائمة الجلسة');
  };
  const undoBar = undo && (
    <div className={x.undo} role="status">
      <span>{undo.label}</span>
      <button
        type="button"
        onClick={() => {
          if (undo.plan) setPlan(undo.plan);
          if (undo.contacts) setContacts(undo.contacts);
          setUndo(null);
        }}
      >
        تراجع
      </button>
    </div>
  );

  let screen;
  if (page === 'agenda') {
    const items = SESSIONS.filter((k) => k.day === day && (track === 'all' || k.track === track)).sort((a, b) => a.start - b.start);
    const selected = items.find((k) => k.id === picked);
    const inPlan = !!selected && plan.includes(selected.id);
    screen = (
      <div className={x.agenda}>
        <header className={x.toolbar}>
          <h1>ملتقى صُنّاع المنتجات</h1>
          <p>
            النسخة الرابعة، الرياض، {gDate(dayIso(0))} إلى {gDate(dayIso(2))}. التسجيل من 8:00 ص
          </p>
          <DayTabs
            day={day}
            onPick={(d) => {
              setDay(d);
              setPicked(null);
            }}
          />
          <select
            className={x.select}
            aria-label="المسار"
            value={track}
            onChange={(e) => {
              setTrack(e.target.value as TrackId | 'all');
              setPicked(null);
            }}
          >
            <option value="all">كل المسارات</option>
            {TRACK_IDS.map((t) => (
              <option key={t} value={t}>
                {TRACKS[t]}
              </option>
            ))}
          </select>
        </header>
        <NowNext mine={mine} href={href} go={go} />
        {undoBar}
        {items.length === 0 ? (
          <Blank
            title="لا جلسات لهذا المسار في هذا اليوم"
            action={
              <button type="button" className={x.btn} onClick={() => setTrack('all')}>
                عرض كل المسارات
              </button>
            }
          />
        ) : (
          <>
            <div className={x.selection} aria-live="polite">
              {selected ? (
                <>
                  <p>
                    <b>{selected.title}</b>
                    <small>
                      {span(selected)}، {roomOf(selected.room).name}
                    </small>
                  </p>
                  <Link to={href('session', selected.id)} go={() => go('session', selected.id)} className={x.roomLink}>
                    فتح الجلسة
                  </Link>
                  <button type="button" className={inPlan ? x.btn : x.primary} disabled={selected.full && !inPlan} onClick={() => toggle(selected)}>
                    {inPlan ? 'إزالة من جدولي' : selected.full ? 'اكتملت المقاعد' : 'أضف إلى جدولي'}
                  </button>
                </>
              ) : (
                <p>
                  <small>اختر جلسة من الجدول لعرض وقتها وإضافتها. المظلل بالأصفر في جدولك.</small>
                </p>
              )}
            </div>
            <Timetable items={items} breaks={BREAKS.filter((k) => k.day === day)} plan={plan} picked={picked} onPick={setPicked} onOpen={(id) => go('session', id)} />
          </>
        )}
      </div>
    );
  } else if (page === 'session') {
    if (!session) screen = <Missing what="لم نجد هذه الجلسة" to={href('agenda')} go={() => go('agenda')} />;
    else {
      const added = plan.includes(session.id);
      const clashes = clashesOf(session, plan);
      screen = (
        <>
          <header className={x.head}>
            <Back to={href('agenda')} go={() => go('agenda')} label="البرنامج" />
            <h1>{session.title}</h1>
          </header>
          <table className={x.facts}>
            <tbody>
              <tr>
                <th scope="row">اليوم</th>
                <td>
                  {DAY_NAMES[session.day]}، {gDate(dayIso(session.day), { weekday: 'long', day: 'numeric', month: 'long' })}
                </td>
              </tr>
              <tr>
                <th scope="row">الوقت</th>
                <td>{span(session)}</td>
              </tr>
              <tr>
                <th scope="row">القاعة</th>
                <td>
                  <Link to={href('map', session.room)} go={() => go('map', session.room)} className={x.roomLink}>
                    {roomOf(session.room).name} على الخريطة
                  </Link>
                </td>
              </tr>
              <tr>
                <th scope="row">المسار</th>
                <td>{TRACKS[session.track]}</td>
              </tr>
            </tbody>
          </table>
          <div className={x.body}>
            <p>{session.desc}</p>
            {session.notice && <p className={x.warnBox}>{session.notice}</p>}
            {session.full && <p className={x.warnBox}>اكتملت المقاعد (30)</p>}
            {clashes.length > 0 && (
              <p className={x.warnBox}>
                <Icon name="alert" size={18} />
                <span>تتعارض في الوقت مع: {clashes.map((c) => c.title).join('، ')}</span>
              </p>
            )}
            <button type="button" className={added ? x.btn : x.primary} aria-pressed={added} disabled={session.full && !added} onClick={() => toggle(session)}>
              <Icon name={added ? 'check' : 'plus'} size={18} /> {added ? 'في جدولي · إزالة' : 'أضف إلى جدولي'}
            </button>
            {undoBar}
          </div>
          <ul className={x.rows}>
            {session.speakers.map((id) => {
              const p = speakerOf(id);
              return (
                p && (
                  <li key={id}>
                    <Link to={href('people', id)} go={() => go('people', id)} className={x.rowLink}>
                      <span>
                        <b>{p.name}</b>
                        <small>{[p.title, p.org].filter(Boolean).join('، ')}</small>
                      </span>
                      <Icon name="chevL" size={18} />
                    </Link>
                  </li>
                )
              );
            })}
          </ul>
          <Questions key={session.id} session={session.id} list={questions} votes={votes} onVote={vote} onAsk={ask} onDelete={setDeleting} />
        </>
      );
    }
  } else if (page === 'mine') {
    screen = (
      <>
        <header className={x.head}>
          <h1>جدولي</h1>
          <p>{mine.length ? arCount(mine.length, 'جلسة واحدة محفوظة', 'جلستان محفوظتان', 'جلسات محفوظة', 'جلسة محفوظة') : 'لم تضف جلسات بعد'}</p>
          {mine.length > 0 && (
            <div className={x.exports}>
              <button type="button" className={x.btn} onClick={() => download('multaqa.ics', 'text/calendar;charset=utf-8', toIcs(mine))}>
                <Icon name="calendar" size={18} /> أضف للتقويم
              </button>
              <button
                type="button"
                className={x.btn}
                onClick={() => {
                  const failed = () => showToast('تعذر النسخ، اسمح بالوصول إلى الحافظة ثم أعد المحاولة', 'err');
                  if (!navigator.clipboard) return failed();
                  navigator.clipboard.writeText(toText(mine)).then(() => showToast('نُسخ جدولك'), failed);
                }}
              >
                <Icon name="send" size={18} /> نسخ للواتساب
              </button>
            </div>
          )}
        </header>
        {undoBar}
        {conflicts.map(([a, b]) => (
          <section key={`${a.id}-${b.id}`} className={x.conflict} aria-label="تعارض في المواعيد">
            <h2>
              <Icon name="alert" size={18} /> تعارض في {DAY_NAMES[a.day]}
            </h2>
            <div>
              {[a, b].map((k) => (
                <button key={k.id} type="button" onClick={() => drop(k === a ? b : a)}>
                  <b>{k.title}</b>
                  <small>{span(k)}</small>
                  <span>احتفظ بهذه</span>
                </button>
              ))}
            </div>
          </section>
        ))}
        {mine.length === 0 ? (
          <Blank
            title="جدولك فارغ"
            hint="أضف الجلسات من البرنامج."
            action={
              <Link to={href('agenda')} go={() => go('agenda')} className={x.primary}>
                تصفح البرنامج
              </Link>
            }
          />
        ) : (
          DAY_NAMES.map((name, d) => {
            const items = mine.filter((k) => k.day === d);
            return (
              items.length > 0 && (
                <section key={name}>
                  <h2 className={x.dayTitle}>
                    {name} <small>{gDate(dayIso(d), { weekday: 'long', day: 'numeric', month: 'long' })}</small>
                  </h2>
                  <Timeline items={items} plan={plan} href={href} go={go} onToggle={toggle} />
                </section>
              )
            );
          })
        )}
      </>
    );
  } else if (page === 'people') {
    if (param && !speaker) screen = <Missing what="لم نجد هذا المتحدث" to={href('people')} go={() => go('people')} />;
    else if (speaker) {
      screen = (
        <>
          <header className={x.head}>
            <Back to={href('people')} go={() => go('people')} label="المتحدثون" />
            <h1>{speaker.name}</h1>
            <p>{[speaker.title, speaker.org, speaker.city].filter(Boolean).join('، ')}</p>
          </header>
          <div className={x.body}>
            <p>{speaker.bio}</p>
            {undoBar}
          </div>
          <h2 className={x.dayTitle}>الجلسات في الملتقى</h2>
          <DayGroups items={SESSIONS.filter((k) => k.speakers.includes(speaker.id))} plan={plan} href={href} go={go} onToggle={toggle} />
        </>
      );
    } else {
      const term = search.trim();
      const found = SPEAKERS.filter((p) => fold(`${p.name} ${p.title} ${p.org} ${p.city}`).includes(fold(term)));
      screen = (
        <>
          <header className={x.head}>
            <h1>المتحدثون</h1>
            <label className={s.field}>
              <span>ابحث بالاسم أو الجهة أو المدينة</span>
              <input type="search" className={s.input} value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
          </header>
          {found.length === 0 ? (
            <Blank
              title="لا نتائج"
              hint={`لا يوجد متحدث يطابق «${term}».`}
              action={
                <button type="button" className={x.btn} onClick={() => setSearch('')}>
                  مسح البحث
                </button>
              }
            />
          ) : (
            <div className={x.tableWrap}>
              <table className={x.people}>
                <thead>
                  <tr>
                    <th scope="col">الاسم</th>
                    <th scope="col">المسمى</th>
                    <th scope="col" className={x.wide}>الجهة</th>
                    <th scope="col">عدد الجلسات</th>
                  </tr>
                </thead>
                <tbody>
                  {found.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <Link to={href('people', p.id)} go={() => go('people', p.id)} className={x.person}>
                          {p.name}
                        </Link>
                        {p.org && <small className={x.narrow}>{p.org}</small>}
                      </td>
                      <td>{p.title}</td>
                      <td className={x.wide}>{p.org}</td>
                      <td>{SESSIONS.filter((k) => k.speakers.includes(p.id)).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      );
    }
  } else if (page === 'map') {
    const room = ROOMS.find((r) => r.id === param);
    if (param && !room) screen = <Missing what="لم نجد هذه القاعة" to={href('map')} go={() => go('map')} />;
    else {
      const current = room ?? ROOMS[0];
      const here = SESSIONS.filter((k) => k.room === current.id).sort((a, b) => a.day - b.day || a.start - b.start);
      screen = (
        <>
          <header className={x.head}>
            <h1>خريطة المكان</h1>
            <p>مركز واجهة الرياض للمؤتمرات، البوابة 3</p>
          </header>
          <svg className={x.map} viewBox="0 0 340 250" role="img" aria-label={`مخطط المركز، القاعة المحددة: ${current.name}`}>
            {ROOMS.map((r) => (
              <g key={r.id} className={r.id === current.id ? x.roomOn : x.room} onClick={() => go('map', r.id)}>
                <rect x={r.x} y={r.y} width={r.w} height={r.h} />
                <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 4} textAnchor="middle" direction="rtl">
                  {r.name.replace(/^(قاعة|معمل|ساحة) /, '')}
                </text>
              </g>
            ))}
            {[
              { name: 'المصلى', x: 14, w: 58 },
              { name: 'المصاعد', x: 76, w: 58 },
              { name: 'التسجيل', x: 214, w: 112 },
            ].map((f) => (
              <g key={f.name} className={x.facility}>
                <rect x={f.x} y={218} width={f.w} height={28} />
                <text x={f.x + f.w / 2} y={237} textAnchor="middle" direction="rtl">
                  {f.name}
                </text>
              </g>
            ))}
            <path className={x.route} d={`M148 236 V123 H${current.x + current.w / 2} V${current.y > 100 ? current.y : current.y + current.h}`} />
            <circle className={x.here} cx={148} cy={236} r={6} />
            <text className={x.entry} x={160} y={240} textAnchor="end" direction="rtl">
              المدخل
            </text>
          </svg>
          <label className={x.picker}>
            <span>القاعة</span>
            <select className={x.select} value={current.id} onChange={(e) => go('map', e.target.value)}>
              {ROOMS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <div className={x.body}>
            <h2>{current.name}</h2>
            <p>
              {current.floor}. {current.hint}
            </p>
            {undoBar}
          </div>
          {here.length === 0 ? (
            <Blank title="لا جلسات مجدولة هنا" hint="الساحة مخصصة للتعارف وتبادل البطاقات." />
          ) : (
            <DayGroups items={here} plan={plan} href={href} go={go} onToggle={toggle} />
          )}
        </>
      );
    }
  } else {
    screen = (
      <>
        <header className={x.head}>
          <h1>بطاقتي</h1>
        </header>
        <article className={x.badge}>
          <span className={x.badgeKind}>حضور</span>
          <h2>{profile.name}</h2>
          <p>
            {profile.role}، {profile.org}
          </p>
          <b className={s.num}>{MY_CODE}</b>
          <small>أعط هذا الرمز لمن تريد تبادل البطاقة معه، وأبرزه عند مكتب التسجيل.</small>
        </article>
        <div className={x.actions}>
          <button type="button" className={x.primary} onClick={() => setSheet('exchange')}>
            <Icon name="swap" size={18} /> تبادل بطاقة
          </button>
          <button type="button" className={x.btn} onClick={() => setSheet('profile')}>
            <Icon name="edit" size={18} /> تعديل
          </button>
        </div>
        <section className={x.section} aria-labelledby="mq-contacts">
          <div className={x.sectionHead}>
            <h2 id="mq-contacts">معارفي</h2>
            <span className={s.num}>{contacts.length}</span>
          </div>
          <div className={x.exports}>
            <button type="button" className={x.btn} onClick={() => setSheet('manual')}>
              <Icon name="plus" size={18} /> إضافة يدوياً
            </button>
            {contacts.length > 0 && (
              <button type="button" className={x.btn} onClick={() => download('multaqa-contacts.csv', 'text/csv;charset=utf-8', toCsv(contacts))}>
                تصدير CSV
              </button>
            )}
          </div>
          {undoBar}
          {contacts.length === 0 ? (
            <Blank title="لا بطاقات بعد" hint="تبادل بطاقة أو أضف شخصاً يدوياً." />
          ) : (
            <ul className={x.contacts}>
              {contacts.map((c) => {
                const a = personOf(c);
                return (
                  a && (
                    <li key={c.code}>
                      <div>
                        <b>{a.name}</b>
                        {(a.role || a.org) && <small>{[a.role, a.org].filter(Boolean).join('، ')}</small>}
                        <small className={a.phone ? s.num : undefined}>{a.phone || 'لا يوجد رقم'}</small>
                      </div>
                      <button
                        type="button"
                        className={x.iconBtn}
                        aria-label={`حذف بطاقة ${a.name}`}
                        onClick={() => {
                          setUndo({ label: `حُذفت بطاقة ${a.name}`, contacts });
                          setContacts((list) => list.filter((k) => k.code !== c.code));
                        }}
                      >
                        <Icon name="trash" size={18} />
                      </button>
                      <input className={`${s.input} ${x.note}`} aria-label={`ملاحظة عن ${a.name}`} placeholder="أضف ملاحظة لتتذكره" maxLength={80} value={c.note} onChange={(e) => { setUndo((u) => (u?.contacts ? null : u)); setContacts((list) => list.map((k) => (k.code === c.code ? { ...k, note: e.target.value } : k))); }} />
                    </li>
                  )
                );
              })}
            </ul>
          )}
        </section>
      </>
    );
  }

  const tab: Page = page === 'session' ? 'agenda' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {(['agenda', 'mine', 'people', 'map', 'badge'] as const).map((p) => (
            <Link
              key={p}
              to={href(p)}
              go={() => {
                setUndo(null);
                go(p);
              }}
              current={tab === p}
              className={x.tab}
            >
              {TAB_LABELS[p]}
              {p === 'mine' && conflicts.length > 0 && <span aria-label={`، ${conflicts.length} تعارض`}>{conflicts.length}</span>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          <div className={x.dialogHost}>
          {clashFor && (
            <Dialog title="تعارض في المواعيد" onClose={() => setClashFor(null)}>
              <p className={x.dialogText}>
                «{clashFor.title}» تتداخل مع: {clashesOf(clashFor, plan).map((c) => `«${c.title}»`).join('، ')}
              </p>
              <div className={x.dialogActions}>
                <button
                  type="button"
                  className={x.primary}
                  onClick={() => {
                    const gone = clashesOf(clashFor, plan).map((c) => c.id);
                    setUndo({ label: 'استبدلت الجلسة في جدولك', plan });
                    setPlan((list) => [...list.filter((id) => !gone.includes(id)), clashFor.id]);
                    setClashFor(null);
                  }}
                >
                  استبدل
                </button>
                <button
                  type="button"
                  className={x.btn}
                  onClick={() => {
                    add(clashFor);
                    setClashFor(null);
                  }}
                >
                  أبق الاثنتين
                </button>
                <button type="button" className={x.btn} onClick={() => setClashFor(null)}>
                  إلغاء
                </button>
              </div>
            </Dialog>
          )}
          {deleting && (
            <Dialog title="حذف سؤالك؟" onClose={() => setDeleting(null)}>
              <p className={x.dialogText}>سيختفي السؤال من قائمة الجلسة.</p>
              <div className={x.dialogActions}>
                <button
                  type="button"
                  className={x.danger}
                  onClick={() => {
                    setQuestions((list) => list.filter((k) => k.id !== deleting));
                    setDeleting(null);
                    showToast('حُذف السؤال');
                  }}
                >
                  حذف
                </button>
                <button type="button" className={x.btn} onClick={() => setDeleting(null)}>
                  إلغاء
                </button>
              </div>
            </Dialog>
          )}
          </div>
          <div className={x.sheetHost}>
          {sheet === 'profile' && (
            <Sheet title="تعديل البطاقة" onClose={() => setSheet(null)}>
              <ProfileForm
                value={profile}
                onSave={(p) => {
                  setProfile(p);
                  setSheet(null);
                  showToast('حُفظت بطاقتك');
                }}
              />
            </Sheet>
          )}
          {sheet === 'manual' && (
            <Sheet title="إضافة شخص" onClose={() => setSheet(null)}>
              <ContactForm
                onSave={(person) => {
                  setContacts((list) => [person, ...list]);
                  setUndo(null);
                  setSheet(null);
                  showToast(`أضيف ${person.name} إلى معارفك`);
                }}
              />
            </Sheet>
          )}
          {sheet === 'exchange' && (
            <Sheet title="تبادل البطاقات" onClose={() => setSheet(null)}>
              <ExchangeForm
                contacts={contacts}
                onAdd={(a) => {
                  setContacts((list) => [{ code: a.code, note: '' }, ...list]);
                  setUndo(null);
                  showToast(`حُفظت بطاقة ${a.name}`);
                }}
              />
            </Sheet>
          )}
          </div>
          <div className={x.toastHost}>
            <Toast toast={toast} />
          </div>
        </>
      }
    >
      {screen}
    </PhoneStage>
  );
}
