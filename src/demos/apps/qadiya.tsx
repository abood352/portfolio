import '@fontsource/almarai/300.css';
import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, type Tone } from '../ui';
import x from './qadiya.module.css';

/* ───────── الأنواع والبيانات ───────── */
const stages = ['الدراسة', 'قيد الدعوى', 'المرافعة', 'الحكم', 'التنفيذ'] as const;
const caseKinds = ['تجارية', 'عمالية', 'عقارية', 'إدارية'] as const;
const sampleLawyers = ['نورة الدوسري', 'فيصل العتيبي', 'ريم الشهري'];
interface Office {
  name: string;
  lawyers: string[];
  vat: string;
}
const sampleOffice: Office = { name: 'مكتب السنبلة للمحاماة', lawyers: sampleLawyers, vat: '310482915600003' };
const VAT = 0.15;

interface Session {
  id: string;
  date: string;
  note: string;
}
interface CaseDoc {
  id: string;
  name: string;
  kind: string;
  date: string;
}
interface Hearing {
  date: string;
  time: number;
  room: string;
}
interface Deadline {
  id: string;
  label: string;
  date: string;
  done: boolean;
}
interface Case {
  id: string;
  number: string;
  ref: string;
  phone: string;
  agent: string;
  closed: string;
  title: string;
  kind: string;
  court: string;
  stage: number;
  lawyer: string;
  client: string;
  opponent: string;
  opened: string;
  next: Hearing | null;
  sessions: Session[];
  docs: CaseDoc[];
  deadlines: Deadline[];
}
interface Entry {
  id: string;
  caseId: string;
  date: string;
  minutes: number;
  note: string;
  rate: number;
  invoice: string | null;
  expense?: number;
}
interface Invoice {
  id: string;
  number: string;
  client: string;
  date: string;
  payments: number[];
}
interface Task {
  id: string;
  title: string;
  caseId: string;
  owner: string;
  due: string;
  done: boolean;
}

const rel = (n: number) => addDays(todayIso(), n);
/** 5 = Friday, 6 = Saturday */
const weekend = (iso: string) => [5, 6].includes(new Date(iso).getUTCDay());
/** Court days run Sunday to Thursday: past dates snap back, coming dates snap forward. */
const court = (n: number) => {
  let d = rel(n);
  while (weekend(d)) d = addDays(d, n < 0 ? -1 : 1);
  return d;
};

const blank = { phone: '', agent: '', closed: '' };
const seedCases = (): Case[] => [
  {
    ...blank, id: 'c-101', number: '4870214936', ref: '48/037', phone: '0551842093', title: 'مطالبة بقيمة توريد مواد بناء', kind: 'تجارية', court: 'المحكمة التجارية بالرياض', stage: 2, lawyer: sampleLawyers[0],
    client: 'مؤسسة سارية للمقاولات', opponent: 'شركة روافد المتقدمة', opened: rel(-120), next: { date: court(3), time: 615, room: 'القاعة 4' },
    sessions: [
      { id: 's1', date: court(-44), note: 'حضر الطرفان، وطلب وكيل المدعى عليها مهلة لتقديم رده.' },
      { id: 's2', date: court(-16), note: 'قدمنا كشف الحساب وسندات الاستلام، وحُدد موعد لمناقشة الرد.' },
    ],
    docs: [
      { id: 'd1', name: 'صحيفة الدعوى', kind: 'مذكرة', date: rel(-118) },
      { id: 'd2', name: 'أوامر التوريد الموقعة', kind: 'مستند إثبات', date: rel(-100) },
      { id: 'd3', name: 'وكالة موكلنا', kind: 'وكالة', date: rel(-121) },
    ],
    deadlines: [{ id: 'l1', label: 'إيداع المذكرة التعقيبية', date: court(2), done: false }],
  },
  {
    ...blank, id: 'c-102', number: '4870388105', ref: '48/041', title: 'مستحقات نهاية خدمة', kind: 'عمالية', court: 'المحكمة العمالية بجدة', stage: 1, lawyer: sampleLawyers[1],
    client: 'ماجد بن عبدالرحمن بن سعيد الحربي', opponent: 'مؤسسة الأفق للتشغيل', opened: rel(-38), next: { date: court(1), time: 690, room: 'جلسة عن بعد' },
    sessions: [{ id: 's3', date: court(-9), note: 'جلسة صلح أولى لم تنتهِ باتفاق.' }],
    docs: [
      { id: 'd4', name: 'عقد العمل', kind: 'عقد', date: rel(-37) },
      { id: 'd5', name: 'كشوف الرواتب', kind: 'مستند إثبات', date: rel(-30) },
    ],
    deadlines: [{ id: 'l2', label: 'إرفاق شهادة الخبرة', date: court(5), done: false }],
  },
  {
    ...blank, id: 'c-103', number: '4771906427', ref: '48/012', phone: '0506317724', title: 'فسخ عقد إيجار محل تجاري', kind: 'عقارية', court: 'المحكمة العامة بالدمام', stage: 3, lawyer: sampleLawyers[2],
    client: 'هند القحطاني', opponent: 'سلطان المطيري', opened: rel(-210), next: null,
    sessions: [
      { id: 's4', date: court(-44), note: 'أقفل باب المرافعة وحُجزت القضية للحكم.' },
      { id: 's5', date: court(-21), note: 'صدر الحكم بفسخ العقد وإخلاء المحل' },
    ],
    docs: [{ id: 'd6', name: 'عقد الإيجار', kind: 'عقد', date: rel(-208) }],
    deadlines: [{ id: 'l3', label: 'استلام صك الحكم', date: court(9), done: false }],
  },
  {
    ...blank, id: 'c-104', number: '4870561283', ref: '48/044', phone: '0533906158', title: 'التظلم من قرار استبعاد منافسة', kind: 'إدارية', court: 'المحكمة الإدارية بالرياض', stage: 0, lawyer: sampleLawyers[0],
    client: 'شركة مدار النخيل', opponent: 'بلدية وادي الرمث', opened: rel(-12), next: null, sessions: [],
    docs: [{ id: 'd7', name: 'خطاب الاستبعاد', kind: 'خطاب', date: rel(-11) }],
    deadlines: [{ id: 'l4', label: 'رفع التظلم', date: court(11), done: false }],
  },
  {
    ...blank, id: 'c-105', number: '4770482519', ref: '47/118', phone: '0547720361', closed: rel(-40), title: 'تحصيل قيمة شيك مرتجع', kind: 'تجارية', court: 'المحكمة التجارية بالرياض', stage: 4, lawyer: sampleLawyers[1],
    client: 'شركة نسق الإمداد', opponent: 'مؤسسة رحاب التجارية', opened: rel(-260), next: null,
    sessions: [{ id: 's6', date: court(-95), note: 'صدر الحكم بإلزام المدعى عليها بقيمة الشيك.' }],
    docs: [{ id: 'd8', name: 'صك الحكم', kind: 'مستند إثبات', date: rel(-90) }],
    deadlines: [],
  },
  {
    ...blank, id: 'c-106', number: '4870619342', ref: '48/046', phone: '0562045817', title: 'مطالبة بأجور متأخرة', kind: 'عمالية', court: 'المحكمة العمالية بالرياض', stage: 2, lawyer: sampleLawyers[2],
    client: 'عبدالله الزهراني', opponent: 'شركة ركائز الصيانة', opened: rel(-64), next: { date: court(-1), time: 525, room: 'القاعة 2' },
    sessions: [{ id: 's7', date: court(-20), note: 'قدمت المدعى عليها مسير رواتب غير موقع، وطلبنا أصل التحويلات.' }],
    docs: [], deadlines: [],
  },
  {
    ...blank, id: 'c-107', number: '4871033758', ref: '48/049', phone: '0558130276', title: 'إلزام بتسليم وحدة سكنية', kind: 'عقارية', court: 'المحكمة العامة بالرياض', stage: 2, lawyer: sampleLawyers[0],
    client: 'أمل بنت سعد الغامدي', opponent: 'شركة واحة البنيان للتطوير', opened: rel(-83), next: { date: court(6), time: 570, room: '' },
    sessions: [{ id: 's8', date: court(-13), note: 'طلبت المدعى عليها إدخال المقاول طرفاً، واعترضنا على الطلب.' }],
    docs: [{ id: 'd9', name: 'عقد البيع على الخارطة', kind: 'عقد', date: rel(-80) }],
    deadlines: [],
  },
  {
    ...blank, id: 'c-108', number: '4770918604', ref: '47/131', title: 'اعتراض على غرامة مخالفة بناء', kind: 'إدارية', court: 'المحكمة الإدارية بالدمام', stage: 2, lawyer: sampleLawyers[1],
    client: 'مؤسسة دروب الشرقية', opponent: 'أمانة المنطقة الشرقية', opened: rel(-154), next: { date: court(9), time: 645, room: 'القاعة 7' },
    sessions: [], docs: [], deadlines: [{ id: 'l5', label: 'تقديم صور الموقع ورخصة البناء', date: court(4), done: false }],
  },
  {
    ...blank, id: 'c-109', number: '4871120467', ref: '48/052', phone: '0504417932', title: 'تعويض عن فصل تعسفي', kind: 'عمالية', court: 'المحكمة العمالية بجدة', stage: 1, lawyer: sampleLawyers[2],
    client: 'ياسر عسيري', opponent: 'شركة ميناء الخليج للخدمات', opened: rel(-23), next: { date: court(13), time: 480, room: 'جلسة عن بعد' },
    sessions: [], docs: [{ id: 'd10', name: 'خطاب إنهاء الخدمة', kind: 'خطاب', date: rel(-21) }], deadlines: [],
  },
  {
    ...blank, id: 'c-110', number: '', ref: '48/055', title: 'حصر تركة وقسمتها', kind: 'عقارية', court: 'المحكمة العامة بالأحساء', stage: 0, lawyer: sampleLawyers[0],
    client: 'ورثة إبراهيم الدخيل', opponent: '', opened: rel(-6), next: null, sessions: [], docs: [], deadlines: [],
  },
];

