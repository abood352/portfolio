import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/700.css';
import x from './tawqi.module.css';
import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';
import { arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';

const PAGES = ['documents', 'prepare', 'sign', 'audit', 'templates'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Say = (text: string, tone?: 'ok' | 'err') => void;

type FieldType = 'sign' | 'name' | 'date';
type Status = 'draft' | 'sent' | 'done' | 'void';
type BodyKey = 'lease' | 'service' | 'handover' | 'blank';
interface Mark { kind: 'draw' | 'type' | 'text'; v: string }
interface Signer { id: string; name: string; phone: string; signedAt?: string }
interface Field { id: string; type: FieldType; signer: string; x: number; y: number; value?: Mark }
interface LogItem { id: string; at: string; text: string }
interface Doc { id: string; title: string; body: BodyKey; created: string; status: Status; signers: Signer[]; fields: Field[]; log: LogItem[] }
interface Template { id: string; title: string; body: BodyKey; roles: string[]; fields: { type: FieldType; role: number; x: number; y: number }[] }

const FIELD: Record<FieldType, { label: string; icon: IconName; w: number }> = {
  sign: { label: 'توقيع', icon: 'edit', w: 34 },
  name: { label: 'الاسم', icon: 'user', w: 34 },
  date: { label: 'التاريخ', icon: 'calendar', w: 26 },
};
const STATUS: Record<Status, { label: string; icon: IconName }> = {
  draft: { label: 'مسودة', icon: 'edit' },
  sent: { label: 'بانتظار التوقيع', icon: 'clock' },
  done: { label: 'مكتمل', icon: 'check' },
  void: { label: 'مرفوض', icon: 'x' },
};
const BODIES: Record<BodyKey, { name: string; heading: string; clauses: string[] }> = {
  lease: {
    name: 'إيجار مكتب',
    heading: 'اتفاقية إيجار مكتب',
    clauses: [
      'يؤجر الطرف الأول للطرف الثاني مكتباً في حي الندى بالرياض لمدة سنة واحدة.',
      'قيمة الإيجار 48,000 ر.س سنوياً تسدد على دفعتين متساويتين.',
      'يلتزم المستأجر بالمحافظة على المكتب وإعادته بحالته عند انتهاء المدة.',
    ],
  },
  service: {
    name: 'تقديم خدمة',
    heading: 'اتفاقية تقديم خدمة تصميم',
    clauses: [
      'يقدم مزود الخدمة تصميم الهوية البصرية خلال 30 يوماً من تاريخ التوقيع.',
      'تبلغ قيمة العمل 12,500 ر.س غير شاملة ضريبة القيمة المضافة 15%.',
      'تشمل الخدمة جولتين من التعديلات، وما زاد عنهما يتفق عليه كتابياً.',
    ],
  },
  handover: {
    name: 'محضر استلام',
    heading: 'محضر استلام أجهزة',
    clauses: [
      'استلم الموظف حاسوباً محمولاً وشاشة وملحقاتهما بحالة سليمة.',
      'تبقى الأجهزة عهدة لدى المستلم حتى إعادتها إلى قسم التقنية.',
      'يبلغ المستلم عن أي عطل أو فقدان خلال يومي عمل.',
    ],
  },
  blank: {
    name: 'صفحة فارغة',
    heading: 'مستند للتوقيع',
    clauses: ['اطلعت الأطراف الموقعة أدناه على محتوى هذا المستند.', 'أعد هذا النص لأغراض العرض التجريبي فقط.'],
  },
};

const at = (days: number, time: string) => `${addDays(todayIso(), days)}T${time}:00`;
const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${gDate(iso.length > 19 ? d.toLocaleDateString('en-CA') : iso.slice(0, 10))}، ${timeLabel(d.getHours() * 60 + d.getMinutes())}`;
};
const nowLog = (text: string): LogItem => ({ id: uid(), at: new Date().toISOString(), text });
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const place = (type: FieldType, px: number, py: number) => ({ x: clamp(Math.round(px), 2, 98 - FIELD[type].w), y: clamp(Math.round(py), 3, 87) });
const turnOf = (d: Doc) => (d.status === 'sent' ? d.signers.find((p) => !p.signedAt) : undefined);
const signerNames = (d: Doc) => d.signers.filter((p) => p.signedAt).length;

const seedDocs = (): Doc[] => [
  {
    id: 'doc-1041', title: 'إيجار مكتب حي الندى', body: 'lease', created: addDays(todayIso(), -2), status: 'sent',
    signers: [
      { id: 'a', name: 'ماجد العتيبي', phone: '0551234807', signedAt: at(-1, '10:20') },
      { id: 'b', name: 'نورة القحطاني', phone: '0509876132' },
    ],
    fields: [
      { id: 'f1', type: 'sign', signer: 'a', x: 6, y: 73, value: { kind: 'type', v: 'ماجد العتيبي' } },
      { id: 'f2', type: 'date', signer: 'a', x: 8, y: 84, value: { kind: 'text', v: addDays(todayIso(), -1) } },
      { id: 'f3', type: 'sign', signer: 'b', x: 58, y: 62 },
      { id: 'f4', type: 'name', signer: 'b', x: 58, y: 73 },
      { id: 'f5', type: 'date', signer: 'b', x: 60, y: 84 },
    ],
    log: [
      { id: 'l1', at: at(-2, '09:05'), text: 'أنشئ المستند من قالب إيجار مكتب' },
      { id: 'l2', at: at(-2, '09:14'), text: 'أرسل للتوقيع إلى ماجد العتيبي ثم نورة القحطاني' },
      { id: 'l3', at: at(-1, '10:20'), text: 'وقّع ماجد العتيبي' },
    ],
  },
  {
    id: 'doc-1040', title: 'تصميم هوية متجر سدرة', body: 'service', created: todayIso(), status: 'draft',
    signers: [{ id: 'a', name: 'ريم الشهري', phone: '0563304418' }, { id: 'b', name: 'فهد الدوسري', phone: '0537712950' }],
    fields: [{ id: 'f1', type: 'sign', signer: 'a', x: 6, y: 70 }],
    log: [{ id: 'l1', at: at(0, '08:30'), text: 'أنشئ المستند من قالب تقديم خدمة' }],
  },
  {
    id: 'doc-1037', title: 'عهدة أجهزة الموظف الجديد', body: 'handover', created: addDays(todayIso(), -9), status: 'done',
    signers: [{ id: 'a', name: 'سلطان الحربي', phone: '0544458021', signedAt: at(-8, '13:45') }],
    fields: [
      { id: 'f1', type: 'sign', signer: 'a', x: 8, y: 72, value: { kind: 'type', v: 'سلطان الحربي' } },
      { id: 'f2', type: 'date', signer: 'a', x: 60, y: 72, value: { kind: 'text', v: addDays(todayIso(), -8) } },
    ],
    log: [
      { id: 'l1', at: at(-9, '11:00'), text: 'أنشئ المستند من قالب محضر استلام' },
      { id: 'l2', at: at(-9, '11:06'), text: 'أرسل للتوقيع إلى سلطان الحربي' },
      { id: 'l3', at: at(-8, '13:45'), text: 'وقّع سلطان الحربي واكتمل المستند' },
    ],
  },
];

const seedTemplates: Template[] = [
  {
    id: 'tpl-lease', title: 'إيجار مكتب', body: 'lease', roles: ['المؤجر', 'المستأجر'],
    fields: [{ type: 'sign', role: 0, x: 6, y: 70 }, { type: 'date', role: 0, x: 8, y: 81 }, { type: 'sign', role: 1, x: 58, y: 70 }, { type: 'date', role: 1, x: 60, y: 81 }],
  },
  {
    id: 'tpl-handover', title: 'محضر استلام عهدة', body: 'handover', roles: ['المستلم'],
    fields: [{ type: 'name', role: 0, x: 8, y: 66 }, { type: 'sign', role: 0, x: 8, y: 76 }, { type: 'date', role: 0, x: 60, y: 76 }],
  },
];

function MarkView({ mark }: { mark: Mark }) {
  if (mark.kind === 'draw')
    return (
      <svg className={x.drawn} viewBox="0 0 300 120" role="img" aria-label="توقيع مرسوم">
        <path d={mark.v} />
      </svg>
    );
  if (mark.kind === 'type') return <span className={x.typed}>{mark.v}</span>;
  return <span className={x.textMark}>{/^\d{4}-/.test(mark.v) ? gDate(mark.v, { day: 'numeric', month: 'long', year: 'numeric' }) : mark.v}</span>;
}

interface PaperProps {
  doc: Doc;
  selected?: string | null;
  active?: string;
  placing?: boolean;
  onPlace?: (px: number, py: number) => void;
  onMove?: (id: string, px: number, py: number) => void;
  onPick?: (id: string) => void;
}

/** The mock page. Coordinates are percentages measured from the right edge (inline start). */
function Paper({ doc, selected, active, placing, onPlace, onMove, onPick }: PaperProps) {
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const body = BODIES[doc.body];

  const point = (clientX: number, clientY: number) => {
    const r = sheet.current!.getBoundingClientRect();
    return { px: ((r.right - clientX) / r.width) * 100, py: ((clientY - r.top) / r.height) * 100 };
  };
  const down = (e: ReactPointerEvent<HTMLButtonElement>, f: Field) => {
    onPick?.(f.id);
    if (!onMove) return;
    const p = point(e.clientX, e.clientY);
    drag.current = { id: f.id, dx: p.px - f.x, dy: p.py - f.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent) => {
    if (!drag.current) return;
    const p = point(e.clientX, e.clientY);
    onMove?.(drag.current.id, p.px - drag.current.dx, p.py - drag.current.dy);
  };
  const end = () => void (drag.current = null);
  const keys = (e: KeyboardEvent, f: Field) => {
    const step: Record<string, [number, number]> = { ArrowRight: [-2, 0], ArrowLeft: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
    const d = step[e.key];
    if (!d || !onMove) return;
    e.preventDefault();
    onMove(f.id, f.x + d[0], f.y + d[1]);
  };

  return (
    <div
      ref={sheet}
      className={`${x.paper} ${placing ? x.placing : ''}`}
      onClick={(e) => {
        if (!onPlace || (e.target as HTMLElement).closest('[data-field]')) return;
        const p = point(e.clientX, e.clientY);
        onPlace(p.px, p.py);
      }}
    >
      <div className={x.paperText}>
        <p className={x.paperMeta}>{doc.id.startsWith('tpl-') ? 'قالب' : `مستند رقم ${doc.id.replace('doc-', '')}، ${gDate(doc.created)}`}</p>
        <h2>{body.heading}</h2>
        <ol>
          {body.clauses.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
      </div>
      <p className={x.paperFoot}>نموذج عرض، لا أثر قانوني له</p>
      {doc.fields.map((f) => {
        const i = doc.signers.findIndex((p) => p.id === f.signer);
        const who = doc.signers[i]?.name ?? '';
        const mine = active === f.signer;
        return (
          <button
            key={f.id}
            type="button"
            data-field
            data-signer={i % 4}
            className={`${x.field} ${f.value ? x.filled : ''} ${selected === f.id ? x.picked : ''} ${mine && !f.value ? x.mine : ''} ${onMove ? x.draggable : ''}`}
            style={{ insetInlineStart: `${f.x}%`, top: `${f.y}%`, width: `${FIELD[f.type].w}%` }}
            aria-label={`حقل ${FIELD[f.type].label} للموقّع ${i + 1} ${who}${f.value ? '، معبأ' : '، فارغ'}`}
            aria-pressed={onMove ? selected === f.id : undefined}
            disabled={!onPick || (!!active && !mine)}
            onPointerDown={(e) => down(e, f)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onClick={() => onPick?.(f.id)}
            onKeyDown={(e) => keys(e, f)}
          >
            <span className={x.flag}>{i + 1}</span>
            {f.value ? (
              <MarkView mark={f.value} />
            ) : (
              <span className={x.ghost}>
                <Icon name={FIELD[f.type].icon} size={12} />
                {FIELD[f.type].label}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Signing order drawn as a linked chain. */
function Chain({ doc }: { doc: Doc }) {
  const turn = turnOf(doc);
  return (
    <ol className={x.chain} aria-label="ترتيب التوقيع">
      {doc.signers.map((p, i) => (
        <li key={p.id} data-signer={i % 4} className={p.signedAt ? x.signed : turn?.id === p.id ? x.turn : ''}>
          <span className={x.dot}>{p.signedAt ? <Icon name="check" size={14} /> : i + 1}</span>
          <span>
            <b>{p.name}</b>
            <small>{p.signedAt ? 'وقّع' : turn?.id === p.id ? 'دوره الآن' : doc.status === 'void' ? 'لم يوقّع' : 'ينتظر'}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

function StatusChip({ status }: { status: Status }) {
  return (
    <span className={`${x.status} ${x[status]}`}>
      <Icon name={STATUS[status].icon} size={13} />
      {STATUS[status].label}
    </span>
  );
}

function Nothing({ title, hint, children, heading: H = 'strong' }: { title: string; hint: string; children?: ReactNode; heading?: 'h1' | 'strong' }) {
  return (
    <div className={x.nothing}>
      <Icon name="doc" size={34} />
      <H>{title}</H>
      <p>{hint}</p>
      {children}
    </div>
  );
}

const nextAction = (d: Doc): { page: Page; label: string } =>
  d.status === 'draft' ? { page: 'prepare', label: 'تجهيز المستند' } : d.status === 'sent' ? { page: 'sign', label: 'متابعة التوقيع' } : { page: 'audit', label: 'عرض السجل' };

function NewDoc({ templates, initial, onClose, onCreate }: { templates: Template[]; initial: string; onClose: () => void; onCreate: (title: string, tpl: string) => void }) {
  const [title, setTitle] = useState(() => templates.find((t) => t.id === initial)?.title ?? '');
  const [tpl, setTpl] = useState(initial);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  return (
    <Dialog title="مستند جديد" onClose={onClose}>
      <form
        className={s.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim().length < 3) return setError('اكتب عنواناً من 3 أحرف على الأقل.');
          run(() => onCreate(title.trim(), tpl), 500);
        }}
      >
        <label className={s.field}>
          <span>عنوان المستند</span>
          <input className={s.input} value={title} maxLength={50} aria-invalid={!!error} onChange={(e) => (setTitle(e.target.value), setError(''))} placeholder="مثال: إيجار مستودع السلي" />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <label className={s.field}>
          <span>البداية من</span>
          <select className={s.input} value={tpl} onChange={(e) => setTpl(e.target.value)}>
            <option value="">صفحة فارغة</option>
            {templates.map((t) => (<option key={t.id} value={t.id}>{t.title}</option>))}
          </select>
        </label>
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإنشاء' : 'إنشاء وتجهيز'}</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function Documents({ docs, href, go, onNew, onDelete }: { docs: Doc[]; href: Href; go: Go; onNew: () => void; onDelete: (d: Doc) => void }) {
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [q, setQ] = useState('');
  const shown = docs.filter((d) => (filter === 'all' || d.status === filter) && `${d.title} ${d.signers.map((p) => p.name).join(' ')}`.includes(q.trim()));
  const hero = docs.find((d) => d.status === 'sent') ?? docs.find((d) => d.status === 'draft');
  const turn = hero && turnOf(hero);
  return (
    <>
      <section className={x.hero}>
        <div className={x.heroText}>
          <h1>{turn ? `الدور الآن على ${turn.name}` : hero ? `أكمل تجهيز «${hero.title}»` : 'لا شيء ينتظر توقيعك'}</h1>
          <p>
            {turn
              ? `«${hero.title}»: وقّع ${signerNames(hero)} من ${hero.signers.length}.`
              : 'ضع حقول التوقيع على الصفحة، رتّب الموقّعين، ثم أرسل.'}
          </p>
          <div className={s.row}>
            {hero && (
              <Link className={x.cta} to={href(nextAction(hero).page, hero.id)} go={() => go(nextAction(hero).page, hero.id)}>
                {nextAction(hero).label}
              </Link>
            )}
            <button type="button" className={x.ghostBtn} onClick={onNew}>
              <Icon name="plus" size={16} /> مستند جديد
            </button>
          </div>
        </div>
        {hero && (
          <div className={x.heroPaper} aria-hidden="true">
            <Paper doc={hero} />
          </div>
        )}
      </section>

      <section className={x.block}>
        <div className={x.toolbar}>
          <h2>مستنداتك</h2>
          <label className={x.search}>
            <Icon name="search" size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالعنوان أو اسم الموقّع" aria-label="بحث في المستندات" />
          </label>
        </div>
        <div className={x.filters} role="group" aria-label="تصفية حسب الحالة">
          {(['all', 'sent', 'draft', 'done', 'void'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {k === 'all' ? 'الكل' : STATUS[k].label}
              <span className={s.num}>{k === 'all' ? docs.length : docs.filter((d) => d.status === k).length}</span>
            </button>
          ))}
        </div>
        {!shown.length ? (
          <Nothing title={docs.length ? 'لا نتائج مطابقة' : 'لا مستندات بعد'} hint={docs.length ? 'غيّر كلمة البحث أو التصفية.' : 'ابدأ بمستند جديد أو من قالب.'}>
            {docs.length ? (
              <button type="button" className={s.btn} onClick={() => (setQ(''), setFilter('all'))}>مسح البحث والتصفية</button>
            ) : (
              <button type="button" className={s.btnPrimary} onClick={onNew}>مستند جديد</button>
            )}
          </Nothing>
        ) : (
          <ul className={x.list}>
            {shown.map((d) => {
              const a = nextAction(d);
              return (
                <li key={d.id} className={x.row}>
                  <div className={x.rowHead}>
                    <h3>{d.title}</h3>
                    <StatusChip status={d.status} />
                    <small>{gDate(d.created)}</small>
                  </div>
                  <Chain doc={d} />
                  <div className={x.rowActions}>
                    <Link className={s.btn} to={href(a.page, d.id)} go={() => go(a.page, d.id)}>{a.label}</Link>
                    <button type="button" className={x.icon} aria-label={`حذف ${d.title}`} onClick={() => onDelete(d)}>
                      <Icon name="trash" size={17} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

interface EditorProps { doc: Doc; patch: (fn: (d: Doc) => Doc) => void; href: Href; go: Go; say: Say; onSaveTemplate: (d: Doc) => void }

function Prepare({ doc, patch, href, go, say, onSaveTemplate }: EditorProps) {
  const [signerId, setSignerId] = useState(doc.signers[0]?.id ?? '');
  const [tool, setTool] = useState<FieldType | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Field | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [sendError, setSendError] = useState('');
  const [drop, setDrop] = useState<Signer | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, run] = usePending();

  if (doc.status !== 'draft')
    return (
      <Nothing heading="h1" title="المستند لم يعد مسودة" hint="لا يمكن تغيير الحقول أو الموقّعين بعد الإرسال.">
        <Link className={s.btnPrimary} to={href(nextAction(doc).page, doc.id)} go={() => go(nextAction(doc).page, doc.id)}>{nextAction(doc).label}</Link>
      </Nothing>
    );

  const signer = doc.signers.find((p) => p.id === signerId) ?? doc.signers[0];
  const sel = doc.fields.find((f) => f.id === selected);

  const add = (type: FieldType, px: number, py: number) => {
    if (!signer) return say('أضف موقّعاً أولاً.', 'err');
    const f: Field = { id: uid(), type, signer: signer.id, ...place(type, px, py) };
    patch((d) => ({ ...d, fields: [...d.fields, f] }));
    setSelected(f.id);
    setTool(null);
    setSendError('');
  };
  const autoAdd = (type: FieldType) => {
    const index = doc.signers.findIndex((p) => p.id === signer?.id);
    const col = index % 2 ? 56 : 8;
    let y = 62 + Math.floor(index / 2) * 14;
    while (y < 87 && doc.fields.some((f) => Math.abs(f.y - y) < 8 && Math.abs(f.x - col) < 25)) y += 9;
    add(type, col, y);
  };
  const moveField = (id: string, px: number, py: number) =>
    patch((d) => ({ ...d, fields: d.fields.map((f) => (f.id === id ? { ...f, ...place(f.type, px, py) } : f)) }));
  const remove = (f: Field) => {
    patch((d) => ({ ...d, fields: d.fields.filter((o) => o.id !== f.id) }));
    setRemoved(f);
    setSelected(null);
  };
  const shift = (i: number, by: number) =>
    patch((d) => {
      const list = [...d.signers];
      [list[i], list[i + by]] = [list[i + by], list[i]];
      return { ...d, signers: list };
    });
  const addSigner = () => {
    if (name.trim().length < 3) return setError('اكتب اسم الموقّع.');
    if (!/^05\d{8}$/.test(phone)) return setError('رقم الجوال 10 أرقام ويبدأ بـ 05.');
    if (!editing && doc.signers.length >= 4) return setError('الحد في هذا العرض 4 موقّعين.');
    const p = { id: editing ?? uid(), name: name.trim(), phone };
    patch((d) => ({ ...d, signers: editing ? d.signers.map((o) => (o.id === editing ? p : o)) : [...d.signers, p] }));
    setEditing(null);
    setSignerId(p.id);
    setName('');
    setPhone('');
    setError('');
    setSendError('');
  };
  const dropSigner = (p: Signer) => {
    patch((d) => ({ ...d, signers: d.signers.filter((o) => o.id !== p.id), fields: d.fields.filter((f) => f.signer !== p.id) }));
    setDrop(null);
    setEditing(null);
    setSelected(null);
    setRemoved(null);
  };
  const send = () => {
    if (!doc.signers.length) return setSendError('أضف موقّعاً واحداً على الأقل.');
    const missing = doc.signers.filter((p) => !doc.fields.some((f) => f.signer === p.id && f.type === 'sign'));
    if (missing.length) return setSendError(`ضع حقل توقيع لكل من: ${missing.map((p) => p.name).join('، ')}.`);
    const bad = doc.signers.find((p) => !/^05\d{8}$/.test(p.phone));
    if (bad) return setSendError(`أكمل اسم ورقم جوال الموقّع «${bad.name}» بزر التعديل.`);
    run(() => {
      patch((d) => ({ ...d, status: 'sent', log: [...d.log, nowLog(`أرسل للتوقيع إلى ${d.signers.map((p) => p.name).join(' ثم ')}`)] }));
      say('أرسل المستند. الدور على الموقّع الأول.');
      go('sign', doc.id);
    });
  };

  return (
    <div className={x.work}>
      <header className={x.workHead}>
        <div>
          <h1>{doc.title}</h1>
          <p>اختر الموقّع ثم الحقل، وانقر مكانه على الصفحة. اسحب الحقل لتحريكه.</p>
        </div>
        <div className={s.row}>
          <button type="button" className={s.btn} disabled={!doc.fields.length} onClick={() => onSaveTemplate(doc)}>حفظ كقالب</button>
          <button type="button" className={s.btnPrimary} disabled={pending} onClick={send}>
            <Icon name="send" size={16} /> {pending ? 'جارٍ الإرسال' : 'إرسال للتوقيع'}
          </button>
        </div>
      </header>
      {sendError && <p className={x.error} role="alert">{sendError}</p>}

      <div className={x.columns}>
        <aside className={x.panel}>
          <h2>الموقّعون بالترتيب</h2>
          {!doc.signers.length && <p className={s.empty}>لا موقّعين بعد. أضف الأول أدناه.</p>}
          <ol className={x.signers}>
            {doc.signers.map((p, i) => (
              <li key={p.id} data-signer={i % 4}>
                <button type="button" className={x.signerPick} aria-pressed={signer?.id === p.id} onClick={() => setSignerId(p.id)}>
                  <span className={x.dot}>{i + 1}</span>
                  <span>
                    <b>{p.name}</b>
                    <small className={s.num}>{p.phone}</small>
                  </span>
                  {signer?.id === p.id && <Icon name="check" size={16} />}
                </button>
                <div className={x.signerTools}>
                  <button type="button" className={x.icon} aria-label={`تقديم ${p.name} في الترتيب`} disabled={i === 0} onClick={() => shift(i, -1)}>
                    <Icon name="chevD" size={16} className={x.up} />
                  </button>
                  <button type="button" className={x.icon} aria-label={`تأخير ${p.name} في الترتيب`} disabled={i === doc.signers.length - 1} onClick={() => shift(i, 1)}>
                    <Icon name="chevD" size={16} />
                  </button>
                  <button type="button" className={x.icon} aria-label={`تعديل ${p.name}`} onClick={() => (setEditing(p.id), setName(p.name), setPhone(/\d{10}/.test(p.phone) ? p.phone : ''), setError(''))}>
                    <Icon name="edit" size={16} />
                  </button>
                  <button type="button" className={x.icon} aria-label={`إزالة ${p.name}`} onClick={() => (doc.fields.some((f) => f.signer === p.id) ? setDrop(p) : dropSigner(p))}>
                    <Icon name="x" size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <form
            className={x.addSigner}
            noValidate
            onSubmit={(e) => (e.preventDefault(), addSigner())}
          >
            <label className={s.field}>
              <span>اسم الموقّع</span>
              <input className={s.input} value={name} onChange={(e) => (setName(e.target.value), setError(''))} />
            </label>
            <label className={s.field}>
              <span>الجوال</span>
              <input className={s.input} inputMode="numeric" dir="ltr" maxLength={10} placeholder="05XXXXXXXX" value={phone} onChange={(e) => (setPhone(e.target.value), setError(''))} />
            </label>
            {error && <p className={x.error} role="alert">{error}</p>}
            <button type="submit" className={s.btn}><Icon name={editing ? 'check' : 'plus'} size={16} /> {editing ? 'حفظ التعديل' : 'إضافة موقّع'}</button>
          </form>
        </aside>

        <div className={x.stage}>
          <div className={x.tools} role="group" aria-label="أنواع الحقول">
            {(Object.keys(FIELD) as FieldType[]).map((t) => (
              <button key={t} type="button" aria-pressed={tool === t} disabled={!signer} onClick={() => setTool(tool === t ? null : t)}>
                <Icon name={FIELD[t].icon} size={16} />
                {FIELD[t].label}
              </button>
            ))}
          </div>
          <div className={x.hint} aria-live="polite">
            {tool && signer ? (
              <>
                <span>انقر على الصفحة لوضع حقل {FIELD[tool].label} للموقّع {signer.name}.</span>
                <button type="button" className={s.btn} onClick={() => autoAdd(tool)}>ضعه تلقائياً</button>
              </>
            ) : removed ? (
              <>
                <span>حُذف حقل {FIELD[removed.type].label}.</span>
                <button type="button" className={s.btn} onClick={() => (patch((d) => ({ ...d, fields: [...d.fields, removed] })), setRemoved(null))}>تراجع</button>
              </>
            ) : (
              <span>{arCount(doc.fields.length, 'حقل واحد', 'حقلان', 'حقول', 'حقلاً')} على الصفحة.</span>
            )}
          </div>
          <Paper doc={doc} selected={selected} placing={!!tool} onPlace={(px, py) => (tool ? add(tool, px - FIELD[tool].w / 2, py - 3) : setSelected(null))} onMove={moveField} onPick={setSelected} />
          {sel && (
            <div className={x.nudge}>
              <label>
                <span>الحقل لـ</span>
                <select className={s.input} value={sel.signer} onChange={(e) => patch((d) => ({ ...d, fields: d.fields.map((f) => (f.id === sel.id ? { ...f, signer: e.target.value } : f)) }))}>
                  {doc.signers.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
                </select>
              </label>
              <div className={x.arrows} role="group" aria-label="تحريك الحقل">
                <button type="button" className={x.icon} aria-label="يميناً" onClick={() => moveField(sel.id, sel.x - 3, sel.y)}><Icon name="arrowR" size={16} /></button>
                <button type="button" className={x.icon} aria-label="أعلى" onClick={() => moveField(sel.id, sel.x, sel.y - 3)}><Icon name="chevD" size={16} className={x.up} /></button>
                <button type="button" className={x.icon} aria-label="أسفل" onClick={() => moveField(sel.id, sel.x, sel.y + 3)}><Icon name="chevD" size={16} /></button>
                <button type="button" className={x.icon} aria-label="يساراً" onClick={() => moveField(sel.id, sel.x + 3, sel.y)}><Icon name="arrowL" size={16} /></button>
              </div>
              <button type="button" className={s.btnDanger} onClick={() => remove(sel)}><Icon name="trash" size={16} /> حذف الحقل</button>
            </div>
          )}
        </div>
      </div>
      {drop && (
        <Dialog title="إزالة الموقّع" onClose={() => setDrop(null)}>
          <p>ستزال حقول {drop.name} من الصفحة أيضاً.</p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={() => dropSigner(drop)}>إزالة</button>
            <button type="button" className={s.btn} onClick={() => setDrop(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** Draw or type a signature. */
function SignatureDialog({ name, onClose, onSave }: { name: string; onClose: () => void; onSave: (m: Mark) => void }) {
  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [strokes, setStrokes] = useState<string[]>([]);
  const [text, setText] = useState(name);
  const [error, setError] = useState('');
  const drawing = useRef(false);

  const point = (e: ReactPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return `${clamp(Math.round(((e.clientX - r.left) / r.width) * 300), 0, 300)} ${clamp(Math.round(((e.clientY - r.top) / r.height) * 120), 0, 120)}`;
  };
  const save = () => {
    if (mode === 'type') return text.trim().length < 2 ? setError('اكتب اسمك ليظهر توقيعاً.') : onSave({ kind: 'type', v: text.trim() });
    const d = strokes.join(' ');
    if (d.split('L').length < 6) return setError('ارسم توقيعك داخل المربع، أو انتقل إلى الكتابة.');
    onSave({ kind: 'draw', v: d });
  };

  return (
    <Dialog title="أضف توقيعك" onClose={onClose}>
      <div className={s.stack}>
        <div className={s.segmented} role="group" aria-label="طريقة التوقيع">
          <button type="button" aria-pressed={mode === 'draw'} onClick={() => (setMode('draw'), setError(''))}>رسم</button>
          <button type="button" aria-pressed={mode === 'type'} onClick={() => (setMode('type'), setError(''))}>كتابة</button>
        </div>
        {mode === 'draw' ? (
          <>
            <svg
              className={x.pad}
              viewBox="0 0 300 120"
              role="img"
              aria-label="لوحة رسم التوقيع. يمكنك استعمال الكتابة بدلاً من الرسم."
              onPointerDown={(e) => {
                drawing.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                const p = point(e);
                setStrokes((l) => [...l, `M${p} L${p}`]);
                setError('');
              }}
              onPointerMove={(e) => {
                if (!drawing.current) return;
                const p = point(e);
                setStrokes((l) => [...l.slice(0, -1), `${l[l.length - 1]} L${p}`]);
              }}
              onPointerUp={() => (drawing.current = false)}
              onPointerCancel={() => (drawing.current = false)}
            >
              <line x1="24" y1="92" x2="276" y2="92" />
              <path d={strokes.join(' ')} />
            </svg>
            <div className={s.row}>
              <button type="button" className={s.btn} disabled={!strokes.length} onClick={() => setStrokes((l) => l.slice(0, -1))}>تراجع عن خط</button>
              <button type="button" className={s.btn} disabled={!strokes.length} onClick={() => setStrokes([])}>مسح اللوحة</button>
            </div>
          </>
        ) : (
          <>
            <label className={s.field}>
              <span>الاسم كما يظهر في التوقيع</span>
              <input className={s.input} value={text} maxLength={30} onChange={(e) => (setText(e.target.value), setError(''))} />
            </label>
            <div className={x.preview}>{text.trim() ? <span className={x.typed}>{text}</span> : <small>تظهر المعاينة هنا</small>}</div>
          </>
        )}
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={s.row}>
          <button type="button" className={s.btnPrimary} onClick={save}>اعتماد التوقيع</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </div>
    </Dialog>
  );
}

function Signing({ doc, patch, href, go, say }: EditorProps) {
  const [signing, setSigning] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [decline, setDecline] = useState(false);
  const [pending, run] = usePending();
  const turn = turnOf(doc);

  if (!turn) {
    const done = doc.status === 'done';
    return (
      <div className={x.work}>
        <header className={x.workHead}>
          <div>
            <h1>{done ? 'اكتمل التوقيع' : doc.status === 'void' ? 'رُفض المستند' : 'لم يرسل المستند بعد'}</h1>
            <p>{doc.title}</p>
          </div>
          <Link className={s.btnPrimary} to={href(doc.status === 'draft' ? 'prepare' : 'audit', doc.id)} go={() => go(doc.status === 'draft' ? 'prepare' : 'audit', doc.id)}>
            {doc.status === 'draft' ? 'تجهيز المستند' : 'سجل التدقيق'}
          </Link>
        </header>
        <Chain doc={doc} />
        <div className={x.solo}>
          {done && <span className={x.seal}>اكتمل</span>}
          <Paper doc={doc} />
        </div>
      </div>
    );
  }

  const mine = doc.fields.filter((f) => f.signer === turn.id);
  const left = mine.filter((f) => !f.value);
  const fill = (id: string, value: Mark | undefined) => {
    patch((d) => ({ ...d, fields: d.fields.map((f) => (f.id === id ? { ...f, value } : f)) }));
    setError('');
  };
  const pick = (id: string) => {
    const f = mine.find((o) => o.id === id);
    if (!f) return;
    if (f.type === 'sign') setSigning(id);
    else fill(id, { kind: 'text', v: f.type === 'name' ? turn.name : todayIso() });
  };
  const finish = () => {
    if (left.length) return setError(`بقي ${arCount(left.length, 'حقل واحد', 'حقلان', 'حقول', 'حقلاً')} دون تعبئة.`);
    if (!agree) return setError('أقرّ بأنك راجعت المستند قبل الإنهاء.');
    run(() => {
      const last = doc.signers.filter((p) => !p.signedAt).length === 1;
      patch((d) => ({
        ...d,
        status: last ? 'done' : 'sent',
        signers: d.signers.map((p) => (p.id === turn.id ? { ...p, signedAt: new Date().toISOString() } : p)),
        log: [...d.log, nowLog(last ? `وقّع ${turn.name} واكتمل المستند` : `وقّع ${turn.name}`)],
      }));
      setAgree(false);
      say(last ? 'اكتمل المستند بتوقيع الجميع.' : 'سُجّل توقيعك. انتقل الدور للموقّع التالي.');
    }, 800);
  };

  return (
    <div className={x.work}>
      <header className={x.workHead}>
        <div>
          <h1>{doc.title}</h1>
          <p>توقّع الآن بصفة {turn.name}. في العرض التجريبي تنتقل بين الموقّعين من الجهاز نفسه.</p>
        </div>
        <Link className={s.btn} to={href('audit', doc.id)} go={() => go('audit', doc.id)}>سجل التدقيق</Link>
      </header>
      <Chain doc={doc} />
      <div className={x.signGrid}>
        <div className={x.stage}>
          <Paper doc={doc} active={turn.id} onPick={pick} />
        </div>
        <aside className={x.panel}>
          <h2>حقولك</h2>
          <ul className={x.todo}>
            {mine.map((f) => (
              <li key={f.id} className={f.value ? x.todoDone : ''}>
                <Icon name={f.value ? 'check' : FIELD[f.type].icon} size={18} />
                <span>{FIELD[f.type].label}<small>{f.value ? 'معبأ' : 'مطلوب'}</small></span>
                <button type="button" className={s.btn} disabled={pending} onClick={() => (f.value ? fill(f.id, undefined) : pick(f.id))}>
                  {f.value ? 'مسح' : f.type === 'sign' ? 'وقّع' : 'املأ'}
                </button>
              </li>
            ))}
          </ul>
          <label className={x.agree}>
            <input type="checkbox" checked={agree} onChange={(e) => (setAgree(e.target.checked), setError(''))} />
            <span>راجعت المستند، وأعلم أنه عرض تجريبي دون أثر قانوني.</span>
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <button type="button" className={s.btnPrimary} disabled={pending} onClick={finish}>{pending ? 'جارٍ التسجيل' : 'إنهاء توقيعي'}</button>
          <button type="button" className={s.btnDanger} disabled={pending} onClick={() => setDecline(true)}>رفض التوقيع</button>
        </aside>
      </div>
      {signing && <SignatureDialog name={turn.name} onClose={() => setSigning(null)} onSave={(m) => (fill(signing, m), setSigning(null))} />}
      {decline && (
        <Dialog title="رفض التوقيع" onClose={() => setDecline(false)}>
          <p>سيتوقف المستند عند هذه المرحلة ولن يستطيع من بعدك التوقيع.</p>
          <div className={s.row}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                patch((d) => ({ ...d, status: 'void', log: [...d.log, nowLog(`رفض ${turn.name} التوقيع`)] }));
                setDecline(false);
                say('سُجّل الرفض.');
              }}
            >
              تأكيد الرفض
            </button>
            <button type="button" className={s.btn} onClick={() => setDecline(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Audit({ docs, doc, href, go, say }: { docs: Doc[]; doc?: Doc; href: Href; go: Go; say: Say }) {
  const rows = (doc ? [doc] : docs).flatMap((d) => d.log.map((l) => ({ ...l, doc: d }))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const copy = () => {
    const text = rows.map((r) => `${stamp(r.at)} | ${r.doc.title} | ${r.text}`).join('\n');
    if (!navigator.clipboard) return say('النسخ غير متاح في هذا المتصفح.', 'err');
    navigator.clipboard.writeText(text).then(() => say('نُسخ السجل.'), () => say('تعذر النسخ. اسمح للمتصفح ثم أعد المحاولة.', 'err'));
  };
  return (
    <div className={x.work}>
      <header className={x.workHead}>
        <div>
          <h1>{doc ? `سجل «${doc.title}»` : 'سجل التدقيق'}</h1>
          <p>كل إنشاء وإرسال وتوقيع، من الأحدث إلى الأقدم.</p>
        </div>
        <button type="button" className={s.btn} disabled={!rows.length} onClick={copy}><Icon name="copy" size={16} /> نسخ السجل</button>
      </header>
      <label className={`${s.field} ${x.docSelect}`}>
        <span>المستند</span>
        <select className={s.input} value={doc?.id ?? ''} onChange={(e) => go('audit', e.target.value || undefined)}>
          <option value="">كل المستندات</option>
          {docs.map((d) => (<option key={d.id} value={d.id}>{d.title}</option>))}
        </select>
      </label>
      {doc && <Chain doc={doc} />}
      {!rows.length ? (
        <Nothing title="السجل فارغ" hint="تظهر الأحداث هنا عند إنشاء مستند." />
      ) : (
        <ol className={x.timeline}>
          {rows.map((r) => (
            <li key={`${r.doc.id}-${r.id}`}>
              <time dateTime={r.at}>{stamp(r.at)}</time>
              <p>{r.text}</p>
              {!doc && <Link to={href('audit', r.doc.id)} go={() => go('audit', r.doc.id)}>{r.doc.title}</Link>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Templates({ templates, onUse, onDelete }: { templates: Template[]; onUse: (id: string) => void; onDelete: (t: Template) => void }) {
  return (
    <div className={x.work}>
      <header className={x.workHead}>
        <div>
          <h1>القوالب</h1>
          <p>حقول جاهزة في أماكنها. تضيف أسماء الموقّعين فقط.</p>
        </div>
      </header>
      {!templates.length ? (
        <Nothing title="لا قوالب محفوظة" hint="جهّز مستنداً ثم اضغط «حفظ كقالب»." />
      ) : (
        <ul className={x.templates}>
          {templates.map((t) => (
            <li key={t.id}>
              <div className={x.thumb} aria-hidden="true">
                <Paper
                  doc={{
                    id: t.id, title: t.title, body: t.body, created: todayIso(), status: 'draft', log: [],
                    signers: t.roles.map((r, i) => ({ id: String(i), name: r, phone: '' })),
                    fields: t.fields.map((f, i) => ({ id: String(i), type: f.type, signer: String(f.role), x: f.x, y: f.y })),
                  }}
                />
              </div>
              <h2>{t.title}</h2>
              <p>{t.roles.join(' ثم ')}</p>
              <div className={s.row}>
                <button type="button" className={s.btnPrimary} onClick={() => onUse(t.id)}>استخدام القالب</button>
                <button type="button" className={x.icon} aria-label={`حذف قالب ${t.title}`} onClick={() => onDelete(t)}><Icon name="trash" size={17} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const TITLES: Record<Page, string> = { documents: 'المستندات', prepare: 'تجهيز المستند', sign: 'التوقيع', audit: 'سجل التدقيق', templates: 'القوالب' };

export default function Tawqi() {
  const { page, param, go, href } = useRoute('tawqi', PAGES, PAGES[0]);
  const [docs, setDocs] = usePersisted<Doc[]>('tawqi:docs', seedDocs);
  const [templates, setTemplates] = usePersisted<Template[]>('tawqi:templates', seedTemplates);
  const [toast, say] = useToast();
  const [creating, setCreating] = useState<string | null>(null);
  const [doomed, setDoomed] = useState<{ kind: 'doc' | 'tpl'; id: string; title: string } | null>(null);
  useTitle(`${TITLES[page]} — توقيع`);

  const current = docs.find((d) => d.id === param);
  const patch = (fn: (d: Doc) => Doc) => setDocs((list) => list.map((d) => (d.id === param ? fn(d) : d)));

  const create = (title: string, tplId: string) => {
    const t = templates.find((o) => o.id === tplId);
    const id = `doc-${Math.max(1040, ...docs.map((d) => Number(d.id.slice(4)) || 0)) + 1}`;
    const signers = (t?.roles ?? []).map((r) => ({ id: uid(), name: r, phone: '05XXXXXXXX' }));
    const doc: Doc = {
      id, title, body: t?.body ?? 'blank', created: todayIso(), status: 'draft', signers,
      fields: (t?.fields ?? []).map((f) => ({ id: uid(), type: f.type, signer: signers[f.role].id, x: f.x, y: f.y })),
      log: [nowLog(t ? `أنشئ المستند من قالب ${t.title}` : 'أنشئ المستند من صفحة فارغة')],
    };
    setDocs((list) => [doc, ...list]);
    setCreating(null);
    say(t ? 'أنشئ المستند. عدّل الأدوار بأسماء الموقّعين وأرقامهم.' : 'أنشئ المستند. أضف الموقّعين والحقول.');
    go('prepare', id);
  };
  const saveTemplate = (d: Doc) => {
    if (templates.some((t) => t.title === d.title)) return say('يوجد قالب بهذا العنوان.', 'err');
    const t: Template = {
      id: `tpl-${uid()}`, title: d.title, body: d.body,
      roles: d.signers.map((_, i) => `الموقّع ${i + 1}`),
      fields: d.fields.map((f) => ({ type: f.type, role: Math.max(0, d.signers.findIndex((p) => p.id === f.signer)), x: f.x, y: f.y })),
    };
    setTemplates((list) => [...list, t]);
    say('حُفظ القالب.');
  };
  const confirmDelete = () => {
    if (!doomed) return;
    if (doomed.kind === 'doc') setDocs((l) => l.filter((d) => d.id !== doomed.id));
    else setTemplates((l) => l.filter((t) => t.id !== doomed.id));
    setDoomed(null);
    say('تم الحذف.');
  };

  const nav: { id: Page; label: string; icon: IconName }[] = [
    { id: 'documents', label: 'المستندات', icon: 'doc' },
    { id: 'templates', label: 'القوالب', icon: 'layers' },
    { id: 'audit', label: 'السجل', icon: 'clock' },
  ];
  const editor = current && { doc: current, patch, href, go, say, onSaveTemplate: saveTemplate };
  const missing = (page === 'prepare' || page === 'sign' || (page === 'audit' && !!param)) && !current;

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link className={x.brand} to={href('documents')} go={() => go('documents')}>
          <svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true">
            <path d="M3 17c6-1 11-14 8-14S9 19 14 19s6-9 9-9 0 8 4 8 6-4 10-5" />
          </svg>
          توقيع
        </Link>
        <nav aria-label="أقسام التطبيق">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <Icon name={n.icon} size={17} />
              {n.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className={x.main} key={`${page}-${param}`}>
        {missing ? (
          <Nothing heading="h1" title="المستند غير موجود" hint="ربما حُذف، أو أن الرابط غير صحيح.">
            <Link className={s.btnPrimary} to={href('documents')} go={() => go('documents')}>العودة إلى المستندات</Link>
          </Nothing>
        ) : page === 'documents' ? (
          <Documents docs={docs} href={href} go={go} onNew={() => setCreating('')} onDelete={(d) => setDoomed({ kind: 'doc', id: d.id, title: d.title })} />
        ) : page === 'prepare' && editor ? (
          <Prepare {...editor} />
        ) : page === 'sign' && editor ? (
          <Signing {...editor} />
        ) : page === 'audit' ? (
          <Audit docs={docs} doc={current} href={href} go={go} say={say} />
        ) : (
          <Templates templates={templates} onUse={setCreating} onDelete={(t) => setDoomed({ kind: 'tpl', id: t.id, title: t.title })} />
        )}
      </main>
      <footer className={x.foot}>عرض تجريبي ببيانات خيالية. التوقيعات هنا بلا أي صفة قانونية.</footer>

      {creating !== null && <NewDoc templates={templates} initial={creating} onClose={() => setCreating(null)} onCreate={create} />}
      {doomed && (
        <Dialog title={doomed.kind === 'doc' ? 'حذف المستند' : 'حذف القالب'} onClose={() => setDoomed(null)}>
          <p>سيحذف «{doomed.title}» نهائياً من هذا العرض.</p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={confirmDelete}>حذف</button>
            <button type="button" className={s.btn} onClick={() => setDoomed(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
