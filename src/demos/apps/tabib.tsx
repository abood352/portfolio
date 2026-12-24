import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-naskh-arabic/400.css';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './tabib.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['home', 'doctor', 'room', 'call', 'visits', 'file'] as const;
type Page = (typeof PAGES)[number];
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

/* ───────── fictional data ───────── */
type SpecId = 'family' | 'derm' | 'peds' | 'mind' | 'ent' | 'nutri';
interface Spec {
  id: SpecId;
  name: string;
  hint: string;
  meds: { name: string; how: string }[];
  advice: string;
  tasks: string[];
}

const SPECS: Spec[] = [
  { id: 'family', name: 'طب الأسرة', hint: 'إرهاق، صداع، متابعة عامة', meds: [{ name: 'فيتامين د3 1000 وحدة، 30 حبة', how: 'حبة واحدة بعد الفطور، يومياً، 30 يوماً' }, { name: 'محلول إرواء فموي، 10 أكياس', how: 'كيس في 200 مل ماء عند الحاجة' }], advice: 'نوم منتظم وشرب ماء كاف خلال اليوم.', tasks: ['تسجيل ساعات النوم لمدة أسبوع', 'إجراء تحاليل الفحص العام', 'المشي 20 دقيقة يومياً'] },
  { id: 'derm', name: 'الجلدية', hint: 'جفاف، حساسية، حبوب', meds: [{ name: 'كريم يوريا 10%، 100 غ', how: 'طبقة رقيقة على المكان، مرتين يومياً، 14 يوماً' }, { name: 'غسول خال من الصابون، 250 مل', how: 'مرة يومياً بماء فاتر' }], advice: 'تجنب الماء الساخن وفرك الجلد.', tasks: ['تصوير المنطقة كل ثلاثة أيام', 'استخدام واقي الشمس', 'إيقاف أي مستحضر جديد'] },
  { id: 'peds', name: 'الأطفال', hint: 'نمو، تغذية، زكام', meds: [{ name: 'محلول ملحي 0.9% بخاخ أنفي، عبوة 1', how: 'بخة في كل فتحة، مرتين يومياً، 5 أيام' }], advice: 'سوائل بكميات صغيرة ومتكررة.', tasks: ['قياس الحرارة صباحاً ومساءً', 'تدوين الوجبات ليومين'] },
  { id: 'mind', name: 'الصحة النفسية', hint: 'قلق، ضغط العمل، الأرق', meds: [], advice: 'تمرين تنفس هادئ عشر دقائق قبل النوم.', tasks: ['تدوين المزاج يومياً', 'تقليل المنبهات بعد العصر', 'موعد جلسة متابعة'] },
  { id: 'ent', name: 'الأنف والأذن', hint: 'احتقان، طنين، التهاب الحلق', meds: [{ name: 'غرغرة كلورهيكسيدين 0.12%، 200 مل', how: '15 مل غرغرة، مرتين يومياً، 5 أيام' }, { name: 'محلول ملحي 0.9% بخاخ أنفي، عبوة 1', how: 'بخة في كل فتحة عند الاحتقان، 5 أيام' }], advice: 'راحة للصوت وتجنب المشروبات شديدة البرودة.', tasks: ['متابعة الأعراض بعد 3 أيام', 'ترطيب هواء الغرفة'] },
  { id: 'nutri', name: 'التغذية', hint: 'الوزن، خطة الأكل', meds: [], advice: 'طبق متوازن نصفه خضار، ووجبات في مواعيد ثابتة.', tasks: ['تسجيل الوجبات لمدة أسبوع', 'وزن صباحي مرة كل أسبوع'] },
];

type Head = 'ghutra' | 'hijab' | 'hair';
interface Doc {
  id: string;
  name: string;
  spec: SpecId;
  title: string;
  city: string;
  years: number;
  rating: string;
  reviews: number;
  /** first bookable day offset and the doctor's daily slots */
  from: number;
  slots: number[];
  fee: number;
  online: boolean;
  queue: number;
  head: Head;
  skin: string;
  bg: string;
  about: string;
  langs: string;
}

const DOCS: Doc[] = [
  { id: 'd1', name: 'د. ريم القحطاني', spec: 'family', title: 'استشارية طب أسرة', city: 'الرياض', years: 12, rating: '4.8', reviews: 312, from: 0, slots: [620, 700, 1115, 1215], fee: 115, online: true, queue: 3, head: 'hijab', skin: '#e0ac85', bg: '#dfe3e6', about: 'البورد السعودي لطب الأسرة. متابعة سكري وضغط.', langs: 'العربية، الإنجليزية' },
  { id: 'd2', name: 'د. عبدالرحمن بن محمد آل الشيخ', spec: 'family', title: 'طبيب أسرة', city: 'الدمام', years: 7, rating: '4.2', reviews: 86, from: 1, slots: [975, 1110, 1265], fee: 92, online: false, queue: 2, head: 'ghutra', skin: '#c99168', bg: '#e6e2da', about: 'البورد العربي لطب الأسرة. فحص دوري وإقلاع عن التدخين.', langs: 'العربية' },
  { id: 'd3', name: 'د. نوف العتيبي', spec: 'derm', title: 'أخصائية جلدية', city: 'جدة', years: 9, rating: '4.6', reviews: 204, from: 0, slots: [700, 1025, 1215, 1300], fee: 138, online: true, queue: 2, head: 'hijab', skin: '#eabd96', bg: '#e8e0dc', about: 'ماجستير أمراض جلدية. إكزيما وحب شباب وحساسية.', langs: 'العربية، الإنجليزية' },
  { id: 'd4', name: 'د. سلطان الحربي', spec: 'peds', title: 'استشاري أطفال', city: 'المدينة المنورة', years: 15, rating: '4.9', reviews: 441, from: 0, slots: [665, 1050, 1235], fee: 138, online: true, queue: 4, head: 'ghutra', skin: '#d29a72', bg: '#dde2e8', about: 'البورد السعودي لطب الأطفال. نمو وتغذية وأمراض تنفسية.', langs: 'العربية، الإنجليزية' },
  { id: 'd5', name: 'د. لمى الشهري', spec: 'mind', title: 'أخصائية نفسية', city: 'أبها', years: 8, rating: '4.4', reviews: 127, from: 3, slots: [975, 1020, 1145], fee: 172.5, online: false, queue: 1, head: 'hijab', skin: '#dca27d', bg: '#e3e3e3', about: 'ماجستير علم نفس إكلينيكي. قلق وأرق وضغط العمل.', langs: 'العربية' },
  { id: 'd6', name: 'د. ماجد الزهراني', spec: 'ent', title: 'أخصائي أنف وأذن', city: 'الطائف', years: 11, rating: '4.3', reviews: 93, from: 2, slots: [620, 975, 1185], fee: 126.5, online: true, queue: 2, head: 'hair', skin: '#c68b63', bg: '#e9e4d6', about: 'البورد السعودي للأنف والأذن والحنجرة. حساسية وجيوب أنفية.', langs: 'العربية، الإنجليزية' },
  { id: 'd7', name: 'د. هيا السبيعي', spec: 'nutri', title: 'أخصائية تغذية', city: 'بريدة', years: 6, rating: '', reviews: 0, from: 1, slots: [575, 780, 1145], fee: 80.5, online: true, queue: 1, head: 'hijab', skin: '#e6b48e', bg: '#dfe4dc', about: 'أخصائية تغذية علاجية مسجلة. سكري وإدارة الوزن.', langs: 'العربية' },
];