const seedEntries = (): Entry[] => [
  { id: 't1', caseId: 'c-101', date: court(-16), minutes: 105, note: 'حضور جلسة المرافعة', rate: 650, invoice: null },
  { id: 't2', caseId: 'c-101', date: court(-14), minutes: 195, note: 'صياغة المذكرة التعقيبية', rate: 650, invoice: null },
  { id: 't5', caseId: 'c-101', date: court(-12), minutes: 0, note: 'رسوم خبير', rate: 0, expense: 1284.5, invoice: null },
  { id: 't3', caseId: 'c-102', date: court(-9), minutes: 80, note: 'جلسة الصلح', rate: 550, invoice: null },
  { id: 't4', caseId: 'c-103', date: court(-40), minutes: 240, note: 'إعداد المذكرة الختامية', rate: 650, invoice: 'inv-017' },
  { id: 't6', caseId: 'c-105', date: court(-50), minutes: 360, note: 'متابعة طلب التنفيذ', rate: 650, invoice: 'inv-009' },
  { id: 't7', caseId: 'c-107', date: court(-13), minutes: 135, note: 'حضور الجلسة والرد على طلب الإدخال', rate: 700, invoice: null },
  { id: 't8', caseId: 'c-108', date: court(-27), minutes: 205, note: 'صياغة صحيفة الاعتراض', rate: 600, invoice: 'inv-021' },
  { id: 't9', caseId: 'c-106', date: court(-20), minutes: 95, note: 'مراجعة مسير الرواتب', rate: 550, invoice: 'inv-022' },
  { id: 't10', caseId: 'c-101', date: court(-58), minutes: 275, note: 'إعداد صحيفة الدعوى', rate: 650, invoice: 'inv-014' },
];
const seedInvoices = (): Invoice[] => [
  { id: 'inv-017', number: '48/017', client: 'هند القحطاني', date: rel(-35), payments: [2990] },
  { id: 'inv-009', number: '48/009', client: 'شركة نسق الإمداد', date: rel(-47), payments: [2000] },
  { id: 'inv-022', number: '48/022', client: 'عبدالله الزهراني', date: rel(-4), payments: [] },
  { id: 'inv-021', number: '48/021', client: 'مؤسسة دروب الشرقية', date: rel(-19), payments: [] },
  { id: 'inv-014', number: '48/014', client: 'مؤسسة سارية للمقاولات', date: rel(-52), payments: [3426.05] },
];
const seedTasks = (): Task[] => [
  { id: 'k1', title: 'مراجعة سندات الاستلام قبل الجلسة', caseId: 'c-101', owner: sampleLawyers[0], due: court(1), done: false },
  { id: 'k2', title: 'تأكيد حضور موكلنا للجلسة', caseId: 'c-102', owner: sampleLawyers[1], due: rel(0), done: false },
  { id: 'k3', title: 'جمع المراسلات السابقة', caseId: 'c-104', owner: sampleLawyers[2], due: court(-2), done: false },
  { id: 'k4', title: 'فتح ملف القضية وترقيم المستندات', caseId: 'c-104', owner: sampleLawyers[2], due: court(-8), done: true },
];

