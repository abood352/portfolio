import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-kufi-arabic/800.css';
import x from './muamala.module.css';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import { gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';

const APP = 'معاملة';
const AGENCY = 'مركز خدمات الأعمال المحلية';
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
  own?: boolean;
}

const seedDocs = (): Doc[] => {
  const t = todayIso();
  return [
    { id: 'd1', serviceId: 'shop-permit', title: 'رخصة محل: قرطاسية الواحة', number: 'RK-40-18273', holder: 'فهد بن سالم العتيبي', place: 'حي النرجس، الرياض', expiry: addDays(t, 19) },
    { id: 'd2', serviceId: 'sign-permit', title: 'تصريح لوحة: قرطاسية الواحة', number: 'LH-12-00931', holder: 'فهد بن سالم العتيبي', place: 'حي النرجس، الرياض', expiry: addDays(t, -6) },
    { id: 'd3', serviceId: 'cart-permit', title: 'تصريح عربة قهوة', number: 'AR-07-55120', holder: 'فهد بن سالم العتيبي', place: 'ممشى الياسمين، الرياض', expiry: addDays(t, 146) },
    { id: 'd4', serviceId: 'fence-permit', title: 'تصريح سياج مؤقت', number: 'SJ-03-07764', holder: 'فهد بن سالم العتيبي', place: 'حي الملقا، الرياض', expiry: addDays(t, 48) },
    { id: 'd5', serviceId: 'shop-permit', title: 'رخصة محل: مؤسسة ركن الواحة للأدوات المكتبية وخدمات الطلاب', number: 'RK-41-02956', holder: 'فهد بن سالم العتيبي', place: 'حي النرجس، الرياض', expiry: addDays(t, 11) },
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
    { ref: '2026-018364', serviceId: 'fence-permit', docId: 'd4', submittedBy: 'صاحب الحساب', total: 690, express: false, log: [addDays(t, -4), addDays(t, -2)] },
    { ref: '2026-012508', serviceId: 'shop-permit', docId: 'd5', submittedBy: 'صاحب الحساب', total: 1150, express: true, log: [addDays(t, -63)], cancelled: true },
    { ref: '2026-007941', serviceId: 'cart-permit', docId: 'd3', submittedBy: 'صاحب الحساب', total: 517.5, express: false, log: [addDays(t, -224), addDays(t, -223), addDays(t, -222), addDays(t, -221), addDays(t, -219)] },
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
  { id: 'g1', name: 'نورة بنت عبدالله القحطاني', nationalId: '1083527416', mobile: '0553092817', scope: ['shop-permit', 'sign-permit'], until: addDays(todayIso(), 90) },
  { id: 'g2', name: 'ماجد الدوسري', nationalId: '1046629385', mobile: '', scope: ['cart-permit'], until: addDays(todayIso(), -34) },
];

/* ───────── مساعدات مشتقة ───────── */
const serviceById = (id: string) => SERVICES.find((v) => v.id === id);
const isOpen = (r: Request) => !r.cancelled && r.log.length < STAGES.length;
const stageLabel = (r: Request) => (r.cancelled ? 'ملغى' : STAGES[r.log.length - 1]);
const activeDelegate = (d: Delegate) => !d.revoked && d.until >= todayIso();
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

function docState(d: Doc) {
  const left = daysBetween(todayIso(), d.expiry);
  if (left < 0) return { left, label: 'منتهية', tone: x.bad };
  if (left <= 30) return { left, label: 'تنتهي قريباً', tone: x.warn };
  return { left, label: 'سارية', tone: x.good };
}

/** Arabic day counts with the right noun form */
const dayCount = (n: number) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n <= 10 ? `${n} أيام` : `${n} يوماً`);
const workSpan = (n: number) => (n === 1 ? 'يوم عمل واحد' : n === 2 ? 'يوما عمل' : n <= 10 ? `${n} أيام عمل` : `${n} يوم عمل`);
const duration = (svc: Service, express: boolean) => workSpan(express ? Math.ceil(svc.days / 2) : svc.days);
const dueText = (left: number) => (left < 0 ? `متأخرة ${left === -1 ? 'بيوم واحد' : left === -2 ? 'بيومين' : dayCount(-left)}` : left === 0 ? 'تنتهي اليوم' : `باقي ${dayCount(left)}`);
const mask = (v: string) => `${v.slice(0, 2)}•••••${v.slice(-3)}`;

