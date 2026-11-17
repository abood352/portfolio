import '@fontsource/reem-kufi/500.css';
import '@fontsource/reem-kufi/600.css';
import '@fontsource/reem-kufi/700.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from '../icons';
import { addDays, fmt, monthName, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import w from './mawid.module.css';

/* ───────── البيانات التجريبية ───────── */
const specs = [
  { id: 'heart', label: 'القلب', d: 'M12 20s-7-4.5-8.6-9C2.2 7.6 4.3 5 7.2 5c1.9 0 3.3 1 4.8 2.7C13.5 6 14.9 5 16.8 5c2.9 0 5 2.6 3.8 6-1.6 4.5-8.6 9-8.6 9zM6 12h3l1.5-2.5 2 5 1.5-2.5h4' },
  { id: 'teeth', label: 'الأسنان', d: 'M7 3c-2.5 0-4 2-4 4.5 0 3 1.5 4.5 2 7.5.5 3 1 6 2.5 6s1.5-4 2.5-6c.5-1 1.5-1 2 0 1 2 1 6 2.5 6s2-3 2.5-6c.5-3 2-4.5 2-7.5C21 5 19.5 3 17 3c-2 0-3 1-5 1S9 3 7 3z' },
  { id: 'eye', label: 'العيون', d: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z' },
  { id: 'kids', label: 'الأطفال', d: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM9 6.5h.01M15 6.5h.01M10 8.5c1 .8 3 .8 4 0M5 21v-2a7 7 0 0 1 14 0v2' },
  { id: 'skin', label: 'الجلدية', d: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11zM10 14a2 2 0 0 0 2 2' },
  { id: 'bone', label: 'العظام', d: 'M7 4a2.5 2.5 0 0 0-2 4L16 19a2.5 2.5 0 1 0 4-2 2.5 2.5 0 1 0-3-3L8 5a2.5 2.5 0 0 0-1-1zM4 7.5a2.5 2.5 0 0 1 3.5-3.5' },
] as const;
type Spec = (typeof specs)[number]['id'];

interface Doctor {
  id: string;
  name: string;
  spec: Spec;
  title: string;
  years: number;
  rating: number;
  reviews: number;
  fee: number;
  days: number[];
  hue: string;
  about: string;
  langs: string[];
}
const doctors: Doctor[] = [
  { id: 'dr1', name: 'د. ريم الأتاسي', spec: 'heart', title: 'استشارية أمراض القلب والأوعية', years: 18, rating: 4.9, reviews: 412, fee: 60000, days: [0, 1, 3, 6], hue: '#0e7c86', about: 'خبرة طويلة في تخطيط القلب بالجهد والإيكو، وتهتم بالوقاية ومتابعة ضغط الدم والكولسترول.', langs: ['العربية', 'الإنجليزية'] },
  { id: 'dr2', name: 'د. سامر الخطيب', spec: 'teeth', title: 'أخصائي تقويم وتجميل الأسنان', years: 11, rating: 4.8, reviews: 530, fee: 40000, days: [0, 2, 4, 6], hue: '#5b6cc9', about: 'تقويم شفاف وتبييض وقشور خزفية، بأسلوب هادئ يناسب من يخاف من عيادة الأسنان.', langs: ['العربية', 'الفرنسية'] },
  { id: 'dr3', name: 'د. لينا حداد', spec: 'eye', title: 'جراحة العيون والليزك', years: 14, rating: 4.7, reviews: 288, fee: 50000, days: [1, 2, 3], hue: '#2f8f6a', about: 'فحوص النظر الشاملة وجراحات الساد والليزك، مع متابعة دقيقة بعد العمليات.', langs: ['العربية', 'الإنجليزية'] },
  { id: 'dr4', name: 'د. عمر النوري', spec: 'kids', title: 'طب الأطفال وحديثي الولادة', years: 9, rating: 4.9, reviews: 690, fee: 35000, days: [0, 1, 2, 3, 4, 6], hue: '#e08a2c', about: 'متابعة النمو واللقاحات والتغذية، وعيادة صديقة للأطفال بغرفة ألعاب للانتظار.', langs: ['العربية'] },
  { id: 'dr5', name: 'د. هالة المصري', spec: 'skin', title: 'الأمراض الجلدية والتجميل', years: 12, rating: 4.6, reviews: 350, fee: 45000, days: [2, 3, 4], hue: '#c2547a', about: 'علاج حب الشباب والتصبغات وتساقط الشعر، وإجراءات تجميلية غير جراحية.', langs: ['العربية', 'الإنجليزية'] },
  { id: 'dr6', name: 'د. باسل العظمة', spec: 'bone', title: 'جراحة العظام والمفاصل', years: 20, rating: 4.8, reviews: 240, fee: 55000, days: [0, 3, 6], hue: '#6a5acd', about: 'إصابات الملاعب والركبة والعمود الفقري، وخطط علاج طبيعي بعد العمليات.', langs: ['العربية', 'الألمانية'] },
  { id: 'dr7', name: 'د. نور السباعي', spec: 'heart', title: 'أخصائية قلب أطفال', years: 8, rating: 4.7, reviews: 156, fee: 50000, days: [1, 4], hue: '#d06a4a', about: 'تشخيص العيوب الخلقية عند الأطفال ومتابعتها بالإيكو.', langs: ['العربية'] },
];
const reviews = [
  { n: 'أم خالد', r: 5, t: 'دقيقة بالموعد، وشرحت لنا كل شي بهدوء.' },
  { n: 'محمد', r: 5, t: 'ما انتظرت أكتر من خمس دقايق، والعيادة نظيفة جداً.' },
  { n: 'سلمى', r: 4, t: 'تجربة ممتازة، بس الموقف صعب شوي.' },
];

interface Appt {
  id: string;
  doctor: string;
  date: string;
  time: string;
  patient: string;
  phone: string;
  reason: string;
  status: 'booked' | 'cancelled' | 'waiting' | 'in' | 'done';
}

const SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00'];
const t0 = todayIso();
const dow = (iso: string) => (new Date(iso).getDay() + 1) % 7; // 0 = السبت
const weekdayShort = ['سبت', 'أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];
const longDate = (iso: string) => new Date(iso).toLocaleDateString('ar-SY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
const money = (n: number) => `${fmt(n)} ل.س`;
const doc = (id: string) => doctors.find((d) => d.id === id)!;
const specOf = (id: Spec) => specs.find((x) => x.id === id)!;
/** أوقات محجوزة لدى الطبيب: ثابتة لكل يوم كي لا تتبدل مع إعادة الرسم */
const takenSeed = (d: string, date: string, t: string) => (d.charCodeAt(2) * 7 + new Date(date).getDate() * 3 + SLOTS.indexOf(t) * 5) % 9 < 3;

const seedAppts: Appt[] = [
  { id: 'a1', doctor: 'dr4', date: addDays(t0, 3), time: '10:30', patient: 'يزن (ابني)', phone: '0944123456', reason: 'لقاح الشهر التاسع', status: 'booked' },
  { id: 'a2', doctor: 'dr2', date: addDays(t0, -20), time: '14:00', patient: 'أنا', phone: '0944123456', reason: 'تنظيف وفحص', status: 'done' },
  // جدول العيادة اليوم
  { id: 'c1', doctor: 'dr1', date: t0, time: '09:30', patient: 'أحمد الشامي', phone: '', reason: 'تخطيط قلب', status: 'done' },
  { id: 'c2', doctor: 'dr4', date: t0, time: '10:00', patient: 'جود حسن', phone: '', reason: 'متابعة نمو', status: 'done' },
  { id: 'c3', doctor: 'dr1', date: t0, time: '11:00', patient: 'منى الحلبي', phone: '', reason: 'ضغط مرتفع', status: 'in' },
  { id: 'c4', doctor: 'dr4', date: t0, time: '12:00', patient: 'كريم سليمان', phone: '', reason: 'حرارة وسعال', status: 'waiting' },
  { id: 'c5', doctor: 'dr2', date: t0, time: '13:00', patient: 'رنا عيسى', phone: '', reason: 'تقويم — شدّ', status: 'booked' },
  { id: 'c6', doctor: 'dr1', date: t0, time: '14:30', patient: 'فادي يوسف', phone: '', reason: 'إيكو', status: 'booked' },
  { id: 'c7', doctor: 'dr2', date: t0, time: '15:30', patient: 'ليلى قاسم', phone: '', reason: 'حشوة', status: 'booked' },
];
const MINE = ['a1', 'a2'];

const pages = ['home', 'book', 'doctor', 'mine', 'clinic'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { home: 'الرئيسية', book: 'حجز موعد', doctor: 'ملف الطبيب', mine: 'مواعيدي', clinic: 'لوحة العيادة' };

function Avatar({ d, size = 56 }: { d: Doctor; size?: number }) {
  const initials = d.name.replace('د. ', '').split(' ').map((p) => p.replace(/^ال/, '')[0]).join('');
  return (
    <span className={w.ava} style={{ '--hue': d.hue, width: size, height: size, fontSize: size * 0.34 } as CSSProperties} aria-hidden="true">
      {initials}
    </span>
  );
}
function SpecIcon({ id, size = 26 }: { id: Spec; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={specOf(id).d} />
    </svg>
  );
}

export default function Mawid() {
  const { page, param, go, href } = useRoute('mawid', pages, 'home');
  const [appts, setAppts] = usePersisted<Appt[]>('mawid:appts', seedAppts);
  const [mine, setMine] = usePersisted<string[]>('mawid:mine', MINE);
  const [toast, show] = useToast();
  const current = doctors.find((d) => d.id === param);
  useTitle(`${page === 'doctor' && current ? current.name : pageTitle[page]} — موعد`);

  const isTaken = (d: string, date: string, t: string, except?: string) =>
    takenSeed(d, date, t) || appts.some((a) => a.id !== except && a.doctor === d && a.date === date && a.time === t && a.status !== 'cancelled');
  const myAppts = appts.filter((a) => mine.includes(a.id));
  const next = myAppts.filter((a) => a.status === 'booked' && a.date >= t0).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];

  const L = ({ to, p, children, className }: { to: Page; p?: string; children: ReactNode; className?: string }) => (
    <Link to={href(to, p)} go={() => go(to, p)} className={className} current={page === to}>
      {children}
    </Link>
  );

  return (
    <div className={w.theme}>
      <header className={w.top}>
        <L to="home" className={w.brand}>
          <span className={w.logo} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="12" cy="12" r="8" />
              <path d="M12 8v4l3 2" />
            </svg>
          </span>
          موعد
        </L>
        <nav className={w.nav}>
          <L to="home">الرئيسية</L>
          <L to="mine">
            مواعيدي {myAppts.filter((a) => a.status === 'booked' && a.date >= t0).length > 0 && <em>{myAppts.filter((a) => a.status === 'booked' && a.date >= t0).length}</em>}
          </L>
          <L to="clinic">لوحة العيادة</L>
        </nav>
        <L to="book" className={w.cta}>
          <Icon name="plus" size={16} /> احجز موعداً
        </L>
      </header>

      <main className={`${w.main} ${s.enter}`} key={page + (page === 'book' ? '' : param)}>
        {page === 'home' && <Home go={go} href={href} next={next} />}
        {page === 'doctor' && (current ? <DoctorPage d={current} go={go} isTaken={isTaken} /> : <div className={s.empty}>الطبيب غير موجود.</div>)}
        {page === 'book' && (
          <Wizard
            initialDoctor={current?.id}
            presetSpec={specs.find((x) => x.id === param)?.id}
            isTaken={isTaken}
            go={go}
            href={href}
            onBook={(a) => {
              const id = uid();
              setAppts([...appts, { ...a, id, status: 'booked' }]);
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
              setAppts(appts.map((a) => (a.id === id ? { ...a, status: 'cancelled' } : a)));
              show('أُلغي الموعد وأُبلغت العيادة');
            }}
            onMove={(id, date, time) => {
              setAppts(appts.map((a) => (a.id === id ? { ...a, date, time } : a)));
              show('تم تغيير الموعد ✓');
            }}
          />
        )}
        {page === 'clinic' && (
          <Clinic
            appts={appts.filter((a) => a.date === t0 && a.status !== 'cancelled')}
            setStatus={(id, st) => setAppts(appts.map((a) => (a.id === id ? { ...a, status: st } : a)))}
          />
        )}
      </main>
      <Toast toast={toast} />
    </div>
  );
}

type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type IsTaken = (d: string, date: string, t: string, except?: string) => boolean;

/* ───────── الرئيسية ───────── */
function Home({ go, href, next }: { go: Go; href: Href; next?: Appt }) {
  const [q, setQ] = useState('');
  const found = q.trim() ? doctors.filter((d) => d.name.includes(q.trim()) || specOf(d.spec).label.includes(q.trim()) || d.title.includes(q.trim())) : [];
  return (
    <>
      <section className={w.hero}>
        <div className={w.heroText}>
          <span className={w.kicker}>
            <i /> {doctors.length} أطباء متاحون هذا الأسبوع
          </span>
          <h1>
            موعدك عند الطبيب
            <br />
            <em>بدقيقة، بلا انتظار على الخط.</em>
          </h1>
          <p>اختر الاختصاص والطبيب، شوف الأوقات الفاضية فعلاً، واحجز. نذكّرك قبل الموعد بيوم.</p>
          <div className={w.heroSearch}>
            <Icon name="search" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم الطبيب أو الاختصاص" />
            {found.length > 0 && (
              <div className={w.suggest} role="listbox">
                {found.slice(0, 4).map((d) => (
                  <Link key={d.id} to={href('doctor', d.id)} go={() => go('doctor', d.id)}>
                    <Avatar d={d} size={36} />
                    <span>
                      <b>{d.name}</b>
                      <small>{d.title}</small>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className={w.heroArt} aria-hidden="true">
          <div className={w.floatCard} style={{ '--d': '0s' } as CSSProperties}>
            <Avatar d={doctors[0]} size={44} />
            <span>
              <b>{doctors[0].name}</b>
              <small>متاحة اليوم 14:30</small>
            </span>
          </div>
          <div className={w.miniCal} style={{ '--d': '-2s' } as CSSProperties}>
            <b>{monthName(new Date().getMonth())}</b>
            <div>
              {Array.from({ length: 21 }, (_, i) => (
                <i key={i} className={i === 9 ? w.calOn : i % 5 === 2 ? w.calOff : ''}>
                  {i + 1}
                </i>
              ))}
            </div>
          </div>
          <div className={`${w.floatCard} ${w.floatOk}`} style={{ '--d': '-4s' } as CSSProperties}>
            <span className={w.okTick}>
              <Icon name="check" size={18} />
            </span>
            <span>
              <b>تم تأكيد موعدك</b>
              <small>الثلاثاء 10:30</small>
            </span>
          </div>
        </div>
      </section>

      {next && (
        <Link to={href('mine')} go={() => go('mine')} className={w.nextCard}>
          <span className={w.nextDate}>
            <small>{weekdayShort[dow(next.date)]}</small>
            <b>{new Date(next.date).getDate()}</b>
          </span>
          <span className={s.grow}>
            <small>موعدك القادم</small>
            <b>
              {doc(next.doctor).name} · <span className={s.num}>{next.time}</span>
            </b>
          </span>
          <Icon name="arrowL" />
        </Link>
      )}

      <section className={w.section}>
        <h2 className={w.h2}>اختر الاختصاص</h2>
        <div className={w.specGrid}>
          {specs.map((sp, i) => (
            <Link key={sp.id} to={href('book', sp.id)} go={() => go('book', sp.id)} className={w.specCard}>
              <span style={{ '--i': i } as CSSProperties}>
                <SpecIcon id={sp.id} />
              </span>
              <b>{sp.label}</b>
              <small>{doctors.filter((d) => d.spec === sp.id).length} أطباء</small>
            </Link>
          ))}
        </div>
      </section>

      <section className={w.section}>
        <h2 className={w.h2}>الأعلى تقييماً</h2>
        <div className={w.docGrid}>
          {[...doctors]
            .sort((a, b) => b.rating - a.rating)
            .slice(0, 4)
            .map((d, i) => (
              <DoctorCard key={d.id} d={d} i={i} go={go} href={href} />
            ))}
        </div>
      </section>
    </>
  );
}

function DoctorCard({ d, i, go, href, selected, onSelect }: { d: Doctor; i: number; go: Go; href: Href; selected?: boolean; onSelect?: () => void }) {
  const body = (
    <>
      <Avatar d={d} />
      <div className={s.grow}>
        <b>{d.name}</b>
        <small>{d.title}</small>
        <div className={w.docMeta}>
          <span>
            ★ <b className={s.num}>{d.rating}</b> ({d.reviews})
          </span>
          <span>{d.years} سنة خبرة</span>
          <span className={s.num}>{money(d.fee)}</span>
        </div>
        <div className={w.week}>
          {weekdayShort.map((n, k) => (
            <i key={n} className={d.days.includes(k) ? w.dayOn : ''}>
              {n[0]}
            </i>
          ))}
        </div>
      </div>
    </>
  );
  if (onSelect)
    return (
      <button className={`${w.docCard} ${selected ? w.docSel : ''}`} style={{ '--i': i } as CSSProperties} onClick={onSelect} aria-pressed={selected}>
        {body}
        <span className={w.radio} />
      </button>
    );
  return (
    <Link to={href('doctor', d.id)} go={() => go('doctor', d.id)} className={w.docCard} style={{ '--i': i } as CSSProperties}>
      {body}
    </Link>
  );
}

/* ───────── التقويم الشهري ───────── */
function Calendar({ value, onChange, allowed }: { value: string; onChange: (d: string) => void; allowed: (d: string) => boolean }) {
  const [offset, setOffset] = useState(0);
  const base = new Date();
  base.setDate(1);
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
          {monthName(m)} <span className={s.num}>{y}</span>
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
          const ok = d > t0 && allowed(d);
          return (
            <button key={d} disabled={!ok} aria-pressed={d === value} onClick={() => onChange(d)} className={d === t0 ? w.today : ''} style={{ '--i': i } as CSSProperties}>
              {i + 1}
              {ok && <i />}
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
    <div className={s.stack}>
      {groups.map(([label, list]) => (
        <div key={label}>
          <p className={w.slotLabel}>{label}</p>
          <div className={w.slots}>
            {list.map((t, i) => (
              <button key={t} className={s.num} disabled={isTaken(d, date, t, except)} aria-pressed={value === t} onClick={() => onChange(t)} style={{ '--i': i } as CSSProperties}>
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
function Wizard({ initialDoctor, presetSpec, isTaken, onBook, go, href }: { initialDoctor?: string; presetSpec?: Spec; isTaken: IsTaken; onBook: (a: Omit<Appt, 'id' | 'status'>) => string; go: Go; href: Href }) {
  const [spec, setSpec] = useState<Spec | null>(initialDoctor ? doc(initialDoctor).spec : (presetSpec ?? null));
  const [doctor, setDoctor] = useState<string | null>(initialDoctor ?? null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [patient, setPatient] = useState('');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [step, setStep] = useState(initialDoctor ? 2 : presetSpec ? 1 : 0);
  const [dir, setDir] = useState(1);
  const [doneId, setDoneId] = useState<string | null>(null);
  const d = doctor ? doc(doctor) : null;
  const labels = ['الاختصاص', 'الطبيب', 'الموعد', 'التأكيد'];
  const canNext = [!!spec, !!doctor, !!date && !!time, patient.trim().length > 1 && /^09\d{8}$/.test(phone)][step];
  const move = (n: number) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
  };

  if (doneId && d)
    return (
      <section className={w.success}>
        <svg viewBox="0 0 80 80" className={w.successTick} aria-hidden="true">
          <circle cx="40" cy="40" r="36" />
          <path d="M24 41l11 11 21-23" />
        </svg>
        <h1>تم حجز موعدك!</h1>
        <p className={s.muted}>أرسلنا التأكيد إلى {phone}. سنذكّرك قبل الموعد بيوم.</p>
        <div className={w.ticket}>
          <div className={w.ticketTop}>
            <Avatar d={d} size={48} />
            <span>
              <b>{d.name}</b>
              <small>{d.title}</small>
            </span>
          </div>
          <div className={w.ticketGrid}>
            <span>
              <small>التاريخ</small>
              <b>{longDate(date)}</b>
            </span>
            <span>
              <small>الساعة</small>
              <b className={s.num}>{time}</b>
            </span>
            <span>
              <small>المريض</small>
              <b>{patient}</b>
            </span>
            <span>
              <small>رسوم الكشف</small>
              <b className={s.num}>{money(d.fee)}</b>
            </span>
          </div>
          <div className={w.ticketCode}>
            <small>رمز الحجز</small>
            <b className={s.num}>MW-{doneId.toUpperCase()}</b>
          </div>
        </div>
        <div className={s.row} style={{ justifyContent: 'center' }}>
          <button className={s.btn} onClick={() => downloadIcs(d, date, time)}>
            <Icon name="calendar" size={16} /> أضف إلى التقويم
          </button>
          <Link to={href('mine')} go={() => go('mine')} className={s.btnPrimary}>
            مواعيدي
          </Link>
        </div>
      </section>
    );

  return (
    <section className={w.wizard}>
      <div className={w.steps}>
        {labels.map((l, i) => (
          <button key={l} className={`${i < step ? w.stDone : ''} ${i === step ? w.stNow : ''}`} disabled={i > step} onClick={() => move(i)}>
            <span>{i < step ? <Icon name="check" size={14} /> : i + 1}</span>
            {l}
          </button>
        ))}
        <i className={w.stepsFill} style={{ width: `${(step / 3) * 100}%` }} />
      </div>

      <div className={w.wizBody}>
        <div className={w.pane} key={step} style={{ '--dir': dir } as CSSProperties}>
          {step === 0 && (
            <>
              <h2 className={w.h2}>شو الاختصاص اللي بتحتاجه؟</h2>
              <div className={w.specGrid}>
                {specs.map((sp, i) => (
                  <button
                    key={sp.id}
                    className={`${w.specCard} ${spec === sp.id ? w.specSel : ''}`}
                    aria-pressed={spec === sp.id}
                    onClick={() => {
                      setSpec(sp.id);
                      if (doctor && doc(doctor).spec !== sp.id) setDoctor(null);
                      setTimeout(() => move(1), 220);
                    }}
                  >
                    <span style={{ '--i': i } as CSSProperties}>
                      <SpecIcon id={sp.id} />
                    </span>
                    <b>{sp.label}</b>
                    <small>{doctors.filter((x) => x.spec === sp.id).length} أطباء</small>
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 1 && spec && (
            <>
              <h2 className={w.h2}>اختر الطبيب — {specOf(spec).label}</h2>
              <div className={w.docGrid}>
                {doctors
                  .filter((x) => x.spec === spec)
                  .map((x, i) => (
                    <DoctorCard
                      key={x.id}
                      d={x}
                      i={i}
                      go={go}
                      href={href}
                      selected={doctor === x.id}
                      onSelect={() => {
                        setDoctor(x.id);
                        setDate('');
                        setTime('');
                      }}
                    />
                  ))}
              </div>
            </>
          )}
          {step === 2 && d && (
            <>
              <h2 className={w.h2}>متى يناسبك؟</h2>
              <div className={w.whenGrid}>
                <Calendar value={date} onChange={(v) => (setDate(v), setTime(''))} allowed={(x) => d.days.includes(dow(x))} />
                <div className={w.slotBox}>
                  {date ? (
                    <>
                      <p className={w.slotDate}>{longDate(date)}</p>
                      <Slots d={d.id} date={date} value={time} onChange={setTime} isTaken={isTaken} />
                    </>
                  ) : (
                    <div className={w.pickHint}>
                      <Icon name="calendar" size={28} />
                      <p>اختر يوماً من الأيام المعلّمة بنقطة لتظهر الأوقات الفاضية.</p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
          {step === 3 && d && (
            <>
              <h2 className={w.h2}>آخر خطوة: بيانات المريض</h2>
              <div className={w.confirmGrid}>
                <div className={s.stack}>
                  <label className={s.field}>
                    <span>اسم المريض</span>
                    <input className={s.input} value={patient} onChange={(e) => setPatient(e.target.value)} placeholder="الاسم الكامل" autoFocus />
                  </label>
                  <label className={s.field}>
                    <span>رقم الجوال (للتأكيد والتذكير)</span>
                    <input className={s.input} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="09XXXXXXXX" dir="ltr" inputMode="numeric" />
                    {phone.length > 0 && !/^09\d{8}$/.test(phone) && <small className={w.err}>الرقم يبدأ بـ 09 ومن 10 أرقام</small>}
                  </label>
                  <label className={s.field}>
                    <span>سبب الزيارة (اختياري)</span>
                    <textarea className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="يساعد الطبيب على التحضير" />
                  </label>
                </div>
                <div className={w.recap}>
                  <div className={w.ticketTop}>
                    <Avatar d={d} size={48} />
                    <span>
                      <b>{d.name}</b>
                      <small>{d.title}</small>
                    </span>
                  </div>
                  <div className={w.recapRow}>
                    <Icon name="calendar" size={18} /> {longDate(date)}
                  </div>
                  <div className={w.recapRow}>
                    <Icon name="clock" size={18} /> <span className={s.num}>{time}</span> · مدة الكشف 30 دقيقة
                  </div>
                  <div className={w.recapRow}>
                    <Icon name="pin" size={18} /> مركز الشفاء الطبي، أبو رمانة
                  </div>
                  <div className={w.recapRow}>
                    <Icon name="money" size={18} /> <b className={s.num}>{money(d.fee)}</b> تُدفع في العيادة
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className={w.wizFoot}>
        <button className={s.btn} disabled={step === 0} onClick={() => move(step - 1)}>
          <Icon name="arrowR" size={16} /> رجوع
        </button>
        <span className={w.wizHint}>{d && step >= 2 ? `${d.name}${date ? ` · ${longDate(date)}` : ''}${time ? ` · ${time}` : ''}` : `الخطوة ${step + 1} من 4`}</span>
        {step < 3 ? (
          <button className={s.btnPrimary} disabled={!canNext} onClick={() => move(step + 1)}>
            التالي <Icon name="arrowL" size={16} />
          </button>
        ) : (
          <button
            className={`${s.btnPrimary} ${w.confirmBtn}`}
            disabled={!canNext}
            onClick={() => d && setDoneId(onBook({ doctor: d.id, date, time, patient: patient.trim(), phone, reason: reason.trim() }))}
          >
            <Icon name="check" size={16} /> تأكيد الحجز
          </button>
        )}
      </div>
    </section>
  );
}

function downloadIcs(d: Doctor, date: string, time: string) {
  const stamp = `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `DTSTART:${stamp}`, `SUMMARY:موعد مع ${d.name}`, 'LOCATION:مركز الشفاء الطبي', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = 'mawid.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ───────── ملف الطبيب ───────── */
function DoctorPage({ d, go, isTaken }: { d: Doctor; go: Go; isTaken: IsTaken }) {
  const nextDays = Array.from({ length: 14 }, (_, i) => addDays(t0, i + 1)).filter((x) => d.days.includes(dow(x))).slice(0, 5);
  const [day, setDay] = useState(nextDays[0]);
  const free = SLOTS.filter((t) => !isTaken(d.id, day, t));
  return (
    <section className={w.profile}>
      <div className={w.profileHead} style={{ '--hue': d.hue } as CSSProperties}>
        <Avatar d={d} size={104} />
        <div>
          <span className={w.specTag}>
            <SpecIcon id={d.spec} size={16} /> {specOf(d.spec).label}
          </span>
          <h1>{d.name}</h1>
          <p>{d.title}</p>
        </div>
      </div>
      <div className={w.profileStats}>
        <span>
          <b>
            ★ <span className={s.num}>{d.rating}</span>
          </b>
          <small className={s.num}>{d.reviews} تقييم</small>
        </span>
        <span>
          <b className={s.num}>{d.years}</b>
          <small>سنة خبرة</small>
        </span>
        <span>
          <b className={s.num}>{fmt(d.fee)}</b>
          <small>ل.س الكشف</small>
        </span>
        <span>
          <b className={s.num}>~10</b>
          <small>دقائق انتظار</small>
        </span>
      </div>
      <div className={w.profileGrid}>
        <div className={s.stack} style={{ gap: 22 }}>
          <div className={w.panel}>
            <h3 className={w.h3}>نبذة</h3>
            <p>{d.about}</p>
            <p className={s.muted} style={{ marginTop: 10 }}>
              اللغات: {d.langs.join('، ')}
            </p>
          </div>
          <div className={w.panel}>
            <h3 className={w.h3}>آراء المرضى</h3>
            {reviews.map((r, i) => (
              <div key={i} className={w.review}>
                <div className={s.spread}>
                  <b>{r.n}</b>
                  <span className={w.stars}>{'★'.repeat(r.r)}</span>
                </div>
                <p>{r.t}</p>
              </div>
            ))}
          </div>
        </div>
        <aside className={w.panel}>
          <h3 className={w.h3}>أقرب المواعيد</h3>
          <div className={w.dayChips}>
            {nextDays.map((x) => (
              <button key={x} aria-pressed={x === day} onClick={() => setDay(x)}>
                <small>{weekdayShort[dow(x)]}</small>
                <b>{new Date(x).getDate()}</b>
              </button>
            ))}
          </div>
          <div className={w.slots} key={day}>
            {free.slice(0, 8).map((t, i) => (
              <button key={t} className={s.num} style={{ '--i': i } as CSSProperties} onClick={() => go('book', d.id)}>
                {t}
              </button>
            ))}
          </div>
          <button className={`${s.btnPrimary} ${w.bigBtn}`} onClick={() => go('book', d.id)}>
            احجز مع {d.name.split(' ')[1]}
          </button>
        </aside>
      </div>
    </section>
  );
}

/* ───────── مواعيدي ───────── */
function Mine({ appts, isTaken, onCancel, onMove, go, href }: { appts: Appt[]; isTaken: IsTaken; onCancel: (id: string) => void; onMove: (id: string, date: string, time: string) => void; go: Go; href: Href }) {
  const [tab, setTab] = useState<'up' | 'past'>('up');
  const [moving, setMoving] = useState<Appt | null>(null);
  const [cancel, setCancel] = useState<Appt | null>(null);
  const up = appts.filter((a) => a.status === 'booked' && a.date >= t0).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const past = appts.filter((a) => !(a.status === 'booked' && a.date >= t0));
  const list = tab === 'up' ? up : past;
  return (
    <section className={w.section}>
      <div className={s.spread}>
        <h1 className={w.h1}>مواعيدي</h1>
        <div className={s.segmented}>
          <button aria-pressed={tab === 'up'} onClick={() => setTab('up')}>
            القادمة ({up.length})
          </button>
          <button aria-pressed={tab === 'past'} onClick={() => setTab('past')}>
            السابقة ({past.length})
          </button>
        </div>
      </div>
      {list.length ? (
        <div className={s.stack} key={tab}>
          {list.map((a, i) => {
            const d = doc(a.doctor);
            const days = Math.round((new Date(a.date).getTime() - new Date(t0).getTime()) / 86_400_000);
            return (
              <div key={a.id} className={`${w.appt} ${a.status === 'cancelled' ? w.apptOff : ''}`} style={{ '--i': i, '--hue': d.hue } as CSSProperties}>
                <span className={w.nextDate}>
                  <small>{weekdayShort[dow(a.date)]}</small>
                  <b>{new Date(a.date).getDate()}</b>
                  <small>{monthName(new Date(a.date).getMonth())}</small>
                </span>
                <div className={s.grow}>
                  <div className={s.row}>
                    <b>{d.name}</b>
                    {a.status === 'cancelled' && <span className={w.chipOff}>ملغى</span>}
                    {a.status === 'done' && <span className={w.chipDone}>تمت الزيارة</span>}
                    {tab === 'up' && <span className={w.chipSoon}>{days === 1 ? 'غداً' : `بعد ${days} أيام`}</span>}
                  </div>
                  <p className={s.muted}>
                    {d.title} · <span className={s.num}>{a.time}</span>
                  </p>
                  <p className={s.small}>
                    المريض: {a.patient}
                    {a.reason && ` · ${a.reason}`}
                  </p>
                </div>
                {tab === 'up' ? (
                  <div className={s.row}>
                    <button className={`${s.btn} ${s.sm}`} onClick={() => setMoving(a)}>
                      تغيير الموعد
                    </button>
                    <button className={`${s.btnDanger} ${s.sm}`} onClick={() => setCancel(a)}>
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <Link to={href('book', d.id)} go={() => go('book', d.id)} className={`${s.btn} ${s.sm}`}>
                    احجز مجدداً
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className={w.pickHint} style={{ padding: 50 }}>
          <Icon name="calendar" size={34} />
          <p>{tab === 'up' ? 'لا مواعيد قادمة.' : 'لا مواعيد سابقة.'}</p>
          <Link to={href('book')} go={() => go('book')} className={s.btnPrimary}>
            احجز موعداً
          </Link>
        </div>
      )}
      {moving && <Reschedule a={moving} isTaken={isTaken} onClose={() => setMoving(null)} onSave={(dt, tm) => (onMove(moving.id, dt, tm), setMoving(null))} />}
      {cancel && (
        <Dialog title="إلغاء الموعد؟" onClose={() => setCancel(null)}>
          <p className={s.muted}>
            موعدك مع <b>{doc(cancel.doctor).name}</b> يوم {longDate(cancel.date)} الساعة {cancel.time}. سيُتاح الوقت لمريض آخر.
          </p>
          <div className={s.row} style={{ justifyContent: 'flex-end', marginTop: 18 }}>
            <button className={s.btn} onClick={() => setCancel(null)}>
              تراجع
            </button>
            <button className={s.btnDanger} onClick={() => (onCancel(cancel.id), setCancel(null))}>
              نعم، ألغِ الموعد
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function Reschedule({ a, isTaken, onClose, onSave }: { a: Appt; isTaken: IsTaken; onClose: () => void; onSave: (d: string, t: string) => void }) {
  const d = doc(a.doctor);
  const [date, setDate] = useState(a.date);
  const [time, setTime] = useState(a.time);
  return (
    <Dialog title={`تغيير الموعد — ${d.name}`} onClose={onClose}>
      <div className={s.stack}>
        <Calendar value={date} onChange={(v) => (setDate(v), setTime(''))} allowed={(x) => d.days.includes(dow(x))} />
        <Slots d={d.id} date={date} value={time} onChange={setTime} isTaken={isTaken} except={a.id} />
        <div className={s.row} style={{ justifyContent: 'flex-end' }}>
          <button className={s.btn} onClick={onClose}>
            إلغاء
          </button>
          <button className={s.btnPrimary} disabled={!time || (date === a.date && time === a.time)} onClick={() => onSave(date, time)}>
            حفظ الموعد الجديد
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/* ───────── لوحة العيادة: خط زمني لليوم ───────── */
const statusLabel: Record<Appt['status'], string> = { booked: 'محجوز', waiting: 'في الانتظار', in: 'عند الطبيب', done: 'انتهى', cancelled: 'ملغى' };
const nextStatus: Partial<Record<Appt['status'], Appt['status']>> = { booked: 'waiting', waiting: 'in', in: 'done' };
const nextLabel: Partial<Record<Appt['status'], string>> = { booked: 'وصل المريض', waiting: 'أدخِله', in: 'إنهاء الكشف' };

function Clinic({ appts, setStatus }: { appts: Appt[]; setStatus: (id: string, s: Appt['status']) => void }) {
  const [now, setNow] = useState(new Date());
  const [filter, setFilter] = useState<string>('all');
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const START = 9;
  const END = 17;
  const HOUR = 72;
  const ids = [...new Set(appts.map((a) => a.doctor))];
  const shown = appts.filter((a) => filter === 'all' || a.doctor === filter).sort((a, b) => a.time.localeCompare(b.time));
  const mins = now.getHours() * 60 + now.getMinutes();
  const nowTop = ((mins - START * 60) / 60) * HOUR;
  const counts = useMemo(() => ({ waiting: appts.filter((a) => a.status === 'waiting').length, in: appts.filter((a) => a.status === 'in').length, done: appts.filter((a) => a.status === 'done').length, total: appts.length }), [appts]);
  const top = (t: string) => ((Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) - START * 60) / 60) * HOUR;
  return (
    <section className={w.section}>
      <div className={s.spread} style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 className={w.h1}>جدول اليوم</h1>
          <p className={s.muted}>{longDate(t0)} · مركز الشفاء الطبي</p>
        </div>
        <div className={w.clinicStats}>
          <span>
            <b className={s.num}>{counts.total}</b> موعد
          </span>
          <span className={w.cWait}>
            <b className={s.num}>{counts.waiting}</b> بالانتظار
          </span>
          <span className={w.cIn}>
            <b className={s.num}>{counts.in}</b> عند الطبيب
          </span>
          <span className={w.cDone}>
            <b className={s.num}>{counts.done}</b> انتهى
          </span>
        </div>
      </div>
      <div className={w.docFilter}>
        <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
          كل الأطباء
        </button>
        {ids.map((id) => (
          <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)} style={{ '--hue': doc(id).hue } as CSSProperties}>
            <i /> {doc(id).name}
          </button>
        ))}
      </div>
      <div className={w.timeline} style={{ height: (END - START) * HOUR }}>
        {Array.from({ length: END - START + 1 }, (_, i) => (
          <div key={i} className={w.hour} style={{ top: i * HOUR }}>
            <span className={s.num}>{String(START + i).padStart(2, '0')}:00</span>
          </div>
        ))}
        {nowTop > 0 && nowTop < (END - START) * HOUR && (
          <div className={w.nowLine} style={{ top: nowTop }}>
            <span className={s.num}>
              {String(now.getHours()).padStart(2, '0')}:{String(now.getMinutes()).padStart(2, '0')}
            </span>
          </div>
        )}
        {shown.map((a, i) => {
          const d = doc(a.doctor);
          const ns = nextStatus[a.status];
          return (
            <div key={a.id} className={`${w.block} ${w['st_' + a.status]}`} style={{ top: top(a.time) + 2, height: HOUR / 2 - 4, '--hue': d.hue, '--i': i } as CSSProperties}>
              <span className={s.num}>{a.time}</span>
              <b>{a.patient}</b>
              <small className={w.hideSm}>
                {a.reason} · {d.name}
              </small>
              <span className={w.stChip}>{statusLabel[a.status]}</span>
              {ns && (
                <button className={w.stBtn} onClick={() => setStatus(a.id, ns)}>
                  {nextLabel[a.status]}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
