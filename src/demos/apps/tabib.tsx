import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/reem-kufi/600.css';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './tabib.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'doctor', 'room', 'call', 'visits'] as const;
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
  { id: 'family', name: 'طب الأسرة', hint: 'إرهاق، صداع، متابعة عامة', meds: [{ name: 'مكمل غذائي تجريبي', how: 'حبة بعد الفطور لمدة 30 يوماً' }, { name: 'محلول إرواء تجريبي', how: 'كيس في كوب ماء عند الحاجة' }], advice: 'نوم منتظم وشرب ماء كاف خلال اليوم.', tasks: ['تسجيل ساعات النوم لمدة أسبوع', 'إجراء تحاليل الفحص العام', 'المشي 20 دقيقة يومياً'] },
  { id: 'derm', name: 'الجلدية', hint: 'جفاف، حساسية، حبوب', meds: [{ name: 'كريم ترطيب تجريبي', how: 'طبقة رقيقة صباحاً ومساءً' }, { name: 'غسول لطيف تجريبي', how: 'مرة يومياً بماء فاتر' }], advice: 'تجنب الماء الساخن وفرك الجلد.', tasks: ['تصوير المنطقة كل ثلاثة أيام', 'استخدام واقي الشمس', 'إيقاف أي مستحضر جديد'] },
  { id: 'peds', name: 'الأطفال', hint: 'نمو، تغذية، زكام', meds: [{ name: 'بخاخ ملحي تجريبي', how: 'بخة في كل فتحة أنف مرتين' }], advice: 'سوائل بكميات صغيرة ومتكررة.', tasks: ['قياس الحرارة صباحاً ومساءً', 'تدوين الوجبات ليومين'] },
  { id: 'mind', name: 'الصحة النفسية', hint: 'قلق، ضغط العمل، الأرق', meds: [], advice: 'تمرين تنفس هادئ عشر دقائق قبل النوم.', tasks: ['تدوين المزاج يومياً', 'تقليل المنبهات بعد العصر', 'موعد جلسة متابعة'] },
  { id: 'ent', name: 'الأنف والأذن', hint: 'احتقان، طنين، التهاب الحلق', meds: [{ name: 'غرغرة تجريبية', how: 'ثلاث مرات يومياً لمدة 5 أيام' }, { name: 'بخاخ ملحي تجريبي', how: 'عند الاحتقان' }], advice: 'راحة للصوت وتجنب المشروبات شديدة البرودة.', tasks: ['متابعة الأعراض بعد 3 أيام', 'ترطيب هواء الغرفة'] },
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
  { id: 'd1', name: 'د. ريم القحطاني', spec: 'family', title: 'استشارية طب أسرة', city: 'الرياض', years: 12, rating: '4.9', fee: 115, online: true, queue: 3, head: 'hijab', skin: '#e0ac85', bg: '#b2dfdb', about: 'تهتم بالمتابعة طويلة المدى وشرح الخيارات بهدوء قبل أي قرار.', langs: 'العربية، الإنجليزية' },
  { id: 'd2', name: 'د. فهد الدوسري', spec: 'family', title: 'طبيب أسرة', city: 'الدمام', years: 7, rating: '4.7', fee: 92, online: false, queue: 2, head: 'ghutra', skin: '#c99168', bg: '#d5ecd9', about: 'يركز على نمط الحياة والوقاية لدى الموظفين والطلاب.', langs: 'العربية' },
  { id: 'd3', name: 'د. نوف العتيبي', spec: 'derm', title: 'أخصائية جلدية', city: 'جدة', years: 9, rating: '4.8', fee: 138, online: true, queue: 2, head: 'hijab', skin: '#eabd96', bg: '#f6dcd0', about: 'تتابع حالات الجفاف والحساسية بخطط عناية بسيطة.', langs: 'العربية، الإنجليزية' },
  { id: 'd4', name: 'د. سلطان الحربي', spec: 'peds', title: 'استشاري أطفال', city: 'المدينة المنورة', years: 15, rating: '4.9', fee: 138, online: true, queue: 4, head: 'ghutra', skin: '#d29a72', bg: '#dbe7f6', about: 'يشرح للأهل متى تكفي الرعاية المنزلية ومتى يلزم الفحص.', langs: 'العربية، الإنجليزية' },
  { id: 'd5', name: 'د. لمى الشهري', spec: 'mind', title: 'أخصائية نفسية', city: 'أبها', years: 8, rating: '4.8', fee: 172.5, online: false, queue: 1, head: 'hijab', skin: '#dca27d', bg: '#e5dcf2', about: 'جلسات هادئة حول القلق وضغط العمل وجودة النوم.', langs: 'العربية' },
  { id: 'd6', name: 'د. ماجد الزهراني', spec: 'ent', title: 'أخصائي أنف وأذن', city: 'الطائف', years: 11, rating: '4.6', fee: 126.5, online: true, queue: 2, head: 'hair', skin: '#c68b63', bg: '#fde8bd', about: 'يهتم بمشكلات الاحتقان المتكرر والتهاب الحلق.', langs: 'العربية، الإنجليزية' },
  { id: 'd7', name: 'د. هيا السبيعي', spec: 'nutri', title: 'أخصائية تغذية', city: 'بريدة', years: 6, rating: '4.7', fee: 80.5, online: true, queue: 1, head: 'hijab', skin: '#e6b48e', bg: '#dcefc4', about: 'خطط أكل واقعية تناسب المائدة السعودية.', langs: 'العربية' },
];