const amountOf = (e: Entry) => e.expense ?? Math.round((e.minutes / 60) * e.rate * 100) / 100;
const hoursLabel = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} س`;
const totalOf = (entries: Entry[], id: string) => Math.round(entries.filter((e) => e.invoice === id).reduce((a, e) => a + amountOf(e), 0) * (1 + VAT) * 100) / 100;
const dueOf = (entries: Entry[], i: Invoice) => Math.max(0, Math.round((totalOf(entries, i.id) - i.payments.reduce((a, p) => a + p, 0)) * 100) / 100);
const payState = (entries: Entry[], i: Invoice): { text: string; tone: Tone } =>
  dueOf(entries, i) === 0 ? { text: 'مسددة', tone: 'ok' } : i.payments.length ? { text: 'مسددة جزئياً', tone: 'info' } : { text: 'بانتظار السداد', tone: 'warn' };
/** Next serial in the Hijri year 48 series */
const nextSerial = (used: string[]) => `48/${String(Math.max(0, ...used.filter((n) => n.startsWith('48/')).map((n) => Number(n.slice(3)) || 0)) + 1).padStart(3, '0')}`;
const partiesOf = (c: Case) => (c.opponent ? `${c.client} ضد ${c.opponent}` : c.client);
const placeOf = (c: Case) => [c.court, c.next?.room].filter(Boolean).join('، ');
const longDate = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });
/** Search ignores hamza, taa marbuta, alef maqsura and diacritics */
const norm = (v: string) => v.replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();

/** عدّ تنازلي بصيغة مقروءة ولون يرافقه نص دائماً */
function countdown(date: string): { text: string; tone: Tone; days: number } {
  const days = daysBetween(todayIso(), date);
  if (days < 0) return { text: `متأخر ${arCount(-days, 'يوماً', 'يومين', 'أيام', 'يوماً')}`, tone: 'bad', days };
  if (days === 0) return { text: 'اليوم', tone: 'bad', days };
  if (days === 1) return { text: 'غداً', tone: 'warn', days };
  return { text: `بعد ${arCount(days, 'يوم', 'يومين', 'أيام', 'يوماً')}`, tone: days <= 3 ? 'warn' : 'info', days };
}

const pages = ['agenda', 'cases', 'case', 'billing', 'tasks'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { agenda: 'الجلسات', cases: 'القضايا', case: 'ملف القضية', billing: 'الفوترة', tasks: 'المهام' };
const nav: { id: Page; label: string }[] = [
  { id: 'agenda', label: 'الجلسات' },
  { id: 'cases', label: 'القضايا' },
  { id: 'billing', label: 'الفوترة' },
  { id: 'tasks', label: 'المهام' },
];

type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;
type Update<T> = (fn: (prev: T) => T) => void;
interface Ctx {
  cases: Case[];
  setCases: Update<Case[]>;
  entries: Entry[];
  setEntries: Update<Entry[]>;
  invoices: Invoice[];
  setInvoices: Update<Invoice[]>;
  tasks: Task[];
  setTasks: Update<Task[]>;
  go: Go;
  href: Href;
  show: Show;
  office: Office;
  lawyers: string[];
  copy: (text: string) => void;
}

/* ───────── عناصر مشتركة ───────── */
function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={x.field}>
      <span>{label}</span>
      {children}
      {error && <em className={x.err} role="alert">{error}</em>}
    </label>
  );
}

function Head({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className={x.head}>
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </header>
  );
}

function Status({ t: tone, children }: { t: Tone; children: ReactNode }) {
  return <span className={`${x.status} ${x[tone]}`}>{children}</span>;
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

function Missing({ label, to, go }: { label: string; to: string; go: () => void }) {
  return (
    <>
      <h1 className={x.srTitle}>غير موجود</h1>
      <Blank title={label} hint="الملف غير موجود في السجل." action={<Link to={to} go={go} className={`${x.btn} ${x.primary}`}>العودة إلى القائمة</Link>} />
    </>
  );
}

/* ───────── Dialogs ───────── */
function OfficeDialog({ office, onClose, onSave }: { office: Office; onClose: () => void; onSave: (o: Office) => void }) {
  const [f, setF] = useState({ name: office.name, lawyers: office.lawyers.join('\n'), vat: office.vat });
  const [tried, setTried] = useState(false);
  const value: Office = { name: f.name.trim(), lawyers: [...new Set(f.lawyers.split('\n').map((l) => l.trim()).filter(Boolean))], vat: f.vat.trim() };
  const errName = value.name.length < 3 ? 'اكتب اسم المكتب' : undefined;
  const errLawyers = value.lawyers.length ? undefined : 'أضف محامياً واحداً على الأقل';
  const errVat = value.vat && !/^3\d{13}3$/.test(value.vat) ? 'خمسة عشر رقماً تبدأ وتنتهي بـ 3' : undefined;
  const valid = () => {
    setTried(true);
    return !errName && !errLawyers && !errVat;
  };
  return (
    <Dialog title="بيانات المكتب" onClose={onClose}>
      <form noValidate className={x.stack} onSubmit={(e) => { e.preventDefault(); if (valid()) onSave(value); }}>
        <Field label="اسم المكتب" error={tried ? errName : undefined}>
          <input className={x.input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="المحامون (اسم في كل سطر)" error={tried ? errLawyers : undefined}>
          <textarea className={x.input} rows={4} value={f.lawyers} onChange={(e) => setF({ ...f, lawyers: e.target.value })} />
        </Field>
        <Field label="الرقم الضريبي" error={tried ? errVat : undefined}>
          <input className={x.input} inputMode="numeric" dir="ltr" value={f.vat} onChange={(e) => setF({ ...f, vat: e.target.value })} />
        </Field>
        <div className={x.row}>
          <button type="submit" className={`${x.btn} ${x.primary}`}>احفظ</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

const deadlineKinds = [
  { id: 'appeal', label: 'استئناف (30 يوماً)', days: 30, title: 'آخر موعد للاستئناف' },
  { id: 'urgent', label: 'مستعجل (10 أيام)', days: 10, title: 'آخر موعد للاعتراض المستعجل' },
  { id: 'other', label: 'أخرى', days: 0, title: '' },
];

function DeadlineDialog({ onClose, onSave }: { onClose: () => void; onSave: (d: Deadline) => void }) {
  const [f, setF] = useState({ kind: 'appeal', received: todayIso(), label: '', days: '15' });
  const [tried, setTried] = useState(false);
  const kind = deadlineKinds.find((k) => k.id === f.kind) ?? deadlineKinds[0];
  const days = kind.days || Number(f.days);
  const label = kind.title || f.label.trim();
  // counting starts the day after receipt; a weekend end moves to Sunday
  let end = f.received && Number.isInteger(days) && days > 0 && days <= 365 ? addDays(f.received, days) : '';
  while (end && weekend(end)) end = addDays(end, 1);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!end || label.length < 3) return;
    onSave({ id: uid(), label, date: end, done: false });
  };
  return (
    <Dialog title="إضافة مهلة" onClose={onClose}>
      <form onSubmit={submit} noValidate className={x.stack}>
        <Field label="النوع">
          <select className={x.input} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            {deadlineKinds.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </Field>
        {!kind.days && (
          <div className={x.formGrid}>
            <Field label="وصف المهلة" error={tried && label.length < 3 ? 'اكتب وصف المهلة' : undefined}>
              <input className={x.input} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
            </Field>
            <Field label="عدد الأيام" error={tried && !end ? 'من 1 إلى 365' : undefined}>
              <input className={x.input} type="number" min="1" max="365" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} />
            </Field>
          </div>
        )}
        <Field label={kind.days ? 'تاريخ استلام صك الحكم' : 'تبدأ المدة من تاريخ'} error={tried && !f.received ? 'اختر التاريخ' : undefined}>
          <input type="date" className={x.input} value={f.received} max={todayIso()} onChange={(e) => setF({ ...f, received: e.target.value })} />
        </Field>
        {end && (
          <p className={x.result} aria-live="polite">
            <b>{gDate(end, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b>
            <span>{hijri(end)}</span>
            <small>راجع العطل الرسمية</small>
          </p>
        )}
        <div className={x.row}>
          <button type="submit" className={`${x.btn} ${x.primary}`}>قيّد المهلة</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function HearingDialog({ c, onClose, onSave }: { c: Case; onClose: () => void; onSave: (h: Hearing) => void }) {
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const [f, setF] = useState({ date: c.next && c.next.date >= todayIso() ? c.next.date : '', time: hhmm(c.next?.time ?? 525), room: c.next?.room ?? 'القاعة 1' });
  const [tried, setTried] = useState(false);
  const error = !f.date || f.date < todayIso() ? 'اختر اليوم أو تاريخاً بعده' : weekend(f.date) ? 'اختر يوماً من الأحد إلى الخميس' : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (error) return;
    const [h, m] = (f.time || '08:45').split(':').map(Number);
    onSave({ date: f.date, time: h * 60 + m, room: f.room.trim() || 'تحدد لاحقاً' });
  };
  return (
    <Dialog title="موعد الجلسة" onClose={onClose}>
      <form onSubmit={submit} noValidate className={x.stack}>
        <Field label="التاريخ" error={tried ? error : undefined}>
          <input type="date" className={x.input} min={todayIso()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </Field>
        <Field label="الساعة">
          <input type="time" className={x.input} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
        </Field>
        <Field label="مكان الانعقاد">
          <input className={x.input} value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} />
        </Field>
        <div className={x.row}>
          <button type="submit" className={`${x.btn} ${x.primary}`}>احفظ</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── الأجندة ───────── */
function Agenda({ cases, setCases, go, href, show, copy }: Ctx) {
  const [day, setDay] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ caseId: string; id: string; label: string } | null>(null);
  const today = todayIso();
  const hearings = cases
    .filter((c) => c.next && c.next.date >= today)
    .sort((a, b) => a.next!.date.localeCompare(b.next!.date) || a.next!.time - b.next!.time);
  const shown = day ? hearings.filter((c) => c.next!.date === day) : hearings;
  const deadlines = cases
    .flatMap((c) => c.deadlines.filter((d) => !d.done).map((d) => ({ ...d, c })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const strip = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const mark = (caseId: string, id: string, done: boolean) =>
    setCases((list) => list.map((c) => (c.id === caseId ? { ...c, deadlines: c.deadlines.map((d) => (d.id === id ? { ...d, done } : d)) } : c)));
  const finish = (caseId: string, id: string, label: string) => {
    mark(caseId, id, true);
    setUndo({ caseId, id, label });
    show('أُنجزت المهلة');
  };
  const waiting = cases.filter((c) => c.next && c.next.date < today).sort((a, b) => a.next!.date.localeCompare(b.next!.date));
  const copyWeek = () => {
    const week = hearings.filter((c) => daysBetween(today, c.next!.date) < 7);
    if (!week.length) return show('لا جلسات خلال سبعة أيام', 'err');
    copy(['رول جلسات الأسبوع', ...week.map((c) => `${longDate(c.next!.date)}، ${timeLabel(c.next!.time)}\n${c.court}، ${c.next!.room}\nرقم القضية: ${c.number || c.ref}\nالمحامي: ${c.lawyer}`)].join('\n\n'));
  };
  return (
    <>
      <Head title="رول الجلسات" sub={`${longDate(today)}، الموافق ${hijri(today)}`}>
        <button className={x.btn} onClick={copyWeek}>نسخ رول الأسبوع</button>
      </Head>
      <div className={x.strip} role="group" aria-label="أيام الأسبوعين القادمين">
        {strip.map((d) => {
          const n = hearings.filter((c) => c.next!.date === d).length;
          return (
            <button key={d} className={x.day} aria-pressed={day === d} onClick={() => setDay(day === d ? null : d)} aria-label={`${gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}، ${n ? arCount(n, 'جلسة', 'جلستان', 'جلسات', 'جلسة') : 'لا جلسات'}`}>
              <small>{gDate(d, { weekday: 'short' })}</small>
              <b className={x.num}>{gDate(d, { day: 'numeric' })}</b>
              <span>{n ? arCount(n, 'جلسة', 'جلستان', 'جلسات', 'جلسة') : ''}</span>
            </button>
          );
        })}
      </div>
      <section aria-labelledby="q-hear">
          <div className={x.spread}>
            <h2 id="q-hear" className={x.h2}>{day ? `جلسات ${gDate(day)}` : 'الجلسات القادمة'}</h2>
            {day && <button className={`${x.btn} ${x.sm}`} onClick={() => setDay(null)}>عرض الكل</button>}
          </div>
          {cases.length === 0 ? (
            <Blank title="السجل خالٍ" action={<button className={`${x.btn} ${x.primary}`} onClick={() => go('cases', 'new')}>قضية جديدة</button>} />
          ) : shown.length === 0 ? (
            <Blank title={day ? 'لا جلسات في هذا اليوم' : 'لا جلسات قادمة'} />
          ) : (
            <div className={x.tableWrap}>
              <table className={`${x.table} ${x.roll}`}>
                <thead>
                  <tr><th>الوقت</th><th>القضية</th><th>المحكمة والقاعة</th><th>المتبقي</th></tr>
                </thead>
                <tbody>
                  {shown.map((c) => {
                    const left = countdown(c.next!.date);
                    return (
                      <tr key={c.id}>
                        <td className={x.when}>
                          <b>{timeLabel(c.next!.time)}</b>
                          <small>{gDate(c.next!.date, { weekday: 'short', day: 'numeric', month: 'long' })}</small>
                        </td>
                        <td>
                          <Link to={href('case', c.id)} go={() => go('case', c.id)} className={x.title}>{c.title}</Link>
                          <small>{partiesOf(c)}</small>
                        </td>
                        <td>{placeOf(c)}</td>
                        <td className={x.left}><Status t={left.tone}>{left.text}</Status></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {waiting.length > 0 && (
            <div className={x.awaiting}>
              <h2 className={x.h2}>بانتظار المحضر</h2>
              <ul className={x.lines}>
                {waiting.map((c) => (
                  <li key={c.id}>
                    <div className={x.grow}>
                      <strong>{c.title}</strong>
                      <small>{longDate(c.next!.date)}، {c.court}</small>
                    </div>
                    <Link to={href('case', c.id)} go={() => go('case', c.id)} className={`${x.btn} ${x.sm}`}>قيّد المحضر</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
      </section>
      <section aria-labelledby="q-dead">
          <h2 id="q-dead" className={x.h2}>المهل النظامية</h2>
          {undo && (
            <p className={x.undo} role="status">
              أُنجزت «{undo.label}»
              <button className={`${x.btn} ${x.sm}`} onClick={() => { mark(undo.caseId, undo.id, false); setUndo(null); }}>تراجع</button>
            </p>
          )}
          {deadlines.length === 0 ? (
            <Blank title="لا مهل مفتوحة" />
          ) : (
            <ul className={x.deads}>
              {deadlines.map((d) => {
                const left = countdown(d.date);
                return (
                  <li key={d.id}>
                    <div className={`${x.dueDate} ${left.days <= 3 ? x.urgent : ''}`}>
                      <b>{gDate(d.date)}</b>
                      <small>{left.text}</small>
                    </div>
                    <div className={x.grow}>
                      <strong>{d.label}</strong>
                      <Link to={href('case', d.c.id)} go={() => go('case', d.c.id)} className={x.inline}>{d.c.client}</Link>
                      <small>{hijri(d.date)}</small>
                    </div>
                    <button className={x.iconBtn} onClick={() => finish(d.c.id, d.id, d.label)} aria-label={`تعليم «${d.label}» منجزاً`}>
                      <Icon name="check" size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
      </section>
    </>
  );
}

/* ───────── سجل القضايا ───────── */
function NewCase({ refs, lawyers, onClose, onSave }: { refs: string[]; lawyers: string[]; onClose: () => void; onSave: (c: Case) => void }) {
  const [f, setF] = useState({ title: '', client: '', opponent: '', kind: caseKinds[0] as string, court: '', lawyer: lawyers[0], number: '', phone: '' });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const bad = (v: string) => (tried && v.trim().length < 3 ? 'اكتب ثلاثة أحرف على الأقل' : undefined);
  const errNo = f.number && !/^\d{10}$/.test(f.number) ? 'رقم القضية عشرة أرقام' : undefined;
  const errPhone = f.phone && !/^05\d{8}$/.test(f.phone) ? 'جوال يبدأ بـ 05 من عشرة أرقام' : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errNo || errPhone) return;
    if ([f.title, f.client, f.opponent, f.court].some((v) => v.trim().length < 3)) return;
    run(() =>
      onSave({
        ...f,
        id: `c-${uid()}`,
        ref: nextSerial(refs),
        agent: '',
        closed: '',
        stage: 0,
        opened: todayIso(),
        next: null,
        sessions: [],
        docs: [],
        deadlines: [],
      }),
    );
  };
  return (
    <Dialog title="قضية جديدة" onClose={onClose}>
      <form onSubmit={submit} noValidate className={x.stack}>
        <Field label="موضوع القضية" error={bad(f.title)}>
          <input className={x.input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <div className={x.formGrid}>
          <Field label="موكلنا" error={bad(f.client)}>
            <input className={x.input} value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} />
          </Field>
          <Field label="الطرف الآخر" error={bad(f.opponent)}>
            <input className={x.input} value={f.opponent} onChange={(e) => setF({ ...f, opponent: e.target.value })} />
          </Field>
          <Field label="التصنيف">
            <select className={x.input} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              {caseKinds.map((k) => <option key={k}>{k}</option>)}
            </select>
          </Field>
          <Field label="المحامي المسؤول">
            <select className={x.input} value={f.lawyer} onChange={(e) => setF({ ...f, lawyer: e.target.value })}>
              {lawyers.map((k) => <option key={k}>{k}</option>)}
            </select>
          </Field>
        </div>
        <Field label="المحكمة" error={bad(f.court)}>
          <input className={x.input} value={f.court} onChange={(e) => setF({ ...f, court: e.target.value })} />
        </Field>
        <div className={x.formGrid}>
          <Field label="رقم القضية في المحكمة (اختياري)" error={tried ? errNo : undefined}>
            <input className={x.input} inputMode="numeric" dir="ltr" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value.trim() })} />
          </Field>
          <Field label="جوال موكلنا (اختياري)" error={tried ? errPhone : undefined}>
            <input className={x.input} type="tel" dir="ltr" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.trim() })} />
          </Field>
        </div>
        <div className={x.row}>
          <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>{pending ? 'جارٍ القيد…' : 'قيّد القضية'}</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function Cases({ cases, setCases, go, href, show, lawyers, param }: Ctx & { param: string }) {
  const [q, setQ] = useState('');
  const [stage, setStage] = useState(-1);
  const [adding, setAdding] = useState(param === 'new');
  const term = norm(q.trim());
  const list = cases.filter((c) => (stage < 0 || c.stage === stage) && (!term || [c.title, c.client, c.opponent, c.number, c.ref, c.phone].some((v) => norm(v).includes(term))));
  return (
    <>
      <Head title="سجل القضايا">
        <button className={`${x.btn} ${x.primary}`} onClick={() => setAdding(true)}>قضية جديدة</button>
      </Head>
      <div className={x.tools}>
        <input className={x.input} type="search" placeholder="ابحث بالموضوع أو العميل أو رقم القضية" aria-label="بحث في القضايا" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={x.input} aria-label="تصفية حسب المرحلة" value={stage} onChange={(e) => setStage(Number(e.target.value))}>
          <option value={-1}>كل المراحل ({cases.length})</option>
          {stages.map((label, i) => <option key={label} value={i}>{label} ({cases.filter((c) => c.stage === i).length})</option>)}
        </select>
      </div>
      {list.length === 0 ? (
        <Blank
          title="لا قضايا مطابقة"
          hint="جرّب كلمة أخرى أو مرحلة مختلفة."
          action={<button className={x.btn} onClick={() => { setQ(''); setStage(-1); }}>مسح البحث</button>}
        />
      ) : (
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.register}`}>
            <thead>
              <tr><th>رقم القيد</th><th>الموضوع والأطراف</th><th>المحكمة</th><th>المحامي</th><th>المرحلة</th><th>الجلسة القادمة</th></tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id}>
                  <td className={x.cNo}>
                    <b className={x.num}>{c.number || c.ref}</b>
                    <small>ملف {c.ref}</small>
                  </td>
                  <td className={x.cMain}>
                    <Link to={href('case', c.id)} go={() => go('case', c.id)} className={x.title}>{c.title}</Link>
                    <small>{partiesOf(c)}</small>
                  </td>
                  <td>{c.court}</td>
                  <td>{c.lawyer}</td>
                  <td>{stages[c.stage]}</td>
                  <td className={x.cNext}>{c.closed ? 'مغلقة' : !c.next ? 'بلا موعد' : c.next.date < todayIso() ? 'بانتظار المحضر' : gDate(c.next.date, { weekday: 'short', day: 'numeric', month: 'long' })}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={6}>{list.length === cases.length ? arCount(cases.length, 'قضية واحدة', 'قضيتان', 'قضايا', 'قضية') : `المعروض ${list.length} من ${cases.length}`}</td></tr>
            </tfoot>
          </table>
        </div>
      )}
      {adding && (
        <NewCase
          refs={cases.map((c) => c.ref)}
          lawyers={lawyers}
          onClose={() => setAdding(false)}
          onSave={(c) => {
            setCases((prev) => [c, ...prev]);
            setAdding(false);
            show('قُيدت القضية');
            go('case', c.id);
          }}
        />
      )}
    </>
  );
}

