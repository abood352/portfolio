import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/700.css';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast } from '../ui';
import x from './mujib.module.css';

/* ───────── نموذج البيانات ───────── */
type Kind = 'message' | 'question' | 'condition' | 'handoff';
interface Option {
  id: string;
  label: string;
  next: string;
}
interface FlowNode {
  id: string;
  type: Kind;
  title: string;
  text: string;
  x: number;
  y: number;
  next: string;
  options: Option[];
  field: 'hours' | 'choice';
  value: string;
  no: string;
  team: string;
}
interface Flow {
  name: string;
  nodes: FlowNode[];
}
interface Line {
  from: 'bot' | 'user' | 'sys' | 'agent';
  text: string;
}
interface Handoff {
  id: string;
  name: string;
  mobile: string;
  team: string;
  date: string;
  open: boolean;
  lines: Line[];
}
interface Live {
  visits: Record<string, number>;
  exits: Record<string, number>;
  runs: number;
}

const kinds: Record<Kind, { label: string; icon: IconName }> = {
  message: { label: 'رسالة', icon: 'message' },
  question: { label: 'سؤال بأزرار', icon: 'grid' },
  condition: { label: 'شرط', icon: 'swap' },
  handoff: { label: 'تحويل لموظف', icon: 'users' },
};
const kindList = Object.keys(kinds) as Kind[];
const teams = ['خدمة العملاء', 'المبيعات', 'المرتجعات', 'الحجوزات'];

function node(type: Kind, id: string, title: string, text: string, px: number, py: number, extra: Partial<FlowNode> = {}): FlowNode {
  return { id, type, title, text, x: px, y: py, next: '', options: [], field: 'hours', value: '', no: '', team: teams[0], ...extra };
}
const opts = (...pairs: [string, string][]): Option[] => pairs.map(([label, next], i) => ({ id: `o${i + 1}`, label, next }));

interface Template {
  id: string;
  title: string;
  about: string;
  tag: string;
  make: () => Flow;
}

const templates: Template[] = [
  {
    id: 'store',
    title: 'دعم متجر إلكتروني',
    about: 'تتبع الطلبات والإرجاع مع تحويل لموظف في أوقات العمل.',
    tag: 'تجزئة',
    make: () => ({
      name: 'دعم متجر نسمة للعطور',
      nodes: [
        node('message', 'welcome', 'الترحيب', 'أهلاً بك في متجر نسمة. أنا مجيب، مساعدك الآلي.', 388, 24, { next: 'menu' }),
        node('question', 'menu', 'القائمة الرئيسية', 'كيف أقدر أخدمك اليوم؟', 388, 184, { options: opts(['تتبع طلبي', 'track'], ['إرجاع منتج', 'when'], ['موظف', 'hours']) }),
        node('message', 'track', 'حالة الطلب', 'طلبك خرج للتوصيل ويصل خلال يومين إلى الرياض.', 760, 350, { next: 'helped' }),
        node('question', 'helped', 'هل أفادك الرد؟', 'هل وصلتك المعلومة التي تحتاجها؟', 760, 510, { options: opts(['نعم', 'bye'], ['لا', 'hours']) }),
        node('message', 'bye', 'الختام', 'يسعدنا خدمتك. يومك سعيد.', 760, 680),
        node('question', 'when', 'مدة الاستلام', 'متى استلمت الطلب؟', 388, 350, { options: opts(['خلال 7 أيام', 'returns'], ['قبل ذلك', 'policy']) }),
        node('handoff', 'returns', 'فريق المرتجعات', 'أحولك الآن لفريق المرتجعات لترتيب الاستلام.', 512, 510, { team: 'المرتجعات' }),
        node('message', 'policy', 'انتهاء المهلة', 'انتهت مهلة الإرجاع وهي 7 أيام من الاستلام.', 264, 510),
        node('condition', 'hours', 'أوقات العمل', 'التحقق من أوقات العمل', 124, 680, { field: 'hours', next: 'agent', no: 'later' }),
        node('handoff', 'agent', 'خدمة العملاء', 'لحظات وينضم إليك أحد موظفينا.', 264, 840),
        node('message', 'later', 'خارج الدوام', 'فريقنا متاح من 9 صباحاً إلى 6 مساءً. اكتب لنا غداً.', 16, 840),
      ],
    }),
  },
  {
    id: 'salon',
    title: 'حجز مواعيد صالون',
    about: 'اختيار الخدمة ثم تأكيد الوقت وتحويل الحجز.',
    tag: 'حجوزات',
    make: () => ({
      name: 'حجوزات صالون رواق',
      nodes: [
        node('message', 'welcome', 'الترحيب', 'حياك الله في صالون رواق.', 390, 24, { next: 'service' }),
        node('question', 'service', 'اختيار الخدمة', 'أي خدمة تريد حجزها؟', 390, 184, { options: opts(['قص شعر', 'time'], ['عناية بالبشرة', 'time'], ['الأسعار', 'prices']) }),
        node('question', 'time', 'الوقت المناسب', 'أي فترة تناسبك؟', 530, 350, { options: opts(['صباحاً', 'book'], ['مساءً', 'book']) }),
        node('message', 'prices', 'الأسعار', 'قص الشعر 60 ر.س، العناية بالبشرة 180 ر.س شاملة الضريبة.', 180, 350, { next: 'service' }),
        node('handoff', 'book', 'تأكيد الحجز', 'سيؤكد لك موظف الحجوزات الموعد.', 530, 520, { team: 'الحجوزات' }),
      ],
    }),
  },
  {
    id: 'dining',
    title: 'حجز طاولة مطعم',
    about: 'عدد الضيوف ومسار خاص للمجموعات الكبيرة.',
    tag: 'ضيافة',
    make: () => ({
      name: 'طاولات مطعم السدرة',
      nodes: [
        node('question', 'guests', 'عدد الضيوف', 'أهلاً بك في مطعم السدرة. كم عدد الضيوف؟', 390, 24, { options: opts(['2 إلى 5', 'size'], ['6 فأكثر', 'size']) }),
        node('condition', 'size', 'مجموعة كبيرة؟', 'التحقق من اختيار العميل', 390, 200, { field: 'choice', value: '6 فأكثر', next: 'events', no: 'done' }),
        node('handoff', 'events', 'منسق المناسبات', 'سيتواصل معك منسق المناسبات لترتيب القاعة.', 570, 370, { team: 'المبيعات' }),
        node('message', 'done', 'تم الحجز', 'سجلنا طلبك، وستصلك رسالة التأكيد.', 210, 370),
      ],
    }),
  },
  {
    id: 'estate',
    title: 'تأهيل عملاء عقار',
    about: 'يسأل عن نوع العقار ثم يسلّم الطلب للمبيعات.',
    tag: 'مبيعات',
    make: () => ({
      name: 'استفسارات مكتب الأفق العقاري',
      nodes: [
        node('question', 'type', 'نوع العقار', 'أهلاً بك. ماذا تبحث عنه؟', 390, 24, { options: opts(['شقة', 'city'], ['فيلا', 'city']) }),
        node('question', 'city', 'المدينة', 'في أي مدينة؟', 390, 200, { options: opts(['الرياض', 'sales'], ['جدة', 'sales'], ['غير ذلك', 'sorry']) }),
        node('handoff', 'sales', 'مستشار المبيعات', 'سيتابع معك مستشار المبيعات خلال اليوم.', 550, 380, { team: 'المبيعات' }),
        node('message', 'sorry', 'خارج التغطية', 'نعمل حالياً في الرياض وجدة فقط.', 220, 380),
      ],
    }),
  },
];