const docById = (id: string) => DOCS.find((d) => d.id === id);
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
}

const seed = (): Appt[] => [
  { id: 'tb-204', doc: 'd4', date: addDays(todayIso(), 2), time: 17 * 60 + 30, reason: 'متابعة زكام الطفل', status: 'upcoming', queue: 2, seconds: 0, fee: 138, done: [], chat: [] },
  { id: 'tb-188', doc: 'd3', date: addDays(todayIso(), -4), time: 20 * 60, reason: 'جفاف في اليدين', status: 'done', queue: 0, seconds: 642, fee: 138, done: [0], chat: [{ id: 'm1', from: 'doc', text: 'أرسلت لك خطة العناية في ملخص الزيارة.' }] },
];

const SLOTS = [10 * 60, 11 * 60 + 30, 16 * 60, 18 * 60 + 30, 20 * 60];
const CAPTIONS = [
  'السلام عليكم، أسمعك وأراك بوضوح.',
  'حدثني متى بدأت الأعراض؟',
  'هل تزداد في وقت معين من اليوم؟',
  'هل جربت أي شيء قبل هذه المكالمة؟',
  'ممتاز، سأكتب لك ملخصاً وخطة متابعة.',
  'إذا ساءت الأعراض فراجع أقرب منشأة صحية.',
];
const REPLIES = ['وصلتني رسالتك، سأعلق عليها الآن.', 'شكراً للتوضيح، أضفت الملاحظة إلى ملفك.', 'خذ راحتك، اكتب أي سؤال آخر.'];

const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);

/* ───────── drawings ───────── */
function Face({ doc, size = 56 }: { doc: Doc; size?: number }) {
  return (
    <svg className={x.face} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill={doc.bg} />
      {doc.head === 'hijab' && <path d="M50 12C28 12 24 34 24 50c0 18-6 28-10 34h72c-4-6-10-16-10-34 0-16-4-38-26-38Z" fill="#35505c" />}
      <path d="M14 100c3-22 17-28 36-28s33 6 36 28Z" fill="#fff" />
      <path d="M42 72l8 20 8-20Z" fill="#00796b" />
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

function SpecGlyph({ id }: { id: SpecId }) {
  const paths: Record<SpecId, ReactNode> = {
    family: <path d="M6 4v6a5 5 0 0 0 10 0V4M11 15v1a4 4 0 0 0 8 0v-2m0 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />,
    derm: <path d="M12 3s7 7.5 7 12a7 7 0 0 1-14 0c0-4.500 7-12 7-12Zm-3 13a3 3 0 0 0 3 3" />,
    peds: <path d="M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-16c0-2 2-3 3-2M9 12h.01M15 12h.01M9 16c2 1.500 4 1.500 6 0" />,
    mind: <path d="M4 13c2-8 6-8 8 0s6 8 8 0M4 7h.01M20 17h.01" />,
    ent: <path d="M7 9a5 5 0 0 1 10 0c0 4-4 4-4 8a3 3 0 0 1-6 0M10 10a2 2 0 0 1 4 0" />,
    nutri: <path d="M12 7c-5-3-8 1-8 5s3 9 6 9c1 0 1-.500 2-.500s1 .500 2 .500c3 0 6-5 6-9s-3-8-8-5Zm0 0c0-2 1-4 3-4" />,
  };
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[id]}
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
      <Empty
        icon="search"
        title="لم نعثر على ما تبحث عنه"
        hint="ربما أعيدت البيانات أو تغير الرابط."
        action={
          <Link className={s.btnPrimary} to={nav.href('home')} go={() => nav.go('home')}>
            العودة للرئيسية
          </Link>
        }
      />
    </div>
  );
}

