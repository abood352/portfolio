import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { arCount } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, monthName, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import w from './mawid.module.css';

/* ───────── البيانات التجريبية ───────── */
const specs = [
  { id: 'heart', label: 'القلب' },
  { id: 'teeth', label: 'الأسنان' },
  { id: 'eye', label: 'العيون' },
  { id: 'kids', label: 'الأطفال' },
  { id: 'skin', label: 'الجلدية' },
  { id: 'bone', label: 'العظام' },
] as const;
type Spec = (typeof specs)[number]['id'];

interface Doctor {
  id: string;
  name: string;
  spec: Spec;
  title: string;
  years: number;
  fee: number;
  days: number[];
  about: string;
  langs: string[];
}
const sampleDoctors: Doctor[] = [
  { id: 'dr1', name: 'د. ريم الأتاسي', spec: 'heart', title: 'استشارية أمراض القلب والأوعية', years: 18, fee: 1750, days: [0, 1, 3, 5], about: 'تخطيط القلب بالجهد والإيكو، ومتابعة ضغط الدم والكولسترول.', langs: ['العربية', 'الإنجليزية'] },
  { id: 'dr2', name: 'د. سامر الخطيب', spec: 'teeth', title: 'أخصائي تقويم وتجميل الأسنان', years: 11, fee: 1250, days: [0, 2, 4, 5], about: 'التقويم الشفاف والتبييض والقشور الخزفية.', langs: ['العربية', 'الفرنسية'] },
  { id: 'dr3', name: 'د. لينا حداد', spec: 'eye', title: 'جراحة العيون والليزك', years: 14, fee: 1250, days: [1, 2, 3], about: 'فحوص النظر وجراحات الساد والليزك، ومتابعة ما بعد العمليات.', langs: ['العربية', 'الإنجليزية'] },
  { id: 'dr4', name: 'د. عمر النوري', spec: 'kids', title: 'طب الأطفال وحديثي الولادة', years: 9, fee: 900, days: [0, 1, 2, 3, 4, 5], about: 'متابعة النمو واللقاحات والتغذية.', langs: ['العربية'] },
  { id: 'dr5', name: 'د. هالة المصري', spec: 'skin', title: 'الأمراض الجلدية والتجميل', years: 12, fee: 1250, days: [2, 3, 4], about: 'علاج حب الشباب والتصبغات وتساقط الشعر، وإجراءات تجميلية غير جراحية.', langs: ['العربية', 'الإنجليزية'] },
  { id: 'dr6', name: 'د. باسل العظمة', spec: 'bone', title: 'جراحة العظام والمفاصل', years: 20, fee: 1750, days: [0, 3, 5], about: 'إصابات الملاعب والركبة والعمود الفقري، وخطط العلاج الطبيعي.', langs: ['العربية', 'الألمانية'] },
  { id: 'dr7', name: 'د. نور السباعي', spec: 'heart', title: 'أخصائية قلب أطفال', years: 8, fee: 1250, days: [1, 4], about: 'تشخيص العيوب الخلقية عند الأطفال ومتابعتها بالإيكو.', langs: ['العربية'] },
];

interface ClinicInfo {
  own: boolean;
  name: string;
  address: string;
  phone: string;
  hours: string;
  doctors: Doctor[];
}
const sampleClinic: ClinicInfo = { own: false, name: 'مركز الشفاء', address: 'أبو رمانة، دمشق', phone: '011 333 4521', hours: 'السبت إلى الخميس، 09:00 إلى 16:30', doctors: sampleDoctors };

const missing: Doctor = { id: '', name: 'طبيب غير مسجّل', spec: 'heart', title: '', years: 0, fee: 0, days: [], about: '', langs: [] };
const ClinicCtx = createContext<ClinicInfo>(sampleClinic);
function useClinic() {
  const info = useContext(ClinicCtx);
  return { info, doctors: info.doctors, doc: (id: string) => info.doctors.find((d) => d.id === id) ?? missing };
}

interface Appt {
  id: string;
  doctor: string;
  date: string;
  time: string;
  patient: string;
  phone: string;
  reason: string;
  status: 'booked' | 'cancelled' | 'waiting' | 'in' | 'done' | 'noshow';
  prev?: Appt['status'];
  seed?: boolean;
  due?: number;
}

const SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00'];
// local calendar date (not UTC), so the day does not flip at the wrong hour
const pad = (n: number) => String(n).padStart(2, '0');
const localIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const t0 = localIso();
const at = (iso: string) => new Date(`${iso}T00:00:00`);
const nowTime = () => `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`;
const isPast = (date: string, time: string) => date < t0 || (date === t0 && time <= nowTime());
const dow = (iso: string) => (at(iso).getDay() + 1) % 7; // 0 = Saturday
const weekdayShort = ['سبت', 'أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];
const longDate = (iso: string) => at(iso).toLocaleDateString('ar-SY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
const money = (n: number, digits = 0) => `${fmt(n, digits)} ل.س`;
const daysText = (days: number[]) => (days.length ? days.slice().sort().map((k) => weekdayShort[k]).join('، ') : 'لا أيام دوام');
const doctorCount = (n: number) => (n === 0 ? 'لا أطباء' : arCount(n, 'طبيب واحد', 'طبيبان', 'أطباء', 'طبيباً'));
const bookingCode = (a: Appt, all: Appt[]) => {
  const serial = all.filter((x) => x.date === a.date).findIndex((x) => x.id === a.id) + 1;
  return `ش-${a.date.slice(5, 7)}${a.date.slice(8)}-${String(serial).padStart(3, '0')}`;
};
const specOf = (id: Spec) => specs.find((x) => x.id === id)!;
/** Sample busy slots, stable per doctor and day so they do not change between renders */
const takenSeed = (d: string, date: string, t: string) => (d.charCodeAt(2) * 7 + at(date).getDate() * 3 + SLOTS.indexOf(t) * 5) % 9 < 3;

// [id, doctor, day offset, time, patient, phone, reason, status, unpaid amount]
type Row = [string, string, number, string, string, string, string, Appt['status'], number?];
const seedRows: Row[] = [
  ['a1', 'dr4', 3, '10:30', 'يزن الحموي', '0944123456', 'لقاح الشهر التاسع', 'booked'],
  ['a2', 'dr2', -20, '14:00', 'سمر الحموي', '0944123456', 'تنظيف وفحص', 'done'],
  ['c1', 'dr1', 0, '09:30', 'أحمد الشامي', '0933218754', 'تخطيط قلب', 'done'],
  ['c2', 'dr4', 0, '10:00', 'جود حسن', '0955402118', 'مراجعة نمو', 'done'],
  ['c3', 'dr1', 0, '11:00', 'منى الحلبي', '0991764302', 'ضغط مرتفع', 'in'],
  ['c4', 'dr4', 0, '11:00', 'كريم سليمان', '', 'حرارة وسعال', 'waiting'],
  ['c5', 'dr2', 0, '13:00', 'رنا عيسى', '0947580231', 'شدّ تقويم', 'booked'],
  ['c6', 'dr1', 0, '14:30', 'عبد الرحمن محمد نور الدين القباني', '0932907615', 'إيكو', 'booked'],
  ['c7', 'dr2', 0, '15:30', 'ليلى قاسم', '0968113470', 'حشوة', 'booked'],
  ['c9', 'dr1', 0, '12:00', 'غادة الزين', '0938557102', 'استشارة', 'cancelled'],
  ['c8', 'dr2', 0, '09:00', 'هاني دعبول', '0944871209', 'كشف', 'noshow'],
  ['p1', 'dr6', -14, '10:00', 'وسيم العلي', '0933650044', 'ألم ركبة', 'done', 1284.5],
  ['p2', 'dr3', -6, '12:00', 'ديما شحادة', '0958220761', 'فحص نظر', 'done'],
  ['p3', 'dr5', -2, '13:30', 'طارق مراد', '0994305518', 'حب الشباب', 'done'],
  ['f1', 'dr1', 1, '10:00', 'سعاد البيطار', '0933104286', 'مراجعة ضغط', 'booked'],
  ['f2', 'dr4', 1, '12:00', 'تيم ناصر', '0947716530', 'كشف', 'booked'],
  ['f3', 'dr3', 4, '09:30', 'مروان قدسي', '', 'مراجعة بعد الليزك', 'booked'],
  ['f4', 'dr6', 9, '11:30', 'نجوى الصباغ', '0955019872', 'ألم أسفل الظهر', 'booked'],
  ['f5', 'dr7', 14, '10:30', 'آدم الكردي', '0992648100', 'إيكو للأطفال', 'booked'],
];
const makeSeed = (): Appt[] => seedRows.map(([id, doctor, off, time, patient, phone, reason, status, due]) => ({ id, doctor, date: addDays(t0, off), time, patient, phone, reason, status, due, seed: true }));
const MINE = ['a1', 'a2'];

const pages = ['home', 'book', 'doctor', 'mine', 'clinic', 'sheet', 'setup'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { home: 'الرئيسية', book: 'حجز موعد', doctor: 'ملف الطبيب', mine: 'مواعيدي', clinic: 'لوحة العيادة', sheet: 'ورقة اليوم', setup: 'بيانات العيادة' };

export default function Mawid() {
  const { page, param, go, href } = useRoute('mawid', pages, 'home');
  const [info, setInfo] = usePersisted<ClinicInfo>('mawid:clinic', sampleClinic);
  const [store, setStore] = usePersisted<{ day: string; list: Appt[] }>('mawid:book', () => ({ day: t0, list: makeSeed() }));
  // sample rows are dated relative to today; rows added by the visitor are kept as they are
  const appts = info.own || store.day === t0 ? store.list : [...makeSeed(), ...store.list.filter((a) => !a.seed)];
  const setAppts = (list: Appt[]) => setStore({ day: t0, list });
  const [mine, setMine] = usePersisted<string[]>('mawid:mine', MINE);
  const [toast, show] = useToast();
  const [pick, setPick] = useState<Pick | null>(null);
  // doctors added here carry an own- id and seeded bookings are flagged; both let the visitor's records stay
  useStartBlank(() => {
    setInfo((i) => ({ ...i, own: true, doctors: i.doctors.filter((d) => d.id.startsWith('own-')) }));
    setAppts(appts.filter((a) => !a.seed));
    setMine((list) => list.filter((id) => !MINE.includes(id)));
    setPick(null);
    show('العيادة جاهزة لبياناتك');
  });
  const doctors = info.doctors;
  const current = doctors.find((d) => d.id === param);
  useTitle(`${page === 'doctor' && current ? current.name : pageTitle[page]} | موعد`);

  const isTaken = (d: string, date: string, t: string, except?: string) =>
    isPast(date, t) || (!info.own && takenSeed(d, date, t)) || appts.some((a) => a.id !== except && a.doctor === d && a.date === date && a.time === t && a.status !== 'cancelled');
  const myAppts = appts.filter((a) => mine.includes(a.id));
  const upcoming = myAppts.filter(isUpcoming).sort(byWhen);
  const next = upcoming[0];
  const patch = (id: string, change: Partial<Appt>) => setAppts(appts.map((a) => (a.id === id ? { ...a, ...change } : a)));
  const add = (a: NewAppt) => {
    const id = uid();
    setAppts([...appts, { ...a, id, status: 'booked' }]);
    return id;
  };

  const L = ({ to, p, children, className }: { to: Page; p?: string; children: ReactNode; className?: string }) => (
    <Link to={href(to, p)} go={() => go(to, p)} className={className} current={page === to}>
      {children}
    </Link>
  );

  return (
    <ClinicCtx.Provider value={info}>
    <div className={w.theme}>
      <header className={w.top}>
        <L to="home" className={w.brand}>
          موعد
        </L>
        <nav className={w.nav}>
          <L to="home">الرئيسية</L>
          <L to="mine">
            مواعيدي {upcoming.length > 0 && <em>{upcoming.length}</em>}
          </L>
          <L to="clinic">لوحة العيادة</L>
        </nav>
        <L to="book" className={w.cta}>
          <Icon name="plus" size={16} /> احجز
        </L>
      </header>

      <main className={w.main} key={page + (page === 'book' ? '' : param)}>
        {page === 'home' && <Home go={go} href={href} next={next} isTaken={isTaken} />}
        {page === 'doctor' && (current ? <DoctorPage d={current} go={go} isTaken={isTaken} onPick={setPick} /> : <div className={w.empty}>
          <p>الطبيب غير موجود.</p>
          <Link to={href('home')} go={() => go('home')} className={w.btn}>
            قائمة الأطباء
          </Link>
        </div>)}
        {page === 'book' && (
          <Wizard
            initialDoctor={current?.id}
            pick={pick && pick.doctor === current?.id ? pick : null}
            clearPick={() => setPick(null)}
            appts={appts}
            presetSpec={specs.find((x) => x.id === param)?.id}
            isTaken={isTaken}
            go={go}
            href={href}
            onBook={(a) => {
              const id = add(a);
              setMine([...mine, id]);
              return id;
            }}
          />
        )}
        {page === 'mine' && (
          <Mine
            appts={myAppts}
            isTaken={isTaken}
            go={go}
            href={href}
            onCancel={(id) => {
              patch(id, { status: 'cancelled', prev: 'booked' });
              show('أُلغي الموعد');
            }}
            onMove={(id, date, time) => {
              patch(id, { date, time });
              show('تأجّل الموعد');
            }}
          />
        )}
        {page === 'clinic' && <Clinic appts={appts} patch={patch} add={add} isTaken={isTaken} go={go} href={href} show={show} />}
        {page === 'sheet' && <DaySheet appts={appts} initialDay={param} go={go} href={href} show={show} />}
        {page === 'setup' && <Setup setInfo={setInfo} />}
      </main>
      <Toast toast={toast} />
    </div>
    </ClinicCtx.Provider>
  );
}

type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type IsTaken = (d: string, date: string, t: string, except?: string) => boolean;
type NewAppt = Omit<Appt, 'id' | 'status'>;
type Pick = { doctor: string; date: string; time: string };
type Show = (text: string, tone?: 'ok' | 'err') => void;
const byWhen = (a: Appt, b: Appt) => (a.date + a.time).localeCompare(b.date + b.time);
/** Still ahead of the patient: today's waiting or in-room visits count, booked ones only until their time */
const isUpcoming = (a: Appt) => (a.status === 'waiting' || a.status === 'in' ? a.date >= t0 : a.status === 'booked' && !isPast(a.date, a.time));

function nextFree(d: Doctor, isTaken: IsTaken) {
  for (let i = 0; i < 30; i++) {
    const date = addDays(t0, i);
    if (!d.days.includes(dow(date))) continue;
    const time = SLOTS.find((t) => !isTaken(d.id, date, t));
    if (time) return { date, time };
  }
  return null;
}
const freeText = (f: { date: string; time: string } | null) => (f ? `${f.date === t0 ? 'اليوم' : longDate(f.date)} ${f.time}` : 'لا وقت خلال 30 يوماً');

/* ───────── الرئيسية ───────── */
function Home({ go, href, next, isTaken }: { go: Go; href: Href; next?: Appt; isTaken: IsTaken }) {
  const { info, doctors, doc } = useClinic();
  const [q, setQ] = useState('');
  const [spec, setSpec] = useState<Spec | ''>('');
  const term = q.trim();
  const found = doctors.filter((d) => (!spec || d.spec === spec) && (!term || d.name.includes(term) || d.title.includes(term) || specOf(d.spec).label.includes(term)));
  return (
    <>
      <div className={w.head}>
        <h1 className={w.h1}>{info.name}</h1>
        <p className={w.muted}>
          {info.address && `${info.address} · `}
          <span className={w.num} dir="ltr">{info.phone || 'لا يوجد رقم'}</span> · الدوام: {info.hours || 'غير محدد'}
        </p>
      </div>

      {next && (
        <Link to={href('mine')} go={() => go('mine')} className={w.nextCard}>
          موعدك القادم: {longDate(next.date)} الساعة <span className={w.num}>{next.time}</span> مع {doc(next.doctor).name}
        </Link>
      )}

      {!doctors.length ? (
        <div className={w.empty}>
          <p>لم يُضف أي طبيب بعد.</p>
          <Link to={href('setup')} go={() => go('setup')} className={w.btnPrimary}>
            أضف طبيباً
          </Link>
        </div>
      ) : (
        <section className={w.section}>
          <div className={w.filters}>
            <label className={`${w.field} ${w.grow}`}>
              <span>ابحث باسم الطبيب أو الاختصاص</span>
              <input className={w.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <label className={w.field}>
              <span>الاختصاص</span>
              <select className={w.input} value={spec} onChange={(e) => setSpec(e.target.value as Spec | '')}>
                <option value="">كل الاختصاصات</option>
                {specs.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {found.length ? (
            <div className={w.tableWrap}>
              <table className={`${w.table} ${w.docTable}`}>
                <thead>
                  <tr>
                    <th>الطبيب</th>
                    <th>الاختصاص</th>
                    <th>أيام الدوام</th>
                    <th>أقرب وقت</th>
                    <th>أجرة الكشف</th>
                    <th aria-label="حجز" />
                  </tr>
                </thead>
                <tbody>
                  {found.map((d) => (
                    <tr key={d.id}>
                      <td className={w.cellMain}>
                        <Link to={href('doctor', d.id)} go={() => go('doctor', d.id)} className={w.docLink}>
                          {d.name}
                        </Link>
                        <small>{d.title}</small>
                      </td>
                      <td>{specOf(d.spec).label}</td>
                      <td>{daysText(d.days)}</td>
                      <td>{freeText(nextFree(d, isTaken))}</td>
                      <td>
                        <span className={w.num}>{money(d.fee)}</span>
                      </td>
                      <td className={w.cellAct}>
                        <Link to={href('book', d.id)} go={() => go('book', d.id)} className={w.btn}>
                          احجز
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={w.muted}>لا طبيب يطابق البحث.</p>
          )}
        </section>
      )}
    </>
  );
}

/* ───────── التقويم الشهري ───────── */
function Calendar({ value, onChange, allowed }: { value: string; onChange: (d: string) => void; allowed: (d: string) => boolean }) {
  const [offset, setOffset] = useState(0);
  const base = new Date();
  base.setDate(1);
  base.setHours(12);
  base.setMonth(base.getMonth() + offset);
  const y = base.getFullYear();
  const m = base.getMonth();
  const first = (new Date(y, m, 1).getDay() + 1) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const iso = (d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return (
    <div className={w.cal}>
      <div className={w.calHead}>
        <button onClick={() => setOffset(offset - 1)} disabled={offset <= 0} aria-label="الشهر السابق">
          <Icon name="arrowR" size={16} />
        </button>
        <b key={offset}>
          {monthName(m)} <span className={w.num}>{y}</span>
        </b>
        <button onClick={() => setOffset(offset + 1)} disabled={offset >= 2} aria-label="الشهر التالي">
          <Icon name="arrowL" size={16} />
        </button>
      </div>
      <div className={w.calGrid} key={`g${offset}`}>
        {weekdayShort.map((d) => (
          <small key={d}>{d}</small>
        ))}
        {Array.from({ length: first }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = iso(i + 1);
          const ok = d >= t0 && allowed(d);
          return (
            <button key={d} disabled={!ok} aria-pressed={d === value} onClick={() => onChange(d)} className={d === t0 ? w.today : ''} >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Slots({ d, date, value, onChange, isTaken, except }: { d: string; date: string; value: string; onChange: (t: string) => void; isTaken: IsTaken; except?: string }) {
  const groups = [
    ['صباحاً', SLOTS.filter((t) => t < '12:00')],
    ['ظهراً', SLOTS.filter((t) => t >= '12:00')],
  ] as const;
  return (
    <div className={w.stack}>
      {groups.map(([label, list]) => (
        <div key={label}>
          <p className={w.slotLabel}>{label}</p>
          <div className={w.slots}>
            {list.map((t) => (
              <button key={t} className={w.num} disabled={isTaken(d, date, t, except)} aria-pressed={value === t} onClick={() => onChange(t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ───────── مسار الحجز ───────── */
function Wizard({ initialDoctor, pick, clearPick, appts, presetSpec, isTaken, onBook, go, href }: { initialDoctor?: string; pick: Pick | null; clearPick: () => void; appts: Appt[]; presetSpec?: Spec; isTaken: IsTaken; onBook: (a: NewAppt) => string; go: Go; href: Href }) {
  const { info, doctors, doc } = useClinic();
  const [spec, setSpec] = useState<Spec | null>(initialDoctor ? doc(initialDoctor).spec : (presetSpec ?? null));
  const [doctor, setDoctor] = useState<string | null>(initialDoctor ?? null);
  const [date, setDate] = useState(pick?.date ?? '');
  const [time, setTime] = useState(pick?.time ?? '');
  const [patient, setPatient] = useState('');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [step, setStep] = useState(pick?.time ? 3 : initialDoctor ? 2 : presetSpec ? 1 : 0);
  useEffect(() => clearPick(), []); // the picked slot is consumed once
  const [doneId, setDoneId] = useState<string | null>(null);
  const d = doctor ? doc(doctor) : null;
  const labels = ['الاختصاص', 'الطبيب', 'الوقت', 'المريض'];
  const booked = appts.find((a) => a.id === doneId);
  const canNext = [!!spec, !!doctor, !!date && !!time, patient.trim().length > 1 && /^09\d{8}$/.test(phone)][step];
  const move = (n: number) => {
    setStep(n);
  };

  if (doneId && d)
    return (
      <section className={w.success}>
        <h1 className={w.h1}>حُجز الموعد</h1>
        <div className={w.slip}>
          <h2>{info.name}</h2>
          <dl className={w.dl}>
            <dt>رمز الحجز</dt>
            <dd className={w.num}>{booked ? bookingCode(booked, appts) : ''}</dd>
            <dt>الطبيب</dt>
            <dd>{d.name}</dd>
            <dt>التاريخ</dt>
            <dd>{longDate(date)}</dd>
            <dt>وقت الحضور</dt>
            <dd className={w.num}>{time}</dd>
            <dt>المريض</dt>
            <dd>{patient}</dd>
            <dt>أجرة الكشف</dt>
            <dd className={w.num}>{money(d.fee)}</dd>
          </dl>
        </div>
        <div className={w.actions}>
          <button className={w.btn} onClick={() => downloadIcs(d, date, time, doneId, `${info.name}، ${info.address}`)}>
            أضف إلى التقويم
          </button>
          <Link to={href('mine')} go={() => go('mine')} className={w.btnPrimary}>
            مواعيدي
          </Link>
        </div>
      </section>
    );

  return (
    <section className={w.wizard}>
      <h1 className={w.h1}>حجز موعد</h1>
      <ol className={w.steps}>
        {labels.map((l, i) => (
          <li key={l}>
            <button aria-current={i === step ? 'step' : undefined} disabled={i > step} onClick={() => move(i)}>
              <span className={w.num}>{i + 1}.</span> {l}
            </button>
          </li>
        ))}
      </ol>

      <div className={w.wizBody}>
        <div>
          {step === 0 && (
            <fieldset className={w.radios}>
              <legend className={w.h2}>الاختصاص</legend>
              {specs.map((sp) => (
                <label key={sp.id}>
                  <input
                    type="radio"
                    name="spec"
                    checked={spec === sp.id}
                    onChange={() => {
                      setSpec(sp.id);
                      if (doctor && doc(doctor).spec !== sp.id) setDoctor(null);
                    }}
                  />
                  <span>{sp.label}</span>
                  <small>{doctorCount(doctors.filter((x) => x.spec === sp.id).length)}</small>
                </label>
              ))}
            </fieldset>
          )}
          {step === 1 && spec && (
            <fieldset className={w.radios}>
              <legend className={w.h2}>أطباء {specOf(spec).label}</legend>
              {doctors
                .filter((x) => x.spec === spec)
                .map((x) => (
                  <label key={x.id}>
                    <input
                      type="radio"
                      name="doctor"
                      checked={doctor === x.id}
                      onChange={() => {
                        setDoctor(x.id);
                        setDate('');
                        setTime('');
                      }}
                    />
                    <span>
                      <b>{x.name}</b>
                      <small>{x.title}</small>
                      <small>أقرب وقت: {freeText(nextFree(x, isTaken))}</small>
                    </span>
                    <small className={w.num}>{money(x.fee)}</small>
                  </label>
                ))}
              {!doctors.some((x) => x.spec === spec) && <p className={w.muted}>لا طبيب في هذا الاختصاص.</p>}
            </fieldset>
          )}
          {step === 2 && d && (
            <>
              <h2 className={w.h2}>اليوم والساعة</h2>
              <div className={w.whenGrid}>
                <Calendar value={date} onChange={(v) => (setDate(v), setTime(''))} allowed={(x) => d.days.includes(dow(x))} />
                <div className={w.slotBox}>
                  {date ? (
                    <>
                      <p className={w.slotDate}>{longDate(date)}</p>
                      <Slots d={d.id} date={date} value={time} onChange={setTime} isTaken={isTaken} />
                    </>
                  ) : (
                    <p className={w.muted}>اختر يوم دوام من التقويم لعرض الأوقات.</p>
                  )}
                </div>
              </div>
            </>
          )}
          {step === 3 && d && (
            <>
              <h2 className={w.h2}>بيانات المريض</h2>
              <div className={w.confirmGrid}>
                <div className={w.stack}>
                  <label className={w.field}>
                    <span>اسم المريض</span>
                    <input className={w.input} value={patient} onChange={(e) => setPatient(e.target.value)} placeholder="الاسم الكامل" autoFocus />
                  </label>
                  <label className={w.field}>
                    <span>رقم الجوال</span>
                    <input className={w.input} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="09XXXXXXXX" dir="ltr" inputMode="numeric" />
                    {phone.length > 0 && !/^09\d{8}$/.test(phone) && <small className={w.err}>10 أرقام تبدأ بـ 09</small>}
                  </label>
                  <label className={w.field}>
                    <span>سبب الزيارة (اختياري)</span>
                    <textarea className={w.input} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="يساعد الطبيب على التحضير" />
                  </label>
                </div>
                <dl className={`${w.dl} ${w.recap}`}>
                  <dt>الطبيب</dt>
                  <dd>{d.name}</dd>
                  <dt>التاريخ</dt>
                  <dd>{longDate(date)}</dd>
                  <dt>الساعة</dt>
                  <dd>
                    <span className={w.num}>{time}</span>، مدة الدور 30 دقيقة
                  </dd>
                  <dt>المكان</dt>
                  <dd>
                    {info.name}، {info.address}
                  </dd>
                  <dt>أجرة الكشف</dt>
                  <dd>
                    <span className={w.num}>{money(d.fee)}</span> تُدفع في العيادة
                  </dd>
                </dl>
              </div>
            </>
          )}
        </div>
      </div>

      <div className={w.wizFoot}>
        <button className={w.btn} disabled={step === 0} onClick={() => move(step - 1)}>
          رجوع
        </button>
        <span className={w.wizHint}>{d && step >= 2 ? `${d.name}${date ? ` · ${longDate(date)}` : ''}${time ? ` · ${time}` : ''}` : `الخطوة ${step + 1} من 4`}</span>
        {step < 3 ? (
          <button className={w.btnPrimary} disabled={!canNext} onClick={() => move(step + 1)}>
            التالي
          </button>
        ) : (
          <button
            className={w.btnPrimary}
            disabled={!canNext}
            onClick={() => d && setDoneId(onBook({ doctor: d.id, date, time, patient: patient.trim(), phone, reason: reason.trim() }))}
          >
            ثبّت الحجز
          </button>
        )}
      </div>
    </section>
  );
}

function download(name: string, type: string, body: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function downloadIcs(d: Doctor, date: string, time: string, id: string, place: string) {
  const stamp = (t: string) => `${date.replace(/-/g, '')}T${t.replace(':', '')}00`;
  const end = Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + 30;
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mawid//AR', 'BEGIN:VEVENT', `UID:${id}-${date}@mawid`, `DTSTAMP:${now}`, `DTSTART:${stamp(time)}`, `DTEND:${stamp(`${pad(Math.floor(end / 60))}:${pad(end % 60)}`)}`, `SUMMARY:موعد مع ${d.name}`, `LOCATION:${place}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  download('mawid.ics', 'text/calendar', ics);
}

/* ───────── ملف الطبيب ───────── */
function DoctorPage({ d, go, isTaken, onPick }: { d: Doctor; go: Go; isTaken: IsTaken; onPick: (p: Pick) => void }) {
  const nextDays = Array.from({ length: 14 }, (_, i) => addDays(t0, i)).filter((x) => d.days.includes(dow(x))).slice(0, 5);
  const [day, setDay] = useState(nextDays[0]);
  const free = day ? SLOTS.filter((t) => !isTaken(d.id, day, t)) : [];
  const book = (time: string) => {
    onPick({ doctor: d.id, date: day ?? '', time });
    go('book', d.id);
  };
  return (
    <section className={w.profile}>
      <div className={w.head}>
        <h1 className={w.h1}>{d.name}</h1>
        <p>{d.title}</p>
        <p className={w.muted}>
          أجرة الكشف <span className={w.num}>{money(d.fee)}</span>
          {d.years > 0 && ` · الخبرة ${arCount(d.years, 'سنة واحدة', 'سنتان', 'سنوات', 'سنة')}`}
          {d.langs.length > 0 && ` · ${d.langs.join('، ')}`}
        </p>
      </div>
      <div className={w.block}>
        <h2 className={w.h2}>المواعيد المتاحة</h2>
        <div className={w.dayChips}>
          {nextDays.map((x) => (
            <button key={x} aria-pressed={x === day} onClick={() => setDay(x)}>
              {weekdayShort[dow(x)]} <span className={w.num}>{at(x).getDate()}</span>
            </button>
          ))}
        </div>
        <div className={w.slots}>
          {free.map((t) => (
            <button key={t} className={w.num} onClick={() => book(t)}>
              {t}
            </button>
          ))}
        </div>
        {!free.length && <p className={w.muted}>لا وقت متاح في هذا اليوم.</p>}
        <button className={w.btnPrimary} onClick={() => book('')}>
          اختر يوماً آخر
        </button>
      </div>
      <div>
        <h2 className={w.h2}>عن الطبيب</h2>
        {d.about && <p>{d.about}</p>}
        <p className={w.muted}>أيام الدوام: {daysText(d.days)}</p>
      </div>
    </section>
  );
}

/* ───────── مواعيدي ───────── */
function Mine({ appts, isTaken, onCancel, onMove, go, href }: { appts: Appt[]; isTaken: IsTaken; onCancel: (id: string) => void; onMove: (id: string, date: string, time: string) => void; go: Go; href: Href }) {
  const [tab, setTab] = useState<'up' | 'past'>('up');
  const [moving, setMoving] = useState<Appt | null>(null);
  const [cancel, setCancel] = useState<Appt | null>(null);
  const { doc } = useClinic();
  const up = appts.filter(isUpcoming).sort(byWhen);
  const past = appts.filter((a) => !isUpcoming(a)).sort((a, b) => byWhen(b, a));
  const list = tab === 'up' ? up : past;
  return (
    <section className={w.section}>
      <div className={w.spread}>
        <h1 className={w.h1}>مواعيدي</h1>
        <div className={w.segmented}>
          <button aria-pressed={tab === 'up'} onClick={() => setTab('up')}>
            القادمة ({up.length})
          </button>
          <button aria-pressed={tab === 'past'} onClick={() => setTab('past')}>
            السابقة ({past.length})
          </button>
        </div>
      </div>
      {list.length ? (
        <div className={w.tableWrap}>
          <table className={`${w.table} ${w.mineTable}`}>
            <thead>
              <tr>
                <th>التاريخ</th>
                <th>الساعة</th>
                <th>الطبيب</th>
                <th>المريض</th>
                <th>الحالة</th>
                <th aria-label="إجراءات" />
              </tr>
            </thead>
            <tbody>
              {list.map((a) => {
                const d = doc(a.doctor);
                const days = Math.round((at(a.date).getTime() - at(t0).getTime()) / 86_400_000);
                const when = days === 0 ? 'اليوم' : days === 1 ? 'غداً' : `بعد ${arCount(days, 'يوم', 'يومين', 'أيام', 'يوماً')}`;
                return (
                  <tr key={a.id} className={a.status === 'cancelled' ? w.off : undefined}>
                    <td>{longDate(a.date)}</td>
                    <td>
                      <span className={w.num}>{a.time}</span>
                    </td>
                    <td className={w.cellMain}>
                      {d.name}
                      <small>{d.title}</small>
                    </td>
                    <td className={w.cellMain}>
                      {a.patient}
                      {a.reason && <small>{a.reason}</small>}
                    </td>
                    <td>
                      <span className={w['st_' + a.status]}>{tab === 'up' && a.status === 'booked' ? when : statusLabel[a.status]}</span>
                    </td>
                    <td className={w.cellAct}>
                      {tab === 'past' ? (
                        <Link to={href('book', d.id)} go={() => go('book', d.id)} className={w.btn}>
                          احجز ثانية
                        </Link>
                      ) : a.status === 'booked' ? (
                        <div className={w.actions}>
                          <button className={w.btn} onClick={() => setMoving(a)}>
                            أجّل
                          </button>
                          <button className={w.btnDanger} onClick={() => setCancel(a)}>
                            ألغِ
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={w.empty}>
          <p>{tab === 'up' ? 'لا مواعيد قادمة.' : 'لا مواعيد سابقة.'}</p>
          <Link to={href('book')} go={() => go('book')} className={w.btnPrimary}>
            احجز موعداً
          </Link>
        </div>
      )}
      {moving && <Reschedule a={moving} isTaken={isTaken} onClose={() => setMoving(null)} onSave={(dt, tm) => (onMove(moving.id, dt, tm), setMoving(null))} />}
      {cancel && (
        <Dialog title="إلغاء الموعد؟" onClose={() => setCancel(null)}>
          <p className={w.muted}>
            موعدك مع <b>{doc(cancel.doctor).name}</b> يوم {longDate(cancel.date)} الساعة {cancel.time}. يصبح الوقت متاحاً لمريض آخر.
          </p>
          <div className={w.row} style={{ justifyContent: 'flex-end', marginTop: 18 }}>
            <button className={w.btn} onClick={() => setCancel(null)}>
              تراجع
            </button>
            <button className={w.btnDanger} onClick={() => (onCancel(cancel.id), setCancel(null))}>
              ألغِ الموعد
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function Reschedule({ a, isTaken, onClose, onSave }: { a: Appt; isTaken: IsTaken; onClose: () => void; onSave: (d: string, t: string) => void }) {
  const { doc } = useClinic();
  const d = doc(a.doctor);
  const [date, setDate] = useState(a.date);
  const [time, setTime] = useState(a.time);
  return (
    <Dialog title={`تأجيل الموعد: ${d.name}`} onClose={onClose}>
      <div className={w.stack}>
        <Calendar value={date} onChange={(v) => (setDate(v), setTime(''))} allowed={(x) => d.days.includes(dow(x))} />
        <Slots d={d.id} date={date} value={time} onChange={setTime} isTaken={isTaken} except={a.id} />
        <div className={w.row} style={{ justifyContent: 'flex-end' }}>
          <button className={w.btn} onClick={onClose}>
            تراجع
          </button>
          <button className={w.btnPrimary} disabled={!time || (date === a.date && time === a.time)} onClick={() => onSave(date, time)}>
            أجّل
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/* ───────── لوحة العيادة: عمود لكل طبيب ───────── */
const statusLabel: Record<Appt['status'], string> = { booked: 'محجوز', waiting: 'بالانتظار', in: 'عند الطبيب', done: 'حضر', noshow: 'لم يحضر', cancelled: 'ملغى' };
const nextStatus: Partial<Record<Appt['status'], Appt['status']>> = { booked: 'waiting', waiting: 'in', in: 'done' };
const nextLabel: Partial<Record<Appt['status'], string>> = { booked: 'حضر', waiting: 'أدخِل', in: 'أنهِ' };

function DayPicker({ day, setDay }: { day: string; setDay: (d: string) => void }) {
  return (
    <div className={w.dayNav}>
      <button className={`${w.btn} ${w.tap}`} onClick={() => setDay(addDays(day, -1))} aria-label="اليوم السابق">
        <Icon name="arrowR" size={16} />
      </button>
      <input className={w.input} type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="التاريخ" />
      <button className={`${w.btn} ${w.tap}`} onClick={() => setDay(addDays(day, 1))} aria-label="اليوم التالي">
        <Icon name="arrowL" size={16} />
      </button>
    </div>
  );
}

function reminder(a: Appt, d: Doctor, info: ClinicInfo) {
  return `تذكير بموعد ${a.patient} مع ${d.name} يوم ${longDate(a.date)} الساعة ${a.time}. العنوان: ${[info.name, info.address].filter(Boolean).join('، ')}.`;
}
function copyReminder(text: string, show: Show) {
  if (!navigator.clipboard) return show('تعذّر النسخ من هذا المتصفح', 'err');
  navigator.clipboard.writeText(text).then(
    () => show('نُسخ نص التذكير'),
    () => show('تعذّر النسخ من هذا المتصفح', 'err'),
  );
}

function Clinic({ appts, patch, add, isTaken, go, href, show }: { appts: Appt[]; patch: (id: string, c: Partial<Appt>) => void; add: (a: NewAppt) => string; isTaken: IsTaken; go: Go; href: Href; show: Show }) {
  const { info, doctors, doc } = useClinic();
  const [day, setDay] = useState(t0);
  const [filter, setFilter] = useState('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  // every half hour gets a ruled line, including the ones that cannot be booked
  const lines = Array.from({ length: 16 }, (_, i) => 9 * 60 + i * 30);
  const today = appts.filter((a) => a.date === day);
  const live = today.filter((a) => a.status !== 'cancelled');
  const shown = today.filter((a) => filter === 'all' || a.doctor === filter).sort(byWhen);
  const open = appts.find((a) => a.id === openId);
  const count = (st: Appt['status']) => live.filter((a) => a.status === st).length;
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // the slot may have been booked again since a cancellation
  const slotReused = (a: Appt) => a.status === 'cancelled' && appts.some((x) => x.id !== a.id && x.doctor === a.doctor && x.date === a.date && x.time === a.time && x.status !== 'cancelled');
  const setStatus = (a: Appt, status: Appt['status']) => {
    patch(a.id, { status, prev: a.status });
    show(`${a.patient}: ${statusLabel[status]}`);
  };

  return (
    <section className={w.section}>
      <div className={w.spread} style={{ flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className={w.h1}>لوحة العيادة</h1>
          <p className={w.muted}>
            {longDate(day)} · {info.name}
          </p>
        </div>
        <div className={w.actions}>
          <button className={`${w.btnPrimary} ${w.tap}`} disabled={!doctors.length} onClick={() => setPhoneOpen(true)}>
            حجز هاتفي
          </button>
          <Link to={href('sheet', day)} go={() => go('sheet', day)} className={`${w.btn} ${w.tap}`}>
            ورقة اليوم
          </Link>
          <Link to={href('setup')} go={() => go('setup')} className={`${w.btn} ${w.tap}`}>
            بيانات العيادة
          </Link>
        </div>
      </div>
      <div className={w.filters}>
        <DayPicker day={day} setDay={setDay} />
        <label className={w.field}>
          <span>الطبيب</span>
          <select className={w.input} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">كل الأطباء</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!doctors.length ? (
        <div className={w.empty}>
          <p>أضف طبيباً لبدء الحجز.</p>
          <Link to={href('setup')} go={() => go('setup')} className={w.btnPrimary}>
            أضف طبيباً
          </Link>
        </div>
      ) : (
        <>
          {!shown.length && <p className={w.muted}>لا مواعيد في هذا اليوم.</p>}
          <ol className={w.register} aria-label="دفتر المواعيد">
            {lines.map((m) => (
              <li key={m}>
                <span className={`${w.time} ${w.num}`}>
                  {pad(Math.floor(m / 60))}:{pad(m % 60)}
                </span>
                <div className={w.entries}>
                  {shown
                    .filter((a) => minutes(a.time) >= m && minutes(a.time) < m + 30)
                    .map((a) => (
                      <button key={a.id} className={`${w.entry} ${a.status === 'cancelled' ? w.off : ''}`} onClick={() => setOpenId(a.id)}>
                        <b>{a.patient}</b>
                        <span>{doc(a.doctor).name}</span>
                        <span className={w['st_' + a.status]}>{statusLabel[a.status]}</span>
                      </button>
                    ))}
                </div>
                {day === t0 && nowMin >= m && nowMin < m + 30 && <i className={w.nowLine} style={{ top: `${((nowMin - m) / 30) * 100}%` }} aria-hidden="true" />}
              </li>
            ))}
          </ol>
          <p className={w.totals}>
            المواعيد <span className={w.num}>{live.length}</span> · محجوز <span className={w.num}>{count('booked')}</span> · بالانتظار <span className={w.num}>{count('waiting')}</span> · عند الطبيب <span className={w.num}>{count('in')}</span> · حضر{' '}
            <span className={w.num}>{count('done')}</span> · لم يحضر <span className={w.num}>{count('noshow')}</span>
          </p>
        </>
      )}
      {open && (
        <Dialog title={open.patient} onClose={() => setOpenId(null)}>
          <p>
            {doc(open.doctor).name} · <span className={w.num}>{open.time}</span> · {statusLabel[open.status]}
          </p>
          <p className={w.muted}>
            {open.reason || 'كشف'} · <span dir="ltr">{open.phone || 'لا يوجد رقم'}</span>
          </p>
          {!!open.due && <p>غير مدفوع: {money(open.due, 2)}</p>}
          <div className={w.actions} style={{ marginTop: 16 }}>
            {/* attendance can only be recorded once the day has arrived */}
            {open.date <= t0 && nextStatus[open.status] && (
              <button className={`${w.btnPrimary} ${w.tap}`} onClick={() => setStatus(open, nextStatus[open.status]!)}>
                {nextLabel[open.status]}
              </button>
            )}
            {(open.status === 'booked' || open.status === 'waiting') && (
              <>
                {open.date <= t0 && (
                  <button className={`${w.btn} ${w.tap}`} onClick={() => setStatus(open, 'noshow')}>
                    لم يحضر
                  </button>
                )}
                <button className={`${w.btnDanger} ${w.tap}`} onClick={() => (setStatus(open, 'cancelled'), setOpenId(null))}>
                  ألغِ
                </button>
              </>
            )}
            {open.prev && (
              <button disabled={slotReused(open)} className={`${w.btn} ${w.tap}`} onClick={() => (patch(open.id, { status: open.prev, prev: undefined }), show('أُعيدت الحالة السابقة'))}>
                تراجع
              </button>
            )}
            <button className={`${w.btn} ${w.tap}`} onClick={() => copyReminder(reminder(open, doc(open.doctor), info), show)}>
              انسخ تذكير واتساب
            </button>
          </div>
        </Dialog>
      )}
      {phoneOpen && (
        <PhoneBooking
          day={day < t0 ? t0 : day}
          isTaken={isTaken}
          onClose={() => setPhoneOpen(false)}
          onSave={(a) => {
            add(a);
            setDay(a.date);
            setPhoneOpen(false);
            show('حُجز الموعد');
          }}
        />
      )}
    </section>
  );
}

function PhoneBooking({ day, isTaken, onClose, onSave }: { day: string; isTaken: IsTaken; onClose: () => void; onSave: (a: NewAppt) => void }) {
  const { doctors } = useClinic();
  const [doctor, setDoctor] = useState((doctors.find((d) => d.days.includes(dow(day))) ?? doctors[0])?.id ?? '');
  const [date, setDate] = useState(day);
  const [time, setTime] = useState('');
  const [patient, setPatient] = useState('');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const works = doctors.find((d) => d.id === doctor)?.days.includes(dow(date));
  const free = works ? SLOTS.filter((t) => !isTaken(doctor, date, t)) : [];
  const badPhone = phone !== '' && !/^09\d{8}$/.test(phone);
  const ok = free.includes(time) && patient.trim().length > 1 && !badPhone;
  return (
    <Dialog title="حجز هاتفي" onClose={onClose}>
      <form
        className={w.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onSave({ doctor, date, time, patient: patient.trim(), phone, reason: reason.trim() });
        }}
      >
        <label className={w.field}>
          <span>الطبيب</span>
          <select className={w.input} value={doctor} onChange={(e) => (setDoctor(e.target.value), setTime(''))}>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className={w.field}>
          <span>التاريخ</span>
          <input className={w.input} type="date" min={t0} value={date} onChange={(e) => e.target.value && (setDate(e.target.value), setTime(''))} />
        </label>
        <label className={w.field}>
          <span>الوقت المتاح</span>
          <select className={w.input} value={time} onChange={(e) => setTime(e.target.value)} disabled={!free.length}>
            <option value="">{free.length ? 'اختر الساعة' : 'لا وقت متاح في هذا اليوم'}</option>
            {free.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className={w.field}>
          <span>اسم المريض</span>
          <input className={w.input} value={patient} onChange={(e) => setPatient(e.target.value)} />
        </label>
        <label className={w.field}>
          <span>رقم الجوال (اختياري)</span>
          <input className={w.input} dir="ltr" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />
          {badPhone && <small className={w.err}>10 أرقام تبدأ بـ 09</small>}
        </label>
        <label className={w.field}>
          <span>سبب الزيارة (اختياري)</span>
          <input className={w.input} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <button type="submit" className={`${w.btnPrimary} ${w.tap}`} disabled={!ok}>
          ثبّت
        </button>
      </form>
    </Dialog>
  );
}

/* ───────── ورقة اليوم ───────── */
function DaySheet({ appts, initialDay, go, href, show }: { appts: Appt[]; initialDay: string; go: Go; href: Href; show: Show }) {
  const { info, doc } = useClinic();
  const [day, setDay] = useState(/^\d{4}-\d{2}-\d{2}$/.test(initialDay) ? initialDay : t0);
  const rows = appts.filter((a) => a.date === day && a.status !== 'cancelled').sort(byWhen);
  const ids = [...new Set(rows.map((a) => a.doctor))];
  const exportCsv = () => {
    // a leading quote stops spreadsheet apps from running typed text as a formula
    const cell = (v: string) => `"${v.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const table = [['التاريخ', 'الساعة', 'الطبيب', 'المريض', 'الجوال', 'السبب', 'الحالة'], ...rows.map((a) => [a.date, a.time, doc(a.doctor).name, a.patient, a.phone, a.reason, statusLabel[a.status]])];
    download(`mawid-${day}.csv`, 'text/csv;charset=utf-8', '\uFEFF' + table.map((r) => r.map(cell).join(',')).join('\r\n'));
  };
  return (
    <section className={w.section}>
      <div>
        <h1 className={w.h1}>ورقة اليوم</h1>
        <p className={w.muted}>
          {info.name} · {longDate(day)}
        </p>
      </div>
      <div className={`${w.actions} ${w.noPrint}`}>
        <DayPicker day={day} setDay={setDay} />
        <button className={`${w.btnPrimary} ${w.tap}`} disabled={!rows.length} onClick={() => window.print()}>
          اطبع
        </button>
        <button className={`${w.btn} ${w.tap}`} disabled={!rows.length} onClick={exportCsv}>
          تصدير CSV
        </button>
        <Link to={href('clinic')} go={() => go('clinic')} className={`${w.btn} ${w.tap}`}>
          لوحة العيادة
        </Link>
      </div>
      {!rows.length && <p className={w.muted}>لا مواعيد في هذا اليوم.</p>}
      {ids.map((id) => (
        <div key={id} className={w.sheetBlock}>
          <h2 className={w.h2}>{doc(id).name}</h2>
          <div className={w.tableWrap}>
          <table className={`${w.table} ${w.sheetTable}`}>
            <thead>
              <tr>
                <th>الساعة</th>
                <th>المريض</th>
                <th>الجوال</th>
                <th>السبب</th>
                <th>الحالة</th>
                <th className={w.noPrint}>تذكير</th>
              </tr>
            </thead>
            <tbody>
              {rows
                .filter((a) => a.doctor === id)
                .map((a) => (
                  <tr key={a.id}>
                    <td className={w.num}>{a.time}</td>
                    <td>{a.patient}</td>
                    <td dir="ltr">{a.phone || 'لا يوجد رقم'}</td>
                    <td>{a.reason || 'كشف'}</td>
                    <td>{statusLabel[a.status]}</td>
                    <td className={w.noPrint}>
                      <button className={`${w.btn} ${w.tap}`} onClick={() => copyReminder(reminder(a, doc(id), info), show)}>
                        انسخ تذكير واتساب
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          </div>
        </div>
      ))}
    </section>
  );
}

/* ───────── بيانات العيادة ───────── */
function Setup({ setInfo }: { setInfo: (i: ClinicInfo) => void }) {
  const { info, doctors } = useClinic();
  const [removing, setRemoving] = useState<Doctor | null>(null);
  const [name, setName] = useState('');
  const [spec, setSpec] = useState<Spec>('heart');
  const [fee, setFee] = useState('');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const toggle = (list: number[], k: number) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const edit = (id: string, change: Partial<Doctor>) => setInfo({ ...info, doctors: doctors.map((d) => (d.id === id ? { ...d, ...change } : d)) });
  const ok = name.trim().length > 1 && Number(fee) > 0 && days.length > 0;
  const checks = (value: number[], onToggle: (k: number) => void, who: string) => (
    <fieldset className={w.dayChecks}>
      <legend>أيام {who}</legend>
      {weekdayShort.map((n, k) => (
        <label key={n}>
          <input type="checkbox" checked={value.includes(k)} onChange={() => onToggle(k)} /> {n}
        </label>
      ))}
    </fieldset>
  );
  return (
    <section className={w.section}>
      <h1 className={w.h1}>بيانات العيادة</h1>
      <p className={w.muted}>تُحفظ البيانات في هذا المتصفح فقط.</p>
      <div className={w.formGrid}>
        {(
          [
            ['name', 'اسم العيادة'],
            ['address', 'العنوان'],
            ['phone', 'الهاتف'],
            ['hours', 'الدوام'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className={w.field}>
            <span>{label}</span>
            <input className={w.input} value={info[key]} onChange={(e) => setInfo({ ...info, [key]: e.target.value })} />
          </label>
        ))}
      </div>
      <h2 className={w.h2}>الأطباء</h2>
      {!doctors.length && <p className={w.muted}>لا أطباء بعد. أضف أول طبيب من النموذج أدناه.</p>}
      {doctors.map((d) => (
        <div key={d.id} className={w.setupRow}>
          <label className={w.field}>
            <span>الاسم</span>
            <input className={w.input} value={d.name} onChange={(e) => edit(d.id, { name: e.target.value })} />
          </label>
          <label className={w.field}>
            <span>أجرة الكشف (ل.س)</span>
            <input className={w.input} type="number" min={0} value={d.fee} onChange={(e) => edit(d.id, { fee: Math.max(0, Number(e.target.value)) })} />
          </label>
          {checks(d.days, (k) => edit(d.id, { days: toggle(d.days, k) }), d.name)}
          <button className={`${w.btnDanger} ${w.tap}`} onClick={() => setRemoving(d)}>
            احذف
          </button>
        </div>
      ))}
      <form
        className={w.setupRow}
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          const doctor: Doctor = { id: `own-${uid()}`, name: name.trim(), spec, title: specOf(spec).label, years: 0, fee: Number(fee), days, about: '', langs: [] };
          setInfo({ ...info, doctors: [...doctors, doctor] });
          setName('');
          setFee('');
        }}
      >
        <label className={w.field}>
          <span>اسم الطبيب الجديد</span>
          <input className={w.input} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={w.field}>
          <span>الاختصاص</span>
          <select className={w.input} value={spec} onChange={(e) => setSpec(e.target.value as Spec)}>
            {specs.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label className={w.field}>
          <span>أجرة الكشف (ل.س)</span>
          <input className={w.input} type="number" min={1} value={fee} onChange={(e) => setFee(e.target.value)} />
        </label>
        {checks(days, (k) => setDays(toggle(days, k)), 'الطبيب الجديد')}
        <button type="submit" className={`${w.btnPrimary} ${w.tap}`} disabled={!ok}>
          أضف طبيباً
        </button>
      </form>
      {removing && (
        <Dialog title="حذف الطبيب" onClose={() => setRemoving(null)}>
          <p className={w.muted}>يُحذف {removing.name} من قائمة الأطباء. تبقى مواعيده في الدفتر باسم «طبيب غير مسجّل».</p>
          <div className={w.actions} style={{ marginTop: 18 }}>
            <button className={`${w.btn} ${w.tap}`} onClick={() => setRemoving(null)}>
              تراجع
            </button>
            <button
              className={`${w.btnDanger} ${w.tap}`}
              onClick={() => {
                setInfo({ ...info, doctors: doctors.filter((x) => x.id !== removing.id) });
                setRemoving(null);
              }}
            >
              احذف
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
