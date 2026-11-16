import { useMemo, useState } from 'react';
import { addDays, daysBetween, fmt, monthName, shortDate, todayIso, uid, usePersisted, useToast } from '../kit';
import { AppLayout, Avatar, Dialog, PageHead, s, Stat, Tag, Toast } from '../ui';

/* ───────── البيانات التجريبية ───────── */
const departments = ['الهندسة', 'المبيعات', 'المالية', 'الموارد البشرية', 'الدعم الفني'] as const;
type Dept = (typeof departments)[number];

interface Employee {
  id: string;
  name: string;
  title: string;
  dept: Dept;
  salary: number;
  allowance: number;
  joined: string;
  leaveBalance: number;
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
type Mark = 'present' | 'late' | 'absent';
const markLabel: Record<Mark, string> = { present: 'حاضر', late: 'متأخر', absent: 'غائب' };
const stages = ['تقدّم', 'مقابلة', 'عرض وظيفي', 'تعيين'] as const;
interface Candidate {
  id: string;
  name: string;
  role: string;
  dept: Dept;
  stage: number;
  salary: number;
}

const t0 = todayIso();
const seedEmployees: Employee[] = [
  { id: 'e1', name: 'رامي العلي', title: 'مهندس واجهات أول', dept: 'الهندسة', salary: 4_200_000, allowance: 350_000, joined: '2021-03-01', leaveBalance: 14 },
  { id: 'e2', name: 'لين حداد', title: 'مطورة أنظمة خلفية', dept: 'الهندسة', salary: 3_900_000, allowance: 300_000, joined: '2022-07-10', leaveBalance: 9 },
  { id: 'e3', name: 'مازن السيد', title: 'مدير مبيعات', dept: 'المبيعات', salary: 3_600_000, allowance: 500_000, joined: '2020-01-15', leaveBalance: 18 },
  { id: 'e4', name: 'هبة الزعبي', title: 'محاسبة', dept: 'المالية', salary: 2_800_000, allowance: 200_000, joined: '2023-02-20', leaveBalance: 6 },
  { id: 'e5', name: 'يزن درويش', title: 'أخصائي دعم', dept: 'الدعم الفني', salary: 2_100_000, allowance: 150_000, joined: '2024-05-05', leaveBalance: 11 },
  { id: 'e6', name: 'نور الخياط', title: 'أخصائية توظيف', dept: 'الموارد البشرية', salary: 2_600_000, allowance: 180_000, joined: '2022-11-01', leaveBalance: 12 },
  { id: 'e7', name: 'فراس منصور', title: 'مندوب مبيعات', dept: 'المبيعات', salary: 2_300_000, allowance: 400_000, joined: '2024-09-12', leaveBalance: 4 },
];
const seedLeaves: Leave[] = [
  { id: 'l1', emp: 'e2', type: 'annual', from: addDays(t0, 5), to: addDays(t0, 8), note: 'سفر عائلي', status: 'pending' },
  { id: 'l2', emp: 'e5', type: 'sick', from: addDays(t0, -3), to: addDays(t0, -2), note: 'تقرير طبي مرفق', status: 'approved' },
  { id: 'l3', emp: 'e7', type: 'unpaid', from: addDays(t0, 2), to: addDays(t0, 3), note: 'ظرف شخصي', status: 'pending' },
];
const seedCandidates: Candidate[] = [
  { id: 'c1', name: 'سارة قاسم', role: 'مصممة UI/UX', dept: 'الهندسة', stage: 1, salary: 3_000_000 },
  { id: 'c2', name: 'أحمد شعبان', role: 'محاسب', dept: 'المالية', stage: 0, salary: 2_400_000 },
  { id: 'c3', name: 'ريما عيسى', role: 'أخصائية دعم', dept: 'الدعم الفني', stage: 2, salary: 2_000_000 },
  { id: 'c4', name: 'عمر الحسن', role: 'مطور تطبيقات', dept: 'الهندسة', stage: 0, salary: 3_400_000 },
];
/** غيابات الشهر السابقة لليوم (تجريبية) */
const seedAbsences: Record<string, number> = { e4: 1, e7: 2 };
const INSURANCE = 0.07;

type Tab = 'people' | 'attendance' | 'leaves' | 'payroll' | 'hiring';
const leaveDays = (l: Leave) => daysBetween(l.from, l.to) + 1;

export default function Kawader() {
  const [tab, setTab] = useState<Tab>('people');
  const [employees, setEmployees] = usePersisted('kawader:employees', seedEmployees);
  const [leaves, setLeaves] = usePersisted('kawader:leaves', seedLeaves);
  const [today, setToday] = usePersisted<Record<string, Mark>>('kawader:today', { e1: 'present', e3: 'late' });
  const [candidates, setCandidates] = usePersisted('kawader:candidates', seedCandidates);
  const [approvedRun, setApprovedRun] = usePersisted<string | null>('kawader:payroll', null);
  const [query, setQuery] = useState('');
  const [dept, setDept] = useState<Dept | ''>('');
  const [dialog, setDialog] = useState<null | 'employee' | 'leave' | 'candidate'>(null);
  const [profile, setProfile] = useState<string | null>(null);
  const [toast, show] = useToast();

  const byId = (id: string) => employees.find((e) => e.id === id)!;
  const pending = leaves.filter((l) => l.status === 'pending');
  const month = new Date().getMonth();
  const runId = `${new Date().getFullYear()}-${month + 1}`;

  const payroll = useMemo(
    () =>
      employees.map((e) => {
        const absent = (seedAbsences[e.id] ?? 0) + (today[e.id] === 'absent' ? 1 : 0);
        const unpaid = leaves
          .filter((l) => l.emp === e.id && l.type === 'unpaid' && l.status === 'approved' && new Date(l.from).getMonth() === month)
          .reduce((a, l) => a + leaveDays(l), 0);
        const daily = e.salary / 30;
        const deductions = Math.round((absent + unpaid) * daily);
        const insurance = Math.round(e.salary * INSURANCE);
        return { e, absent, unpaid, deductions, insurance, net: e.salary + e.allowance - deductions - insurance };
      }),
    [employees, leaves, today, month],
  );
  const total = payroll.reduce((a, p) => a + p.net, 0);

  const decide = (l: Leave, status: 'approved' | 'rejected') => {
    if (status === 'approved' && l.type === 'annual') {
      const e = byId(l.emp);
      if (e.leaveBalance < leaveDays(l)) return show(`رصيد ${e.name} (${e.leaveBalance} يوم) لا يكفي`, 'err');
      setEmployees((all) => all.map((x) => (x.id === e.id ? { ...x, leaveBalance: x.leaveBalance - leaveDays(l) } : x)));
    }
    setLeaves((all) => all.map((x) => (x.id === l.id ? { ...x, status } : x)));
    if (approvedRun === runId && l.type === 'unpaid') setApprovedRun(null);
    show(status === 'approved' ? `اعتُمدت إجازة ${byId(l.emp).name}${l.type === 'unpaid' ? ' وانعكست على المسير' : ''}` : 'رُفض الطلب');
  };

  const shown = employees.filter((e) => (!dept || e.dept === dept) && (!query || e.name.includes(query) || e.title.includes(query)));
  const marked = Object.keys(today).length;
  const person = profile ? byId(profile) : null;

  return (
    <>
      <AppLayout<Tab>
        current={tab}
        onNav={setTab}
        nav={[
          { id: 'people', label: 'الموظفون' },
          { id: 'attendance', label: 'حضور اليوم', count: employees.length - marked },
          { id: 'leaves', label: 'الإجازات', count: pending.length },
          { id: 'payroll', label: 'مسير الرواتب' },
          { id: 'hiring', label: 'التوظيف' },
        ]}
        note="الحضور والإجازات بلا راتب تُحسب في المسير تلقائياً دون إدخال يدوي."
      >
        {tab === 'people' && (
          <>
            <PageHead title="الموظفون" sub={`${employees.length} موظفاً في ${new Set(employees.map((e) => e.dept)).size} أقسام`}>
              <button className={s.btnPrimary} onClick={() => setDialog('employee')}>
                + موظف جديد
              </button>
            </PageHead>
            <div className={s.stats}>
              <Stat label="إجمالي الرواتب الأساسية" value={fmt(employees.reduce((a, e) => a + e.salary, 0))} note="ل.س شهرياً" />
              <Stat label="حاضرون اليوم" value={Object.values(today).filter((m) => m !== 'absent').length} note={`من ${employees.length}`} />
              <Stat label="في إجازة هذا الأسبوع" value={leaves.filter((l) => l.status === 'approved' && daysBetween(t0, l.from) <= 7 && daysBetween(l.to, t0) <= 0).length} />
              <Stat label="مرشحون قيد التوظيف" value={candidates.filter((c) => c.stage < 3).length} />
            </div>
            <div className={s.row}>
              <input className={s.input} style={{ maxWidth: 260 }} placeholder="بحث بالاسم أو المسمى" value={query} onChange={(e) => setQuery(e.target.value)} />
              <select className={s.input} style={{ maxWidth: 200 }} value={dept} onChange={(e) => setDept(e.target.value as Dept | '')}>
                <option value="">كل الأقسام</option>
                {departments.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className={s.tableWrap}>
              <table className={s.table}>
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
                    <tr key={e.id} onClick={() => setProfile(e.id)} style={{ cursor: 'pointer' }}>
                      <td>
                        <div className={s.row} style={{ flexWrap: 'nowrap' }}>
                          <Avatar name={e.name} />
                          <div>
                            <b>{e.name}</b>
                            <div className={`${s.small} ${s.muted}`}>{e.title}</div>
                          </div>
                        </div>
                      </td>
                      <td>{e.dept}</td>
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
        )}

        {tab === 'attendance' && (
          <>
            <PageHead title={`حضور اليوم · ${shortDate(t0)}`} sub="الغياب يُخصم من المسير بأجر يوم (الراتب ÷ 30)." >
              <button
                className={s.btn}
                onClick={() => {
                  setToday((m) => Object.fromEntries(employees.map((e) => [e.id, m[e.id] ?? 'present'])));
                  show('سُجّل الباقون حاضرين');
                }}
              >
                تسجيل الباقين حاضرين
              </button>
            </PageHead>
            <div className={s.grid}>
              {employees.map((e) => (
                <div key={e.id} className={s.card}>
                  <div className={s.row} style={{ flexWrap: 'nowrap', marginBottom: 10 }}>
                    <Avatar name={e.name} />
                    <div className={s.grow}>
                      <b>{e.name}</b>
                      <div className={`${s.small} ${s.muted}`}>{e.dept}</div>
                    </div>
                    {today[e.id] ? <Tag t={today[e.id] === 'present' ? 'ok' : today[e.id] === 'late' ? 'warn' : 'bad'}>{markLabel[today[e.id]]}</Tag> : <Tag t="info">لم يُسجّل</Tag>}
                  </div>
                  <div className={s.segmented} style={{ width: '100%', justifyContent: 'space-between' }}>
                    {(Object.keys(markLabel) as Mark[]).map((m) => (
                      <button key={m} style={{ flex: 1 }} aria-pressed={today[e.id] === m} onClick={() => setToday({ ...today, [e.id]: m })}>
                        {markLabel[m]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'leaves' && (
          <>
            <PageHead title="طلبات الإجازة" sub="الطلب يمر بموافقة المدير؛ السنوية تُخصم من الرصيد وبلا راتب تُخصم من المسير.">
              <button className={s.btnPrimary} onClick={() => setDialog('leave')}>
                + طلب إجازة
              </button>
            </PageHead>
            <div className={s.tableWrap}>
              <table className={s.table}>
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
                  {leaves.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <b>{byId(l.emp)?.name}</b>
                        <div className={`${s.small} ${s.muted}`}>الرصيد: {byId(l.emp)?.leaveBalance} يوم</div>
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
                            <button className={`${s.btnDanger} ${s.sm}`} onClick={() => decide(l, 'rejected')}>
                              رفض
                            </button>
                          </div>
                        ) : (
                          <Tag t={l.status === 'approved' ? 'ok' : 'bad'}>{l.status === 'approved' ? 'معتمدة' : 'مرفوضة'}</Tag>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'payroll' && (
          <>
            <PageHead title={`مسير رواتب ${monthName(month)}`} sub={`تأمينات اجتماعية ${Math.round(INSURANCE * 100)}% · خصم الغياب والإجازة بلا راتب بأجر اليوم`}>
              {approvedRun === runId ? (
                <Tag t="ok">معتمد</Tag>
              ) : (
                <button
                  className={s.btnPrimary}
                  onClick={() => {
                    setApprovedRun(runId);
                    show(`اعتُمد المسير: ${fmt(total)} ل.س لـ${employees.length} موظفاً`);
                  }}
                >
                  اعتماد المسير
                </button>
              )}
              <button className={s.btn} onClick={() => exportCsv(payroll)}>
                تصدير CSV
              </button>
            </PageHead>
            <div className={s.tableWrap}>
              <table className={s.table}>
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
                      <td>{p.e.name}</td>
                      <td className={s.num}>{fmt(p.e.salary)}</td>
                      <td className={s.num}>{fmt(p.e.allowance)}</td>
                      <td>{p.absent + p.unpaid ? <Tag t="warn">{p.absent ? `${p.absent} غياب` : ''}{p.absent && p.unpaid ? ' · ' : ''}{p.unpaid ? `${p.unpaid} بلا راتب` : ''}</Tag> : <span className={s.muted}>—</span>}</td>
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

        {tab === 'hiring' && (
          <>
            <PageHead title="مسار التوظيف" sub="انقل المرشح بين المراحل؛ عند «تعيين» يُنشأ ملف الموظف تلقائياً.">
              <button className={s.btnPrimary} onClick={() => setDialog('candidate')}>
                + مرشح
              </button>
            </PageHead>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(210px, 1fr))', gap: 12, overflowX: 'auto', paddingBottom: 6 }}>
              {stages.map((st, i) => {
                const list = candidates.filter((c) => c.stage === i);
                return (
                  <div key={st} className={s.card} style={{ background: 'var(--bg-alt)', padding: 12 }}>
                    <div className={s.spread} style={{ marginBottom: 10 }}>
                      <b>{st}</b>
                      <span className={`${s.small} ${s.muted}`}>{list.length}</span>
                    </div>
                    <div className={s.stack} style={{ gap: 8 }}>
                      {list.map((c) => (
                        <div key={c.id} className={s.card} style={{ padding: 12 }}>
                          <b>{c.name}</b>
                          <div className={`${s.small} ${s.muted}`}>
                            {c.role} · {c.dept}
                          </div>
                          {i < 3 && (
                            <div className={s.row} style={{ marginTop: 8 }}>
                              <button
                                className={`${s.btnPrimary} ${s.sm}`}
                                onClick={() => {
                                  const next = i + 1;
                                  setCandidates((all) => all.map((x) => (x.id === c.id ? { ...x, stage: next } : x)));
                                  if (next === 3) {
                                    setEmployees((all) => [...all, { id: uid(), name: c.name, title: c.role, dept: c.dept, salary: c.salary, allowance: 150_000, joined: t0, leaveBalance: 0 }]);
                                    show(`عُيّن ${c.name} وأُنشئ ملفه في «الموظفون»`);
                                  }
                                }}
                              >
                                {i === 2 ? 'تعيين ✓' : `نقل إلى ${stages[i + 1]} ←`}
                              </button>
                              <button className={`${s.btnDanger} ${s.sm}`} onClick={() => setCandidates((all) => all.filter((x) => x.id !== c.id))}>
                                استبعاد
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </AppLayout>

      {person && (
        <Dialog title={person.name} onClose={() => setProfile(null)}>
          <div className={s.stack}>
            <p className={s.muted}>
              {person.title} · {person.dept}
            </p>
            <ul className={s.list}>
              <li>
                <span className={s.grow}>تاريخ التعيين</span>
                <b className={s.num}>{person.joined}</b>
              </li>
              <li>
                <span className={s.grow}>الراتب + البدلات</span>
                <b className={s.num}>{fmt(person.salary + person.allowance)}</b>
              </li>
              <li>
                <span className={s.grow}>رصيد الإجازات</span>
                <b>{person.leaveBalance} يوم</b>
              </li>
              <li>
                <span className={s.grow}>إجازات هذا العام</span>
                <b>{leaves.filter((l) => l.emp === person.id && l.status === 'approved').reduce((a, l) => a + leaveDays(l), 0)} يوم</b>
              </li>
            </ul>
            <button className={s.btn} onClick={() => setProfile(null)}>
              إغلاق
            </button>
          </div>
        </Dialog>
      )}
      {dialog === 'employee' && (
        <EmployeeForm
          onClose={() => setDialog(null)}
          onSave={(e) => {
            setEmployees((all) => [...all, e]);
            setDialog(null);
            show(`أُضيف ${e.name}`);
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

function EmployeeForm({ onClose, onSave }: { onClose: () => void; onSave: (e: Employee) => void }) {
  const [f, setF] = useState({ name: '', title: '', dept: departments[0] as Dept, salary: '2500000' });
  const ok = f.name.trim().length > 2 && f.title.trim().length > 1 && Number(f.salary) > 0;
  return (
    <Dialog title="موظف جديد" onClose={onClose}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onSave({ id: uid(), name: f.name.trim(), title: f.title.trim(), dept: f.dept, salary: Number(f.salary), allowance: 0, joined: todayIso(), leaveBalance: 0 });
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
            <span>الراتب الأساسي (ل.س)</span>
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
  const [f, setF] = useState({ emp: employees[0]?.id ?? '', type: 'annual' as LeaveType, from: addDays(todayIso(), 1), to: addDays(todayIso(), 2), note: '' });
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
  const [f, setF] = useState({ name: '', role: '', dept: departments[0] as Dept, salary: '2500000' });
  const ok = f.name.trim().length > 2 && f.role.trim().length > 1;
  return (
    <Dialog title="مرشح جديد" onClose={onClose}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onSave({ id: uid(), name: f.name.trim(), role: f.role.trim(), dept: f.dept, stage: 0, salary: Number(f.salary) || 0 });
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
            <span>الراتب المعروض</span>
            <input className={s.input} dir="ltr" type="number" value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} />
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
