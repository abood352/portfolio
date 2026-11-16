import { useMemo, useState } from 'react';
import { fmt, usePersisted, useToast, uid } from '../kit';
import { AppLayout, Bar, Dialog, PageHead, s, Stat, Tag, Toast } from '../ui';

/* ───────── البيانات التجريبية ───────── */
const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
const hours = [8, 9, 10, 11, 12, 13, 14, 15];

interface Section {
  id: string;
  instructor: string;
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
  sections: Section[];
}

const courses: Course[] = [
  { code: 'CS301', name: 'بنى المعطيات', credits: 3, prereq: ['CS201'], sections: [
    { id: 'CS301-1', instructor: 'د. سامر الحلبي', days: [0, 2], start: 8, end: 10, capacity: 40, enrolled: 38 },
    { id: 'CS301-2', instructor: 'د. ريم الأتاسي', days: [1, 3], start: 12, end: 14, capacity: 40, enrolled: 40 },
  ] },
  { code: 'CS305', name: 'قواعد المعطيات', credits: 3, prereq: ['CS201'], sections: [
    { id: 'CS305-1', instructor: 'د. لمى شيخ الأرض', days: [0, 2], start: 10, end: 12, capacity: 35, enrolled: 21 },
    { id: 'CS305-2', instructor: 'د. لمى شيخ الأرض', days: [1, 3], start: 8, end: 10, capacity: 35, enrolled: 30 },
  ] },
  { code: 'CS310', name: 'نظم التشغيل', credits: 3, prereq: ['CS301'], sections: [
    { id: 'CS310-1', instructor: 'د. باسل قباني', days: [1, 3], start: 10, end: 12, capacity: 30, enrolled: 12 },
  ] },
  { code: 'CS320', name: 'هندسة البرمجيات', credits: 3, prereq: ['CS201'], sections: [
    { id: 'CS320-1', instructor: 'د. هالة المصري', days: [0, 2], start: 8, end: 10, capacity: 45, enrolled: 26 },
    { id: 'CS320-2', instructor: 'د. هالة المصري', days: [4], start: 10, end: 13, capacity: 45, enrolled: 9 },
  ] },
  { code: 'MA210', name: 'الاحتمالات والإحصاء', credits: 3, prereq: ['MA101'], sections: [
    { id: 'MA210-1', instructor: 'د. عمر الخطيب', days: [1, 3], start: 14, end: 16, capacity: 60, enrolled: 44 },
  ] },
  { code: 'CS330', name: 'شبكات الحاسوب', credits: 3, prereq: ['CS210'], sections: [
    { id: 'CS330-1', instructor: 'د. نور الدين حمود', days: [0, 2], start: 12, end: 14, capacity: 30, enrolled: 17 },
  ] },
  { code: 'HU110', name: 'مهارات التواصل', credits: 2, prereq: [], sections: [
    { id: 'HU110-1', instructor: 'أ. ديما سلوم', days: [4], start: 8, end: 10, capacity: 80, enrolled: 52 },
    { id: 'HU110-2', instructor: 'أ. ديما سلوم', days: [2], start: 14, end: 16, capacity: 80, enrolled: 79 },
  ] },
];

const completed: { code: string; name: string; credits: number; grade: string; term: string }[] = [
  { code: 'CS101', name: 'مدخل إلى البرمجة', credits: 3, grade: 'A', term: 'خريف 2023' },
  { code: 'MA101', name: 'التحليل الرياضي 1', credits: 3, grade: 'B+', term: 'خريف 2023' },
  { code: 'CS201', name: 'البرمجة غرضية التوجه', credits: 3, grade: 'A-', term: 'ربيع 2024' },
  { code: 'MA102', name: 'الجبر الخطي', credits: 3, grade: 'B', term: 'ربيع 2024' },
  { code: 'EN101', name: 'اللغة الإنكليزية 1', credits: 2, grade: 'A', term: 'ربيع 2024' },
  { code: 'CS205', name: 'الرياضيات المتقطعة', credits: 3, grade: 'C+', term: 'خريف 2024' },
];
const points: Record<string, number> = { A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, D: 1, F: 0 };

const MAX_CREDITS = 18;
const CREDIT_FEE = 45_000;
const BASE_FEE = 120_000;
const INSTALLMENTS = 3;

