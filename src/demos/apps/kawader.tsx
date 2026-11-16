import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, monthName, shortDate, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, CountUp, Dialog, Link, s, Tag, Toast } from '../ui';
import k from './kawader.module.css';

/* ───────── البيانات التجريبية ───────── */
const COMPANY = 'مجموعة قاسيون للتقنية';
const departments = ['الإدارة', 'الهندسة', 'المبيعات', 'المالية', 'الموارد البشرية', 'الدعم الفني'] as const;
type Dept = (typeof departments)[number];
const deptColor: Record<Dept, string> = { الإدارة: '#1c1530', الهندسة: '#5b3cc4', المبيعات: '#f2675a', المالية: '#128a5b', 'الموارد البشرية': '#d99a1e', 'الدعم الفني': '#2b7bd6' };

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
const markTone = { present: 'ok', late: 'warn', remote: 'info', absent: 'bad' } as const;
const stages = ['تقدّم', 'مقابلة', 'عرض وظيفي', 'تعيين'] as const;
interface Candidate {
  id: string;
  name: string;
  role: string;
  dept: Dept;
  stage: number;
  salary: number;
  source: string;
}

const t0 = todayIso();
const E = (id: string, name: string, title: string, dept: Dept, manager: string | null, salary: number, allowance: number, joined: string, leaveBalance: number, user: string): Employee => ({
  id,
  name,
  title,
  dept,
  manager,
  salary,
  allowance,
  joined,
  leaveBalance,
  email: `${user}@qasioun.example`,
  phone: `09${String(30000000 + id.charCodeAt(1) * 7919).slice(0, 8)}`,
});
const seedEmployees: Employee[] = [
  E('e0', 'ديانا الصباغ', 'المديرة التنفيذية', 'الإدارة', null, 7_500_000, 900_000, '2018-04-01', 20, 'diana'),
  E('e1', 'رامي العلي', 'مدير الهندسة', 'الهندسة', 'e0', 5_200_000, 450_000, '2019-03-01', 14, 'rami'),
  E('e2', 'لين حداد', 'مطورة أنظمة خلفية', 'الهندسة', 'e1', 3_900_000, 300_000, '2022-07-10', 9, 'leen'),
  E('e8', 'كنان مرعي', 'مطور واجهات', 'الهندسة', 'e1', 3_400_000, 250_000, '2023-09-03', 12, 'kinan'),
  E('e3', 'مازن السيد', 'مدير المبيعات', 'المبيعات', 'e0', 4_100_000, 600_000, '2020-01-15', 18, 'mazen'),
  E('e7', 'فراس منصور', 'مندوب مبيعات', 'المبيعات', 'e3', 2_300_000, 400_000, '2024-09-12', 4, 'firas'),
  E('e4', 'هبة الزعبي', 'المديرة المالية', 'المالية', 'e0', 4_000_000, 350_000, '2021-02-20', 6, 'hiba'),
  E('e6', 'نور الخياط', 'مديرة الموارد البشرية', 'الموارد البشرية', 'e0', 3_600_000, 300_000, '2020-11-01', 12, 'nour'),
  E('e5', 'يزن درويش', 'أخصائي دعم', 'الدعم الفني', 'e1', 2_100_000, 150_000, '2024-05-05', 11, 'yazan'),
];
const seedLeaves: Leave[] = [
  { id: 'l1', emp: 'e2', type: 'annual', from: addDays(t0, 5), to: addDays(t0, 8), note: 'سفر عائلي', status: 'pending' },
  { id: 'l2', emp: 'e5', type: 'sick', from: addDays(t0, -3), to: addDays(t0, -2), note: 'تقرير طبي مرفق', status: 'approved' },
  { id: 'l3', emp: 'e7', type: 'unpaid', from: addDays(t0, 2), to: addDays(t0, 3), note: 'ظرف شخصي', status: 'pending' },
  { id: 'l4', emp: 'e8', type: 'annual', from: addDays(t0, 1), to: addDays(t0, 1), note: 'مراجعة دائرة رسمية', status: 'pending' },
];
const seedCandidates: Candidate[] = [
  { id: 'c1', name: 'سارة قاسم', role: 'مصممة UI/UX', dept: 'الهندسة', stage: 1, salary: 3_000_000, source: 'إحالة موظف' },
  { id: 'c2', name: 'أحمد شعبان', role: 'محاسب', dept: 'المالية', stage: 0, salary: 2_400_000, source: 'موقع الشركة' },
  { id: 'c3', name: 'ريما عيسى', role: 'أخصائية دعم', dept: 'الدعم الفني', stage: 2, salary: 2_000_000, source: 'LinkedIn' },
  { id: 'c4', name: 'عمر الحسن', role: 'مطور تطبيقات', dept: 'الهندسة', stage: 0, salary: 3_400_000, source: 'LinkedIn' },
  { id: 'c5', name: 'جنى الأيوبي', role: 'مندوبة مبيعات', dept: 'المبيعات', stage: 1, salary: 2_200_000, source: 'معرض توظيف' },
];
const seedAbsences: Record<string, number> = { e4: 1, e7: 2 };
const INSURANCE = 0.07;
const avaColors = ['#5b3cc4', '#f2675a', '#128a5b', '#2b7bd6', '#d99a1e', '#1c1530', '#b0397a'];
const avaColor = (name: string) => avaColors[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % avaColors.length];
const leaveDays = (l: Leave) => daysBetween(l.from, l.to) + 1;

