import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/el-messiri/700.css';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { arCount, Empty, gDate, hijri, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './ibtisama.module.css';

/* ───────── النموذج ───────── */
type Cond = 'caries' | 'filling' | 'crown' | 'missing';
type ProcId = 'filling' | 'rootcanal' | 'crown' | 'extract' | 'implant' | 'clean';
type Phase = 1 | 2 | 3;
interface PlanItem {
  id: string;
  tooth: number | null;
  proc: ProcId;
  cost: number;
  phase: Phase;
  done: boolean;
}
interface Note {
  id: string;
  date: string;
  text: string;
  tooth: number | null;
}
interface Payment {
  id: string;
  date: string;
  amount: number;
  method: string;
}
interface Schedule {
  down: number;
  months: number;
  start: string;
}
interface Patient {
  id: string;
  name: string;
  age: number;
  phone: string;
  alert: string;
  teeth: Record<string, Cond>;
  plan: PlanItem[];
  notes: Note[];
  payments: Payment[];
  schedule: Schedule | null;
}
type LabStage = 0 | 1 | 2 | 3;
interface LabOrder {
  id: string;
  patient: string;
  tooth: number;
  work: string;
  shade: string;
  due: string;
  stage: LabStage;
}

const CONDS: Record<Cond, { label: string; mark: string; tone: Tone }> = {
  caries: { label: 'تسوس', mark: 'س', tone: 'bad' },
  filling: { label: 'حشوة', mark: 'ح', tone: 'info' },
  crown: { label: 'تاج', mark: 'ج', tone: 'warn' },
  missing: { label: 'مفقود', mark: 'ف', tone: 'info' },
};
const PROCS: Record<ProcId, { label: string; cost: number; needsTooth: boolean; result?: Cond }> = {
  filling: { label: 'حشوة تجميلية', cost: 350, needsTooth: true, result: 'filling' },
  rootcanal: { label: 'علاج عصب', cost: 1200, needsTooth: true, result: 'filling' },
  crown: { label: 'تاج خزفي', cost: 1800, needsTooth: true, result: 'crown' },
  extract: { label: 'خلع', cost: 300, needsTooth: true, result: 'missing' },
  implant: { label: 'زرعة مع تاج', cost: 4500, needsTooth: true, result: 'crown' },
  clean: { label: 'تنظيف وإزالة الجير', cost: 250, needsTooth: false },
};
const SUGGEST: Record<Cond, ProcId> = { caries: 'filling', filling: 'crown', crown: 'crown', missing: 'implant' };
const PHASES: Record<Phase, string> = { 1: 'إزالة الألم والالتهاب', 2: 'الترميم', 3: 'التعويض والمتابعة' };
const STAGES = ['أُرسلت', 'قيد التصنيع', 'جاهزة', 'رُكّبت'];
const WORKS = ['تاج خزفي', 'تاج زيركون', 'جسر ثلاثي', 'تعويض جزئي'];
const SHADES = ['A1', 'A2', 'A3', 'B1', 'B2'];
const VAT = 0.15;

const seedPatients = (): Patient[] => {
  const t = todayIso();
  const item = (id: string, tooth: number | null, proc: ProcId, phase: Phase, done = false): PlanItem => ({ id, tooth, proc, phase, done, cost: PROCS[proc].cost });
  return [
    {
      id: 'p-101', name: 'نورة العتيبي', age: 34, phone: '0551204873', alert: 'حساسية من البنسلين',
      teeth: { '16': 'caries', '26': 'filling', '36': 'caries', '46': 'missing', '11': 'crown', '38': 'missing' },
      plan: [item('a1', 36, 'rootcanal', 1, true), item('a2', 16, 'filling', 2), item('a3', 36, 'crown', 2), item('a4', 46, 'implant', 3), item('a5', null, 'clean', 1, true)],
      notes: [
        { id: 'n1', date: addDays(t, -34), tooth: 36, text: 'ألم عند المضغ. فُتح السن ونُظفت القنوات ووُضعت حشوة مؤقتة.' },
        { id: 'n2', date: addDays(t, -6), tooth: null, text: 'تنظيف كامل مع شرح طريقة استعمال الخيط.' },
      ],
      payments: [{ id: 'y1', date: addDays(t, -34), amount: 2000, method: 'شبكة' }],
      schedule: { down: 2000, months: 4, start: addDays(t, -34) },
    },
    {
      id: 'p-102', name: 'فهد القحطاني', age: 45, phone: '0503388120', alert: 'ضغط دم مرتفع',
      teeth: { '14': 'filling', '24': 'caries', '47': 'crown', '37': 'filling' },
      plan: [item('b1', 24, 'filling', 2), item('b2', null, 'clean', 1)],
      notes: [{ id: 'n3', date: addDays(t, -12), tooth: 24, text: 'تسوس سطحي، حُدد موعد للترميم.' }],
      payments: [],
      schedule: null,
    },
    {
      id: 'p-103', name: 'ريم الشهري', age: 27, phone: '0567741902', alert: '',
      teeth: { '18': 'missing', '28': 'missing', '45': 'caries' },
      plan: [item('c1', 45, 'filling', 2)],
      notes: [],
      payments: [],
      schedule: null,
    },
    {
      id: 'p-104', name: 'سلطان الدوسري', age: 52, phone: '0539015566', alert: 'سكري',
      teeth: { '21': 'crown', '22': 'crown', '35': 'missing', '17': 'filling' },
      plan: [item('d1', 35, 'implant', 3, true)],
      notes: [{ id: 'n4', date: addDays(t, -90), tooth: 35, text: 'تثبيت التاج فوق الزرعة، الإطباق سليم.' }],
      payments: [{ id: 'y2', date: addDays(t, -90), amount: 5175, method: 'تحويل' }],
      schedule: null,
    },
  ];
};
const seedLab = (): LabOrder[] => {
  const t = todayIso();
  return [
    { id: 'l-1', patient: 'p-101', tooth: 36, work: 'تاج زيركون', shade: 'A2', due: addDays(t, 4), stage: 1 },
    { id: 'l-2', patient: 'p-102', tooth: 47, work: 'تاج خزفي', shade: 'A3', due: addDays(t, -2), stage: 2 },
    { id: 'l-3', patient: 'p-104', tooth: 35, work: 'تاج خزفي', shade: 'B1', due: addDays(t, -92), stage: 3 },
  ];
};