const docById = (id: string) => DOCS.find((d) => d.id === id);
/** Picks the masculine or feminine wording for a doctor (the women in the sample wear a hijab). */
const byDoc = (d: Doc, male: string, female: string) => (d.head === 'hijab' ? female : male);
const specById = (id: string) => SPECS.find((p) => p.id === id);

interface Msg {
  id: string;
  from: 'me' | 'doc';
  text: string;
}
interface Appt {
  id: string;
  doc: string;
  date: string;
  time: number;
  reason: string;
  status: 'waiting' | 'upcoming' | 'done' | 'cancelled';
  queue: number;
  started?: number;
  seconds: number;
  fee: number;
  done: number[];
  chat: Msg[];
  /** doctor messages already read */
  read: number;
  who: 'self' | 'child';
  /** id of the visit this free follow-up belongs to */
  followOf?: string;
}
interface Patient {
  name: string;
  age: string;
  mobile: string;
  allergies: string;
  meds: string;
  childName: string;
  childAge: string;
}

const PATIENT: Patient = { name: 'سارة المطيري', age: '34', mobile: '0551234567', allergies: 'البنسلين', meds: 'لا يوجد', childName: 'يزن', childAge: '6' };
const SEED_IDS = ['TB-26-10617', 'TB-26-10655', 'TB-26-10482', 'TB-26-10391', 'TB-26-10307', 'TB-26-10154'];
// earlier links keep opening the matching sample record
const ALIAS: Record<string, string> = { 'tb-204': 'TB-26-10617', 'tb-188': 'TB-26-10482' };

const seed = (): Appt[] => {
  const make = (id: string, docId: string, days: number, time: number, reason: string, status: Appt['status'], fee: number, more: Partial<Appt> = {}): Appt => ({
    id, doc: docId, date: addDays(today(), days), time, reason, status, fee, queue: status === 'upcoming' ? 2 : 0, seconds: 0, done: [], chat: [], read: 0, who: 'self', ...more,
  });
  return [
    make('TB-26-10617', 'd4', 2, 17 * 60 + 30, 'متابعة زكام الطفل', 'upcoming', 138, { who: 'child' }),
    make('TB-26-10655', 'd1', 9, 10 * 60, '', 'upcoming', 115),
    make('TB-26-10482', 'd3', -4, 20 * 60, 'جفاف في اليدين', 'done', 138, { seconds: 642, done: [0], read: 1, chat: [{ id: 'm1', from: 'doc', text: 'المطلوب منك مكتوب في ملخص الزيارة.' }] }),
    make('TB-26-10391', 'd5', -27, 19 * 60, 'صعوبة في النوم منذ ثلاثة أسابيع مع تفكير مستمر في العمل، وصداع خفيف عند الاستيقاظ وتركيز أقل خلال النهار', 'done', 172.5, { seconds: 1265 }),
    make('TB-26-10307', 'd6', -58, 16 * 60, 'احتقان متكرر', 'cancelled', 126.5),
    make('TB-26-10154', 'd1', -109, 11 * 60 + 30, 'مراجعة نتائج تحليل فيتامين د', 'done', 0, { seconds: 418, done: [0, 1], followOf: 'TB-26-10098' }),
  ];
};

const CAPTIONS = [
  'السلام عليكم، أسمعك وأراك بوضوح.',
  'حدثني متى بدأت الأعراض؟',
  'هل تزداد في وقت معين من اليوم؟',
  'هل جربت أي شيء قبل هذه المكالمة؟',
  'سأكتب لك الوصفة والمطلوب منك.',
  'إذا ساءت الأعراض فراجع أقرب منشأة صحية.',
];
const REPLIES = ['تمام، من متى؟', 'أرسل صورة للمكان لو أمكن', 'سجلت الملاحظة في ملفك.', 'اكتب أي سؤال آخر.'];

const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const fee = (n: number) => (n === 0 ? 'متابعة مجانية' : money(n));
const reasonOf = (a: Appt) => a.reason || 'لم يُكتب السبب';
const isOpen = (a: Appt) => a.status === 'waiting' || a.status === 'upcoming';
const patientName = (p: Patient, who: Appt['who']) => (who === 'child' ? p.childName : p.name);
const minutes = (n: number) => arCount(n, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة');
const norm = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();

/** Stable queue number for a visit, between 14 and 33. */
const turnOf = (id: string) => 14 + ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) % 20);

/** Local calendar date (the UTC date is still yesterday just after midnight in Riyadh). */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const nowMinutes = () => new Date().getHours() * 60 + new Date().getMinutes();
const dayLabel = (days: number) => (days === 0 ? 'اليوم' : days === 1 ? 'غداً' : gDate(addDays(today(), days), { weekday: 'short', day: 'numeric' }));
const slotFree = (appts: Appt[], date: string, time: number) =>
  !(date === today() && time <= nowMinutes()) && !appts.some((a) => isOpen(a) && a.date === date && a.time === time);
function nextSlot(d: Doc, appts: Appt[]) {
  for (let day = d.from; day < 14; day++) {
    const time = d.slots.find((n) => slotFree(appts, addDays(today(), day), n));
    if (time !== undefined) return `${dayLabel(day)} ${timeLabel(time)}`;
  }
  return '';
}

