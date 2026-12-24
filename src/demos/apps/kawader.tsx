import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { trapTab } from '../../lib/focusTrap';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, monthName, shortDate, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { arCount } from '../gulf';
import { Link } from '../ui';
import k from './kawader.module.css';

/* ───────── seed data ───────── */
const COMPANY = 'مجموعة قاسيون للتقنية';
const departments = ['الإدارة', 'الهندسة', 'المبيعات', 'المالية', 'الموارد البشرية', 'الدعم الفني'] as const;
type Dept = (typeof departments)[number];

interface Employee {
  id: string;
  name: string;
  title: string;
  dept: Dept;
  manager: string | null;
  salary: number;
  allowance: number;
  joined: string;
  leaveBalance: number;
  email: string;
  phone: string;
  no: number;
  docs: string[];
  contractEnd?: string;
  probationEnd?: string;
}
type LeaveType = 'annual' | 'sick' | 'unpaid';
const leaveLabel: Record<LeaveType, string> = { annual: 'سنوية', sick: 'مرضية', unpaid: 'بلا راتب' };
interface Leave {
  id: string;
  emp: string;
  type: LeaveType;
  from: string;
  to: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
}
type Mark = 'present' | 'late' | 'absent' | 'remote';
const markLabel: Record<Mark, string> = { present: 'حاضر', late: 'متأخر', remote: 'عن بُعد', absent: 'غائب' };
const stages = ['تقدّم', 'مقابلة', 'عرض وظيفي', 'تعيين'] as const;
interface Candidate {
  id: string;
  name: string;
  role: string;
  dept: Dept;
  stage: number;
  salary: number;
  source: string;
  phone: string;
  applied: string;
  interview: string;
}
interface Punch {
  m: Mark;
  time?: string;
}
type Attendance = Record<string, Record<string, Punch>>;
interface PayRow {
  e: Employee;
  absent: number;
  unpaid: number;
  deductions: number;
  insurance: number;
  tax: number;
  net: number;
}