const allSections = courses.flatMap((c) => c.sections.map((sec) => ({ ...sec, course: c })));
const sectionById = (id: string) => allSections.find((x) => x.id === id)!;
const timeLabel = (sec: Section) => `${sec.days.map((d) => days[d]).join(' و')} ${sec.start}:00–${sec.end}:00`;
const overlaps = (a: Section, b: Section) => a.days.some((d) => b.days.includes(d)) && a.start < b.end && b.start < a.end;

interface Request {
  id: string;
  section: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
}
interface Payment {
  id: string;
  amount: number;
  at: string;
}

type Tab = 'register' | 'schedule' | 'grades' | 'fees' | 'registrar';

export default function Jamiaty() {
  const [tab, setTab] = useState<Tab>('register');
  const [registered, setRegistered] = usePersisted<string[]>('jamiaty:registered', ['CS305-1']);
  const [requests, setRequests] = usePersisted<Request[]>('jamiaty:requests', [
    { id: 'r0', section: 'CS301-2', reason: 'مقرر متطلب لمشروع التخرج هذا الفصل.', status: 'pending' },
  ]);
  const [payments, setPayments] = usePersisted<Payment[]>('jamiaty:payments', []);
  const [query, setQuery] = useState('');
  const [override, setOverride] = useState<string | null>(null);
  const [toast, show] = useToast();

  const done = new Set(completed.map((c) => c.code));
  const regSections = registered.map(sectionById);
  const credits = regSections.reduce((a, x) => a + x.course.credits, 0);
  const approvedExtra = (id: string) => requests.some((r) => r.section === id && r.status === 'approved');
  const seats = (sec: Section) => sec.enrolled + (registered.includes(sec.id) ? 1 : 0) + (approvedExtra(sec.id) && !registered.includes(sec.id) ? 1 : 0);

  /** كل قواعد التسجيل في مكان واحد: يعيد سبب المنع أو null */
  function check(sec: Section & { course: Course }): string | null {
    if (done.has(sec.course.code)) return 'المقرر منجز سابقاً';
    const missing = sec.course.prereq.filter((p) => !done.has(p));
    if (missing.length) return `يتطلب ${missing.join('، ')}`;
    const other = regSections.find((x) => x.course.code === sec.course.code);
    if (other) return `مسجّل في الشعبة ${other.id.split('-')[1]}`;
    if (credits + sec.course.credits > MAX_CREDITS) return `يتجاوز الحد الأعلى ${MAX_CREDITS} ساعة`;
    const clash = regSections.find((x) => overlaps(x, sec));
    if (clash) return `يتعارض مع ${clash.course.name}`;
    if (sec.enrolled >= sec.capacity) return 'الشعبة ممتلئة';
    return null;
  }

  const register = (id: string) => {
    const sec = sectionById(id);
    const reason = check(sec);
    if (reason) return show(reason, 'err');
    setRegistered((r) => [...r, id]);
    show(`سُجّلت في ${sec.course.name} — الشعبة ${id.split('-')[1]}`);
  };
  const drop = (id: string) => {
    setRegistered((r) => r.filter((x) => x !== id));
    show(`حُذف ${sectionById(id).course.name} من جدولك`);
  };

  const pending = requests.filter((r) => r.status === 'pending');
  const decide = (id: string, status: 'approved' | 'rejected') => {
    const req = requests.find((r) => r.id === id)!;
    const sec = sectionById(req.section);
    if (status === 'approved') {
      const clash = regSections.find((x) => overlaps(x, sec) || x.course.code === sec.course.code);
      if (clash) return show(`لا يمكن الموافقة: يتعارض مع ${clash.course.name} في جدول الطالب`, 'err');
      if (credits + sec.course.credits > MAX_CREDITS) return show('لا يمكن الموافقة: يتجاوز الحد الأعلى للساعات', 'err');
      setRegistered((r) => [...r, sec.id]);
    }
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)));
    show(status === 'approved' ? 'تمت الموافقة وأُضيف المقرر لجدول الطالب' : 'رُفض الطلب وأُبلغ الطالب');
  };

  const fees = credits ? BASE_FEE + credits * CREDIT_FEE : 0;
  const paid = payments.reduce((a, p) => a + p.amount, 0);
  const installment = Math.ceil(fees / INSTALLMENTS);
  const due = Math.max(0, fees - paid);

  const gpa = useMemo(() => {
    const total = completed.reduce((a, c) => a + c.credits, 0);
    return completed.reduce((a, c) => a + points[c.grade] * c.credits, 0) / total;
  }, []);

  const shown = allSections.filter((x) => !query || x.course.name.includes(query) || x.course.code.toLowerCase().includes(query.toLowerCase()) || x.instructor.includes(query));

  return (
    <>
      <AppLayout<Tab>
        current={tab}
        onNav={setTab}
        nav={[
          { id: 'register', label: 'تسجيل المقررات' },
          { id: 'schedule', label: 'جدولي الأسبوعي', count: registered.length },
          { id: 'grades', label: 'العلامات' },
          { id: 'fees', label: 'الرسوم', count: due > 0 ? 1 : 0 },
          { id: 'registrar', label: 'لوحة المسجّل', count: pending.length },
        ]}
        note="أنت الطالبة «سلمى الشامي» — هندسة معلوماتية، السنة الثالثة. لوحة المسجّل تعرض الواجهة نفسها من جهة شؤون الطلاب."
      >
        {tab === 'register' && (
          <>
            <PageHead title="تسجيل الفصل الأول 2025 – 2026" sub="كل طلب يُفحص فوراً: المتطلبات السابقة، سعة الشعبة، تعارض المواعيد، والحد الأعلى للساعات.">
              <input className={s.input} style={{ width: 240 }} placeholder="ابحث باسم المقرر أو الرمز أو المدرّس" value={query} onChange={(e) => setQuery(e.target.value)} />
            </PageHead>
            <div className={s.card}>
              <div className={s.spread}>
                <span>
                  الساعات المسجّلة: <b className={s.num}>{credits}</b> / <span className={s.num}>{MAX_CREDITS}</span>
                </span>
                <span className={s.muted}>{registered.length} مقررات</span>
              </div>
              <div style={{ marginTop: 8 }}>
                <Bar value={(credits / MAX_CREDITS) * 100} />
              </div>
            </div>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>المقرر</th>
                    <th>الشعبة والمدرّس</th>
                    <th>الموعد</th>
                    <th>المقاعد</th>
                    <th>الحالة</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((sec) => {
                    const mine = registered.includes(sec.id);
                    const reason = mine ? null : check(sec);
                    const full = sec.enrolled >= sec.capacity;
                    const asked = requests.find((r) => r.section === sec.id && r.status === 'pending');
                    return (
                      <tr key={sec.id}>
                        <td>
                          <b>{sec.course.name}</b>
                          <div className={`${s.small} ${s.muted}`}>
                            <span className={s.num}>{sec.course.code}</span> · {sec.course.credits} ساعات
                          </div>
                        </td>
                        <td>
                          <span className={s.num}>{sec.id.split('-')[1]}</span> · {sec.instructor}
                        </td>
                        <td className={s.small}>{timeLabel(sec)}</td>
                        <td>
                          <span className={s.num}>
                            {seats(sec)}/{sec.capacity}
                          </span>
                        </td>
                        <td>{mine ? <Tag t="ok">مسجّل</Tag> : asked ? <Tag t="warn">بانتظار المسجّل</Tag> : reason ? <Tag t="bad">{reason}</Tag> : <Tag t="info">متاح</Tag>}</td>
                        <td>
                          {mine ? (
                            <button className={`${s.btnDanger} ${s.sm}`} onClick={() => drop(sec.id)}>
                              حذف
                            </button>
                          ) : full && reason === 'الشعبة ممتلئة' && !asked ? (
                            <button className={`${s.btn} ${s.sm}`} onClick={() => setOverride(sec.id)}>
                              طلب استثناء
                            </button>
                          ) : (
                            <button className={`${s.btnPrimary} ${s.sm}`} disabled={!!reason || !!asked} onClick={() => register(sec.id)}>
                              تسجيل
                            </button>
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

        {tab === 'schedule' && (
          <>
            <PageHead title="جدولي الأسبوعي" sub={`${registered.length} مقررات · ${credits} ساعة معتمدة`} />
            {registered.length === 0 ? (
              <p className={s.empty}>لم تسجّل أي مقرر بعد. ابدأ من «تسجيل المقررات».</p>
            ) : (
              <div className={s.tableWrap}>
                <div style={{ display: 'grid', gridTemplateColumns: `64px repeat(${days.length}, minmax(120px, 1fr))`, gridTemplateRows: `36px repeat(${hours.length}, 52px)`, minWidth: 680, position: 'relative' }}>
                  <div />
                  {days.map((d, i) => (
                    <div key={d} style={{ gridColumn: i + 2, gridRow: 1, display: 'grid', placeItems: 'center', fontWeight: 700, borderBottom: '1px solid var(--border)' }}>
                      {d}
                    </div>
                  ))}
                  {hours.map((h, i) => (
                    <div key={h} className={`${s.small} ${s.muted} ${s.num}`} style={{ gridColumn: 1, gridRow: i + 2, padding: 4, borderTop: '1px solid var(--border)' }}>
                      {h}:00
                    </div>
                  ))}
                  {hours.map((_, r) => days.map((__, c) => <div key={`${r}-${c}`} style={{ gridColumn: c + 2, gridRow: r + 2, borderTop: '1px solid var(--border)', borderInlineStart: '1px solid var(--border)' }} />))}
                  {regSections.flatMap((sec, k) =>
                    sec.days.map((d) => (
                      <div
                        key={`${sec.id}-${d}`}
                        style={{
                          gridColumn: d + 2,
                          gridRow: `${sec.start - hours[0] + 2} / ${sec.end - hours[0] + 2}`,
                          margin: 3,
                          padding: '6px 8px',
                          borderRadius: 10,
                          background: ['#054239', '#6b1f2a', '#988561', '#428177', '#4a151e', '#3d3a3b'][k % 6],
                          color: '#fff',
                          fontSize: '0.78rem',
                          lineHeight: 1.4,
                          overflow: 'hidden',
                        }}
                      >
                        <b>{sec.course.name}</b>
                        <div style={{ opacity: 0.8 }}>{sec.instructor}</div>
                      </div>
                    )),
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'grades' && (
          <>
            <PageHead title="السجل الأكاديمي" />
            <div className={s.stats}>
              <Stat label="المعدل التراكمي" value={gpa.toFixed(2)} note="من 4.00" />
              <Stat label="الساعات المنجزة" value={completed.reduce((a, c) => a + c.credits, 0)} />
              <Stat label="المقررات المنجزة" value={completed.length} />
              <Stat label="المسجّل هذا الفصل" value={`${credits} س`} />
            </div>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>الرمز</th>
                    <th>المقرر</th>
                    <th>الفصل</th>
                    <th>الساعات</th>
                    <th>التقدير</th>
                    <th>النقاط</th>
                  </tr>
                </thead>
                <tbody>
                  {completed.map((c) => (
                    <tr key={c.code}>
                      <td className={s.num}>{c.code}</td>
                      <td>{c.name}</td>
                      <td>{c.term}</td>
                      <td className={s.num}>{c.credits}</td>
                      <td>
                        <Tag t={points[c.grade] >= 3.3 ? 'ok' : points[c.grade] >= 2.3 ? 'info' : 'warn'}>
                          <span className={s.num}>{c.grade}</span>
                        </Tag>
                      </td>
                      <td className={s.num}>{(points[c.grade] * c.credits).toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'fees' && (
          <>
            <PageHead title="الرسوم والأقساط" sub="تُحسب الرسوم من الساعات المسجّلة لحظياً، وتُقسَّط على ثلاث دفعات." />
            <div className={s.stats}>
              <Stat label="إجمالي رسوم الفصل" value={`${fmt(fees)} ل.س`} />
              <Stat label="المدفوع" value={`${fmt(paid)} ل.س`} />
              <Stat label="المتبقي" value={`${fmt(due)} ل.س`} note={due === 0 && fees > 0 ? 'لا ذمم مستحقة' : undefined} />
            </div>
            <div className={s.grid}>
              <div className={s.card}>
                <h3>تفصيل الرسوم</h3>
                <ul className={s.list}>
                  <li>
                    <span className={s.grow}>رسم التسجيل الثابت</span>
                    <b className={s.num}>{fmt(credits ? BASE_FEE : 0)}</b>
                  </li>
                  <li>
                    <span className={s.grow}>
                      {credits} ساعة × {fmt(CREDIT_FEE)}
                    </span>
                    <b className={s.num}>{fmt(credits * CREDIT_FEE)}</b>
                  </li>
                  <li>
                    <span className={s.grow}>القسط</span>
                    <b className={s.num}>{fmt(installment)}</b>
                  </li>
                </ul>
                <button
                  className={s.btnPrimary}
                  style={{ marginTop: 12, width: '100%' }}
                  disabled={due === 0}
                  onClick={() => {
                    const amount = Math.min(installment, due);
                    setPayments((p) => [...p, { id: uid(), amount, at: new Date().toISOString() }]);
                    show(`دُفع ${fmt(amount)} ل.س وصدر الإيصال`);
                  }}
                >
                  {due === 0 ? (fees ? 'الرسوم مسددة' : 'سجّل مقررات أولاً') : `دفع القسط ${Math.min(payments.length + 1, INSTALLMENTS)} من ${INSTALLMENTS}`}
                </button>
              </div>
              <div className={s.card}>
                <h3>إيصالات الدفع</h3>
                {payments.length === 0 ? (
                  <p className={s.muted}>لا إيصالات بعد.</p>
                ) : (
                  <ul className={s.list}>
                    {payments.map((p, i) => (
                      <li key={p.id}>
                        <span className={s.grow}>
                          إيصال <span className={s.num}>#{String(2025_0400 + i + 1)}</span>
                          <div className={`${s.small} ${s.muted}`}>{new Date(p.at).toLocaleString('ar-SY-u-nu-latn')}</div>
                        </span>
                        <b className={s.num}>{fmt(p.amount)}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}

        {tab === 'registrar' && (
          <>
            <PageHead title="لوحة المسجّل" sub="ما ينتظر قرارك فقط. الموافقة تُفحص من جديد على جدول الطالب قبل اعتمادها." />
            <div className={s.stats}>
              <Stat label="طلبات معلّقة" value={pending.length} />
              <Stat label="شعب ممتلئة" value={allSections.filter((x) => x.enrolled >= x.capacity).length} />
              <Stat label="نسبة الإشغال" value={`${Math.round((allSections.reduce((a, x) => a + seats(x), 0) / allSections.reduce((a, x) => a + x.capacity, 0)) * 100)}%`} />
            </div>
            <div className={s.card}>
              <h3>طلبات تجاوز السعة</h3>
              {requests.length === 0 ? (
                <p className={s.muted}>لا طلبات.</p>
              ) : (
                <ul className={s.list}>
                  {requests.map((r) => {
                    const sec = sectionById(r.section);
                    return (
                      <li key={r.id} style={{ flexWrap: 'wrap' }}>
                        <div className={s.grow}>
                          <b>سلمى الشامي</b> ← {sec.course.name} (الشعبة <span className={s.num}>{sec.id.split('-')[1]}</span>)
                          <div className={`${s.small} ${s.muted}`}>{r.reason}</div>
                        </div>
                        {r.status === 'pending' ? (
                          <div className={s.row}>
                            <button className={`${s.btnPrimary} ${s.sm}`} onClick={() => decide(r.id, 'approved')}>
                              موافقة
                            </button>
                            <button className={`${s.btnDanger} ${s.sm}`} onClick={() => decide(r.id, 'rejected')}>
                              رفض
                            </button>
                          </div>
                        ) : (
                          <Tag t={r.status === 'approved' ? 'ok' : 'bad'}>{r.status === 'approved' ? 'مقبول' : 'مرفوض'}</Tag>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className={s.card}>
              <h3>إشغال الشعب</h3>
              <ul className={s.list}>
                {allSections.map((x) => (
                  <li key={x.id}>
                    <span style={{ width: 170 }}>
                      {x.course.name} <span className={`${s.num} ${s.muted}`}>{x.id.split('-')[1]}</span>
                    </span>
                    <div className={s.grow}>
                      <Bar value={(seats(x) / x.capacity) * 100} color={seats(x) >= x.capacity ? 'var(--umber-light)' : undefined} />
                    </div>
                    <span className={`${s.num} ${s.small}`}>
                      {seats(x)}/{x.capacity}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </AppLayout>

      {override && (
        <OverrideDialog
          section={sectionById(override).course.name}
          onClose={() => setOverride(null)}
          onSend={(reason) => {
            setRequests((rs) => [...rs, { id: uid(), section: override, reason, status: 'pending' }]);
            setOverride(null);
            show('أُرسل الطلب إلى المسجّل — تابعه من «لوحة المسجّل»');
          }}
        />
      )}
      <Toast toast={toast} />
    </>
  );
}

function OverrideDialog({ section, onClose, onSend }: { section: string; onClose: () => void; onSend: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Dialog title={`طلب استثناء — ${section}`} onClose={onClose}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim().length >= 8) onSend(reason.trim());
        }}
      >
        <label className={s.field}>
          <span>سبب الطلب</span>
          <textarea className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثلاً: المقرر متطلب للتخرج هذا الفصل" />
        </label>
        <div className={s.row}>
          <button className={s.btnPrimary} disabled={reason.trim().length < 8}>
            إرسال للمسجّل
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}