function money(p: Patient) {
  const sub = p.plan.reduce((a, i) => a + i.cost, 0);
  const vat = Math.round(sub * VAT);
  const total = sub + vat;
  const paid = p.payments.reduce((a, i) => a + i.amount, 0);
  return { sub, vat, total, paid, due: total - paid };
}

/* ───────── هندسة قوسي الأسنان (ترقيم FDI) ───────── */
type Shape = 'incisor' | 'canine' | 'premolar' | 'molar';
const HALF: { w: number; d: number; shape: Shape; name: string }[] = [
  { w: 29, d: 22, shape: 'incisor', name: 'قاطع مركزي' },
  { w: 25, d: 21, shape: 'incisor', name: 'قاطع جانبي' },
  { w: 26, d: 27, shape: 'canine', name: 'ناب' },
  { w: 27, d: 32, shape: 'premolar', name: 'ضاحك أول' },
  { w: 27, d: 32, shape: 'premolar', name: 'ضاحك ثان' },
  { w: 38, d: 38, shape: 'molar', name: 'رحى أولى' },
  { w: 36, d: 37, shape: 'molar', name: 'رحى ثانية' },
  { w: 32, d: 34, shape: 'molar', name: 'رحى العقل' },
];
interface ToothGeo {
  n: number;
  x: number;
  y: number;
  rot: number;
  lx: number;
  ly: number;
  w: number;
  d: number;
  shape: Shape;
  name: string;
}

function arch(quadrant: number, side: 1 | -1, vertical: 1 | -1): ToothGeo[] {
  const cx = 200;
  const cy = vertical === -1 ? 254 : 300;
  const rx = 146;
  const ry = 202;
  const at = (a: number) => [cx + side * rx * Math.sin(a), cy + vertical * ry * Math.cos(a)];
  const STEPS = 240;
  const lengths = [0];
  for (let i = 1; i <= STEPS; i++) {
    const [ax, ay] = at(((i - 1) / STEPS) * (Math.PI / 2));
    const [bx, by] = at((i / STEPS) * (Math.PI / 2));
    lengths.push(lengths[i - 1] + Math.hypot(bx - ax, by - ay));
  }
  const scale = lengths[STEPS] / HALF.reduce((a, t) => a + t.w, 0);
  let run = 0;
  return HALF.map((t, i) => {
    const mid = (run + t.w / 2) * scale;
    run += t.w;
    const k = lengths.findIndex((l) => l >= mid);
    const a = (k / STEPS) * (Math.PI / 2);
    const [px, py] = at(a);
    const dx = side * rx * Math.cos(a);
    const dy = -vertical * ry * Math.sin(a);
    const rot = (Math.atan2(dy, dx) * 180) / Math.PI;
    let nx = side * ry * Math.sin(a);
    let ny = vertical * rx * Math.cos(a);
    const len = Math.hypot(nx, ny);
    nx /= len;
    ny /= len;
    const off = t.d / 2 + 13;
    return { ...t, n: quadrant * 10 + i + 1, x: px, y: py, rot: Math.abs(rot) > 90 ? rot + 180 : rot, lx: px + nx * off, ly: py + ny * off };
  });
}
/* يمين المريض يظهر يسار الناظر كما يراه الطبيب */
const TEETH: ToothGeo[] = [...arch(1, -1, -1), ...arch(2, 1, -1), ...arch(3, 1, 1), ...arch(4, -1, 1)];
const toothName = (n: number) => `${HALF[(n % 10) - 1].name} ${n < 30 ? 'علوي' : 'سفلي'} ${[1, 4].includes(Math.floor(n / 10)) ? 'أيمن' : 'أيسر'}`;

function outline(shape: Shape, w: number, d: number) {
  const a = w / 2 - 1;
  const b = d / 2;
  if (shape === 'molar') return `M${-a + 7},${-b} Q0,${-b + 4} ${a - 7},${-b} Q${a},${-b} ${a},${-b + 8} Q${a - 3},0 ${a},${b - 8} Q${a},${b} ${a - 7},${b} Q0,${b - 4} ${-a + 7},${b} Q${-a},${b} ${-a},${b - 8} Q${-a + 3},0 ${-a},${-b + 8} Q${-a},${-b} ${-a + 7},${-b}Z`;
  if (shape === 'premolar') return `M0,${-b} C${a * 1.3},${-b} ${a * 1.3},${b} 0,${b} C${-a * 1.3},${b} ${-a * 1.3},${-b} 0,${-b}Z`;
  if (shape === 'canine') return `M0,${-b} Q${a},${-b + 3} ${a},2 Q${a - 2},${b} 0,${b} Q${-a + 2},${b} ${-a},2 Q${-a},${-b + 3} 0,${-b}Z`;
  return `M${-a},${-b + 6} Q${-a},${-b} 0,${-b} Q${a},${-b} ${a},${-b + 6} Q${a - 3},${b} 0,${b} Q${-a + 3},${b} ${-a},${-b + 6}Z`;
}
function fissure(shape: Shape, w: number, d: number) {
  if (shape === 'molar') return `M${-w / 4},0 H${w / 4} M0,${-d / 4} V${d / 4}`;
  if (shape === 'premolar') return `M${-w / 5},0 Q0,3 ${w / 5},0`;
  return `M${-w / 4},0 H${w / 4}`;
}

