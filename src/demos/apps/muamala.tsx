import { useState, type FormEvent, type ReactNode } from 'react';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import x from './muamala.module.css';
import { addDays, daysBetween, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import { gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';

const APP = 'معاملة';
const AGENCY = 'هيئة الخدمات المحلية الافتراضية';
const PAGES = ['services', 'apply', 'appointment', 'requests', 'wallet'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
/* ───────── البيانات ───────── */
type Category = 'محلات' | 'بناء' | 'وثائق';

interface Service {
  id: string;
  code: string;
  title: string;
  desc: string;
  category: Category;
  channel: 'online' | 'visit';
  fee: number;
  days: number;
}

const SERVICES: Service[] = [
  { id: 'shop-permit', code: 'خ-101', title: 'تجديد رخصة محل', desc: 'تمديد رخصة النشاط المكاني سنة واحدة دون زيارة الفرع.', category: 'محلات', channel: 'online', fee: 850, days: 5 },
  { id: 'sign-permit', code: 'خ-102', title: 'تجديد تصريح لوحة إعلانية', desc: 'تجديد تصريح اللوحة الخارجية بالمقاسات المعتمدة سابقاً.', category: 'محلات', channel: 'online', fee: 300, days: 3 },
  { id: 'cart-permit', code: 'خ-103', title: 'تجديد تصريح عربة متنقلة', desc: 'تجديد تصريح البيع المتنقل في المواقع المخصصة.', category: 'محلات', channel: 'online', fee: 450, days: 4 },
  { id: 'fence-permit', code: 'خ-201', title: 'تجديد تصريح سياج مؤقت', desc: 'تمديد تصريح السياج حول موقع الترميم أو البناء.', category: 'بناء', channel: 'online', fee: 600, days: 6 },
  { id: 'site-visit', code: 'خ-202', title: 'معاينة موقع ترميم', desc: 'تسليم المخططات للمهندس المختص وتحديد موعد المعاينة.', category: 'بناء', channel: 'visit', fee: 200, days: 10 },
  { id: 'new-permit', code: 'خ-104', title: 'إصدار رخصة محل جديدة', desc: 'تقديم المستندات الأصلية ومطابقتها في الفرع.', category: 'محلات', channel: 'visit', fee: 1200, days: 14 },
  { id: 'attest', code: 'خ-301', title: 'تصديق صورة وثيقة', desc: 'مطابقة الأصل وختم الصورة في الفرع.', category: 'وثائق', channel: 'visit', fee: 50, days: 1 },
  { id: 'owner-change', code: 'خ-302', title: 'نقل ملكية رخصة', desc: 'حضور الطرفين للتوقيع أمام الموظف المختص.', category: 'وثائق', channel: 'visit', fee: 500, days: 7 },
];

interface Doc {
  id: string;
  serviceId: string;
  title: string;
  number: string;
  holder: string;
  place: string;
  expiry: string;
}

const seedDocs = (): Doc[] => {
  const t = todayIso();
  return [
    { id: 'd1', serviceId: 'shop-permit', title: 'رخصة محل: قرطاسية الواحة', number: 'RK-40-18273', holder: 'فهد بن سالم العتيبي', place: 'حي النرجس، الرياض', expiry: addDays(t, 19) },
    { id: 'd2', serviceId: 'sign-permit', title: 'تصريح لوحة: قرطاسية الواحة', number: 'LH-12-00931', holder: 'فهد بن سالم العتيبي', place: 'حي النرجس، الرياض', expiry: addDays(t, -6) },
    { id: 'd3', serviceId: 'cart-permit', title: 'تصريح عربة قهوة', number: 'AR-07-55120', holder: 'فهد بن سالم العتيبي', place: 'ممشى الياسمين، الرياض', expiry: addDays(t, 142) },
    { id: 'd4', serviceId: 'fence-permit', title: 'تصريح سياج مؤقت', number: 'SJ-03-07764', holder: 'فهد بن سالم العتيبي', place: 'حي الملقا، الرياض', expiry: addDays(t, 48) },
  ];
};

const STAGES = ['استلام الطلب', 'تدقيق المستندات', 'المعاينة الميدانية', 'اعتماد المسؤول', 'صدور الوثيقة'];

interface Request {
  ref: string;
  serviceId: string;
  docId: string;
  submittedBy: string;
  total: number;
  express: boolean;
  log: string[];
  cancelled?: boolean;
}
const seedRequests = (): Request[] => {
  const t = todayIso();
  return [
    { ref: 'MU-4181', serviceId: 'fence-permit', docId: 'd4', submittedBy: 'صاحب الحساب', total: 690, express: false, log: [addDays(t, -4), addDays(t, -2)] },
    { ref: 'MU-4090', serviceId: 'cart-permit', docId: 'd3', submittedBy: 'صاحب الحساب', total: 517.5, express: false, log: [addDays(t, -224), addDays(t, -223), addDays(t, -222), addDays(t, -221), addDays(t, -219)] },
  ];
};

interface Booking { id: string; serviceId: string; branch: string; date: string; minute: number; name: string; mobile: string }
const BRANCHES = ['فرع العليا، الرياض', 'فرع النسيم، الرياض', 'فرع الروضة، جدة'];
const SLOTS = [480, 510, 540, 600, 630, 690, 750, 810];

interface Delegate {
  id: string;
  name: string;
  nationalId: string;
  mobile: string;
  scope: string[];
  until: string;
  revoked?: boolean;
}

const seedDelegates = (): Delegate[] => [
  { id: 'g1', name: 'نورة بنت عبدالله القحطاني', nationalId: '1000000001', mobile: '0500000001', scope: ['shop-permit', 'sign-permit'], until: addDays(todayIso(), 90) },
];

/* ───────── مساعدات مشتقة ───────── */
const serviceById = (id: string) => SERVICES.find((v) => v.id === id);
const isOpen = (r: Request) => !r.cancelled && r.log.length < STAGES.length;
const stageLabel = (r: Request) => (r.cancelled ? 'ملغى' : STAGES[r.log.length - 1]);
const activeDelegate = (d: Delegate) => !d.revoked && d.until >= todayIso();
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

function docState(d: Doc) {
  const left = daysBetween(todayIso(), d.expiry);
  if (left < 0) return { left, label: 'منتهية', tone: x.bad, icon: 'alert' as IconName };
  if (left <= 30) return { left, label: 'تنتهي قريباً', tone: x.warn, icon: 'clock' as IconName };
  return { left, label: 'سارية', tone: x.good, icon: 'check' as IconName };
}

function fees(svc: Service, doc: Doc, express: boolean) {
  const late = daysBetween(todayIso(), doc.expiry) < 0 ? 100 : 0;
  const rush = express ? 150 : 0;
  const sub = svc.fee + late + rush;
  const vat = Math.round(sub * 15) / 100;
  return { late, rush, vat, total: sub + vat };
}

/** أيام العمل القادمة (الأحد إلى الخميس) */
function workDays(count: number) {
  const out: string[] = [];
  for (let i = 1; out.length < count; i++) {
    const iso = addDays(todayIso(), i);
    const day = new Date(`${iso}T12:00:00`).getDay();
    if (day !== 5 && day !== 6) out.push(iso);
  }
  return out;
}

/** مواعيد محجوزة مسبقاً بشكل ثابت لكل فرع ويوم */
const slotTaken = (branch: string, date: string, minute: number) => (branch.length + Number(date.slice(8)) + minute / 30) % 4 === 0;

/* ───────── زخارف الوثيقة ───────── */
function Seal({ size = 76, label }: { size?: number; label: string }) {
  return (
    <svg className={x.seal} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`ختم تجريبي: ${label}`}>
      <g fill="none" stroke="currentColor">
        {Array.from({ length: 12 }, (_, i) => (
          <ellipse key={i} cx="50" cy="50" rx="46" ry="20" strokeWidth="0.6" transform={`rotate(${i * 15} 50 50)`} />
        ))}
        <circle cx="50" cy="50" r="47" strokeWidth="1.6" />
        <circle cx="50" cy="50" r="28" strokeWidth="1.4" />
      </g>
      <circle cx="50" cy="50" r="26" fill="var(--surface-solid)" />
      <text x="50" y="55" textAnchor="middle" fill="currentColor" fontSize="14" fontWeight="600">{label}</text>
    </svg>
  );
}

function Sheaf({ reference, title, children, aside }: { reference: string; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <article className={x.paper}>
      <header className={x.paperHead}>
        <div>
          <p className={x.issuer}>{AGENCY}</p>
          <h1>{title}</h1>
        </div>
        <dl className={x.refBox}>
          <dt>الرقم المرجعي</dt>
          <dd className={s.num}>{reference}</dd>
        </dl>
      </header>
      {aside}
      {children}
    </article>
  );
}

function NotFound({ text, to, go, back }: { text: string; to: string; go: () => void; back: string }) {
  return (
    <div className={x.blank}>
      <Icon name="doc" size={32} />
      <h1>{text}</h1>
      <Link to={to} go={go} className={x.cta}>{back}</Link>
    </div>
  );
}

/* ───────── دليل الخدمات ───────── */
function Services({ requests, docs, href, go }: { requests: Request[]; docs: Doc[]; href: Href; go: Go }) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<Category | 'الكل'>('الكل');
  const q = query.trim();
  const list = SERVICES.filter((v) => (cat === 'الكل' || v.category === cat) && (!q || `${v.title} ${v.desc} ${v.code}`.includes(q)));
  const due = docs.filter((d) => docState(d).left <= 30 && !requests.some((r) => r.docId === d.id && isOpen(r)));

  return (
    <>
      <section className={x.hero}>
        <div>
          <h1>أنجز معاملتك برقم مرجعي واحد</h1>
          <p>جدّد تصاريحك وتابعها خطوة بخطوة. هذه بوابة تجريبية لجهة غير حقيقية.</p>
          <label className={x.search}>
            <Icon name="search" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الخدمة أو رمزها" aria-label="البحث في دليل الخدمات" />
          </label>
        </div>
        <Seal size={132} label="معاملة" />
      </section>

      {due.length > 0 && (
        <section className={x.notice} aria-label="وثائق تحتاج إلى تجديد">
          <h2>إشعار تجديد</h2>
          <ul>
            {due.map((d) => (
              <li key={d.id}>
                <Icon name={docState(d).icon} />
                <span className={s.grow}>
                  <strong>{d.title}</strong>
                  <small>{docState(d).left < 0 ? 'انتهت في' : 'تنتهي في'} {longDate(d.expiry)}</small>
                </span>
                <Link to={href('apply', d.serviceId)} go={() => go('apply', d.serviceId)} className={x.textLink}>جدّدها الآن</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={x.filters} role="group" aria-label="تصنيف الخدمات">
        {(['الكل', 'محلات', 'بناء', 'وثائق'] as const).map((c) => (
          <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {cat === c && <Icon name="check" size={15} />}
            {c}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className={x.blank}>
          <Icon name="search" size={30} />
          <p>لا توجد خدمة تطابق بحثك.</p>
          <button type="button" className={x.ghost} onClick={() => { setQuery(''); setCat('الكل'); }}>مسح البحث</button>
        </div>
      ) : (
        <ul className={x.index}>
          {list.map((v) => {
            const page: Page = v.channel === 'online' ? 'apply' : 'appointment';
            return (
              <li key={v.id}>
                <span className={`${x.code} ${s.num}`}>{v.code}</span>
                <div className={x.indexMain}>
                  <h3>{v.title}</h3>
                  <p>{v.desc}</p>
                  <small>
                    رسوم أساسية {sar(v.fee)}، المدة المتوقعة <span className={s.num}>{v.days}</span> أيام عمل
                  </small>
                </div>
                <Link to={href(page, v.id)} go={() => go(page, v.id)} className={v.channel === 'online' ? x.cta : x.ghost}>
                  {v.channel === 'online' ? 'ابدأ الطلب' : 'احجز موعداً'}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── معالج تجديد التصريح ───────── */
const STEPS = ['الوثيقة', 'مقدّم الطلب', 'الرسوم', 'الدفع التجريبي'];

interface WizardProps {
  svc: Service;
  docs: Doc[];
  requests: Request[];
  delegates: Delegate[];
  onSubmit: (r: Omit<Request, 'ref'>) => void;
  href: Href;
  go: Go;
}

function Wizard({ svc, docs, requests, delegates, onSubmit, href, go }: WizardProps) {
  const mine = docs.filter((d) => d.serviceId === svc.id);
  const busy = (id: string) => requests.some((r) => r.docId === id && isOpen(r));
  const [step, setStep] = useState(0);
  const [docId, setDocId] = useState(() => mine.find((d) => !busy(d.id))?.id ?? '');
  const [declared, setDeclared] = useState(false);
  const [by, setBy] = useState('self');
  const [express, setExpress] = useState(false);
  const [card, setCard] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();

  const doc = mine.find((d) => d.id === docId && !busy(d.id));
  const allowed = delegates.filter((d) => activeDelegate(d) && d.scope.includes(svc.id));
  const agent = allowed.find((d) => d.id === by);
  const bill = doc ? fees(svc, doc, express) : null;

  if (!doc || !bill) {
    return (
      <div className={x.blank}>
        <Icon name="inbox" size={32} />
        <h1>لا توجد وثيقة قابلة للتجديد</h1>
        <p>إما أنه لا توجد وثيقة من هذا النوع في محفظتك، أو أن لها طلباً قيد المعالجة.</p>
        <Link to={href('requests')} go={() => go('requests')} className={x.cta}>عرض طلباتي</Link>
      </div>
    );
  }

  const next = () => {
    if (step === 0 && !declared) return setError('أقرّ بصحة بيانات الوثيقة للمتابعة.');
    setError('');
    setStep(step + 1);
  };

  const pay = () => {
    if (!card) return setError('اختر بطاقة تجريبية.');
    setError('');
    run(() => {
      if (card === 'fail') return setError('رفضت البطاقة التجريبية العملية. اختر البطاقة المقبولة وأعد المحاولة.');
      onSubmit({ serviceId: svc.id, docId: doc.id, submittedBy: agent ? agent.name : 'صاحب الحساب', total: bill.total, express, log: [todayIso()] });
    }, 1100);
  };

  return (
    <Sheaf reference={`${svc.code} / مسودة`} title={svc.title}>
      <ol className={x.steps} aria-label="خطوات الطلب">
        {STEPS.map((label, i) => (
          <li key={label} className={i < step ? x.done : i === step ? x.current : ''} aria-current={i === step ? 'step' : undefined}>
            <span>{i < step ? <Icon name="check" size={14} /> : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      <div className={`${x.stepBody} ${s.enter}`} key={step}>
        {step === 0 && (
          <>
            <h2>الوثيقة المطلوب تجديدها</h2>
            {mine.map((d) => (
              <label key={d.id} className={x.choice}>
                <input type="radio" name="doc" checked={docId === d.id} disabled={busy(d.id)} onChange={() => setDocId(d.id)} />
                <span className={s.grow}>
                  <strong>{d.title}</strong>
                  <small>
                    <span className={s.num}>{d.number}</span>، {d.place}
                  </small>
                </span>
                <span className={`${x.state} ${docState(d).tone}`}>{busy(d.id) ? 'لها طلب قائم' : docState(d).label}</span>
              </label>
            ))}
            <label className={x.check}>
              <input type="checkbox" checked={declared} onChange={(e) => { setDeclared(e.target.checked); setError(''); }} />
              أقرّ بأن بيانات الوثيقة والموقع لم تتغير منذ الإصدار السابق.
            </label>
          </>
        )}

        {step === 1 && (
          <>
            <h2>من يقدّم الطلب؟</h2>
            <label className={x.choice}>
              <input type="radio" name="by" checked={!agent} onChange={() => setBy('self')} />
              <span className={s.grow}>
                <strong>أنا صاحب الوثيقة</strong>
                <small>{doc.holder}</small>
              </span>
            </label>
            {allowed.map((d) => (
              <label key={d.id} className={x.choice}>
                <input type="radio" name="by" checked={by === d.id} onChange={() => setBy(d.id)} />
                <span className={s.grow}>
                  <strong>{d.name}</strong>
                  <small>مفوّض حتى {longDate(d.until)}</small>
                </span>
              </label>
            ))}
            {allowed.length === 0 && (
              <p className={x.hint}>
                لا يوجد مفوّض لهذه الخدمة. <Link to={href('wallet')} go={() => go('wallet')} className={x.textLink}>أضف تفويضاً من المحفظة</Link>
              </p>
            )}
            <label className={x.check}>
              <input type="checkbox" checked={express} onChange={(e) => setExpress(e.target.checked)} />
              معالجة مستعجلة بمبلغ إضافي {sar(150)} قبل الضريبة
            </label>
          </>
        )}

        {step >= 2 && (
          <>
            <h2>{step === 2 ? 'بيان الرسوم' : 'الدفع التجريبي'}</h2>
            <table className={x.bill}>
              <tbody>
                <tr><th scope="row">رسوم التجديد</th><td>{sar(svc.fee, 2)}</td></tr>
                {bill.late > 0 && <tr><th scope="row">رسوم التأخر بعد الانتهاء</th><td>{sar(bill.late, 2)}</td></tr>}
                {bill.rush > 0 && <tr><th scope="row">المعالجة المستعجلة</th><td>{sar(bill.rush, 2)}</td></tr>}
                <tr><th scope="row">ضريبة القيمة المضافة <span className={s.num}>15%</span></th><td>{sar(bill.vat, 2)}</td></tr>
                <tr className={x.total}><th scope="row">الإجمالي</th><td>{sar(bill.total, 2)}</td></tr>
              </tbody>
            </table>
          </>
        )}

        {step === 3 && (
          <fieldset className={x.fieldset} disabled={pending}>
            <legend>لا تُدخل بيانات بطاقة حقيقية. اختر نتيجة المحاكاة.</legend>
            {[
              { id: 'ok', title: 'بطاقة تجريبية مقبولة', note: 'تنتهي بالرقم 0001' },
              { id: 'fail', title: 'بطاقة تجريبية مرفوضة', note: 'تنتهي بالرقم 0002' },
            ].map((c) => (
              <label key={c.id} className={x.choice}>
                <input type="radio" name="card" checked={card === c.id} onChange={() => { setCard(c.id); setError(''); }} />
                <span className={s.grow}>
                  <strong>{c.title}</strong>
                  <small>{c.note}</small>
                </span>
                <Icon name="card" />
              </label>
            ))}
          </fieldset>
        )}
      </div>

      {error && <p className={x.error} role="alert"><Icon name="alert" size={16} />{error}</p>}

      <footer className={x.actions}>
        {step > 0 ? (
          <button type="button" className={x.ghost} disabled={pending} onClick={() => { setError(''); setStep(step - 1); }}>
            <Icon name="arrowR" size={16} />السابق
          </button>
        ) : (
          <Link to={href('services')} go={() => go('services')} className={x.ghost}>إلغاء</Link>
        )}
        {step < 3 ? (
          <button type="button" className={x.cta} onClick={next}>التالي<Icon name="arrowL" size={16} /></button>
        ) : (
          <button type="button" className={x.cta} disabled={pending} onClick={pay}>
            {pending ? 'جارٍ تنفيذ الدفع' : <>ادفع {sar(bill.total, 2)} وقدّم الطلب</>}
          </button>
        )}
      </footer>
    </Sheaf>
  );
}

/* ───────── حجز موعد ───────── */
interface AppointmentProps {
  preset: string;
  bookings: Booking[];
  onBook: (b: Omit<Booking, 'id'>) => void;
  onCancel: (b: Booking) => void;
}

function Appointment({ preset, bookings, onBook, onCancel }: AppointmentProps) {
  const [serviceId, setServiceId] = useState(preset || 'attest');
  const [branch, setBranch] = useState(BRANCHES[0]);
  const days = workDays(8);
  const [date, setDate] = useState(days[0]);
  const [minute, setMinute] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const taken = (m: number) => slotTaken(branch, date, m) || bookings.some((b) => b.branch === branch && b.date === date && b.minute === m);
  const errors = {
    slot: minute === null || taken(minute) ? 'اختر وقتاً متاحاً.' : '',
    name: name.trim().length < 5 ? 'اكتب الاسم الكامل.' : '',
    mobile: /^05\d{8}$/.test(mobile) ? '' : 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام.',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.slot || errors.name || errors.mobile || minute === null) return;
    run(() => {
      onBook({ serviceId, branch, date, minute, name: name.trim(), mobile });
      setMinute(null); setName('');
      setMobile(''); setTried(false);
    });
  };

  return (
    <div className={x.split}>
      <form className={x.paper} onSubmit={submit} noValidate>
        <header className={x.paperHead}>
          <div>
            <p className={x.issuer}>{AGENCY}</p>
            <h1>حجز موعد في الفرع</h1>
          </div>
        </header>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>الخدمة</span>
            <select className={`${s.input} ${x.tall}`} value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              {SERVICES.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
            </select>
          </label>
          <label className={s.field}>
            <span>الفرع</span>
            <select className={`${s.input} ${x.tall}`} value={branch} onChange={(e) => { setBranch(e.target.value); setMinute(null); }}>
              {BRANCHES.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
        </div>

        <h2>اليوم</h2>
        <div className={x.days} role="group" aria-label="أيام العمل المتاحة">
          {days.map((d) => (
            <button key={d} type="button" aria-pressed={date === d} onClick={() => { setDate(d); setMinute(null); }}>
              <span>{gDate(d, { weekday: 'long' })}</span>
              <strong>{gDate(d, { day: 'numeric', month: 'short' })}</strong>
            </button>
          ))}
        </div>

        <h2>الوقت</h2>
        <div className={x.slots} role="group" aria-label="الأوقات">
          {SLOTS.map((m) => (
            <button key={m} type="button" disabled={taken(m)} aria-pressed={minute === m} onClick={() => setMinute(m)}>
              {minute === m && <Icon name="check" size={15} />}
              <span>{timeLabel(m)}</span>
              {taken(m) && <small>محجوز</small>}
            </button>
          ))}
        </div>
        {tried && errors.slot && <p className={x.error} role="alert">{errors.slot}</p>}

        <div className={s.formGrid}>
          <label className={s.field}>
            <span>الاسم الكامل</span>
            <input className={`${s.input} ${x.tall}`} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} />
            {tried && errors.name && <em className={x.fieldError}>{errors.name}</em>}
          </label>
          <label className={s.field}>
            <span>رقم الجوال</span>
            <input className={`${s.input} ${x.tall}`} inputMode="numeric" dir="ltr" placeholder="05XXXXXXXX" value={mobile} onChange={(e) => setMobile(e.target.value)} aria-invalid={tried && !!errors.mobile} />
            {tried && errors.mobile && <em className={x.fieldError}>{errors.mobile}</em>}
          </label>
        </div>
        <footer className={x.actions}>
          <button type="submit" className={x.cta} disabled={pending}>{pending ? 'جارٍ تأكيد الموعد' : 'تأكيد الموعد'}</button>
        </footer>
      </form>

      <aside className={x.side}>
        <h2>مواعيدي</h2>
        {bookings.length === 0 ? (
          <div className={x.blank}>
            <Icon name="calendar" size={28} />
            <p>لا مواعيد محجوزة. اختر يوماً ووقتاً ثم أكّد.</p>
          </div>
        ) : (
          <ul className={x.tickets}>
            {bookings.map((b) => (
              <li key={b.id}>
                <span className={`${x.code} ${s.num}`}>{b.id}</span>
                <strong>{serviceById(b.serviceId)?.title}</strong>
                <small>{gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(b.minute)}</small>
                <small>{b.branch}</small>
                <button type="button" className={x.textLink} onClick={() => onCancel(b)}>إلغاء الموعد</button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

/* ───────── الطلبات والتتبع ───────── */
function Requests({ requests, href, go }: { requests: Request[]; href: Href; go: Go }) {
  const [filter, setFilter] = useState<'all' | 'open' | 'closed'>('all');
  const list = requests.filter((r) => filter === 'all' || (filter === 'open') === isOpen(r));
  return (
    <>
      <header className={x.pageTitle}>
        <h1>طلباتي</h1>
        <div className={x.filters} role="group" aria-label="حالة الطلبات">
          {([['all', 'الكل'], ['open', 'قيد المعالجة'], ['closed', 'منتهية']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {filter === id && <Icon name="check" size={15} />}
              {label}
            </button>
          ))}
        </div>
      </header>
      {list.length === 0 ? (
        <div className={x.blank}>
          <Icon name="inbox" size={30} />
          <p>لا توجد طلبات في هذه القائمة.</p>
          <Link to={href('services')} go={() => go('services')} className={x.cta}>تصفح الخدمات</Link>
        </div>
      ) : (
        <ul className={x.index}>
          {list.map((r) => (
            <li key={r.ref}>
              <span className={`${x.code} ${s.num}`}>{r.ref}</span>
              <div className={x.indexMain}>
                <h3>{serviceById(r.serviceId)?.title}</h3>
                <p>{stageLabel(r)}</p>
                <span className={x.meter} aria-hidden="true">
                  {STAGES.map((st, i) => <i key={st} className={!r.cancelled && i < r.log.length ? x.filled : ''} />)}
                </span>
                <small>قُدّم في {longDate(r.log[0])}، المبلغ {sar(r.total, 2)}</small>
              </div>
              <Link to={href('requests', r.ref)} go={() => go('requests', r.ref)} className={x.ghost}>تتبع الطلب</Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

interface TrackingProps {
  request: Request;
  doc?: Doc;
  onAdvance: () => void;
  onCancel: () => void;
  href: Href;
  go: Go;
}

function Tracking({ request, doc, onAdvance, onCancel, href, go }: TrackingProps) {
  const svc = serviceById(request.serviceId);
  const issued = !request.cancelled && request.log.length === STAGES.length;
  return (
    <>
      <Link to={href('requests')} go={() => go('requests')} className={x.back}><Icon name="arrowR" size={16} />كل الطلبات</Link>
      <Sheaf
        reference={request.ref}
        title={svc?.title ?? 'طلب خدمة'}
        aside={
          <div className={x.status} role="status">
            {issued && <span className={x.stamp}>صدرت</span>}
            <p>
              الحالة الحالية: <strong>{stageLabel(request)}</strong>
            </p>
          </div>
        }
      >
        <dl className={x.facts}>
          <div><dt>الوثيقة</dt><dd><span className={s.num}>{doc?.number}</span></dd></div>
          <div><dt>مقدّم الطلب</dt><dd>{request.submittedBy}</dd></div>
          <div><dt>المبلغ المدفوع تجريبياً</dt><dd>{sar(request.total, 2)}</dd></div>
          <div><dt>نوع المعالجة</dt><dd>{request.express ? 'مستعجلة' : 'عادية'}</dd></div>
        </dl>

        <ol className={x.timeline}>
          {STAGES.map((st, i) => {
            const done = i < request.log.length;
            return (
              <li key={st} className={done ? x.done : ''}>
                <span>{done ? <Icon name="check" size={14} /> : i + 1}</span>
                <div>
                  <strong>{st}</strong>
                  <small>{done ? longDate(request.log[i]) : request.cancelled ? 'لن تُنفَّذ' : 'لم تبدأ بعد'}</small>
                </div>
              </li>
            );
          })}
        </ol>

        {issued && doc && (
          <p className={x.hint}>
            الوثيقة المجددة سارية حتى {longDate(doc.expiry)}. <Link to={href('wallet')} go={() => go('wallet')} className={x.textLink}>عرضها في المحفظة</Link>
          </p>
        )}
        {isOpen(request) && (
          <footer className={x.actions}>
            {request.log.length === 1 ? (
              <button type="button" className={x.ghost} onClick={onCancel}>سحب الطلب</button>
            ) : (
              <span className={x.hint}>لا يمكن سحب الطلب بعد بدء التدقيق.</span>
            )}
            <button type="button" className={x.cta} onClick={onAdvance}>محاكاة المرحلة التالية</button>
          </footer>
        )}
      </Sheaf>
    </>
  );
}

/* ───────── المحفظة والتفويض ───────── */
interface WalletProps {
  docs: Doc[];
  delegates: Delegate[];
  requests: Request[];
  onAdd: (d: Omit<Delegate, 'id'>) => void;
  onRevoke: (d: Delegate) => void;
  href: Href;
  go: Go;
}

function DelegateForm({ onAdd }: { onAdd: (d: Omit<Delegate, 'id'>) => void }) {
  const [name, setName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [mobile, setMobile] = useState('');
  const [days, setDays] = useState(30);
  const [scope, setScope] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors = {
    name: name.trim().length < 5 ? 'اكتب اسم المفوّض الكامل.' : '',
    nationalId: /^[12]\d{9}$/.test(nationalId) ? '' : 'رقم الهوية 10 أرقام ويبدأ بـ 1 أو 2.',
    mobile: /^05\d{8}$/.test(mobile) ? '' : 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام.',
    scope: scope.length ? '' : 'اختر خدمة واحدة على الأقل.',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => {
      onAdd({ name: name.trim(), nationalId, mobile, scope, until: addDays(todayIso(), days) });
      setName(''); setNationalId('');
      setMobile(''); setScope([]);
      setTried(false);
    });
  };
  const toggle = (id: string) => setScope((list) => (list.includes(id) ? list.filter((v) => v !== id) : [...list, id]));
  const fields = [
    { key: 'name', label: 'اسم المفوّض', value: name, set: setName, ltr: false },
    { key: 'nationalId', label: 'رقم الهوية (تجريبي)', value: nationalId, set: setNationalId, ltr: true },
    { key: 'mobile', label: 'رقم الجوال', value: mobile, set: setMobile, ltr: true },
  ] as const;

  return (
    <form className={x.paper} onSubmit={submit} noValidate>
      <h2>تفويض جديد</h2>
      <div className={s.formGrid}>
        {fields.map((f) => (
          <label key={f.key} className={s.field}>
            <span>{f.label}</span>
            <input className={`${s.input} ${x.tall}`} dir={f.ltr ? 'ltr' : undefined} inputMode={f.ltr ? 'numeric' : undefined} value={f.value} onChange={(e) => f.set(e.target.value)} aria-invalid={tried && !!errors[f.key]} />
            {tried && errors[f.key] && <em className={x.fieldError}>{errors[f.key]}</em>}
          </label>
        ))}
        <label className={s.field}>
          <span>مدة التفويض</span>
          <select className={`${s.input} ${x.tall}`} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={30}>30 يوماً</option>
            <option value={90}>90 يوماً</option>
            <option value={180}>180 يوماً</option>
          </select>
        </label>
      </div>
      <fieldset className={x.fieldset}>
        <legend>الخدمات المسموح بها</legend>
        {SERVICES.filter((v) => v.channel === 'online').map((v) => (
          <label key={v.id} className={x.check}>
            <input type="checkbox" checked={scope.includes(v.id)} onChange={() => toggle(v.id)} />
            {v.title}
          </label>
        ))}
      </fieldset>
      {tried && errors.scope && <p className={x.error} role="alert">{errors.scope}</p>}
      <footer className={x.actions}>
        <button type="submit" className={x.cta} disabled={pending}>{pending ? 'جارٍ إصدار التفويض' : 'إصدار التفويض'}</button>
      </footer>
    </form>
  );
}

function Wallet({ docs, delegates, requests, onAdd, onRevoke, href, go }: WalletProps) {
  return (
    <>
      <header className={x.pageTitle}><h1>محفظة الوثائق</h1></header>
      <ul className={x.certs}>
        {docs.map((d) => {
          const st = docState(d);
          const open = requests.find((r) => r.docId === d.id && isOpen(r));
          return (
            <li key={d.id}>
              <div className={x.certTop}>
                <h2>{d.title}</h2>
                <Seal size={58} label="عيّنة" />
              </div>
              <p className={`${x.certNumber} ${s.num}`}>{d.number}</p>
              <p>{d.holder}، {d.place}</p>
              <p>
                <small>الانتهاء: {longDate(d.expiry)}</small>
                <small>الموافق {hijri(d.expiry)}</small>
              </p>
              <div className={x.certFoot}>
                <span className={`${x.state} ${st.tone}`}><Icon name={st.icon} size={14} />{st.label}</span>
                {open ? (
                  <Link to={href('requests', open.ref)} go={() => go('requests', open.ref)} className={x.textLink}>طلب التجديد قيد المعالجة</Link>
                ) : (
                  <Link to={href('apply', d.serviceId)} go={() => go('apply', d.serviceId)} className={x.textLink}>تجديد</Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className={x.split}>
        <DelegateForm onAdd={onAdd} />
        <aside className={x.side}>
          <h2>المفوّضون</h2>
          {delegates.length === 0 ? (
            <div className={x.blank}>
              <Icon name="users" size={28} />
              <p>لا يوجد مفوّضون. أصدر تفويضاً ليقدّم غيرك الطلبات نيابةً عنك.</p>
            </div>
          ) : (
            <ul className={x.tickets}>
              {delegates.map((d) => (
                <li key={d.id}>
                  <strong>{d.name}</strong>
                  <small>جوال <span className={s.num}>{d.mobile}</span></small>
                  <small>{d.scope.map((id) => serviceById(id)?.title).join('، ')}</small>
                  <span className={`${x.state} ${activeDelegate(d) ? x.good : x.bad}`}>
                    {activeDelegate(d) ? `ساري حتى ${longDate(d.until)}` : d.revoked ? 'ملغى' : 'منتهي'}
                  </span>
                  {activeDelegate(d) && (
                    <button type="button" className={x.textLink} onClick={() => onRevoke(d)}>إلغاء التفويض</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}

/* ───────── الجذر ───────── */
const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'services', label: 'الخدمات', icon: 'grid' },
  { id: 'appointment', label: 'المواعيد', icon: 'calendar' },
  { id: 'requests', label: 'طلباتي', icon: 'inbox' },
  { id: 'wallet', label: 'المحفظة', icon: 'wallet' },
];
const TITLES: Record<Page, string> = {
  services: 'دليل الخدمات',
  apply: 'طلب تجديد',
  appointment: 'حجز موعد',
  requests: 'طلباتي',
  wallet: 'محفظة الوثائق',
};

interface Confirm { title: string; text: string; action: string; run: () => void }

export default function Muamala() {
  const { page, param, go, href } = useRoute('muamala', PAGES, PAGES[0]);
  const [docs, setDocs] = usePersisted<Doc[]>('muamala:docs', seedDocs);
  const [requests, setRequests] = usePersisted<Request[]>('muamala:requests', seedRequests);
  const [bookings, setBookings] = usePersisted<Booking[]>('muamala:bookings', []);
  const [delegates, setDelegates] = usePersisted<Delegate[]>('muamala:delegates', seedDelegates);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [toast, notify] = useToast();
  useTitle(`${TITLES[page]} — ${APP}`);

  const submit = (r: Omit<Request, 'ref'>) => {
    const ref = `MU-${4180 + requests.length + 1}`;
    setRequests((list) => [{ ...r, ref }, ...list]);
    notify(`قُدّم الطلب بالرقم ${ref}`);
    go('requests', ref);
  };

  const advance = (r: Request) => {
    const log = [...r.log, todayIso()];
    setRequests((list) => list.map((v) => (v.ref === r.ref ? { ...v, log } : v)));
    if (log.length === STAGES.length) {
      setDocs((list) => list.map((d) => (d.id === r.docId ? { ...d, expiry: addDays(d.expiry > todayIso() ? d.expiry : todayIso(), 365) } : d)));
      notify('صدرت الوثيقة وحُدّثت المحفظة');
    } else notify(`انتقل الطلب إلى: ${STAGES[log.length - 1]}`);
  };

  const current = requests.find((r) => r.ref === param);
  const svc = serviceById(param);

  let body: ReactNode;
  if (page === 'apply') {
    body = svc && svc.channel === 'online' ? (
      <Wizard key={svc.id} svc={svc} docs={docs} requests={requests} delegates={delegates} onSubmit={submit} href={href} go={go} />
    ) : (
      <NotFound text="هذه الخدمة غير متاحة إلكترونياً" to={href('services')} go={() => go('services')} back="العودة إلى الخدمات" />
    );
  } else if (page === 'appointment') {
    body = param && !svc ? (
      <NotFound text="لم نجد هذه الخدمة" to={href('services')} go={() => go('services')} back="العودة إلى الخدمات" />
    ) : (
      <Appointment
        key={param}
        preset={param}
        bookings={bookings}
        onBook={(b) => {
          const id = `MW-${b.date.slice(5, 7)}${b.date.slice(8)}-${SLOTS.indexOf(b.minute) + 1}${BRANCHES.indexOf(b.branch) + 1}`;
          setBookings((list) => [{ ...b, id }, ...list]);
          notify(`تأكد موعدك بالرقم ${id}`);
        }}
        onCancel={(b) =>
          setConfirm({
            title: 'إلغاء الموعد',
            text: `سيُلغى الموعد ${b.id} ويصبح وقته متاحاً لغيرك.`,
            action: 'ألغِ الموعد',
            run: () => {
              setBookings((list) => list.filter((v) => v.id !== b.id));
              notify('أُلغي الموعد');
            },
          })
        }
      />
    );
  } else if (page === 'requests' && param) {
    body = current ? (
      <Tracking
        request={current}
        doc={docs.find((d) => d.id === current.docId)}
        href={href}
        go={go}
        onAdvance={() => advance(current)}
        onCancel={() =>
          setConfirm({
            title: 'سحب الطلب',
            text: `سيُغلق الطلب ${current.ref} ويمكنك تقديم طلب جديد للوثيقة نفسها.`,
            action: 'اسحب الطلب',
            run: () => {
              setRequests((list) => list.map((v) => (v.ref === current.ref ? { ...v, cancelled: true } : v)));
              notify('سُحب الطلب');
            },
          })
        }
      />
    ) : (
      <NotFound text="لا يوجد طلب بهذا الرقم" to={href('requests')} go={() => go('requests')} back="كل الطلبات" />
    );
  } else if (page === 'requests') {
    body = <Requests requests={requests} href={href} go={go} />;
  } else if (page === 'wallet') {
    body = (
      <Wallet
        docs={docs}
        delegates={delegates}
        requests={requests}
        href={href}
        go={go}
        onAdd={(d) => {
          setDelegates((list) => [{ ...d, id: `g${list.length + 1}` }, ...list]);
          notify('صدر التفويض');
        }}
        onRevoke={(d) =>
          setConfirm({
            title: 'إلغاء التفويض',
            text: `لن يستطيع ${d.name} تقديم طلبات جديدة نيابةً عنك.`,
            action: 'ألغِ التفويض',
            run: () => {
              setDelegates((list) => list.map((v) => (v.id === d.id ? { ...v, revoked: true } : v)));
              notify('أُلغي التفويض');
            },
          })
        }
      />
    );
  } else {
    body = <Services requests={requests} docs={docs} href={href} go={go} />;
  }

  const openCount = requests.filter(isOpen).length;
  const active = page === 'apply' ? 'services' : page;

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <Link to={href('services')} go={() => go('services')} className={x.brand}>
          <Icon name="building" size={24} />
          <span>
            <strong>{APP}</strong>
            <small>بوابة تجريبية</small>
          </span>
        </Link>
        <nav aria-label="أقسام البوابة" className={x.nav}>
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
              {n.id === 'requests' && openCount > 0 && <b className={s.num}>{openCount}</b>}
            </Link>
          ))}
        </nav>
      </header>

      <main className={x.main}>{body}</main>

      <footer className={x.foot}>جهة وأسماء وأرقام افتراضية لأغراض العرض. لا تُنفَّذ أي معاملة أو عملية دفع حقيقية.</footer>

      {confirm && (
        <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
          <p>{confirm.text}</p>
          <div className={x.actions}>
            <button type="button" className={x.ghost} onClick={() => setConfirm(null)}>تراجع</button>
            <button type="button" className={`${s.btnDanger} ${x.tall}`} onClick={() => { confirm.run(); setConfirm(null); }}>{confirm.action}</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
