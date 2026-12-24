import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/700.css';
import x from './tawqi.module.css';
import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast, daysBetween, useStartBlank } from '../kit';
import { Dialog, Link, Toast } from '../ui';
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
interface Doc { id: string; title: string; body: BodyKey; no: string; text: string; sentAt?: string; sample?: boolean; created: string; status: Status; signers: Signer[]; fields: Field[]; log: LogItem[] }
interface Template { id: string; title: string; body: BodyKey; text: string; roles: string[]; fields: { type: FieldType; role: number; x: number; y: number }[] }

const FIELD: Record<FieldType, { label: string; icon: IconName; w: number }> = {
  sign: { label: 'توقيع', icon: 'edit', w: 34 },
  name: { label: 'الاسم', icon: 'user', w: 34 },
  date: { label: 'التاريخ', icon: 'calendar', w: 26 },
};
const STATUS: Record<Status, { label: string }> = {
  draft: { label: 'مسودة' },
  sent: { label: 'بانتظار التوقيع' },
  done: { label: 'مكتمل' },
  void: { label: 'مرفوض' },
};
const GROUPS: { title: string; has: Status[] }[] = [
  { title: 'بانتظار التوقيع', has: ['sent'] },
  { title: 'مسودات', has: ['draft'] },
  { title: 'منتهية', has: ['done', 'void'] },
];
const BODIES: Record<BodyKey, { prefix: string; text: string }> = {
  lease: {
    prefix: 'ع',
    text: [
      'عقد إيجار',
      'يؤجر الطرف الأول للطرف الثاني العين الموصوفة: ……',
      'قيمة الإيجار …… ر.س سنوياً، وعدد الدفعات ……',
      'مدة العقد سنة ميلادية تبدأ من تاريخ ……',
      'يعيد المستأجر العين بحالتها عند انتهاء المدة.',
    ].join('\n'),
  },
  service: {
    prefix: 'خ',
    text: [
      'اتفاقية تقديم خدمة',
      'يقدم الطرف الثاني للطرف الأول خدمة: …… خلال …… يوماً من التوقيع.',
      'القيمة …… ر.س، تضاف إليها ضريبة القيمة المضافة 15%.',
      'ما يزيد على نطاق العمل يتفق عليه الطرفان كتابياً.',
    ].join('\n'),
  },
  handover: {
    prefix: 'م',
    text: [
      'محضر استلام عهدة',
      'استلم الموقّع أدناه: …… ورقمه التسلسلي ……',
      'تبقى العهدة لدى المستلم حتى إعادتها.',
      'يبلّغ المستلم عن العطل أو الفقد خلال يومي عمل.',
    ].join('\n'),
  },
  blank: { prefix: 'و', text: 'مستند للتوقيع\nاطلع الموقّعون أدناه على محتوى هذا المستند.' },
};

/** First line is the heading, every following line is one clause. */
const parseText = (text: string) => {
  const [heading = 'مستند', ...clauses] = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return { heading, clauses };
};
const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
const nextNo = (docs: Doc[], body: BodyKey) =>
  `${BODIES[body].prefix}-${String(Math.max(418, ...docs.map((d) => Number(d.no.split('-')[1]) || 0)) + 1).padStart(4, '0')}`;
const nextId = (docs: Doc[]) => `doc-${Math.max(1041, ...docs.map((d) => Number(d.id.slice(4)) || 0)) + 1}`;
const daysAgo = (iso: string) => daysBetween(iso.slice(0, 10), todayIso());
const lateDays = (d: Doc) => (d.status === 'sent' && d.sentAt && daysAgo(d.sentAt) >= 14 ? daysAgo(d.sentAt) : 0);