const day = (n: number) => addDays(todayIso(), n);
const seedHandoffs = (): Handoff[] => [
  { id: 'h-201', name: 'نورة القحطاني', mobile: '0551234870', team: 'المرتجعات', date: day(0), open: true, lines: [{ from: 'bot', text: 'متى استلمت الطلب؟' }, { from: 'user', text: 'خلال 7 أيام' }, { from: 'bot', text: 'أحولك الآن لفريق المرتجعات لترتيب الاستلام.' }] },
  { id: 'h-200', name: 'فيصل العتيبي', mobile: '0509876142', team: 'خدمة العملاء', date: day(0), open: true, lines: [{ from: 'bot', text: 'كيف أقدر أخدمك اليوم؟' }, { from: 'user', text: 'موظف' }, { from: 'bot', text: 'لحظات وينضم إليك أحد موظفينا.' }] },
  { id: 'h-199', name: 'ريم الدوسري', mobile: '0533320918', team: 'خدمة العملاء', date: day(-1), open: false, lines: [{ from: 'user', text: 'لا' }, { from: 'bot', text: 'لحظات وينضم إليك أحد موظفينا.' }, { from: 'agent', text: 'تم تحديث عنوان التوصيل يا ريم.' }] },
  { id: 'h-198', name: 'سلطان الشهري', mobile: '0567781203', team: 'المرتجعات', date: day(-3), open: false, lines: [{ from: 'user', text: 'إرجاع منتج' }, { from: 'agent', text: 'رتبنا استلام العبوة يوم الأحد.' }] },
];

/* ───────── منطق المسار ───────── */
interface Edge {
  to: string;
  label: string;
}
function outputs(n: FlowNode): Edge[] {
  if (n.type === 'message') return [{ to: n.next, label: '' }];
  if (n.type === 'question') return n.options.map((o) => ({ to: o.next, label: o.label }));
  if (n.type === 'condition') return [{ to: n.next, label: 'نعم' }, { to: n.no, label: 'لا' }];
  return [];
}

function reachable(flow: Flow) {
  const seen = new Set<string>();
  const queue = flow.nodes[0] ? [flow.nodes[0].id] : [];
  while (queue.length) {
    const id = queue.shift() as string;
    if (seen.has(id)) continue;
    const n = flow.nodes.find((q) => q.id === id);
    if (!n) continue;
    seen.add(id);
    outputs(n).forEach((o) => o.to && queue.push(o.to));
  }
  return seen;
}

interface Issue {
  node: string;
  text: string;
  error: boolean;
}
function findIssues(flow: Flow): Issue[] {
  const ids = new Set(flow.nodes.map((n) => n.id));
  const live = reachable(flow);
  const list: Issue[] = [];
  for (const n of flow.nodes) {
    const add = (text: string, error = true) => list.push({ node: n.id, text: `${n.title || 'عقدة بلا اسم'}: ${text}`, error });
    if (!n.title.trim()) add('اكتب اسم العقدة');
    if (n.type !== 'condition' && !n.text.trim()) add('نص الرسالة فارغ');
    if (n.type === 'question' && n.options.some((o) => !o.label.trim())) add('زر بلا نص');
    if (n.type === 'question' && n.options.some((o) => !ids.has(o.next))) add('زر غير موصول بخطوة');
    if (n.type === 'condition' && (!ids.has(n.next) || !ids.has(n.no))) add('أحد فرعي الشرط غير موصول');
    if (n.type === 'condition' && n.field === 'choice' && !n.value.trim()) add('حدد الاختيار المطلوب');
    if (!live.has(n.id)) add('لا يصل إليها أي مسار', false);
  }
  return list;
}

/* أرقام تجريبية ثابتة: تُشتق من شكل المسار نفسه ثم تضاف إليها تجارب المعاينة */
function statsFor(flow: Flow, liveData: Live) {
  const visits: Record<string, number> = {};
  const exits: Record<string, number> = {};
  const done = new Set<string>();
  const queue: string[] = [];
  if (flow.nodes[0]) { visits[flow.nodes[0].id] = 1240; queue.push(flow.nodes[0].id); }
  while (queue.length) {
    const id = queue.shift() as string;
    const n = flow.nodes.find((q) => q.id === id);
    if (!n || done.has(id)) continue;
    done.add(id);
    const out = outputs(n).filter((o) => o.to);
    if (!out.length) continue;
    const seedN = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const ratio = n.type === 'question' ? 0.08 + (seedN % 17) / 100 : n.type === 'condition' ? 0 : 0.02 + (seedN % 5) / 100;
    exits[id] = Math.round(visits[id] * ratio);
    const rest = visits[id] - exits[id];
    const weights = out.map((_, i) => out.length - i + 1);
    const sum = weights.reduce((a, b) => a + b, 0);
    out.forEach((o, i) => {
      if (done.has(o.to)) return;
      visits[o.to] = (visits[o.to] ?? 0) + Math.round((rest * weights[i]) / sum);
      queue.push(o.to);
    });
  }
  for (const n of flow.nodes) {
    visits[n.id] = (visits[n.id] ?? 0) + (liveData.visits[n.id] ?? 0);
    exits[n.id] = (exits[n.id] ?? 0) + (liveData.exits[n.id] ?? 0);
  }
  return { visits, exits };
}