/* ───────── ملف القضية ───────── */
function SessionPanel({ c, patch, show }: { c: Case; patch: (p: Partial<Case>) => void; show: Show }) {
  const passed = c.next && c.next.date < todayIso() ? c.next.date : '';
  const [f, setF] = useState({ date: passed || todayIso(), note: '', next: '', time: '08:45', room: c.next?.room ?? 'القاعة 1' });
  const [open, setOpen] = useState(false);
  const numbered = [...c.sessions].sort((a, b) => a.date.localeCompare(b.date)).map((se, i) => ({ ...se, no: i + 1 })).reverse();
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errDate = !f.date || f.date > todayIso() ? 'تاريخ الجلسة اليوم أو قبله' : undefined;
  const errNote = f.note.trim().length < 8 ? 'دوّن ما دار في الجلسة' : undefined;
  const errNext = !f.next ? undefined : f.next <= todayIso() ? 'الموعد القادم يجب أن يكون بعد اليوم' : weekend(f.next) ? 'اختر يوماً من الأحد إلى الخميس' : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errDate || errNote || errNext) return;
    run(() => {
      const [h, m] = (f.time || '08:45').split(':').map(Number);
      const p: Partial<Case> = { sessions: [...c.sessions, { id: uid(), date: f.date, note: f.note.trim() }] };
      if (f.next) p.next = { date: f.next, time: h * 60 + m, room: f.room.trim() || 'تحدد لاحقاً' };
      else if (c.next && c.next.date <= f.date) p.next = null;
      patch(p);
      setF({ ...f, note: '', next: '' });
      setTried(false);
      setOpen(false);
      show(f.next ? 'حُفظ المحضر وأُدرج الموعد في الرول' : 'حُفظ المحضر');
    });
  };
  return (
    <section aria-label="محاضر الجلسات">
      {!c.closed && (
        <div className={x.toolbar}>
          <button className={`${x.btn} ${x.primary}`} onClick={() => setOpen(true)}>قيّد محضر جلسة</button>
        </div>
      )}
      {numbered.length === 0 ? (
        <Blank title="لا محاضر مقيدة" />
      ) : (
        <ol className={x.log}>
          {numbered.map((se) => (
            <li key={se.id}>
              <div className={x.cite}>
                <b>الجلسة {se.no}</b>
                <span>{hijri(se.date)}</span>
                <small>{gDate(se.date, { day: 'numeric', month: 'long', year: 'numeric' })}</small>
              </div>
              <p>{se.note}</p>
            </li>
          ))}
        </ol>
      )}
      {open && (
      <Dialog title="محضر الجلسة" onClose={() => setOpen(false)}>
      <form onSubmit={submit} noValidate className={x.stack}>
        <Field label="تاريخ الجلسة" error={tried ? errDate : undefined}>
          <input type="date" className={x.input} value={f.date} max={todayIso()} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </Field>
        <Field label="ما دار في الجلسة" error={tried ? errNote : undefined}>
          <textarea className={x.input} rows={3} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
        <div className={x.formGrid}>
          <Field label="الموعد القادم (اختياري)" error={tried ? errNext : undefined}>
            <input type="date" className={x.input} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
          </Field>
          <Field label="الساعة">
            <input type="time" className={x.input} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
          </Field>
        </div>
        <Field label="مكان الانعقاد">
          <input className={x.input} value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} />
        </Field>
        <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>{pending ? 'جارٍ الحفظ…' : 'احفظ المحضر'}</button>
      </form>
      </Dialog>
      )}
    </section>
  );
}