const t0 = todayIso();
const isWeekend = (iso: string) => [5, 6].includes(new Date(`${iso}T00:00:00`).getDay());
const fdate = (iso: string) => `${shortDate(iso)} ${iso.slice(0, 4)}`;
type Extra = Partial<Pick<Employee, 'docs' | 'contractEnd' | 'probationEnd'>>;
const E = (id: string, no: number, name: string, title: string, dept: Dept, manager: string | null, salary: number, allowance: number, joined: string, leaveBalance: number, user: string, phone: string, extra: Extra = {}): Employee => ({
  id,
  no,
  name,
  title,
  dept,
  manager,
  salary,
  allowance,
  joined,
  leaveBalance,
  email: user ? `${user}@qasioun.example` : '',
  phone,
  docs: ['عقد العمل', 'صورة الهوية'],
  ...extra,
});
const seedEmployees: Employee[] = [
  E('e0', 1003, 'ديانا الصباغ', 'المديرة التنفيذية', 'الإدارة', null, 7_485_000, 912_500, '2018-04-08', 19, 'diana', '0933418206', { docs: ['عقد العمل', 'صورة الهوية', 'الشهادة: ماجستير إدارة أعمال'] }),
  E('e1', 1017, 'رامي العلي', 'مدير الهندسة', 'الهندسة', 'e0', 5_215_000, 437_500, '2019-03-17', 14, 'rami', '0944702581', { docs: ['عقد العمل', 'صورة الهوية', 'الشهادة: هندسة معلوماتية', 'براءة ذمة من العمل السابق'] }),
  E('e2', 1043, 'لين حداد', 'مطورة أنظمة خلفية', 'الهندسة', 'e1', 3_915_000, 285_000, '2022-07-10', 9, 'leen', '0988135944', { docs: ['عقد العمل', 'صورة الهوية', 'الشهادة: ناقصة'] }),
  E('e8', 1071, 'كنان مرعي', 'مطور واجهات', 'الهندسة', 'e1', 3_362_500, 240_000, '2023-09-03', 12, 'kinan', '0955290317', { docs: ['عقد العمل', 'صورة الهوية', 'شهادة خبرة سابقة'] }),
  E('e3', 1024, 'مازن السيد', 'مدير المبيعات', 'المبيعات', 'e0', 4_140_000, 615_000, '2019-12-15', 18, 'mazen', '0991604873'),
  E('e7', 1088, 'فراس منصور', 'مندوب مبيعات', 'المبيعات', 'e3', 2_137_500, 0, '2024-09-12', 4, 'firas', '0947381052', { docs: ['عقد العمل', 'صورة الهوية: ناقصة'] }),
  E('e4', 1036, 'هبة الزعبي', 'المديرة المالية', 'المالية', 'e0', 4_060_000, 347_500, '2021-02-21', 6, 'hiba', '0932857640', { docs: ['عقد العمل', 'صورة الهوية', 'الشهادة: محاسبة', 'كتاب التثبيت'] }),
  E('e6', 1031, 'نور الخياط', 'مديرة الموارد البشرية', 'الموارد البشرية', 'e0', 3_585_000, 310_000, '2020-12-27', 12, 'nour', '0956049728'),
  E('e5', 1077, 'يزن درويش', 'أخصائي دعم', 'الدعم الفني', 'e1', 2_087_500, 135_000, '2024-05-05', 11, 'yazan', '', { docs: ['عقد العمل', 'صورة الهوية', 'الشهادة: ناقصة'] }),
  E('e9', 1052, 'عبد الرحمن محمد خير الدين القوتلي', 'محاسب رواتب', 'المالية', 'e4', 2_642_500, 182_500, '2023-01-09', 7, 'abdulrahman', '0993172465'),
  E('e10', 1112, 'سلمى بركات', 'منسقة توظيف', 'الموارد البشرية', 'e6', 2_215_000, 120_000, addDays(t0, -43), 0, '', '0945926318', { probationEnd: addDays(t0, 47) }),
  E('e11', 1094, 'وسيم الحلبي', 'فني دعم', 'الدعم الفني', 'e1', 1_962_500, 97_500, addDays(t0, -347), 5, 'waseem', '0982560137', { contractEnd: addDays(t0, 18), docs: [`عقد العمل، ينتهي ${fdate(addDays(t0, 18))}`, 'صورة الهوية'] }),
  E('e12', 1049, 'رغد الشامي', 'أخصائية تسويق', 'المبيعات', 'e3', 2_487_500, 215_000, '2022-11-20', 13, 'raghad', '0938214709'),
  E('e13', 1103, 'حسن ديب', 'مطور تطبيقات', 'الهندسة', 'e1', 3_127_500, 205_000, '2025-02-16', 8, 'hasan', '0959483026'),
];
const lv = (id: string, emp: string, type: LeaveType, from: number, len: number, note: string, status: Leave['status']): Leave => ({ id, emp, type, from: addDays(t0, from), to: addDays(t0, from + len - 1), note, status });
const seedLeaves: Leave[] = [
  lv('l1', 'e2', 'annual', 5, 4, 'سفر عائلي', 'pending'),
  lv('l3', 'e7', 'unpaid', 4, 2, 'ظرف شخصي', 'pending'),
  lv('l4', 'e8', 'annual', -2, 3, 'مراجعة دائرة النفوس', 'pending'),
  lv('l2', 'e5', 'sick', -4, 2, 'تقرير طبي مرفق', 'approved'),
  lv('l5', 'e9', 'annual', -11, 3, '', 'approved'),
  lv('l6', 'e12', 'unpaid', -17, 2, 'تجديد جواز السفر', 'approved'),
  lv('l7', 'e7', 'annual', -24, 5, 'حفل زفاف في حمص', 'rejected'),
  lv('l8', 'e1', 'sick', -31, 2, 'مراجعة طبيب الأسنان', 'approved'),
  lv('l9', 'e3', 'annual', -40, 4, 'إجازة مع الأولاد', 'approved'),
];
const cand = (id: string, name: string, role: string, dept: Dept, stage: number, salary: number, source: string, phone: string, applied: number, interview: number | null): Candidate => ({ id, name, role, dept, stage, salary, source, phone, applied: addDays(t0, applied), interview: interview === null ? '' : addDays(t0, interview) });
const seedCandidates: Candidate[] = [
  cand('c1', 'سارة قاسم', 'مصممة واجهات', 'الهندسة', 1, 2_975_000, 'إحالة موظف', '0934771205', -12, 3),
  cand('c2', 'أحمد شعبان', 'محاسب', 'المالية', 0, 2_385_000, 'موقع الشركة', '0946318590', -4, null),
  cand('c3', 'ريما عيسى', 'أخصائية دعم', 'الدعم الفني', 2, 2_045_000, 'شبكة مهنية', '0992605431', -27, -9),
  cand('c4', 'عمر الحسن', 'مطور تطبيقات', 'الهندسة', 0, 3_415_000, 'شبكة مهنية', '0957082664', -2, null),
  cand('c5', 'جنى الأيوبي', 'مندوبة مبيعات', 'المبيعات', 1, 2_160_000, 'معرض توظيف', '0981449327', -15, 1),
];
// past working days carry the absences that the payroll deducts
function seedAttendance(): Attendance {
  const out: Attendance = {};
  const past: string[] = [];
  for (let i = 1; past.length < 14; i++) if (!isWeekend(addDays(t0, -i))) past.push(addDays(t0, -i));
  past.forEach((d, i) => {
    out[d] = Object.fromEntries(seedEmployees.filter((e) => e.joined <= d).map((e, j): [string, Punch] => [e.id, { m: 'present', time: `8:${String(20 + ((i * 7 + j * 11) % 39)).padStart(2, '0')}` }]));
  });
  out[past[1]].e4 = { m: 'absent' };
  out[past[3]].e7 = { m: 'absent' };
  out[past[8]].e7 = { m: 'absent' };
  out[past[2]].e13 = { m: 'late', time: '9:17' };
  out[t0] = { e0: { m: 'present', time: '8:24' }, e1: { m: 'present', time: '8:51' }, e3: { m: 'late', time: '9:42' }, e8: { m: 'remote', time: '8:35' }, e9: { m: 'present', time: '8:12' }, e12: { m: 'present', time: '8:47' } };
  return out;
}
const INSURANCE = 0.07;
// Friday and Saturday are not counted
function workDays(from: string, to: string) {
  const out: string[] = [];
  const n = Math.min(daysBetween(from, to), 366);
  for (let i = 0; i <= n; i++) if (!isWeekend(addDays(from, i))) out.push(addDays(from, i));
  return out;
}
const leaveDays = (l: Leave) => workDays(l.from, l.to).length;
const days = (n: number) => (n === 0 ? '0 يوم' : arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً'));
const headcountLabel = (n: number) => (n === 0 ? 'لا موظفين' : arCount(n, 'موظف واحد', 'موظفان', 'موظفين', 'موظفاً'));
const staffNo = (e: Employee) => `ق-${e.no}`;
const nextNo = (all: Employee[]) => Math.max(1000, ...all.map((e) => e.no)) + 3;
const nowTime = () => {
  const d = new Date();
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function computePay(employees: Employee[], leaves: Leave[], attendance: Attendance, tax: Record<string, number>, ym: string): PayRow[] {
  return employees.map((e) => {
    const absent = Object.entries(attendance).filter(([d, marks]) => d.startsWith(ym) && marks[e.id]?.m === 'absent').length;
    const unpaid = leaves
      .filter((l) => l.emp === e.id && l.type === 'unpaid' && l.status === 'approved')
      .reduce((a, l) => a + workDays(l.from, l.to).filter((d) => d.startsWith(ym)).length, 0);
    const deductions = Math.round(((absent + unpaid) * e.salary) / 30);
    const insurance = Math.round(e.salary * INSURANCE);
    const t = tax[e.id] ?? 0;
    return { e, absent, unpaid, deductions, insurance, tax: t, net: e.salary + e.allowance - deductions - insurance - t };
  });
}

function slipLines(p: PayRow): [string, string][] {
  const absence = Math.round((p.absent * p.e.salary) / 30);
  return [
    ['الراتب الأساسي', `${fmt(p.e.salary)} ل.س`],
    ['البدلات', `${fmt(p.e.allowance)} ل.س`],
    [`خصم الغياب (${days(p.absent)})`, `${fmt(absence)} ل.س`],
    [`خصم إجازة بلا راتب (${days(p.unpaid)})`, `${fmt(p.deductions - absence)} ل.س`],
    [`التأمينات الاجتماعية ${Math.round(INSURANCE * 100)}%`, `${fmt(p.insurance)} ل.س`],
    ['ضريبة الدخل', `${fmt(p.tax)} ل.س`],
    ['الصافي', `${fmt(p.net)} ل.س`],
  ];
}


const pages = ['dashboard', 'people', 'person', 'org', 'attendance', 'leaves', 'payroll', 'hiring'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { dashboard: 'الرئيسية', people: 'الموظفون', person: 'ملف موظف', org: 'الهيكل التنظيمي', attendance: 'الحضور', leaves: 'الإجازات', payroll: 'الرواتب', hiring: 'التوظيف' };

export default function Kawader() {
  const { page, param, go, href } = useRoute('kawader', pages, 'dashboard');
  const [employees, setEmployees] = usePersisted('kawader:employees3', seedEmployees);
  const [leaves, setLeaves] = usePersisted('kawader:leaves3', seedLeaves);
  const [attendance, setAttendance] = usePersisted<Attendance>('kawader:attendance', seedAttendance);
  const [candidates, setCandidates] = usePersisted('kawader:candidates3', seedCandidates);
  const [runs, setRuns] = usePersisted<Record<string, PayRow[]>>('kawader:runs', {});
  const [tax, setTax] = usePersisted<Record<string, number>>('kawader:tax', {});
  const [company, setCompany] = usePersisted('kawader:company', COMPANY);
  const [dialog, setDialog] = useState<null | 'employee' | 'leave' | 'candidate' | 'company' | 'paste' | 'edit'>(null);
  const [toast, show] = useToast();
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  const [printRow, setPrintRow] = useState<PayRow | null>(null);
  const [date, setDate] = useState(t0);
  const byId = (id: string) => employees.find((e) => e.id === id);
  const person = page === 'person' ? byId(param) : undefined;
  useTitle(`${person?.name ?? pageTitle[page]} · كوادر`);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  useEffect(() => {
    if (!printRow) return;
    window.print();
    setPrintRow(null);
  }, [printRow]);

  const pending = leaves.filter((l) => l.status === 'pending' && employees.some((e) => e.id === l.emp));
  const month = Number(t0.slice(5, 7)) - 1;
  const year = Number(t0.slice(0, 4));
  const runId = t0.slice(0, 7);
  const today = attendance[t0] ?? {};
  const unmarked = employees.filter((e) => !today[e.id]).length;
  const present = employees.filter((e) => today[e.id] && today[e.id].m !== 'absent').length;

  const live = computePay(employees, leaves, attendance, tax, runId);
  const frozen = runs[runId];
  const payroll = frozen ?? live;
  const total = payroll.reduce((a, p) => a + p.net, 0);

  const voidRun = () => setRuns((r) => Object.fromEntries(Object.entries(r).filter(([key]) => key !== runId)));
  const reopenRun = () => {
    if (!frozen) return;
    voidRun();
    setUndo({ text: 'أُلغي اعتماد المسير', run: () => setRuns((r) => ({ ...r, [runId]: frozen })) });
  };
  const decide = (l: Leave, status: 'approved' | 'rejected') => {
    const e = byId(l.emp)!;
    if (status === 'approved' && l.type === 'annual') {
      if (e.leaveBalance < leaveDays(l)) return show(`رصيد ${e.name} (${days(e.leaveBalance)}) لا يكفي`, 'err');
      setEmployees((all) => all.map((x) => (x.id === e.id ? { ...x, leaveBalance: x.leaveBalance - leaveDays(l) } : x)));
    }
    // an older undo could restore a payroll that this decision makes stale
    setUndo(null);
    setLeaves((all) => all.map((x) => (x.id === l.id ? { ...x, status } : x)));
    if (status === 'approved' && l.type === 'unpaid' && runs[runId] && workDays(l.from, l.to).some((d) => d.startsWith(runId))) voidRun();
    if (status === 'rejected') return setUndo({ text: `رُفض طلب ${e.name}`, run: () => setLeaves((all) => all.map((x) => (x.id === l.id ? { ...x, status: 'pending' } : x))) });
    show(`اعتُمدت إجازة ${e.name}${l.type === 'unpaid' ? `، يُخصم ${days(leaveDays(l))}: ${fmt(Math.round((leaveDays(l) * e.salary) / 30))} ل.س` : ''}`);
  };

  const remove = (e: Employee) => {
    const before = employees;
    setEmployees((all) => all.filter((x) => x.id !== e.id).map((x) => (x.manager === e.id ? { ...x, manager: e.manager } : x)));
    setUndo({ text: `حُذف ملف ${e.name}`, run: () => setEmployees(before) });
    go('people');
  };

  const mark = (id: string, m: Mark) =>
    setAttendance((all) => ({ ...all, [date]: { ...all[date], [id]: { m, time: m === 'absent' || date !== t0 ? undefined : (all[date]?.[id]?.time ?? nowTime()) } } }));

  const copySlip = (p: PayRow) => {
    const text = [company, `قسيمة راتب ${monthName(month)} ${year}`, `${p.e.name} (${staffNo(p.e)})`, ...slipLines(p).map(([a, b]) => `${a}: ${b}`)].join('\n');
    const failed = () => show('تعذّر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => show('نُسخت القسيمة'), failed);
  };
  const slipActions = (p: PayRow) => (
    <span className={k.slipActions}>
      <button className={`${k.btn} ${k.sm}`} onClick={() => setPrintRow(p)}>
        طباعة
      </button>
      <button className={`${k.btn} ${k.sm}`} onClick={() => copySlip(p)}>
        نسخ للواتساب
      </button>
    </span>
  );

  useStartBlank(() => {
    const seededPeople = new Set(seedEmployees.map((e) => e.id));
    const seededLeaves = new Set(seedLeaves.map((l) => l.id));
    const seededCandidates = new Set(seedCandidates.map((c) => c.id));
    setEmployees((all) => all.filter((e) => !seededPeople.has(e.id)).map((e) => (e.manager && seededPeople.has(e.manager) ? { ...e, manager: null } : e)));
    setLeaves((all) => all.filter((l) => !seededLeaves.has(l.id) && !seededPeople.has(l.emp)));
    setCandidates((all) => all.filter((c) => !seededCandidates.has(c.id)));
    setAttendance((all) => Object.fromEntries(Object.entries(all).map(([d, marks]) => [d, Object.fromEntries(Object.entries(marks).filter(([id]) => !seededPeople.has(id)))])));
    setRuns({});
    setTax({});
    setCompany((name) => (name === COMPANY ? 'شركتي' : name));
    setDialog(null);
    setUndo(null);
    go('people');
  });

  const L = ({ to, p, children, className }: { to: Page; p?: string; children: ReactNode; className?: string }) => (
    <Link to={href(to, p)} go={() => go(to, p)} className={className} current={page === to || (to === 'people' && page === 'person')}>
      {children}
    </Link>
  );
  const Person = ({ e, sub }: { e: Employee; sub?: ReactNode }) => (
    <L to="person" p={e.id} className={k.person}>
      <b>{e.name}</b>
      <span>{sub ?? e.title}</span>
    </L>
  );
  const branch = (list: Employee[]) => (
    <ul>
      {list.map((e) => {
        const team = employees.filter((x) => x.manager === e.id);
        return (
          <li key={e.id}>
            <Person e={e} />
            {team.length > 0 && branch(team)}
          </li>
        );
      })}
    </ul>
  );

  const nav: { id: Page; label: string; count?: number }[] = [
    { id: 'dashboard', label: 'الرئيسية' },
    { id: 'people', label: 'الموظفون' },
    { id: 'org', label: 'الهيكل' },
    { id: 'attendance', label: 'الحضور', count: unmarked },
    { id: 'leaves', label: 'الإجازات', count: pending.length },
    { id: 'payroll', label: 'الرواتب' },
    { id: 'hiring', label: 'التوظيف' },
  ];

  const headcount = departments.map((d) => ({ d, n: employees.filter((e) => e.dept === d).length, cost: employees.filter((e) => e.dept === d).reduce((a, e) => a + e.salary + e.allowance, 0) })).filter((h) => h.n);
  const ending = employees.filter((e) => e.contractEnd && daysBetween(t0, e.contractEnd) >= 0 && daysBetween(t0, e.contractEnd) <= 30);
  // Signer names belong to the seeded staff, so they go when those records do.
  const sample = employees.some((e) => seedEmployees.some((s) => s.id === e.id));
  const preparer = sample ? byId('e9')?.name : undefined;
  const reviewer = sample ? byId('e4')?.name : undefined;
  const stamp = (small?: boolean) => (
    <span className={small ? `${k.stamp} ${k.stampSm}` : k.stamp}>
      <b>معتمد</b>
      <span>
        {monthName(month)} {year}
      </span>
      <span>{sample ? 'نور الخياط' : 'مسؤول الرواتب'}</span>
    </span>
  );

  return (
    <div className={k.theme}>
      <nav className={k.rail} aria-label="الأقسام">
        {nav.map((n) => (
          <L key={n.id} to={n.id}>
            {n.label}
            {!!n.count && <em>{n.count}</em>}
          </L>
        ))}
      </nav>
      <div className={k.body}>
        <header className={k.topbar}>
          <button type="button" className={k.company} onClick={() => setDialog('company')} title="تعديل اسم الشركة" aria-label={`اسم الشركة: ${company}، تعديل`}>
            {company}
          </button>
          <GlobalSearch employees={employees} onPick={(id) => go('person', id)} />
          <div className={k.me}>
            {sample && (
              <span className={k.meText}>
                <b>نور الخياط</b>
                مديرة الموارد البشرية
              </span>
            )}
          </div>
        </header>

        <main className={k.page} key={page + param}>
          {page === 'dashboard' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>طلبات بانتظار القرار</h1>
                  <p>{new Date().toLocaleDateString('ar-SY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                </div>
                <div className={k.row}>
                  <button className={k.btn} onClick={() => setDialog('leave')}>
                    طلب إجازة
                  </button>
                  <button className={k.primary} onClick={() => setDialog('employee')}>
                    إضافة موظف
                  </button>
                </div>
              </div>
              <div className={k.tableCard}>
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th>الموظف</th>
                      <th>النوع</th>
                      <th>من</th>
                      <th>المدة</th>
                      <th>القرار</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.length === 0 && (
                      <tr>
                        <td colSpan={5} className={k.muted}>
                          لا طلبات معلّقة
                        </td>
                      </tr>
                    )}
                    {pending.map((l) => (
                      <tr key={l.id}>
                        <td>
                          <Person e={byId(l.emp)!} />
                        </td>
                        <td>{leaveLabel[l.type]}</td>
                        <td>{fdate(l.from)}</td>
                        <td>{days(leaveDays(l))}</td>
                        <td>
                          <div className={k.actions}>
                            <button className={`${k.primary} ${k.sm}`} onClick={() => decide(l, 'approved')}>
                              موافقة
                            </button>
                            <button className={`${k.btn} ${k.sm}`} onClick={() => decide(l, 'rejected')}>
                              رفض
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className={k.summary}>
                <span>
                  <b>{headcountLabel(employees.length)}</b>
                </span>
                <span>
                  سُجّل حضور اليوم لـ <b>{employees.length - unmarked}</b> من <b>{employees.length}</b>، الحاضرون <b>{present}</b>
                </span>
                <span>
                  مسير {monthName(month)}: <b>{fmt(total)}</b> ل.س
                </span>
              </p>
              {ending.map((e) => (
                <p key={e.id}>
                  <span className={`${k.status} ${k.warn}`}>المتبقي على انتهاء العقد: {days(daysBetween(t0, e.contractEnd!))}</span> <L to="person" p={e.id}>{e.name}</L>
                </p>
              ))}
              <section>
                <div className={k.sectionHead}>
                  <h2>تكلفة الرواتب حسب القسم</h2>
                  <L to="payroll">فتح المسير</L>
                </div>
                <div className={k.tableCard}>
                  <table className={k.table}>
                    <thead>
                      <tr>
                        <th>القسم</th>
                        <th className={k.num}>الموظفون</th>
                        <th className={k.num}>الأساسي والبدلات (ل.س)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {headcount.map((h) => (
                        <tr key={h.d}>
                          <td>{h.d}</td>
                          <td className={k.num}>{h.n}</td>
                          <td className={k.num}>{fmt(h.cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td>الإجمالي</td>
                        <td className={k.num}>{employees.length}</td>
                        <td className={k.num}>{fmt(headcount.reduce((a, h) => a + h.cost, 0))}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            </>
          )}

          {page === 'people' && <People employees={employees} person={(e) => <Person e={e} />} onAdd={() => setDialog('employee')} onPaste={() => setDialog('paste')} />}

          {page === 'person' &&
            (person ? (
              <Profile
                e={person}
                manager={person.manager ? byId(person.manager) : undefined}
                reports={employees.filter((x) => x.manager === person.id)}
                leaves={leaves.filter((l) => l.emp === person.id)}
                pay={payroll.find((p) => p.e.id === person.id) ?? live.find((p) => p.e.id === person.id)!}
                mark={today[person.id]?.m}
                actions={slipActions}
                onEdit={() => setDialog('edit')}
                onRemove={() => remove(person)}
                stamp={frozen?.some((p) => p.e.id === person.id) ? stamp(true) : null}
                person={(e) => <Person e={e} />}
                back={<L to="people">العودة إلى الموظفين</L>}
              />
            ) : (
              <p className={k.empty}>لا يوجد موظف بهذا الرقم</p>
            ))}

          {page === 'org' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>الهيكل التنظيمي</h1>
                </div>
              </div>
              <div className={`${k.section} ${k.tree}`}>{branch(employees.filter((e) => !e.manager || !byId(e.manager)))}</div>
              {employees.length === 0 && <p className={k.muted}>لا موظفين بعد</p>}
            </>
          )}

          {page === 'attendance' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>الحضور</h1>
                  <p>
                    {fdate(date)}
                    {isWeekend(date) ? ' · عطلة أسبوعية' : ''}
                  </p>
                </div>
                <div className={`${k.row} ${k.dateBar}`}>
                  <input className={k.input} type="date" aria-label="تاريخ الحضور" max={t0} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
                  <button
                    className={k.btn}
                    disabled={employees.every((e) => attendance[date]?.[e.id])}
                    onClick={() => {
                      setAttendance((all) => ({ ...all, [date]: { ...Object.fromEntries(employees.map((e): [string, Punch] => [e.id, { m: 'present' }])), ...all[date] } }));
                      show('سُجّل الباقون حاضرين');
                    }}
                  >
                    تسجيل الباقين حاضرين
                  </button>
                  <button className={k.btn} disabled={!employees.length} onClick={() => exportAttendance(employees, attendance, date.slice(0, 7))}>
                    تصدير الشهر CSV
                  </button>
                </div>
              </div>
              <div className={k.tableCard}>
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th>الموظف</th>
                      <th>القسم</th>
                      <th>وقت الدخول</th>
                      <th>تسجيل</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.length === 0 && (
                      <tr>
                        <td colSpan={4} className={k.muted}>
                          أضف موظفين لتسجيل الحضور
                        </td>
                      </tr>
                    )}
                    {employees.map((e) => {
                      const r = attendance[date]?.[e.id];
                      return (
                        <tr key={e.id} className={k.tall}>
                          <td>
                            <Person e={e} />
                          </td>
                          <td>{e.dept}</td>
                          <td className={k.muted}>{r ? (r.time ?? markLabel[r.m]) : 'لم يُسجّل'}</td>
                          <td>
                            <div className={k.seg} role="group" aria-label={`حضور ${e.name}`}>
                              {(Object.keys(markLabel) as Mark[]).map((m) => (
                                <button key={m} aria-pressed={r?.m === m} onClick={() => mark(e.id, m)}>
                                  {markLabel[m]}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className={k.footnote}>يوم الغياب يُخصم من الراتب بقيمة الأساسي ÷ 30.</p>
            </>
          )}

          {page === 'leaves' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>الإجازات</h1>
                </div>
                <button className={k.primary} onClick={() => setDialog('leave')}>
                  طلب إجازة
                </button>
              </div>
              <div className={k.tableCard}>
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th>الموظف</th>
                      <th>النوع</th>
                      <th>المدة</th>
                      <th>ملاحظة</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaves.map((l) => {
                      const e = byId(l.emp);
                      if (!e) return null;
                      return (
                        <tr key={l.id}>
                          <td>
                            <Person e={e} sub={`الرصيد: ${days(e.leaveBalance)}`} />
                          </td>
                          <td>{leaveLabel[l.type]}</td>
                          <td>
                            {fdate(l.from)} ← {fdate(l.to)} <span className={k.muted}>({days(leaveDays(l))})</span>{' '}
                            {l.status === 'pending' && l.from < t0 && <span className={`${k.status} ${k.bad}`}>بدأت الإجازة ولم يُبتّ فيها</span>}
                          </td>
                          <td className={`${k.muted} ${k.wrap}`}>{l.note || 'بلا ملاحظة'}</td>
                          <td>
                            {l.status === 'pending' ? (
                              <div className={k.actions}>
                                <button className={`${k.primary} ${k.sm}`} onClick={() => decide(l, 'approved')}>
                                  موافقة
                                </button>
                                <button className={`${k.btn} ${k.sm}`} onClick={() => decide(l, 'rejected')}>
                                  رفض
                                </button>
                              </div>
                            ) : (
                              <span className={`${k.status} ${l.status === 'approved' ? k.ok : k.bad}`}>{l.status === 'approved' ? 'معتمدة' : 'مرفوضة'}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className={k.footnote}>لا تُحتسب الجمعة والسبت من مدة الإجازة. الإجازة السنوية تُخصم من الرصيد، والإجازة بلا راتب تُخصم من مسير الشهر.</p>
            </>
          )}

          {page === 'payroll' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>
                    مسير رواتب {monthName(month)} {year}
                  </h1>
                </div>
                <div className={k.row}>
                  <button className={k.btn} disabled={!payroll.length} onClick={() => exportCsv(payroll, runId)}>
                    تصدير CSV
                  </button>
                  {frozen ? (
                    <>
                      <span className={`${k.status} ${k.ok}`}>معتمد ومقفل</span>
                      <button className={k.btn} onClick={reopenRun}>
                        إلغاء الاعتماد
                      </button>
                    </>
                  ) : (
                    <button className={k.primary} disabled={!payroll.length} onClick={() => (setRuns((r) => ({ ...r, [runId]: live })), setUndo(null), show(`اعتُمد المسير: ${fmt(total)} ل.س`))}>
                      اعتماد
                    </button>
                  )}
                </div>
              </div>
              <div className={k.tableCard}>
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th>الموظف</th>
                      <th className={k.num}>الأساسي (ل.س)</th>
                      <th className={k.num}>البدلات (ل.س)</th>
                      <th>أيام الخصم</th>
                      <th className={k.num}>الخصومات (ل.س)</th>
                      <th className={k.num}>التأمينات (ل.س)</th>
                      <th className={k.num}>ضريبة الدخل (ل.س)</th>
                      <th className={k.num}>الصافي (ل.س)</th>
                      <th>القسيمة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payroll.length === 0 && (
                      <tr>
                        <td colSpan={9} className={k.muted}>
                          لا موظفين في المسير
                        </td>
                      </tr>
                    )}
                    {payroll.map((p) => (
                      <tr key={p.e.id}>
                        <td>
                          <Person e={p.e} sub={staffNo(p.e)} />
                        </td>
                        <td className={k.num}>{fmt(p.e.salary)}</td>
                        <td className={k.num}>{fmt(p.e.allowance)}</td>
                        <td>
                          {p.absent + p.unpaid ? (
                            <span className={`${k.status} ${k.warn}`}>{[p.absent && `غياب ${days(p.absent)}`, p.unpaid && `بلا راتب ${days(p.unpaid)}`].filter(Boolean).join(' · ')}</span>
                          ) : (
                            <span className={k.muted}>لا خصم</span>
                          )}
                        </td>
                        <td className={k.num}>{p.deductions ? `−${fmt(p.deductions)}` : '0'}</td>
                        <td className={k.num}>−{fmt(p.insurance)}</td>
                        <td className={k.num}>
                          <input
                            className={`${k.input} ${k.taxInput}`}
                            dir="ltr"
                            type="number"
                            min={0}
                            inputMode="numeric"
                            aria-label={`ضريبة الدخل: ${p.e.name}`}
                            disabled={!!frozen}
                            value={p.tax || ''}
                            placeholder="0"
                            onChange={(ev) => setTax((all) => ({ ...all, [p.e.id]: Math.max(0, Number(ev.target.value) || 0) }))}
                          />
                        </td>
                        <td className={k.num}>
                          <b className={k.net}>{fmt(p.net)}</b>
                        </td>
                        <td>{slipActions(p)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={7}>الإجمالي</td>
                      <td className={`${k.num} ${k.total}`}>{fmt(total)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className={k.footnote}>التأمينات الاجتماعية {Math.round(INSURANCE * 100)}% من الأساسي. يوم الغياب أو الإجازة بلا راتب = الأساسي ÷ 30.</p>
              <div className={k.signStrip}>
                <div>
                  <h2>أعدّه</h2>
                  <span className={k.signLine}>{preparer}</span>
                </div>
                <div>
                  <h2>راجعه</h2>
                  <span className={k.signLine}>{reviewer}</span>
                </div>
                <div>
                  <h2>اعتمده</h2>
                  {frozen ? stamp() : <span className={k.pendingBox}>بانتظار الاعتماد</span>}
                </div>
              </div>
            </>
          )}

          {page === 'hiring' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>المرشحون</h1>
                </div>
                <button className={k.primary} onClick={() => setDialog('candidate')}>
                  إضافة مرشح
                </button>
              </div>
              <div className={k.tableCard}>
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th>المرشح</th>
                      <th>القسم</th>
                      <th>المصدر</th>
                      <th>الهاتف</th>
                      <th>قدّم الطلب</th>
                      <th>المقابلة</th>
                      <th className={k.num}>الراتب المعروض (ل.س)</th>
                      <th>الإجراء</th>
                    </tr>
                  </thead>
                  {stages.map((st, i) => {
                    const list = candidates.filter((c) => c.stage === i);
                    return (
                      <tbody key={st}>
                        <tr className={k.group}>
                          <th colSpan={8} scope="rowgroup">
                            {st} ({list.length})
                          </th>
                        </tr>
                        {list.length === 0 && (
                          <tr>
                            <td colSpan={8} className={k.muted}>
                              لا أحد في هذه المرحلة
                            </td>
                          </tr>
                        )}
                        {list.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <b>{c.name}</b>
                              <div className={`${k.small} ${k.muted}`}>{c.role}</div>
                            </td>
                            <td>{c.dept}</td>
                            <td>{c.source}</td>
                            <td>{c.phone ? <bdi dir="ltr">{c.phone}</bdi> : <span className={k.muted}>لا يوجد رقم</span>}</td>
                            <td>{fdate(c.applied)}</td>
                            <td>{c.interview ? fdate(c.interview) : <span className={k.muted}>لم تُحدَّد</span>}</td>
                            <td className={k.num}>{fmt(c.salary)}</td>
                            <td>
                              {i < 3 && (
                                <div className={k.actions}>
                                  <button
                                    className={`${k.btn} ${k.sm}`}
                                    onClick={() => {
                                      const next = i + 1;
                                      setCandidates((all) => all.map((x) => (x.id === c.id ? { ...x, stage: next } : x)));
                                      if (next === 3) {
                                        const id = uid();
                                        const head = employees.find((e) => e.dept === c.dept);
                                        setEmployees((all) => [...all, { id, no: nextNo(all), name: c.name, title: c.role, dept: c.dept, manager: head?.id ?? null, salary: c.salary, allowance: 0, joined: t0, leaveBalance: 0, email: '', phone: c.phone, docs: [] }]);
                                        show(`عُيّن ${c.name} وأُنشئ ملفه`);
                                      }
                                    }}
                                  >
                                    {i === 2 ? 'تعيين' : `نقل إلى ${stages[i + 1]}`}
                                  </button>
                                  <button
                                    className={`${k.btn} ${k.sm}`}
                                    onClick={() => {
                                      const before = candidates;
                                      setCandidates((all) => all.filter((x) => x.id !== c.id));
                                      setUndo({ text: `استُبعد ${c.name}`, run: () => setCandidates(before) });
                                    }}
                                  >
                                    استبعاد
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    );
                  })}
                </table>
              </div>
            </>
          )}
        </main>
      </div>

      {(dialog === 'employee' || (dialog === 'edit' && person)) && (
        <EmployeeForm
          employees={employees}
          initial={dialog === 'edit' ? person : undefined}
          onClose={() => setDialog(null)}
          onSave={(e) => {
            const editing = dialog === 'edit';
            setEmployees((all) => (editing ? all.map((x) => (x.id === e.id ? e : x)) : [...all, e]));
            setDialog(null);
            show(editing ? 'حُفظت التعديلات' : `أُضيف ${e.name}`);
            go('person', e.id);
          }}
        />
      )}
      {dialog === 'company' && (
        <CompanyDialog
          initial={company}
          onClose={() => setDialog(null)}
          onSave={(name) => {
            setCompany(name);
            setDialog(null);
          }}
        />
      )}
      {dialog === 'paste' && (
        <PasteDialog
          nextNumber={nextNo(employees)}
          onClose={() => setDialog(null)}
          onAdd={(rows) => {
            setEmployees((all) => [...all, ...rows]);
            setDialog(null);
            show(`أُضيف ${headcountLabel(rows.length)}`);
          }}
        />
      )}
      {dialog === 'leave' && (
        <LeaveForm
          employees={employees}
          onClose={() => setDialog(null)}
          onSave={(l) => {
            setLeaves((all) => [l, ...all]);
            setDialog(null);
            show('أُرسل الطلب للمدير');
          }}
        />
      )}
      {dialog === 'candidate' && (
        <CandidateForm
          onClose={() => setDialog(null)}
          onSave={(c) => {
            setCandidates((all) => [...all, c]);
            setDialog(null);
            show(`أُضيف ${c.name} إلى المتقدمين`);
          }}
        />
      )}
      {toast && (
        <div key={toast.n} className={toast.tone === 'err' ? `${k.toast} ${k.toastErr}` : k.toast} role="status">
          {toast.text}
        </div>
      )}
      {undo && (
        <div className={k.undo} role="status">
          <span>{undo.text}</span>
          <button
            type="button"
            onClick={() => {
              undo.run();
              setUndo(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      {printRow && (
        <div className={k.slip}>
          <h2>{company}</h2>
          <p>
            قسيمة راتب {monthName(month)} {year} · {printRow.e.name} · {staffNo(printRow.e)}
          </p>
          <table>
            <tbody>
              {slipLines(printRow).map(([a, b]) => (
                <tr key={a}>
                  <td>{a}</td>
                  <td>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// modal: Escape closes it, focus moves in, stays in, and returns to the opener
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
    <div className={k.dialogBack} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={k.dialog} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

function GlobalSearch({ employees, onPick }: { employees: Employee[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const hits = q.trim() ? employees.filter((e) => e.name.includes(q.trim()) || e.title.includes(q.trim()) || e.dept.includes(q.trim())).slice(0, 6) : [];
  return (
    <div
      className={k.search}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !q) return;
        e.preventDefault();
        setQ('');
        e.currentTarget.querySelector('input')?.focus();
      }}
    >
      <Icon name="search" />
      <input placeholder="ابحث عن موظف، قسم، أو مسمى…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
      {q.trim() && (
        <div className={k.results}>
          {hits.length === 0 && <p className={k.noHits}>لا نتائج</p>}
          {hits.map((e) => (
            <a
              key={e.id}
              href={`#demo/kawader/person/${e.id}`}
              onClick={(ev) => {
                ev.preventDefault();
                setQ('');
                onPick(e.id);
              }}
            >
              <b>{e.name}</b> <span>· {e.title}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function People({ employees, person, onAdd, onPaste }: { employees: Employee[]; person: (e: Employee) => ReactNode; onAdd: () => void; onPaste: () => void }) {
  const [query, setQuery] = useState('');
  const [dept, setDept] = useState<Dept | ''>('');
  const shown = employees.filter((e) => (!dept || e.dept === dept) && (!query || e.name.includes(query) || e.title.includes(query)));
  return (
    <>
      <div className={k.head}>
        <div>
          <h1>الموظفون</h1>
          <p>
            {headcountLabel(employees.length)}
            {employees.length > 0 && ` في ${arCount(new Set(employees.map((e) => e.dept)).size, 'قسم واحد', 'قسمين', 'أقسام', 'قسماً')}`}
          </p>
        </div>
        <div className={k.row}>
          <button className={k.btn} onClick={onPaste}>
            لصق من Excel
          </button>
          <button className={k.primary} onClick={onAdd}>
            إضافة موظف
          </button>
        </div>
      </div>
      <div className={k.row}>
        <input className={`${k.input} ${k.filter}`} placeholder="تصفية بالاسم أو المسمى" aria-label="تصفية الموظفين" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className={`${k.input} ${k.filter}`} aria-label="القسم" value={dept} onChange={(e) => setDept(e.target.value as Dept | '')}>
          <option value="">كل الأقسام</option>
          {departments.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>
      <div className={k.tableCard}>
        <table className={k.table}>
          <thead>
            <tr>
              <th>الموظف</th>
              <th>القسم</th>
              <th>تاريخ التعيين</th>
              <th>رصيد الإجازات</th>
              <th className={k.num}>الأساسي (ل.س)</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.id}>
                <td>
                  {person(e)}
                  <div className={k.badges}>
                    <span>{staffNo(e)}</span>
                    {e.probationEnd && e.probationEnd >= t0 && <span className={`${k.status} ${k.info}`}>تحت التجربة</span>}
                    {e.contractEnd && daysBetween(t0, e.contractEnd) <= 30 && <span className={`${k.status} ${k.warn}`}>العقد ينتهي {fdate(e.contractEnd)}</span>}
                  </div>
                </td>
                <td>
                  {e.dept}
                </td>
                <td>{fdate(e.joined)}</td>
                <td>
                  <span className={e.leaveBalance < 5 ? k.warn : undefined}>{days(e.leaveBalance)}</span>
                </td>
                <td className={k.num}>{fmt(e.salary)}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className={k.muted}>
                  {employees.length ? 'لا نتائج' : 'لا موظفين بعد. الصق جدولاً من Excel أو أضف موظفاً.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Profile({
  e,
  manager,
  reports,
  leaves,
  pay,
  mark,
  person,
  back,
  stamp,
  actions,
  onEdit,
  onRemove,
}: {
  e: Employee;
  manager?: Employee;
  reports: Employee[];
  leaves: Leave[];
  pay: PayRow;
  actions: (p: PayRow) => ReactNode;
  onEdit: () => void;
  onRemove: () => void;
  mark?: Mark;
  person: (e: Employee) => ReactNode;
  back: ReactNode;
  stamp: ReactNode;
}) {
  const [tab, setTab] = useState<'overview' | 'leave' | 'pay' | 'docs'>('overview');
  return (
    <>
      <div>{back}</div>
      <header className={k.profileHead}>
        <h1>{e.name}</h1>
        <p>
          {e.title}، {e.dept} · {staffNo(e)}
          {mark && ` · اليوم: ${markLabel[mark]}`}
        </p>
      </header>
      <div className={k.profileActions}>
        <button className={`${k.btn} ${k.sm}`} onClick={onEdit}>
          تعديل
        </button>
        <button className={`${k.btn} ${k.sm}`} onClick={onRemove}>
          حذف
        </button>
        {e.contractEnd && daysBetween(t0, e.contractEnd) <= 30 && <span className={`${k.status} ${k.warn}`}>العقد ينتهي {fdate(e.contractEnd)}</span>}
        {e.probationEnd && e.probationEnd >= t0 && <span className={`${k.status} ${k.info}`}>تحت التجربة حتى {fdate(e.probationEnd)}</span>}
      </div>
      <div className={k.tabs}>
        {(
          [
            ['overview', 'نظرة عامة'],
            ['leave', 'الإجازات'],
            ['pay', 'الراتب'],
            ['docs', 'المستندات'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'overview' && (
        <dl className={`${k.defs} ${k.sheet}`}>
          {(
            [
              ['البريد', e.email ? <bdi dir="ltr">{e.email}</bdi> : 'لا يوجد بريد'],
              ['الهاتف', e.phone ? <bdi dir="ltr">{e.phone}</bdi> : 'لا يوجد رقم'],
              ['تاريخ التعيين', fdate(e.joined)],
              ['رصيد الإجازات', days(e.leaveBalance)],
              ['المدير المباشر', manager ? person(manager) : 'لا يوجد'],
              [
                'المرؤوسون المباشرون',
                reports.length ? (
                  <div className={k.badges}>
                    {reports.map((r) => (
                      <span key={r.id}>{person(r)}</span>
                    ))}
                  </div>
                ) : (
                  'لا أحد'
                ),
              ],
            ] as const
          ).map(([term, value]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {tab === 'leave' && (
        <div className={k.sheet}>
          <p>الرصيد المتبقي: {e.leaveBalance} من 21 يوماً</p>
          {leaves.length === 0 ? (
            <p className={k.muted}>لا إجازات مسجلة</p>
          ) : (
            <ul className={k.lines}>
              {leaves.map((l) => (
                <li key={l.id}>
                  <span>
                    {leaveLabel[l.type]} · {fdate(l.from)} ← {fdate(l.to)}
                  </span>
                  <span className={`${k.status} ${l.status === 'approved' ? k.ok : l.status === 'pending' ? k.warn : k.bad}`}>{l.status === 'approved' ? 'معتمدة' : l.status === 'pending' ? 'معلّقة' : 'مرفوضة'}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {tab === 'pay' && (
        <div className={k.sheet}>
          <h2>قسيمة راتب {monthName(Number(t0.slice(5, 7)) - 1)}</h2>
          <ul className={`${k.lines} ${k.payLines}`}>
            {slipLines(pay).map(([a, b]) => (
              <li key={a}>
                <span>{a}</span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
          {stamp && <div>{stamp}</div>}
          {actions(pay)}
        </div>
      )}
      {tab === 'docs' && (
        <div className={k.sheet}>
          {e.docs.length === 0 && <p className={k.muted}>لا مستندات مرفوعة</p>}
          <ul className={k.lines}>
            {e.docs.map((d) => (
              <li key={d}>
                <span>{d}</span>
                {d.endsWith('ناقصة') && <span className={`${k.status} ${k.warn}`}>مطلوبة</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function downloadCsv(lines: (string | number)[][], name: string) {
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const blob = new Blob(['\ufeff' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportCsv(rows: PayRow[], ym: string) {
  const sum = (f: (r: PayRow) => number) => rows.reduce((a, r) => a + f(r), 0);
  downloadCsv(
    [
      ['الرقم', 'الموظف', 'القسم', 'الأساسي', 'البدلات', 'الخصومات', 'التأمينات', 'ضريبة الدخل', 'الصافي'],
      ...rows.map((r) => [staffNo(r.e), r.e.name, r.e.dept, r.e.salary, r.e.allowance, r.deductions, r.insurance, r.tax, r.net]),
      ['', 'الإجمالي', '', sum((r) => r.e.salary), sum((r) => r.e.allowance), sum((r) => r.deductions), sum((r) => r.insurance), sum((r) => r.tax), sum((r) => r.net)],
    ],
    `payroll-${ym}.csv`,
  );
}

function exportAttendance(employees: Employee[], attendance: Attendance, ym: string) {
  const count = (id: string, m: Mark) => Object.entries(attendance).filter(([d, marks]) => d.startsWith(ym) && marks[id]?.m === m).length;
  downloadCsv(
    [['الرقم', 'الموظف', 'حاضر', 'متأخر', 'عن بُعد', 'غائب'], ...employees.map((e) => [staffNo(e), e.name, count(e.id, 'present'), count(e.id, 'late'), count(e.id, 'remote'), count(e.id, 'absent')])],
    `attendance-${ym}.csv`,
  );
}

function EmployeeForm({ employees, initial, onClose, onSave }: { employees: Employee[]; initial?: Employee; onClose: () => void; onSave: (e: Employee) => void }) {
  const [f, setF] = useState({
    name: initial?.name ?? '',
    title: initial?.title ?? '',
    dept: initial?.dept ?? ('الهندسة' as Dept),
    manager: initial?.manager ?? '',
    salary: initial ? String(initial.salary) : '',
    allowance: initial ? String(initial.allowance) : '',
    phone: initial?.phone ?? '',
    email: initial?.email ?? '',
    balance: initial ? String(initial.leaveBalance) : '',
  });
  const [tried, setTried] = useState(false);
  const errors: Partial<Record<keyof typeof f, string>> = {
    ...(f.name.trim().length > 2 ? {} : { name: 'اكتب الاسم الكامل، ثلاثة أحرف على الأقل' }),
    ...(f.title.trim().length > 1 ? {} : { title: 'اكتب المسمى الوظيفي' }),
    ...(Number(f.salary) > 0 ? {} : { salary: 'اكتب راتباً أكبر من صفر' }),
    ...(!f.email.trim() || /^\S+@\S+$/.test(f.email.trim()) ? {} : { email: 'صيغة البريد غير صحيحة' }),
  };
  const isUnder = (x: Employee) => {
    const seen = new Set<string>();
    for (let m = x.manager; m && !seen.has(m); m = employees.find((y) => y.id === m)?.manager ?? null) {
      if (m === initial?.id) return true;
      seen.add(m);
    }
    return false;
  };
  const field = (key: 'name' | 'title' | 'salary' | 'allowance' | 'phone' | 'email' | 'balance', label: string, type = 'text') => (
    <label className={k.field}>
      <span>{label}</span>
      <input className={k.input} type={type} min={type === 'number' ? 0 : undefined} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} aria-invalid={tried && !!errors[key]} />
      {tried && errors[key] && <small className={k.bad}>{errors[key]}</small>}
    </label>
  );
  return (
    <Dialog title={initial ? 'تعديل الملف' : 'إضافة موظف'} onClose={onClose}>
      <form
        className={k.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (Object.keys(errors).length) return;
          onSave({
            ...initial,
            id: initial?.id ?? uid(),
            no: initial?.no ?? nextNo(employees),
            name: f.name.trim(),
            title: f.title.trim(),
            dept: f.dept,
            manager: f.manager || null,
            salary: Number(f.salary),
            allowance: Math.max(0, Number(f.allowance) || 0),
            joined: initial?.joined ?? todayIso(),
            leaveBalance: Math.max(0, Number(f.balance) || 0),
            email: f.email.trim(),
            phone: f.phone.trim(),
            docs: initial?.docs ?? [],
          });
        }}
      >
        {field('name', 'الاسم الكامل')}
        {field('title', 'المسمى الوظيفي')}
        <div className={k.formGrid}>
          <label className={k.field}>
            <span>القسم</span>
            <select className={k.input} value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value as Dept })}>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className={k.field}>
            <span>المدير المباشر</span>
            <select className={k.input} value={f.manager} onChange={(e) => setF({ ...f, manager: e.target.value })}>
              <option value="">بلا مدير</option>
              {employees
                .filter((x) => x.id !== initial?.id && !isUnder(x))
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          {field('salary', 'الراتب الأساسي (ل.س)', 'number')}
          {field('allowance', 'البدلات (ل.س)', 'number')}
          {field('phone', 'الهاتف', 'tel')}
          {field('email', 'البريد', 'email')}
          {field('balance', 'رصيد الإجازات (يوم)', 'number')}
        </div>
        <div className={k.row}>
          <button className={k.primary}>
            حفظ
          </button>
          <button type="button" className={k.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function CompanyDialog({ initial, onClose, onSave }: { initial: string; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial);
  const [tried, setTried] = useState(false);
  const bad = !name.trim();
  return (
    <Dialog title="اسم الشركة" onClose={onClose}>
      <form
        className={k.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!bad) onSave(name.trim());
        }}
      >
        <label className={k.field}>
          <span>اسم الشركة</span>
          <input className={k.input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-invalid={tried && bad} />
          {tried && bad && <small className={k.bad}>اكتب اسم الشركة</small>}
        </label>
        <div className={k.row}>
          <button className={k.primary}>
            حفظ
          </button>
          <button type="button" className={k.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

// columns: name, title, department, base salary, allowances, phone
function parseRows(input: string, start: number) {
  return input
    .split('\n')
    .filter((line) => line.trim())
    .map((line, i) => {
      const cols = line.split(line.includes('\t') ? '\t' : /[,،]/).map((c) => c.trim());
      const [name = '', title = '', dept = '', salary = '', allowance = '', phone = ''] = cols;
      const num = (v: string) => Number(v.replace(/[,\s]/g, '') || 0);
      const errors = [
        name.length < 3 && 'الاسم ناقص',
        !title && 'المسمى ناقص',
        !(departments as readonly string[]).includes(dept) && 'قسم غير معروف',
        !(num(salary) > 0) && 'الأساسي غير صالح',
        !(num(allowance) >= 0) && 'البدلات غير صالحة',
        phone && !/^09\d{8}$/.test(phone.replace(/\s/g, '')) && 'الهاتف غير صالح',
      ].filter(Boolean) as string[];
      const e: Employee = { id: `p${start}-${i}`, no: start + i * 3, name, title, dept: dept as Dept, manager: null, salary: num(salary), allowance: num(allowance), joined: todayIso(), leaveBalance: 0, email: '', phone, docs: [] };
      return { e, errors };
    });
}

function PasteDialog({ nextNumber, onClose, onAdd }: { nextNumber: number; onClose: () => void; onAdd: (rows: Employee[]) => void }) {
  const [text, setText] = useState('');
  const rows = parseRows(text, nextNumber);
  const valid = rows.filter((r) => !r.errors.length).map((r) => r.e);
  return (
    <Dialog title="لصق من Excel" onClose={onClose}>
      <div className={k.stack}>
        <label className={k.field}>
          <span>الأعمدة: الاسم، المسمى، القسم، الأساسي، البدلات، الهاتف</span>
          <textarea className={`${k.input} ${k.pasteBox}`} rows={5} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <p className={`${k.small} ${k.muted}`}>الأقسام: {departments.join('، ')}</p>
        {rows.length > 0 && (
          <ul className={k.preview}>
            {rows.map((r) => (
              <li key={r.e.id}>
                <span>
                  {r.e.name || 'بلا اسم'} · {r.e.title} · {fmt(r.e.salary || 0)} ل.س
                </span>
                <span className={`${k.status} ${r.errors.length ? k.bad : k.ok}`}>{r.errors.length ? r.errors.join('، ') : 'صالح'}</span>
              </li>
            ))}
          </ul>
        )}
        <div className={k.row}>
          <button className={k.primary} disabled={!valid.length} onClick={() => onAdd(valid)}>
            {valid.length ? `إضافة ${valid.length === 2 ? 'موظفين' : headcountLabel(valid.length)}` : 'إضافة'}
          </button>
          <button type="button" className={k.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function LeaveForm({ employees, onClose, onSave }: { employees: Employee[]; onClose: () => void; onSave: (l: Leave) => void }) {
  const [f, setF] = useState({ emp: employees[1]?.id ?? '', type: 'annual' as LeaveType, from: addDays(todayIso(), 1), to: addDays(todayIso(), 2), note: '' });
  const count = workDays(f.from, f.to).length;
  const emp = employees.find((e) => e.id === f.emp);
  const [tried, setTried] = useState(false);
  const errors = {
    emp: emp ? '' : 'أضف موظفاً أولاً',
    from: f.from ? '' : 'اختر تاريخ البداية',
    to: !f.to ? 'اختر تاريخ النهاية' : !f.from ? '' : f.to < f.from ? 'تاريخ النهاية قبل البداية' : !count ? 'المدة كلها عطلة أسبوعية' : f.type === 'annual' && emp && emp.leaveBalance < count ? `الرصيد المتاح ${days(emp.leaveBalance)} فقط` : '',
  };
  const err = (text: string) => tried && text && <small className={k.bad}>{text}</small>;
  return (
    <Dialog title="طلب إجازة" onClose={onClose}>
      <form
        className={k.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!errors.emp && !errors.from && !errors.to) onSave({ id: uid(), ...f, status: 'pending' });
        }}
      >
        <div className={k.formGrid}>
          <label className={k.field}>
            <span>الموظف</span>
            <select className={k.input} value={f.emp} onChange={(e) => setF({ ...f, emp: e.target.value })} aria-invalid={tried && !!errors.emp}>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            {err(errors.emp)}
          </label>
          <label className={k.field}>
            <span>النوع</span>
            <select className={k.input} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as LeaveType })}>
              {(Object.keys(leaveLabel) as LeaveType[]).map((t) => (
                <option key={t} value={t}>
                  {leaveLabel[t]}
                </option>
              ))}
            </select>
          </label>
          <label className={k.field}>
            <span>من</span>
            <input className={k.input} type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} aria-invalid={tried && !!errors.from} />
            {err(errors.from)}
          </label>
          <label className={k.field}>
            <span>إلى</span>
            <input className={k.input} type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} aria-invalid={tried && !!errors.to} />
            {err(errors.to)}
          </label>
        </div>
        <label className={k.field}>
          <span>ملاحظة</span>
          <input className={k.input} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </label>
        {!errors.from && !errors.to && <p className={k.muted}>{`${days(count)} دون الجمعة والسبت`}</p>}
        <div className={k.row}>
          <button className={k.primary}>
            إرسال
          </button>
          <button type="button" className={k.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function CandidateForm({ onClose, onSave }: { onClose: () => void; onSave: (c: Candidate) => void }) {
  const [f, setF] = useState({ name: '', role: '', dept: 'الهندسة' as Dept, salary: '', source: 'موقع الشركة', phone: '', interview: '' });
  const [tried, setTried] = useState(false);
  const errors = {
    name: f.name.trim().length > 2 ? '' : 'اكتب اسم المرشح، ثلاثة أحرف على الأقل',
    role: f.role.trim().length > 1 ? '' : 'اكتب الوظيفة',
    salary: Number(f.salary) > 0 ? '' : 'اكتب راتباً أكبر من صفر',
  };
  const err = (text: string) => tried && text && <small className={k.bad}>{text}</small>;
  return (
    <Dialog title="مرشح جديد" onClose={onClose}>
      <form
        className={k.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!errors.name && !errors.role && !errors.salary) onSave({ id: uid(), name: f.name.trim(), role: f.role.trim(), dept: f.dept, stage: 0, salary: Number(f.salary) || 0, source: f.source, phone: f.phone.trim(), applied: t0, interview: f.interview });
        }}
      >
        <label className={k.field}>
          <span>الاسم</span>
          <input className={k.input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={tried && !!errors.name} />
          {err(errors.name)}
        </label>
        <div className={k.formGrid}>
          <label className={k.field}>
            <span>الوظيفة</span>
            <input className={k.input} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} aria-invalid={tried && !!errors.role} />
            {err(errors.role)}
          </label>
          <label className={k.field}>
            <span>القسم</span>
            <select className={k.input} value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value as Dept })}>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className={k.field}>
            <span>المصدر</span>
            <select className={k.input} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
              {['موقع الشركة', 'شبكة مهنية', 'إحالة موظف', 'معرض توظيف'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        <div className={k.formGrid}>
          <label className={k.field}>
            <span>الراتب المعروض (ل.س)</span>
            <input className={k.input} type="number" min={0} inputMode="numeric" value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} aria-invalid={tried && !!errors.salary} />
            {err(errors.salary)}
          </label>
          <label className={k.field}>
            <span>الهاتف</span>
            <input className={k.input} type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </label>
          <label className={k.field}>
            <span>موعد المقابلة</span>
            <input className={k.input} type="date" value={f.interview} onChange={(e) => setF({ ...f, interview: e.target.value })} />
          </label>
        </div>
        <div className={k.row}>
          <button className={k.primary}>
            إضافة
          </button>
          <button type="button" className={k.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}