function ToothChart({ teeth, selected, planned, onSelect }: { teeth: Record<string, Cond>; selected: number | null; planned: Set<number>; onSelect: (n: number) => void }) {
  const onKey = (e: KeyboardEvent, n: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(n);
    }
  };
  return (
    <svg className={x.chart} viewBox="0 0 400 554" role="group" aria-label="مخطط الأسنان: 32 سناً في قوسين">
      <path className={x.gum} d="M54,254 C54,-14 346,-14 346,254" />
      <path className={x.gum} d="M54,300 C54,568 346,568 346,300" />
      <line className={x.midline} x1="200" y1="92" x2="200" y2="462" />
      <text className={x.jaw} x="200" y="180">الفك العلوي</text>
      <text className={x.jaw} x="200" y="384">الفك السفلي</text>
      <text className={x.side} x="112" y="281">يمين المريض</text>
      <text className={x.side} x="288" y="281">يسار المريض</text>
      {TEETH.map((t) => {
        const c = teeth[t.n];
        const label = `السن ${t.n}، ${toothName(t.n)}، ${c ? CONDS[c].label : 'سليم'}${planned.has(t.n) ? '، ضمن الخطة' : ''}`;
        return (
          <g key={t.n} className={`${x.tooth} ${c ? x[c] : ''} ${selected === t.n ? x.picked : ''}`} role="button" tabIndex={0} aria-label={label} aria-pressed={selected === t.n} onClick={() => onSelect(t.n)} onKeyDown={(e) => onKey(e, t.n)}>
            <g transform={`translate(${t.x} ${t.y}) rotate(${t.rot})`}>
              <path className={x.enamel} d={outline(t.shape, t.w, t.d)} />
              {c !== 'missing' && <path className={x.fissure} d={fissure(t.shape, t.w, t.d)} />}
              {c === 'crown' && <path className={x.cap} d={outline(t.shape, t.w * 0.66, t.d * 0.66)} />}
              {c === 'filling' && <ellipse className={x.patch} cx="0" cy="0" rx={t.w * 0.3} ry={t.d * 0.28} />}
              {c === 'caries' && <path className={x.decay} d="M-6,-4 C0,-10 9,-5 6,1 C10,7 -1,10 -4,5 C-10,4 -10,-2 -6,-4Z" />}
              {c === 'missing' && <path className={x.cross} d="M-7,-7 L7,7 M7,-7 L-7,7" />}
            </g>
            {c && c !== 'missing' && (
              <text className={x.mark} x={t.x} y={t.y + 4}>{CONDS[c].mark}</text>
            )}
            <text className={x.toothNo} x={t.lx} y={t.ly + 4}>{t.n}</text>
            {planned.has(t.n) && <circle className={x.flag} cx={t.lx + 10} cy={t.ly - 6} r="3.5" />}
          </g>
        );
      })}
    </svg>
  );
}

/* ───────── صفحة المخطط ───────── */
type Update = (id: string, fn: (p: Patient) => Patient) => void;
type Show = (text: string, tone?: 'ok' | 'err') => void;