function DocsPanel({ c, patch, show }: { c: Case; patch: (p: Partial<Case>) => void; show: Show }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('مذكرة');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [doomed, setDoomed] = useState<CaseDoc | null>(null);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) return setError('اكتب اسم المستند');
    patch({ docs: [...c.docs, { id: uid(), name: name.trim(), kind, date: todayIso() }] });
    setName('');
    setError('');
    setOpen(false);
    show('أضيف المستند إلى الملف');
  };
  return (
    <>
      <section aria-label="مستندات القضية">
        <div className={x.toolbar}>
          <button className={`${x.btn} ${x.primary}`} onClick={() => setOpen(true)}>إضافة مستند</button>
        </div>
        {c.docs.length === 0 ? (
          <Blank title="الملف خالٍ من المستندات" />
        ) : (
          <ul className={x.lines}>
            {c.docs.map((d) => (
              <li key={d.id}>
                <Icon name="doc" size={20} />
                <div className={x.grow}>
                  <strong>{d.name}</strong>
                  <small>{d.kind}، أضيف {gDate(d.date)}</small>
                </div>
                <button className={x.iconBtn} aria-label={`حذف ${d.name}`} onClick={() => setDoomed(d)}><Icon name="trash" size={18} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {open && (
      <Dialog title="إضافة مستند" onClose={() => setOpen(false)}>
      <form onSubmit={add} noValidate className={x.stack}>
        <Field label="اسم المستند" error={error}>
          <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="نوعه">
          <select className={x.input} value={kind} onChange={(e) => setKind(e.target.value)}>
            {['مذكرة', 'عقد', 'مستند إثبات', 'وكالة', 'خطاب'].map((k) => <option key={k}>{k}</option>)}
          </select>
        </Field>
        <button type="submit" className={`${x.btn} ${x.primary}`}>أضف المستند</button>
      </form>
      </Dialog>
      )}
      {doomed && (
        <Dialog title="حذف المستند" onClose={() => setDoomed(null)}>
          <p>سيُزال «{doomed.name}» من ملف القضية.</p>
          <div className={x.row}>
            <button className={`${x.btn} ${x.danger}`} onClick={() => { patch({ docs: c.docs.filter((d) => d.id !== doomed.id) }); setDoomed(null); show('حُذف المستند'); }}>حذف</button>
            <button className={x.btn} onClick={() => setDoomed(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function TimePanel({ c, entries, setEntries, go, href, show }: Ctx & { c: Case }) {
  const last = entries.filter((e) => e.caseId === c.id && e.rate).at(-1);
  const [f, setF] = useState({ date: todayIso(), note: '', hours: '1', rate: String(last?.rate ?? 600) });
  const errDate = !f.date || f.date > todayIso() ? 'اليوم أو قبله' : undefined;
  const [tried, setTried] = useState(false);
  const [open, setOpen] = useState(false);
  const mine = entries.filter((e) => e.caseId === c.id);
  const [removed, setRemoved] = useState<Entry | null>(null);
  const hours = Number(f.hours);
  const rate = Number(f.rate);
  const errNote = f.note.trim().length < 3 ? 'صف العمل المنجز' : undefined;
  const errHours = !(hours > 0 && hours <= 16) ? 'من 0.25 إلى 16 ساعة' : undefined;
  const errRate = !(rate >= 100) ? 'الحد الأدنى للأجر 100' : undefined;
  const unbilled = mine.filter((e) => !e.invoice).reduce((a, e) => a + amountOf(e), 0);
  const add = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errDate || errNote || errHours || errRate) return;
    setEntries((p) => [...p, { id: uid(), caseId: c.id, date: f.date, minutes: Math.round(hours * 60), note: f.note.trim(), rate, invoice: null }]);
    setF({ ...f, note: '', hours: '1' });
    setTried(false);
    setOpen(false);
    show('سُجل وقت العمل');
  };
  return (
      <section aria-label="سجل الوقت">
        <div className={x.toolbar}>
          <button className={`${x.btn} ${x.primary}`} onClick={() => setOpen(true)}>تسجيل وقت</button>
        </div>
        {removed && (
          <p className={x.undo} role="status">
            حُذف «{removed.note}»
            <button className={`${x.btn} ${x.sm}`} onClick={() => { setEntries((p) => [...p, removed]); setRemoved(null); }}>تراجع</button>
          </p>
        )}
        {mine.length === 0 ? (
          <Blank title="لا وقت مسجلاً على هذه القضية" />
        ) : (
          <ul className={x.lines}>
            {mine.map((e) => (
              <li key={e.id}>
                <b className={x.hrs}>{e.expense ? 'مصروف' : hoursLabel(e.minutes)}</b>
                <div className={x.grow}>
                  <strong>{e.note}</strong>
                  <small>{gDate(e.date)}، {sar(amountOf(e), 2)}</small>
                </div>
                <Status t={e.invoice ? 'ok' : 'warn'}>{e.invoice ? 'مفوتر' : 'غير مفوتر'}</Status>
                {!e.invoice && (
                  <button className={x.iconBtn} aria-label={`حذف ${e.note}`} onClick={() => { setEntries((p) => p.filter((k) => k.id !== e.id)); setRemoved(e); }}><Icon name="trash" size={18} /></button>
                )}
              </li>
            ))}
          </ul>
        )}
        {unbilled > 0 && (
          <p className={x.owed}>
            غير المفوتر: <b>{sar(unbilled, 2)}</b>
            <Link to={href('billing')} go={() => go('billing')} className={`${x.btn} ${x.sm}`}>إلى الفوترة</Link>
          </p>
        )}
      {open && (
      <Dialog title="تسجيل وقت" onClose={() => setOpen(false)}>
      <form onSubmit={add} noValidate className={x.stack}>
        <Field label="التاريخ" error={tried ? errDate : undefined}>
          <input type="date" className={x.input} value={f.date} max={todayIso()} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </Field>
        <Field label="العمل المنجز" error={tried ? errNote : undefined}>
          <input className={x.input} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
        <div className={x.formGrid}>
          <Field label="الساعات" error={tried ? errHours : undefined}>
            <input className={x.input} type="number" inputMode="decimal" step="0.25" min="0.25" max="16" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} />
          </Field>
          <Field label="أجر الساعة (ر.س)" error={tried ? errRate : undefined}>
            <input className={x.input} type="number" inputMode="numeric" step="50" min="100" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} />
          </Field>
        </div>
        <button type="submit" className={`${x.btn} ${x.primary}`}>قيّد الوقت</button>
      </form>
      </Dialog>
      )}
      </section>
  );
}

const tabs = [
  ['sessions', 'الجلسات'],
  ['docs', 'المستندات'],
  ['parties', 'الأطراف'],
  ['time', 'الوقت'],
] as const;

function CaseFile(ctx: Ctx & { c: Case }) {
  const { c, setCases, show, go, href, tasks, copy, office } = ctx;
  const [dialog, setDialog] = useState<'deadline' | 'hearing' | null>(null);
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('sessions');
  const [confirming, setConfirming] = useState(false);
  const [closing, setClosing] = useState(false);
  const patch = (p: Partial<Case>) => setCases((list) => list.map((k) => (k.id === c.id ? { ...k, ...p } : k)));
  const left = c.next && c.next.date >= todayIso() ? countdown(c.next.date) : null;
  const open = tasks.filter((t) => t.caseId === c.id && !t.done);
  const remind = () => {
    if (!c.next) return;
    copy(`السلام عليكم ${c.client}،\nنذكّركم بجلسة قضية «${c.title}» يوم ${longDate(c.next.date)} (${hijri(c.next.date)}) الساعة ${timeLabel(c.next.time)}، ${placeOf(c)}.\n${office.name}`);
  };
  return (
    <>
      <Link to={href('cases')} go={() => go('cases')} className={x.back}><Icon name="arrowR" size={16} />سجل القضايا</Link>
      <header className={x.docket}>
        <div className={x.docketNo}>
          <small>{c.number ? 'رقم القضية' : 'ملف المكتب'}</small>
          <b className={x.num}>{c.number || c.ref}</b>
          <span>{c.kind}، ملف {c.ref}</span>
        </div>
        <div className={x.docketBody}>
          <h1>{c.title}</h1>
          <p className={x.versus}>
            <span>{c.client}</span>
            {c.opponent && (
              <>
                <em>ضد</em>
                <span>{c.opponent}</span>
              </>
            )}
          </p>
          <p>{c.court}، {c.lawyer}</p>
        </div>
        <div className={x.docketNext}>
          {left && c.next ? (
            <>
              <b>{left.text}</b>
              <span>{longDate(c.next.date)}، {timeLabel(c.next.time)}</span>
              <span>{c.next.room || 'القاعة لم تحدد'}</span>
            </>
          ) : (
            <span>{c.closed ? `أُغلق الملف ${gDate(c.closed)}` : c.next ? `بانتظار محضر ${longDate(c.next.date)}` : 'لا موعد جلسة محدد'}</span>
          )}
        </div>
        <ol className={x.stages} aria-label="مراحل القضية">
          {stages.map((st, i) => (
            <li key={st} className={i < c.stage ? x.done : i === c.stage ? x.now : ''} aria-current={i === c.stage ? 'step' : undefined}>
              {st}
            </li>
          ))}
        </ol>
      </header>
      <div className={x.actions}>
        {!c.closed && <button className={x.btn} onClick={() => setDialog('hearing')}>{left ? 'عدّل موعد الجلسة' : 'حدّد موعد جلسة'}</button>}
        {!c.closed && <button className={x.btn} onClick={() => setDialog('deadline')}>إضافة مهلة</button>}
        {left && <button className={x.btn} onClick={remind}>نسخ تذكير العميل</button>}
        {c.stage > 0 && !c.closed && <button className={x.btn} onClick={() => { patch({ stage: c.stage - 1 }); show(`أعيدت القضية إلى مرحلة ${stages[c.stage - 1]}`); }}>أعد المرحلة</button>}
        {c.stage === stages.length - 1 && !c.closed && <button className={x.btn} onClick={() => setClosing(true)}>أغلق الملف</button>}
        {c.closed && <button className={x.btn} onClick={() => { patch({ closed: '' }); show('أعيد فتح الملف'); }}>أعد فتح الملف</button>}
      </div>
      {c.deadlines.length > 0 && (
        <ul className={`${x.lines} ${x.caseDeads}`} aria-label="مهل القضية">
          {c.deadlines.map((d) => (
            <li key={d.id}>
              <label className={x.check}>
                <input type="checkbox" checked={d.done} aria-label={`إنجاز ${d.label}`} onChange={() => patch({ deadlines: c.deadlines.map((k) => (k.id === d.id ? { ...k, done: !k.done } : k)) })} />
              </label>
              <div className={x.grow}>
                <strong className={d.done ? x.struck : ''}>{d.label}</strong>
                <small>{longDate(d.date)}، {hijri(d.date)}</small>
              </div>
              <Status t={d.done ? 'ok' : countdown(d.date).tone}>{d.done ? 'منجزة' : countdown(d.date).text}</Status>
            </li>
          ))}
        </ul>
      )}
      {dialog === 'deadline' && <DeadlineDialog onClose={() => setDialog(null)} onSave={(d) => { patch({ deadlines: [...c.deadlines, d] }); setDialog(null); show('قُيدت المهلة'); }} />}
      {dialog === 'hearing' && <HearingDialog c={c} onClose={() => setDialog(null)} onSave={(next) => { patch({ next }); setDialog(null); show('أُدرج الموعد في الرول'); }} />}
      <div className={`${x.spread} ${x.tabRow}`}>
        <div className={x.tabs} role="group" aria-label="أقسام الملف">
          {tabs.map(([id, label]) => (
            <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        {c.stage < stages.length - 1 && <button className={x.btn} onClick={() => setConfirming(true)}>نقل إلى مرحلة {stages[c.stage + 1]}</button>}
      </div>
      {tab === 'sessions' && <SessionPanel c={c} patch={patch} show={show} />}
      {tab === 'docs' && <DocsPanel c={c} patch={patch} show={show} />}
      {tab === 'time' && <TimePanel {...ctx} />}
      {tab === 'parties' && (
        <dl className={x.parties}>
          <div>
            <dt>موكلنا</dt>
            <dd>
              <strong>{c.client}</strong>
              <span>يمثله: {c.lawyer}</span>
              <Field label="الجوال">
                <input className={x.input} type="tel" dir="ltr" value={c.phone} onChange={(e) => patch({ phone: e.target.value })} />
              </Field>
            </dd>
          </div>
          <div>
            <dt>الطرف الآخر</dt>
            <dd>
              <strong>{c.opponent || 'لم يحدد بعد'}</strong>
              <Field label="وكيله">
                <input className={x.input} value={c.agent} onChange={(e) => patch({ agent: e.target.value })} />
              </Field>
            </dd>
          </div>
          <div>
            <dt>الجهة القضائية</dt>
            <dd>
              <strong>{c.court}</strong>
              <span>قُيد الملف {gDate(c.opened, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            </dd>
          </div>
        </dl>
      )}
      <p className={x.openTasks}>
        {open.length ? `على هذا الملف ${arCount(open.length, 'مهمة مفتوحة', 'مهمتان مفتوحتان', 'مهام مفتوحة', 'مهمة مفتوحة')}.` : 'لا مهام مفتوحة على هذا الملف.'}
        <Link to={href('tasks')} go={() => go('tasks')} className={x.inline}>عرض المهام</Link>
      </p>
      {closing && (
        <Dialog title="إغلاق الملف" onClose={() => setClosing(false)}>
          <p>سيُرفع موعد الجلسة من الرول، وتُعلّم المهل المفتوحة منجزة.</p>
          <div className={x.row}>
            <button className={`${x.btn} ${x.primary}`} onClick={() => { patch({ closed: todayIso(), next: null, deadlines: c.deadlines.map((d) => ({ ...d, done: true })) }); setClosing(false); show('أُغلق الملف'); }}>أغلق</button>
            <button className={x.btn} onClick={() => setClosing(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      {confirming && (
        <Dialog title="نقل مرحلة القضية" onClose={() => setConfirming(false)}>
          <p>ستنتقل القضية من «{stages[c.stage]}» إلى «{stages[c.stage + 1]}».</p>
          <div className={x.row}>
            <button className={`${x.btn} ${x.primary}`} onClick={() => { patch({ stage: c.stage + 1 }); setConfirming(false); show(`القضية الآن في مرحلة ${stages[c.stage + 1]}`); }}>انقل</button>
            <button className={x.btn} onClick={() => setConfirming(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── الفوترة ───────── */
function Totals({ net }: { net: number }) {
  return (
    <dl className={x.totals}>
      <div><dt>المجموع قبل الضريبة</dt><dd>{sar(net, 2)}</dd></div>
      <div><dt>ضريبة القيمة المضافة <span className={x.num}>15%</span></dt><dd>{sar(net * VAT, 2)}</dd></div>
      <div className={x.grand}><dt>الإجمالي المستحق</dt><dd>{sar(net * (1 + VAT), 2)}</dd></div>
    </dl>
  );
}

function InvoiceSheet({ inv, cases, entries, setInvoices, go, href, show, office }: Ctx & { inv: Invoice }) {
  const lines = entries.filter((e) => e.invoice === inv.id);
  const due = dueOf(entries, inv);
  const state = payState(entries, inv);
  const [amount, setAmount] = useState<string | null>(null);
  const value = Math.round(Number(amount ?? due) * 100) / 100;
  const bad = !(value > 0 && value <= due);
  const setPayments = (payments: number[]) => {
    setInvoices((p) => p.map((i) => (i.id === inv.id ? { ...i, payments } : i)));
    setAmount(null);
  };
  return (
    <>
      <Link to={href('billing')} go={() => go('billing')} className={x.back}><Icon name="arrowR" size={16} />كل الفواتير</Link>
      <article className={x.sheet}>
        <div className={x.printHead}>
          <strong>{office.name}</strong>
          {office.vat && <small>الرقم الضريبي <span className={x.num}>{office.vat}</span></small>}
        </div>
        <div className={x.spread}>
          <div>
            <h1>فاتورة أتعاب <span className={x.num}>{inv.number}</span></h1>
            <p>إلى {inv.client}، صدرت {gDate(inv.date, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
          <span className={`${x.stamp} ${due === 0 ? x.stampPaid : ''}`}>{state.text}</span>
        </div>
        <ul className={x.lines}>
          {lines.map((e) => (
            <li key={e.id}>
              <div className={x.grow}>
                <strong>{e.note}</strong>
                <small>{cases.find((c) => c.id === e.caseId)?.title}{e.expense ? '، مصروف' : `، ${hoursLabel(e.minutes)} × ${sar(e.rate, 2)}`}</small>
              </div>
              <b>{sar(amountOf(e), 2)}</b>
            </li>
          ))}
        </ul>
        <Totals net={lines.reduce((a, e) => a + amountOf(e), 0)} />
        {inv.payments.length > 0 && (
          <p className={x.owed}>
            المسدد <b>{sar(totalOf(entries, inv.id) - due, 2)}</b> المتبقي <b>{sar(due, 2)}</b>
          </p>
        )}
        <div className={x.noPrint}>
          {due > 0 && (
            <>
              <Field label="مبلغ الدفعة (ر.س)" error={bad ? 'أكبر من صفر ولا يتجاوز المتبقي' : undefined}>
                <input className={x.input} type="number" inputMode="decimal" step="0.01" value={amount ?? due.toFixed(2)} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              <button className={`${x.btn} ${x.primary}`} disabled={bad} onClick={() => { setPayments([...inv.payments, value]); show('قُيدت الدفعة'); }}>قيّد الدفعة</button>
            </>
          )}
          {inv.payments.length > 0 && <button className={x.btn} onClick={() => { setPayments(inv.payments.slice(0, -1)); show('أُلغيت آخر دفعة'); }}>تراجع عن آخر دفعة</button>}
          <button className={x.btn} onClick={() => window.print()}>طباعة</button>
        </div>
      </article>
    </>
  );
}

function Billing(ctx: Ctx) {
  const { cases, entries, setEntries, invoices, setInvoices, go, href, show } = ctx;
  const [client, setClient] = useState('');
  const [skipped, setSkipped] = useState<string[]>([]);
  const [pending, run] = usePending();
  const unbilled = entries.filter((e) => !e.invoice);
  const clientOf = (e: Entry) => cases.find((c) => c.id === e.caseId)?.client ?? '';
  const clients = [...new Set(unbilled.map(clientOf))];
  const current = clients.includes(client) ? client : (clients[0] ?? '');
  const mine = unbilled.filter((e) => clientOf(e) === current);
  const picked = mine.filter((e) => !skipped.includes(e.id));
  const net = picked.reduce((a, e) => a + amountOf(e), 0);
  const create = () =>
    run(() => {
      const number = nextSerial(invoices.map((i) => i.number));
      const id = `inv-${uid()}`;
      const ids = picked.map((e) => e.id);
      setInvoices((p) => [{ id, number, client: current, date: todayIso(), payments: [] }, ...p]);
      setEntries((p) => p.map((e) => (ids.includes(e.id) ? { ...e, invoice: id } : e)));
      show('صدرت الفاتورة');
      go('billing', id);
    });
  return (
    <>
      <Head title="الفوترة" />
      <section aria-labelledby="q-new-inv">
        <h2 id="q-new-inv" className={x.h2}>بنود غير مفوترة</h2>
        {clients.length === 0 ? (
          <Blank title="لا وقت غير مفوتر" hint="سجّل وقتاً من ملف أي قضية ليظهر هنا." action={<Link to={href('cases')} go={() => go('cases')} className={x.btn}>إلى القضايا</Link>} />
        ) : (
          <>
            <div className={x.toolbar}>
              <Field label="العميل">
                <select className={x.input} value={current} onChange={(e) => setClient(e.target.value)}>
                  {clients.map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <button className={`${x.btn} ${x.primary}`} disabled={pending || picked.length === 0} onClick={create}>{pending ? 'جارٍ الإصدار…' : 'أصدر الفاتورة'}</button>
              <p className={x.summary}>
                غير المفوتر لكل العملاء {sar(unbilled.reduce((a, e) => a + amountOf(e), 0), 2)} على {arCount(clients.length, 'عميل واحد', 'عميلين', 'عملاء', 'عميلاً')}
              </p>
            </div>
            <div className={x.tableWrap}>
              <table className={`${x.table} ${x.unbilled}`}>
                <thead>
                  <tr><th><span className={x.srOnly}>تضمين</span></th><th>البند</th><th>التاريخ</th><th>المدة</th><th>المبلغ</th></tr>
                </thead>
                <tbody>
                  {mine.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <label className={x.check}>
                          <input type="checkbox" aria-label={`تضمين ${e.note}`} checked={!skipped.includes(e.id)} onChange={() => setSkipped((p) => (p.includes(e.id) ? p.filter((i) => i !== e.id) : [...p, e.id]))} />
                        </label>
                      </td>
                      <td className={x.wide}>
                        {e.note}
                        <small>{cases.find((c) => c.id === e.caseId)?.title}</small>
                      </td>
                      <td>{gDate(e.date)}</td>
                      <td>{e.expense ? 'مصروف' : hoursLabel(e.minutes)}</td>
                      <td className={x.money}>{sar(amountOf(e), 2)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><td colSpan={5}><Totals net={net} /></td></tr>
                </tfoot>
              </table>
            </div>
            {picked.length === 0 && <p className={x.err} role="alert">اختر بنداً واحداً على الأقل.</p>}
          </>
        )}
      </section>
      <section aria-labelledby="q-inv">
        <h2 id="q-inv" className={x.h2}>الفواتير الصادرة</h2>
        {invoices.length === 0 ? (
          <Blank title="لم تصدر أي فاتورة" />
        ) : (
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                <tr><th>الرقم</th><th>العميل</th><th>التاريخ</th><th>الإجمالي</th><th>المتبقي</th><th>الحالة</th></tr>
              </thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td><Link to={href('billing', i.id)} go={() => go('billing', i.id)} className={`${x.title} ${x.num}`}>{i.number}</Link></td>
                    <td className={x.wide}>{i.client}</td>
                    <td>{gDate(i.date)}</td>
                    <td className={x.money}>{sar(totalOf(entries, i.id), 2)}</td>
                    <td className={x.money}>{sar(dueOf(entries, i), 2)}</td>
                    <td><Status t={payState(entries, i).tone}>{payState(entries, i).text}</Status></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

/* ───────── المهام ───────── */
function Tasks({ cases, tasks, setTasks, go, href, show, lawyers }: Ctx) {
  const [view, setView] = useState<'open' | 'done'>('open');
  const [f, setF] = useState({ title: '', caseId: cases[0]?.id ?? '', owner: lawyers[0], due: rel(3) });
  const [tried, setTried] = useState(false);
  const [doomed, setDoomed] = useState<Task | null>(null);
  const [open, setOpen] = useState(false);
  const errTitle = f.title.trim().length < 4 ? 'اكتب وصف المهمة' : undefined;
  const errDue = !f.due || f.due < todayIso() ? 'اختر اليوم أو تاريخاً بعده' : undefined;
  const list = tasks.filter((t) => t.done === (view === 'done')).sort((a, b) => a.due.localeCompare(b.due));
  const add = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errTitle || errDue) return;
    setTasks((p) => [...p, { ...f, title: f.title.trim(), id: uid(), done: false }]);
    setF({ ...f, title: '' });
    setTried(false);
    setView('open');
    setOpen(false);
    show('أضيفت المهمة');
  };
  return (
    <>
      <Head title="مهام المكتب">
        <button className={`${x.btn} ${x.primary}`} onClick={() => setOpen(true)}>مهمة جديدة</button>
      </Head>
      <div className={x.tabs} role="group" aria-label="حالة المهام">
        <button aria-pressed={view === 'open'} onClick={() => setView('open')}>المفتوحة</button>
        <button aria-pressed={view === 'done'} onClick={() => setView('done')}>المنجزة</button>
      </div>
        <section aria-label="قائمة المهام">
          {list.length === 0 ? (
            <Blank title={view === 'open' ? 'لا مهام مفتوحة' : 'لم تنجز مهام بعد'} />
          ) : (
            <ul className={x.lines}>
              {list.map((t) => {
                const c = cases.find((k) => k.id === t.caseId);
                const left = countdown(t.due);
                return (
                  <li key={t.id}>
                    <label className={x.check}>
                      <input type="checkbox" checked={t.done} aria-label={`إنجاز ${t.title}`} onChange={() => setTasks((p) => p.map((k) => (k.id === t.id ? { ...k, done: !k.done } : k)))} />
                    </label>
                    <div className={x.grow}>
                      <strong className={t.done ? x.struck : ''}>{t.title}</strong>
                      <small>{t.owner}{c && <>، <Link to={href('case', c.id)} go={() => go('case', c.id)} className={x.inline}>{c.title}</Link></>}</small>
                    </div>
                    <Status t={t.done ? 'ok' : left.tone}>{t.done ? 'منجزة' : left.text}</Status>
                    <button className={x.iconBtn} aria-label={`حذف ${t.title}`} onClick={() => setDoomed(t)}><Icon name="trash" size={18} /></button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className={x.summary}>
            المفتوحة {tasks.filter((t) => !t.done).length}، منها المتأخرة {tasks.filter((t) => !t.done && t.due < todayIso()).length}
          </p>
        </section>
      {open && (
        <Dialog title="مهمة جديدة" onClose={() => setOpen(false)}>
        <form onSubmit={add} noValidate className={x.stack}>
          <Field label="المهمة" error={tried ? errTitle : undefined}>
            <input className={x.input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </Field>
          <Field label="القضية">
            <select className={x.input} value={f.caseId} onChange={(e) => setF({ ...f, caseId: e.target.value })}>
              <option value="">بلا قضية</option>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </Field>
          <div className={x.formGrid}>
            <Field label="المكلف">
              <select className={x.input} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })}>
                {lawyers.map((k) => <option key={k}>{k}</option>)}
              </select>
            </Field>
            <Field label="موعد الإنجاز" error={tried ? errDue : undefined}>
              <input type="date" className={x.input} min={todayIso()} value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
            </Field>
          </div>
          <button type="submit" className={`${x.btn} ${x.primary}`}>أضف المهمة</button>
        </form>
        </Dialog>
      )}
      {doomed && (
        <Dialog title="حذف المهمة" onClose={() => setDoomed(null)}>
          <p>ستحذف «{doomed.title}» نهائياً.</p>
          <div className={x.row}>
            <button className={`${x.btn} ${x.danger}`} onClick={() => { setTasks((p) => p.filter((k) => k.id !== doomed.id)); setDoomed(null); show('حُذفت المهمة'); }}>حذف</button>
            <button className={x.btn} onClick={() => setDoomed(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── الهيكل ───────── */
export default function Qadiya() {
  const { page, param, go, href } = useRoute('qadiya', pages, 'agenda');
  const [cases, setCases] = usePersisted<Case[]>('qadiya:v3:cases', seedCases);
  const [entries, setEntries] = usePersisted<Entry[]>('qadiya:v3:entries', seedEntries);
  const [invoices, setInvoices] = usePersisted<Invoice[]>('qadiya:v3:invoices', seedInvoices);
  const [tasks, setTasks] = usePersisted<Task[]>('qadiya:v3:tasks', seedTasks);
  const [toast, show] = useToast();
  useTitle(`${pageTitle[page]} | قضية`);
  const [office, setOffice] = usePersisted<Office>('qadiya:office', sampleOffice);
  const [editing, setEditing] = useState(false);
  const [manual, setManual] = useState('');
  const lawyers = office.lawyers.length ? office.lawyers : ['محامي المكتب'];
  const copy = (text: string) => {
    const fail = () => setManual(text);
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => show('نُسخ النص'), fail);
  };
  const ctx: Ctx = { cases, setCases, entries, setEntries, invoices, setInvoices, tasks, setTasks, go, href, show, office, lawyers, copy };
  const active = page === 'case' ? 'cases' : page;
  const file = cases.find((c) => c.id === param);
  const inv = invoices.find((i) => i.id === param);
  const openTasks = tasks.filter((t) => !t.done).length;

  // Records the visitor added stay, unless they hang on a seeded case
  useStartBlank(() => {
    const ids = (list: { id: string }[]) => new Set(list.map((r) => r.id));
    const seeded = { cases: ids(seedCases()), entries: ids(seedEntries()), invoices: ids(seedInvoices()), tasks: ids(seedTasks()) };
    const keptCases = cases.filter((c) => !seeded.cases.has(c.id));
    const kept = ids(keptCases);
    const keptEntries = entries.filter((e) => !seeded.entries.has(e.id) && kept.has(e.caseId));
    const billed = new Set(keptEntries.map((e) => e.invoice));
    setCases(() => keptCases);
    setEntries(() => keptEntries);
    setInvoices((all) => all.filter((i) => !seeded.invoices.has(i.id) && billed.has(i.id)));
    setTasks((all) => all.filter((t) => !seeded.tasks.has(t.id) && (!t.caseId || kept.has(t.caseId))));
    if (office.name === sampleOffice.name) setOffice({ name: 'مكتبي', lawyers: [], vat: '' });
    setEditing(false);
    go('agenda');
  });

  return (
    <div className={x.theme}>
      <header className={x.bar}>
        <div className={x.brand}>
          <strong>قضية</strong>
          <button type="button" className={x.officeBtn} onClick={() => setEditing(true)} aria-label={`بيانات المكتب: ${office.name}`}>{office.name}</button>
        </div>
        <nav aria-label="أقسام النظام">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id} className={x.navLink}>
              {n.label}
              {n.id === 'tasks' && openTasks > 0 && <span className={x.num}>({openTasks})</span>}
            </Link>
          ))}
        </nav>
      </header>
      <main>
        <div className={x.page} key={`${page}/${param}`}>
          {page === 'agenda' && <Agenda {...ctx} />}
          {page === 'cases' && <Cases {...ctx} param={param} />}
          {page === 'case' && (file ? <CaseFile {...ctx} c={file} /> : <Missing label="لم نجد هذه القضية" to={href('cases')} go={() => go('cases')} />)}
          {page === 'billing' && !param && <Billing {...ctx} />}
          {page === 'billing' && param && (inv ? <InvoiceSheet {...ctx} inv={inv} /> : <Missing label="لم نجد هذه الفاتورة" to={href('billing')} go={() => go('billing')} />)}
          {page === 'tasks' && <Tasks {...ctx} />}
        </div>
      </main>
      {editing && (
        <OfficeDialog
          office={office}
          onClose={() => setEditing(false)}
          onSave={(o) => { setOffice(o); setEditing(false); show('حُفظت بيانات المكتب'); }}
        />
      )}
      {manual && (
        <Dialog title="انسخ النص" onClose={() => setManual('')}>
          <textarea className={`${x.input} ${x.copyArea}`} rows={8} readOnly aria-label="النص المطلوب نسخه" value={manual} onFocus={(e) => e.target.select()} />
          <button className={x.btn} onClick={() => setManual('')}>إغلاق</button>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