function ApptCard({ a, nav }: { a: Appt; nav: Nav }) {
  const doc = docById(a.doc);
  if (!doc) return null;
  const target: Page = a.status === 'done' || a.status === 'cancelled' ? 'visits' : 'room';
  const state = { waiting: 'في غرفة الانتظار', upcoming: 'موعد قادم', done: 'مكتملة', cancelled: 'ملغاة' }[a.status];
  const icon: IconName = a.status === 'done' ? 'check' : a.status === 'cancelled' ? 'x' : a.status === 'waiting' ? 'clock' : 'calendar';
  return (
    <Link className={x.ticket} to={nav.href(target, a.id)} go={() => nav.go(target, a.id)}>
      <Face doc={doc} size={52} />
      <span className={x.ticketBody}>
        <strong>{doc.name}</strong>
        <span>{a.reason}</span>
        <span className={x.muted}>
          {gDate(a.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(a.time)}
        </span>
      </span>
      <span className={`${x.state} ${x[a.status]}`}>
        <Icon name={icon} size={14} />
        {state}
      </span>
    </Link>
  );
}

/* ───────── home: specialties and doctors ───────── */
function Home({ spec, appts, nav }: { spec: string; appts: Appt[]; nav: Nav }) {
  const [q, setQ] = useState('');
  const [onlyOnline, setOnlyOnline] = useState(false);
  const current = specById(spec);
  if (spec && spec !== 'all' && !current) return <Missing nav={nav} />;
  const term = q.trim();
  const listing = !!spec || !!term;
  const list = DOCS.filter((d) => (!current || d.spec === current.id) && (!onlyOnline || d.online) && (!term || `${d.name} ${d.title} ${d.city} ${specById(d.spec)?.name}`.includes(term)));
  const next = appts.find((a) => a.status === 'waiting') ?? appts.filter((a) => a.status === 'upcoming').sort((a, b) => a.date.localeCompare(b.date))[0];
  const online = DOCS.filter((d) => d.online);
  return (
    <div className={x.page}>
      <Head title={current ? current.name : spec === 'all' ? 'كل الأطباء' : 'كيف نساعدك اليوم؟'} back={spec ? ['home'] : undefined} nav={nav} />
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
          <Link className={x.now} to={nav.href('home', 'all')} go={() => nav.go('home', 'all')}>
            <span className={x.stack}>
              {online.slice(0, 4).map((d) => (
                <Face key={d.id} doc={d} size={44} />
              ))}
            </span>
            <span>
              <strong>{arCount(online.length, 'طبيب متصل', 'طبيبان متصلان', 'أطباء متصلون', 'طبيباً متصلاً')} الآن</strong>
              <span>ادخل غرفة الانتظار خلال دقيقة</span>
            </span>
            <Icon name="chevL" />
          </Link>
          {next && (
            <section>
              <h2 className={x.h2}>{next.status === 'waiting' ? 'دورك محفوظ' : 'موعدك القادم'}</h2>
              <ApptCard a={next} nav={nav} />
            </section>
          )}
          <section>
            <h2 className={x.h2}>التخصصات</h2>
            <ul className={x.specs}>
              {SPECS.map((p) => (
                <li key={p.id}>
                  <Link to={nav.href('home', p.id)} go={() => nav.go('home', p.id)} className={x.spec}>
                    <SpecGlyph id={p.id} />
                    <strong>{p.name}</strong>
                    <span>{p.hint}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {listing && (
        <>
          <button type="button" className={x.toggle} aria-pressed={onlyOnline} onClick={() => setOnlyOnline((v) => !v)}>
            <Icon name={onlyOnline ? 'check' : 'filter'} size={16} />
            المتصلون الآن فقط
          </button>
          {list.length === 0 ? (
            <Empty
              icon="search"
              title="لا يوجد طبيب مطابق"
              hint="جرب اسماً آخر أو ألغ التصفية."
              action={
                <button
                  type="button"
                  className={s.btn}
                  onClick={() => {
                    setQ('');
                    setOnlyOnline(false);
                  }}
                >
                  مسح البحث والتصفية
                </button>
              }
            />
          ) : (
            <ul className={x.list}>
              {list.map((d) => (
                <li key={d.id}>
                  <Link className={x.docRow} to={nav.href('doctor', d.id)} go={() => nav.go('doctor', d.id)}>
                    <Face doc={d} size={64} />
                    <span className={x.ticketBody}>
                      <strong>{d.name}</strong>
                      <span className={x.muted}>
                        {d.title}، {d.city}
                      </span>
                      <span className={d.online ? x.on : x.off}>{d.online ? 'متصل الآن' : 'بموعد فقط'}</span>
                    </span>
                    <span className={x.price}>
                      <span className={s.num}>{d.rating}</span>
                      <Icon name="star" size={13} />
                      <b>{money(d.fee)}</b>
                    </span>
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
function BookSheet({ doc, mode, onClose, onBook }: { doc: Doc; mode: 'now' | 'later'; onClose: () => void; onBook: (date: string, time: number, reason: string) => void }) {
  const [reason, setReason] = useState('');
  const [day, setDay] = useState(1);
  const [slot, setSlot] = useState<number | null>(null);
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errReason = reason.trim().length < 5 ? 'اكتب سبب الاستشارة في 5 أحرف على الأقل.' : '';
  const errSlot = mode === 'later' && slot === null ? 'اختر وقتاً للموعد.' : '';
  const errAgree = !agree ? 'يلزم تأكيد أن الحالة ليست طارئة.' : '';

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (errReason || errSlot || errAgree) return;
    const now = new Date();
    run(() => onBook(mode === 'now' ? todayIso() : addDays(todayIso(), day), mode === 'now' ? now.getHours() * 60 + now.getMinutes() : (slot ?? SLOTS[0]), reason.trim()));
  }

  return (
    <Sheet title={mode === 'now' ? 'استشارة فورية' : 'حجز موعد'} onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>ما سبب الاستشارة؟</span>
          <textarea className={s.input} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={tried && !!errReason} />
          {tried && errReason && <em className={x.err}>{errReason}</em>}
        </label>
        {mode === 'later' && (
          <>
            <div className={x.chips} role="group" aria-label="اليوم">
              {[1, 2, 3, 4].map((n) => (
                <button key={n} type="button" aria-pressed={day === n} onClick={() => setDay(n)}>
                  {gDate(addDays(todayIso(), n), { weekday: 'short', day: 'numeric' })}
                </button>
              ))}
            </div>
            <div className={x.chips} role="group" aria-label="الوقت">
              {SLOTS.map((t) => (
                <button key={t} type="button" aria-pressed={slot === t} onClick={() => setSlot(t)}>
                  {timeLabel(t)}
                </button>
              ))}
            </div>
            {tried && errSlot && <em className={x.err}>{errSlot}</em>}
          </>
        )}
        <label className={x.check}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>حالتي ليست طارئة، وأعلم أن هذا عرض تجريبي لا يقدم مشورة طبية.</span>
        </label>
        {tried && errAgree && <em className={x.err}>{errAgree}</em>}
        <p className={x.total}>
          <span>الرسوم شاملة ضريبة 15%</span>
          <b>{money(doc.fee)}</b>
        </p>
        <button type="submit" className={`${s.btnPrimary} ${x.big}`} disabled={pending}>
          {pending ? 'جارٍ التأكيد' : mode === 'now' ? 'دخول غرفة الانتظار' : 'تأكيد الموعد'}
        </button>
      </form>
    </Sheet>
  );
}

/* ───────── doctor profile ───────── */
function Profile({ doc, nav, onPick }: { doc: Doc; nav: Nav; onPick: (mode: 'now' | 'later') => void }) {
  return (
    <div className={x.page}>
      <Head title="ملف الطبيب" back={['home', doc.spec]} nav={nav} />
      <div className={x.hero}>
        <Face doc={doc} size={112} />
        <h2>{doc.name}</h2>
        <p>{doc.title}</p>
        <span className={doc.online ? x.on : x.off}>{doc.online ? 'متصل الآن' : 'غير متصل حالياً'}</span>
      </div>
      <dl className={x.facts}>
        <div>
          <dt>الخبرة</dt>
          <dd>{arCount(doc.years, 'سنة', 'سنتان', 'سنوات', 'سنة')}</dd>
        </div>
        <div>
          <dt>التقييم</dt>
          <dd className={s.num}>{doc.rating}</dd>
        </div>
        <div>
          <dt>المدينة</dt>
          <dd>{doc.city}</dd>
        </div>
      </dl>
      <p>{doc.about}</p>
      <p className={x.muted}>اللغات: {doc.langs}</p>
      <div className={x.actions}>
        <button type="button" className={`${s.btnPrimary} ${x.big}`} disabled={!doc.online} onClick={() => onPick('now')}>
          <Glyph d={CAM} />
          استشارة فورية، {money(doc.fee)}
        </button>
        {!doc.online && <p className={x.muted}>الاستشارة الفورية متاحة عندما يتصل الطبيب.</p>}
        <button type="button" className={`${s.btn} ${x.big}`} onClick={() => onPick('later')}>
          <Icon name="calendar" size={18} />
          حجز موعد لاحق
        </button>
      </div>
    </div>
  );
}

/* ───────── waiting room ───────── */
function Room({ a, doc, nav, patch, onCancel }: { a: Appt; doc: Doc; nav: Nav; patch: (p: Partial<Appt>) => void; onCancel: () => void }) {
  const [paused, setPaused] = useState(false);
  const [mic, setMic] = useState(false);
  const [cam, setCam] = useState(false);
  const waiting = a.status === 'waiting';

  useEffect(() => {
    if (!waiting || paused || a.queue <= 0) return;
    const t = setTimeout(() => patch({ queue: a.queue - 1 }), 4000);
    return () => clearTimeout(t);
  }, [waiting, paused, a.queue, patch]);

  if (a.status === 'done' || a.status === 'cancelled') return <Missing nav={nav} />;
  const ready = waiting && a.queue === 0;
  return (
    <div className={x.page}>
      <Head title={waiting ? 'غرفة الانتظار' : 'تفاصيل الموعد'} back={['home']} nav={nav} />
      <div className={x.who}>
        <Face doc={doc} size={56} />
        <span className={x.ticketBody}>
          <strong>{doc.name}</strong>
          <span className={x.muted}>{a.reason}</span>
        </span>
      </div>

      {waiting ? (
        <section className={x.queue} aria-live="polite">
          <p>{ready ? 'الطبيب جاهز لاستقبالك' : 'ترتيبك في الطابور'}</p>
          <strong className={s.num}>{ready ? <Icon name="check" size={56} /> : a.queue}</strong>
          <div className={x.seats} role="img" aria-label={ready ? 'حان دورك' : `أمامك ${a.queue - 1} في الطابور`}>
            {[5, 4, 3, 2, 1, 0].map((n) => (
              <i key={n} className={n === a.queue ? x.mine : n < a.queue ? x.ahead : ''} />
            ))}
            <Face doc={doc} size={34} />
          </div>
          {!ready && (
            <>
              <p>التقدير: {arCount(a.queue * 2, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة')}</p>
              <button type="button" className={x.ghost} aria-pressed={paused} onClick={() => setPaused((v) => !v)}>
                <Icon name={paused ? 'play' : 'pause'} size={16} />
                {paused ? 'استئناف المحاكاة' : 'إيقاف المحاكاة مؤقتاً'}
              </button>
            </>
          )}
        </section>
      ) : (
        <section className={x.queue}>
          <p>موعدك</p>
          <h2>{gDate(a.date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <p>{timeLabel(a.time)}</p>
          <button type="button" className={x.ghost} onClick={() => patch({ status: 'waiting', queue: Math.max(1, doc.queue) })}>
            تجربة دخول غرفة الانتظار الآن
          </button>
        </section>
      )}

      <section>
        <h2 className={x.h2}>جهز نفسك</h2>
        <div className={x.tests}>
          <button type="button" aria-pressed={mic} onClick={() => setMic((v) => !v)}>
            <Glyph d={MIC} />
            {mic ? 'الميكروفون يعمل' : 'اختبر الميكروفون'}
            {mic && <Icon name="check" size={16} />}
          </button>
          <button type="button" aria-pressed={cam} onClick={() => setCam((v) => !v)}>
            <Glyph d={CAM} />
            {cam ? 'الكاميرا تعمل' : 'اختبر الكاميرا'}
            {cam && <Icon name="check" size={16} />}
          </button>
        </div>
        <p className={x.muted}>الاختبار محاكاة، ولا يصل التطبيق إلى أجهزتك.</p>
      </section>

      <div className={x.actions}>
        {waiting && (
          <button
            type="button"
            className={`${s.btnPrimary} ${x.big}`}
            disabled={!ready}
            onClick={() => {
              if (!a.started) patch({ started: Date.now() });
              nav.go('call', a.id);
            }}
          >
            <Glyph d={CAM} />
            {ready ? 'انضم للمكالمة' : 'بانتظار دورك'}
          </button>
        )}
        <button type="button" className={`${s.btnDanger} ${x.big}`} onClick={onCancel}>
          إلغاء الاستشارة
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
              <span className={x.live} />
              متصل <span className={s.num}>{clock(elapsed)}</span>
            </>
          )}
        </p>
      </header>

      <div className={`${x.remote} ${speaking ? x.speaking : ''} ${connecting ? x.connecting : ''}`}>
        <div className={x.orb}>
          <i />
          <i />
          <i />
          <Face doc={doc} size={184} />
        </div>
        <div className={x.wave} aria-hidden="true">
          {[10, 18, 28, 16, 34, 22, 12, 30, 20, 14, 24].map((h, i) => (
            <b key={i} style={{ height: h, animationDelay: `${(i % 5) * 90}ms` }} />
          ))}
        </div>
        {captions && <p className={x.caption}>{connecting ? 'لحظات ويظهر الطبيب' : caption}</p>}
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
            {unread > 0 && <em className={s.num}>{unread}</em>}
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
function Chat({ msgs, doc, onSend }: { msgs: Msg[]; doc: Doc; onSend: (m: Msg) => void }) {
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  }, [onSend]);
  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);
  function submit(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value || typing) return;
    send.current({ id: uid(), from: 'me', text: value });
    setText('');
    setTyping(true);
    timer.current = setTimeout(() => {
      setTyping(false);
      send.current({ id: uid(), from: 'doc', text: REPLIES[msgs.length % REPLIES.length] });
    }, 1600);
  }
  return (
    <div className={x.chat}>
      {msgs.length === 0 && <p className={x.muted}>لا رسائل بعد. اكتب ما تريد أن يقرأه {doc.name}.</p>}
      <ul aria-live="polite">
        {msgs.map((m) => (
          <li key={m.id} className={m.from === 'me' ? x.me : x.them}>
            <span className={x.sr}>{m.from === 'me' ? 'أنت' : doc.name}: </span>
            {m.text}
          </li>
        ))}
        {typing && <li className={x.them}>يكتب الآن</li>}
      </ul>
      <form onSubmit={submit}>
        <label className={x.grow}>
          <span className={x.sr}>رسالتك</span>
          <input className={s.input} value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب رسالتك" />
        </label>
        <button type="submit" className={`${s.btnPrimary} ${x.send}`} disabled={!text.trim() || typing} aria-label="إرسال">
          <Icon name="send" size={18} />
        </button>
      </form>
    </div>
  );
}

/* ───────── visit summary and history ───────── */
function Summary({ a, doc, nav, patch, onFollow, onChat }: { a: Appt; doc: Doc; nav: Nav; patch: (p: Partial<Appt>) => void; onFollow: () => void; onChat: () => void }) {
  const spec = specById(doc.spec)!;
  if (a.status === 'cancelled') {
    return (
      <div className={x.page}>
        <Head title="استشارة ملغاة" back={['visits']} nav={nav} />
        <Empty
          icon="x"
          title="أُلغيت هذه الاستشارة"
          hint="لم تُحتسب أي رسوم."
          action={
            <Link className={s.btnPrimary} to={nav.href('doctor', doc.id)} go={() => nav.go('doctor', doc.id)}>
              حجز من جديد
            </Link>
          }
        />
      </div>
    );
  }
  return (
    <div className={x.page}>
      <Head title="ملخص الزيارة" back={['visits']} nav={nav} />
      <div className={x.who}>
        <Face doc={doc} size={56} />
        <span className={x.ticketBody}>
          <strong>{doc.name}</strong>
          <span className={x.muted}>
            {gDate(a.date)}، مدة المكالمة <span className={s.num}>{clock(a.seconds)}</span>
          </span>
        </span>
      </div>
      <section>
        <h2 className={x.h2}>ما ناقشناه</h2>
        <p>
          سبب الاستشارة: {a.reason}. {spec.advice}
        </p>
      </section>
      <section className={x.rx}>
        <header>
          <h2>وصفة إلكترونية تجريبية</h2>
          <span className={s.num}>{a.id.toUpperCase()}</span>
        </header>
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
        <footer>عرض توضيحي، لا يصلح للصرف وليس مشورة طبية.</footer>
      </section>
      <section>
        <h2 className={x.h2}>
          خطة المتابعة: <span className={s.num}>{a.done.length}/{spec.tasks.length}</span>
        </h2>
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
      <p className={x.total}>
        <span>المدفوع، ومنه ضريبة {money(Math.round((a.fee - a.fee / 1.15) * 100) / 100)}</span>
        <b>{money(a.fee)}</b>
      </p>
      <div className={x.actions}>
        <button type="button" className={`${s.btnPrimary} ${x.big}`} onClick={onFollow}>
          <Icon name="calendar" size={18} />
          حجز متابعة مجانية بعد أسبوع
        </button>
        <button type="button" className={`${s.btn} ${x.big}`} onClick={onChat}>
          <Icon name="message" size={18} />
          مراسلة الطبيب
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
      <div className={x.chips} role="group" aria-label="عرض الاستشارات">
        <button type="button" aria-pressed={tab === 'open'} onClick={() => setTab('open')}>
          القادمة
        </button>
        <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>
          السابقة
        </button>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="calendar"
          title={tab === 'open' ? 'لا مواعيد قادمة' : 'لا زيارات سابقة'}
          hint="اختر تخصصاً لتبدأ استشارتك."
          action={
            <Link className={s.btnPrimary} to={nav.href('home')} go={() => nav.go('home')}>
              تصفح التخصصات
            </Link>
          }
        />
      ) : (
        <ul className={x.list}>
          {list.map((a) => (
            <li key={a.id}>
              <ApptCard a={a} nav={nav} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── app ───────── */
type Overlay = { kind: 'book'; mode: 'now' | 'later' } | { kind: 'chat' } | { kind: 'cancel' } | { kind: 'end'; sec: number } | null;

export default function Tabib() {
  const { page, param, go, href } = useRoute('tabib', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [appts, setAppts] = usePersisted<Appt[]>('tabib:appts', seed);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [seen, setSeen] = useState<Record<string, number>>({});
  const [toast, show] = useToast();

  const appt = appts.find((a) => a.id === param);
  const doc = page === 'doctor' ? docById(param) : appt ? docById(appt.doc) : undefined;
  const inCall = page === 'call' && appt?.status === 'waiting' && !!appt.started && !!doc;

  useTitle(`${{ home: 'الرئيسية', doctor: 'ملف الطبيب', room: 'غرفة الانتظار', call: 'المكالمة', visits: 'استشاراتي' }[page]} — طبيب`);
  useEffect(() => setOverlay(null), [page, param]);

  // stable per appointment so the queue timer is not restarted by unrelated renders
  const patch = useCallback((p: Partial<Appt>) => setAppts((all) => all.map((a) => (a.id === param ? { ...a, ...p } : a))), [param, setAppts]);
  const addMsg = (m: Msg) => setAppts((all) => all.map((a) => (a.id === param ? { ...a, chat: [...a.chat, m] } : a)));

  function create(a: Omit<Appt, 'id' | 'seconds' | 'done' | 'chat'>) {
    const id = `tb-${uid().slice(0, 5)}`;
    setAppts((all) => [{ ...a, id, seconds: 0, done: [], chat: [] }, ...all]);
    return id;
  }

  function book(mode: 'now' | 'later', d: Doc, date: string, time: number, reason: string) {
    const id = create({ doc: d.id, date, time, reason, status: mode === 'now' ? 'waiting' : 'upcoming', queue: d.queue, fee: d.fee });
    setOverlay(null);
    if (mode === 'now') go('room', id);
    else {
      show('تم حجز الموعد');
      go('visits');
    }
  }

  let body: ReactNode;
  if (page === 'home') body = <Home spec={param} appts={appts} nav={nav} />;
  else if (page === 'visits' && !param) body = <Visits appts={appts} nav={nav} />;
  else if (!doc) body = <Missing nav={nav} />;
  else if (page === 'doctor') body = <Profile doc={doc} nav={nav} onPick={(mode) => setOverlay({ kind: 'book', mode })} />;
  else if (!appt) body = <Missing nav={nav} />;
  else if (page === 'room') body = <Room key={appt.id} a={appt} doc={doc} nav={nav} patch={patch} onCancel={() => setOverlay({ kind: 'cancel' })} />;
  else if (page === 'call') {
    body = inCall ? (
      <Call
        a={appt}
        doc={doc}
        unread={Math.max(0, appt.chat.filter((m) => m.from === 'doc').length - (seen[appt.id] ?? 0))}
        onChat={() => {
          setSeen((v) => ({ ...v, [appt.id]: appt.chat.filter((m) => m.from === 'doc').length }));
          setOverlay({ kind: 'chat' });
        }}
        onEnd={(sec) => setOverlay({ kind: 'end', sec })}
      />
    ) : (
      <div className={x.page}>
        <Head title="لا توجد مكالمة جارية" back={['visits']} nav={nav} />
        <Empty
          icon="phone"
          title="المكالمة غير نشطة"
          action={
            <Link className={s.btnPrimary} to={href(appt.status === 'done' ? 'visits' : 'room', appt.id)} go={() => go(appt.status === 'done' ? 'visits' : 'room', appt.id)}>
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
        onChat={() => setOverlay({ kind: 'chat' })}
        onFollow={() => {
          const date = addDays(todayIso(), 7);
          if (appts.some((a) => a.doc === doc.id && a.status === 'upcoming' && a.fee === 0)) {
            show('لديك متابعة محجوزة مع هذا الطبيب', 'err');
            return;
          }
          create({ doc: doc.id, date, time: appt.time, reason: `متابعة: ${appt.reason}`, status: 'upcoming', queue: 1, fee: 0 });
          show(`حُجزت المتابعة يوم ${gDate(date)}`);
        }}
      />
    );
  } else body = <Missing nav={nav} />;

  const open = appts.filter((a) => a.status === 'waiting' || a.status === 'upcoming').length;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>طبيب</p>
          <p>استشارتك من مكانك: اختر التخصص، انتظر دورك، ثم تحدث مع الطبيب وجهاً لوجه.</p>
          <p className={x.muted}>عرض تجريبي بأطباء ووصفات من الخيال، ولا يقدم أي مشورة طبية. في الحالات الطارئة اتصل بالإسعاف.</p>
        </div>
      }
      tabs={
        page === 'call' || page === 'room' ? undefined : (
          <TabBar<Page>
            items={[
              { id: 'home', label: 'الرئيسية', icon: 'home' },
              { id: 'visits', label: 'استشاراتي', icon: 'calendar', count: open },
            ]}
            current={page === 'visits' ? 'visits' : 'home'}
            href={(p) => href(p)}
            go={(p) => go(p)}
          />
        )
      }
      overlay={
        <>
          {overlay?.kind === 'book' && doc && <BookSheet doc={doc} mode={overlay.mode} onClose={() => setOverlay(null)} onBook={(date, time, reason) => book(overlay.mode, doc, date, time, reason)} />}
          {overlay?.kind === 'chat' && appt && doc && (
            <Sheet
              title={`محادثة ${doc.name}`}
              onClose={() => {
                setSeen((v) => ({ ...v, [appt.id]: appt.chat.filter((m) => m.from === 'doc').length }));
                setOverlay(null);
              }}
            >
              <Chat msgs={appt.chat} doc={doc} onSend={addMsg} />
            </Sheet>
          )}
          {overlay?.kind === 'cancel' && (
            <Dialog title="إلغاء الاستشارة؟" onClose={() => setOverlay(null)}>
              <p>ستفقد دورك أو موعدك، ولن تُحتسب رسوم.</p>
              <div className={x.dialogRow}>
                <button type="button" className={s.btn} onClick={() => setOverlay(null)}>
                  تراجع
                </button>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    patch({ status: 'cancelled' });
                    setOverlay(null);
                    show('أُلغيت الاستشارة');
                    go('visits');
                  }}
                >
                  نعم، ألغها
                </button>
              </div>
            </Dialog>
          )}
          {overlay?.kind === 'end' && appt && (
            <Dialog title="إنهاء المكالمة؟" onClose={() => setOverlay(null)}>
              <p>سيظهر ملخص الزيارة والوصفة بعد الإنهاء.</p>
              <div className={x.dialogRow}>
                <button type="button" className={s.btn} onClick={() => setOverlay(null)}>
                  متابعة المكالمة
                </button>
                <button
                  type="button"
                  className={s.btnDanger}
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
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