const pages = ['dashboard', 'people', 'person', 'org', 'attendance', 'leaves', 'payroll', 'hiring'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { dashboard: 'الرئيسية', people: 'الموظفون', person: 'ملف موظف', org: 'الهيكل التنظيمي', attendance: 'الحضور', leaves: 'الإجازات', payroll: 'الرواتب', hiring: 'التوظيف' };

export default function Kawader() {
  const { page, param, go, href } = useRoute('kawader', pages, 'dashboard');
  const [employees, setEmployees] = usePersisted('kawader:employees2', seedEmployees);
  const [leaves, setLeaves] = usePersisted('kawader:leaves2', seedLeaves);
  const [today, setToday] = usePersisted<Record<string, Mark>>('kawader:today', { e0: 'present', e1: 'present', e3: 'late', e8: 'remote' });
  const [candidates, setCandidates] = usePersisted('kawader:candidates2', seedCandidates);
  const [approvedRun, setApprovedRun] = usePersisted<string | null>('kawader:payroll', null);
  const [dialog, setDialog] = useState<null | 'employee' | 'leave' | 'candidate'>(null);
  const [toast, show] = useToast();
  const byId = (id: string) => employees.find((e) => e.id === id);
  const person = page === 'person' ? byId(param) : undefined;
  useTitle(`${person?.name ?? pageTitle[page]} · كوادر`);

  const pending = leaves.filter((l) => l.status === 'pending' && employees.some((e) => e.id === l.emp));
  const month = new Date().getMonth();
  const runId = `${new Date().getFullYear()}-${month + 1}`;
  const marked = Object.keys(today).length;

  const payroll = useMemo(
    () =>
      employees.map((e) => {
        const absent = (seedAbsences[e.id] ?? 0) + (today[e.id] === 'absent' ? 1 : 0);
        const unpaid = leaves.filter((l) => l.emp === e.id && l.type === 'unpaid' && l.status === 'approved' && new Date(l.from).getMonth() === month).reduce((a, l) => a + leaveDays(l), 0);
        const deductions = Math.round(((absent + unpaid) * e.salary) / 30);
        const insurance = Math.round(e.salary * INSURANCE);
        return { e, absent, unpaid, deductions, insurance, net: e.salary + e.allowance - deductions - insurance };
      }),
    [employees, leaves, today, month],
  );
  const total = payroll.reduce((a, p) => a + p.net, 0);

  const decide = (l: Leave, status: 'approved' | 'rejected') => {
    const e = byId(l.emp)!;
    if (status === 'approved' && l.type === 'annual') {
      if (e.leaveBalance < leaveDays(l)) return show(`رصيد ${e.name} (${e.leaveBalance} يوم) لا يكفي`, 'err');
      setEmployees((all) => all.map((x) => (x.id === e.id ? { ...x, leaveBalance: x.leaveBalance - leaveDays(l) } : x)));
    }
    setLeaves((all) => all.map((x) => (x.id === l.id ? { ...x, status } : x)));
    if (approvedRun === runId && l.type === 'unpaid') setApprovedRun(null);
    show(status === 'approved' ? `اعتُمدت إجازة ${e.name}${l.type === 'unpaid' ? ' وانعكست على المسير' : ''}` : 'رُفض الطلب');
  };

  const L = ({ to, p, children, className, style }: { to: Page; p?: string; children: ReactNode; className?: string; style?: CSSProperties }) => (
    <Link to={href(to, p)} go={() => go(to, p)} className={className} style={style} current={page === to || (to === 'people' && page === 'person')}>
      {children}
    </Link>
  );
  const Person = ({ e, sub }: { e: Employee; sub?: ReactNode }) => (
    <L to="person" p={e.id} className={k.person}>
      <span className={k.ava} style={{ background: avaColor(e.name) }}>
        {e.name[0]}
      </span>
      <span>
        <b>{e.name}</b>
        <span className={s.small} style={{ display: 'block', color: 'var(--text-muted)' }}>
          {sub ?? e.title}
        </span>
      </span>
    </L>
  );

  const nav: { id: Page; label: string; icon: IconName; count?: number }[] = [
    { id: 'dashboard', label: 'الرئيسية', icon: 'grid' },
    { id: 'people', label: 'الموظفون', icon: 'users' },
    { id: 'org', label: 'الهيكل', icon: 'sliders' },
    { id: 'attendance', label: 'الحضور', icon: 'clock', count: employees.length - marked },
    { id: 'leaves', label: 'الإجازات', icon: 'plane', count: pending.length },
    { id: 'payroll', label: 'الرواتب', icon: 'money' },
    { id: 'hiring', label: 'التوظيف', icon: 'briefcase' },
  ];

  const headcount = departments.map((d) => ({ d, n: employees.filter((e) => e.dept === d).length, cost: employees.filter((e) => e.dept === d).reduce((a, e) => a + e.salary + e.allowance, 0) }));
  const maxCost = Math.max(...headcount.map((h) => h.cost));

  return (
    <div className={k.theme}>
      <nav className={k.rail} aria-label="الأقسام">
        <span className={k.logo}>
          <i>ك</i> كوادر
        </span>
        <span className={k.railLabel}>الإدارة</span>
        {nav.map((n) => (
          <L key={n.id} to={n.id}>
            <Icon name={n.icon} size={20} />
            {n.label}
            {!!n.count && <em>{n.count}</em>}
          </L>
        ))}
      </nav>
      <div className={k.body}>
        <header className={k.topbar}>
          <span className={k.company}>
            {COMPANY}
          </span>
          <GlobalSearch employees={employees} onPick={(id) => go('person', id)} />
          <div className={k.me}>
            <button className={s.btn} style={{ padding: 8, borderRadius: 9 }} aria-label="الإشعارات" onClick={() => go('leaves')}>
              <Icon name="bell" />
            </button>
            <span className={k.ava} style={{ background: avaColor('نور الخياط') }}>
              ن
            </span>
            <span className={k.meText}>
              <b style={{ display: 'block', color: 'var(--text-strong)' }}>نور الخياط</b>
              <span className={s.small} style={{ color: 'var(--text-muted)' }}>
                مديرة الموارد البشرية
              </span>
            </span>
          </div>
        </header>

        <main className={`${k.page} ${s.enter}`} key={page + param}>
          {page === 'dashboard' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>صباح الخير، نور</h1>
                  <p>
                    {new Date().toLocaleDateString('ar-SY-u-nu-latn', { dateStyle: 'full' })} · {pending.length} طلبات بانتظار قرارك
                  </p>
                </div>
                <div className={s.row}>
                  <button className={s.btn} onClick={() => setDialog('leave')}>
                    طلب إجازة
                  </button>
                  <button className={s.btnPrimary} onClick={() => setDialog('employee')}>
                    + موظف جديد
                  </button>
                </div>
              </div>
              <div className={k.grid4}>
                {[
                  { icon: 'users' as IconName, label: 'إجمالي الموظفين', value: employees.length, c: '#5b3cc4' },
                  { icon: 'clock' as IconName, label: 'حاضرون اليوم', value: `${Object.values(today).filter((m) => m !== 'absent').length}/${employees.length}`, c: '#128a5b' },
                  { icon: 'plane' as IconName, label: 'طلبات إجازة معلّقة', value: pending.length, c: '#f2675a' },
                  { icon: 'money' as IconName, label: `مسير ${monthName(month)}`, value: total, c: '#d99a1e' },
                ].map((m) => (
                  <div key={m.label} className={`${k.card} ${k.metric}`}>
                    <span style={{ background: `${m.c}18`, color: m.c }}>
                      <Icon name={m.icon} size={22} />
                    </span>
                    <div>
                      <small>{m.label}</small>
                      <b className={s.num}>{typeof m.value === 'number' ? <CountUp value={m.value} /> : m.value}</b>
                    </div>
                  </div>
                ))}
              </div>
              <div className={k.grid2}>
                <div className={k.card}>
                  <h2>
                    تكلفة الرواتب حسب القسم <L to="payroll">المسير</L>
                  </h2>
                  <div className={s.stack} style={{ gap: 12 }}>
                    {headcount
                      .filter((h) => h.n)
                      .map((h) => (
                        <div key={h.d} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 110px', alignItems: 'center', gap: 10 }}>
                          <span>
                            {h.d} <span className={s.muted}>({h.n})</span>
                          </span>
                          <div style={{ height: 14, borderRadius: 4, background: 'var(--bg-alt)', overflow: 'hidden' }}>
                            <i style={{ display: 'block', height: '100%', width: `${(h.cost / maxCost) * 100}%`, background: deptColor[h.d], borderRadius: 4, transformOrigin: 'right', animation: 'barGrowK 900ms cubic-bezier(0.16,1,0.3,1) both' }} />
                          </div>
                          <span className={`${s.num} ${s.small}`}>{fmt(h.cost)}</span>
                        </div>
                      ))}
                  </div>
                </div>
                <div className={k.card}>
                  <h2>
                    بانتظار موافقتك <L to="leaves">الكل</L>
                  </h2>
                  {pending.length === 0 && <p className={s.muted}>لا شيء معلّق 🎉</p>}
                  <ul className={s.list}>
                    {pending.map((l) => {
                      const e = byId(l.emp)!;
                      return (
                        <li key={l.id} style={{ flexWrap: 'wrap' }}>
                          <div className={s.grow}>
                            <Person e={e} sub={`إجازة ${leaveLabel[l.type]} · ${leaveDays(l)} أيام من ${shortDate(l.from)}`} />
                          </div>
                          <button className={`${s.btnPrimary} ${s.sm}`} onClick={() => decide(l, 'approved')}>
                            موافقة
                          </button>
                          <button className={`${s.btn} ${s.sm}`} onClick={() => decide(l, 'rejected')}>
                            رفض
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
              <div className={k.grid2}>
                <div className={k.card}>
                  <h2>
                    مسار التوظيف <L to="hiring">اللوحة</L>
                  </h2>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                    {stages.map((st, i) => (
                      <div key={st} style={{ textAlign: 'center', padding: 12, borderRadius: 10, background: 'var(--bg-alt)' }}>
                        <b className={s.num} style={{ fontSize: '1.4rem', color: 'var(--text-strong)', display: 'block' }}>
                          {candidates.filter((c) => c.stage === i).length}
                        </b>
                        <span className={s.small}>{st}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className={k.card}>
                  <h2>ذكرى التعيين هذا الشهر</h2>
                  <ul className={s.list}>
                    {employees
                      .filter((e) => new Date(e.joined).getMonth() === month || e.id === 'e6')
                      .slice(0, 3)
                      .map((e) => (
                        <li key={e.id}>
                          <div className={s.grow}>
                            <Person e={e} sub={`${new Date().getFullYear() - new Date(e.joined).getFullYear()} سنوات في الشركة`} />
                          </div>
                          <span>🎉</span>
                        </li>
                      ))}
                  </ul>
                </div>
              </div>
            </>
          )}

          {page === 'people' && <People employees={employees} person={(e) => <Person e={e} />} onAdd={() => setDialog('employee')} />}

          {page === 'person' &&
            (person ? (
              <Profile
                e={person}
                manager={person.manager ? byId(person.manager) : undefined}
                reports={employees.filter((x) => x.manager === person.id)}
                leaves={leaves.filter((l) => l.emp === person.id)}
                pay={payroll.find((p) => p.e.id === person.id)!}
                mark={today[person.id]}
                person={(e) => <Person e={e} />}
                back={<L to="people">← كل الموظفين</L>}
              />
            ) : (
              <p className={s.empty}>لا يوجد موظف بهذا الرقم.</p>
            ))}

          {page === 'org' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>الهيكل التنظيمي</h1>
                  <p>يُبنى تلقائياً من حقل «المدير المباشر» في ملف كل موظف.</p>
                </div>
              </div>
              <div className={k.card}>
                <div className={k.org}>
                  {[employees.filter((e) => !e.manager), employees.filter((e) => e.manager && !byId(e.manager)?.manager), employees.filter((e) => e.manager && byId(e.manager)?.manager)].map((row, i) => (
                    <div key={i} className={k.orgRow}>
                      {row.map((e) => (
                        <L key={e.id} to="person" p={e.id} className={`${k.orgNode} ${i === 0 ? k.orgRoot : ''}`} style={{ borderTopColor: deptColor[e.dept] }}>
                          <span className={k.ava} style={{ background: avaColor(e.name), margin: '0 auto 6px' }}>
                            {e.name[0]}
                          </span>
                          <b style={{ display: 'block', color: 'var(--text-strong)' }}>{e.name}</b>
                          <span className={s.small} style={{ color: 'var(--text-muted)' }}>
                            {e.title}
                          </span>
                          {i > 0 && e.manager && (
                            <span className={s.small} style={{ display: 'block', color: 'var(--text-muted)', marginTop: 4 }}>
                              يتبع: {byId(e.manager)?.name}
                            </span>
                          )}
                        </L>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {page === 'attendance' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>حضور اليوم</h1>
                  <p>{shortDate(t0)} · الغياب يُخصم من المسير بأجر يوم (الراتب ÷ 30)</p>
                </div>
                <button
                  className={s.btn}
                  onClick={() => {
                    setToday((m) => Object.fromEntries(employees.map((e) => [e.id, m[e.id] ?? 'present'])));
                    show('سُجّل الباقون حاضرين');
                  }}
                >
                  تسجيل الباقين حاضرين
                </button>
              </div>
              <div className={k.tableCard}>
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th>الموظف</th>
                      <th>القسم</th>
                      <th>الحالة</th>
                      <th>تسجيل</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.map((e) => (
                      <tr key={e.id}>
                        <td>
                          <Person e={e} />
                        </td>
                        <td>{e.dept}</td>
                        <td>{today[e.id] ? <Tag t={markTone[today[e.id]]}>{markLabel[today[e.id]]}</Tag> : <span className={s.muted}>لم يُسجّل</span>}</td>
                        <td>
                          <div className={s.segmented}>
                            {(Object.keys(markLabel) as Mark[]).map((m) => (
                              <button key={m} aria-pressed={today[e.id] === m} onClick={() => setToday({ ...today, [e.id]: m })}>
                                {markLabel[m]}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {page === 'leaves' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>الإجازات</h1>
                  <p>السنوية تُخصم من الرصيد، وبلا راتب تُخصم من المسير تلقائياً.</p>
                </div>
                <button className={s.btnPrimary} onClick={() => setDialog('leave')}>
                  + طلب إجازة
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
                            <Person e={e} sub={`الرصيد: ${e.leaveBalance} يوم`} />
                          </td>
                          <td>{leaveLabel[l.type]}</td>
                          <td>
                            {shortDate(l.from)} ← {shortDate(l.to)} <span className={s.muted}>({leaveDays(l)} أيام)</span>
                          </td>
                          <td className={s.muted}>{l.note || '—'}</td>
                          <td>
                            {l.status === 'pending' ? (
                              <div className={s.row}>
                                <button className={`${s.btnPrimary} ${s.sm}`} onClick={() => decide(l, 'approved')}>
                                  موافقة
                                </button>
                                <button className={`${s.btn} ${s.sm}`} onClick={() => decide(l, 'rejected')}>
                                  رفض
                                </button>
                              </div>
                            ) : (
                              <Tag t={l.status === 'approved' ? 'ok' : 'bad'}>{l.status === 'approved' ? 'معتمدة' : 'مرفوضة'}</Tag>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {page === 'payroll' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>مسير رواتب {monthName(month)}</h1>
                  <p>تأمينات اجتماعية {Math.round(INSURANCE * 100)}% · خصم الغياب والإجازة بلا راتب بأجر اليوم</p>
                </div>
                <div className={s.row}>
                  <button className={s.btn} onClick={() => exportCsv(payroll)}>
                    تصدير CSV
                  </button>
                  {approvedRun === runId ? (
                    <Tag t="ok">معتمد ✓</Tag>
                  ) : (
                    <button className={s.btnPrimary} onClick={() => (setApprovedRun(runId), show(`اعتُمد المسير: ${fmt(total)} ل.س`))}>
                      اعتماد المسير
                    </button>
                  )}
                </div>
              </div>
              <div className={k.tableCard}>
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th>الموظف</th>
                      <th>الأساسي</th>
                      <th>البدلات</th>
                      <th>أيام الخصم</th>
                      <th>الخصومات</th>
                      <th>التأمينات</th>
                      <th>الصافي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payroll.map((p) => (
                      <tr key={p.e.id}>
                        <td>
                          <Person e={p.e} />
                        </td>
                        <td className={s.num}>{fmt(p.e.salary)}</td>
                        <td className={s.num}>{fmt(p.e.allowance)}</td>
                        <td>
                          {p.absent + p.unpaid ? (
                            <Tag t="warn">
                              {[p.absent && `${p.absent} غياب`, p.unpaid && `${p.unpaid} بلا راتب`].filter(Boolean).join(' · ')}
                            </Tag>
                          ) : (
                            <span className={s.muted}>—</span>
                          )}
                        </td>
                        <td className={s.num}>{p.deductions ? `−${fmt(p.deductions)}` : '0'}</td>
                        <td className={s.num}>−{fmt(p.insurance)}</td>
                        <td className={s.num}>
                          <b>{fmt(p.net)}</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={6}>الإجمالي</td>
                      <td className={s.num}>{fmt(total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}

          {page === 'hiring' && (
            <>
              <div className={k.head}>
                <div>
                  <h1>التوظيف</h1>
                  <p>انقل المرشح بين المراحل؛ عند «تعيين» يُنشأ ملف الموظف تلقائياً.</p>
                </div>
                <button className={s.btnPrimary} onClick={() => setDialog('candidate')}>
                  + مرشح
                </button>
              </div>
              <div className={k.board}>
                {stages.map((st, i) => {
                  const list = candidates.filter((c) => c.stage === i);
                  return (
                    <div key={st} className={k.column}>
                      <header>
                        <span>{st}</span>
                        <span className={s.muted}>{list.length}</span>
                      </header>
                      {list.map((c) => (
                        <div key={c.id} className={k.ticket}>
                          <div className={s.row} style={{ flexWrap: 'nowrap' }}>
                            <span className={k.ava} style={{ background: avaColor(c.name) }}>
                              {c.name[0]}
                            </span>
                            <div>
                              <b style={{ color: 'var(--text-strong)' }}>{c.name}</b>
                              <div className={s.small} style={{ color: 'var(--text-muted)' }}>
                                {c.role}
                              </div>
                            </div>
                          </div>
                          <div className={s.row} style={{ marginTop: 8, gap: 6 }}>
                            <span className={s.tag} style={{ color: deptColor[c.dept] }}>
                              {c.dept}
                            </span>
                            <span className={s.small} style={{ color: 'var(--text-muted)' }}>
                              {c.source}
                            </span>
                          </div>
                          {i < 3 && (
                            <div className={s.row} style={{ marginTop: 10 }}>
                              <button
                                className={`${s.btnPrimary} ${s.sm}`}
                                onClick={() => {
                                  const next = i + 1;
                                  setCandidates((all) => all.map((x) => (x.id === c.id ? { ...x, stage: next } : x)));
                                  if (next === 3) {
                                    const id = uid();
                                    const head = employees.find((e) => e.dept === c.dept && e.manager === 'e0');
                                    setEmployees((all) => [...all, { id, name: c.name, title: c.role, dept: c.dept, manager: head?.id ?? 'e0', salary: c.salary, allowance: 150_000, joined: t0, leaveBalance: 0, email: `new.${id}@qasioun.example`, phone: '0900000000' }]);
                                    show(`عُيّن ${c.name} وأُنشئ ملفه`);
                                  }
                                }}
                              >
                                {i === 2 ? 'تعيين ✓' : `${stages[i + 1]} ←`}
                              </button>
                              <button className={`${s.btn} ${s.sm}`} onClick={() => setCandidates((all) => all.filter((x) => x.id !== c.id))}>
                                استبعاد
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </main>
      </div>

      {dialog === 'employee' && (
        <EmployeeForm
          employees={employees}
          onClose={() => setDialog(null)}
          onSave={(e) => {
            setEmployees((all) => [...all, e]);
            setDialog(null);
            show(`أُضيف ${e.name}`);
            go('person', e.id);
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
      <Toast toast={toast} />
    </div>
  );
}

function GlobalSearch({ employees, onPick }: { employees: Employee[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const hits = q.trim() ? employees.filter((e) => e.name.includes(q.trim()) || e.title.includes(q.trim()) || e.dept.includes(q.trim())).slice(0, 6) : [];
  return (
    <div className={k.search}>
      <Icon name="search" />
      <input placeholder="ابحث عن موظف، قسم، أو مسمى…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
      {hits.length > 0 && (
        <div className={k.results}>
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
              <span className={k.ava} style={{ background: avaColor(e.name), width: 28, height: 28 }}>
                {e.name[0]}
              </span>
              <span>
                <b>{e.name}</b> <span className={s.muted}>· {e.title}</span>
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function People({ employees, person, onAdd }: { employees: Employee[]; person: (e: Employee) => ReactNode; onAdd: () => void }) {
  const [query, setQuery] = useState('');
  const [dept, setDept] = useState<Dept | ''>('');
  const shown = employees.filter((e) => (!dept || e.dept === dept) && (!query || e.name.includes(query) || e.title.includes(query)));
  return (
    <>
      <div className={k.head}>
        <div>
          <h1>الموظفون</h1>
          <p>
            {employees.length} موظفاً في {new Set(employees.map((e) => e.dept)).size} أقسام
          </p>
        </div>
        <button className={s.btnPrimary} onClick={onAdd}>
          + موظف جديد
        </button>
      </div>
      <div className={s.row}>
        <input className={s.input} style={{ maxWidth: 260 }} placeholder="تصفية بالاسم أو المسمى" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className={k.tabs} style={{ border: 0 }}>
          <button aria-pressed={dept === ''} onClick={() => setDept('')}>
            الكل
          </button>
          {departments.map((d) => (
            <button key={d} aria-pressed={dept === d} onClick={() => setDept(d)}>
              {d}
            </button>
          ))}
        </div>
      </div>
      <div className={k.tableCard}>
        <table className={k.table}>
          <thead>
            <tr>
              <th>الموظف</th>
              <th>القسم</th>
              <th>تاريخ التعيين</th>
              <th>رصيد الإجازات</th>
              <th>الراتب الأساسي</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.id}>
                <td>{person(e)}</td>
                <td>
                  <span className={s.tag} style={{ color: deptColor[e.dept] }}>
                    {e.dept}
                  </span>
                </td>
                <td className={s.num}>{e.joined}</td>
                <td>
                  <Tag t={e.leaveBalance < 5 ? 'warn' : 'ok'}>{e.leaveBalance} يوم</Tag>
                </td>
                <td className={s.num}>{fmt(e.salary)}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className={s.muted}>
                  لا نتائج.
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
}: {
  e: Employee;
  manager?: Employee;
  reports: Employee[];
  leaves: Leave[];
  pay: { deductions: number; insurance: number; net: number };
  mark?: Mark;
  person: (e: Employee) => ReactNode;
  back: ReactNode;
}) {
  const [tab, setTab] = useState<'overview' | 'leave' | 'pay' | 'docs'>('overview');
  const years = Math.max(0, new Date().getFullYear() - new Date(e.joined).getFullYear());
  return (
    <>
      <div className={s.small}>{back}</div>
      <div className={k.profileHead}>
        <span className={k.ava} style={{ background: avaColor(e.name) }}>
          {e.name[0]}
        </span>
        <div style={{ flex: 1 }}>
          <h1>{e.name}</h1>
          <p>
            {e.title} · {e.dept} · منذ {years || 'أقل من'} {years === 1 ? 'سنة' : years ? 'سنوات' : 'سنة'}
          </p>
        </div>
        {mark && (
          <span className={s.tag} style={{ color: '#fff', borderColor: 'rgb(255 255 255 / .5)' }}>
            اليوم: {markLabel[mark]}
          </span>
        )}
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
        <div className={k.grid2}>
          <div className={k.card}>
            <h2>المعلومات الوظيفية</h2>
            <ul className={s.list}>
              {[
                ['البريد', <span dir="ltr">{e.email}</span>],
                ['الهاتف', <span className={s.num}>{e.phone}</span>],
                ['تاريخ التعيين', <span className={s.num}>{e.joined}</span>],
                ['رصيد الإجازات', `${e.leaveBalance} يوم`],
              ].map(([k2, v], i) => (
                <li key={i}>
                  <span className={s.grow} style={{ color: 'var(--text-muted)' }}>
                    {k2}
                  </span>
                  <b>{v}</b>
                </li>
              ))}
            </ul>
          </div>
          <div className={k.card}>
            <h2>الفريق</h2>
            {manager && (
              <>
                <p className={s.small} style={{ color: 'var(--text-muted)', marginBottom: 6 }}>
                  المدير المباشر
                </p>
                {person(manager)}
              </>
            )}
            {reports.length > 0 && (
              <>
                <p className={s.small} style={{ color: 'var(--text-muted)', margin: '14px 0 6px' }}>
                  يتبع له ({reports.length})
                </p>
                <div className={s.stack} style={{ gap: 8 }}>
                  {reports.map((r) => (
                    <div key={r.id}>{person(r)}</div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {tab === 'leave' && (
        <div className={k.card}>
          <h2>سجل الإجازات</h2>
          <div style={{ marginBottom: 14 }}>
            <div className={s.spread} style={{ marginBottom: 6 }}>
              <span>الرصيد المتبقي</span>
              <b>{e.leaveBalance} / 21 يوم</b>
            </div>
            <Bar value={(e.leaveBalance / 21) * 100} />
          </div>
          {leaves.length === 0 ? (
            <p className={s.muted}>لا إجازات مسجلة.</p>
          ) : (
            <ul className={s.list}>
              {leaves.map((l) => (
                <li key={l.id}>
                  <span className={s.grow}>
                    {leaveLabel[l.type]} · {shortDate(l.from)} ← {shortDate(l.to)}
                  </span>
                  <Tag t={l.status === 'approved' ? 'ok' : l.status === 'pending' ? 'warn' : 'bad'}>{l.status === 'approved' ? 'معتمدة' : l.status === 'pending' ? 'معلّقة' : 'مرفوضة'}</Tag>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {tab === 'pay' && (
        <div className={k.card}>
          <h2>قسيمة راتب {monthName(new Date().getMonth())}</h2>
          <ul className={s.list}>
            {[
              ['الراتب الأساسي', fmt(e.salary)],
              ['البدلات', `+${fmt(e.allowance)}`],
              ['خصم الغياب والإجازات', `−${fmt(pay.deductions)}`],
              ['التأمينات الاجتماعية', `−${fmt(pay.insurance)}`],
            ].map(([a, b]) => (
              <li key={a}>
                <span className={s.grow}>{a}</span>
                <span className={s.num}>{b}</span>
              </li>
            ))}
            <li>
              <b className={s.grow}>الصافي</b>
              <b className={s.num} style={{ fontSize: '1.2rem', color: 'var(--violet)' }}>
                {fmt(pay.net)} ل.س
              </b>
            </li>
          </ul>
        </div>
      )}
      {tab === 'docs' && (
        <div className={k.card}>
          <h2>المستندات</h2>
          <ul className={s.list}>
            {['عقد العمل', 'صورة الهوية', 'الشهادة الجامعية', 'شهادة الخبرة السابقة'].map((d, i) => (
              <li key={d}>
                <Icon name="doc" style={{ color: 'var(--violet)' }} />
                <span className={s.grow}>
                  {d}.pdf
                  <span className={s.small} style={{ display: 'block', color: 'var(--text-muted)' }}>
                    رُفع {shortDate(addDays(e.joined, i * 2))}
                  </span>
                </span>
                <Tag t="ok">مُتحقَّق</Tag>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function exportCsv(rows: { e: Employee; deductions: number; insurance: number; net: number }[]) {
  const lines = [['الموظف', 'القسم', 'الأساسي', 'البدلات', 'الخصومات', 'التأمينات', 'الصافي'], ...rows.map((r) => [r.e.name, r.e.dept, r.e.salary, r.e.allowance, r.deductions, r.insurance, r.net])];
  const blob = new Blob(['﻿' + lines.map((l) => l.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'payroll.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function EmployeeForm({ employees, onClose, onSave }: { employees: Employee[]; onClose: () => void; onSave: (e: Employee) => void }) {
  const [f, setF] = useState({ name: '', title: '', dept: 'الهندسة' as Dept, salary: '2500000', manager: 'e1' });
  const ok = f.name.trim().length > 2 && f.title.trim().length > 1 && Number(f.salary) > 0;
  return (
    <Dialog title="موظف جديد" onClose={onClose}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          const id = uid();
          if (ok) onSave({ id, name: f.name.trim(), title: f.title.trim(), dept: f.dept, manager: f.manager, salary: Number(f.salary), allowance: 0, joined: todayIso(), leaveBalance: 0, email: `new.${id}@qasioun.example`, phone: '0900000000' });
        }}
      >
        <label className={s.field}>
          <span>الاسم الكامل</span>
          <input className={s.input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </label>
        <label className={s.field}>
          <span>المسمى الوظيفي</span>
          <input className={s.input} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </label>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>القسم</span>
            <select className={s.input} value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value as Dept })}>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>المدير المباشر</span>
            <select className={s.input} value={f.manager} onChange={(e) => setF({ ...f, manager: e.target.value })}>
              {employees.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>الراتب الأساسي</span>
            <input className={s.input} dir="ltr" type="number" min={0} value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} />
          </label>
        </div>
        <div className={s.row}>
          <button className={s.btnPrimary} disabled={!ok}>
            حفظ
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function LeaveForm({ employees, onClose, onSave }: { employees: Employee[]; onClose: () => void; onSave: (l: Leave) => void }) {
  const [f, setF] = useState({ emp: employees[1]?.id ?? '', type: 'annual' as LeaveType, from: addDays(todayIso(), 1), to: addDays(todayIso(), 2), note: '' });
  const days = daysBetween(f.from, f.to) + 1;
  const emp = employees.find((e) => e.id === f.emp);
  const error = days < 1 ? 'تاريخ النهاية قبل البداية' : f.type === 'annual' && emp && emp.leaveBalance < days ? `الرصيد المتاح ${emp.leaveBalance} يوم فقط` : null;
  return (
    <Dialog title="طلب إجازة" onClose={onClose}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (!error) onSave({ id: uid(), ...f, status: 'pending' });
        }}
      >
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>الموظف</span>
            <select className={s.input} value={f.emp} onChange={(e) => setF({ ...f, emp: e.target.value })}>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>النوع</span>
            <select className={s.input} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as LeaveType })}>
              {(Object.keys(leaveLabel) as LeaveType[]).map((t) => (
                <option key={t} value={t}>
                  {leaveLabel[t]}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>من</span>
            <input className={s.input} type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
          </label>
          <label className={s.field}>
            <span>إلى</span>
            <input className={s.input} type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
          </label>
        </div>
        <label className={s.field}>
          <span>ملاحظة</span>
          <input className={s.input} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </label>
        <p className={error ? s.bad : s.muted}>{error ?? `${days} أيام`}</p>
        <div className={s.row}>
          <button className={s.btnPrimary} disabled={!!error}>
            إرسال
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function CandidateForm({ onClose, onSave }: { onClose: () => void; onSave: (c: Candidate) => void }) {
  const [f, setF] = useState({ name: '', role: '', dept: 'الهندسة' as Dept, salary: '2500000', source: 'موقع الشركة' });
  const ok = f.name.trim().length > 2 && f.role.trim().length > 1;
  return (
    <Dialog title="مرشح جديد" onClose={onClose}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onSave({ id: uid(), name: f.name.trim(), role: f.role.trim(), dept: f.dept, stage: 0, salary: Number(f.salary) || 0, source: f.source });
        }}
      >
        <label className={s.field}>
          <span>الاسم</span>
          <input className={s.input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </label>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>الوظيفة</span>
            <input className={s.input} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} />
          </label>
          <label className={s.field}>
            <span>القسم</span>
            <select className={s.input} value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value as Dept })}>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>المصدر</span>
            <select className={s.input} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
              {['موقع الشركة', 'LinkedIn', 'إحالة موظف', 'معرض توظيف'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        <div className={s.row}>
          <button className={s.btnPrimary} disabled={!ok}>
            إضافة
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}