function ChartPage({ p, update, show, planHref, goPlan }: { p: Patient; update: Update; show: Show; planHref: string; goPlan: () => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [saving, run] = usePending();
  const open = p.plan.filter((i) => !i.done);
  const planned = new Set(open.flatMap((i) => (i.tooth ? [i.tooth] : [])));
  const cond = selected ? p.teeth[selected] : undefined;
  const history = selected ? p.plan.filter((i) => i.tooth === selected) : [];

  const mark = (c: Cond | null) => {
    if (!selected) return;
    update(p.id, (q) => {
      const teeth = { ...q.teeth };
      if (c) teeth[selected] = c;
      else delete teeth[selected];
      return { ...q, teeth };
    });
    show(`السن ${selected}: ${c ? CONDS[c].label : 'سليم'}`);
  };
  const addToPlan = (proc: ProcId) => {
    if (!selected) return;
    if (open.some((i) => i.tooth === selected && i.proc === proc)) {
      show('هذا الإجراء موجود في الخطة', 'err');
      return;
    }
    const phase: Phase = proc === 'implant' ? 3 : proc === 'extract' || proc === 'rootcanal' ? 1 : 2;
    update(p.id, (q) => ({ ...q, plan: [...q.plan, { id: uid(), tooth: selected, proc, cost: PROCS[proc].cost, phase, done: false }] }));
    show(`أُضيف ${PROCS[proc].label} للسن ${selected} إلى الخطة`);
  };
  const saveNote = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim().length < 5) {
      setError('اكتب ملاحظة من 5 أحرف على الأقل.');
      return;
    }
    run(() => {
      update(p.id, (q) => ({ ...q, notes: [{ id: uid(), date: todayIso(), tooth: selected, text: text.trim() }, ...q.notes] }));
      setText('');
      show('حُفظت ملاحظة الزيارة');
    });
  };
  const suggested = cond ? SUGGEST[cond] : 'filling';

  return (
    <div className={x.chartLayout}>
      <section className={x.mouth} aria-label="خريطة الفم">
        <ToothChart teeth={p.teeth} selected={selected} planned={planned} onSelect={setSelected} />
        <ul className={x.legend}>
          {(Object.keys(CONDS) as Cond[]).map((c) => (
            <li key={c}>
              <i className={`${x.swatch} ${x[c]}`}>{CONDS[c].mark}</i>
              {CONDS[c].label}
              <b className={s.num}>{Object.values(p.teeth).filter((v) => v === c).length}</b>
            </li>
          ))}
          <li>
            <i className={x.dot} />
            ضمن الخطة
          </li>
        </ul>
      </section>

      <div className={x.column}>
        <section className={x.panel} aria-live="polite">
          <label className={s.field}>
            <span>السن المحدد (أو اضغط عليه في المخطط)</span>
            <select className={s.input} value={selected ?? ''} onChange={(e) => setSelected(e.target.value ? Number(e.target.value) : null)}>
              <option value="">اختر سناً</option>
              {[...TEETH].sort((a, b) => a.n - b.n).map((t) => (
                <option key={t.n} value={t.n}>{t.n} {toothName(t.n)}</option>
              ))}
            </select>
          </label>
          {selected ? (
            <>
              <div className={x.toothHead}>
                <strong className={x.bigNo}>{selected}</strong>
                <div>
                  <h2>{toothName(selected)}</h2>
                  <Tag t={cond ? CONDS[cond].tone : 'ok'}>{cond ? CONDS[cond].label : 'سليم'}</Tag>
                </div>
              </div>
              <div className={x.conds} role="group" aria-label="حالة السن">
                <button type="button" aria-pressed={!cond} onClick={() => mark(null)}>سليم</button>
                {(Object.keys(CONDS) as Cond[]).map((c) => (
                  <button type="button" key={c} aria-pressed={cond === c} onClick={() => mark(c)}>
                    <i className={`${x.swatch} ${x[c]}`}>{CONDS[c].mark}</i>
                    {CONDS[c].label}
                  </button>
                ))}
              </div>
              <form
                key={`${selected}-${suggested}`}
                className={x.inline}
                onSubmit={(e) => {
                  e.preventDefault();
                  addToPlan(new FormData(e.currentTarget).get('proc') as ProcId);
                }}
              >
                <label className={`${s.field} ${s.grow}`}>
                  <span>إجراء علاجي</span>
                  <select className={s.input} name="proc" defaultValue={suggested}>
                    {(Object.keys(PROCS) as ProcId[]).filter((k) => PROCS[k].needsTooth).map((k) => (
                      <option key={k} value={k}>{PROCS[k].label} ({sar(PROCS[k].cost)})</option>
                    ))}
                  </select>
                </label>
                <button className={s.btnPrimary}>أضف للخطة</button>
              </form>
              {history.length > 0 && (
                <ul className={x.history}>
                  {history.map((i) => (
                    <li key={i.id}>
                      <Icon name={i.done ? 'check' : 'clock'} size={16} />
                      <span>{PROCS[i.proc].label}</span>
                      <em>{i.done ? 'منجز' : 'مخطط'}</em>
                    </li>
                  ))}
                </ul>
              )}
              <Link to={planHref} go={goPlan} className={x.textLink}>افتح خطة العلاج ({arCount(open.length, 'إجراء واحد', 'إجراءان', 'إجراءات', 'إجراء')} متبقية)</Link>
            </>
          ) : (
            <p className={x.hint}>اختر سناً لتسجيل حالته أو إضافة علاج له.</p>
          )}
        </section>

        <section className={x.panel}>
          <h2>ملاحظات الزيارات</h2>
          <form className={s.stack} onSubmit={saveNote} noValidate>
            <label className={s.field}>
              <span>{selected ? `ملاحظة جديدة عن السن ${selected}` : 'ملاحظة جديدة'}</span>
              <textarea
                className={s.input}
                rows={2}
                value={text}
                aria-invalid={!!error}
                onChange={(e) => {
                  setText(e.target.value);
                  setError('');
                }}
              />
            </label>
            {error && <p className={x.err} role="alert">{error}</p>}
            <button className={s.btn} disabled={saving}>{saving ? 'جارٍ الحفظ' : 'حفظ الملاحظة'}</button>
          </form>
          {p.notes.length === 0 ? (
            <Empty icon="edit" title="لا توجد ملاحظات بعد" hint="تظهر هنا ملاحظاتك والإجراءات المنجزة." />
          ) : (
            <ol className={x.notes}>
              {p.notes.map((n) => (
                <li key={n.id}>
                  <time>{gDate(n.date)}{n.tooth ? ` | السن ${n.tooth}` : ''}</time>
                  <p>{n.text}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────── خطة العلاج ───────── */
function PlanPage({ p, update, show, lab, onLab }: { p: Patient; update: Update; show: Show; lab: LabOrder[]; onLab: (tooth: number) => void }) {
  const [confirm, setConfirm] = useState<PlanItem | null>(null);
  const m = money(p);
  const done = p.plan.filter((i) => i.done).length;

  const complete = (item: PlanItem) => {
    const proc = PROCS[item.proc];
    update(p.id, (q) => ({
      ...q,
      plan: q.plan.map((i) => (i.id === item.id ? { ...i, done: true } : i)),
      teeth: item.tooth && proc.result ? { ...q.teeth, [item.tooth]: proc.result } : q.teeth,
      notes: [{ id: uid(), date: todayIso(), tooth: item.tooth, text: `أُنجز: ${proc.label}.` }, ...q.notes],
    }));
    show(item.tooth ? `أُنجز ${proc.label} وتحدّث المخطط` : `أُنجز ${proc.label}`);
  };
  const remove = (item: PlanItem) => {
    update(p.id, (q) => ({ ...q, plan: q.plan.filter((i) => i.id !== item.id) }));
    setConfirm(null);
    show('حُذف الإجراء من الخطة');
  };

  return (
    <>
      <div className={x.summary}>
        <div className={s.grow}>
          <p>أُنجز <b className={s.num}>{done}</b> من <b className={s.num}>{p.plan.length}</b></p>
          <Bar value={p.plan.length ? (done / p.plan.length) * 100 : 0} />
        </div>
        <dl>
          <div><dt>قبل الضريبة</dt><dd>{sar(m.sub)}</dd></div>
          <div><dt>ضريبة 15%</dt><dd>{sar(m.vat)}</dd></div>
          <div className={x.total}><dt>الإجمالي</dt><dd>{sar(m.total)}</dd></div>
        </dl>
        <button
          type="button"
          className={s.btn}
          disabled={p.plan.some((i) => i.proc === 'clean' && !i.done)}
          onClick={() => {
            update(p.id, (q) => ({ ...q, plan: [...q.plan, { id: uid(), tooth: null, proc: 'clean', cost: PROCS.clean.cost, phase: 1, done: false }] }));
            show('أُضيف التنظيف إلى المرحلة الأولى');
          }}
        >
          <Icon name="plus" size={16} /> إضافة تنظيف
        </button>
      </div>
      {p.plan.length === 0 && <Empty icon="doc" title="الخطة فارغة" hint="اختر سناً من المخطط وأضف له إجراءً." />}
      <ol>
        {([1, 2, 3] as Phase[]).map((ph) => {
          const items = p.plan.filter((i) => i.phase === ph);
          if (!items.length) return null;
          return (
            <li key={ph} className={x.phase}>
              <span className={x.phaseNo} aria-hidden="true">{ph}</span>
              <header>
                <h2>المرحلة {ph}: {PHASES[ph]}</h2>
                <span>{sar(items.reduce((a, i) => a + i.cost, 0))}</span>
              </header>
              <ul>
                {items.map((i) => {
                  const needsLab = i.tooth !== null && (i.proc === 'crown' || i.proc === 'implant');
                  const sent = lab.some((o) => o.patient === p.id && o.tooth === i.tooth);
                  return (
                    <li key={i.id} className={i.done ? x.isDone : ''}>
                      <span className={x.chip}>{i.tooth ?? 'الفم'}</span>
                      <div className={s.grow}>
                        <strong>{PROCS[i.proc].label}</strong>
                        <small>{i.tooth ? toothName(i.tooth) : 'كامل الأسنان'}</small>
                      </div>
                      <span className={x.cost}>{sar(i.cost)}</span>
                      <label className={x.phaseSel}>
                        <span>المرحلة</span>
                        <select value={i.phase} disabled={i.done} onChange={(e) => update(p.id, (q) => ({ ...q, plan: q.plan.map((y) => (y.id === i.id ? { ...y, phase: Number(e.target.value) as Phase } : y)) }))}>
                          <option value={1}>1</option>
                          <option value={2}>2</option>
                          <option value={3}>3</option>
                        </select>
                      </label>
                      <div className={x.actions}>
                        {needsLab && !i.done && (
                          <button type="button" className={`${s.btn} ${s.sm}`} disabled={sent} onClick={() => onLab(i.tooth!)}>{sent ? 'لدى المعمل' : 'إرسال للمعمل'}</button>
                        )}
                        {i.done ? (
                          <Tag t="ok">منجز</Tag>
                        ) : (
                          <>
                            <button type="button" className={`${s.btnPrimary} ${s.sm}`} onClick={() => complete(i)}>تم الإنجاز</button>
                            <button type="button" className={x.iconBtn} aria-label={`حذف ${PROCS[i.proc].label}`} onClick={() => setConfirm(i)}><Icon name="trash" size={18} /></button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
      {confirm && (
        <Dialog title="حذف إجراء" onClose={() => setConfirm(null)}>
          <p>سيُحذف «{PROCS[confirm.proc].label}» من الخطة ويُعاد حساب الإجمالي.</p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btnDanger} onClick={() => remove(confirm)}>حذف الإجراء</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── المدفوعات والأقساط ───────── */
function PayPage({ p, update, show }: { p: Patient; update: Update; show: Show }) {
  const m = money(p);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('شبكة');
  const [error, setError] = useState('');
  const [down, setDown] = useState(String(p.schedule?.down ?? Math.round(m.total * 0.25)));
  const [months, setMonths] = useState(p.schedule?.months ?? 4);
  const [planError, setPlanError] = useState('');
  const [confirm, setConfirm] = useState<Payment | null>(null);
  const [saving, run] = usePending();

  const pay = (e: FormEvent) => {
    e.preventDefault();
    const v = Number(amount);
    if (!(v > 0)) return setError('أدخل مبلغاً أكبر من صفر.');
    if (v > m.due) return setError(`المبلغ أكبر من المتبقي (${sar(m.due)}).`);
    run(() => {
      update(p.id, (q) => ({ ...q, payments: [...q.payments, { id: uid(), date: todayIso(), amount: v, method }] }));
      setAmount('');
      show(`سُجلت دفعة ${sar(v)}`);
    });
  };
  const split = (e: FormEvent) => {
    e.preventDefault();
    const d = Number(down);
    if (!(d >= 0) || d >= m.total) return setPlanError('الدفعة الأولى يجب أن تكون أقل من الإجمالي.');
    update(p.id, (q) => ({ ...q, schedule: { down: d, months, start: todayIso() } }));
    show('حُدّث جدول الأقساط');
  };

  const rows: { label: string; date: string; amount: number; covered: number }[] = [];
  if (p.schedule) {
    const { start, months: n } = p.schedule;
    const d = Math.min(p.schedule.down, m.total);
    const each = Math.floor((m.total - d) / n);
    let left = m.paid;
    for (let i = 0; i <= n; i++) {
      const a = i === 0 ? d : i === n ? m.total - d - each * (n - 1) : each;
      const covered = Math.min(a, left);
      left -= covered;
      rows.push({ label: i === 0 ? 'الدفعة الأولى' : `القسط ${i}`, date: addDays(start, i * 30), amount: a, covered });
    }
  }

  return (
    <div className={x.payLayout}>
      <div className={x.column}>
        <section className={x.balance}>
          <p>المتبقي على {p.name}</p>
          <strong>{sar(Math.max(0, m.due))}</strong>
          {m.due < 0 && <p>رصيد زائد للمريض: {sar(-m.due)}</p>}
          <Bar value={m.total ? (m.paid / m.total) * 100 : 0} />
          <p>مدفوع {sar(m.paid)} من {sar(m.total)} شامل الضريبة</p>
        </section>
        <section className={x.panel}>
          <h2>تسجيل دفعة</h2>
          <form className={s.stack} onSubmit={pay} noValidate>
            <div className={s.formGrid}>
              <label className={s.field}>
                <span>المبلغ (ر.س)</span>
                <input className={s.input} inputMode="numeric" value={amount} aria-invalid={!!error} onChange={(e) => { setAmount(e.target.value.replace(/[^\d]/g, '')); setError(''); }} />
              </label>
              <label className={s.field}>
                <span>طريقة الدفع</span>
                <select className={s.input} value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option>شبكة</option>
                  <option>نقداً</option>
                  <option>تحويل</option>
                </select>
              </label>
            </div>
            {error && <p className={x.err} role="alert">{error}</p>}
            <button className={s.btnPrimary} disabled={saving || m.due <= 0}>{saving ? 'جارٍ التسجيل' : m.due <= 0 ? 'الحساب مسدد' : 'تسجيل الدفعة'}</button>
          </form>
        </section>
        <section className={x.panel}>
          <h2>سجل الدفعات</h2>
          {p.payments.length === 0 ? (
            <Empty icon="receipt" title="لا دفعات مسجلة" />
          ) : (
            <ul className={x.receipts}>
              {p.payments.map((y) => (
                <li key={y.id}>
                  <div className={s.grow}>
                    <strong>{sar(y.amount)}</strong>
                    <small>{gDate(y.date)} | {y.method}</small>
                  </div>
                  <button type="button" className={x.iconBtn} aria-label={`إلغاء دفعة ${y.amount} ريال`} onClick={() => setConfirm(y)}><Icon name="trash" size={18} /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <section className={x.panel}>
        <h2>جدول الأقساط</h2>
        <form className={x.inline} onSubmit={split} noValidate>
          <label className={`${s.field} ${s.grow}`}>
            <span>الدفعة الأولى (ر.س)</span>
            <input className={s.input} inputMode="numeric" value={down} onChange={(e) => { setDown(e.target.value.replace(/[^\d]/g, '')); setPlanError(''); }} />
          </label>
          <label className={s.field}>
            <span>عدد الأقساط</span>
            <select className={s.input} value={months} onChange={(e) => setMonths(Number(e.target.value))}>{[2, 3, 4, 6, 12].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          <button className={s.btn} disabled={m.total === 0}>{p.schedule ? 'إعادة الجدولة' : 'إنشاء الجدول'}</button>
        </form>
        {planError && <p className={x.err} role="alert">{planError}</p>}
        {rows.length === 0 ? (
          <Empty icon="calendar" title="لا يوجد جدول أقساط" hint="حدد الدفعة الأولى وعدد الأشهر." />
        ) : (
          <ol className={x.schedule}>
            {rows.map((r) => {
              const state: [Tone, string] = r.covered >= r.amount ? ['ok', 'مدفوع'] : r.date < todayIso() ? ['bad', 'متأخر'] : r.covered > 0 ? ['warn', 'مدفوع جزئياً'] : ['info', 'قادم'];
              return (
                <li key={r.label}>
                  <div className={s.grow}>
                    <strong>{r.label}</strong>
                    <small>{gDate(r.date)} الموافق {hijri(r.date)}</small>
                  </div>
                  <span className={x.cost}>{sar(r.amount)}</span>
                  <Tag t={state[0]}>{state[1]}</Tag>
                </li>
              );
            })}
          </ol>
        )}
      </section>
      {confirm && (
        <Dialog title="إلغاء دفعة" onClose={() => setConfirm(null)}>
          <p>ستُلغى دفعة {sar(confirm.amount)} ويعود مبلغها إلى المتبقي.</p>
          <div className={x.dialogActions}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                update(p.id, (q) => ({ ...q, payments: q.payments.filter((y) => y.id !== confirm.id) }));
                setConfirm(null);
                show('أُلغيت الدفعة');
              }}
            >
              إلغاء الدفعة
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── المعمل ───────── */
function LabPage({ orders, patients, setOrders, show }: { orders: LabOrder[]; patients: Patient[]; setOrders: (fn: (o: LabOrder[]) => LabOrder[]) => void; show: Show }) {
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');
  const [confirm, setConfirm] = useState<LabOrder | null>(null);
  const list = orders.filter((o) => filter === 'all' || (filter === 'done') === (o.stage === 3)).sort((a, b) => a.due.localeCompare(b.due));
  const nameOf = (id: string) => patients.find((p) => p.id === id)?.name ?? 'مريض';
  return (
    <>
      <div className={s.segmented} role="group" aria-label="تصفية الطلبات">
        {([['open', 'الجارية'], ['done', 'المركبة'], ['all', 'الكل']] as const).map(([k, l]) => (
          <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty icon="truck" title="لا طلبات في هذا القسم" hint="أرسل طلباً من خطة العلاج لأي تاج أو زرعة." />
      ) : (
        <ul className={x.orders}>
          {list.map((o) => {
            const late = o.stage < 2 && o.due < todayIso();
            return (
              <li key={o.id}>
                <span className={x.shade}>{o.shade}</span>
                <div className={x.orderInfo}>
                  <h2>{o.work} للسن <span className={s.num}>{o.tooth}</span></h2>
                  <p>{nameOf(o.patient)} | التسليم {gDate(o.due)}</p>
                  {late && <Tag t="bad">متأخر عن موعده</Tag>}
                </div>
                <ol className={x.stepper} aria-label={`المرحلة الحالية: ${STAGES[o.stage]}`}>
                  {STAGES.map((st, i) => (
                    <li key={st} className={i <= o.stage ? x.reached : ''} aria-current={i === o.stage ? 'step' : undefined}>
                      <i aria-hidden="true">{i < o.stage ? <Icon name="check" size={14} /> : i + 1}</i>
                      {st}
                    </li>
                  ))}
                </ol>
                <div className={x.actions}>
                  {o.stage < 3 && (
                    <button
                      type="button"
                      className={`${s.btnPrimary} ${s.sm}`}
                      onClick={() => {
                        const next = (o.stage + 1) as LabStage;
                        setOrders((all) => all.map((y) => (y.id === o.id ? { ...y, stage: next } : y)));
                        show(`الطلب الآن: ${STAGES[next]}`);
                      }}
                    >
                      انقل إلى «{STAGES[o.stage + 1]}»
                    </button>
                  )}
                  <button type="button" className={x.iconBtn} aria-label={`حذف طلب السن ${o.tooth}`} onClick={() => setConfirm(o)}><Icon name="trash" size={18} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {confirm && (
        <Dialog title="حذف طلب المعمل" onClose={() => setConfirm(null)}>
          <p>سيُحذف طلب {confirm.work} للمريض {nameOf(confirm.patient)}.</p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btnDanger} onClick={() => { setOrders((all) => all.filter((y) => y.id !== confirm.id)); setConfirm(null); show('حُذف الطلب'); }}>حذف الطلب</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function LabDialog({ patient, tooth, onClose, onSend }: { patient: Patient; tooth: number; onClose: () => void; onSend: (o: Omit<LabOrder, 'id' | 'stage'>) => void }) {
  const [work, setWork] = useState(WORKS[0]);
  const [shade, setShade] = useState('A2');
  const [due, setDue] = useState(addDays(todayIso(), 7));
  const [error, setError] = useState('');
  const [sending, run] = usePending();
  return (
    <Dialog title={`طلب معمل للسن ${tooth}`} onClose={onClose}>
      <form
        className={s.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!due || due <= todayIso()) return setError('اختر موعد تسليم بعد اليوم.');
          run(() => onSend({ patient: patient.id, tooth, work, shade, due }));
        }}
      >
        <label className={s.field}>
          <span>نوع العمل</span>
          <select className={s.input} value={work} onChange={(e) => setWork(e.target.value)}>{WORKS.map((w) => <option key={w}>{w}</option>)}</select>
        </label>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>درجة اللون</span>
            <select className={s.input} value={shade} onChange={(e) => setShade(e.target.value)}>{SHADES.map((w) => <option key={w}>{w}</option>)}</select>
          </label>
          <label className={s.field}>
            <span>موعد التسليم</span>
            <input type="date" className={s.input} value={due} onChange={(e) => { setDue(e.target.value); setError(''); }} />
          </label>
        </div>
        {error && <p className={x.err} role="alert">{error}</p>}
        <button className={s.btnPrimary} disabled={sending}>{sending ? 'جارٍ الإرسال' : 'إرسال الطلب'}</button>
      </form>
    </Dialog>
  );
}

/* ───────── المرضى ───────── */
function PatientsPage({ patients, href, go, onAdd }: { patients: Patient[]; href: (id: string) => string; go: (id: string) => void; onAdd: (p: Patient) => void }) {
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', age: '' });
  const [errors, setErrors] = useState<Partial<typeof form>>({});
  const [saving, run] = usePending();
  const list = patients.filter((p) => p.name.includes(q.trim()) || p.phone.includes(q.trim()));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: Partial<typeof form> = {};
    if (form.name.trim().length < 3) err.name = 'اكتب الاسم الكامل.';
    if (!/^05\d{8}$/.test(form.phone)) err.phone = 'رقم من 10 خانات يبدأ بـ 05.';
    const age = Number(form.age);
    if (!(age >= 3 && age <= 110)) err.age = 'العمر بين 3 و110.';
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => onAdd({ id: `p-${uid()}`, name: form.name.trim(), phone: form.phone, age, alert: '', teeth: {}, plan: [], notes: [], payments: [], schedule: null }));
  };
  const fields = [
    { k: 'name', label: 'الاسم', mode: 'text' },
    { k: 'phone', label: 'الجوال', mode: 'tel' },
    { k: 'age', label: 'العمر', mode: 'numeric' },
  ] as const;

  return (
    <>
      <div className={x.toolbar}>
        <label className={`${s.field} ${s.grow}`}>
          <span>بحث بالاسم أو الجوال</span>
          <input type="search" className={s.input} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button type="button" className={s.btnPrimary} onClick={() => setAdding(true)}><Icon name="plus" size={16} /> مريض جديد</button>
      </div>
      {list.length === 0 ? (
        <Empty icon="search" title="لا نتائج مطابقة" action={<button type="button" className={s.btn} onClick={() => setQ('')}>مسح البحث</button>} />
      ) : (
        <ul className={x.patients}>
          {list.map((p) => {
            const m = money(p);
            return (
              <li key={p.id}>
                <Link to={href(p.id)} go={() => go(p.id)} className={x.patient}>
                  <span className={x.strip} aria-hidden="true">
                    {[[18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]].map((row, r) => (
                      <span key={r}>{row.map((n) => <i key={n} className={p.teeth[n] ? x[p.teeth[n]] : ''} />)}</span>
                    ))}
                  </span>
                  <span className={x.who}>
                    <strong>{p.name}</strong>
                    <small>{p.age} سنة | <span className={s.num}>{p.phone}</span></small>
                  </span>
                  <span className={x.pmeta}>
                    <small>{arCount(p.plan.filter((i) => !i.done).length, 'إجراء متبق', 'إجراءان متبقيان', 'إجراءات متبقية', 'إجراء متبق')}</small>
                    <small>{m.due > 0 ? `عليه ${sar(m.due)}` : 'لا مستحقات'}</small>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {adding && (
        <Dialog title="مريض جديد" onClose={() => setAdding(false)}>
          <form className={s.stack} onSubmit={submit} noValidate>
            {fields.map((f) => (
              <label key={f.k} className={s.field}>
                <span>{f.label}</span>
                <input className={s.input} inputMode={f.mode} value={form[f.k]} aria-invalid={!!errors[f.k]} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} />
                {errors[f.k] && <em className={x.err}>{errors[f.k]}</em>}
              </label>
            ))}
            <button className={s.btnPrimary} disabled={saving}>{saving ? 'جارٍ الإضافة' : 'إضافة وفتح المخطط'}</button>
          </form>
        </Dialog>
      )}
    </>
  );
}

/* ───────── الهيكل ───────── */
const pages = ['patients', 'chart', 'plan', 'payments', 'lab'] as const;
type Page = (typeof pages)[number];
const META: Record<Page, { label: string; icon: IconName }> = {
  patients: { label: 'المرضى', icon: 'users' },
  chart: { label: 'المخطط', icon: 'grid' },
  plan: { label: 'الخطة', icon: 'layers' },
  payments: { label: 'المدفوعات', icon: 'wallet' },
  lab: { label: 'المعمل', icon: 'truck' },
};
const PATIENT_PAGES: Page[] = ['chart', 'plan', 'payments'];

export default function Ibtisama() {
  const { page, param, go, href } = useRoute('ibtisama', pages, 'patients');
  const [patients, setPatients] = usePersisted<Patient[]>('ibtisama:patients', seedPatients);
  const [orders, setOrders] = usePersisted<LabOrder[]>('ibtisama:lab', seedLab);
  const [last, setLast] = usePersisted<string>('ibtisama:last', 'p-101');
  const [labTooth, setLabTooth] = useState<number | null>(null);
  const [toast, show] = useToast();

  const isPatientPage = PATIENT_PAGES.includes(page);
  const patient = isPatientPage ? patients.find((p) => p.id === (param || last)) : undefined;
  const currentId = patient?.id ?? last;
  useTitle(`${patient ? `${META[page].label}: ${patient.name}` : META[page].label} — ابتسامة`);

  const update: Update = (id, fn) => setPatients((all) => all.map((p) => (p.id === id ? fn(p) : p)));
  const open = (p: Page, id: string) => {
    setLast(id);
    go(p, id);
  };
  const target = (p: Page) => (PATIENT_PAGES.includes(p) ? currentId : undefined);

  return (
    <div className={x.theme}>
      <nav className={x.rail} aria-label="أقسام العيادة">
        <span className={x.brand}>
          <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
            <path d="M8 4c3 0 5 2 8 2s5-2 8-2c4 0 6 4 5 9-1 4-3 5-3 9-1 4-2 7-4 7s-2-8-6-8-4 8-6 8-3-3-4-7c0-4-2-5-3-9-1-5 1-9 5-9z" />
          </svg>
          <b>ابتسامة</b>
        </span>
        {pages.map((p) => (
          <Link key={p} to={href(p, target(p))} go={() => go(p, target(p))} current={page === p} className={x.navItem}>
            <Icon name={META[p].icon} size={22} />
            <span>{META[p].label}</span>
          </Link>
        ))}
      </nav>

      <main className={x.main}>
        {!isPatientPage && (
          <header className={x.head}>
            <h1>{page === 'lab' ? 'طلبات المعمل' : 'مرضى العيادة'}</h1>
            <p>{gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })} | {hijri(todayIso())}</p>
          </header>
        )}
        {isPatientPage && patient && (
          <header className={x.head}>
            <div className={x.headRow}>
              <h1>{patient.name}</h1>
              {patient.alert && (
                <span className={x.alert}><Icon name="alert" size={16} /> {patient.alert}</span>
              )}
              <label className={x.switch}>
                <span>تبديل المريض</span>
                <select className={s.input} value={patient.id} onChange={(e) => open(page, e.target.value)}>{patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </label>
            </div>
            <p>{patient.age} سنة | <span className={s.num}>{patient.phone}</span></p>
          </header>
        )}

        {isPatientPage && !patient && <header className={x.head}><h1>{META[page].label}</h1></header>}

        <div className={x.body} key={`${page}-${patient?.id ?? ''}`}>
          {page === 'patients' && (
            <PatientsPage
              patients={patients}
              href={(id) => href('chart', id)}
              go={(id) => open('chart', id)}
              onAdd={(p) => {
                setPatients((all) => [p, ...all]);
                show('أُضيف المريض');
                open('chart', p.id);
              }}
            />
          )}
          {isPatientPage && !patient && (
            <Empty
              icon="user"
              title="هذا الملف غير موجود"
              hint="ربما أُعيدت البيانات أو الرابط غير صحيح."
              action={<Link to={href('patients')} go={() => go('patients')} className={s.btnPrimary}>العودة إلى المرضى</Link>}
            />
          )}
          {page === 'chart' && patient && <ChartPage p={patient} update={update} show={show} planHref={href('plan', patient.id)} goPlan={() => open('plan', patient.id)} />}
          {page === 'plan' && patient && <PlanPage p={patient} update={update} show={show} lab={orders} onLab={setLabTooth} />}
          {page === 'payments' && patient && <PayPage p={patient} update={update} show={show} />}
          {page === 'lab' && <LabPage orders={orders} patients={patients} setOrders={setOrders} show={show} />}
        </div>
      </main>

      {labTooth !== null && patient && (
        <LabDialog
          patient={patient}
          tooth={labTooth}
          onClose={() => setLabTooth(null)}
          onSend={(o) => {
            setOrders((all) => [...all, { ...o, id: uid(), stage: 0 }]);
            setLabTooth(null);
            show('أُرسل الطلب إلى المعمل');
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}
