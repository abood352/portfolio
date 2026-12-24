import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { arCount, gDate, hijri, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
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
  /** tooth state and auto note before completion, used by undo */
  prev?: Cond | null;
  noteId?: string;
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
  file: string;
  citizen: boolean;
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
type Tone = 'ok' | 'warn' | 'bad' | 'info';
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
  filling: { label: 'حشوة ضوئية', cost: 375, needsTooth: true, result: 'filling' },
  rootcanal: { label: 'علاج عصب', cost: 1150, needsTooth: true, result: 'filling' },
  crown: { label: 'تاج خزفي', cost: 1650, needsTooth: true, result: 'crown' },
  extract: { label: 'خلع', cost: 300, needsTooth: true, result: 'missing' },
  implant: { label: 'زرعة مع تاج', cost: 4500, needsTooth: true, result: 'crown' },
  clean: { label: 'تقليح', cost: 287.5, needsTooth: false },
};
const SUGGEST: Record<Cond, ProcId> = { caries: 'filling', filling: 'crown', crown: 'crown', missing: 'implant' };
const PHASES: Record<Phase, string> = { 1: 'طارئ', 2: 'ترميم', 3: 'تعويضات' };
const STAGES = ['أُرسلت', 'قيد التصنيع', 'جاهزة', 'رُكّبت'];
const WORKS = ['تاج خزفي', 'تاج زيركون', 'جسر ثلاثي', 'تعويض جزئي'];
const SHADES = ['A1', 'A2', 'A3', 'B1', 'B2'];
const VAT = 0.15;