function downloadIcs(a: Appt, d: Doc) {
  const stamp = (date: string, mins: number) => `${date.replace(/-/g, '')}T${String(Math.floor(mins / 60)).padStart(2, '0')}${String(mins % 60).padStart(2, '0')}00`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tabib//ar', 'BEGIN:VEVENT', `UID:${a.id}@tabib`, `DTSTAMP:${stamp(today(), nowMinutes())}`, `DTSTART:${stamp(a.date, a.time)}`, `DTEND:${stamp(a.date, a.time + 20)}`, `SUMMARY:استشارة مع ${d.name}`, `DESCRIPTION:رقم الموعد ${a.id}`, 'END:VEVENT', 'END:VCALENDAR'];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${a.id}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────── drawings ───────── */
function Face({ doc, size = 56 }: { doc: Doc; size?: number }) {
  return (
    <svg className={x.face} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill={doc.bg} />
      {doc.head === 'hijab' && <path d="M50 12C28 12 24 34 24 50c0 18-6 28-10 34h72c-4-6-10-16-10-34 0-16-4-38-26-38Z" fill="#35505c" />}
      <path d="M14 100c3-22 17-28 36-28s33 6 36 28Z" fill="#fff" />
      <path d="M42 72l8 20 8-20Z" fill="#2b3136" />
      <ellipse cx="50" cy="46" rx="18" ry="22" fill={doc.skin} />
      {doc.head === 'hair' && <path d="M31 46c-3-20 8-28 19-28s23 6 19 28c-2-10-5-14-8-15-8 5-19 6-27 4-2 3-3 6-3 11Z" fill="#2b211d" />}
      {doc.head === 'ghutra' && (
        <>
          <path d="M50 14c-22 0-26 18-27 30l-6 34 17-6V40c5-7 27-7 32 0v32l17 6-6-34c-1-12-5-30-27-30Z" fill="#fbfbf8" stroke="#cdd6d4" />
          <path d="M31 27c11-6 27-6 38 0" stroke="#1c2524" strokeWidth="4" fill="none" />
        </>
      )}
      {doc.head !== 'hijab' && <path d="M36 56c3 13 9 15 14 15s11-2 14-15c-5 5-8 3-14 3s-9 2-14-3Z" fill="#2b211d" opacity=".85" />}
      <circle cx="43" cy="45" r="2.2" fill="#22302f" />
      <circle cx="57" cy="45" r="2.2" fill="#22302f" />
      <path d="M44 61q6 4 12 0" stroke="#7a3d33" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function Glyph({ d, off }: { d: string; off?: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={off ? `${d}M3 3l18 18` : d} />
    </svg>
  );
}
const CAM = 'M3 7h12v10H3zM15 11l6-4v10l-6-4';
const MIC = 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3';

/* ───────── shared pieces ───────── */
function Head({ title, back, nav }: { title: string; back?: [Page, string?]; nav: Nav }) {
  return (
    <header className={x.head}>
      {back && (
        <Link className={x.back} to={nav.href(back[0], back[1])} go={() => nav.go(back[0], back[1])}>
          <Icon name="arrowR" />
          <span className={x.sr}>رجوع</span>
        </Link>
      )}
      <h1>{title}</h1>
    </header>
  );
}

function Missing({ nav }: { nav: Nav }) {
  return (
    <div className={x.page}>
      <Head title="غير موجود" nav={nav} />
      <Blank
        title="لم نعثر على ما تبحث عنه"
        hint="ربما أعيدت البيانات أو تغير الرابط."
        action={
          <Link className={x.btnPrimary} to={nav.href('home')} go={() => nav.go('home')}>
            ارجع للرئيسية
          </Link>
        }
      />
    </div>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/** Date-led timeline row for one visit. */
function ApptRow({ a, nav }: { a: Appt; nav: Nav }) {
  const doc = docById(a.doc);
  if (!doc) return null;
  const target: Page = a.status === 'done' || a.status === 'cancelled' ? 'visits' : 'room';
  const state = { waiting: 'في الانتظار', upcoming: 'قادم', done: 'مكتملة', cancelled: 'ملغاة' }[a.status];
  return (
    <Link className={x.row} to={nav.href(target, a.id)} go={() => nav.go(target, a.id)}>
      <span className={x.date}>
        <b>{gDate(a.date, { day: 'numeric' })}</b>
        <span>{gDate(a.date, { month: 'long' })}</span>
      </span>
      <span className={x.rowBody}>
        <strong>{doc.name}</strong>
        <span>{reasonOf(a)}</span>
        <span className={x.muted}>
          {gDate(a.date, { weekday: 'long' })}، {timeLabel(a.time)}
        </span>
      </span>
      <span className={`${x.state} ${x[a.status]}`}>{state}</span>
    </Link>
  );
}

/* ───────── home: specialties and doctors ───────── */
function Home({ spec, appts, nav }: { spec: string; appts: Appt[]; nav: Nav }) {
  const [q, setQ] = useState('');
  const [onlyOnline, setOnlyOnline] = useState(spec === 'online');
  const current = specById(spec);
  if (spec && spec !== 'all' && spec !== 'online' && !current) return <Missing nav={nav} />;
  const term = norm(q);
  const listing = !!spec || !!term;
  const list = DOCS.filter((d) => (!current || d.spec === current.id) && (!onlyOnline || d.online) && (!term || norm(`${d.name} ${d.title} ${d.city} ${specById(d.spec)?.name}`).includes(term)));
  const next = appts.find((a) => a.status === 'waiting') ?? appts.filter((a) => a.status === 'upcoming').sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <div className={x.page}>
      <Head title={current ? current.name : spec === 'all' ? 'كل الأطباء' : spec === 'online' ? 'المتصلون الآن' : 'حجز استشارة'} back={spec ? ['home'] : undefined} nav={nav} />
      <label className={x.search}>
        <Icon name="search" size={18} />
        <span className={x.sr}>ابحث عن طبيب أو مدينة</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الطبيب أو المدينة" />
        {q && (
          <button type="button" aria-label="مسح البحث" onClick={() => setQ('')}>
            <Icon name="x" size={16} />
          </button>
        )}
      </label>

      {!listing && (
        <>
          {next && (
            <section>
              <h2 className={x.h2}>{next.status === 'waiting' ? 'دورك محفوظ' : 'موعدك القادم'}</h2>
              <div className={x.list}>
                <ApptRow a={next} nav={nav} />
              </div>
            </section>
          )}
          <section>
            <h2 className={x.h2}>التخصصات</h2>
            <ul className={x.list}>
              {SPECS.map((p) => {
                const connected = DOCS.filter((d) => d.spec === p.id && d.online).length;
                return (
                  <li key={p.id}>
                    <Link to={nav.href('home', p.id)} go={() => nav.go('home', p.id)} className={x.row}>
                      <span className={x.rowBody}>
                        <strong>{p.name}</strong>
                        <span className={x.muted}>{p.hint}</span>
                      </span>
                      <span className={connected ? x.on : x.off}>{connected ? arCount(connected, 'طبيب متصل', 'طبيبان متصلان', 'أطباء متصلين', 'طبيباً متصلاً') : 'بموعد فقط'}</span>
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link to={nav.href('home', 'all')} go={() => nav.go('home', 'all')} className={x.row}>
                  <span className={x.rowBody}>
                    <strong>كل الأطباء</strong>
                  </span>
                  <Icon name="chevL" size={18} />
                </Link>
              </li>
            </ul>
          </section>
        </>
      )}

      {listing && (
        <>
          <label className={x.check}>
            <input type="checkbox" checked={onlyOnline} onChange={(e) => setOnlyOnline(e.target.checked)} />
            <span>المتصلون الآن فقط</span>
          </label>
          {list.length === 0 ? (
            <Blank
              title="لا يوجد طبيب مطابق"
              hint="جرّب اسماً آخر أو ألغِ التصفية."
              action={
                <button
                  type="button"
                  className={x.btn}
                  onClick={() => {
                    setQ('');
                    setOnlyOnline(false);
                  }}
                >
                  امسح البحث
                </button>
              }
            />
          ) : (
            <ul className={x.list}>
              {list.map((d) => (
                <li key={d.id}>
                  <Link className={`${x.row} ${x.docRow}`} to={nav.href('doctor', d.id)} go={() => nav.go('doctor', d.id)}>
                    <Face doc={d} size={48} />
                    <span className={x.rowBody}>
                      <strong>{d.name}</strong>
                      <span className={x.muted}>
                        {d.title}، {d.city}
                      </span>
                      <span className={x.muted}>{d.reviews ? <bdi className={x.num}>{`${d.rating} (${d.reviews})`}</bdi> : 'لا تقييمات بعد'}</span>
                      <span className={d.online ? x.on : x.off}>{d.online ? byDoc(d, 'متصل الآن', 'متصلة الآن') : 'بموعد فقط'}</span>
                      <span className={x.nextSlot}>أقرب موعد: {nextSlot(d, appts)}</span>
                    </span>
                    <b className={x.price}>{money(d.fee)}</b>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/* ───────── booking sheet ───────── */
function BookSheet({ doc, mode, appts, patient, onClose, onBook }: { doc: Doc; mode: 'now' | 'later'; appts: Appt[]; patient: Patient; onClose: () => void; onBook: (date: string, time: number, reason: string, who: Appt['who']) => void }) {
  const [who, setWho] = useState<Appt['who']>(doc.spec === 'peds' && patient.childName ? 'child' : 'self');
  const [reason, setReason] = useState('');
  const [day, setDay] = useState(doc.from);
  const [slot, setSlot] = useState<number | null>(null);
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errReason = reason.trim().length < 5 ? 'اكتب سبب الاستشارة في 5 أحرف على الأقل.' : '';
  const free = (t: number) => day >= doc.from && slotFree(appts, addDays(today(), day), t);
  const errSlot = mode === 'later' && (slot === null || !free(slot)) ? 'اختر وقتاً للموعد.' : '';
  const errAgree = !agree ? 'يلزم تأكيد أن الحالة ليست طارئة.' : '';

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (errReason || errSlot || errAgree) return;
    run(() => onBook(mode === 'now' ? today() : addDays(today(), day), mode === 'now' ? nowMinutes() : (slot ?? doc.slots[0]), reason.trim(), who));
  }

  return (
    <Sheet title={mode === 'now' ? 'استشارة فورية' : 'حجز موعد'} onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <div className={x.choice} role="group" aria-label="المريض">
          <button type="button" aria-pressed={who === 'self'} onClick={() => setWho('self')}>
            أنا
          </button>
          {patient.childName && (
            <button type="button" aria-pressed={who === 'child'} onClick={() => setWho('child')}>
              طفلي
            </button>
          )}
        </div>
        <p className={x.patient}>المريض: {patientName(patient, who)}</p>
        <label className={x.field}>
          <span>ما سبب الاستشارة؟</span>
          <textarea className={x.input} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={tried && !!errReason} />
          {tried && errReason && <em className={x.err}>{errReason}</em>}
        </label>
        {mode === 'later' && (
          <>
            <div className={x.days} role="group" aria-label="اليوم">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                <button key={n} type="button" aria-pressed={day === n} disabled={n < doc.from} onClick={() => setDay(n)}>
                  {dayLabel(n)}
                </button>
              ))}
            </div>
            <div className={x.times} role="group" aria-label="الوقت">
              {doc.slots.map((t) => (
                <button key={t} type="button" aria-pressed={slot === t && free(t)} disabled={!free(t)} onClick={() => setSlot(t)}>
                  {timeLabel(t)}
                </button>
              ))}
            </div>
            {tried && errSlot && <em className={x.err}>{errSlot}</em>}
          </>
        )}
        <label className={x.check}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>حالتي ليست طارئة</span>
        </label>
        {tried && errAgree && <em className={x.err}>{errAgree}</em>}
        <p className={x.total}>
          <span>الرسوم شاملة الضريبة 15%</span>
          <b>{money(doc.fee)}</b>
        </p>
        <button type="submit" className={`${x.btnPrimary} ${x.big}`} disabled={pending}>
          {pending ? 'جارٍ الحجز' : mode === 'now' ? 'ادخل غرفة الانتظار' : 'احجز الموعد'}
        </button>
      </form>
    </Sheet>
  );
}

/* ───────── doctor profile ───────── */
function Profile({ doc, nav, onPick }: { doc: Doc; nav: Nav; onPick: (mode: 'now' | 'later') => void }) {
  return (
    <div className={x.page}>
      <Head title={byDoc(doc, 'ملف الطبيب', 'ملف الطبيبة')} back={['home', doc.spec]} nav={nav} />
      <div className={x.profile}>
        <Face doc={doc} size={72} />
        <div>
          <h2>{doc.name}</h2>
          <p className={x.muted}>{doc.title}</p>
        </div>
      </div>
      <dl className={x.facts}>
        <div>
          <dt>الحالة</dt>
          <dd className={doc.online ? x.on : x.off}>{doc.online ? byDoc(doc, 'متصل الآن', 'متصلة الآن') : byDoc(doc, 'غير متصل حالياً', 'غير متصلة حالياً')}</dd>
        </div>
        <div>
          <dt>الخبرة</dt>
          <dd>{arCount(doc.years, 'سنة', 'سنتان', 'سنوات', 'سنة')}</dd>
        </div>
        <div>
          <dt>التقييم</dt>
          <dd>{doc.reviews ? <bdi className={x.num}>{`${doc.rating} (${doc.reviews})`}</bdi> : 'لا تقييمات بعد'}</dd>
        </div>
        <div>
          <dt>المدينة</dt>
          <dd>{doc.city}</dd>
        </div>
        <div>
          <dt>اللغات</dt>
          <dd>{doc.langs}</dd>
        </div>
      </dl>
      <p>{doc.about}</p>
      <div className={x.actions}>
        <button type="button" className={`${x.btnPrimary} ${x.big}`} disabled={!doc.online} onClick={() => onPick('now')}>
          ابدأ الآن، {money(doc.fee)} شامل الضريبة
        </button>
        {!doc.online && <p className={x.muted}>الاستشارة الفورية متاحة عندما {byDoc(doc, 'يتصل الطبيب', 'تتصل الطبيبة')}.</p>}
        <button type="button" className={`${x.btn} ${x.big}`} onClick={() => onPick('later')}>
          احجز موعداً
        </button>
      </div>
    </div>
  );
}

/* ───────── waiting room ───────── */
function Room({ a, doc, patient, nav, patch, onCancel }: { a: Appt; doc: Doc; patient: Patient; nav: Nav; patch: (p: Partial<Appt>) => void; onCancel: () => void }) {
  const [mic, setMic] = useState(false);
  const [cam, setCam] = useState(false);
  const [paused, setPaused] = useState(false);
  const waiting = a.status === 'waiting';

  useEffect(() => {
    if (!waiting || paused || a.queue <= 0) return;
    const t = setTimeout(() => patch({ queue: a.queue - 1 }), 4000);
    return () => clearTimeout(t);
  }, [waiting, paused, a.queue, patch]);

  if (a.status === 'done' || a.status === 'cancelled') return <Missing nav={nav} />;
  const ready = waiting && a.queue === 0;
  const turn = turnOf(a.id);
  const serving = turn - a.queue;
  return (
    <div className={x.page}>
      <Head title={waiting ? 'غرفة الانتظار' : 'تفاصيل الموعد'} back={['home']} nav={nav} />
      <section className={x.slip} aria-live="polite">
        <strong>{doc.name}</strong>
        <span className={x.muted}>{doc.title}</span>
        <div className={x.tear} />
        {waiting ? (
          <>
            <p>{ready ? 'حان دورك' : 'رقمك'}</p>
            <b className={x.turn}>{turn}</b>
            <p className={x.muted}>{ready ? byDoc(doc, 'الطبيب جاهز لاستقبالك', 'الطبيبة جاهزة لاستقبالك') : `التقدير: ${minutes(a.queue * 2)}`}</p>
          </>
        ) : (
          <>
            <p>موعدك</p>
            <h2>{gDate(a.date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <p>{timeLabel(a.time)}</p>
          </>
        )}
        <p className={x.muted}>
          المريض: {patientName(patient, a.who)}، <bdi>{a.id}</bdi>، {fee(a.fee)}
        </p>
        <p className={x.muted}>{reasonOf(a)}</p>
      </section>

      {waiting && !ready && (
        <section>
          <ol className={x.queueRows}>
            <li>
              <span>{byDoc(doc, 'عند الطبيب الآن', 'عند الطبيبة الآن')}</span>
              <b>{serving}</b>
            </li>
            {Array.from({ length: a.queue - 1 }, (_, i) => serving + i + 1).map((n) => (
              <li key={n}>
                <span>قبلك</span>
                <b>{n}</b>
              </li>
            ))}
            <li className={x.mine}>
              <span>أنت</span>
              <b>{turn}</b>
            </li>
          </ol>
          <button type="button" className={x.btn} aria-pressed={paused} onClick={() => setPaused((v) => !v)}>
            {paused ? 'استئناف التحديث' : 'إيقاف التحديث'}
          </button>
        </section>
      )}

      {!waiting && (
        <div className={x.actions}>
          <button type="button" className={`${x.btnPrimary} ${x.big}`} onClick={() => patch({ status: 'waiting', queue: Math.max(1, doc.queue) })}>
            دخول غرفة الانتظار
          </button>
          <button type="button" className={`${x.btn} ${x.big}`} onClick={() => downloadIcs(a, doc)}>
            إضافة للتقويم
          </button>
        </div>
      )}

      <section>
        <h2 className={x.h2}>فحص الصوت والصورة</h2>
        <div className={x.tests}>
          <button type="button" aria-pressed={mic} onClick={() => setMic((v) => !v)}>
            <span>الميكروفون</span>
            <span>{mic ? 'جاهز' : 'لم يُفحص'}</span>
          </button>
          <button type="button" aria-pressed={cam} onClick={() => setCam((v) => !v)}>
            <span>الكاميرا</span>
            <span>{cam ? 'جاهزة' : 'لم تُفحص'}</span>
          </button>
        </div>
        <p className={x.muted}>علّم على ما تأكدت منه قبل دورك.</p>
      </section>

      <div className={x.actions}>
        {waiting && (
          <button
            type="button"
            className={`${x.btnPrimary} ${x.big}`}
            disabled={!ready}
            onClick={() => {
              if (!a.started) patch({ started: Date.now() });
              nav.go('call', a.id);
            }}
          >
            {ready ? 'ادخل المكالمة' : 'بانتظار دورك'}
          </button>
        )}
        <button type="button" className={`${x.btnDanger} ${x.big}`} onClick={onCancel}>
          ألغِ الموعد
        </button>
      </div>
    </div>
  );
}

/* ───────── call screen ───────── */
function Call({ a, doc, onChat, onEnd, unread }: { a: Appt; doc: Doc; onChat: () => void; onEnd: (sec: number) => void; unread: number }) {
  const [now, setNow] = useState(() => Date.now());
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [captions, setCaptions] = useState(true);
  const [pipEnd, setPipEnd] = useState(true);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const total = Math.max(0, Math.floor((now - (a.started ?? now)) / 1000));
  const connecting = total < 3;
  const elapsed = Math.max(0, total - 3);
  const caption = CAPTIONS[Math.floor(elapsed / 6) % CAPTIONS.length];
  const speaking = !connecting && elapsed % 6 < 4;

  return (
    <div className={x.call}>
      <header className={x.callTop}>
        <h1>{doc.name}</h1>
        <p role="status">
          {connecting ? (
            'جارٍ الاتصال'
          ) : (
            <>
              متصل <span className={x.num}>{clock(elapsed)}</span>
            </>
          )}
        </p>
      </header>

      <div className={x.remote}>
        <div className={`${x.portrait} ${speaking ? x.speaking : ''}`}>
          <Face doc={doc} size={184} />
        </div>
        {captions && <p className={x.caption}>{connecting ? byDoc(doc, 'لحظات ويظهر الطبيب', 'لحظات وتظهر الطبيبة') : caption}</p>}
      </div>

      <button type="button" className={`${x.pip} ${pipEnd ? x.pipEnd : x.pipStart}`} onClick={() => setPipEnd((v) => !v)} aria-label="نقل نافذة صورتك إلى الجهة الأخرى">
        {cam ? (
          <svg viewBox="0 0 90 116" width="90" height="116" aria-hidden="true">
            <rect width="90" height="116" fill="#d9c7a8" />
            <path d="M6 116c3-28 18-36 39-36s36 8 39 36Z" fill="#3c6e8f" />
            <ellipse cx="45" cy="53" rx="20" ry="25" fill="#d6a078" />
            <path d="M23 52c-4-26 10-32 22-32s26 6 22 32c-4-14-9-17-12-18-8 5-20 6-28 4Z" fill="#33241c" />
            <path d="M38 66q7 5 14 0" stroke="#7a3d33" strokeWidth="2" fill="none" />
            <path d="M36 52h3M51 52h3" stroke="#22302f" strokeWidth="3" strokeLinecap="round" />
          </svg>
        ) : (
          <span className={x.camOff}>
            <Glyph d={CAM} off />
            الكاميرا مغلقة
          </span>
        )}
        {!mic && (
          <span className={x.muteTag}>
            <Glyph d={MIC} off />
          </span>
        )}
      </button>

      <div className={x.controls} role="group" aria-label="أدوات المكالمة">
        <button type="button" aria-pressed={!mic} onClick={() => setMic((v) => !v)}>
          <span>
            <Glyph d={MIC} off={!mic} />
          </span>
          {mic ? 'كتم' : 'مكتوم'}
        </button>
        <button type="button" aria-pressed={!cam} onClick={() => setCam((v) => !v)}>
          <span>
            <Glyph d={CAM} off={!cam} />
          </span>
          {cam ? 'الكاميرا' : 'متوقفة'}
        </button>
        <button type="button" onClick={onChat}>
          <span>
            <Icon name="message" size={24} />
            {unread > 0 && <em>{unread}</em>}
          </span>
          المحادثة
        </button>
        <button type="button" aria-pressed={captions} onClick={() => setCaptions((v) => !v)}>
          <span>
            <Icon name={captions ? 'doc' : 'x'} size={24} />
          </span>
          {captions ? 'الترجمة' : 'بلا ترجمة'}
        </button>
        <button type="button" className={x.end} onClick={() => onEnd(elapsed)}>
          <span>
            <Icon name="phone" size={26} />
          </span>
          إنهاء
        </button>
      </div>
    </div>
  );
}

/* ───────── chat ───────── */
function Chat({ msgs, doc, typing, onSend }: { msgs: Msg[]; doc: Doc; typing: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value || typing) return;
    onSend(value);
    setText('');
  }
  return (
    <div className={x.chat}>
      {msgs.length === 0 && <p className={x.muted}>لا رسائل بعد. اكتب ما تريد أن {byDoc(doc, 'يقرأه', 'تقرأه')} {doc.name}.</p>}
      <ul aria-live="polite">
        {msgs.map((m) => (
          <li key={m.id} className={m.from === 'me' ? x.me : x.them}>
            <span className={x.sr}>{m.from === 'me' ? 'أنت' : doc.name}: </span>
            {m.text}
          </li>
        ))}
        {typing && <li className={x.them}>{byDoc(doc, 'يكتب الآن', 'تكتب الآن')}</li>}
      </ul>
      <form onSubmit={submit}>
        <label className={x.grow}>
          <span className={x.sr}>رسالتك</span>
          <input className={x.input} value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب رسالتك" />
        </label>
        <button type="submit" className={`${x.btnPrimary} ${x.send}`} disabled={!text.trim() || typing} aria-label="إرسال">
          <Icon name="send" size={18} />
        </button>
      </form>
    </div>
  );
}

/* ───────── visit summary and history ───────── */
function Summary({ a, doc, patient, followUp, nav, patch, onFollow, onChat, show }: { a: Appt; doc: Doc; patient: Patient; followUp?: Appt; nav: Nav; patch: (p: Partial<Appt>) => void; onFollow: () => void; onChat: () => void; show: (text: string, tone?: 'ok' | 'err') => void }) {
  const spec = specById(doc.spec)!;
  if (a.status === 'cancelled') {
    return (
      <div className={x.page}>
        <Head title="استشارة ملغاة" back={['visits']} nav={nav} />
        <Blank
          title="أُلغيت هذه الاستشارة"
          hint={`${a.id}، ${gDate(a.date)}. لم تُحتسب رسوم.`}
          action={
            <Link className={x.btnPrimary} to={nav.href('doctor', doc.id)} go={() => nav.go('doctor', doc.id)}>
              احجز من جديد
            </Link>
          }
        />
      </div>
    );
  }
  const name = patientName(patient, a.who);
  const age = a.who === 'child' ? patient.childAge : patient.age;

  function copy() {
    const text = [
      `ملخص زيارة ${a.id}`,
      `التاريخ: ${gDate(a.date, { day: 'numeric', month: 'long', year: 'numeric' })}`,
      `${byDoc(doc, 'الطبيب', 'الطبيبة')}: ${doc.name}`,
      `المريض: ${name}`,
      `السبب: ${reasonOf(a)}`,
      'الأدوية:',
      ...(spec.meds.length ? spec.meds.map((m) => `- ${m.name}: ${m.how}`) : ['لا توجد']),
      'المطلوب منك:',
      ...spec.tasks.map((t) => `- ${t}`),
      'للاطلاع فقط، لا يصلح للصرف',
    ].join('\n');
    const fail = () => show('تعذر النسخ. اطبع الملخص بدلاً منه', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => show('نُسخ الملخص، الصقه في واتساب'), fail);
  }

  return (
    <div className={x.page}>
      <Head title="ملخص الزيارة" back={['visits']} nav={nav} />
      <article className={x.rx}>
        <header>
          <h2>وصفة إلكترونية</h2>
          <bdi className={x.num}>{a.id}</bdi>
        </header>
        <dl className={x.sheetFacts}>
          <dt>{byDoc(doc, 'الطبيب', 'الطبيبة')}</dt>
          <dd>
            {doc.name}، {doc.title}
          </dd>
          <dt>المريض</dt>
          <dd>
            {name}
            {Number(age) > 0 && `، ${arCount(Number(age), 'سنة', 'سنتان', 'سنوات', 'سنة')}`}
          </dd>
          {a.who === 'self' && patient.allergies && (
            <>
              <dt>الحساسية</dt>
              <dd>{patient.allergies}</dd>
            </>
          )}
          <dt>التاريخ</dt>
          <dd>{gDate(a.date, { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
          <dt>مدة المكالمة</dt>
          <dd>
            <bdi className={x.num}>{clock(a.seconds)}</bdi>
          </dd>
        </dl>
        <section>
          <h3>سبب الزيارة</h3>
          <p>{reasonOf(a)}</p>
        </section>
        <section>
          <h3>التوصية</h3>
          <p>{spec.advice}</p>
        </section>
        <section>
          <h3>الأدوية</h3>
          {spec.meds.length ? (
            <ul>
              {spec.meds.map((m) => (
                <li key={m.name}>
                  <strong>{m.name}</strong>
                  <span>{m.how}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>لم تُكتب أدوية في هذه الزيارة.</p>
          )}
        </section>
        <section>
          <h3>
            المطلوب منك: <bdi className={x.num}>{a.done.length}/{spec.tasks.length}</bdi>
          </h3>
          <ul className={x.tasks}>
            {spec.tasks.map((t, i) => (
              <li key={t}>
                <label className={x.check}>
                  <input type="checkbox" checked={a.done.includes(i)} onChange={(e) => patch({ done: e.target.checked ? [...a.done, i] : a.done.filter((n) => n !== i) })} />
                  <span className={a.done.includes(i) ? x.struck : ''}>{t}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3>الدفع</h3>
          <p className={x.total}>
            {a.fee > 0 ? (
              <>
                <span>المدفوع، ومنه الضريبة {money(Math.round((a.fee - a.fee / 1.15) * 100) / 100)}</span>
                <b>{money(a.fee)}</b>
              </>
            ) : (
              <b>متابعة مجانية</b>
            )}
          </p>
        </section>
        <footer>للاطلاع فقط، لا يصلح للصرف</footer>
      </article>
      <div className={x.tools}>
        <button type="button" className={x.btn} onClick={copy}>
          نسخ للواتساب
        </button>
        <button type="button" className={x.btn} onClick={() => window.print()}>
          طباعة
        </button>
      </div>
      <div className={x.actions}>
        {followUp ? (
          <Link className={`${x.btnPrimary} ${x.big}`} to={nav.href(isOpen(followUp) ? 'room' : 'visits', followUp.id)} go={() => nav.go(isOpen(followUp) ? 'room' : 'visits', followUp.id)}>
            اعرض المتابعة
          </Link>
        ) : (
          !a.followOf && (
            <button type="button" className={`${x.btnPrimary} ${x.big}`} onClick={onFollow}>
              احجز متابعة مجانية
            </button>
          )
        )}
        <button type="button" className={`${x.btn} ${x.big}`} onClick={onChat}>
          {byDoc(doc, 'راسل الطبيب', 'راسل الطبيبة')}
        </button>
      </div>
    </div>
  );
}

function Visits({ appts, nav }: { appts: Appt[]; nav: Nav }) {
  const [tab, setTab] = useState<'open' | 'past'>('open');
  const list = appts.filter((a) => (tab === 'open' ? a.status === 'waiting' || a.status === 'upcoming' : a.status === 'done' || a.status === 'cancelled')).sort((a, b) => (tab === 'open' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
  return (
    <div className={x.page}>
      <Head title="استشاراتي" nav={nav} />
      <div className={x.filterTabs} role="group" aria-label="عرض الاستشارات">
        <button type="button" aria-pressed={tab === 'open'} onClick={() => setTab('open')}>
          القادمة
        </button>
        <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>
          السابقة
        </button>
      </div>
      {list.length === 0 ? (
        <Blank
          title={tab === 'open' ? 'لا مواعيد قادمة' : 'لا زيارات سابقة'}
          hint="اختر تخصصاً واحجز موعداً."
          action={
            <Link className={x.btnPrimary} to={nav.href('home')} go={() => nav.go('home')}>
              احجز استشارة
            </Link>
          }
        />
      ) : (
        <ul className={x.list}>
          {list.map((a) => (
            <li key={a.id}>
              <ApptRow a={a} nav={nav} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── patient file ───────── */
const FIELDS: { key: keyof Patient; label: string; numeric?: boolean }[] = [
  { key: 'name', label: 'الاسم' },
  { key: 'age', label: 'العمر بالسنوات', numeric: true },
  { key: 'mobile', label: 'الجوال', numeric: true },
  { key: 'allergies', label: 'الحساسية' },
  { key: 'meds', label: 'أدوية حالية' },
  { key: 'childName', label: 'اسم الطفل (اختياري)' },
  { key: 'childAge', label: 'عمر الطفل بالسنوات', numeric: true },
];

function File({ patient, onSave, nav }: { patient: Patient; onSave: (p: Patient) => void; nav: Nav }) {
  const [draft, setDraft] = useState(patient);
  const [tried, setTried] = useState(false);
  const errors: Partial<Record<keyof Patient, string>> = {};
  if (draft.name.trim().length < 2) errors.name = 'اكتب الاسم.';
  if (!(Number(draft.age) >= 1 && Number(draft.age) <= 120)) errors.age = 'اكتب العمر بين 1 و120.';
  if (!/^05\d{8}$/.test(draft.mobile)) errors.mobile = 'اكتب 10 أرقام تبدأ بـ 05.';
  if (draft.childName.trim() && !(Number(draft.childAge) >= 1 && Number(draft.childAge) <= 17)) errors.childAge = 'اكتب عمر الطفل بين 1 و17.';

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length === 0) onSave(draft);
  }

  return (
    <div className={x.page}>
      <Head title="ملفي" nav={nav} />
      <form className={x.form} onSubmit={submit} noValidate>
        {FIELDS.map((f) => (
          <label key={f.key} className={x.field}>
            <span>{f.label}</span>
            <input className={x.input} inputMode={f.numeric ? 'numeric' : undefined} value={draft[f.key]} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} aria-invalid={tried && !!errors[f.key]} />
            {tried && errors[f.key] && <em className={x.err}>{errors[f.key]}</em>}
          </label>
        ))}
        <button type="submit" className={`${x.btnPrimary} ${x.big}`}>
          احفظ الملف
        </button>
      </form>
    </div>
  );
}

/* ───────── app ───────── */
type Overlay = { kind: 'book'; mode: 'now' | 'later' } | { kind: 'chat' } | { kind: 'cancel' } | { kind: 'end'; sec: number } | null;

export default function Tabib() {
  const { page, param, go, href } = useRoute('tabib', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [appts, setAppts] = usePersisted<Appt[]>('tabib:visits-v2', seed);
  const [patient, setPatient] = usePersisted<Patient>('tabib:file', PATIENT);
  const [typing, setTyping] = useState<string[]>([]);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, show] = useToast();

  const appt = appts.find((a) => a.id === (ALIAS[param] ?? param));
  const apptId = appt?.id;
  const doc = page === 'doctor' ? docById(param) : appt ? docById(appt.doc) : undefined;
  const inCall = page === 'call' && appt?.status === 'waiting' && !!appt.started && !!doc;

  useTitle(`${{ home: 'الرئيسية', doctor: 'ملف الطبيب', room: 'غرفة الانتظار', call: 'المكالمة', visits: 'استشاراتي', file: 'ملفي' }[page]} | طبيب`);
  useEffect(() => setOverlay(null), [page, param]);

  useStartBlank(() => {
    // seeded ids are known, so visits the visitor booked stay
    setAppts((all) => all.filter((a) => !SEED_IDS.includes(a.id)));
    setOverlay(null);
    go('home');
  });

  // stable per appointment so the queue timer is not restarted by unrelated renders
  const patch = useCallback((p: Partial<Appt>) => setAppts((all) => all.map((a) => (a.id === apptId ? { ...a, ...p } : a))), [apptId, setAppts]);
  const addMsg = (id: string, from: Msg['from'], text: string) => setAppts((all) => all.map((a) => (a.id === id ? { ...a, chat: [...a.chat, { id: uid(), from, text }] } : a)));
  // the reply timer lives here so closing the chat sheet does not drop it
  function send(a: Appt, text: string) {
    addMsg(a.id, 'me', text);
    setTyping((v) => [...v, a.id]);
    const reply = REPLIES[a.chat.filter((m) => m.from === 'doc').length % REPLIES.length];
    setTimeout(() => {
      addMsg(a.id, 'doc', reply);
      setTyping((v) => v.filter((n) => n !== a.id));
    }, 1600);
  }
  const fromDoc = appt?.chat.filter((m) => m.from === 'doc').length ?? 0;

  function create(a: Omit<Appt, 'id' | 'seconds' | 'done' | 'chat' | 'read'>) {
    const id = `TB-${today().slice(2, 4)}-${10700 + Math.floor(Math.random() * 89000)}`;
    setAppts((all) => [{ ...a, id, seconds: 0, done: [], chat: [], read: 0 }, ...all]);
    return id;
  }

  function book(mode: 'now' | 'later', d: Doc, date: string, time: number, reason: string, who: Appt['who']) {
    const id = create({ doc: d.id, date, time, reason, status: mode === 'now' ? 'waiting' : 'upcoming', queue: d.queue, fee: d.fee, who });
    setOverlay(null);
    if (mode === 'later') show('حُجز الموعد');
    go('room', id);
  }

  let body: ReactNode;
  if (page === 'home') body = <Home spec={param} appts={appts} nav={nav} />;
  else if (page === 'file')
    body = (
      <File
        patient={patient}
        nav={nav}
        onSave={(p) => {
          setPatient(p);
          show('حُفظ الملف');
        }}
      />
    );
  else if (page === 'visits' && !param) body = <Visits appts={appts} nav={nav} />;
  else if (!doc) body = <Missing nav={nav} />;
  else if (page === 'doctor') body = <Profile doc={doc} nav={nav} onPick={(mode) => setOverlay({ kind: 'book', mode })} />;
  else if (!appt) body = <Missing nav={nav} />;
  else if (page === 'room') body = <Room key={appt.id} a={appt} doc={doc} patient={patient} nav={nav} patch={patch} onCancel={() => setOverlay({ kind: 'cancel' })} />;
  else if (page === 'call') {
    body = inCall ? (
      <Call
        a={appt}
        doc={doc}
        unread={Math.max(0, fromDoc - appt.read)}
        onChat={() => {
          patch({ read: fromDoc });
          setOverlay({ kind: 'chat' });
        }}
        onEnd={(sec) => setOverlay({ kind: 'end', sec })}
      />
    ) : (
      <div className={x.page}>
        <Head title="لا توجد مكالمة جارية" back={['visits']} nav={nav} />
        <Blank
          title="المكالمة غير نشطة"
          action={
            <Link className={x.btnPrimary} to={href(appt.status === 'done' ? 'visits' : 'room', appt.id)} go={() => go(appt.status === 'done' ? 'visits' : 'room', appt.id)}>
              {appt.status === 'done' ? 'عرض ملخص الزيارة' : 'الذهاب لغرفة الانتظار'}
            </Link>
          }
        />
      </div>
    );
  } else if (appt.status === 'done' || appt.status === 'cancelled') {
    body = (
      <Summary
        a={appt}
        doc={doc}
        nav={nav}
        patch={patch}
        patient={patient}
        show={show}
        followUp={appts.find((a) => a.followOf === appt.id && a.status !== 'cancelled')}
        onChat={() => {
          patch({ read: fromDoc });
          setOverlay({ kind: 'chat' });
        }}
        onFollow={() => {
          // first free slot of this doctor, a week from today or later
          for (let day = 7; day < 21; day++) {
            const date = addDays(today(), day);
            const time = doc.slots.find((n) => slotFree(appts, date, n));
            if (time === undefined) continue;
            create({ doc: doc.id, date, time, reason: !appt.reason ? 'متابعة' : appt.reason.startsWith('متابعة') ? appt.reason : `متابعة: ${appt.reason}`, status: 'upcoming', queue: 1, fee: 0, who: appt.who, followOf: appt.id });
            show(`حُجزت المتابعة: ${gDate(date)}، ${timeLabel(time)}`);
            return;
          }
          show('لا يوجد وقت متاح. احجز من ملف الطبيب', 'err');
        }}
      />
    );
  } else body = <Missing nav={nav} />;

  const open = appts.filter(isOpen).length;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>طبيب</p>
          <p>احجز استشارة طبية بالصوت والصورة وارجع إلى ملخص كل زيارة.</p>
          <p className={x.muted}>للطوارئ اتصل 997</p>
        </div>
      }
      tabs={
        page === 'call' || page === 'room' ? undefined : (
          <nav className={x.tabs} aria-label="أقسام التطبيق">
            {(
              [
                ['home', 'الرئيسية', 0],
                ['visits', 'استشاراتي', open],
                ['file', 'ملفي', 0],
              ] as const
            ).map(([id, label, count]) => (
              <Link key={id} to={href(id)} go={() => go(id)} current={(page === 'visits' || page === 'file' ? page : 'home') === id} className={x.tab}>
                {label}
                {count > 0 && <span className={x.num}>({count})</span>}
              </Link>
            ))}
          </nav>
        )
      }
      overlay={
        <>
          {overlay?.kind === 'book' && doc && <BookSheet doc={doc} mode={overlay.mode} appts={appts} patient={patient} onClose={() => setOverlay(null)} onBook={(date, time, reason, who) => book(overlay.mode, doc, date, time, reason, who)} />}
          {overlay?.kind === 'chat' && appt && doc && (
            <Sheet
              title={`محادثة ${doc.name}`}
              onClose={() => {
                patch({ read: fromDoc });
                setOverlay(null);
              }}
            >
              <Chat msgs={appt.chat} doc={doc} typing={typing.includes(appt.id)} onSend={(text) => send(appt, text)} />
            </Sheet>
          )}
          {overlay?.kind === 'cancel' && (
            <Dialog title="إلغاء الموعد؟" onClose={() => setOverlay(null)}>
              <p>ستفقد دورك أو موعدك، ولن تُحتسب رسوم.</p>
              <div className={x.dialogRow}>
                <button type="button" className={x.btn} onClick={() => setOverlay(null)}>
                  تراجع
                </button>
                <button
                  type="button"
                  className={x.btnDanger}
                  onClick={() => {
                    patch({ status: 'cancelled' });
                    setOverlay(null);
                    show('أُلغي الموعد');
                    go('visits');
                  }}
                >
                  ألغِ الموعد
                </button>
              </div>
            </Dialog>
          )}
          {overlay?.kind === 'end' && appt && (
            <Dialog title="إنهاء المكالمة؟" onClose={() => setOverlay(null)}>
              <p>سيظهر ملخص الزيارة والوصفة بعد الإنهاء.</p>
              <div className={x.dialogRow}>
                <button type="button" className={x.btn} onClick={() => setOverlay(null)}>
                  متابعة المكالمة
                </button>
                <button
                  type="button"
                  className={x.btnDanger}
                  onClick={() => {
                    patch({ status: 'done', seconds: overlay.sec });
                    setOverlay(null);
                    go('visits', appt.id);
                  }}
                >
                  إنهاء
                </button>
              </div>
            </Dialog>
          )}
          <div className={x.toastHost}>
            <Toast toast={toast} />
          </div>
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