const at = (days: number, time: string) => `${addDays(todayIso(), days)}T${time}:00`;
const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${gDate(iso.length > 19 ? d.toLocaleDateString('en-CA') : iso.slice(0, 10))}، ${timeLabel(d.getHours() * 60 + d.getMinutes())}`;
};
const nowLog = (text: string): LogItem => ({ id: uid(), at: new Date().toISOString(), text });
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const place = (type: FieldType, px: number, py: number) => ({ x: clamp(Math.round(px), 2, 98 - FIELD[type].w), y: clamp(Math.round(py), 3, 87) });
const turnOf = (d: Doc) => (d.status === 'sent' ? d.signers.find((p) => !p.signedAt) : undefined);

const signed = (name: string, x0: number, y: number, signer: string, day: number): Field[] => [
  { id: `s-${signer}`, type: 'sign', signer, x: x0, y, value: { kind: 'type', v: name } },
  { id: `d-${signer}`, type: 'date', signer, x: x0 + 2, y: y + 11, value: { kind: 'text', v: addDays(todayIso(), day) } },
];
const open = (signer: string, x0: number, y: number): Field => ({ id: `s-${signer}`, type: 'sign', signer, x: x0, y });
const lines = (...l: string[]) => l.join('\n');

const OWNER = 'عبدالرحمن بن صالح آل مقرن';
const RUKN = 'مؤسسة ركن البناء (هند السبيعي)';

const seedDocs = (): Doc[] =>
  ([
    {
      id: 'doc-1041', no: 'ع-0418', title: 'إيجار مكتب 204، حي الندى', body: 'lease', created: addDays(todayIso(), -6), sentAt: at(-6, '09:14'), status: 'sent',
      text: lines(
        'عقد إيجار مكتب',
        'يؤجر الطرف الأول للطرف الثاني المكتب 204 في حي الندى بالرياض لمدة سنة.',
        'الإيجار 46,750.00 ر.س سنوياً على 4 دفعات، كل دفعة 11,687.50 ر.س، وتأمين 2,500.00 ر.س.',
        'يعيد المستأجر المكتب بحالته عند انتهاء المدة.',
      ),
      signers: [
        { id: 'a', name: OWNER, phone: '0551234807', signedAt: at(-6, '10:20') },
        { id: 'b', name: RUKN, phone: '0509876132' },
        { id: 'c', name: 'Joseph Mathew', phone: '0582216394' },
      ],
      fields: [...signed(OWNER, 6, 66, 'a', -6), open('b', 60, 66), open('c', 35, 80)],
      log: [
        { id: 'l1', at: at(-6, '09:05'), text: 'أنشئ المستند من قالب إيجار مكتب' },
        { id: 'l2', at: at(-6, '09:14'), text: `بدأ التوقيع: ${OWNER} ثم ${RUKN} ثم Joseph Mathew` },
        { id: 'l3', at: at(-6, '10:20'), text: `وقّع ${OWNER}` },
      ],
    },
    {
      id: 'doc-1040', no: 'خ-0415', title: 'تصميم هوية وعبوات متجر سدرة للعسل والتمور الفاخرة (الدفعة الثانية)', body: 'service', created: addDays(todayIso(), -1), status: 'draft',
      text: lines(
        'اتفاقية تصميم هوية وعبوات',
        'يسلّم الطرف الثاني تصاميم العبوات خلال 30 يوماً من التوقيع.',
        'الدفعة الثانية 12,850.00 ر.س + ضريبة 15% 1,927.50 = 14,777.50 ر.س.',
        'تشمل القيمة جولتي تعديل، وما زاد يتفق عليه كتابياً.',
      ),
      signers: [{ id: 'a', name: 'ريم الشهري', phone: '0563304418' }, { id: 'b', name: 'فهد الدوسري', phone: '' }],
      fields: [open('a', 6, 70)],
      log: [{ id: 'l1', at: at(-1, '16:40'), text: 'أنشئ المستند من قالب تقديم خدمة' }],
    },
    {
      id: 'doc-1037', no: 'م-0397', title: 'عهدة لابتوب وشاشة: ياسر الزهراني', body: 'handover', created: addDays(todayIso(), -9), status: 'done',
      text: lines(
        'محضر استلام عهدة',
        'استلم ياسر الزهراني لابتوب HP EliteBook 840 G9، الرقم التسلسلي SN 5CG3418KLM، رقم الأصل IT-0231.',
        'واستلم شاشة 27 بوصة وشاحناً وكيبل عرض، بحالة سليمة.',
        'تبقى العهدة لدى المستلم حتى إعادتها إلى قسم التقنية.',
      ),
      signers: [{ id: 'a', name: 'ياسر الزهراني', phone: '0544458021', signedAt: at(-8, '13:45') }],
      fields: signed('ياسر الزهراني', 8, 70, 'a', -8),
      log: [
        { id: 'l1', at: at(-9, '11:00'), text: 'أنشئ المستند من قالب محضر استلام عهدة' },
        { id: 'l2', at: at(-9, '11:06'), text: 'بدأ التوقيع: ياسر الزهراني' },
        { id: 'l3', at: at(-8, '13:45'), text: 'وقّع ياسر الزهراني واكتمل المستند' },
      ],
    },
    {
      id: 'doc-1036', no: 'ع-0391', title: 'إيجار مستودع 7، حي السلي', body: 'lease', created: addDays(todayIso(), -16), sentAt: at(-16, '12:30'), status: 'sent',
      text: lines(
        'عقد إيجار مستودع',
        'يؤجر الطرف الأول للطرف الثاني المستودع 7 في حي السلي بالرياض لمدة سنة.',
        'الإيجار 38,000.00 ر.س سنوياً على دفعتين.',
        'رسوم الكهرباء على المستأجر.',
      ),
      signers: [{ id: 'a', name: RUKN, phone: '0509876132' }, { id: 'b', name: OWNER, phone: '0551234807' }],
      fields: [open('a', 6, 70), open('b', 58, 70)],
      log: [
        { id: 'l1', at: at(-16, '12:18'), text: 'أنشئ المستند من قالب إيجار مكتب' },
        { id: 'l2', at: at(-16, '12:30'), text: `بدأ التوقيع: ${RUKN} ثم ${OWNER}` },
      ],
    },
    {
      id: 'doc-1035', no: 'خ-0384', title: 'عرض سعر تصوير 60 منتجاً', body: 'service', created: addDays(todayIso(), -23), sentAt: at(-23, '10:00'), status: 'void',
      text: lines(
        'عرض سعر تصوير منتجات',
        'تصوير 60 منتجاً على خلفية بيضاء، والتسليم خلال 10 أيام.',
        'القيمة 4,200.00 ر.س + ضريبة 15% 630.00 = 4,830.00 ر.س.',
      ),
      signers: [{ id: 'a', name: 'منيرة العنزي', phone: '0537712950' }],
      fields: [open('a', 8, 70)],
      log: [
        { id: 'l1', at: at(-23, '09:50'), text: 'أنشئ المستند من قالب تقديم خدمة' },
        { id: 'l2', at: at(-23, '10:00'), text: 'بدأ التوقيع: منيرة العنزي' },
        { id: 'l3', at: at(-22, '14:05'), text: 'رفضت منيرة العنزي التوقيع: السعر أعلى من الميزانية المعتمدة' },
      ],
    },
    {
      id: 'doc-1033', no: 'خ-0362', title: 'عقد صيانة مكيفات المكتب', body: 'service', created: addDays(todayIso(), -41), sentAt: at(-41, '08:45'), status: 'done',
      text: lines(
        'عقد صيانة دورية',
        'صيانة 9 وحدات تكييف، 4 زيارات في السنة.',
        'القيمة 3,600.00 ر.س + ضريبة 15% 540.00 = 4,140.00 ر.س.',
      ),
      signers: [{ id: 'a', name: 'Joseph Mathew', phone: '0582216394', signedAt: at(-40, '09:30') }],
      fields: signed('Joseph Mathew', 8, 70, 'a', -40),
      log: [
        { id: 'l1', at: at(-41, '08:40'), text: 'أنشئ المستند من قالب تقديم خدمة' },
        { id: 'l2', at: at(-41, '08:45'), text: 'بدأ التوقيع: Joseph Mathew' },
        { id: 'l3', at: at(-40, '09:30'), text: 'وقّع Joseph Mathew واكتمل المستند' },
      ],
    },
    {
      id: 'doc-1028', no: 'و-0349', title: 'إقرار سرية معلومات', body: 'blank', created: addDays(todayIso(), -30), status: 'draft',
      text: lines('إقرار سرية معلومات', 'يلتزم الموقّع بعدم إفشاء ما يطلع عليه من بيانات العملاء والأسعار.'),
      signers: [], fields: [],
      log: [{ id: 'l1', at: at(-30, '15:22'), text: 'أنشئ المستند من صفحة فارغة' }],
    },
    {
      id: 'doc-1019', no: 'خ-0327', title: 'توريد قهوة وضيافة للمكتب', body: 'service', created: addDays(todayIso(), -47), sentAt: at(-47, '11:32'), status: 'done',
      text: lines('اتفاقية توريد ضيافة', 'يورّد الطرف الثاني مستلزمات الضيافة شهرياً لمدة 6 أشهر.', 'القيمة 11,380.00 ر.س + ضريبة 15% 1,707.00 = 13,087.00 ر.س.'),
      signers: [{ id: 'a', name: 'تركي بن فيصل المطيري', phone: '0556091273', signedAt: at(-45, '18:07') }],
      fields: signed('تركي بن فيصل المطيري', 8, 70, 'a', -45),
      log: [
        { id: 'l1', at: at(-47, '11:25'), text: 'أنشئ المستند من قالب تقديم خدمة' },
        { id: 'l2', at: at(-47, '11:32'), text: 'بدأ التوقيع: تركي بن فيصل المطيري' },
        { id: 'l3', at: at(-45, '18:07'), text: 'وقّع تركي بن فيصل المطيري واكتمل المستند' },
      ],
    },
    {
      id: 'doc-1012', no: 'م-0311', title: 'عهدة جوال العمل ومفاتيح المستودع', body: 'handover', created: addDays(todayIso(), -49), sentAt: at(-49, '08:11'), status: 'done',
      text: lines('محضر استلام عهدة', 'استلمت أمل القحطاني جوال العمل ونسختين من مفاتيح المستودع 7.', 'تبقى العهدة لدى المستلمة حتى إعادتها.'),
      signers: [{ id: 'a', name: 'أمل القحطاني', phone: '0591147362', signedAt: at(-49, '09:48') }],
      fields: signed('أمل القحطاني', 8, 70, 'a', -49),
      log: [
        { id: 'l1', at: at(-49, '08:03'), text: 'أنشئ المستند من قالب محضر استلام عهدة' },
        { id: 'l2', at: at(-49, '08:11'), text: 'بدأ التوقيع: أمل القحطاني' },
        { id: 'l3', at: at(-49, '09:48'), text: 'وقّعت أمل القحطاني واكتمل المستند' },
      ],
    },
  ] as Doc[]).map((d) => ({ ...d, sample: true }));

const seedTemplates: Template[] = [
  {
    id: 'tpl-lease', title: 'إيجار مكتب', body: 'lease', text: BODIES.lease.text, roles: ['المؤجر', 'المستأجر'],
    fields: [{ type: 'sign', role: 0, x: 6, y: 70 }, { type: 'date', role: 0, x: 8, y: 81 }, { type: 'sign', role: 1, x: 58, y: 70 }, { type: 'date', role: 1, x: 60, y: 81 }],
  },
  {
    id: 'tpl-handover', title: 'محضر استلام عهدة', body: 'handover', text: BODIES.handover.text, roles: ['المستلم'],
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
  const body = parseText(doc.text);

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
      className={`${x.paper} ${placing ? x.placing : ''} ${doc.text.length > 380 ? x.dense : ''}`}
      onClick={(e) => {
        if (!onPlace || (e.target as HTMLElement).closest('[data-field]')) return;
        const p = point(e.clientX, e.clientY);
        onPlace(p.px, p.py);
      }}
    >
      <div className={x.paperText}>
        <p className={x.paperMeta}>{doc.id.startsWith('tpl-') ? 'قالب' : `مستند رقم ${doc.no}، ${gDate(doc.created)}`}</p>
        <h2>{body.heading}</h2>
        <ol>
          {body.clauses.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ol>
      </div>
      <p className={x.paperFoot}>التوقيع هنا غير موثّق قانونياً</p>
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

const shortDay = (iso: string) => gDate(new Date(iso).toLocaleDateString('en-CA'));

/** One signature line per signer, in signing order, as on a printed contract. */
function SignLines({ doc }: { doc: Doc }) {
  const turn = turnOf(doc);
  const refused = doc.status === 'void' ? doc.signers.find((p) => !p.signedAt)?.id : undefined;
  if (!doc.signers.length) return <p className={x.noSigners}>لم يُضف موقّعون</p>;
  return (
    <ol className={x.sigs} aria-label="ترتيب التوقيع">
      {doc.signers.map((p, i) => {
        const state = p.signedAt ? 'signed' : p.id === refused ? 'refused' : turn?.id === p.id ? 'turn' : 'waiting';
        const above = state !== 'waiting';
        return (
          <li key={p.id} className={x[state]}>
            <span className={x.sigName} title={above ? p.name : undefined}>{above ? p.name : ''}</span>
            <span className={x.sigMeta}>
              <span className={x.num}>{i + 1}</span>
              {p.signedAt ? `وقّع ${shortDay(p.signedAt)}` : state === 'turn' ? 'دوره الآن' : state === 'refused' ? 'رفض' : <span className={x.sigWaiting} title={p.name}>{p.name}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function StatusChip({ status }: { status: Status }) {
  return <span className={`${x.status} ${x[status]}`}>{STATUS[status].label}</span>;
}

function Nothing({ title, hint, children, heading: H = 'strong' }: { title: string; hint: string; children?: ReactNode; heading?: 'h1' | 'strong' }) {
  return (
    <div className={x.nothing}>
      <H>{title}</H>
      <p>{hint}</p>
      {children}
    </div>
  );
}

const nextAction = (d: Doc): { page: Page; label: string } =>
  d.status === 'draft' ? { page: 'prepare', label: 'جهّز' } : d.status === 'sent' ? { page: 'sign', label: 'وقّع' } : d.status === 'done' ? { page: 'sign', label: 'اطبع' } : { page: 'audit', label: 'السجل' };

function NewDoc({ templates, initial, onClose, onCreate }: { templates: Template[]; initial: string; onClose: () => void; onCreate: (title: string, tpl: string, text: string) => void }) {
  const [title, setTitle] = useState(() => templates.find((t) => t.id === initial)?.title ?? '');
  const [tpl, setTpl] = useState(initial);
  const textOf = (id: string) => templates.find((t) => t.id === id)?.text ?? BODIES.blank.text;
  const [text, setText] = useState(() => textOf(initial));
  const pickTemplate = (id: string) => {
    const titleOf = (v: string) => templates.find((t) => t.id === v)?.title ?? '';
    if (title === titleOf(tpl)) setTitle(titleOf(id));
    if (text === textOf(tpl)) setText(textOf(id));
    setTpl(id);
  };
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  return (
    <Dialog title="مستند جديد" onClose={onClose}>
      <form
        className={x.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim().length < 3) return setError('اكتب عنواناً من 3 أحرف على الأقل.');
          if (!text.trim()) return setError('اكتب نص المستند.');
          run(() => onCreate(title.trim(), tpl, text.trim()), 500);
        }}
      >
        <label className={x.formRow}>
          <span>عنوان المستند</span>
          <input className={x.input} value={title} maxLength={90} aria-invalid={!!error} onChange={(e) => (setTitle(e.target.value), setError(''))} placeholder="مثال: إيجار مستودع السلي" />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <label className={x.formRow}>
          <span>البداية من</span>
          <select className={x.input} value={tpl} onChange={(e) => pickTemplate(e.target.value)}>
            <option value="">صفحة فارغة</option>
            {templates.map((t) => (<option key={t.id} value={t.id}>{t.title}</option>))}
          </select>
        </label>
        <label className={x.formRow}>
          <span>نص المستند</span>
          <textarea className={`${x.input} ${x.textInput}`} rows={7} maxLength={900} value={text} onChange={(e) => (setText(e.target.value), setError(''))} />
          <small className={x.textNote}>السطر الأول عنوان، وكل سطر بعده بند.</small>
        </label>
        <div className={x.actions}>
          <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الإنشاء' : 'أنشئ'}</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function Documents({ docs, href, go, onNew, onDelete, onCopy }: { docs: Doc[]; href: Href; go: Go; onNew: () => void; onDelete: (d: Doc) => void; onCopy: (d: Doc) => void }) {
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [q, setQ] = useState('');
  const shown = docs.filter((d) => (filter === 'all' || d.status === filter) && latin(`${d.no} ${d.title} ${d.signers.map((p) => `${p.name} ${p.phone}`).join(' ')}`).toLowerCase().includes(latin(q.trim()).toLowerCase()));
  const late = docs.filter((d) => lateDays(d)).length;
  const row = (d: Doc) => {
    const a = nextAction(d);
    return (
      <li key={d.id} className={x.row}>
        <div className={x.rowHead}>
          <h3>{d.title}</h3>
          <p>
            <span className={x.num}>{d.no}</span>
            <span>{gDate(d.created)}</span>
            {(d.status === 'done' || d.status === 'void') && <StatusChip status={d.status} />}
            {lateDays(d) > 0 && <span className={x.late}>متأخر {arCount(lateDays(d), 'يوماً', 'يومين', 'أيام', 'يوماً')}</span>}
          </p>
        </div>
        <SignLines doc={d} />
        <div className={x.rowActions}>
          <Link className={x.action} to={href(a.page, d.id)} go={() => go(a.page, d.id)}>{a.label}</Link>
          {d.status === 'void' && <button type="button" className={x.textLink} onClick={() => onCopy(d)}>نسخ كمسودة</button>}
          <button type="button" className={x.trash} aria-label={`حذف ${d.title}`} onClick={() => onDelete(d)}>
            <Icon name="trash" size={17} />
          </button>
        </div>
      </li>
    );
  };
  return (
    <div className={x.work}>
      <header className={x.workHead}>
        <h1>المستندات</h1>
        <button type="button" className={x.primary} onClick={onNew}>
          <Icon name="plus" size={16} /> مستند جديد
        </button>
      </header>
      <label className={x.search}>
        <Icon name="search" size={16} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="الرقم أو العنوان أو الموقّع أو الجوال" aria-label="بحث في المستندات" />
      </label>
      <div className={x.filters} role="group" aria-label="تصفية حسب الحالة">
        {(['all', 'sent', 'draft', 'done', 'void'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {k === 'all' ? 'الكل' : STATUS[k].label}
            <span className={x.num}>{k === 'all' ? docs.length : docs.filter((d) => d.status === k).length}</span>
          </button>
        ))}
      </div>
      {!shown.length ? (
        <Nothing title={docs.length ? 'لا نتائج مطابقة' : 'لا مستندات. أنشئ أول مستند'} hint={docs.length ? 'غيّر كلمة البحث أو التصفية.' : 'القوالب المحفوظة باقية.'}>
          {docs.length ? (
            <button type="button" className={x.btn} onClick={() => (setQ(''), setFilter('all'))}>مسح البحث والتصفية</button>
          ) : (
            <button type="button" className={x.primary} onClick={onNew}>مستند جديد</button>
          )}
        </Nothing>
      ) : (
        GROUPS.map((g) => {
          const items = shown.filter((d) => g.has.includes(d.status));
          if (!items.length) return null;
          return (
            <section key={g.title} className={x.group}>
              <h2>
                {g.title}
                {g.has[0] === 'sent' && late > 0 && <span className={x.late}>المتأخر: <span className={x.num}>{late}</span></span>}
              </h2>
              <ul className={x.list}>{items.map(row)}</ul>
            </section>
          );
        })
      )}
    </div>
  );
}

interface EditorProps { doc: Doc; patch: (fn: (d: Doc) => Doc) => void; href: Href; go: Go; say: Say; onSaveTemplate: (d: Doc) => void; onCopy: (d: Doc) => void }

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
  const [textDraft, setTextDraft] = useState<string | null>(null);

  if (doc.status !== 'draft')
    return (
      <Nothing heading="h1" title="المستند لم يعد مسودة" hint={doc.status === 'sent' ? 'اسحبه من صفحة التوقيع لتعديل الحقول أو الموقّعين.' : doc.status === 'void' ? 'انسخه كمسودة من صفحة المستندات لتعديله.' : 'المستند المكتمل لا يُعدّل.'}>
        <Link className={x.primary} to={href(nextAction(doc).page, doc.id)} go={() => go(nextAction(doc).page, doc.id)}>{nextAction(doc).label}</Link>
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
    if (bad) return setSendError(`أضف جوال «${bad.name}» من زر التعديل.`);
    run(() => {
      patch((d) => ({ ...d, status: 'sent', sentAt: new Date().toISOString(), log: [...d.log, nowLog(`بدأ التوقيع: ${d.signers.map((p) => p.name).join(' ثم ')}`)] }));
      say(`الدور على ${doc.signers[0].name}.`);
      go('sign', doc.id);
    });
  };

  return (
    <div className={x.work}>
      <header className={x.workHead}>
        <div>
          <h1>{doc.title}</h1>
          <p>
            {doc.no}، {doc.signers.length ? arCount(doc.signers.length, 'موقّع واحد', 'موقّعان', 'موقّعين', 'موقّعاً') : 'بلا موقّعين'}
            <button type="button" className={x.textLink} onClick={() => setTextDraft(doc.text)}>تعديل النص</button>
          </p>
        </div>
        <div className={x.actions}>
          <button type="button" className={x.btn} disabled={!doc.fields.length} onClick={() => onSaveTemplate(doc)}>حفظ كقالب</button>
          <button type="button" className={x.primary} disabled={pending} onClick={send}>
            <Icon name="send" size={16} /> {pending ? 'جارٍ البدء' : 'بدء التوقيع'}
          </button>
        </div>
      </header>
      {sendError && <p className={x.error} role="alert">{sendError}</p>}

      <div className={x.columns}>
        <aside className={x.panel}>
          <h2>الموقّعون بالترتيب</h2>
          {!doc.signers.length && <p className={x.quiet}>لا موقّعين بعد. أضف الأول أدناه.</p>}
          <ol className={x.signers}>
            {doc.signers.map((p, i) => (
              <li key={p.id} data-signer={i % 4}>
                <button type="button" className={x.signerPick} aria-pressed={signer?.id === p.id} onClick={() => setSignerId(p.id)}>
                  <span className={x.dot}>{i + 1}</span>
                  <span>
                    <b>{p.name}</b>
                    <small className={x.num}>{p.phone || 'بلا جوال'}</small>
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
            <label className={x.formRow}>
              <span>اسم الموقّع</span>
              <input className={x.input} value={name} onChange={(e) => (setName(e.target.value), setError(''))} />
            </label>
            <label className={x.formRow}>
              <span>الجوال</span>
              <input className={x.input} inputMode="numeric" dir="ltr" maxLength={10} placeholder="05XXXXXXXX" value={phone} onChange={(e) => (setPhone(latin(e.target.value).replace(/\D/g, '')), setError(''))} />
            </label>
            {error && <p className={x.error} role="alert">{error}</p>}
            <button type="submit" className={x.btn}><Icon name={editing ? 'check' : 'plus'} size={16} /> {editing ? 'حفظ التعديل' : 'إضافة موقّع'}</button>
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
                <button type="button" className={x.btn} onClick={() => autoAdd(tool)}>ضعه تلقائياً</button>
              </>
            ) : removed ? (
              <>
                <span>حُذف حقل {FIELD[removed.type].label}.</span>
                <button type="button" className={x.btn} onClick={() => (patch((d) => ({ ...d, fields: [...d.fields, removed] })), setRemoved(null))}>تراجع</button>
              </>
            ) : (
              <span>{doc.fields.length ? `${arCount(doc.fields.length, 'حقل واحد', 'حقلان', 'حقول', 'حقلاً')} على الصفحة.` : 'لا حقول على الصفحة.'}</span>
            )}
          </div>
          <Paper doc={doc} selected={selected} placing={!!tool} onPlace={(px, py) => (tool ? add(tool, px - FIELD[tool].w / 2, py - 3) : setSelected(null))} onMove={moveField} onPick={setSelected} />
          {sel && (
            <div className={x.nudge}>
              <label>
                <span>الحقل لـ</span>
                <select className={x.input} value={sel.signer} onChange={(e) => patch((d) => ({ ...d, fields: d.fields.map((f) => (f.id === sel.id ? { ...f, signer: e.target.value } : f)) }))}>
                  {doc.signers.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
                </select>
              </label>
              <div className={x.arrows} role="group" aria-label="تحريك الحقل">
                <button type="button" className={x.icon} aria-label="يميناً" onClick={() => moveField(sel.id, sel.x - 3, sel.y)}><Icon name="arrowR" size={16} /></button>
                <button type="button" className={x.icon} aria-label="أعلى" onClick={() => moveField(sel.id, sel.x, sel.y - 3)}><Icon name="chevD" size={16} className={x.up} /></button>
                <button type="button" className={x.icon} aria-label="أسفل" onClick={() => moveField(sel.id, sel.x, sel.y + 3)}><Icon name="chevD" size={16} /></button>
                <button type="button" className={x.icon} aria-label="يساراً" onClick={() => moveField(sel.id, sel.x + 3, sel.y)}><Icon name="arrowL" size={16} /></button>
              </div>
              <button type="button" className={x.danger} onClick={() => remove(sel)}><Icon name="trash" size={16} /> حذف الحقل</button>
            </div>
          )}
        </div>
      </div>
      {textDraft !== null && (
        <Dialog title="تعديل النص" onClose={() => setTextDraft(null)}>
          <label className={x.formRow}>
            <span>نص المستند: عنوان ثم بند في كل سطر</span>
            <textarea className={`${x.input} ${x.textInput}`} rows={10} maxLength={900} value={textDraft} onChange={(e) => setTextDraft(e.target.value)} />
          </label>
          <div className={x.actions}>
            <button type="button" className={x.primary} disabled={!textDraft.trim()} onClick={() => (patch((d) => ({ ...d, text: textDraft.trim() })), setTextDraft(null))}>احفظ</button>
            <button type="button" className={x.btn} onClick={() => setTextDraft(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      {drop && (
        <Dialog title="إزالة الموقّع" onClose={() => setDrop(null)}>
          <p>ستزال حقول {drop.name} من الصفحة أيضاً.</p>
          <div className={x.actions}>
            <button type="button" className={x.danger} onClick={() => dropSigner(drop)}>إزالة</button>
            <button type="button" className={x.btn} onClick={() => setDrop(null)}>إلغاء</button>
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
      <div className={x.stack}>
        <div className={x.seg} role="group" aria-label="طريقة التوقيع">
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
            <div className={x.actions}>
              <button type="button" className={x.btn} disabled={!strokes.length} onClick={() => setStrokes((l) => l.slice(0, -1))}>تراجع عن خط</button>
              <button type="button" className={x.btn} disabled={!strokes.length} onClick={() => setStrokes([])}>مسح اللوحة</button>
            </div>
          </>
        ) : (
          <>
            <label className={x.formRow}>
              <span>الاسم كما يظهر في التوقيع</span>
              <input className={x.input} value={text} maxLength={30} onChange={(e) => (setText(e.target.value), setError(''))} />
            </label>
            <div className={x.preview}>{text.trim() ? <span className={x.typed}>{text}</span> : <small>تظهر المعاينة هنا</small>}</div>
          </>
        )}
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={x.actions}>
          <button type="button" className={x.primary} onClick={save}>اعتمد التوقيع</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </div>
    </Dialog>
  );
}

function Signing({ doc, patch, href, go, say, onCopy }: EditorProps) {
  const [withdraw, setWithdraw] = useState(false);
  const [reason, setReason] = useState('');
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
            <h1>{done ? 'اكتمل التوقيع' : doc.status === 'void' ? 'رُفض المستند' : 'لم يبدأ التوقيع'}</h1>
            <p>{doc.no}، {doc.title}</p>
          </div>
          <div className={x.actions}>
            {done && <button type="button" className={x.primary} onClick={() => window.print()}>طباعة / حفظ PDF</button>}
            {doc.status === 'void' && <button type="button" className={x.primary} onClick={() => onCopy(doc)}>نسخ كمسودة</button>}
            <Link className={done || doc.status === 'void' ? x.btn : x.primary} to={href(doc.status === 'draft' ? 'prepare' : 'audit', doc.id)} go={() => go(doc.status === 'draft' ? 'prepare' : 'audit', doc.id)}>
              {doc.status === 'draft' ? 'جهّز' : 'السجل'}
            </Link>
          </div>
        </header>
        <SignLines doc={doc} />
        <div className={done ? x.printArea : undefined}>
          <Paper doc={doc} />
          {done && (
            <section className={x.printLog}>
              <h2>سجل المستند {doc.no}</h2>
              <ol>
                {doc.log.map((l) => (
                  <li key={l.id}>{stamp(l.at)}: {l.text}</li>
                ))}
              </ol>
            </section>
          )}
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
      say(last ? 'اكتمل المستند.' : 'سُجّل التوقيع.');
    }, 800);
  };

  return (
    <div className={x.work}>
      <header className={x.workHead}>
        <div>
          <h1>{doc.title}</h1>
          <p>{doc.no}، توقّع الآن بصفة {turn.name} من هذا الجهاز.</p>
        </div>
        <div className={x.actions}>
          <button type="button" className={x.btn} disabled={pending} onClick={() => setWithdraw(true)}>سحب وإرجاع لمسودة</button>
          <Link className={x.btn} to={href('audit', doc.id)} go={() => go('audit', doc.id)}>السجل</Link>
        </div>
      </header>
      <SignLines doc={doc} />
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
                <button type="button" className={x.btn} disabled={pending} onClick={() => (f.value ? fill(f.id, undefined) : pick(f.id))}>
                  {f.value ? 'مسح' : f.type === 'sign' ? 'وقّع' : 'املأ'}
                </button>
              </li>
            ))}
          </ul>
          <label className={x.agree}>
            <input type="checkbox" checked={agree} onChange={(e) => (setAgree(e.target.checked), setError(''))} />
            <span>راجعت المستند، وأعلم أن التوقيع هنا غير موثّق قانونياً.</span>
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <button type="button" className={x.primary} disabled={pending} onClick={finish}>{pending ? 'جارٍ التسجيل' : 'أنهِ توقيعي'}</button>
          <button type="button" className={x.danger} disabled={pending} onClick={() => setDecline(true)}>رفض التوقيع</button>
        </aside>
      </div>
      {signing && <SignatureDialog name={turn.name} onClose={() => setSigning(null)} onSave={(m) => (fill(signing, m), setSigning(null))} />}
      {withdraw && (
        <Dialog title="سحب المستند" onClose={() => setWithdraw(false)}>
          <p>تُمسح التواقيع ويعود المستند مسودة.</p>
          <div className={x.actions}>
            <button
              type="button"
              className={x.danger}
              onClick={() => {
                patch((d) => ({
                  ...d,
                  status: 'draft',
                  sentAt: undefined,
                  signers: d.signers.map((p) => ({ ...p, signedAt: undefined })),
                  fields: d.fields.map((f) => ({ ...f, value: undefined })),
                  log: [...d.log, nowLog('سحب المستند وأرجع إلى مسودة')],
                }));
                setWithdraw(false);
                go('prepare', doc.id);
              }}
            >
              اسحب
            </button>
            <button type="button" className={x.btn} onClick={() => setWithdraw(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      {decline && (
        <Dialog title="رفض التوقيع" onClose={() => setDecline(false)}>
          <p>يتوقف المستند هنا ولا يوقّع أحد بعدك.</p>
          <label className={x.formRow}>
            <span>سبب الرفض (اختياري)</span>
            <input className={x.input} value={reason} maxLength={80} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className={x.actions}>
            <button
              type="button"
              className={x.danger}
              onClick={() => {
                patch((d) => ({ ...d, status: 'void', log: [...d.log, nowLog(`رفض ${turn.name} التوقيع${reason.trim() ? `: ${reason.trim()}` : ''}`)] }));
                setDecline(false);
                say('سُجّل الرفض.');
              }}
            >
              تأكيد الرفض
            </button>
            <button type="button" className={x.btn} onClick={() => setDecline(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Audit({ docs, doc, href, go, say }: { docs: Doc[]; doc?: Doc; href: Href; go: Go; say: Say }) {
  const rows = (doc ? [doc] : docs).flatMap((d) => d.log.map((l) => ({ ...l, doc: d }))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const copy = () => {
    const text = rows.map((r) => `${stamp(r.at)} | ${r.doc.no} | ${r.doc.title} | ${r.text}`).join('\n');
    if (!navigator.clipboard) return say('النسخ غير متاح في هذا المتصفح.', 'err');
    navigator.clipboard.writeText(text).then(() => say('نُسخ السجل.'), () => say('تعذر النسخ. اسمح للمتصفح ثم أعد المحاولة.', 'err'));
  };
  const days: { day: string; items: typeof rows }[] = [];
  for (const r of rows) {
    const day = new Date(r.at).toLocaleDateString('en-CA');
    if (days[days.length - 1]?.day !== day) days.push({ day, items: [] });
    days[days.length - 1].items.push(r);
  }
  return (
    <div className={x.work}>
      <header className={x.workHead}>
        <h1>{doc ? `سجل ${doc.no}` : 'السجل'}</h1>
        <button type="button" className={x.btn} disabled={!rows.length} onClick={copy}><Icon name="copy" size={16} /> نسخ السجل</button>
      </header>
      <label className={`${x.formRow} ${x.docSelect}`}>
        <span>المستند</span>
        <select className={x.input} value={doc?.id ?? ''} onChange={(e) => go('audit', e.target.value || undefined)}>
          <option value="">كل المستندات</option>
          {docs.map((d) => (<option key={d.id} value={d.id}>{d.title}</option>))}
        </select>
      </label>
      {doc && <SignLines doc={doc} />}
      {!rows.length ? (
        <Nothing title="السجل فارغ" hint="تظهر الأحداث هنا عند إنشاء مستند." />
      ) : (
        <>
          {days.map((g) => (
            <section key={g.day} className={x.group}>
              <h2>{gDate(g.day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
              <ol className={x.events}>
                {g.items.map((r) => {
                  const when = new Date(r.at);
                  return (
                    <li key={`${r.doc.id}-${r.id}`}>
                      <time dateTime={r.at}>{timeLabel(when.getHours() * 60 + when.getMinutes())}</time>
                      <p>{r.text}</p>
                      {!doc && <Link to={href('audit', r.doc.id)} go={() => go('audit', r.doc.id)}>{r.doc.title}</Link>}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          <p className={x.total}>{arCount(rows.length, 'حدث واحد', 'حدثان', 'أحداث', 'حدثاً')}</p>
        </>
      )}
    </div>
  );
}

function Templates({ templates, onUse, onDelete }: { templates: Template[]; onUse: (id: string) => void; onDelete: (t: Template) => void }) {
  return (
    <div className={x.work}>
      <header className={x.workHead}>
        <h1>القوالب</h1>
      </header>
      {!templates.length ? (
        <Nothing title="لا قوالب محفوظة" hint="جهّز مستنداً ثم اضغط «حفظ كقالب»." />
      ) : (
        <ul className={x.list}>
          {templates.map((t) => (
            <li key={t.id} className={x.tplRow}>
              <div className={x.rowHead}>
                <h2>{t.title}</h2>
                <p>
                  <span>{t.roles.join(' ثم ')}</span>
                  <span>{arCount(t.fields.length, 'حقل واحد', 'حقلان', 'حقول', 'حقلاً')}</span>
                </p>
              </div>
              <div className={x.rowActions}>
                <button type="button" className={x.action} onClick={() => onUse(t.id)}>استخدام</button>
                <button type="button" className={x.trash} aria-label={`حذف قالب ${t.title}`} onClick={() => onDelete(t)}><Icon name="trash" size={17} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const TITLES: Record<Page, string> = { documents: 'المستندات', prepare: 'تجهيز المستند', sign: 'التوقيع', audit: 'السجل', templates: 'القوالب' };

export default function Tawqi() {
  const { page, param, go, href } = useRoute('tawqi', PAGES, PAGES[0]);
  const [docs, setDocs] = usePersisted<Doc[]>('tawqi:docs:v2', seedDocs);
  const [templates, setTemplates] = usePersisted<Template[]>('tawqi:templates:v2', seedTemplates);
  const [toast, say] = useToast();
  const [creating, setCreating] = useState<string | null>(null);
  const [doomed, setDoomed] = useState<{ kind: 'doc' | 'tpl'; id: string; title: string } | null>(null);
  useTitle(`توقيع: ${TITLES[page]}`);
  useStartBlank(() => setDocs((list) => list.filter((d) => !d.sample)));

  const current = docs.find((d) => d.id === param);
  const patch = (fn: (d: Doc) => Doc) => setDocs((list) => list.map((d) => (d.id === param ? fn(d) : d)));

  const create = (title: string, tplId: string, text: string) => {
    const t = templates.find((o) => o.id === tplId);
    const id = nextId(docs);
    const body = t?.body ?? 'blank';
    const signers = (t?.roles ?? []).map((r) => ({ id: uid(), name: r, phone: '' }));
    const doc: Doc = {
      id, no: nextNo(docs, body), title, text, body, created: todayIso(), status: 'draft', signers,
      fields: (t?.fields ?? []).map((f) => ({ id: uid(), type: f.type, signer: signers[f.role].id, x: f.x, y: f.y })),
      log: [nowLog(t ? `أنشئ المستند من قالب ${t.title}` : 'أنشئ المستند من صفحة فارغة')],
    };
    setDocs((list) => [doc, ...list]);
    setCreating(null);
    say(t ? 'أنشئ المستند. عدّل الأدوار بأسماء الموقّعين وأرقامهم.' : 'أنشئ المستند. أضف الموقّعين والحقول.');
    go('prepare', id);
  };
  const copyDoc = (d: Doc) => {
    const id = nextId(docs);
    const copy: Doc = {
      ...d, id, no: nextNo(docs, d.body), status: 'draft', created: todayIso(), sentAt: undefined, sample: false,
      signers: d.signers.map((p) => ({ ...p, signedAt: undefined })),
      fields: d.fields.map((f) => ({ ...f, value: undefined })),
      log: [nowLog(`نسخة من ${d.no}`)],
    };
    setDocs((list) => [copy, ...list]);
    go('prepare', id);
  };
  const saveTemplate = (d: Doc) => {
    if (templates.some((t) => t.title === d.title)) return say('يوجد قالب بهذا العنوان.', 'err');
    const t: Template = {
      id: `tpl-${uid()}`, title: d.title, body: d.body, text: d.text,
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
    say('حُذف.');
  };

  const nav: { id: Page; label: string }[] = [
    { id: 'documents', label: 'المستندات' },
    { id: 'templates', label: 'القوالب' },
    { id: 'audit', label: 'السجل' },
  ];
  const editor = current && { doc: current, patch, href, go, say, onSaveTemplate: saveTemplate, onCopy: copyDoc };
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
              {n.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className={`${x.main} ${page === 'prepare' || page === 'sign' ? x.wide : ''}`} key={`${page}-${param}`}>
        {missing ? (
          <Nothing heading="h1" title="المستند غير موجود" hint="ربما حُذف، أو أن الرابط غير صحيح.">
            <Link className={x.primary} to={href('documents')} go={() => go('documents')}>العودة إلى المستندات</Link>
          </Nothing>
        ) : page === 'documents' ? (
          <Documents docs={docs} href={href} go={go} onNew={() => setCreating('')} onDelete={(d) => setDoomed({ kind: 'doc', id: d.id, title: d.title })} onCopy={copyDoc} />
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
      <footer className={x.foot}>البيانات محفوظة في هذا المتصفح فقط. التوقيع هنا غير موثّق قانونياً.</footer>

      {creating !== null && <NewDoc templates={templates} initial={creating} onClose={() => setCreating(null)} onCreate={create} />}
      {doomed && (
        <Dialog title={doomed.kind === 'doc' ? 'حذف المستند' : 'حذف القالب'} onClose={() => setDoomed(null)}>
          <p>سيُحذف «{doomed.title}» من هذا المتصفح.</p>
          <div className={x.actions}>
            <button type="button" className={x.danger} onClick={confirmDelete}>حذف</button>
            <button type="button" className={x.btn} onClick={() => setDoomed(null)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