const seedPatients = (): Patient[] => {
  const t = todayIso();
  const item = (id: string, tooth: number | null, proc: ProcId, phase: Phase, done = false): PlanItem => ({ id, tooth, proc, phase, done, cost: PROCS[proc].cost });
  return [
    {
      id: 'p-101', file: '0417', citizen: true, name: 'نورة العتيبي', age: 34, phone: '0551204873', alert: 'حساسية بنسلين',
      teeth: { '16': 'caries', '26': 'filling', '36': 'filling', '46': 'missing', '11': 'crown', '38': 'missing' },
      plan: [item('a1', 36, 'rootcanal', 1, true), item('a2', 16, 'filling', 2), item('a3', 36, 'crown', 2), item('a4', 46, 'implant', 3), item('a5', null, 'clean', 1, true)],
      notes: [
        { id: 'n1', date: addDays(t, -34), tooth: 36, text: '36: فتح لب، 3 قنوات، ضماد Ca(OH)2. مراجعة بعد أسبوعين.' },
        { id: 'n2', date: addDays(t, -6), tooth: null, text: 'تقليح فكين. نزف لثوي خفيف عند 31-41.' },
      ],
      payments: [{ id: 'y1', date: addDays(t, -34), amount: 1000, method: 'مدى' }],
      schedule: { down: 1000, months: 4, start: addDays(t, -34) },
    },
    {
      id: 'p-102', file: '0583', citizen: true, name: 'فهد القحطاني', age: 45, phone: '0503388120', alert: 'ضغط، يأخذ Amlodipine 5mg',
      teeth: { '14': 'filling', '24': 'caries', '47': 'crown', '37': 'filling' },
      plan: [item('b1', 24, 'filling', 2), item('b2', null, 'clean', 1)],
      notes: [{ id: 'n3', date: addDays(t, -12), tooth: 24, text: '24 تسوس إطباقي. حشوة ضوئية الزيارة القادمة.' }],
      payments: [],
      schedule: null,
    },
    {
      id: 'p-103', file: '1129', citizen: false, name: 'ريم حداد', age: 27, phone: '0567741902', alert: '',
      teeth: { '18': 'missing', '28': 'missing', '45': 'caries' },
      plan: [item('c1', 45, 'filling', 2)],
      notes: [],
      payments: [],
      schedule: null,
    },
    {
      id: 'p-104', file: '0236', citizen: true, name: 'سلطان الدوسري', age: 52, phone: '0539015566', alert: 'سكري نوع 2، آخر HbA1c 7.9',
      teeth: { '21': 'crown', '22': 'crown', '35': 'crown', '17': 'filling' },
      plan: [item('d1', 35, 'implant', 3, true)],
      notes: [{ id: 'n4', date: addDays(t, -90), tooth: 35, text: '35 تركيب التاج على الزرعة. الإطباق سليم.' }],
      payments: [{ id: 'y2', date: addDays(t, -90), amount: 4500, method: 'تحويل' }],
      schedule: null,
    },
    {
      id: 'p-105', file: '0764', citizen: true, name: 'عبدالرحمن بن محمد آل الشيخ مبارك', age: 63, phone: '0554470918', alert: 'مميع دم Aspirin 81mg',
      teeth: { '36': 'missing', '37': 'missing', '27': 'caries' },
      plan: [item('e1', 27, 'extract', 1), item('e2', 36, 'implant', 3)],
      notes: [{ id: 'n5', date: addDays(t, -3), tooth: 27, text: '27 جذر متبق. خلع بعد تقرير طبيب القلب.' }],
      payments: [],
      schedule: null,
    },
    {
      id: 'p-106', file: '1302', citizen: true, name: 'ليان ماجد الحربي', age: 8, phone: '', alert: '',
      teeth: { '16': 'caries', '46': 'filling' },
      plan: [item('f1', 16, 'filling', 2)],
      notes: [{ id: 'n6', date: addDays(t, -20), tooth: 46, text: '46 حشوة ضوئية. متعاونة، بدون تخدير.' }],
      payments: [],
      schedule: null,
    },
    {
      id: 'p-107', file: '1318', citizen: false, name: 'محمد إقبال خان', age: 19, phone: '0580263347', alert: '',
      teeth: {},
      plan: [],
      notes: [],
      payments: [],
      schedule: null,
    },
    {
      id: 'p-108', file: '0951', citizen: true, name: 'هيا سعد الشمري', age: 41, phone: '0542986031', alert: 'ربو',
      teeth: { '15': 'filling', '25': 'filling', '47': 'caries' },
      plan: [item('g1', 47, 'rootcanal', 1)],
      notes: [{ id: 'n7', date: addDays(t, -1), tooth: 47, text: '47 ألم ليلي. يحتاج علاج عصب.' }],
      payments: [],
      schedule: null,
    },
    {
      id: 'p-109', file: '0309', citizen: false, name: 'طارق منصور الأنصاري', age: 58, phone: '0596120447', alert: '',
      teeth: { '11': 'crown', '21': 'filling', '48': 'missing' },
      plan: [item('h1', null, 'clean', 1, true)],
      notes: [],
      payments: [{ id: 'y3', date: addDays(t, -47), amount: 330.63, method: 'نقداً' }],
      schedule: null,
    },
  ];
};
const seedLab = (): LabOrder[] => {
  const t = todayIso();
  return [
    { id: 'l-1', patient: 'p-101', tooth: 36, work: 'تاج خزفي', shade: 'A2', due: addDays(t, 4), stage: 1 },
    { id: 'l-2', patient: 'p-102', tooth: 47, work: 'تاج خزفي', shade: 'A3', due: addDays(t, -2), stage: 2 },
    { id: 'l-3', patient: 'p-104', tooth: 35, work: 'تاج خزفي', shade: 'B1', due: addDays(t, -92), stage: 3 },
  ];
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const rateOf = (p: Patient) => (p.citizen ? 0 : VAT);

function money(p: Patient) {
  const sub = p.plan.reduce((a, i) => a + i.cost, 0);
  const vat = round2(sub * rateOf(p));
  const total = round2(sub + vat);
  const paid = round2(p.payments.reduce((a, i) => a + i.amount, 0));
  const doneSub = p.plan.reduce((a, i) => a + (i.done ? i.cost : 0), 0);
  const doneTotal = round2(doneSub + round2(doneSub * rateOf(p)));
  return { sub, vat, total, paid, due: round2(total - paid), doneDue: Math.max(0, round2(doneTotal - paid)) };
}

/** Installment rows, with the paid amount spread over them in order. */
function installments(p: Patient) {
  const rows: { label: string; date: string; amount: number; covered: number }[] = [];
  if (!p.schedule) return rows;
  const m = money(p);
  const { start, months: n } = p.schedule;
  const d = Math.min(p.schedule.down, m.total);
  const each = Math.floor(((m.total - d) / n) * 100) / 100;
  let left = m.paid;
  for (let i = 0; i <= n; i++) {
    const a = round2(i === 0 ? d : i === n ? m.total - d - each * (n - 1) : each);
    const covered = Math.min(a, left);
    left = round2(left - covered);
    rows.push({ label: i === 0 ? 'الدفعة الأولى' : `القسط ${i}`, date: addDays(start, i * 30), amount: a, covered });
  }
  return rows;
}

const remaining = (n: number) => (n === 0 ? 'لا إجراءات متبقية' : arCount(n, 'إجراء واحد متبق', 'إجراءان متبقيان', 'إجراءات متبقية', 'إجراء متبق'));

const fileLine = (p: Patient) => `ملف ${p.file} | ${p.age} سنة | ${p.phone || 'بلا جوال'}`;

function quoteText(p: Patient) {
  const m = money(p);
  return [
    'عيادة ابتسامة | عرض سعر',
    `${p.name} | ملف ${p.file}`,
    gDate(todayIso(), { day: 'numeric', month: 'long', year: 'numeric' }),
    '',
    ...p.plan.map((i) => `${i.tooth ?? 'الفم'} ${PROCS[i.proc].label}: ${sar(i.cost, 2)}${i.done ? ' (منجز)' : ''}`),
    '',
    `الضريبة ${rateOf(p) * 100}%: ${sar(m.vat, 2)}`,
    `الإجمالي: ${sar(m.total, 2)}`,
    `المدفوع: ${sar(m.paid, 2)}`,
    `المتبقي: ${sar(Math.max(0, m.due), 2)}`,
    ...(p.schedule ? ['', ...installments(p).map((r) => `${r.label} ${gDate(r.date)}: ${sar(r.amount, 2)}`)] : []),
  ].join('\n');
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

/* ───────── قطع مشتركة ───────── */
/** Tooth number inside its Palmer quadrant bracket; a plus stands for the whole mouth. */
function ToothNo({ n, big }: { n: number | null; big?: boolean }) {
  const size = big ? x.bigNo : x.chip;
  if (n === null) return <span className={`${size} ${x.whole}`} role="img" aria-label="كامل الفم">+</span>;
  return <span className={`${size} ${x[`q${Math.floor(n / 10)}`]}`}>{n}</span>;
}

function Status({ t, children }: { t: Tone; children: ReactNode }) {
  return <b className={`${x.status} ${x[t]}`}>{children}</b>;
}

function Empty({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <p>{title}</p>
      {action}
    </div>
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
      show('موجود في الخطة', 'err');
      return;
    }
    const phase: Phase = proc === 'implant' ? 3 : proc === 'extract' || proc === 'rootcanal' ? 1 : 2;
    update(p.id, (q) => ({ ...q, plan: [...q.plan, { id: uid(), tooth: selected, proc, cost: PROCS[proc].cost, phase, done: false }] }));
    show(`${selected} ${PROCS[proc].label} في الخطة`);
  };
  const saveNote = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim().length < 5) {
      setError('5 أحرف على الأقل');
      return;
    }
    run(() => {
      update(p.id, (q) => ({ ...q, notes: [{ id: uid(), date: todayIso(), tooth: selected, text: text.trim() }, ...q.notes] }));
      setText('');
      show('حُفظت الملاحظة');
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
              <b className={x.num}>{Object.values(p.teeth).filter((v) => v === c).length}</b>
            </li>
          ))}
          <li>
            <i className={x.dot} />
            ضمن الخطة
          </li>
        </ul>
      </section>

      <div className={x.sheet}>
        <section className={x.panel} aria-live="polite">
          <label className={x.field}>
            <span>السن</span>
            <select className={x.input} value={selected ?? ''} onChange={(e) => setSelected(e.target.value ? Number(e.target.value) : null)}>
              <option value="">اختر سناً</option>
              {[...TEETH].sort((a, b) => a.n - b.n).map((t) => (
                <option key={t.n} value={t.n}>{t.n} {toothName(t.n)}</option>
              ))}
            </select>
          </label>
          {selected && (
            <>
              <div className={x.toothHead}>
                <ToothNo n={selected} big />
                <div>
                  <h2>{toothName(selected)}</h2>
                  <Status t={cond ? CONDS[cond].tone : 'ok'}>{cond ? CONDS[cond].label : 'سليم'}</Status>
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
                <label className={`${x.field} ${x.grow}`}>
                  <span>إجراء علاجي</span>
                  <select className={x.input} name="proc" defaultValue={suggested}>
                    {(Object.keys(PROCS) as ProcId[]).filter((k) => PROCS[k].needsTooth).map((k) => (
                      <option key={k} value={k}>{PROCS[k].label} ({sar(PROCS[k].cost)})</option>
                    ))}
                  </select>
                </label>
                <button className={x.btnPrimary}>أضف للخطة</button>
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
              <Link to={planHref} go={goPlan} className={x.textLink}>افتح خطة العلاج ({remaining(open.length)})</Link>
            </>
          )}
        </section>

        <section className={x.panel}>
          <h2>ملاحظات الزيارات</h2>
          <form className={x.stack} onSubmit={saveNote} noValidate>
            <label className={x.field}>
              <span>{selected ? `ملاحظة جديدة عن السن ${selected}` : 'ملاحظة جديدة'}</span>
              <textarea
                className={x.input}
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
            <button className={x.btn} disabled={saving}>{saving ? 'جارٍ الحفظ' : 'احفظ'}</button>
          </form>
          {p.notes.length === 0 ? (
            <Empty title="لا ملاحظات" />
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
    const noteId = uid();
    update(p.id, (q) => ({
      ...q,
      plan: q.plan.map((i) => (i.id === item.id ? { ...i, done: true, noteId, prev: item.tooth ? (q.teeth[item.tooth] ?? null) : null } : i)),
      teeth: item.tooth && proc.result ? { ...q.teeth, [item.tooth]: proc.result } : q.teeth,
      notes: [{ id: noteId, date: todayIso(), tooth: item.tooth, text: `${item.tooth ?? ''} ${proc.label}: تم`.trim() }, ...q.notes],
    }));
    show(`تم ${proc.label}`);
  };
  const undo = (item: PlanItem) => {
    update(p.id, (q) => {
      const teeth = { ...q.teeth };
      // seed items carry no snapshot, so their tooth state is left as is
      if (item.tooth && item.prev !== undefined) {
        if (item.prev) teeth[item.tooth] = item.prev;
        else delete teeth[item.tooth];
      }
      return { ...q, teeth, plan: q.plan.map((i) => (i.id === item.id ? { ...i, done: false, prev: undefined, noteId: undefined } : i)), notes: q.notes.filter((n) => n.id !== item.noteId) };
    });
    show('أُلغي الإنجاز');
  };
  const copyQuote = () => {
    const fail = () => show('تعذر النسخ', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(quoteText(p)).then(() => show('نُسخ عرض السعر'), fail);
  };
  const remove = (item: PlanItem) => {
    update(p.id, (q) => ({ ...q, plan: q.plan.filter((i) => i.id !== item.id) }));
    setConfirm(null);
    show('حُذف الإجراء من الخطة');
  };

  const subtotal = (items: PlanItem[]) => sar(items.reduce((a, i) => a + i.cost, 0), 2);

  return (
    <>
      {p.plan.length === 0 ? (
        <Empty title="الخطة فارغة" />
      ) : (
        <>
          <p className={x.line}>أُنجز <b>{done}</b> من <b>{p.plan.length}</b></p>
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.planTable}`}>
              <thead>
                <tr>
                  <th scope="col">السن</th>
                  <th scope="col">الإجراء</th>
                  <th scope="col">المرحلة</th>
                  <th scope="col" className={x.money}>التكلفة</th>
                  <th scope="col"><span className={x.srOnly}>الحالة</span></th>
                </tr>
              </thead>
              {([1, 2, 3] as Phase[]).map((ph) => {
                const items = p.plan.filter((i) => i.phase === ph);
                if (!items.length) return null;
                return (
                  <tbody key={ph}>
                    <tr className={x.phaseRow}>
                      <th colSpan={3} scope="rowgroup">المرحلة {ph}: {PHASES[ph]}</th>
                      <td className={x.money}>{subtotal(items)}</td>
                      <td />
                    </tr>
                    {items.map((i) => {
                      const needsLab = i.tooth !== null && (i.proc === 'crown' || i.proc === 'implant');
                      const sent = lab.some((o) => o.patient === p.id && o.tooth === i.tooth && o.stage < 3);
                      return (
                        <tr key={i.id} className={i.done ? x.isDone : undefined}>
                          <td className={x.cTooth}><ToothNo n={i.tooth} /></td>
                          <td className={x.cMain}>
                            <strong>{PROCS[i.proc].label}</strong>
                            <small>{i.tooth ? toothName(i.tooth) : 'كامل الأسنان'}</small>
                          </td>
                          <td className={x.cPhase}>
                            <select className={x.input} aria-label={`مرحلة ${PROCS[i.proc].label}`} value={i.phase} disabled={i.done} onChange={(e) => update(p.id, (q) => ({ ...q, plan: q.plan.map((y) => (y.id === i.id ? { ...y, phase: Number(e.target.value) as Phase } : y)) }))}>
                              <option value={1}>1</option>
                              <option value={2}>2</option>
                              <option value={3}>3</option>
                            </select>
                          </td>
                          <td className={x.money}>{sar(i.cost, 2)}</td>
                          <td className={x.cEnd}>
                            <div className={x.actions}>
                              {needsLab && !i.done && (
                                <button type="button" className={x.btn} disabled={sent} onClick={() => onLab(i.tooth!)}>{sent ? 'لدى المعمل' : 'أرسل للمعمل'}</button>
                              )}
                              {i.done ? (
                                <>
                                  <Status t="ok">منجز</Status>
                                  <button type="button" className={x.textButton} onClick={() => undo(i)}>إلغاء الإنجاز</button>
                                </>
                              ) : (
                                <>
                                  <button type="button" className={x.btnPrimary} onClick={() => complete(i)}>تم الإنجاز</button>
                                  <button type="button" className={x.iconBtn} aria-label={`حذف ${PROCS[i.proc].label}`} onClick={() => setConfirm(i)}><Icon name="trash" size={18} /></button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
              <tfoot>
                <tr><th colSpan={3} scope="row">قبل الضريبة</th><td className={x.money}>{sar(m.sub, 2)}</td><td /></tr>
                <tr><th colSpan={3} scope="row">ضريبة {rateOf(p) * 100}%</th><td className={x.money}>{sar(m.vat, 2)}</td><td /></tr>
                <tr className={x.grand}><th colSpan={3} scope="row">الإجمالي</th><td className={x.money}>{sar(m.total, 2)}</td><td /></tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
      <div className={x.quoteActions}>
        <button
          type="button"
          className={x.btn}
          disabled={p.plan.some((i) => i.proc === 'clean' && !i.done)}
          onClick={() => {
            update(p.id, (q) => ({ ...q, plan: [...q.plan, { id: uid(), tooth: null, proc: 'clean', cost: PROCS.clean.cost, phase: 1, done: false }] }));
            show('أُضيف التقليح');
          }}
        >
          <Icon name="plus" size={16} /> أضف تقليح
        </button>
        <button type="button" className={x.btn} disabled={!p.plan.length} onClick={copyQuote}>نسخ عرض السعر</button>
        <button type="button" className={x.btn} disabled={!p.plan.length} onClick={() => window.print()}>طباعة</button>
      </div>
      <div className={x.printDoc}>{quoteText(p)}</div>
      {confirm && (
        <Dialog title="حذف إجراء" onClose={() => setConfirm(null)}>
          <p>حذف «{PROCS[confirm.proc].label}» من الخطة؟</p>
          <div className={x.dialogActions}>
            <button type="button" className={x.btnDanger} onClick={() => remove(confirm)}>حذف الإجراء</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>إلغاء</button>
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
  const [method, setMethod] = useState('مدى');
  const [error, setError] = useState('');
  const [down, setDown] = useState(String(p.schedule?.down ?? Math.round(m.total * 0.25)));
  const [months, setMonths] = useState(p.schedule?.months ?? 4);
  const [planError, setPlanError] = useState('');
  const [confirm, setConfirm] = useState<Payment | null>(null);
  const [saving, run] = usePending();

  const pay = (e: FormEvent) => {
    e.preventDefault();
    const v = Number(amount);
    if (!(v > 0)) return setError('أدخل المبلغ');
    if (v > m.due) return setError(`أكبر من المتبقي ${sar(m.due, 2)}`);
    run(() => {
      update(p.id, (q) => ({ ...q, payments: [...q.payments, { id: uid(), date: todayIso(), amount: v, method }] }));
      setAmount('');
      show(`سُجلت دفعة ${sar(v, 2)}`);
    });
  };
  const split = (e: FormEvent) => {
    e.preventDefault();
    const d = Number(down);
    if (!(d >= 0) || d >= m.total) return setPlanError('الدفعة الأولى أقل من الإجمالي');
    update(p.id, (q) => ({ ...q, schedule: { down: d, months, start: todayIso() } }));
    show('حُدّث جدول الأقساط');
  };

  const rows = installments(p);

  return (
    <div className={x.payLayout}>
      <section className={x.panel}>
        <h2>جدول الأقساط</h2>
        <form className={x.inline} onSubmit={split} noValidate>
          <label className={`${x.field} ${x.grow}`}>
            <span>الدفعة الأولى (ر.س)</span>
            <input className={x.input} inputMode="numeric" value={down} onChange={(e) => { setDown(e.target.value.replace(/[^\d.]/g, '')); setPlanError(''); }} />
          </label>
          <label className={x.field}>
            <span>عدد الأقساط</span>
            <select className={x.input} value={months} onChange={(e) => setMonths(Number(e.target.value))}>{[2, 3, 4, 6, 12].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          <button className={x.btn} disabled={m.total === 0}>{p.schedule ? 'إعادة الجدولة' : 'إنشاء الجدول'}</button>
        </form>
        {planError && <p className={x.err} role="alert">{planError}</p>}
        <p className={x.line}>
          مستحق عن المنجز <b>{sar(m.doneDue, 2)}</b>
          {m.due < 0 && <> | رصيد للمريض <b>{sar(-m.due, 2)}</b></>}
        </p>
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.payTable}`}>
            <thead>
              <tr>
                <th scope="col">الدفعة</th>
                <th scope="col">الاستحقاق</th>
                <th scope="col" className={x.money}>المبلغ</th>
                <th scope="col">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={4} className={x.none}>لا أقساط</td></tr>
              )}
              {rows.map((r) => {
                const state: [Tone, string] = r.covered >= r.amount ? ['ok', 'مدفوع'] : r.date < todayIso() ? ['bad', 'متأخر'] : r.covered > 0 ? ['warn', 'مدفوع جزئياً'] : ['info', 'قادم'];
                return (
                  <tr key={r.label}>
                    <td className={x.cMain}><strong>{r.label}</strong></td>
                    <td className={x.cDate}>{gDate(r.date)}<small>{hijri(r.date)}</small></td>
                    <td className={x.money}>{sar(r.amount, 2)}</td>
                    <td className={x.cState}><Status t={state[0]}>{state[1]}</Status></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr><th colSpan={2} scope="row">تقدير الخطة</th><td className={x.money}>{sar(m.total, 2)}</td><td /></tr>
              <tr><th colSpan={2} scope="row">المدفوع</th><td className={x.money}>{sar(m.paid, 2)}</td><td /></tr>
              <tr className={x.grand}><th colSpan={2} scope="row">المتبقي</th><td className={x.money}>{sar(Math.max(0, m.due), 2)}</td><td /></tr>
            </tfoot>
          </table>
        </div>
      </section>
      <div className={x.column}>
        <section className={x.panel}>
          <h2>دفعة جديدة</h2>
          <form className={x.stack} onSubmit={pay} noValidate>
            <div className={x.formGrid}>
              <label className={x.field}>
                <span>المبلغ (ر.س)</span>
                <input className={x.input} inputMode="decimal" value={amount} aria-invalid={!!error} onChange={(e) => { setAmount(e.target.value.replace(/[^\d.]/g, '')); setError(''); }} />
              </label>
              <label className={x.field}>
                <span>طريقة الدفع</span>
                <select className={x.input} value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option>مدى</option>
                  <option>نقداً</option>
                  <option>تحويل</option>
                </select>
              </label>
            </div>
            {error && <p className={x.err} role="alert">{error}</p>}
            <button className={x.btnPrimary} disabled={saving || m.due <= 0}>{saving ? 'جارٍ التسجيل' : m.total === 0 ? 'لا مبلغ مستحق' : m.due <= 0 ? 'الحساب مسدد' : 'سجّل دفعة'}</button>
          </form>
        </section>
        <section className={x.panel}>
          <h2>سجل الدفعات</h2>
          {p.payments.length === 0 ? (
            <Empty title="لا دفعات مسجلة" />
          ) : (
            <ul className={x.receipts}>
              {p.payments.map((y) => (
                <li key={y.id}>
                  <div className={x.grow}>
                    <strong>{sar(y.amount, 2)}</strong>
                    <small>{gDate(y.date)} | {y.method}</small>
                  </div>
                  <button type="button" className={x.iconBtn} aria-label={`إلغاء دفعة ${y.amount} ريال`} onClick={() => setConfirm(y)}><Icon name="trash" size={18} /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {confirm && (
        <Dialog title="إلغاء دفعة" onClose={() => setConfirm(null)}>
          <p>إلغاء دفعة {sar(confirm.amount, 2)}؟</p>
          <div className={x.dialogActions}>
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                update(p.id, (q) => ({ ...q, payments: q.payments.filter((y) => y.id !== confirm.id) }));
                setConfirm(null);
                show('أُلغيت الدفعة');
              }}
            >
              إلغاء الدفعة
            </button>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>رجوع</button>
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
      <div className={x.segmented} role="group" aria-label="تصفية الطلبات">
        {([['open', 'الجارية'], ['done', 'المركبة'], ['all', 'الكل']] as const).map(([k, l]) => (
          <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty title="لا طلبات في هذا القسم" />
      ) : (
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.labTable}`}>
            <thead>
              <tr>
                <th scope="col">السن</th>
                <th scope="col">العمل</th>
                <th scope="col">اللون</th>
                <th scope="col">المرحلة والتسليم</th>
                <th scope="col"><span className={x.srOnly}>إجراءات</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => {
                const late = o.stage < 2 && o.due < todayIso();
                return (
                  <tr key={o.id}>
                    <td className={x.cTooth}><ToothNo n={o.tooth} /></td>
                    <td className={x.cMain}>
                      <strong>{o.work}</strong>
                      <small>{nameOf(o.patient)}</small>
                    </td>
                    <td className={x.cShade}>{o.shade}</td>
                    <td className={x.cStage}>
                      <strong>{STAGES[o.stage]}</strong>
                      <small>التسليم {gDate(o.due)}</small>
                      {late && <Status t="bad">متأخر عن موعده</Status>}
                    </td>
                    <td className={x.cEnd}>
                      <div className={x.actions}>
                        {o.stage < 3 && (
                          <button
                            type="button"
                            className={x.btnPrimary}
                            onClick={() => {
                              const next = (o.stage + 1) as LabStage;
                              setOrders((all) => all.map((y) => (y.id === o.id ? { ...y, stage: next } : y)));
                              show(`${o.tooth} ${STAGES[next]}`);
                            }}
                          >
                            انقل إلى «{STAGES[o.stage + 1]}»
                          </button>
                        )}
                        <button type="button" className={x.iconBtn} aria-label={`حذف طلب السن ${o.tooth}`} onClick={() => setConfirm(o)}><Icon name="trash" size={18} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {confirm && (
        <Dialog title="حذف طلب المعمل" onClose={() => setConfirm(null)}>
          <p>حذف {confirm.work} {confirm.tooth} | {nameOf(confirm.patient)}؟</p>
          <div className={x.dialogActions}>
            <button type="button" className={x.btnDanger} onClick={() => { setOrders((all) => all.filter((y) => y.id !== confirm.id)); setConfirm(null); show('حُذف الطلب'); }}>حذف الطلب</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>إلغاء</button>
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
        className={x.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!due || due <= todayIso()) return setError('موعد التسليم بعد اليوم');
          run(() => onSend({ patient: patient.id, tooth, work, shade, due }));
        }}
      >
        <label className={x.field}>
          <span>نوع العمل</span>
          <select className={x.input} value={work} onChange={(e) => setWork(e.target.value)}>{WORKS.map((w) => <option key={w}>{w}</option>)}</select>
        </label>
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>درجة اللون</span>
            <select className={x.input} value={shade} onChange={(e) => setShade(e.target.value)}>{SHADES.map((w) => <option key={w}>{w}</option>)}</select>
          </label>
          <label className={x.field}>
            <span>موعد التسليم</span>
            <input type="date" className={x.input} value={due} onChange={(e) => { setDue(e.target.value); setError(''); }} />
          </label>
        </div>
        {error && <p className={x.err} role="alert">{error}</p>}
        <button className={x.btnPrimary} disabled={sending}>{sending ? 'جارٍ الإرسال' : 'أرسل للمعمل'}</button>
      </form>
    </Dialog>
  );
}

/* ───────── المرضى ───────── */
type Details = Pick<Patient, 'name' | 'phone' | 'age' | 'alert' | 'citizen'>;

function PatientDialog({ patient, onClose, onSave }: { patient?: Patient; onClose: () => void; onSave: (d: Details) => void }) {
  const [form, setForm] = useState({ name: patient?.name ?? '', phone: patient?.phone ?? '', age: patient ? String(patient.age) : '', alert: patient?.alert ?? '' });
  const [citizen, setCitizen] = useState(patient?.citizen ?? true);
  const [errors, setErrors] = useState<Partial<typeof form>>({});
  const [saving, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: Partial<typeof form> = {};
    if (form.name.trim().length < 3) err.name = 'الاسم الكامل';
    if (form.phone && !/^05\d{8}$/.test(form.phone)) err.phone = '10 خانات تبدأ بـ 05';
    const age = Number(form.age);
    if (!(age >= 3 && age <= 110)) err.age = 'العمر بين 3 و110';
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => onSave({ name: form.name.trim(), phone: form.phone, age, alert: form.alert.trim(), citizen }));
  };
  const fields = [
    { k: 'name', label: 'الاسم', mode: 'text' },
    { k: 'phone', label: 'الجوال', mode: 'tel' },
    { k: 'age', label: 'العمر', mode: 'numeric' },
    { k: 'alert', label: 'حساسية أو مرض مزمن', mode: 'text' },
  ] as const;

  return (
    <Dialog title={patient ? `تعديل ملف ${patient.file}` : 'مريض جديد'} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        {fields.map((f) => (
          <label key={f.k} className={x.field}>
            <span>{f.label}</span>
            <input className={x.input} inputMode={f.mode} value={form[f.k]} aria-invalid={!!errors[f.k]} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} />
            {errors[f.k] && <em className={x.err}>{errors[f.k]}</em>}
          </label>
        ))}
        <label className={x.check}>
          <input type="checkbox" checked={citizen} onChange={(e) => setCitizen(e.target.checked)} />
          <span>سعودي</span>
        </label>
        <button className={x.btnPrimary} disabled={saving}>{saving ? 'جارٍ الحفظ' : patient ? 'احفظ' : 'فتح ملف'}</button>
      </form>
    </Dialog>
  );
}

const fold = (v: string) => v.trim().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

function PatientsPage({ patients, href, go, onAdd }: { patients: Patient[]; href: (id: string) => string; go: (id: string) => void; onAdd: (d: Details) => void }) {
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const term = fold(q);
  const list = patients.filter((p) => fold(p.name).includes(term) || p.phone.includes(term) || p.file.includes(term));
  const addButton = <button type="button" className={x.btnPrimary} onClick={() => setAdding(true)}><Icon name="plus" size={16} /> مريض جديد</button>;

  return (
    <>
      {patients.length === 0 ? (
        <Empty title="لا ملفات" action={addButton} />
      ) : (
        <>
          <div className={x.toolbar}>
            <label className={`${x.field} ${x.grow}`}>
              <span>بحث بالاسم أو الجوال أو رقم الملف</span>
              <input type="search" className={x.input} value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            {addButton}
          </div>
          {list.length === 0 ? (
            <Empty title="لا نتائج" action={<button type="button" className={x.btn} onClick={() => setQ('')}>مسح البحث</button>} />
          ) : (
            <div className={x.tableWrap}>
              <table className={`${x.table} ${x.patientTable}`}>
                <thead>
                  <tr>
                    <th scope="col">المريض</th>
                    <th scope="col">الجوال</th>
                    <th scope="col">الأسنان</th>
                    <th scope="col">المتبقي من الخطة</th>
                    <th scope="col" className={x.money}>مستحق</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((p) => {
                    const m = money(p);
                    return (
                      <tr key={p.id}>
                        <td className={x.cMain}>
                          <Link to={href(p.id)} go={() => go(p.id)} className={x.name}>{p.name}</Link>
                          <small>ملف {p.file} | {p.age} سنة</small>
                        </td>
                        <td className={x.cPhone}>{p.phone ? <bdi dir="ltr">{p.phone}</bdi> : 'بلا رقم'}</td>
                        <td className={x.cStrip}>
                          <span className={x.strip} aria-hidden="true">
                            {[[18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]].map((row, r) => (
                              <span key={r}>{row.map((n) => <i key={n} className={p.teeth[n] ? x[p.teeth[n]] : ''} />)}</span>
                            ))}
                          </span>
                        </td>
                        <td className={x.cLeft}>{remaining(p.plan.filter((i) => !i.done).length)}</td>
                        <td className={x.money}>{m.doneDue > 0 ? sar(m.doneDue, 2) : <span className={x.zero}>لا مستحقات</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={4} scope="row">{arCount(list.length, 'ملف واحد', 'ملفان', 'ملفات', 'ملف')} | مجموع المستحق</th>
                    <td className={x.money}>{sar(list.reduce((a, p) => a + money(p).doneDue, 0), 2)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
      {adding && <PatientDialog onClose={() => setAdding(false)} onSave={onAdd} />}
    </>
  );
}

/* ───────── الهيكل ───────── */
const pages = ['patients', 'chart', 'plan', 'payments', 'lab'] as const;
type Page = (typeof pages)[number];
const META: Record<Page, string> = { patients: 'المرضى', chart: 'المخطط', plan: 'الخطة', payments: 'المدفوعات', lab: 'المعمل' };
const PATIENT_PAGES: Page[] = ['chart', 'plan', 'payments'];

export default function Ibtisama() {
  const { page, param, go, href } = useRoute('ibtisama', pages, 'patients');
  const [patients, setPatients] = usePersisted<Patient[]>('ibtisama:patients:v2', seedPatients);
  const [orders, setOrders] = usePersisted<LabOrder[]>('ibtisama:lab:v2', seedLab);
  const [last, setLast] = usePersisted<string>('ibtisama:last', 'p-101');
  const [labTooth, setLabTooth] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [toast, show] = useToast();

  const isPatientPage = PATIENT_PAGES.includes(page);
  const patient = isPatientPage ? patients.find((p) => p.id === (param || last)) : undefined;
  useTitle(`${patient ? `${META[page]}: ${patient.name}` : META[page]} | ابتسامة`);

  // files the visitor opened stay, with their lab orders
  useStartBlank(() => {
    const seeded = new Set(seedPatients().map((p) => p.id));
    const seededOrders = new Set(seedLab().map((o) => o.id));
    setPatients((all) => all.filter((p) => !seeded.has(p.id)));
    setOrders((all) => all.filter((o) => !seeded.has(o.patient) && !seededOrders.has(o.id)));
    setLast('');
    setLabTooth(null);
    setEditing(false);
  });

  const update: Update = (id, fn) => setPatients((all) => all.map((p) => (p.id === id ? fn(p) : p)));
  const open = (p: Page, id: string) => {
    setLast(id);
    go(p, id);
  };

  return (
    <div className={x.theme}>
      <nav className={x.rail} aria-label="أقسام العيادة">
        <span className={x.brand}>ابتسامة</span>
        {(['patients', 'lab'] as const).map((p) => (
          <Link key={p} to={href(p)} go={() => go(p)} current={p === 'lab' ? page === 'lab' : page !== 'lab'} className={x.navItem}>
            {META[p]}
          </Link>
        ))}
      </nav>

      <main className={x.main}>
        {!isPatientPage && (
          <header className={x.head}>
            <h1>{page === 'lab' ? 'طلبات المعمل' : 'المرضى'}</h1>
            <p>{gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })} | {hijri(todayIso())}</p>
          </header>
        )}
        {isPatientPage && patient && (
          <header className={x.head}>
            <div className={x.headRow}>
              <h1>{patient.name}</h1>
              <button type="button" className={x.textButton} onClick={() => setEditing(true)}>تعديل</button>
              {patient.alert && (
                <strong className={x.alert}>{patient.alert}</strong>
              )}
              <label className={x.switch}>
                <span>تبديل المريض</span>
                <select className={x.input} value={patient.id} onChange={(e) => open(page, e.target.value)}>{patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </label>
            </div>
            <p>{fileLine(patient)}</p>
            <nav className={x.tabs} aria-label="ملف المريض">
              {PATIENT_PAGES.map((p) => (
                <Link key={p} to={href(p, patient.id)} go={() => open(p, patient.id)} current={page === p} className={x.tab}>
                  {META[p]}
                </Link>
              ))}
            </nav>
          </header>
        )}

        {isPatientPage && !patient && <header className={x.head}><h1>{META[page]}</h1></header>}

        <div className={x.body} key={`${page}-${patient?.id ?? ''}`}>
          {page === 'patients' && (
            <PatientsPage
              patients={patients}
              href={(id) => href('chart', id)}
              go={(id) => open('chart', id)}
              onAdd={(d) => {
                const file = String(Math.max(0, ...patients.map((p) => Number(p.file))) + 1).padStart(4, '0');
                const p: Patient = { ...d, id: `p-${uid()}`, file, teeth: {}, plan: [], notes: [], payments: [], schedule: null };
                setPatients((all) => [p, ...all]);
                show(`فُتح ملف ${file}`);
                open('chart', p.id);
              }}
            />
          )}
          {isPatientPage && !patient && (
            <Empty
              title={patients.length ? 'اختر ملفاً' : 'لا ملفات'}
              action={<Link to={href('patients')} go={() => go('patients')} className={x.btnPrimary}>{patients.length ? 'المرضى' : 'مريض جديد'}</Link>}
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
            show('أُرسل للمعمل');
          }}
        />
      )}
      {editing && patient && (
        <PatientDialog
          patient={patient}
          onClose={() => setEditing(false)}
          onSave={(d) => {
            update(patient.id, (q) => ({ ...q, ...d }));
            setEditing(false);
            show('حُفظ الملف');
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}