/** All-day calendar reminder 30 days before expiry (today if already closer) */
function downloadReminder(d: Doc) {
  const lead = addDays(d.expiry, -30);
  const day = lead > todayIso() ? lead : todayIso();
  const compact = (iso: string) => iso.replace(/-/g, '');
  const esc = (v: string) => v.replace(/[\\;,]/g, '\\$&');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//muamala//AR', 'BEGIN:VEVENT',
    `UID:${d.id}-${compact(d.expiry)}@muamala`,
    `DTSTAMP:${compact(todayIso())}T000000Z`,
    `DTSTART;VALUE=DATE:${compact(day)}`,
    `DTEND;VALUE=DATE:${compact(addDays(day, 1))}`,
    `SUMMARY:${esc(`تجديد ${d.title}`)}`,
    `DESCRIPTION:${esc(`رقم ${d.number}، تنتهي في ${longDate(d.expiry)}`)}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `reminder-${d.number}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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

/* ───────── الورقة وقسيمة المراجعة ───────── */
/** The stub the applicant keeps, separated from the form by a tear line */
function Slip({ rows, reference, issued, children }: { rows: [string, ReactNode][]; reference?: string; issued?: boolean; children?: ReactNode }) {
  return (
    <aside className={x.slip} aria-label="قسيمة المراجعة">
      <h2>قسيمة المراجعة</h2>
      {reference ? <p className={`${x.slipRef} ${s.num}`}>{reference}</p> : <p className={x.slipBlank}>يصدر الرقم بعد الدفع</p>}
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      {issued && <p className={x.stamp}>صدرت</p>}
      {children}
      <p className={x.slipAgency}>{AGENCY}</p>
    </aside>
  );
}

function Sheaf({ title, children, slip }: { title: string; children: ReactNode; slip: ReactNode }) {
  return (
    <article className={x.sheaf}>
      <div className={x.sheafBody}>
        <h1>{title}</h1>
        {children}
      </div>
      {slip}
    </article>
  );
}

function NotFound({ text, to, go, back }: { text: string; to: string; go: () => void; back: string }) {
  return (
    <div className={x.blank}>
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
  const due = docs
    .filter((d) => docState(d).left <= 30 && !requests.some((r) => r.docId === d.id && isOpen(r)))
    .sort((a, b) => a.expiry.localeCompare(b.expiry));

  return (
    <>
      <header className={x.pageTitle}>
        <h1>دليل الخدمات</h1>
        <label className={x.search}>
          <Icon name="search" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم الخدمة أو رمزها" aria-label="البحث في دليل الخدمات" />
        </label>
      </header>

      {due.length > 0 && (
        <section className={x.notice} aria-label="وثائق تحتاج إلى تجديد">
          <h2>وثائق مستحقة التجديد</h2>
          <ul>
            {due.map((d) => (
              <li key={d.id} className={x.dueRow}>
                <span>
                  <strong>{d.title}</strong>
                  <small><span className={s.num}>{d.number}</span></small>
                </span>
                <span>{longDate(d.expiry)}</span>
                <span className={docState(d).tone}>{dueText(docState(d).left)}</span>
                <Link to={href('apply', d.id)} go={() => go('apply', d.id)} className={x.textLink}>تجديد</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={x.filters} role="group" aria-label="تصنيف الخدمات">
        {(['الكل', 'محلات', 'بناء', 'وثائق'] as const).map((c) => (
          <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className={x.blank}>
          <p>لا توجد خدمة تطابق بحثك.</p>
          <button type="button" className={x.ghost} onClick={() => { setQuery(''); setCat('الكل'); }}>مسح البحث</button>
        </div>
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr><th scope="col">الرمز</th><th scope="col">الخدمة</th><th scope="col">الرسوم</th><th scope="col">المدة</th><th scope="col"><span className={x.srOnly}>الإجراء</span></th></tr>
            </thead>
            <tbody>
              {list.map((v) => {
                const page: Page = v.channel === 'online' ? 'apply' : 'appointment';
                return (
                  <tr key={v.id}>
                    <td data-label="الرمز" className={x.nowrap}><span className={s.num}>{v.code}</span></td>
                    <td data-label="الخدمة" className={x.wide}>
                      <strong>{v.title}</strong>
                      <small>{v.desc}</small>
                    </td>
                    <td data-label="الرسوم" className={x.nowrap}>{sar(v.fee)}</td>
                    <td data-label="المدة" className={x.nowrap}>{workSpan(v.days)}</td>
                    <td className={x.nowrap}>
                      <Link to={href(page, v.id)} go={() => go(page, v.id)} className={x.textLink}>
                        {v.channel === 'online' ? 'تقديم الطلب' : 'حجز موعد'}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── معالج تجديد التصريح ───────── */
const STEPS = ['الوثيقة', 'مقدّم الطلب', 'الرسوم', 'الدفع'];

interface WizardProps {
  svc: Service;
  preset: string;
  docs: Doc[];
  requests: Request[];
  delegates: Delegate[];
  onSubmit: (r: Omit<Request, 'ref'>) => void;
  href: Href;
  go: Go;
}

function Wizard({ svc, preset, docs, requests, delegates, onSubmit, href, go }: WizardProps) {
  const mine = docs.filter((d) => d.serviceId === svc.id);
  const busy = (id: string) => requests.some((r) => r.docId === id && isOpen(r));
  const [step, setStep] = useState(0);
  const [docId, setDocId] = useState(() => {
    const free = mine.filter((d) => !busy(d.id)).sort((a, b) => a.expiry.localeCompare(b.expiry));
    return (free.find((d) => d.id === preset) ?? free[0])?.id ?? '';
  });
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
        <h1>لا توجد وثيقة قابلة للتجديد</h1>
        <p>لا توجد في المحفظة وثيقة لهذه الخدمة دون طلب قائم.</p>
        <Link to={href('wallet', 'add')} go={() => go('wallet', 'add')} className={x.cta}>إضافة وثيقة</Link>
        <Link to={href('requests')} go={() => go('requests')} className={x.ghost}>طلباتي</Link>
      </div>
    );
  }

  const next = () => {
    if (step === 0 && !declared) return setError('أقرّ بصحة بيانات الوثيقة للمتابعة.');
    setError('');
    setStep(step + 1);
  };

  const pay = () => {
    if (!card) return setError('اختر بطاقة.');
    setError('');
    run(() => {
      if (card === 'fail') return setError('رُفضت العملية. اختر البطاقة المقبولة وأعد المحاولة.');
      onSubmit({ serviceId: svc.id, docId: doc.id, submittedBy: agent ? agent.name : 'صاحب الحساب', total: bill.total, express, log: [todayIso()] });
    }, 1100);
  };

  return (
    <Sheaf
      title={svc.title}
      slip={<Slip rows={[['رمز الخدمة', <span className={s.num}>{svc.code}</span>], ['تاريخ التقديم', 'عند الدفع'], ['المبلغ', sar(bill.total, 2)]]} />}
    >
      <ol className={x.steps} aria-label="خطوات الطلب">
        {STEPS.map((label, i) => (
          <li key={label} className={i < step ? x.done : i === step ? x.current : ''} aria-current={i === step ? 'step' : undefined}>
            <span className={s.num}>{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      <div className={x.stepBody} key={step}>
        {step === 0 && (
          <>
            <h2>الوثيقة المطلوب تجديدها</h2>
            <div className={x.choices}>
            {mine.map((d) => (
              <label key={d.id} className={x.choice}>
                <input type="radio" name="doc" checked={docId === d.id} disabled={busy(d.id)} onChange={() => setDocId(d.id)} />
                <span className={x.grow}>
                  <strong>{d.title}</strong>
                  <small>
                    <span className={s.num}>{d.number}</span>، {d.place}
                  </small>
                </span>
                <span className={`${x.state} ${docState(d).tone}`}>{busy(d.id) ? 'لها طلب قائم' : docState(d).label}</span>
              </label>
            ))}
            </div>
            <label className={x.check}>
              <input type="checkbox" checked={declared} onChange={(e) => { setDeclared(e.target.checked); setError(''); }} />
              أقرّ بأن بيانات الوثيقة والموقع لم تتغير منذ الإصدار السابق.
            </label>
          </>
        )}

        {step === 1 && (
          <>
            <h2>من يقدّم الطلب؟</h2>
            <div className={x.choices}>
            <label className={x.choice}>
              <input type="radio" name="by" checked={!agent} onChange={() => setBy('self')} />
              <span className={x.grow}>
                <strong>أنا صاحب الوثيقة</strong>
                <small>{doc.holder}</small>
              </span>
            </label>
            {allowed.map((d) => (
              <label key={d.id} className={x.choice}>
                <input type="radio" name="by" checked={by === d.id} onChange={() => setBy(d.id)} />
                <span className={x.grow}>
                  <strong>{d.name}</strong>
                  <small>مفوّض حتى {longDate(d.until)}</small>
                </span>
              </label>
            ))}
            </div>
            {allowed.length === 0 && (
              <p className={x.hint}>
                لا يوجد مفوّض لهذه الخدمة. <Link to={href('wallet')} go={() => go('wallet')} className={x.textLink}>أضف تفويضاً من المحفظة</Link>
              </p>
            )}
            <label className={x.check}>
              <input type="checkbox" checked={express} onChange={(e) => setExpress(e.target.checked)} />
              معالجة مستعجلة، المهلة {duration(svc, true)} بدل {duration(svc, false)}، برسوم {sar(150)} قبل الضريبة
            </label>
          </>
        )}

        {step >= 2 && (
          <>
            <h2>{step === 2 ? 'بيان الرسوم' : 'الدفع'}</h2>
            <table className={x.bill}>
              <tbody>
                <tr><th scope="row">رسوم التجديد</th><td>{sar(svc.fee, 2)}</td></tr>
                {bill.late > 0 && <tr><th scope="row">رسوم التأخر بعد الانتهاء</th><td>{sar(bill.late, 2)}</td></tr>}
                {bill.rush > 0 && <tr><th scope="row">المعالجة المستعجلة</th><td>{sar(bill.rush, 2)}</td></tr>}
                <tr><th scope="row">ضريبة القيمة المضافة <span className={s.num}>15%</span></th><td>{sar(bill.vat, 2)}</td></tr>
                <tr className={x.total}><th scope="row">الإجمالي</th><td>{sar(bill.total, 2)}</td></tr>
              </tbody>
            </table>
            <p className={x.hint}>المهلة المتوقعة: {duration(svc, express)}</p>
          </>
        )}

        {step === 3 && (
          <fieldset className={x.fieldset} disabled={pending}>
            <legend>لا تُدخل بيانات بطاقة حقيقية. اختر نتيجة المحاكاة.</legend>
            <div className={x.choices}>
            {[
              { id: 'ok', title: 'بطاقة مقبولة', note: 'تنتهي بالرقم 0001' },
              { id: 'fail', title: 'بطاقة مرفوضة', note: 'تنتهي بالرقم 0002' },
            ].map((c) => (
              <label key={c.id} className={x.choice}>
                <input type="radio" name="card" checked={card === c.id} onChange={() => { setCard(c.id); setError(''); }} />
                <span className={x.grow}>
                  <strong>{c.title}</strong>
                  <small>{c.note}</small>
                </span>
              </label>
            ))}
            </div>
          </fieldset>
        )}
      </div>

      {error && <p className={x.error} role="alert"><Icon name="alert" size={16} />{error}</p>}

      <footer className={x.actions}>
        {step > 0 ? (
          <button type="button" className={x.ghost} disabled={pending} onClick={() => { setError(''); setStep(step - 1); }}>
            السابق
          </button>
        ) : (
          <Link to={href('services')} go={() => go('services')} className={x.ghost}>إلغاء</Link>
        )}
        {step < 3 ? (
          <button type="button" className={x.cta} onClick={next}>التالي</button>
        ) : (
          <button type="button" className={x.cta} disabled={pending} onClick={pay}>
            {pending ? 'جارٍ تنفيذ الدفع' : <>دفع {sar(bill.total, 2)}</>}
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
    name: name.trim().length < 3 ? 'اكتب الاسم، 3 أحرف على الأقل.' : '',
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
        <h1>حجز موعد في الفرع</h1>
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>الخدمة</span>
            <select className={x.input} value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              {SERVICES.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
            </select>
          </label>
          <label className={x.field}>
            <span>الفرع</span>
            <select className={x.input} value={branch} onChange={(e) => { setBranch(e.target.value); setMinute(null); }}>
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
              <span>{timeLabel(m)}</span>
              {taken(m) && <small>محجوز</small>}
            </button>
          ))}
        </div>
        {tried && errors.slot && <p className={x.error} role="alert">{errors.slot}</p>}

        <div className={x.formGrid}>
          <label className={x.field}>
            <span>الاسم الكامل</span>
            <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} />
            {tried && errors.name && <em className={x.fieldError}>{errors.name}</em>}
          </label>
          <label className={x.field}>
            <span>رقم الجوال</span>
            <input className={x.input} inputMode="numeric" dir="ltr" placeholder="05XXXXXXXX" value={mobile} onChange={(e) => setMobile(e.target.value)} aria-invalid={tried && !!errors.mobile} />
            {tried && errors.mobile && <em className={x.fieldError}>{errors.mobile}</em>}
          </label>
        </div>
        <footer className={x.actions}>
          <button type="submit" className={x.cta} disabled={pending}>{pending ? 'جارٍ الحجز' : 'حجز'}</button>
        </footer>
      </form>

      <aside className={x.side}>
        <h2>مواعيدي</h2>
        {bookings.length === 0 ? (
          <div className={x.blank}>
            <p>لا مواعيد محجوزة. اختر يوماً ووقتاً.</p>
          </div>
        ) : (
          <ul className={x.tickets}>
            {bookings.map((b) => (
              <li key={b.id}>
                <Slip
                  reference={b.id}
                  rows={[
                    ['الخدمة', serviceById(b.serviceId)?.title],
                    ['الموعد', <>{gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(b.minute)}</>],
                    ['الفرع', b.branch],
                    ['الرسوم قبل الضريبة', sar(serviceById(b.serviceId)?.fee ?? 0, 2)],
                  ]}
                >
                  <button type="button" className={x.textLink} onClick={() => onCancel(b)}>إلغاء الموعد</button>
                </Slip>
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
          {([['all', 'الكل'], ['open', 'قيد المعالجة'], ['closed', 'مغلقة']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </header>
      {list.length === 0 ? (
        <div className={x.blank}>
          <p>لا توجد طلبات في هذه القائمة.</p>
          <Link to={href('services')} go={() => go('services')} className={x.cta}>دليل الخدمات</Link>
        </div>
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr><th scope="col">المرجع</th><th scope="col">الخدمة</th><th scope="col">المرحلة</th><th scope="col">التقديم</th><th scope="col">المبلغ</th><th scope="col"><span className={x.srOnly}>الإجراء</span></th></tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.ref}>
                  <td data-label="المرجع" className={x.nowrap}><span className={s.num}>{r.ref}</span></td>
                  <td data-label="الخدمة" className={x.wide}><strong>{serviceById(r.serviceId)?.title}</strong></td>
                  <td data-label="المرحلة" className={r.cancelled ? x.bad : undefined}>
                    {r.cancelled ? 'ملغى' : <>{r.log.length} من {STAGES.length}، {stageLabel(r)}</>}
                  </td>
                  <td data-label="التقديم" className={x.nowrap}>{longDate(r.log[0])}</td>
                  <td data-label="المبلغ" className={x.nowrap}>{sar(r.total, 2)}</td>
                  <td className={x.nowrap}><Link to={href('requests', r.ref)} go={() => go('requests', r.ref)} className={x.textLink}>تتبع</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

interface TrackingProps {
  request: Request;
  doc?: Doc;
  onAdvance: () => void;
  onCancel: () => void;
  onCopy: (text: string) => void;
  href: Href;
  go: Go;
}

function Tracking({ request, doc, onAdvance, onCancel, onCopy, href, go }: TrackingProps) {
  const svc = serviceById(request.serviceId);
  const issued = !request.cancelled && request.log.length === STAGES.length;
  // fee lines are derived back from the paid total
  const sub = Math.round((request.total / 1.15) * 100) / 100;
  const rush = request.express ? 150 : 0;
  const base = svc?.fee ?? sub - rush;
  const late = Math.round((sub - base - rush) * 100) / 100;
  const receipt = [
    AGENCY,
    `رقم الطلب: ${request.ref}`,
    `الخدمة: ${svc?.title ?? ''}`,
    `رقم الوثيقة: ${doc?.number ?? 'محذوفة من المحفظة'}`,
    `المرحلة: ${stageLabel(request)}`,
    `المبلغ: ${sar(request.total, 2)}`,
  ].join('\n');
  return (
    <>
      <Link to={href('requests')} go={() => go('requests')} className={x.back}>كل الطلبات</Link>
      <div className={x.printable}>
      <Sheaf
        title={svc?.title ?? 'طلب خدمة'}
        slip={
          <Slip
            reference={request.ref}
            issued={issued}
            rows={[['تاريخ التقديم', longDate(request.log[0])], ['المبلغ', sar(request.total, 2)]]}
          />
        }
      >
        <p className={x.status} role="status">
          الحالة الحالية: <strong className={request.cancelled ? x.bad : undefined}>{stageLabel(request)}</strong>
        </p>
        <dl className={x.facts}>
          <div><dt>الوثيقة</dt><dd><span className={s.num}>{doc?.number ?? 'محذوفة'}</span></dd></div>
          <div><dt>مقدّم الطلب</dt><dd>{request.submittedBy}</dd></div>
          <div><dt>المبلغ المدفوع</dt><dd>{sar(request.total, 2)}</dd></div>
          <div><dt>نوع المعالجة</dt><dd>{request.express ? 'مستعجلة' : 'عادية'}</dd></div>
          {svc && <div><dt>المهلة</dt><dd>{duration(svc, request.express)}</dd></div>}
        </dl>

        <table className={x.bill}>
          <tbody>
            <tr><th scope="row">رسوم التجديد</th><td>{sar(base, 2)}</td></tr>
            {late > 0 && <tr><th scope="row">رسوم التأخر</th><td>{sar(late, 2)}</td></tr>}
            {rush > 0 && <tr><th scope="row">المعالجة المستعجلة</th><td>{sar(rush, 2)}</td></tr>}
            <tr><th scope="row">ضريبة القيمة المضافة <span className={s.num}>15%</span></th><td>{sar(request.total - sub, 2)}</td></tr>
            <tr className={x.total}><th scope="row">الإجمالي</th><td>{sar(request.total, 2)}</td></tr>
          </tbody>
        </table>

        <ol className={x.timeline}>
          {STAGES.map((st, i) => {
            const done = i < request.log.length;
            return (
              <li key={st} className={done ? x.done : ''}>
                <span className={s.num}>{i + 1}</span>
                <strong>{st}</strong>
                <small>{done ? longDate(request.log[i]) : request.cancelled ? 'لن تُنفَّذ' : 'لم تبدأ بعد'}</small>
              </li>
            );
          })}
        </ol>

        {issued && doc && (
          <p className={x.hint}>
            الوثيقة المجددة سارية حتى {longDate(doc.expiry)}. <Link to={href('wallet')} go={() => go('wallet')} className={x.textLink}>عرضها في المحفظة</Link>
          </p>
        )}
        <footer className={x.actions}>
          <button type="button" className={x.ghost} onClick={() => onCopy(receipt)}>نسخ</button>
          <button type="button" className={x.ghost} onClick={() => window.print()}>طباعة الإيصال</button>
          {isOpen(request) && (request.log.length === 1 ? (
            <button type="button" className={x.ghost} onClick={onCancel}>سحب</button>
          ) : (
            <span className={x.hint}>لا يمكن سحب الطلب بعد بدء التدقيق.</span>
          ))}
          {request.cancelled && (
            <Link to={href('apply', doc?.id ?? request.serviceId)} go={() => go('apply', doc?.id ?? request.serviceId)} className={x.cta}>تقديم من جديد</Link>
          )}
        </footer>
      </Sheaf>
      </div>
      {isOpen(request) && (
        <div className={x.demoStrip}>
          <span>أداة عرض</span>
          <button type="button" className={x.ghost} onClick={onAdvance}>محاكاة المرحلة التالية</button>
        </div>
      )}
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
  onRemoveDelegate: (d: Delegate) => void;
  adding: boolean;
  onAddDoc: (d: Omit<Doc, 'id'>) => void;
  onRemoveDoc: (d: Doc) => void;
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
    { key: 'nationalId', label: 'رقم الهوية', value: nationalId, set: setNationalId, ltr: true },
    { key: 'mobile', label: 'رقم الجوال', value: mobile, set: setMobile, ltr: true },
  ] as const;

  return (
    <form className={x.paper} onSubmit={submit} noValidate>
      <h2>تفويض جديد</h2>
      <div className={x.formGrid}>
        {fields.map((f) => (
          <label key={f.key} className={x.field}>
            <span>{f.label}</span>
            <input className={x.input} dir={f.ltr ? 'ltr' : undefined} inputMode={f.ltr ? 'numeric' : undefined} value={f.value} onChange={(e) => f.set(e.target.value)} aria-invalid={tried && !!errors[f.key]} />
            {tried && errors[f.key] && <em className={x.fieldError}>{errors[f.key]}</em>}
          </label>
        ))}
        <label className={x.field}>
          <span>مدة التفويض</span>
          <select className={x.input} value={days} onChange={(e) => setDays(Number(e.target.value))}>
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
        <button type="submit" className={x.cta} disabled={pending}>{pending ? 'جارٍ التفويض' : 'تفويض'}</button>
      </footer>
    </form>
  );
}

function DocForm({ onSave, onClose }: { onSave: (d: Omit<Doc, 'id'>) => void; onClose: () => void }) {
  const renewable = SERVICES.filter((v) => v.channel === 'online');
  const [form, setForm] = useState({ serviceId: renewable[0].id, title: '', number: '', place: '', expiry: '', holder: '' });
  const [tried, setTried] = useState(false);
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const fields = [
    { key: 'title', label: 'اسم الوثيقة', type: 'text', error: 'اكتب اسم الوثيقة.' },
    { key: 'number', label: 'رقم الوثيقة', type: 'text', error: 'اكتب رقم الوثيقة.' },
    { key: 'place', label: 'الموقع', type: 'text', error: 'اكتب الحي والمدينة.' },
    { key: 'expiry', label: 'تاريخ الانتهاء', type: 'date', error: 'حدد تاريخ الانتهاء.' },
    { key: 'holder', label: 'اسم صاحب الوثيقة', type: 'text', error: 'اكتب اسم صاحب الوثيقة.' },
  ] as const;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (fields.some((f) => !form[f.key].trim())) return;
    onSave({ serviceId: form.serviceId, title: form.title.trim(), number: form.number.trim(), place: form.place.trim(), holder: form.holder.trim(), expiry: form.expiry, own: true });
  };
  return (
    <Dialog title="إضافة وثيقة" onClose={onClose}>
      <form className={x.docForm} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>نوع الوثيقة</span>
          <select className={x.input} value={form.serviceId} onChange={(e) => set('serviceId', e.target.value)}>
            {renewable.map((v) => <option key={v.id} value={v.id}>{v.title.replace('تجديد ', '')}</option>)}
          </select>
        </label>
        {fields.map((f) => (
          <label key={f.key} className={x.field}>
            <span>{f.label}</span>
            <input className={x.input} type={f.type} dir={f.key === 'number' ? 'ltr' : undefined} value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} aria-invalid={tried && !form[f.key].trim()} />
            {tried && !form[f.key].trim() && <em className={x.fieldError}>{f.error}</em>}
          </label>
        ))}
        <div className={x.actions}>
          <button type="button" className={x.ghost} onClick={onClose}>تراجع</button>
          <button type="submit" className={x.cta}>إضافة</button>
        </div>
      </form>
    </Dialog>
  );
}

function Wallet({ docs, delegates, requests, onAdd, onRevoke, onRemoveDelegate, adding, onAddDoc, onRemoveDoc, href, go }: WalletProps) {
  const close = () => go('wallet');
  return (
    <>
      <header className={x.pageTitle}>
        <h1>محفظة الوثائق</h1>
        <div className={x.walletTools}>
          <Link to={href('wallet', 'add')} go={() => go('wallet', 'add')} className={x.cta}>إضافة وثيقة</Link>
        </div>
      </header>
      {adding && <DocForm onClose={close} onSave={(d) => { onAddDoc(d); close(); }} />}
      {docs.length === 0 && (
        <div className={x.blank}>
          <p>لا وثائق. أضف أول رخصة بتاريخ انتهائها.</p>
        </div>
      )}
      {docs.length > 0 && (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr><th scope="col">الرقم</th><th scope="col">الوثيقة</th><th scope="col">الموقع</th><th scope="col">الانتهاء</th><th scope="col">الحالة</th><th scope="col">الإجراء</th></tr>
            </thead>
            <tbody>
              {docs.map((d) => {
                const st = docState(d);
                const open = requests.find((r) => r.docId === d.id && isOpen(r));
                return (
                  <tr key={d.id}>
                    <td data-label="الرقم" className={x.nowrap}>
                      <span className={s.num}>{d.number}</span>
                    </td>
                    <td data-label="الوثيقة" className={x.wide}>
                      <strong>{d.title}</strong>
                      <small>{d.holder}</small>
                    </td>
                    <td data-label="الموقع">{d.place}</td>
                    <td data-label="الانتهاء">
                      {longDate(d.expiry)}
                      <small>{hijri(d.expiry)}</small>
                    </td>
                    <td data-label="الحالة" className={st.tone}>
                      <strong>{st.label}</strong>
                      <small>{dueText(st.left)}</small>
                    </td>
                    <td data-label="الإجراء">
                      <div className={x.certTools}>
                        {open ? (
                          <Link to={href('requests', open.ref)} go={() => go('requests', open.ref)} className={x.textLink}>قيد المعالجة</Link>
                        ) : (
                          <Link to={href('apply', d.id)} go={() => go('apply', d.id)} className={x.textLink}>تجديد</Link>
                        )}
                        <button type="button" className={x.textLink} onClick={() => downloadReminder(d)}>تذكير بالتقويم</button>
                        <button type="button" className={x.textLink} onClick={() => onRemoveDoc(d)}>حذف</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className={x.delegates}>
        <h2>المفوّضون</h2>
        {delegates.length === 0 ? (
          <div className={x.blank}>
            <p>لا يوجد مفوّضون. المفوّض يقدّم الطلبات نيابةً عنك.</p>
          </div>
        ) : (
          <ul className={x.people}>
            {delegates.map((d) => (
              <li key={d.id}>
                <div className={x.grow}>
                  <strong>{d.name}</strong>
                  <small>
                    الهوية <bdi dir="ltr" className={s.num}>{mask(d.nationalId)}</bdi>، {d.mobile ? <>جوال <bdi dir="ltr" className={s.num}>{mask(d.mobile)}</bdi></> : 'لا يوجد جوال'}
                  </small>
                  <small>{d.scope.map((id) => serviceById(id)?.title).join('، ')}</small>
                </div>
                <span className={activeDelegate(d) ? x.good : x.bad}>
                  {activeDelegate(d) ? `سارٍ حتى ${longDate(d.until)}` : d.revoked ? 'ملغى' : 'منتهي'}
                </span>
                {activeDelegate(d) ? (
                  <button type="button" className={x.textLink} onClick={() => onRevoke(d)}>إلغاء التفويض</button>
                ) : (
                  <button type="button" className={x.textLink} onClick={() => onRemoveDelegate(d)}>حذف</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <DelegateForm onAdd={onAdd} />
    </>
  );
}

/* ───────── الجذر ───────── */
const NAV: { id: Page; label: string }[] = [
  { id: 'services', label: 'الخدمات' },
  { id: 'appointment', label: 'المواعيد' },
  { id: 'requests', label: 'طلباتي' },
  { id: 'wallet', label: 'المحفظة' },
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
  const [docs, setDocs] = usePersisted<Doc[]>('muamala:docs-v2', seedDocs);
  const [requests, setRequests] = usePersisted<Request[]>('muamala:requests-v2', seedRequests);
  const [bookings, setBookings] = usePersisted<Booking[]>('muamala:bookings-v2', []);
  const [delegates, setDelegates] = usePersisted<Delegate[]>('muamala:delegates-v2', seedDelegates);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [toast, notify] = useToast();
  useTitle(`${TITLES[page]} | ${APP}`);

  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);

  // banner action: drop the seeded records, keep the visitor's (bookings are never seeded)
  useStartBlank(() => {
    const seededRefs = new Set(seedRequests().map((r) => r.ref));
    const seededDelegates = new Set(seedDelegates().map((d) => d.id));
    setDocs((list) => list.filter((d) => d.own));
    setRequests((list) => list.filter((r) => !seededRefs.has(r.ref)));
    setDelegates((list) => list.filter((d) => !seededDelegates.has(d.id)));
    setUndo(null);
  });

  const submit = (r: Omit<Request, 'ref'>) => {
    const last = Math.max(0, ...requests.map((v) => Number(v.ref.split('-')[1]) || 0));
    const ref = `${todayIso().slice(0, 4)}-${String(last + 1).padStart(6, '0')}`;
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
  const paramDoc = docs.find((d) => d.id === param);
  const svc = serviceById(paramDoc?.serviceId ?? param);

  let body: ReactNode;
  if (page === 'apply') {
    body = svc && svc.channel === 'online' ? (
      <Wizard key={param} preset={param} svc={svc} docs={docs} requests={requests} delegates={delegates} onSubmit={submit} href={href} go={go} />
    ) : (
      <NotFound text="هذه الخدمة غير متاحة إلكترونياً" to={href('services')} go={() => go('services')} back="العودة إلى الخدمات" />
    );
  } else if (page === 'appointment') {
    body = param && !svc ? (
      <NotFound text="لم نجد هذه الخدمة" to={href('services')} go={() => go('services')} back="العودة إلى الخدمات" />
    ) : (
      <Appointment
        key={param}
        preset={svc?.id ?? ''}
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
        onCopy={(text) => {
          const failed = () => notify('تعذر النسخ', 'err');
          if (!navigator.clipboard) return failed();
          navigator.clipboard.writeText(text).then(() => notify('نُسخ نص الطلب'), failed);
        }}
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
        adding={param === 'add'}
        onAddDoc={(d) => {
          setDocs((list) => [{ ...d, id: `u${uid()}` }, ...list]);
          notify('أُضيفت الوثيقة');
        }}
        onRemoveDoc={(d) => {
          const at = docs.findIndex((v) => v.id === d.id);
          setDocs((list) => list.filter((v) => v.id !== d.id));
          setUndo({ text: `حُذفت ${d.title}`, restore: () => setDocs((list) => [...list.slice(0, at), d, ...list.slice(at)]) });
        }}
        onRemoveDelegate={(d) => {
          const at = delegates.findIndex((v) => v.id === d.id);
          setDelegates((list) => list.filter((v) => v.id !== d.id));
          setUndo({ text: `حُذف ${d.name}`, restore: () => setDelegates((list) => [...list.slice(0, at), d, ...list.slice(at)]) });
        }}
        docs={docs}
        delegates={delegates}
        requests={requests}
        href={href}
        go={go}
        onAdd={(d) => {
          setDelegates((list) => [{ ...d, id: `g${uid()}` }, ...list]);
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
          <strong>{APP}</strong>
        </Link>
        <nav aria-label="أقسام البوابة" className={x.nav}>
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id}>
              <span>{n.label}</span>
              {n.id === 'requests' && openCount > 0 && <b className={s.num}>({openCount})</b>}
            </Link>
          ))}
        </nav>
      </header>

      <main className={x.main}>{body}</main>

      <footer className={x.foot}>لا تُنفَّذ أي معاملة أو عملية دفع حقيقية.</footer>

      {confirm && (
        <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
          <p>{confirm.text}</p>
          <div className={x.actions}>
            <button type="button" className={x.ghost} onClick={() => setConfirm(null)}>تراجع</button>
            <button type="button" className={x.danger} onClick={() => { confirm.run(); setConfirm(null); }}>{confirm.action}</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
      {undo && (
        <div className={x.undoBar} role="status">
          <span>{undo.text}</span>
          <button type="button" onClick={() => { undo.restore(); setUndo(null); }}>استرجاع</button>
        </div>
      )}
    </div>
  );
}
