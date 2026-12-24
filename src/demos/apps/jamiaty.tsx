import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { trapTab } from '../../lib/focusTrap';
import { Icon } from '../icons';
import { arCount } from '../gulf';
import { addDays, fmt, shortDate, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import j from './jamiaty.module.css';

/* ───────── البيانات التجريبية ───────── */
const UNI = 'جامعة الياسمين';
const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
const hours = [8, 9, 10, 11, 12, 13, 14, 15];

interface Section {
  id: string;
  instructor: string;
  room: string;
  days: number[];
  start: number;
  end: number;
  capacity: number;
  enrolled: number;
}
interface Course {
  code: string;
  name: string;
  credits: number;
  prereq: string[];
  dept: string;
  about: string;
  sections: Section[];
}

const courses: Course[] = [
  { code: 'CS301', name: 'بنى المعطيات', credits: 3, prereq: ['CS201'], dept: 'هندسة البرمجيات', about: 'القوائم المترابطة، المكدسات والأرتال، الأشجار الثنائية وأشجار البحث المتوازنة، جداول التقطيع، والرسوم البيانية مع تحليل تعقيد كل عملية.', sections: [
    { id: 'CS301-1', instructor: 'د. سامر الحلبي', room: 'مدرج 2', days: [0, 2], start: 8, end: 10, capacity: 38, enrolled: 35 },
    { id: 'CS301-2', instructor: 'د. ريم الأتاسي', room: 'قاعة 114', days: [1, 3], start: 12, end: 14, capacity: 42, enrolled: 42 },
  ] },
  { code: 'CS305', name: 'قواعد المعطيات', credits: 3, prereq: ['CS201'], dept: 'نظم المعلومات', about: 'النموذج العلائقي، لغة SQL، التطبيع، الفهارس، المعاملات والتزامن، مع مشروع تصميم قاعدة معطيات كاملة.', sections: [
    { id: 'CS305-1', instructor: 'د. لمى شيخ الأرض', room: 'مخبر 3', days: [0, 2], start: 10, end: 12, capacity: 27, enrolled: 18 },
    { id: 'CS305-2', instructor: 'د. لمى شيخ الأرض', room: 'مخبر 3', days: [1, 3], start: 8, end: 10, capacity: 27, enrolled: 26 },
  ] },
  { code: 'CS310', name: 'نظم التشغيل', credits: 3, prereq: ['CS301'], dept: 'هندسة الحاسوب', about: 'العمليات والخيوط، الجدولة، إدارة الذاكرة والذاكرة الافتراضية، نظم الملفات، والتزامن والاستعصاء.', sections: [
    { id: 'CS310-1', instructor: 'لم يحدد بعد', room: 'مدرج 1', days: [1, 3], start: 10, end: 12, capacity: 24, enrolled: 7 },
  ] },
  { code: 'CS320', name: 'هندسة البرمجيات', credits: 3, prereq: ['CS201'], dept: 'هندسة البرمجيات', about: 'دورة حياة البرمجيات، تحليل المتطلبات، UML، أنماط التصميم، الاختبار، والعمل بمنهجيات Agile ضمن فرق.', sections: [
    { id: 'CS320-1', instructor: 'د. هالة المصري', room: 'قاعة 210', days: [0, 2], start: 8, end: 10, capacity: 42, enrolled: 25 },
    { id: 'CS320-2', instructor: 'د. هالة المصري', room: 'قاعة 210', days: [4], start: 10, end: 13, capacity: 38, enrolled: 11 },
  ] },
  { code: 'MA210', name: 'الاحتمالات والإحصاء', credits: 3, prereq: ['MA101'], dept: 'الرياضيات', about: 'فضاء الاحتمال، المتحولات العشوائية، التوزيعات الشائعة، التقدير واختبار الفرضيات والانحدار الخطي.', sections: [
    { id: 'MA210-1', instructor: 'د. عمر الخطيب', room: 'مدرج 4', days: [1, 3], start: 14, end: 16, capacity: 42, enrolled: 33 },
  ] },
  { code: 'CS330', name: 'شبكات الحاسوب', credits: 3, prereq: ['CS210'], dept: 'هندسة الحاسوب', about: 'نموذج الطبقات، بروتوكولات TCP/IP، التوجيه، الشبكات اللاسلكية، وأساسيات أمن الشبكات.', sections: [
    { id: 'CS330-1', instructor: 'د. محمد نور الدين عبد الرحمن الحاج حمود', room: 'مخبر 5', days: [0, 2], start: 12, end: 14, capacity: 27, enrolled: 16 },
  ] },
  { code: 'HU110', name: 'مهارات التواصل', credits: 2, prereq: [], dept: 'العلوم الإنسانية', about: 'الكتابة الأكاديمية، العرض الشفهي، العمل ضمن فريق، وأخلاقيات المهنة.', sections: [
    { id: 'HU110-1', instructor: 'أ. ديما سلوم', room: 'قاعة 008', days: [4], start: 8, end: 10, capacity: 38, enrolled: 21 },
    { id: 'HU110-2', instructor: 'أ. ديما سلوم', room: 'قاعة 008', days: [2], start: 14, end: 16, capacity: 38, enrolled: 37 },
  ] },
];

interface Grade {
  id: string;
  code: string;
  name: string;
  credits: number;
  /** null = withdrawn */
  mark: number | null;
  term: string;
}
const transcript: Grade[] = (
  [
    ['خريف 2023', 'CS101', 'مدخل إلى البرمجة', 3, 88], ['خريف 2023', 'MA101', 'التحليل الرياضي 1', 3, 81], ['خريف 2023', 'EN101', 'اللغة الإنكليزية 1', 2, 91], ['خريف 2023', 'AR101', 'اللغة العربية', 2, 76], ['خريف 2023', 'PH101', 'الفيزياء العامة', 3, 44],
    ['ربيع 2024', 'CS102', 'مختبر البرمجة', 2, 87], ['ربيع 2024', 'MA102', 'الجبر الخطي', 3, 75], ['ربيع 2024', 'CS201', 'البرمجة غرضية التوجه', 3, 86], ['ربيع 2024', 'EE101', 'الدارات الكهربائية', 3, 64], ['ربيع 2024', 'EN102', 'اللغة الإنكليزية 2', 2, 83],
    ['صيف 2024', 'PH101', 'الفيزياء العامة', 3, 64], ['صيف 2024', 'HU101', 'الثقافة القومية', 2, 79],
    ['خريف 2024', 'CS205', 'الرياضيات المتقطعة', 3, 67], ['خريف 2024', 'CS210', 'تنظيم الحاسوب', 3, 73], ['خريف 2024', 'MA201', 'التحليل الرياضي 2', 3, 62], ['خريف 2024', 'EE201', 'التصميم المنطقي', 3, 78], ['خريف 2024', 'MA203', 'المعادلات التفاضلية', 3, null],
    ['ربيع 2025', 'MA203', 'المعادلات التفاضلية', 3, 58], ['ربيع 2025', 'CS230', 'البرمجة المتقدمة', 3, 87], ['ربيع 2025', 'CS240', 'معمارية الحاسوب', 3, 71], ['ربيع 2025', 'PH102', 'الفيزياء 2', 3, 66], ['ربيع 2025', 'EN201', 'اللغة الإنكليزية 3', 2, 84],
    ['صيف 2025', 'CS250', 'برمجة الويب', 3, 92], ['صيف 2025', 'MG101', 'مبادئ الإدارة', 2, 74],
    ['خريف 2025', 'CS260', 'نظرية الحساب', 3, 69], ['خريف 2025', 'CS270', 'التحليل العددي', 3, 61], ['خريف 2025', 'CS280', 'الإشارات والنظم', 3, 51], ['خريف 2025', 'HU201', 'أخلاقيات المهنة', 2, 82],
    ['ربيع 2026', 'CS290', 'لغات البرمجة', 3, 77], ['ربيع 2026', 'EN301', 'الإنكليزية التقنية', 2, 80],
    ['خريف 2026', 'CS295', 'مشروع برمجي 1', 3, 87], ['خريف 2026', 'MG201', 'إدارة المشاريع', 2, null],
  ] as [string, string, string, number, number | null][]
).map(([term, code, name, credits, mark]) => ({ id: `${term}-${code}`, term, code, name, credits, mark }));

const scale: [number, string, number][] = [[90, 'A', 4], [85, 'A-', 3.7], [80, 'B+', 3.3], [75, 'B', 3], [70, 'B-', 2.7], [65, 'C+', 2.3], [60, 'C', 2], [50, 'D', 1], [0, 'F', 0]];
const gradeOf = (mark: number) => scale.find(([min]) => mark >= min)!;
const passed = (g: Grade) => g.mark !== null && g.mark >= 50;
/** Withdrawn rows and failures later retaken do not count toward the GPA */
const counted = (g: Grade, all: Grade[]) => g.mark !== null && (passed(g) || !all.some((x) => x.code === g.code && passed(x)));
function totals(list: Grade[], all: Grade[] = list) {
  const c = list.filter((g) => counted(g, all));
  const attempted = c.reduce((a, g) => a + g.credits, 0);
  const pts = c.reduce((a, g) => a + gradeOf(g.mark!)[2] * g.credits, 0);
  return { attempted, pts, gpa: attempted ? pts / attempted : 0, earned: c.filter(passed).reduce((a, g) => a + g.credits, 0) };
}

const t0 = todayIso();
/** The term open for registration, derived from today */
const TERM = (() => {
  const m = Number(t0.slice(5, 7));
  const y = Number(t0.slice(0, 4));
  if (m >= 10) return `الفصل الثاني ${y}/${y + 1}`;
  if (m <= 2) return `الفصل الثاني ${y - 1}/${y}`;
  return `الفصل الأول ${y}/${y + 1}`;
})();
const REG_END = addDays(t0, 2);
const FINALS = addDays(t0, 61);
const LATE_DAYS = 12;
const deadlines = [
  { at: REG_END, title: 'آخر موعد للتسجيل والحذف والإضافة' },
  { at: addDays(t0, 9), title: 'استحقاق القسط الثاني' },
  { at: addDays(t0, 26), title: 'امتحانات منتصف الفصل' },
  { at: FINALS, title: 'بداية الامتحانات النهائية' },
];
const news = [
  { title: 'إغلاق مخبر 3 للصيانة الخميس', at: addDays(t0, -1) },
  { title: 'علامات العملي لمقرر CS305 على لوحة القسم', at: addDays(t0, -3) },
  { title: 'آخر يوم لطلب إعادة التصحيح', at: addDays(t0, -5) },
];

const MAX_CREDITS = 18;
const CREDIT_FEE = 3_450;
const BASE_FEE = 12_750;
const LAB_FEE = 4_500;
const SIBLING_DISCOUNT = 2_587.5;
const money = (n: number) => fmt(n, 2);
const hoursText = (n: number) => arCount(n, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة');
const coursesText = (n: number) => arCount(n, 'مقرر واحد', 'مقرران', 'مقررات', 'مقرراً');
const ME = { name: 'سلمى الشامي', number: '2023/11847' };
const INSTALLMENTS = 3;

const allSections = courses.flatMap((c) => c.sections.map((sec) => ({ ...sec, course: c })));
const sectionById = (id: string) => allSections.find((x) => x.id === id)!;
const secNo = (id: string) => id.split('-')[1];
const timeLabel = (sec: Section) => `${sec.days.map((d) => days[d]).join(' و')} · ${sec.start}:00–${sec.end}:00`;
const overlaps = (a: Section, b: Section) => a.days.some((d) => b.days.includes(d)) && a.start < b.end && b.start < a.end;

type Status = 'pending' | 'approved' | 'rejected';
type Kind = 'سعة' | 'تعارض' | 'متطلب';
interface Request {
  id: string;
  section: string;
  type: Kind;
  student: string;
  number: string;
  phone?: string;
  at: string;
  reason: string;
  status: Status;
  note?: string;
  exception?: boolean;
}
const statusText: Record<Status, string> = { pending: 'معلقة', approved: 'مقبولة', rejected: 'مرفوضة' };
const statusTone = { pending: 'warn', approved: 'ok', rejected: 'bad' } as const;
const seedRequests: Request[] = [
  { id: 'r1', section: 'CS301-2', type: 'سعة', student: ME.name, number: ME.number, phone: '0944 218 573', at: addDays(t0, -2), reason: 'الشعبة 1 تتعارض مع دوام التدريب.', status: 'pending' },
  { id: 'r2', section: 'CS301-2', type: 'سعة', student: 'يزن العلي', number: '2022/10466', phone: '0933 704 119', at: addDays(t0, -6), reason: 'المقرر متطلب لنظم التشغيل ومتبقٍ للتخرج.', status: 'pending' },
  { id: 'r3', section: 'CS310-1', type: 'متطلب', student: 'رهف قدور', number: '2023/11302', at: addDays(t0, -4), reason: 'تسجيل متزامن مع بنى المعطيات.', status: 'pending' },
  { id: 'r4', section: 'CS330-1', type: 'تعارض', student: 'كرم الزين', number: '2022/09871', phone: '0991 356 042', at: addDays(t0, -8), reason: 'تعارض ساعة واحدة مع مقرر معاد.', status: 'approved' },
  { id: 'r5', section: 'MA210-1', type: 'متطلب', student: 'نغم حسن', number: '2024/12950', phone: '0955 810 267', at: addDays(t0, -9), reason: 'معادلة مقرر من جامعة سابقة.', status: 'rejected', note: 'قرار المعادلة لم يصدر بعد.' },
  { id: 'r6', section: 'CS310-1', type: 'متطلب', student: ME.name, number: ME.number, phone: '0944 218 573', at: addDays(t0, -10), reason: 'أرغب بأخذه بالتوازي مع بنى المعطيات.', status: 'rejected', note: 'يلزم إنجاز بنى المعطيات أولاً.' },
];
interface Payment {
  id: string;
  amount: number;
  at: string;
  method: 'نقداً' | 'حوالة';
}
const seedRegistered = ['CS305-1', 'CS320-1', 'MA210-1', 'HU110-1'];
const seedPayment: Payment = { id: 'p0', amount: 10_000, at: addDays(t0, -20), method: 'حوالة' };

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csv = (rows: (string | number)[][]) => '\ufeff' + rows.map((r) => r.map((c) => `"${String(c).replace(/^([=+@-])/, "'$1").replace(/"/g, '""')}"`).join(',')).join('\r\n');

const pages = ['home', 'register', 'schedule', 'grades', 'fees', 'registrar', 'course'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = {
  home: 'لوحتي',
  register: 'تسجيل المقررات',
  schedule: 'جدولي الأسبوعي',
  grades: 'السجل الأكاديمي',
  fees: 'الرسوم والمدفوعات',
  registrar: 'لوحة شؤون الطلاب',
  course: 'دليل المقررات',
};

export default function Jamiaty() {
  const { page, param, go, href } = useRoute('jamiaty', pages, 'home');
  const [role, setRole] = usePersisted<'student' | 'staff'>('jamiaty:role', 'student');
  const [registered, setRegistered] = usePersisted<string[]>('jamiaty:registered-v2', seedRegistered);
  const [requests, setRequests] = usePersisted<Request[]>('jamiaty:requests-v2', seedRequests);
  const [payments, setPayments] = usePersisted<Payment[]>('jamiaty:payments-v2', [seedPayment]);
  const [own, setOwn] = usePersisted<OwnGrades>('jamiaty:own-grades', { on: false, rows: [] });
  // the student's own record replaces the university transcript once they start blank
  const record = own.on ? own.rows : transcript;
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [paying, setPaying] = useState(false);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  const [query, setQuery] = useState('');
  const [override, setOverride] = useState<string | null>(null);
  const [toast, show] = useToast();
  useTitle(`${page === 'course' && param ? courses.find((c) => c.code === param)?.name ?? pageTitle.course : pageTitle[page]} | بوابة ${UNI}`);

  useStartBlank(() => {
    setOwn((o) => ({ ...o, on: true }));
    setRegistered((list) => list.filter((id) => !seedRegistered.includes(id)));
    setRequests((list) => list.filter((r) => !seedRequests.some((s) => s.id === r.id)));
    setPayments((list) => list.filter((p) => p.id !== seedPayment.id));
    setUndo(null);
  });

  const done = new Set(record.filter(passed).map((c) => c.code));
  const regSections = registered.map(sectionById);
  const credits = regSections.reduce((a, x) => a + x.course.credits, 0);
  const isReg = (id: string) => registered.includes(id);
  const seats = (sec: Section) => sec.enrolled + (isReg(sec.id) ? 1 : 0) + requests.filter((r) => r.section === sec.id && r.status === 'approved' && r.number !== ME.number).length;

  function check(sec: Section & { course: Course }): string | null {
    if (done.has(sec.course.code)) return 'منجز سابقاً';
    const missing = sec.course.prereq.filter((p) => !done.has(p));
    if (missing.length) return `ينقص متطلب ${missing.join('، ')}`;
    const other = regSections.find((x) => x.course.code === sec.course.code);
    if (other) return `مسجّل في الشعبة ${secNo(other.id)}`;
    if (credits + sec.course.credits > MAX_CREDITS) return `يتجاوز ${MAX_CREDITS} ساعة`;
    const clash = regSections.find((x) => overlaps(x, sec));
    if (clash) return `تعارض مع ${clash.course.name}، ${days[sec.days.find((d) => clash.days.includes(d))!]} ${Math.max(sec.start, clash.start)}:00`;
    if (seats(sec) >= sec.capacity) return 'الشعبة ممتلئة';
    return null;
  }

  const register = (id: string) => {
    const sec = sectionById(id);
    const reason = check(sec);
    if (reason) return show(reason, 'err');
    setRegistered((r) => [...r, id]);
    show(`تم تسجيل ${sec.course.name}، الشعبة ${secNo(id)}`);
  };
  const drop = (id: string) => {
    setRegistered((r) => r.filter((x) => x !== id));
    setUndo({ text: `حُذف ${sectionById(id).course.name}`, run: () => setRegistered((r) => (r.some((x) => sectionById(x).course.code === sectionById(id).course.code) ? r : [...r, id])) });
  };

  const pending = requests.filter((r) => r.status === 'pending');
  const oldest = pending.reduce((a, r) => Math.max(a, Math.round((Date.parse(t0) - Date.parse(r.at)) / 86_400_000)), 0);
  const decide = (id: string, status: 'approved' | 'rejected', note?: string) => {
    const req = requests.find((r) => r.id === id)!;
    const sec = sectionById(req.section);
    const exception = status === 'approved' && seats(sec) >= sec.capacity;
    if (status === 'approved' && req.number === ME.number && !isReg(sec.id)) {
      const same = regSections.find((x) => x.course.code === sec.course.code);
      const clash = same ?? regSections.find((x) => overlaps(x, sec));
      if (clash) return show(`تعذرت الموافقة: تعارض مع ${clash.course.name}. يلزم حذف وإضافة أولاً`, 'err');
      if (credits + sec.course.credits > MAX_CREDITS) return show(`تعذرت الموافقة: يتجاوز ${MAX_CREDITS} ساعة`, 'err');
      setRegistered((r) => [...r, sec.id]);
    }
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, status, note, exception } : r)));
    show(status === 'approved' ? (exception ? 'قُبل الطلب استثناءً فوق السعة' : 'قُبل الطلب') : 'رُفض الطلب، ويظهر السبب في «طلباتي»');
  };

  const hasLab = regSections.some((x) => x.room.startsWith('مخبر'));
  const fees = credits ? BASE_FEE + credits * CREDIT_FEE + (hasLab ? LAB_FEE : 0) - SIBLING_DISCOUNT : 0;
  const paid = payments.reduce((a, p) => a + p.amount, 0);
  const installment = Math.ceil((fees / INSTALLMENTS) * 100) / 100;
  const due = Math.max(0, fees - paid);
  const creditBalance = Math.max(0, paid - fees);
  const overdue = Math.max(0, Math.min(installment, fees) - paid);
  const nextNo = installment ? Math.min(INSTALLMENTS, Math.floor((paid + 0.05) / installment) + 1) : 1;
  const nextAmount = Math.round(Math.min(due, installment * nextNo - paid) * 100) / 100;
  const { gpa, earned } = totals(record);
  const nav: { id: Page; label: string; count?: number; staff?: boolean }[] = [
    { id: 'home', label: 'لوحتي' },
    { id: 'register', label: 'التسجيل' },
    { id: 'schedule', label: 'الجدول', count: registered.length },
    { id: 'grades', label: 'العلامات' },
    { id: 'fees', label: 'الرسوم', count: due > 0 ? 1 : 0 },
    { id: 'course', label: 'دليل المقررات' },
    { id: 'registrar', label: 'شؤون الطلاب', count: pending.length, staff: true },
  ];
  const L = ({ to, param: p, children, className }: { to: Page; param?: string; children: ReactNode; className?: string }) => (
    <Link to={href(to, p)} go={() => go(to, p)} className={className} current={page === to && (!p || p === param)}>
      {children}
    </Link>
  );
  const courseLink = (c: Course) => (
    <L to="course" param={c.code} className={j.courseLink}>
      {c.name}
    </L>
  );

  const student = (
    <>
      <b>{ME.name}</b>
      <span>
        الرقم الجامعي <span className={j.num}>{ME.number}</span>
      </span>
      <span>هندسة معلوماتية، السنة الرابعة</span>
    </>
  );
  const staff = (
    <>
      <b>سامي الدبس</b>
      <span>دائرة شؤون الطلاب</span>
    </>
  );
  const balanceText = creditBalance ? `رصيد لصالحك ${money(creditBalance)} ل.س` : due ? `الذمة المالية ${money(due)} ل.س` : 'لا ذمة مالية';
  const lastPaid = payments.reduce((a, p) => (p.at > a ? p.at : a), '');
  const weekday = new Date().getDay();
  const when = (x: Section) => (x.days.includes(weekday) ? 'اليوم' : x.days.includes((weekday + 1) % 7) ? 'غداً' : '');

  const only = page === 'register' ? courses.find((c) => c.code === param) : undefined;
  const shown = allSections.filter((x) => (!only || x.course.code === only.code) && (!onlyOpen || isReg(x.id) || !check(x))).filter((x) => !query || x.course.name.includes(query) || x.course.code.toLowerCase().includes(query.toLowerCase()) || x.instructor.includes(query));
  const mineReqs = requests.filter((r) => r.number === ME.number);
  const listed = requests.filter((r) => filter === 'all' || r.status === filter);

  return (
    <div className={j.theme}>
      <header className={j.bar}>
        <div className={j.barIn}>
          <div className={j.brand}>
            <Crest />
            <div>
              <b>{UNI}</b>
              <span>{TERM}</span>
            </div>
          </div>
          <nav className={j.nav} aria-label="القائمة الرئيسية">
            {nav
              .filter((n) => (role === 'staff' ? n.staff || n.id === 'course' : !n.staff))
              .map((n) => (
                <L key={n.id} to={n.id}>
                  {n.label}
                  {!!n.count && <span className={j.count}>({n.count})</span>}
                </L>
              ))}
          </nav>
          <div className={j.role} role="group" aria-label="عرض بصفة">
            <button aria-pressed={role === 'student'} onClick={() => (setRole('student'), page === 'registrar' && go('home'))}>
              طالب
            </button>
            <button aria-pressed={role === 'staff'} onClick={() => (setRole('staff'), go('registrar'))}>
              موظف
            </button>
          </div>
        </div>
      </header>

      <main className={j.page} key={page + param}>
        {page === 'home' && (
          <div className={j.doc}>
            <Sheet
              title="بطاقة الطالب الفصلية"
              who={student}
              foot={
                <p className={j.totals}>
                  <span>
                    الساعات المسجلة <b className={j.num}>{credits}</b>، المنجزة <b className={j.num}>{earned}</b> من 150
                  </span>
                  <span>
                    المعدل التراكمي <b className={j.num}>{gpa.toFixed(2)}</b> من 4.00
                  </span>
                  <span>
                    {balanceText}
                    {overdue > 0 && <em className={j.tag} data-t="bad">{`، منها ${money(overdue)} ل.س متأخر ${LATE_DAYS} يوماً`}</em>}
                  </span>
                </p>
              }
            >
              <h2>مقرراتي هذا الفصل</h2>
              {regSections.length === 0 ? (
                <p className={j.empty}>
                  لا مقررات مسجلة. <L to="register">افتح استمارة التسجيل</L>
                </p>
              ) : (
                <div className={j.scroll}>
                  <table className={j.table}>
                    <thead>
                      <tr>
                        <th>المقرر</th>
                        <th>الشعبة</th>
                        <th>المدرّس</th>
                        <th>القاعة</th>
                        <th>الموعد</th>
                      </tr>
                    </thead>
                    <tbody>
                      {regSections.map((x) => (
                        <tr key={x.id}>
                          <td>{courseLink(x.course)}</td>
                          <td className={j.num}>{secNo(x.id)}</td>
                          <td className={j.wrap}>{x.instructor}</td>
                          <td>{x.room}</td>
                          <td>
                            {timeLabel(x)}
                            {when(x) && <em className={j.when}>{when(x)}</em>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Sheet>
            <aside className={j.column}>
              <section>
                <h2>مواعيد</h2>
                <ul className={j.list}>
                  {deadlines.map((d) => (
                    <li key={d.title}>
                      <span>{d.title}</span>
                      <small>{shortDate(d.at)}</small>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h2>إعلانات</h2>
                <ul className={j.list}>
                  {news.map((n) => (
                    <li key={n.title}>
                      <span>{n.title}</span>
                      <small>{shortDate(n.at)}</small>
                    </li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>
        )}

        {page === 'register' && (
          <Sheet
            wide
            title="استمارة تسجيل المقررات"
            who={student}
            foot={
              <p className={j.totals}>
                <span>
                  المسجّل <b className={j.num}>{credits}</b> من <span className={j.num}>{MAX_CREDITS}</span> ساعة
                </span>
                <span>الحذف والإضافة حتى {shortDate(REG_END)}</span>
              </p>
            }
          >
            <div className={j.tools}>
              <input className={j.input} aria-label="بحث في الشعب" placeholder="اسم المقرر أو الرمز أو المدرّس" value={query} onChange={(e) => setQuery(e.target.value)} />
              <label className={j.check}>
                <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} /> المتاح فقط
              </label>
              {only && (
                <L to="register" className={j.btn}>
                  كل المقررات
                </L>
              )}
            </div>
            <h2>{only ? `شعب ${only.name}` : 'الشعب المطروحة'}</h2>
            {shown.length === 0 ? (
              <div className={j.empty}>
                <p>لا شعبة تطابق البحث</p>
                <button
                  className={j.btn}
                  onClick={() => {
                    setQuery('');
                    setOnlyOpen(false);
                  }}
                >
                  امسح البحث
                </button>
              </div>
            ) : (
              <div className={j.scroll}>
                <table className={j.table}>
                  <thead>
                    <tr>
                      <th>المقرر</th>
                      <th>الشعبة</th>
                      <th>المدرّس والقاعة</th>
                      <th>الموعد</th>
                      <th>المقاعد</th>
                      <th>الحالة</th>
                      <th aria-label="إجراء" />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((sec) => {
                      const mine = isReg(sec.id);
                      const reason = mine ? null : check(sec);
                      const asked = requests.find((r) => r.section === sec.id && r.status === 'pending' && r.number === ME.number);
                      return (
                        <tr key={sec.id} data-mine={mine || undefined}>
                          <td>
                            {courseLink(sec.course)}
                            <small>
                              <span className={j.num}>{sec.course.code}</span>، {hoursText(sec.course.credits)}
                            </small>
                          </td>
                          <td className={j.num}>{secNo(sec.id)}</td>
                          <td className={j.wrap}>
                            {sec.instructor}
                            <small>{sec.room}</small>
                          </td>
                          <td>{timeLabel(sec)}</td>
                          <td>
                            <span className={j.num}>{seats(sec)}</span> من <span className={j.num}>{sec.capacity}</span>
                          </td>
                          <td className={j.wrap}>
                            <em className={j.tag} data-t={mine ? 'ok' : asked ? 'warn' : reason ? 'bad' : 'info'}>
                              {mine ? 'مسجّل' : asked ? 'بانتظار شؤون الطلاب' : (reason ?? 'متاح')}
                            </em>
                          </td>
                          <td>
                            {mine ? (
                              <button className={j.danger} onClick={() => drop(sec.id)}>
                                احذف
                              </button>
                            ) : reason === 'الشعبة ممتلئة' && !asked ? (
                              <button className={j.btn} onClick={() => setOverride(sec.id)}>
                                اطلب استثناء
                              </button>
                            ) : (
                              <button className={j.primary} disabled={!!reason || !!asked} onClick={() => register(sec.id)}>
                                سجّل
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <h2>طلباتي</h2>
            {mineReqs.length === 0 ? (
              <p className={j.muted}>لا طلبات.</p>
            ) : (
              <ul className={j.list}>
                {mineReqs.map((r) => (
                  <li key={r.id} className={j.request}>
                    <div>
                      {sectionById(r.section).course.name}، الشعبة {secNo(r.section)} ({r.type})
                      <small>
                        {shortDate(r.at)}
                        {r.note && `، سبب الرفض: ${r.note}`}
                      </small>
                    </div>
                    {r.status === 'pending' ? (
                      <em className={j.tag} data-t="warn">
                        {statusText.pending}
                      </em>
                    ) : (
                      <Stamp tone={statusTone[r.status]} text={r.status === 'approved' ? 'مقبول' : 'مرفوض'} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        )}

        {page === 'schedule' && (
          <div className={j.doc}>
            <Sheet title="البرنامج الأسبوعي" who={student} foot={<p className={j.totals}>{`${coursesText(registered.length)}، ${hoursText(credits)} معتمدة`}</p>}>
              {registered.length === 0 ? (
                <p className={j.empty}>
                  لا مقررات مسجلة. <L to="register">افتح استمارة التسجيل</L>
                </p>
              ) : (
                <div className={j.scroll}>
                  <div className={j.week} style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))`, gridTemplateRows: `36px repeat(${hours.length}, 56px)` }}>
                    {days.map((d, i) => (
                      <div key={d} className={j.day} style={{ gridColumn: i + 2, gridRow: 1 }}>
                        {d}
                      </div>
                    ))}
                    {hours.map((h, i) => (
                      <div key={h} className={j.hour} style={{ gridColumn: 1, gridRow: i + 2 }}>
                        <span className={j.num}>{h}:00</span>
                      </div>
                    ))}
                    {hours.map((_, r) => days.map((__, c) => <div key={`${r}-${c}`} className={j.slot} style={{ gridColumn: c + 2, gridRow: r + 2 }} />))}
                    {regSections.flatMap((sec) =>
                      sec.days.map((d) => (
                        <div key={`${sec.id}-${d}`} className={j.lecture} style={{ gridColumn: d + 2, gridRow: `${sec.start - hours[0] + 2} / ${sec.end - hours[0] + 2}` }}>
                          <b>{sec.course.name}</b>
                          <span>{sec.room}</span>
                        </div>
                      )),
                    )}
                  </div>
                </div>
              )}
            </Sheet>
            <aside className={j.column}>
              <button className={j.primary} disabled={!registered.length} onClick={() => window.print()}>
                اطبع البرنامج
              </button>
              <button
                className={j.btn}
                disabled={!registered.length}
                onClick={() => {
                  const until = FINALS.replace(/-/g, '');
                  const events = regSections.flatMap((x) =>
                    x.days.map((d) => {
                      const day = addDays(t0, (d - new Date(t0).getDay() + 7) % 7).replace(/-/g, '');
                      const at = (h: number) => `${day}T${String(h).padStart(2, '0')}0000`;
                      return ['BEGIN:VEVENT', `UID:${x.id}-${d}@jamiaty`, `DTSTAMP:${t0.replace(/-/g, '')}T000000Z`, `DTSTART:${at(x.start)}`, `DTEND:${at(x.end)}`, `RRULE:FREQ=WEEKLY;UNTIL=${until}T235959`, `SUMMARY:${x.course.name}`, `LOCATION:${x.room}`, 'END:VEVENT'].join('\r\n');
                    }),
                  );
                  download('jamiaty-schedule.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//jamiaty//AR', ...events, 'END:VCALENDAR'].join('\r\n'), 'text/calendar');
                }}
              >
                أضف للتقويم
              </button>
              <button
                className={j.btn}
                disabled={!registered.length}
                onClick={() => {
                  const text = days
                    .map((d, i) => {
                      const list = regSections.filter((x) => x.days.includes(i)).sort((a, b) => a.start - b.start);
                      return list.length ? `*${d}*\n${list.map((x) => `${x.start}:00-${x.end}:00 ${x.course.name}، ${x.room}`).join('\n')}` : '';
                    })
                    .filter(Boolean)
                    .join('\n\n');
                  (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(
                    () => show('نُسخ الجدول'),
                    () => show('تعذر النسخ: المتصفح منع الوصول إلى الحافظة', 'err'),
                  );
                }}
              >
                انسخ الجدول
              </button>
            </aside>
          </div>
        )}

        {page === 'grades' && <Grades student={student} own={own} setOwn={setOwn} show={show} setUndo={setUndo} />}

        {page === 'fees' && (
          <div className={j.doc}>
            <Sheet title="كشف الرسوم الفصلية" who={student} foot={due === 0 && fees > 0 && <Signed tone="ok" text="مسدّد" sub={lastPaid ? shortDate(lastPaid) : undefined} />}>
              <div className={j.scroll}>
                <table className={`${j.table} ${j.money}`}>
                  <thead>
                    <tr>
                      <th>البند</th>
                      <th>المبلغ (ل.س)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ['رسم التسجيل', credits ? BASE_FEE : 0],
                        [`${hoursText(credits)} × ${money(CREDIT_FEE)}`, credits * CREDIT_FEE],
                        ['رسم مخبر', hasLab ? LAB_FEE : 0],
                        ['حسم إخوة', credits ? -SIBLING_DISCOUNT : 0],
                      ] as [string, number][]
                    ).map(([label, value]) => (
                      <tr key={label}>
                        <td>{label}</td>
                        <td className={j.num}>{money(value)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>الإجمالي</td>
                      <td className={j.num}>{money(fees)}</td>
                    </tr>
                    <tr>
                      <td>المدفوع</td>
                      <td className={j.num}>{money(paid)}</td>
                    </tr>
                    <tr>
                      <td>{creditBalance ? 'رصيد لصالحك' : 'المتبقي'}</td>
                      <td className={j.num}>{money(creditBalance || due)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <h2>إيصالات الدفع</h2>
              {payments.length === 0 ? (
                <p className={j.muted}>لا إيصالات بعد.</p>
              ) : (
                <div className={j.scroll}>
                  <table className={j.table}>
                    <thead>
                      <tr>
                        <th>رقم الإيصال</th>
                        <th>التاريخ</th>
                        <th>المبلغ</th>
                        <th>الطريقة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p, i) => (
                        <tr key={p.id}>
                          <td className={j.num}>ق-{p.at.slice(2, 4)}/{String(4183 + i * 37).padStart(6, '0')}</td>
                          <td>{shortDate(p.at)}</td>
                          <td>
                            <span className={j.num}>{money(p.amount)}</span> ل.س
                          </td>
                          <td>{p.method}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Sheet>
            <aside className={j.column}>
              <p>
                الرسوم على ثلاثة أقساط، قيمة القسط <span className={j.num}>{money(installment)}</span> ل.س.
              </p>
              {overdue > 0 && (
                <p className={j.tag} data-t="bad">
                  متأخر {LATE_DAYS} يوماً: <span className={j.num}>{money(overdue)}</span> ل.س
                </p>
              )}
              <button className={j.primary} disabled={due === 0} onClick={() => setPaying(true)}>
                {due === 0 ? (fees ? 'الرسوم مسددة' : 'سجّل مقررات أولاً') : `ادفع القسط ${nextNo} من ${INSTALLMENTS}`}
              </button>
              {due > 0 && (
                <p className={j.muted}>
                  المبلغ <span className={j.num}>{money(nextAmount)}</span> ل.س
                </p>
              )}
            </aside>
          </div>
        )}

        {page === 'course' && (() => {
          const c = courses.find((x) => x.code === param);
          if (!c)
            return (
              <Sheet title="دليل المقررات" who={role === 'staff' ? staff : student}>
                <ul className={j.catalogue}>
                  {courses.map((x) => (
                    <li key={x.code}>
                      <h2>
                        {courseLink(x)} <span className={j.num}>{x.code}</span>
                      </h2>
                      <p>{x.about}</p>
                      <small>
                        {x.dept}، {hoursText(x.credits)}، {arCount(x.sections.length, 'شعبة واحدة', 'شعبتان', 'شعب', 'شعبة')}
                      </small>
                    </li>
                  ))}
                </ul>
              </Sheet>
            );
          return (
            <div className={j.doc}>
              <Sheet
                title={c.name}
                who={
                  <>
                    <b className={j.num}>{c.code}</b>
                    <span>{c.dept}</span>
                    <span>{hoursText(c.credits)} معتمدة</span>
                  </>
                }
              >
                <p className={j.about}>{c.about}</p>
                <h2>المتطلبات السابقة</h2>
                {c.prereq.length === 0 ? (
                  <p className={j.muted}>لا متطلبات.</p>
                ) : (
                  <ul className={j.list}>
                    {c.prereq.map((p) => (
                      <li key={p} className={j.prereq}>
                        <span className={j.num}>{p}</span>
                        <em className={j.tag} data-t={done.has(p) ? 'ok' : 'bad'}>
                          {done.has(p) ? 'منجز' : 'غير منجز'}
                        </em>
                      </li>
                    ))}
                  </ul>
                )}
                <h2>الشعب</h2>
                <div className={j.scroll}>
                  <table className={j.table}>
                    <thead>
                      <tr>
                        <th>الشعبة</th>
                        <th>المدرّس</th>
                        <th>القاعة</th>
                        <th>الموعد</th>
                        <th>الإشغال</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.sections.map((x) => (
                        <tr key={x.id} data-full={seats(x) >= x.capacity || undefined}>
                          <td className={j.num}>{secNo(x.id)}</td>
                          <td className={j.wrap}>{x.instructor}</td>
                          <td>{x.room}</td>
                          <td>{timeLabel(x)}</td>
                          <td>
                            <span className={j.num}>{seats(x)}</span> من <span className={j.num}>{x.capacity}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Sheet>
              <aside className={j.column}>
                <nav className={j.crumbs} aria-label="مسار الصفحة">
                  <L to="course">دليل المقررات</L> / <span className={j.num}>{c.code}</span>
                </nav>
                {role === 'student' && (
                  <L to="register" param={c.code} className={j.primary}>
                    سجّل في المقرر
                  </L>
                )}
              </aside>
            </div>
          );
        })()}

        {page === 'registrar' && (
          <div className={j.doc}>
            <Sheet title="طلبات الاستثناء وإشغال الشعب" who={staff}>
              <h2>طلبات الطلاب</h2>
              {listed.length === 0 ? (
                <p className={j.empty}>لا طلبات بهذه الحالة.</p>
              ) : (
                <div className={j.scroll}>
                  <table className={`${j.table} ${j.requests}`}>
                    <thead>
                      <tr>
                        <th>الطالب</th>
                        <th>الطلب</th>
                        <th>السبب</th>
                        <th>القرار</th>
                      </tr>
                    </thead>
                    <tbody>
                      {listed.map((r) => {
                        const sec = sectionById(r.section);
                        return (
                          <tr key={r.id}>
                            <td>
                              {r.student}
                              <small>
                                <span className={j.num}>{r.number}</span>
                              </small>
                              <small>{r.phone ? <span className={j.num}>{r.phone}</span> : 'لا يوجد هاتف'}</small>
                            </td>
                            <td>
                              {courseLink(sec.course)}
                              <small>
                                الشعبة {secNo(sec.id)}، {r.type}، {shortDate(r.at)}
                              </small>
                            </td>
                            <td className={j.wrap}>
                              {r.reason}
                              {r.note && <small>سبب الرفض: {r.note}</small>}
                            </td>
                            <td>
                              {r.status === 'pending' ? (
                                <div className={j.row}>
                                  <button className={j.primary} onClick={() => decide(r.id, 'approved')}>
                                    {seats(sec) >= sec.capacity ? 'اقبل استثناءً' : 'اقبل'}
                                  </button>
                                  <button className={j.danger} onClick={() => setRejecting(r.id)}>
                                    ارفض
                                  </button>
                                </div>
                              ) : (
                                <em className={j.tag} data-t={statusTone[r.status]}>
                                  {statusText[r.status]}
                                  {r.exception && ' استثناءً'}
                                </em>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <h2>إشغال الشعب</h2>
              <div className={j.scroll}>
                <table className={j.table}>
                  <thead>
                    <tr>
                      <th>المقرر</th>
                      <th>الشعبة</th>
                      <th>المدرّس</th>
                      <th>الإشغال</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allSections.map((x) => (
                      <tr key={x.id} data-full={seats(x) >= x.capacity || undefined}>
                        <td>{courseLink(x.course)}</td>
                        <td className={j.num}>{secNo(x.id)}</td>
                        <td className={j.wrap}>{x.instructor}</td>
                        <td>
                          <span className={j.num}>{seats(x)}</span> من <span className={j.num}>{x.capacity}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Sheet>
            <aside className={j.column}>
              <p>{pending.length ? `${arCount(pending.length, 'طلب واحد معلق', 'طلبان معلقان', 'طلبات معلقة', 'طلباً معلقاً')}، أقدمها منذ ${arCount(oldest, 'يوم', 'يومين', 'أيام', 'يوماً')}.` : 'لا طلبات معلقة.'}</p>
              <div className={j.filters} role="group" aria-label="تصفية الطلبات">
                {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
                  <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                    {f === 'all' ? 'الكل' : statusText[f]}
                  </button>
                ))}
              </div>
              <button
                className={j.btn}
                onClick={() =>
                  download(
                    'requests.csv',
                    csv([['الطالب', 'الرقم الجامعي', 'الهاتف', 'التاريخ', 'النوع', 'المقرر', 'الشعبة', 'الحالة', 'ملاحظة'], ...requests.map((r) => [r.student, r.number, r.phone ?? '', r.at, r.type, sectionById(r.section).course.code, secNo(r.section), statusText[r.status], r.exception ? 'استثناء' : r.note ?? ''])]),
                    'text/csv;charset=utf-8',
                  )
                }
              >
                تصدير CSV للطلبات
              </button>
              <button
                className={j.btn}
                onClick={() => download('sections.csv', csv([['الرمز', 'المقرر', 'الشعبة', 'المسجلون', 'السعة'], ...allSections.map((x) => [x.course.code, x.course.name, secNo(x.id), seats(x), x.capacity])]), 'text/csv;charset=utf-8')}
              >
                تصدير CSV للإشغال
              </button>
            </aside>
          </div>
        )}
      </main>

      {override && (
        <OverrideDialog
          section={sectionById(override).course.name}
          onClose={() => setOverride(null)}
          onSend={(reason, type) => {
            setRequests((rs) => [...rs, { id: uid(), section: override, type, reason, student: ME.name, number: ME.number, at: t0, status: 'pending' }]);
            setOverride(null);
            show('أُرسل الطلب إلى شؤون الطلاب');
          }}
        />
      )}
      {paying && (
        <Dialog title="تأكيد الدفع" onClose={() => setPaying(false)}>
          <p>
            القسط {nextNo}: <span className={j.num}>{money(nextAmount)}</span> ل.س
          </p>
          <div className={j.row}>
            {(['نقداً', 'حوالة'] as const).map((method) => (
              <button
                key={method}
                className={j.primary}
                onClick={() => {
                  setPayments((p) => [...p, { id: uid(), amount: nextAmount, at: t0, method }]);
                  setPaying(false);
                  show(`صدر إيصال بمبلغ ${money(nextAmount)} ل.س`);
                }}
              >
                {method === 'حوالة' ? 'ادفع بحوالة' : 'ادفع نقداً'}
              </button>
            ))}
            <button className={j.btn} onClick={() => setPaying(false)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
      {rejecting && (
        <RejectDialog
          onClose={() => setRejecting(null)}
          onSend={(note) => {
            decide(rejecting, 'rejected', note);
            setRejecting(null);
          }}
        />
      )}
      {undo && (
        <div className={j.undo} role="status">
          <span>{undo.text}</span>
          <button
            onClick={() => {
              undo.run();
              setUndo(null);
            }}
          >
            تراجع
          </button>
          <button aria-label="إغلاق" onClick={() => setUndo(null)}>
            <Icon name="x" size={16} />
          </button>
        </div>
      )}
      <div className={j.toastHost} data-tone={toast?.tone}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}

/** Modal dialog: Escape or a click outside closes it, focus stays inside and returns on close */
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
      } else if (ref.current) {
        trapTab(e, ref.current);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, []);
  return (
    <div className={j.scrim} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={j.dialog} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** A paper form: university letterhead, body, and totals or signature at the foot */
function Sheet({ title, who, children, foot, wide }: { title: string; who: ReactNode; children: ReactNode; foot?: ReactNode; wide?: boolean }) {
  return (
    <article className={wide ? `${j.sheet} ${j.wide}` : j.sheet}>
      <header className={j.letterhead}>
        <div className={j.issuer}>
          <Crest />
          <div>
            <b>{UNI}</b>
            <span>{TERM}</span>
          </div>
        </div>
        <div className={j.holder}>{who}</div>
        <h1>{title}</h1>
      </header>
      {children}
      {foot && <footer className={j.foot}>{foot}</footer>}
    </article>
  );
}

/** Registrar's stamp: only rendered when there is a state to report */
function Stamp({ tone, text, sub }: { tone: 'ok' | 'bad' | 'warn'; text: string; sub?: string }) {
  return (
    <span className={j.stamp} data-t={tone}>
      <b>{text}</b>
      {sub && <small>{sub}</small>}
    </span>
  );
}

function Signed(props: { tone: 'ok' | 'bad' | 'warn'; text: string; sub?: string }) {
  return (
    <div className={j.signed}>
      <span className={j.signature}>أمين السجل</span>
      <Stamp {...props} />
    </div>
  );
}

function Crest() {
  return (
    <svg className={j.crest} viewBox="0 0 50 56" aria-hidden="true">
      <path d="M25 2 47 9v18c0 14-9 23-22 27C12 50 3 41 3 27V9z" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M25 13 l3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L25 29.5l-6.5 3.4 1.3-7.2-5.3-5.1 7.3-1z" fill="currentColor" />
      <path d="M13 40h24M15 44h20" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function RejectDialog({ onClose, onSend }: { onClose: () => void; onSend: (note: string) => void }) {
  const [note, setNote] = useState('');
  return (
    <Dialog title="رفض الطلب" onClose={onClose}>
      <form
        className={j.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (note.trim()) onSend(note.trim());
        }}
      >
        <label className={j.field}>
          <span>سبب الرفض (يظهر للطالب)</span>
          <textarea className={j.input} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className={j.row}>
          <button className={j.danger} disabled={!note.trim()}>
            ارفض
          </button>
          <button type="button" className={j.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface OwnGrades {
  on: boolean;
  rows: Grade[];
}

function Grades({ student, own, setOwn, show, setUndo }: { student: ReactNode; own: OwnGrades; setOwn: (update: (o: OwnGrades) => OwnGrades) => void; show: (text: string, tone?: 'ok' | 'err') => void; setUndo: (u: { text: string; run: () => void }) => void }) {
  const [form, setForm] = useState({ term: 'خريف 2026', code: '', name: '', credits: '3', mark: '' });
  const [paste, setPaste] = useState('');
  const [target, setTarget] = useState('3.00');
  const [remaining, setRemaining] = useState('72');
  const list = own.on ? own.rows : transcript;
  const sum = totals(list);

  const parseRow = (cells: string[]): Grade | null => {
    // Arabic-Indic digits are accepted in pasted rows
    const [code, name, credits, mark] = cells.map((c) => c.trim().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace('٫', '.'));
    const h = Number(credits);
    const m = Number(mark);
    if (!code || !name || !mark || !(h > 0 && h <= 12) || !(m >= 0 && m <= 100)) return null;
    return { id: uid(), code, name, credits: h, mark: m, term: form.term.trim() || 'بلا فصل' };
  };
  const add = (rows: Grade[]) => setOwn((o) => ({ ...o, rows: [...o.rows, ...rows] }));
  const remove = (row: Grade) => {
    setOwn((o) => ({ ...o, rows: o.rows.filter((x) => x.id !== row.id) }));
    setUndo({ text: `حُذف ${row.name}`, run: () => add([row]) });
  };

  const rem = Number(remaining);
  const need = rem > 0 && target !== '' ? (Number(target) * (sum.attempted + rem) - sum.pts) / rem : null;
  const minMark = need === null ? null : [...scale].reverse().find(([, , p]) => p >= need);
  const field = (key: keyof typeof form, label: string, type = 'text') => (
    <label className={j.field}>
      <span>{label}</span>
      <input className={j.input} type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <div className={j.doc}>
      <Sheet
        title={own.on ? 'سجلي الشخصي' : 'كشف علامات'}
        who={
          own.on ? (
            <>
              <b>سجل تدخله بنفسك</b>
              <span>يُحفظ في هذا المتصفح</span>
            </>
          ) : (
            student
          )
        }
        foot={
          <>
            <p className={j.totals}>
              <span>
                المعدل التراكمي <b className={j.num}>{sum.gpa.toFixed(2)}</b> من 4.00
                {sum.attempted > 0 && sum.gpa < 2 && (
                  <em className={j.tag} data-t="bad">
                    ، إنذار أكاديمي
                  </em>
                )}
              </span>
              <span>
                الساعات المنجزة <b className={j.num}>{sum.earned}</b> من 150
              </span>
            </p>
            {!own.on && (
              <>
                <p className={j.muted}>كشف غير رسمي. النسخة المصدقة من دائرة الامتحانات.</p>
                <Signed tone="warn" text="غير مصدّق" />
              </>
            )}
          </>
        }
      >
        {own.on && (
          <div className={j.entry}>
            <form
              className={j.addRow}
              onSubmit={(e) => {
                e.preventDefault();
                const row = parseRow([form.code, form.name, form.credits, form.mark]);
                if (!row) return show('بيانات ناقصة: الرمز والاسم، ساعات 1 إلى 12، علامة 0 إلى 100', 'err');
                add([row]);
                setForm({ ...form, code: '', name: '', mark: '' });
              }}
            >
              {field('term', 'الفصل')}
              {field('code', 'الرمز')}
              {field('name', 'المقرر')}
              {field('credits', 'الساعات', 'number')}
              {field('mark', 'العلامة من 100', 'number')}
              <button className={j.primary}>أضف</button>
            </form>
            <label className={j.field}>
              <span>أو الصق أسطراً: رمز، اسم، ساعات، علامة</span>
              <textarea className={j.input} rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="CS101، مدخل إلى البرمجة، 3، 87" />
            </label>
            <button
              className={j.btn}
              disabled={!paste.trim()}
              onClick={() => {
                const lines = paste.split('\n').filter((l) => l.trim());
                const rows = lines.map((l) => parseRow(l.split(/[،,\t]/)));
                const bad = lines.filter((_, i) => !rows[i]);
                add(rows.filter((r): r is Grade => !!r));
                setPaste(bad.join('\n'));
                if (bad.length) show(`تعذرت قراءة ${arCount(bad.length, 'سطر واحد', 'سطرين', 'أسطر', 'سطراً')}: المطلوب أربعة حقول تفصلها فاصلة`, 'err');
              }}
            >
              أضف الأسطر
            </button>
          </div>
        )}
        {!list.length ? (
          <p className={j.empty}>أضف أول مقرر</p>
        ) : (
          <div className={j.scroll}>
            <table className={j.table}>
              <thead>
                <tr>
                  <th>الرمز</th>
                  <th>المقرر</th>
                  <th>الساعات</th>
                  <th>العلامة</th>
                  <th>التقدير</th>
                  {own.on && <th aria-label="إجراء" />}
                </tr>
              </thead>
              {[...new Set(list.map((c) => c.term))].map((term) => {
                const rows = list.filter((c) => c.term === term);
                return (
                  <tbody key={term}>
                    <tr className={j.term}>
                      <th colSpan={own.on ? 6 : 5} scope="rowgroup">
                        {term}
                        <span>
                          المعدل الفصلي <span className={j.num}>{totals(rows).gpa.toFixed(2)}</span>
                        </span>
                      </th>
                    </tr>
                    {rows.map((c) => (
                      <tr key={c.id}>
                        <td className={j.num}>{c.code}</td>
                        <td className={j.wrap}>{c.name}</td>
                        <td className={j.num}>{c.credits}</td>
                        <td className={j.num}>{c.mark ?? ''}</td>
                        <td>
                          {c.mark === null ? (
                            'منسحب'
                          ) : (
                            <em className={j.tag} data-t={c.mark < 50 ? 'bad' : undefined}>
                              {gradeOf(c.mark)[1]}
                            </em>
                          )}
                        </td>
                        {own.on && (
                          <td>
                            <button className={j.danger} onClick={() => remove(c)}>
                              احذف
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        )}
      </Sheet>
      <aside className={j.column}>
        <section className={j.stack}>
          <h2>كم أحتاج</h2>
          <label className={j.field}>
            <span>المعدل المستهدف</span>
            <input className={j.input} type="number" min="0" max="4" step="0.05" value={target} onChange={(e) => setTarget(e.target.value)} />
          </label>
          <label className={j.field}>
            <span>الساعات المتبقية</span>
            <input className={j.input} type="number" min="1" value={remaining} onChange={(e) => setRemaining(e.target.value)} />
          </label>
          <p role="status">
            {need === null
              ? 'أدخل المعدل المستهدف وعدد الساعات المتبقية.'
              : need > 4
                ? `غير ممكن: يلزم متوسط ${need.toFixed(2)} من 4.00. خفّض المستهدف أو زد الساعات.`
                : need <= 0
                  ? 'المعدل المستهدف محقق.'
                  : `المتوسط المطلوب ${need.toFixed(2)} من 4.00 (علامة ${minMark?.[0] ?? 50} تقريباً).`}
          </p>
        </section>
      </aside>
    </div>
  );
}

function OverrideDialog({ section, onClose, onSend }: { section: string; onClose: () => void; onSend: (reason: string, type: Kind) => void }) {
  const [reason, setReason] = useState('');
  const [type, setType] = useState<Kind>('سعة');
  return (
    <Dialog title={`طلب استثناء (${section})`} onClose={onClose}>
      <form
        className={j.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim().length >= 8) onSend(reason.trim(), type);
        }}
      >
        <label className={j.field}>
          <span>نوع الطلب</span>
          <select className={j.input} value={type} onChange={(e) => setType(e.target.value as Kind)}>
            <option>سعة</option>
            <option>تعارض</option>
            <option>متطلب</option>
          </select>
        </label>
        <label className={j.field}>
          <span>سبب الطلب (8 أحرف على الأقل)</span>
          <textarea className={j.input} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثلاً: المقرر متطلب للتخرج هذا الفصل" />
        </label>
        <div className={j.row}>
          <button className={j.primary} disabled={reason.trim().length < 8}>
            أرسل
          </button>
          <button type="button" className={j.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}