/* ───────── لوحة العقد ───────── */
const NW = 220;
const NH = 108;

// first branch leaves from the right, matching the reading direction
const portX = (n: FlowNode, i: number, total: number) => n.x + (NW * (total - i)) / (total + 1);

function wirePath(nodes: FlowNode[], n: FlowNode, t: FlowNode, sx: number) {
  const sy = n.y + NH;
  const tx = t.x + NW / 2;
  const ty = t.y - 3;
  const lane = sy + 56;
  const curve = (end: number, bend: number) => `M${sx} ${sy} C${sx} ${sy + bend} ${tx} ${end - bend} ${tx} ${end}`;
  // a skip-level wire turns in the first gap and drops straight down, when that column is free
  const drop = ty - sy > NH + 56 && !nodes.some((q) => q !== t && q !== n && tx > q.x - 12 && tx < q.x + NW + 12 && q.y < ty && q.y + NH > lane);
  return drop ? `${curve(lane, 36)} V${ty}` : curve(ty, Math.max(48, Math.abs(ty - sy) / 2));
}

function Canvas({
  flow,
  selected,
  trail,
  active,
  onPick,
  onMove,
}: {
  flow: Flow;
  selected?: string;
  trail?: string[];
  active?: string;
  onPick?: (id: string) => void;
  onMove?: (id: string, px: number, py: number) => void;
}) {
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const start = useRef({ px: 0, py: 0, x: 0, y: 0, moved: false });
  const box = useRef<HTMLDivElement>(null);
  const focusId = active ?? selected ?? flow.nodes[0]?.id;
  const nodes = flow.nodes.map((n) => (drag?.id === n.id ? { ...n, x: drag.x, y: drag.y } : n));
  const width = Math.max(...nodes.map((n) => n.x + NW), 700) + 40;
  const height = Math.max(...nodes.map((n) => n.y + NH), 400) + 60;

  // keep the node in focus visible inside the scrolling surface
  useEffect(() => {
    const el = box.current;
    const n = flow.nodes.find((q) => q.id === focusId);
    if (!el || !n) return;
    el.scrollLeft = n.x + NW / 2 - el.clientWidth / 2;
    el.scrollTop = Math.max(0, n.y - el.clientHeight / 3);
    // only when focus changes, not while dragging
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  function down(e: ReactPointerEvent<HTMLButtonElement>, n: FlowNode) {
    start.current = { px: e.clientX, py: e.clientY, x: n.x, y: n.y, moved: false };
    if (!onMove || e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id: n.id, x: n.x, y: n.y });
  }
  function move(e: ReactPointerEvent) {
    if (!drag) return;
    const dx = e.clientX - start.current.px;
    const dy = e.clientY - start.current.py;
    if (Math.abs(dx) + Math.abs(dy) > 5) start.current.moved = true;
    setDrag({ id: drag.id, x: Math.max(10, start.current.x + dx), y: Math.max(10, start.current.y + dy) });
  }
  function up() { if (drag && start.current.moved) onMove?.(drag.id, Math.round(drag.x), Math.round(drag.y)); setDrag(null); }

  const lit = new Set(trail);
  return (
    <div className={x.surface} ref={box} role="group" aria-label={`لوحة المسار: ${arCount(flow.nodes.length, 'عقدة واحدة', 'عقدتان', 'عقد', 'عقدة')}`}>
      <div className={x.plane} style={{ width, height }}>
        <svg className={x.wires} width={width} height={height} aria-hidden="true">
          <defs><marker id="mujib-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z" className={x.tip} /></marker></defs>
          {nodes.flatMap((n) => {
            const out = outputs(n);
            return out.map((o, i) => {
              const t = nodes.find((q) => q.id === o.to);
              if (!t) return null;
              const sx = portX(n, i, out.length);
              const sy = n.y + NH;
              const on = lit.has(n.id) && lit.has(t.id);
              return (
                <g key={`${n.id}-${i}`} className={on ? x.wireOn : x.wire}>
                  <path d={wirePath(nodes, n, t, sx)} markerEnd="url(#mujib-arrow)" />
                  <circle cx={sx} cy={sy} r="4" />
                  {o.label && (<text x={sx} y={sy + 20} textAnchor="middle">{o.label}</text>)}
                </g>
              );
            });
          })}
        </svg>
        {nodes.map((n, i) => (
          <div key={n.id} className={x.spot} style={{ transform: `translate(${n.x}px, ${n.y}px)` }}>
            <button
              type="button"
              className={[x.node, x[n.type], selected === n.id ? x.picked : '', lit.has(n.id) ? x.visited : '', active === n.id ? x.active : ''].join(' ')}
              aria-pressed={onPick ? selected === n.id : undefined}
              disabled={!onPick}
              onPointerDown={(e) => down(e, n)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => setDrag(null)}
              onClick={() => !start.current.moved && onPick?.(n.id)}
              onKeyDown={() => (start.current.moved = false)}
            >
              <span className={x.nodeHead}><Icon name={kinds[n.type].icon} size={14} />{n.title || 'بلا اسم'}{i === 0 && <em>البداية</em>}{active === n.id && <em>هنا الآن</em>}</span>
              <span className={x.nodeText}>{n.type === 'condition' ? (n.field === 'hours' ? 'هل الوقت داخل الدوام؟' : `هل اختار العميل «${n.value || '...'}»؟`) : n.text || 'لا يوجد نص بعد'}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────── محرر العقدة ───────── */
const nudges: { label: string; icon: IconName; dx: number; dy: number; up?: boolean }[] = [
  { label: 'حرك لليمين', icon: 'chevR', dx: 40, dy: 0 },
  { label: 'حرك للأعلى', icon: 'chevD', dx: 0, dy: -40, up: true },
  { label: 'حرك للأسفل', icon: 'chevD', dx: 0, dy: 40 },
  { label: 'حرك لليسار', icon: 'chevL', dx: -40, dy: 0 },
];
function Target({ label, value, nodes, self, onChange }: { label: string; value: string; nodes: FlowNode[]; self: string; onChange: (v: string) => void }) {
  const missing = !nodes.some((n) => n.id === value);
  return (
    <label className={s.field}>
      <span>{label}</span>
      <select className={s.input} value={missing ? '' : value} onChange={(e) => onChange(e.target.value)}>
        <option value="">بلا وجهة (نهاية)</option>
        {nodes.filter((n) => n.id !== self).map((n) => (
          <option key={n.id} value={n.id}>{n.title || 'بلا اسم'}</option>
        ))}
      </select>
    </label>
  );
}

function Editor({
  n,
  nodes,
  isStart,
  onChange,
  onDelete,
}: {
  n: FlowNode;
  nodes: FlowNode[];
  isStart: boolean;
  onChange: (patch: Partial<FlowNode>) => void;
  onDelete: () => void;
}) {
  const setOpt = (id: string, patch: Partial<Option>) => onChange({ options: n.options.map((o) => (o.id === id ? { ...o, ...patch } : o)) });
  const nudge = (dx: number, dy: number) => onChange({ x: Math.max(10, n.x + dx), y: Math.max(10, n.y + dy) });
  return (
    <div className={s.stack}>
      <label className={s.field}>
        <span>اسم العقدة</span>
        <input className={s.input} value={n.title} maxLength={30} aria-invalid={!n.title.trim()} onChange={(e) => onChange({ title: e.target.value })} />
        {!n.title.trim() && <small className={x.err}>الاسم مطلوب ليظهر في قوائم الربط.</small>}
      </label>
      {n.type !== 'condition' && (
        <label className={s.field}>
          <span>{n.type === 'question' ? 'نص السؤال' : 'ما يقوله المساعد'}</span>
          <textarea className={`${s.input} ${x.area}`} rows={3} maxLength={200} value={n.text} aria-invalid={!n.text.trim()} onChange={(e) => onChange({ text: e.target.value })} />
          {!n.text.trim() && <small className={x.err}>لن ينشر المسار ونص هذه العقدة فارغ.</small>}
        </label>
      )}
      {n.type === 'message' && <Target label="بعدها ينتقل إلى" value={n.next} nodes={nodes} self={n.id} onChange={(next) => onChange({ next })} />}
      {n.type === 'question' && (
        <fieldset className={x.group}>
          <legend>أزرار الرد</legend>
          {n.options.map((o, i) => (
            <div key={o.id} className={x.optRow}>
              <label className={s.field}>
                <span>نص الزر {i + 1}</span>
                <input className={s.input} value={o.label} maxLength={18} aria-invalid={!o.label.trim()} onChange={(e) => setOpt(o.id, { label: e.target.value })} />
              </label>
              <Target label="يذهب إلى" value={o.next} nodes={nodes} self={n.id} onChange={(next) => setOpt(o.id, { next })} />
              <button type="button" className={x.iconBtn} aria-label={`حذف الزر ${o.label || i + 1}`} disabled={n.options.length < 2} onClick={() => onChange({ options: n.options.filter((q) => q.id !== o.id) })}>
                <Icon name="x" size={16} />
              </button>
              {!o.label.trim() && <small className={x.err}>اكتب نصاً للزر.</small>}
            </div>
          ))}
          <button type="button" className={`${s.btn} ${s.sm}`} disabled={n.options.length >= 3} onClick={() => onChange({ options: [...n.options, { id: uid(), label: 'خيار جديد', next: '' }] })}>
            <Icon name="plus" size={14} /> أضف زراً {n.options.length >= 3 && '(الحد 3)'}
          </button>
        </fieldset>
      )}
      {n.type === 'condition' && (
        <>
          <label className={s.field}>
            <span>نوع الشرط</span>
            <select className={s.input} value={n.field} onChange={(e) => onChange({ field: e.target.value === 'choice' ? 'choice' : 'hours' })}>
              <option value="hours">الوقت داخل الدوام</option>
              <option value="choice">آخر زر ضغطه العميل</option>
            </select>
          </label>
          {n.field === 'choice' && (
            <label className={s.field}>
              <span>نص الزر المطلوب</span>
              <input className={s.input} value={n.value} aria-invalid={!n.value.trim()} onChange={(e) => onChange({ value: e.target.value })} />
              {!n.value.trim() && <small className={x.err}>اكتب نص الزر كما يظهر للعميل.</small>}
            </label>
          )}
          <Target label="إذا تحقق" value={n.next} nodes={nodes} self={n.id} onChange={(next) => onChange({ next })} />
          <Target label="إذا لم يتحقق" value={n.no} nodes={nodes} self={n.id} onChange={(no) => onChange({ no })} />
        </>
      )}
      {n.type === 'handoff' && (
        <label className={s.field}>
          <span>الفريق المستلم</span>
          <select className={s.input} value={n.team} onChange={(e) => onChange({ team: e.target.value })}>
            {teams.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      <div className={s.spread}>
        <span className={s.small}>موضع العقدة</span>
        <div className={x.nudges}>
          {nudges.map((m) => (
            <button key={m.label} type="button" className={x.iconBtn} aria-label={m.label} onClick={() => nudge(m.dx, m.dy)}>
              <span className={m.up ? x.up : undefined}><Icon name={m.icon} size={16} /></span>
            </button>
          ))}
        </div>
      </div>
      <button type="button" className={`${s.btnDanger} ${s.sm}`} disabled={isStart} onClick={onDelete}>
        <Icon name="trash" size={14} /> {isStart ? 'عقدة البداية لا تحذف' : 'احذف العقدة'}
      </button>
    </div>
  );
}

/* ───────── محاكي المحادثة ───────── */
interface Session {
  lines: Line[];
  at: string;
  status: 'typing' | 'waiting' | 'form' | 'done';
  choice: string;
  trail: string[];
}

function Tester({ flow, onCount, onHandoff, href, go }: { flow: Flow; onCount: (kind: keyof Live, id: string) => void; onHandoff: (h: Omit<Handoff, 'id' | 'date' | 'open'>) => void; href: string; go: () => void }) {
  const [ses, setSes] = useState<Session | null>(null);
  const [hours, setHours] = useState(true);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState(false);
  const [pending, run] = usePending();
  const log = useRef<HTMLDivElement>(null);
  const current = flow.nodes.find((n) => n.id === ses?.at);
  const nameErr = name.trim().length < 2 ? 'اكتب الاسم.' : '';
  const mobileErr = /^05\d{8}$/.test(mobile) ? '' : 'رقم من 10 خانات يبدأ بـ 05.';

  useEffect(() => {
    if (!ses || ses.status !== 'typing') return;
    const t = setTimeout(() => {
      const n = flow.nodes.find((q) => q.id === ses.at);
      if (!n || ses.trail.length > 30) {
        setSes({ ...ses, status: 'done', lines: [...ses.lines, { from: 'sys', text: n ? 'توقفت المعاينة: المسار يدور على نفسه.' : 'انتهت المحادثة.' }] });
        return;
      }
      onCount('visits', n.id);
      const trail = [...ses.trail, n.id];
      if (n.type === 'condition') {
        const yes = n.field === 'hours' ? hours : ses.choice === n.value;
        setSes({ ...ses, trail, at: yes ? n.next : n.no, lines: [...ses.lines, { from: 'sys', text: `فحص «${n.title}»: ${yes ? 'تحقق' : 'لم يتحقق'}` }] });
        return;
      }
      const lines: Line[] = [...ses.lines, { from: 'bot', text: n.text || '...' }];
      if (n.type === 'message') setSes({ ...ses, trail, lines, at: n.next, status: n.next ? 'typing' : 'done' });
      else setSes({ ...ses, trail, lines, status: n.type === 'question' ? 'waiting' : 'form' });
    }, 600);
    return () => clearTimeout(t);
  }, [ses, flow, hours, onCount]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [ses]);

  function begin() {
    if (ses?.status === 'waiting') onCount('exits', ses.at);
    onCount('runs', '');
    setTried(false);
    setSent(false);
    setName('');
    setMobile('');
    setSes({ lines: [], at: flow.nodes[0]?.id ?? '', status: 'typing', choice: '', trail: [] });
  }
  function answer(o: Option) {
    if (!ses) return;
    setSes({ ...ses, choice: o.label, at: o.next, status: o.next ? 'typing' : 'done', lines: [...ses.lines, { from: 'user', text: o.label }] });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (nameErr || mobileErr || !ses || !current) return;
    run(() => {
      onHandoff({ name: name.trim(), mobile, team: current.team, lines: ses.lines });
      setSent(true);
      setSes({ ...ses, status: 'done', lines: [...ses.lines, { from: 'sys', text: `وصل الطلب إلى فريق ${current.team}.` }] });
    });
  }

  return (
    <div className={x.tester}>
      <section className={x.chat} aria-label="محادثة المعاينة">
        <header className={x.chatHead}>
          <span className={x.avatar}><Icon name="sparkle" size={18} /></span>
          <div className={s.grow}><strong>{flow.name}</strong><small>معاينة تجريبية، لا تصل للعملاء</small></div>
          {ses && (<button type="button" className={`${s.btn} ${s.sm}`} onClick={begin}><Icon name="refresh" size={14} /> من البداية</button>)}
        </header>
        <div className={x.log} ref={log} role="log" aria-live="polite">
          {!ses && (
            <div className={x.blank}>
              <Icon name="message" size={32} />
              <p>ابدأ المحادثة كأنك عميل، وستضيء العقد التي تمر بها على اللوحة.</p>
              <button type="button" className={s.btnPrimary} onClick={begin}><Icon name="play" size={14} /> ابدأ المحادثة</button>
            </div>
          )}
          {ses?.lines.map((l, i) => (
            <p key={i} className={`${x.line} ${x[l.from]}`}>{l.text}</p>
          ))}
          {ses?.status === 'typing' && (<p className={`${x.line} ${x.bot} ${x.typing}`} aria-label="المساعد يكتب"><i /><i /><i /></p>)}
        </div>
        {ses?.status === 'waiting' && current && (
          <div className={x.replies}>
            {current.options.map((o) => (
              <button key={o.id} type="button" onClick={() => answer(o)}>{o.label}</button>
            ))}
          </div>
        )}
        {ses?.status === 'form' && (
          <form className={x.contact} onSubmit={submit} noValidate>
            <label className={s.field}>
              <span>الاسم</span>
              <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameErr} />
              {tried && nameErr && <small className={x.err}>{nameErr}</small>}
            </label>
            <label className={s.field}>
              <span>رقم الجوال</span>
              <input className={s.input} dir="ltr" inputMode="numeric" maxLength={10} placeholder="05XXXXXXXX" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!mobileErr} />
              {tried && mobileErr && <small className={x.err}>{mobileErr}</small>}
            </label>
            <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'يُرسل...' : 'أرسل للفريق'}</button>
          </form>
        )}
        {ses?.status === 'done' && (
          <div className={x.replies}>
            {sent && (<Link to={href} go={go} className={x.textLink}>اعرض الطلب في صندوق التحويلات</Link>)}
            <button type="button" onClick={begin}>جرّب مساراً آخر</button>
          </div>
        )}
      </section>
      <section className={x.mirror} aria-label="أثر المحادثة على المسار">
        <label className={x.switch}>
          <input type="checkbox" checked={hours} onChange={(e) => setHours(e.target.checked)} />
          <span>الوقت داخل الدوام <b>{hours ? '(نعم)' : '(لا)'}</b></span>
        </label>
        <Canvas flow={flow} trail={ses?.trail} active={ses && ses.status !== 'done' ? ses.at : undefined} />
      </section>
    </div>
  );
}

/* ───────── الصفحات ───────── */
const pages = ['build', 'test', 'analytics', 'templates', 'inbox'] as const;
type Page = (typeof pages)[number];
const pageMeta: Record<Page, { title: string; icon: IconName }> = {
  build: { title: 'المسار', icon: 'layers' },
  test: { title: 'المعاينة', icon: 'play' },
  analytics: { title: 'التحليلات', icon: 'chart' },
  templates: { title: 'القوالب', icon: 'grid' },
  inbox: { title: 'التحويلات', icon: 'inbox' },
};
const noLive: Live = { visits: {}, exits: {}, runs: 0 };
const weekly = [142, 168, 155, 190, 204, 121, 98];

export default function Mujib() {
  const { page, param, go, href } = useRoute('mujib', pages, 'build');
  const [flow, setFlow] = usePersisted<Flow>('mujib:flow', templates[0].make);
  const [previous, setPrevious] = usePersisted<Flow | null>('mujib:previous', null);
  const [published, setPublished] = usePersisted<string>('mujib:published', () => JSON.stringify(templates[0].make()));
  const [handoffs, setHandoffs] = usePersisted<Handoff[]>('mujib:handoffs', seedHandoffs);
  const [live, setLive] = usePersisted<Live>('mujib:live', noLive);
  const [toast, say] = useToast();
  const [view, setView] = useState<'canvas' | 'list'>(() => (matchMedia('(max-width: 900px)').matches ? 'list' : 'canvas'));
  const [doomed, setDoomed] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Template | null>(null);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'open' | 'closed'>('all');
  const [reply, setReply] = useState('');
  const [replyErr, setReplyErr] = useState('');
  const [publishing, runPublish] = usePending();
  const [replying, runReply] = usePending();
  useTitle(`${pageMeta[page].title} — مجيب`);

  const issues = findIssues(flow);
  const errors = issues.filter((i) => i.error).length;
  const dirty = JSON.stringify(flow) !== published;
  const openCount = handoffs.filter((h) => h.open).length;

  // stable identity so the tester's typing timer is not restarted by parent renders
  const count = useRef((kind: keyof Live, id: string) => {
    setLive((l) => (kind === 'runs' ? { ...l, runs: l.runs + 1 } : { ...l, [kind]: { ...l[kind], [id]: (l[kind][id] ?? 0) + 1 } }));
  }).current;

  const patch = (id: string, p: Partial<FlowNode>) => setFlow((f) => ({ ...f, nodes: f.nodes.map((n) => (n.id === id ? { ...n, ...p } : n)) }));

  function addNode(type: Kind) {
    const id = `n-${uid()}`;
    const base = flow.nodes.find((n) => n.id === param) ?? flow.nodes[flow.nodes.length - 1];
    let px = base ? base.x + 40 : 390;
    let py = base ? base.y + 150 : 24;
    while (flow.nodes.some((n) => Math.abs(n.x - px) < 60 && Math.abs(n.y - py) < 60)) {
      px += 40;
      py += 80;
    }
    const extra = type === 'question' ? { options: opts(['نعم', ''], ['لا', '']) } : {};
    setFlow({ ...flow, nodes: [...flow.nodes, node(type, id, `${kinds[type].label} جديدة`, type === 'condition' ? 'شرط' : '', px, py, extra)] });
    go('build', id);
    say('أضيفت العقدة. اربطها من عقدة سابقة.');
  }
  function removeNode() {
    if (!doomed) return;
    const clear = (v: string) => (v === doomed ? '' : v);
    setPrevious(flow);
    setFlow({ ...flow, nodes: flow.nodes.filter((n) => n.id !== doomed).map((n) => ({ ...n, next: clear(n.next), no: clear(n.no), options: n.options.map((o) => ({ ...o, next: clear(o.next) })) })) });
    setDoomed(null);
    go('build');
    say('حذفت العقدة، ويمكنك التراجع.');
  }
  function applyTemplate() {
    if (!chosen) return;
    setPrevious(flow);
    setFlow(chosen.make());
    setLive(noLive);
    setChosen(null);
    go('build');
    say('حُمّل القالب إلى اللوحة.');
  }
  function addHandoff(h: Omit<Handoff, 'id' | 'date' | 'open'>) {
    const id = `h-${202 + handoffs.length}`;
    setHandoffs((list) => [{ ...h, id, date: todayIso(), open: true }, ...list]);
    say('وصل طلب جديد إلى التحويلات.');
  }

  const selected = page === 'build' ? flow.nodes.find((n) => n.id === param) : undefined;

  function renderBuild() {
    return (
      <div className={x.builder}>
        <section className={x.stage} aria-label="محرر المسار">
          <div className={x.toolbar}>
            <div className={x.addRow} role="group" aria-label="أضف عقدة">
              {kindList.map((k) => (
                <button key={k} type="button" className={`${x.add} ${x[k]}`} onClick={() => addNode(k)}><Icon name={kinds[k].icon} size={14} />{kinds[k].label}</button>
              ))}
            </div>
            <div className={s.segmented} role="group" aria-label="طريقة العرض">
              <button type="button" aria-pressed={view === 'canvas'} onClick={() => setView('canvas')}>لوحة</button>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>قائمة</button>
            </div>
          </div>
          {view === 'canvas' ? (
            <Canvas flow={flow} selected={param} onPick={(id) => go('build', id)} onMove={(id, px, py) => patch(id, { x: px, y: py })} />
          ) : (
            <ol className={x.list}>
              {flow.nodes.map((n) => (
                <li key={n.id}>
                  <Link to={href('build', n.id)} go={() => go('build', n.id)} current={n.id === param} className={`${x.item} ${x[n.type]}`}>
                    <Icon name={kinds[n.type].icon} />
                    <span className={s.grow}>
                      <strong>{n.title || 'بلا اسم'}</strong>
                      <small>
                        {outputs(n).length ? outputs(n).map((o) => `${o.label ? `${o.label}: ` : 'التالي: '}${flow.nodes.find((q) => q.id === o.to)?.title ?? 'نهاية'}`).join('، ') : `تحويل إلى ${n.team}`}
                      </small>
                    </span>
                    <Icon name="chevL" size={16} />
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
        <aside className={`${x.panel} ${param ? x.panelFirst : ''}`} aria-label="تفاصيل العقدة">
          {param && !selected ? (
            <div className={s.empty}><p>هذه العقدة غير موجودة، ربما حذفت أو تغير القالب.</p><Link to={href('build')} go={() => go('build')} className={s.btn}>العودة للمسار</Link></div>
          ) : selected ? (
            <>
              <div className={s.spread}>
                <h2>{kinds[selected.type].label}</h2>
                <button type="button" className={x.iconBtn} aria-label="أغلق المحرر" onClick={() => go('build')}><Icon name="x" size={16} /></button>
              </div>
              <Editor n={selected} nodes={flow.nodes} isStart={flow.nodes[0]?.id === selected.id} onChange={(p) => patch(selected.id, p)} onDelete={() => setDoomed(selected.id)} />
            </>
          ) : (
            <div className={s.stack}>
              <h2>فحص المسار</h2>
              <label className={s.field}>
                <span>اسم المسار</span>
                <input className={s.input} value={flow.name} maxLength={40} onChange={(e) => setFlow({ ...flow, name: e.target.value })} />
                {!flow.name.trim() && <small className={x.err}>اكتب اسماً للمسار قبل النشر.</small>}
              </label>
              {!issues.length ? (
                <p className={x.clean}><Icon name="check" /> لا توجد مشاكل. المسار جاهز.</p>
              ) : (
                <ul className={x.issues}>
                  {issues.map((i, k) => (
                    <li key={k}>
                      <Link to={href('build', i.node)} go={() => go('build', i.node)}><Tag t={i.error ? 'bad' : 'warn'}>{i.error ? 'خطأ' : 'تنبيه'}</Tag><span>{i.text}</span></Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className={x.hint}>اختر عقدة لتعديلها. في اللوحة يمكنك سحبها بالفأرة أو تحريكها بأزرار الأسهم.</p>
            </div>
          )}
          {previous && (
            <button type="button" className={`${s.btn} ${s.sm} ${x.undo}`} onClick={() => { setFlow(previous); setPrevious(null); say('استعدنا النسخة السابقة.'); }} ><Icon name="refresh" size={14} /> تراجع عن آخر حذف أو قالب</button>
          )}
        </aside>
      </div>
    );
  }

  function renderAnalytics() {
    const { visits, exits } = statsFor(flow, live);
    const startVisits = visits[flow.nodes[0]?.id] ?? 0;
    const rows = flow.nodes.filter((n) => visits[n.id] > 0);
    const rate = (id: string) => (visits[id] ? Math.min(100, Math.round((exits[id] / visits[id]) * 100)) : 0);
    const worst = [...rows].sort((a, b) => exits[b.id] - exits[a.id])[0];
    const reached = flow.nodes.filter((n) => n.type === 'handoff').reduce((a, n) => a + visits[n.id], 0);
    const bars = [...weekly.slice(0, 6), weekly[6] + live.runs];
    const top = Math.max(...bars);
    return (
      <div className={x.wrap}>
        {worst && exits[worst.id] > 0 ? (
          <section className={x.leak}>
            <p>أكبر تسرب عند «{worst.title}»: غادر <b className={s.num}>{fmt(exits[worst.id])}</b> عميلاً، أي <b className={s.num}>{rate(worst.id)}%</b> ممن وصلوا.</p>
            <Link to={href('build', worst.id)} go={() => go('build', worst.id)} className={s.btn}>عدّل العقدة</Link>
          </section>
        ) : (
          <p className={s.empty}>لا يوجد تسرب مسجل لهذا المسار.</p>
        )}
        <dl className={x.facts}>
          <div><dt>محادثات بدأت</dt><dd className={s.num}>{fmt(startVisits)}</dd></div>
          <div><dt>وصلت لموظف</dt><dd className={s.num}>{startVisits ? Math.min(100, Math.round((reached / startVisits) * 100)) : 0}%</dd></div>
          <div><dt>تجاربك في المعاينة</dt><dd className={s.num}>{fmt(live.runs)}</dd></div>
        </dl>
        <section className={x.card}>
          <h2>التسرب في كل خطوة</h2>
          <ul className={x.funnel}>
            {rows.map((n) => (
              <li key={n.id}>
                <Link to={href('build', n.id)} go={() => go('build', n.id)}>{n.title}</Link>
                <span className={x.track} aria-hidden="true"><i style={{ '--w': startVisits ? Math.min(1, visits[n.id] / startVisits) : 0 } as CSSProperties} /></span>
                <span className={x.nums}>
                  <b className={s.num}>{fmt(visits[n.id])}</b> وصلوا
                  {exits[n.id] > 0 && (<em>غادر <span className={s.num}>{rate(n.id)}%</span></em>)}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className={x.card}>
          <h2>المحادثات خلال 7 أيام</h2>
          <svg className={x.chart} viewBox="0 0 420 160" role="img" aria-label={`المحادثات اليومية: ${bars.join('، ')}`}>
            {bars.map((v, i) => (
              <g key={i} transform={`translate(${i * 60 + 12} 0)`}>
                <rect x="0" y={130 - (v / top) * 108} width="36" height={(v / top) * 108} rx="6" />
                <text x="18" y={122 - (v / top) * 108} textAnchor="middle">{v}</text>
                <text x="18" y="150" textAnchor="middle">{gDate(day(i - 6), { day: 'numeric', month: 'numeric' })}</text>
              </g>
            ))}
          </svg>
        </section>
      </div>
    );
  }

  function renderTemplates() {
    const found = templates.filter((t) => `${t.title} ${t.about} ${t.tag}`.includes(search.trim()));
    return (
      <div className={x.wrap}>
        <label className={s.field}>
          <span>ابحث في القوالب</span>
          <input className={s.input} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="حجز، متجر، مبيعات" />
        </label>
        {!found.length && (<div className={s.empty}><p>لا يوجد قالب يطابق «{search}».</p><button type="button" className={s.btn} onClick={() => setSearch('')}>امسح البحث</button></div>)}
        <ul className={x.templates}>
          {found.map((t) => {
            const f = t.make();
            const left = Math.min(...f.nodes.map((n) => n.x)) - 20;
            const top = Math.min(...f.nodes.map((n) => n.y)) - 20;
            const wide = Math.max(...f.nodes.map((n) => n.x + NW)) + 20 - left;
            const tall = Math.max(...f.nodes.map((n) => n.y + NH)) + 20 - top;
            return (
              <li key={t.id} className={x.template}>
                <svg viewBox={`${left} ${top} ${wide} ${tall}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`شكل المسار: ${f.nodes.length} عقد`}>
                  {f.nodes.flatMap((n) =>
                    outputs(n).map((o, i, out) => {
                      const to = f.nodes.find((q) => q.id === o.to);
                      return to ? <path key={`${n.id}${i}`} d={to.y > n.y ? wirePath(f.nodes, n, to, portX(n, i, out.length)) : `M${n.x + NW / 2} ${n.y + NH / 2} L${to.x + NW / 2} ${to.y + NH / 2}`} /> : null;
                    }),
                  )}
                  {f.nodes.map((n) => (
                    <rect key={n.id} className={x[n.type]} x={n.x} y={n.y} width={NW} height={NH} rx="22" />
                  ))}
                </svg>
                <div className={s.spread}><h2>{t.title}</h2><Tag t="info">{t.tag}</Tag></div>
                <p>{t.about}</p>
                <button type="button" className={s.btnPrimary} onClick={() => setChosen(t)}>استخدم القالب</button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  function renderInbox() {
    const found = handoffs.filter((h) => (status === 'all' || h.open === (status === 'open')) && `${h.name} ${h.mobile} ${h.team}`.includes(query.trim()));
    const item = handoffs.find((h) => h.id === param);
    const update = (id: string, p: (h: Handoff) => Handoff) => setHandoffs((list) => list.map((h) => (h.id === id ? p(h) : h)));
    function send(e: FormEvent) {
      e.preventDefault();
      if (!item) return;
      if (reply.trim().length < 2) { setReplyErr('اكتب رداً قبل الإرسال.'); return; }
      runReply(() => {
        update(item.id, (h) => ({ ...h, lines: [...h.lines, { from: 'agent', text: reply.trim() }] }));
        setReply('');
        say('أضيف ردك إلى المحادثة.');
      });
    }
    return (
      <div className={`${x.inbox} ${param ? x.reading : ''}`}>
        <section className={x.queue} aria-label="طلبات التحويل">
          <input className={s.input} type="search" aria-label="ابحث بالاسم أو الجوال" placeholder="اسم أو جوال أو فريق" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className={s.segmented} role="group" aria-label="الحالة">
            {(['all', 'open', 'closed'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)}>{k === 'all' ? 'الكل' : k === 'open' ? 'مفتوحة' : 'مغلقة'}</button>
            ))}
          </div>
          {!found.length && (
            <div className={s.empty}>
              <p>لا توجد طلبات مطابقة.</p>
              <button type="button" className={s.btn} onClick={() => { setQuery(''); setStatus('all'); }} >امسح التصفية</button>
            </div>
          )}
          <ul>
            {found.map((h) => (
              <li key={h.id}>
                <Link to={href('inbox', h.id)} go={() => { setReply(''); setReplyErr(''); go('inbox', h.id); }} current={h.id === param} className={x.ticket} >
                  <span className={s.spread}><strong>{h.name}</strong><Tag t={h.open ? 'warn' : 'ok'}>{h.open ? 'مفتوحة' : 'مغلقة'}</Tag></span>
                  <small>{h.team} في {gDate(h.date)}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className={x.thread} aria-label="المحادثة">
          {!item ? (
            <div className={x.blank}>
              <Icon name="inbox" size={32} />
              <p>{param ? 'هذا الطلب غير موجود.' : 'اختر طلباً لقراءة المحادثة والرد عليها.'}</p>
              {param && (<Link to={href('inbox')} go={() => go('inbox')} className={s.btn}>كل الطلبات</Link>)}
            </div>
          ) : (
            <>
              <header className={x.threadHead}>
                <Link to={href('inbox')} go={() => go('inbox')} className={x.back}><Icon name="arrowR" size={16} /> الطلبات</Link>
                <div className={s.grow}><h2>{item.name}</h2><small className={s.num}>{item.mobile}</small></div>
                <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => { update(item.id, (h) => ({ ...h, open: !h.open })); say(item.open ? 'أغلق الطلب. يمكنك إعادة فتحه.' : 'أعيد فتح الطلب.'); }} >{item.open ? 'أغلق الطلب' : 'أعد الفتح'}</button>
              </header>
              <div className={x.log}>
                {item.lines.map((l, i) => (
                  <p key={i} className={`${x.line} ${x[l.from]}`}>{l.text}</p>
                ))}
              </div>
              {item.open ? (
                <form className={x.replyForm} onSubmit={send} noValidate>
                  <label className={`${s.field} ${s.grow}`}>
                    <span>ردك</span>
                    <input className={s.input} value={reply} aria-invalid={!!replyErr} onChange={(e) => { setReply(e.target.value); setReplyErr(''); }} />
                    {replyErr && <small className={x.err}>{replyErr}</small>}
                  </label>
                  <button type="submit" className={s.btnPrimary} disabled={replying}><Icon name="send" size={14} /> {replying ? 'يُرسل...' : 'أرسل'}</button>
                </form>
              ) : (
                <p className={x.hint}>الطلب مغلق. أعد فتحه للرد.</p>
              )}
            </>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}><i><Icon name="message" size={18} /></i>مجيب</span>
        <nav className={x.tabs} aria-label="أقسام مجيب">
          {pages.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={page === p}>
              <Icon name={pageMeta[p].icon} size={16} />
              {pageMeta[p].title}
              {p === 'inbox' && openCount > 0 && <b className={s.num}>{openCount}</b>}
            </Link>
          ))}
        </nav>
        <div className={x.publish}>
          <small>{errors ? arCount(errors, 'خطأ واحد', 'خطآن', 'أخطاء', 'خطأً') : dirty ? 'تعديلات غير منشورة' : 'النسخة منشورة'}</small>
          <button type="button" className={s.btnPrimary} disabled={!dirty || errors > 0 || !flow.name.trim() || publishing} onClick={() => runPublish(() => { setPublished(JSON.stringify(flow)); say('نُشر المسار في النموذج التجريبي.'); }, 900) } >{publishing ? 'يُنشر...' : 'انشر'}</button>
        </div>
      </header>
      <main className={x.main}>
        <h1 className={page === 'build' || page === 'test' ? x.flowTitle : x.pageTitle}>{page === 'build' || page === 'test' ? flow.name || 'مسار بلا اسم' : page === 'analytics' ? 'أين يغادر العملاء؟' : page === 'templates' ? 'ابدأ من قالب' : 'صندوق التحويلات'}</h1>
        {page === 'build' && renderBuild()}
        {page === 'test' && <Tester flow={flow} onCount={count} onHandoff={addHandoff} href={href('inbox', handoffs[0]?.id)} go={() => go('inbox', handoffs[0]?.id)} />}
        {page === 'analytics' && renderAnalytics()}
        {page === 'templates' && renderTemplates()}
        {page === 'inbox' && renderInbox()}
      </main>
      {doomed && (
        <Dialog title="حذف العقدة" onClose={() => setDoomed(null)}>
          <p>ستحذف العقدة وتنقطع الوصلات المتجهة إليها.</p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={removeNode}>احذف</button>
            <button type="button" className={s.btn} onClick={() => setDoomed(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      {chosen && (
        <Dialog title={`استخدام قالب ${chosen.title}`} onClose={() => setChosen(null)}>
          <p>سيحل القالب محل المسار الحالي وتصفر تجارب المعاينة. يمكنك التراجع من صفحة المسار.</p>
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} onClick={applyTemplate}>استبدل المسار</button>
            <button type="button" className={s.btn} onClick={() => setChosen(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
