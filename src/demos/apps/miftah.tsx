import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useRef, useEffect, useState, type FormEvent, type ReactNode, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { arCount, gDate, PhoneStage, sar, Sheet, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import m from './miftah.module.css';

/* ───────── seed data ───────── */
type Body = 'hatch' | 'sedan' | 'suv' | 'van';
const bodyLabel: Record<Body, string> = { hatch: 'اقتصادية', sedan: 'سيدان', suv: 'دفع رباعي', van: 'عائلية' };

interface Paint {
  id: string;
  name: string;
  hex: string;
}
const paints: Record<string, Paint> = {
  white: { id: 'white', name: 'أبيض', hex: '#fbfcfd' },
  silver: { id: 'silver', name: 'فضي', hex: '#b9c2cb' },
  graphite: { id: 'graphite', name: 'رمادي داكن', hex: '#4c5a68' },
  orange: { id: 'orange', name: 'برتقالي', hex: '#ff6b00' },
  blue: { id: 'blue', name: 'أزرق', hex: '#2b6cb0' },
  red: { id: 'red', name: 'أحمر', hex: '#b3362c' },
  sand: { id: 'sand', name: 'رملي', hex: '#c7ab7e' },
};

const branches = [
  { id: 'ruh', name: 'مطار الملك خالد، صالة 5', hours: '24 ساعة' },
  { id: 'jed', name: 'جدة، الروضة، شارع صاري', hours: '8 ص - 11 م' },
  { id: 'dmm', name: 'الدمام، الكورنيش', hours: '8 ص - 11 م' },
] as const;
type BranchId = (typeof branches)[number]['id'];
const branchName = (id: BranchId) => branches.find((b) => b.id === id)?.name ?? '';
const branchHours = (id: BranchId) => branches.find((b) => b.id === id)?.hours ?? '';

interface Car {
  id: string;
  name: string;
  body: Body;
  daily: number;
  deposit: number;
  seats: number;
  bags: number;
  gear: string;
  engine: string;
  economy: number;
  colors: string[];
  at: BranchId[];
  /** Saudi plate: digits, then letters left to right as printed */
  plate: { digits: string; ar: [string, string, string]; en: [string, string, string] };
}
const cars: Car[] = [
  { id: 'nasim', name: 'هيونداي i10 2025', body: 'hatch', daily: 94, deposit: 500, seats: 5, bags: 2, gear: 'أوتوماتيك', engine: '1.2 لتر', economy: 21, colors: ['white', 'orange', 'blue'], at: ['ruh', 'jed', 'dmm'], plate: { digits: '4817', ar: ['ك', 'ر', 'ح'], en: ['K', 'R', 'J'] } },
  { id: 'sarab', name: 'تويوتا يارس 2026', body: 'sedan', daily: 137, deposit: 800, seats: 5, bags: 3, gear: 'أوتوماتيك', engine: '1.6 لتر', economy: 18, colors: ['silver', 'white', 'graphite'], at: ['ruh', 'jed'], plate: { digits: '2953', ar: ['ب', 'د', 'ص'], en: ['B', 'D', 'X'] } },
  { id: 'rimal', name: 'تويوتا كامري 2025', body: 'sedan', daily: 183, deposit: 1000, seats: 5, bags: 3, gear: 'أوتوماتيك', engine: '2.5 لتر', economy: 15, colors: ['graphite', 'sand', 'red'], at: ['ruh', 'dmm'], plate: { digits: '7206', ar: ['ا', 'ل', 'ن'], en: ['A', 'L', 'N'] } },
  { id: 'tuwaiq', name: 'تويوتا لاند كروزر برادو 2024', body: 'suv', daily: 289, deposit: 1500, seats: 7, bags: 4, gear: 'أوتوماتيك، دفع رباعي', engine: '3.5 لتر', economy: 10, colors: ['white', 'sand', 'graphite'], at: ['ruh', 'jed', 'dmm'], plate: { digits: '638', ar: ['س', 'ق', 'ه'], en: ['S', 'G', 'H'] } },
  { id: 'wadi', name: 'هيونداي توسان 2025', body: 'suv', daily: 212, deposit: 1200, seats: 5, bags: 3, gear: 'أوتوماتيك', engine: '2.0 لتر', economy: 14, colors: ['blue', 'silver', 'orange'], at: ['jed', 'dmm'], plate: { digits: '9174', ar: ['ط', 'ع', 'م'], en: ['T', 'E', 'Z'] } },
  { id: 'qafila', name: 'كيا كرنفال 2024', body: 'van', daily: 264, deposit: 1200, seats: 9, bags: 6, gear: 'أوتوماتيك', engine: '2.4 لتر', economy: 11, colors: ['white', 'silver'], at: ['ruh', 'jed'], plate: { digits: '5082', ar: ['ر', 'و', 'ى'], en: ['R', 'U', 'V'] } },
];
const findCar = (id: string) => cars.find((c) => c.id === id);
const paintOf = (car: Car, chosen: Record<string, string>) => paints[chosen[car.id] ?? car.colors[0]] ?? paints.white;

const insurances = [
  { id: 'basic', name: 'تأمين أساسي', note: 'تحمّل 2,500 ر.س عند الحادث', daily: 0 },
  { id: 'plus', name: 'تأمين موسّع', note: 'تحمّل 800 ر.س عند الحادث', daily: 35 },
  { id: 'full', name: 'تأمين شامل', note: 'تحمّل 0 ر.س عند الحادث', daily: 70 },
] as const;
type InsuranceId = (typeof insurances)[number]['id'];

const extrasList = [
  { id: 'seat', name: 'مقعد أطفال', daily: 25 },
  { id: 'driver', name: 'سائق إضافي', daily: 30 },
  { id: 'km', name: 'كيلومترات مفتوحة', daily: 40 },
] as const;

const methods = [
  { id: 'mada', name: 'بطاقة خصم' },
  { id: 'credit', name: 'بطاقة ائتمانية' },
  { id: 'wallet', name: 'محفظة الجوال' },
] as const;

/* ───────── الفاتورة ───────── */
function makeBill(car: Car, days: number, insurance: InsuranceId, extras: string[], lateDays = 0) {
  const lines: { label: string; amount: number }[] = [{ label: `الإيجار: ${days} × ${sar(car.daily)}`, amount: days * car.daily }];
  if (days >= 7) lines.push({ label: 'خصم الأسبوع على الإيجار 10%', amount: -Math.round(days * car.daily * 0.1) });
  const ins = insurances.find((i) => i.id === insurance) ?? insurances[0];
  lines.push({ label: ins.name, amount: ins.daily * days });
  for (const e of extrasList) if (extras.includes(e.id)) lines.push({ label: e.name, amount: e.daily * days });
  if (lateDays > 0) lines.push({ label: `أيام التأخير: ${lateDays} × ${sar(car.daily)}`, amount: lateDays * car.daily });
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  const vat = Math.round(subtotal * 15) / 100;
  return { lines, subtotal, vat, total: subtotal + vat, deposit: car.deposit };
}
type BillData = ReturnType<typeof makeBill>;

/* ───────── الإيجار والفحص ───────── */
type Phase = 'pickup' | 'return';
const phaseLabel: Record<Phase, string> = { pickup: 'عند الاستلام', return: 'قبل الإرجاع' };
const damageKinds = ['خدش', 'انبعاج', 'كسر', 'بقعة'] as const;
const zones = [
  { id: 'front', name: 'الصدام الأمامي', x: 100, y: 36 },
  { id: 'hood', name: 'غطاء المحرك', x: 100, y: 84 },
  { id: 'windshield', name: 'الزجاج الأمامي', x: 100, y: 138 },
  { id: 'roof', name: 'السقف', x: 100, y: 212 },
  { id: 'rear-glass', name: 'الزجاج الخلفي', x: 100, y: 290 },
  { id: 'trunk', name: 'الصدام الخلفي', x: 100, y: 348 },
  { id: 'driver', name: 'جانب السائق', x: 48, y: 212 },
  { id: 'passenger', name: 'جانب الراكب', x: 152, y: 212 },
] as const;

/** مقدمة السيارة إلى أعلى الرسم، وجانب السائق على يسار الرسم. */
function zoneAt(x: number, y: number) {
  if (y < 58) return zones[0].name;
  if (y > 326) return zones[5].name;
  if (x < 66) return zones[6].name;
  if (x > 134) return zones[7].name;
  if (y < 112) return zones[1].name;
  if (y < 164) return zones[2].name;
  if (y < 266) return zones[3].name;
  return zones[4].name;
}

interface Mark {
  id: string;
  phase: Phase;
  x: number;
  y: number;
  zone: string;
  kind: string;
}
interface Rental {
  code: string;
  carId: string;
  paint: string;
  branch: BranchId;
  from: string;
  to: string;
  insurance: InsuranceId;
  extras: string[];
  driver: string;
  method: string;
  marks: Mark[];
  inspected: Record<Phase, boolean>;
  unlocked: boolean;
  extendedDays: number;
}
interface Past {
  code: string;
  carId: string;
  from: string;
  to: string;
  branch: BranchId;
  driver: string;
  insurance: InsuranceId;
  extras: string[];
  bill: BillData;
  marks: Mark[];
}
const holdReason = (marks: Mark[]) =>
  marks
    .filter((x) => x.phase === 'return')
    .map((x) => `${x.kind} ب${x.zone}`)
    .join('، ');

interface SearchState {
  branch: BranchId;
  from: string;
  to: string;
}
const seedSearch = (): SearchState => ({ branch: 'ruh', from: todayIso(), to: addDays(todayIso(), 3) });
const seedPast = (code: string, carId: string, ago: number, days: number, insurance: InsuranceId, marks: Mark[] = []): Past => ({
  code,
  carId,
  branch: 'ruh',
  from: addDays(todayIso(), -ago),
  to: addDays(todayIso(), days - ago),
  driver: 'فهد العتيبي',
  insurance,
  extras: [],
  bill: makeBill(findCar(carId) ?? cars[0], days, insurance, []),
  marks,
});
const seedHistory = (): Past[] => [
  seedPast('MF-58213', 'sarab', 11, 3, 'basic'),
  seedPast('MF-30947', 'wadi', 43, 8, 'plus', [{ id: 'seed-rear', phase: 'return', x: 100, y: 348, zone: 'الصدام الخلفي', kind: 'خدش' }]),
  seedPast('MF-71468', 'nasim', 96, 1, 'basic'),
];

/* ───────── عقد الإيجار ومحضر الأضرار كنص ───────── */
const damageText = (code: string, carId: string, from: string, marks: Mark[]) =>
  [
    `محضر أضرار ${code}`,
    `السيارة: ${findCar(carId)?.name ?? ''}`,
    `تاريخ الاستلام: ${gDate(from)}، تاريخ المحضر: ${gDate(todayIso())}`,
    ...(['pickup', 'return'] as const).flatMap((p) => {
      const list = marks.filter((x) => x.phase === p);
      return [`${phaseLabel[p]}:`, ...(list.length ? list.map((x) => `${marks.indexOf(x) + 1}. ${x.kind} في ${x.zone}`) : ['لا توجد علامات'])];
    }),
  ].join('\n');

const contractText = (c: Omit<Past, 'marks'>) =>
  [
    `عقد إيجار ${c.code}`,
    `السيارة: ${findCar(c.carId)?.name ?? ''} أو ما يماثلها`,
    `الفرع: ${branchName(c.branch)} (${branchHours(c.branch)})`,
    `الاستلام: ${gDate(c.from)}`,
    `الإرجاع: ${gDate(c.to)}`,
    `السائق: ${c.driver}`,
    ...c.bill.lines.map((l) => `${l.label}: ${sar(l.amount, 2)}`),
    `ضريبة القيمة المضافة 15%: ${sar(c.bill.vat, 2)}`,
    `الإجمالي: ${sar(c.bill.total, 2)}`,
    `مبلغ ضمان مسترد: ${sar(c.bill.deposit, 2)}`,
    'لا يُخصم أي مبلغ.',
  ].join('\n');

/** Prints the plain text only; the stylesheet hides the rest of the page while the sheet is attached. */
function printText(text: string) {
  const sheet = document.createElement('pre');
  sheet.className = m.printDoc;
  sheet.dir = 'rtl';
  sheet.textContent = text;
  document.body.append(sheet);
  window.addEventListener('afterprint', () => sheet.remove(), { once: true });
  window.print();
}

function copyText(text: string, done: string, show: Show) {
  const fail = () => show('تعذّر النسخ. اسمح للمتصفح بالوصول إلى الحافظة', 'err');
  if (!navigator.clipboard) return fail();
  navigator.clipboard.writeText(text).then(() => show(done), fail);
}

function DocLinks({ text, show }: { text: string; show: Show }) {
  return (
    <div className={m.docLinks}>
      <button type="button" className={m.textBtn} onClick={() => copyText(text, 'نُسخ العقد', show)}>
        نسخ العقد
      </button>
      <button type="button" className={m.textBtn} onClick={() => printText(text)}>
        طباعة
      </button>
    </div>
  );
}

const dateError = (q: SearchState) => {
  if (!q.from || !q.to) return 'اختر تاريخ الاستلام وتاريخ الإرجاع';
  if (q.from < todayIso()) return 'تاريخ الاستلام لا يمكن أن يكون في الماضي';
  if (daysBetween(q.from, q.to) < 1) return 'تاريخ الإرجاع يجب أن يكون بعد تاريخ الاستلام بيوم على الأقل';
  if (daysBetween(q.from, q.to) > 30) return 'أقصى مدة للحجز 30 يومًا';
  return '';
};

/* ───────── الرسوم ───────── */
const bodies: Record<Body, { shell: string; glass: string[] }> = {
  hatch: {
    shell: 'M22 100C20 82 26 74 40 70L82 62L118 34Q126 28 140 28H232Q248 28 256 44L284 68Q292 76 290 100H274A29 29 0 0 0 216 100H106A29 29 0 0 0 48 100Z',
    glass: ['M94 62L124 38Q129 34 139 34H162V62Z', 'M170 34H228Q238 34 244 43L260 62H170Z'],
  },
  sedan: {
    shell: 'M14 100C12 80 18 74 34 70L84 62L122 36Q130 31 142 31H196Q210 31 220 40L250 62L294 68Q308 72 308 90L306 100H274A29 29 0 0 0 216 100H106A29 29 0 0 0 48 100Z',
    glass: ['M96 62L128 40Q132 37 140 37H162V62Z', 'M170 37H196Q206 37 214 44L236 62H170Z'],
  },
  suv: {
    shell: 'M16 100V74Q16 65 32 62L80 56L108 24Q113 18 125 18H270Q288 18 294 36L304 66Q308 74 308 100H274A29 29 0 0 0 216 100H106A29 29 0 0 0 48 100Z',
    glass: ['M92 56L116 28Q119 24 128 24H164V56Z', 'M172 24H220V56H172Z', 'M228 24H268Q280 24 285 36L292 56H228Z'],
  },
  van: {
    shell: 'M14 100V78Q14 67 30 62L52 56L84 18Q89 12 102 12H288Q306 12 306 30V100H274A29 29 0 0 0 216 100H106A29 29 0 0 0 48 100Z',
    glass: ['M64 56L92 22Q95 18 102 18H130V56Z', 'M138 18H204V56H138Z', 'M212 18H286Q298 18 298 30V56H212Z'],
  },
};

function CarArt({ body, paint, label }: { body: Body; paint: Paint; label: string }) {
  const shape = bodies[body];
  return (
    <svg viewBox="0 0 320 134" className={m.carArt} role="img" aria-label={`${label}، لون ${paint.name}`}>
      <path d={shape.shell} fill={paint.hex} stroke="#22303c" strokeWidth="2" strokeLinejoin="round" />
      {shape.glass.map((d) => (
        <path key={d} d={d} fill="#2f4253" />
      ))}
      <path d="M166 64V96" stroke="#22303c" strokeOpacity=".35" strokeWidth="1.5" />
      <path d="M140 72h16M176 72h16" stroke="#22303c" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
      <rect x="18" y="76" width="14" height="7" rx="3" fill="#ffd9a3" />
      <rect x="290" y="74" width="14" height="8" rx="3" fill="#b3261e" />
      {[77, 245].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="100" r="23" fill="#18222b" />
          <circle cx={cx} cy="100" r="12" fill="#d7dde3" />
          <circle cx={cx} cy="100" r="4" fill="#22303c" />
        </g>
      ))}
    </svg>
  );
}

const arabicDigits = (v: string) => v.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

function Plate({ car }: { car: Car }) {
  const { digits, ar, en } = car.plate;
  return (
    <span className={m.plate} role="img" aria-label={`لوحة السيارة ${digits} ${ar.join(' ')}`}>
      <span aria-hidden="true">{arabicDigits(digits)}</span>
      <span aria-hidden="true" className={m.plateLetters}>
        {ar.map((l, i) => (
          <b key={i}>{l}</b>
        ))}
      </span>
      <span aria-hidden="true">{digits}</span>
      <span aria-hidden="true" className={m.plateLetters}>
        {en.map((l, i) => (
          <b key={i}>{l}</b>
        ))}
      </span>
    </span>
  );
}

function Status({ t, children }: { t: 'ok' | 'warn' | 'bad' | 'info'; children: ReactNode }) {
  return <span className={`${m.status} ${m[t]}`}>{children}</span>;
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={m.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Bill({ bill, title = 'تفاصيل الفاتورة' }: { bill: BillData; title?: string }) {
  return (
    <section className={m.bill} aria-label={title}>
      <h2>{title}</h2>
      <dl>
        {bill.lines.map((l) => (
          <div key={l.label}>
            <dt>{l.label}</dt>
            <dd className={s.num}>{sar(l.amount)}</dd>
          </div>
        ))}
        <div>
          <dt>ضريبة القيمة المضافة 15%</dt>
          <dd className={s.num}>{sar(bill.vat, 2)}</dd>
        </div>
        <div className={m.billTotal}>
          <dt>إجمالي الإيجار</dt>
          <dd className={s.num}>{sar(bill.total, 2)}</dd>
        </div>
      </dl>
      <p className={m.deposit}>
        مبلغ ضمان مسترد <strong className={s.num}>{sar(bill.deposit)}</strong>: يُحجز على البطاقة خارج سعر الإيجار، ويُرد بعد إرجاع السيارة بلا أضرار.
      </p>
    </section>
  );
}

/* ───────── فتح السيارة بالسحب ───────── */
function SlideUnlock({ disabled, onUnlock }: { disabled: boolean; onUnlock: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; max: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const down = (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (disabled || !track.current) return;
    drag.current = { x: e.clientX, max: track.current.clientWidth - e.currentTarget.offsetWidth - 8 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent) => {
    if (!drag.current) return;
    // الواجهة من اليمين إلى اليسار، فالسحب للأمام يتجه يسارًا
    setOffset(Math.max(0, Math.min(drag.current.max, drag.current.x - e.clientX)));
  };
  const up = () => {
    if (!drag.current) return;
    const done = offset >= drag.current.max * 0.85;
    drag.current = null;
    setOffset(0);
    if (done) onUnlock();
  };
  const cancel = () => {
    drag.current = null;
    setOffset(0);
  };
  return (
    <div className={m.unlockBox}>
      <div ref={track} className={`${m.slide} ${disabled ? m.slideOff : ''}`} aria-hidden="true">
        <span className={m.slideText}>اسحب لفتح السيارة</span>
        <span
          className={`${m.knob} ${offset === 0 ? m.knobRest : ''}`}
          style={{ transform: `translateX(${-offset}px)` }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
        >
          <Icon name="lock" size={24} />
        </span>
      </div>
      <button type="button" className={m.textBtn} onClick={onUnlock} disabled={disabled}>
        أو افتح السيارة بضغطة
      </button>
    </div>
  );
}

/* ───────── مخطط السيارة من الأعلى ───────── */
function Outline({ marks, phase, onTap }: { marks: Mark[]; phase: Phase; onTap: (x: number, y: number) => void }) {
  const click = (e: ReactMouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - box.left) / box.width) * 200);
    const y = Math.round(((e.clientY - box.top) / box.height) * 400);
    if (x >= 34 && x <= 166 && y >= 14 && y <= 386) onTap(x, y);
  };
  return (
    <svg viewBox="0 0 200 400" className={m.outline} onClick={click} role="img" aria-label={`مخطط السيارة من الأعلى، ${marks.length ? arCount(marks.length, 'علامة واحدة', 'علامتان', 'علامات', 'علامة') : 'بلا علامات'}`}>
      <g className={m.wheels}>
        <rect x="28" y="66" width="18" height="52" rx="7" />
        <rect x="154" y="66" width="18" height="52" rx="7" />
        <rect x="28" y="274" width="18" height="52" rx="7" />
        <rect x="154" y="274" width="18" height="52" rx="7" />
      </g>
      <path d="M100 16C136 16 158 30 160 62L164 140V300L158 358Q152 384 100 384T42 358L36 300V140L40 62C42 30 64 16 100 16Z" className={m.shell} />
      <path d="M58 122Q100 104 142 122L132 160Q100 150 68 160Z" className={m.glass} />
      <path d="M66 270Q100 280 134 270L144 304Q100 318 56 304Z" className={m.glass} />
      <path d="M68 164V266M132 164V266M42 148L22 140M158 148L178 140M62 44Q100 34 138 44" className={m.seam} />
      <text x="100" y="80" textAnchor="middle" className={m.svgText}>
        الأمام
      </text>
      <text x="100" y="352" textAnchor="middle" className={m.svgText}>
        الخلف
      </text>
      {marks.map((mk, i) => (
        <g key={mk.id} className={mk.phase === phase ? m.dot : m.dotOld}>
          <circle cx={mk.x} cy={mk.y} r="11" />
          <text x={mk.x} y={mk.y + 4} textAnchor="middle">
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}

/* ───────── الصفحات ───────── */
const pages = ['browse', 'car', 'book', 'rental', 'inspect'] as const;
type Page = (typeof pages)[number];
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;
interface Nav {
  go: Go;
  href: Href;
}

function Back({ to, label, current, go, href }: Nav & { to: Page; label: string; current: string }) {
  return (
    <nav className={m.crumbs} aria-label="مسار الصفحة">
      <Link to={href(to)} go={() => go(to)} className={m.back}>
        {label}
      </Link>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{current}</span>
    </nav>
  );
}

function BrowsePage({ search, setSearch, chosen, go, href }: Nav & { search: SearchState; setSearch: (q: SearchState) => void; chosen: Record<string, string> }) {
  const [body, setBody] = useState<Body | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'low' | 'high'>('low');
  const error = dateError(search);
  const days = error ? 1 : daysBetween(search.from, search.to);
  const list = cars
    .filter((c) => c.at.includes(search.branch) && (body === 'all' || c.body === body) && c.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (sort === 'low' ? a.daily - b.daily : b.daily - a.daily));
  const clear = () => {
    setBody('all');
    setQuery('');
  };
  return (
    <>
      <header className={m.bar}>
        <span className={m.brand}>مفتاح</span>
        <h1>حجز سيارة</h1>
      </header>

      <div className={m.body}>
        <div className={m.form}>
          <label className={m.field}>
            <span>فرع الاستلام والإرجاع</span>
            <select value={search.branch} onChange={(e) => setSearch({ ...search, branch: e.target.value as BranchId })}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <p className={m.hint}>ساعات الفرع: {branchHours(search.branch)}</p>
          <div className={m.dates}>
            <label className={m.field}>
              <span>الاستلام</span>
              <input
                type="date"
                min={todayIso()}
                value={search.from}
                aria-invalid={!!error}
                onChange={(e) => setSearch({ ...search, from: e.target.value })}
              />
            </label>
            <label className={m.field}>
              <span>الإرجاع</span>
              <input
                type="date"
                min={search.from ? addDays(search.from, 1) : todayIso()}
                value={search.to}
                aria-invalid={!!error}
                onChange={(e) => setSearch({ ...search, to: e.target.value })}
              />
            </label>
          </div>
          {error ? (
            <p className={m.error} role="alert">
              {error}
            </p>
          ) : (
            <p className={m.duration}>
              المدة {arCount(days, 'يوم واحد', 'يومان', 'أيام', 'يومًا')}
              {days >= 7 && '، مع خصم الأسبوع'}
            </p>
          )}
        </div>

        <div className={m.tools}>
          <label className={m.field}>
            <span>فئة السيارة</span>
            <select value={body} onChange={(e) => setBody(e.target.value as Body | 'all')}>
              {(['all', 'hatch', 'sedan', 'suv', 'van'] as const).map((b) => (
                <option key={b} value={b}>
                  {b === 'all' ? 'كل الفئات' : bodyLabel[b]}
                </option>
              ))}
            </select>
          </label>
          <label className={m.field}>
            <span>الترتيب</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as 'low' | 'high')}>
              <option value="low">الأرخص أولًا</option>
              <option value="high">الأغلى أولًا</option>
            </select>
          </label>
          <label className={`${m.field} ${m.wide}`}>
            <span>اسم الطراز</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>

        <p className={m.count} aria-live="polite">
          {list.length === 0 ? 'لا نتائج' : arCount(list.length, 'سيارة واحدة', 'سيارتان', 'سيارات', 'سيارة')}
        </p>
        {list.length === 0 ? (
          <Blank
            title="لا توجد سيارة بهذه المواصفات"
            hint="امسح البحث أو اختر فرعًا آخر."
            action={
              <button type="button" className={m.btn} onClick={clear}>
                مسح البحث والفئة
              </button>
            }
          />
        ) : (
          <ul className={m.cars}>
            {list.map((c) => (
              <li key={c.id}>
                <Link to={href('car', c.id)} go={() => go('car', c.id)} className={m.carRow}>
                  <CarArt body={c.body} paint={paintOf(c, chosen)} label={c.name} />
                  <span className={m.carName}>
                    <strong>{c.name}</strong>
                    <small>
                      {bodyLabel[c.body]}، <span className={s.num}>{c.seats}</span> مقاعد، أو ما يماثلها
                    </small>
                  </span>
                  <span className={m.price}>
                    <span>
                      <b>{sar(c.daily)}</b> لليوم
                    </span>
                    {!error && <small>{sar(makeBill(c, days, 'basic', []).total, 2)} شاملة الضريبة</small>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function CarPage({
  car,
  search,
  chosen,
  setPaint,
  busy,
  onBook,
  go,
  href,
}: Nav & { car: Car; search: SearchState; chosen: Record<string, string>; setPaint: (id: string) => void; busy: boolean; onBook: () => void }) {
  const paint = paintOf(car, chosen);
  const error = dateError(search);
  const here = car.at.includes(search.branch);
  const days = error ? 0 : daysBetween(search.from, search.to);
  const specs = [
    { label: 'المقاعد', value: String(car.seats) },
    { label: 'الحقائب', value: String(car.bags) },
    { label: 'ناقل الحركة', value: car.gear },
    { label: 'المحرك', value: car.engine },
    { label: 'الاستهلاك', value: `${car.economy} كم لكل لتر` },
  ];
  return (
    <>
      <div className={m.sheetTop}>
        <Back to="browse" label="كل السيارات" current={car.name} go={go} href={href} />
        <h1>{car.name}</h1>
        <p className={m.hint}>{bodyLabel[car.body]}، أو ما يماثلها</p>
        <CarArt body={car.body} paint={paint} label={car.name} />
      </div>
      <div className={m.body}>
        <section>
          <h2 className={m.h2}>
            اللون: <span>{paint.name}</span>
          </h2>
          <div className={m.swatches}>
            {car.colors.map((id) => (
              <button key={id} type="button" aria-pressed={paint.id === id} onClick={() => setPaint(id)}>
                <i style={{ background: paints[id].hex }} />
                {paints[id].name}
              </button>
            ))}
          </div>
        </section>
        <table className={m.specs}>
          <caption className={m.srOnly}>مواصفات السيارة</caption>
          <tbody>
            {specs.map((sp) => (
              <tr key={sp.label}>
                <th scope="row">{sp.label}</th>
                <td>{sp.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className={m.priceRow}>
          <div>
            <b>{sar(car.daily)}</b>
            <span> / يوم</span>
          </div>
          <p>مبلغ ضمان مسترد {sar(car.deposit)}</p>
        </div>
        <p className={m.hint}>إجمالي الحجز محسوب بالتأمين الأساسي ويشمل ضريبة 15%.</p>
        {busy ? (
          <div className={m.note}>
            <p>لديك إيجار نشط. أرجع سيارتك الحالية قبل حجز أخرى.</p>
            <Link to={href('rental')} go={() => go('rental')} className={m.btn}>
              فتح إيجاري
            </Link>
          </div>
        ) : error || !here ? (
          <div className={m.note}>
            <p role="alert">{error || `هذه السيارة غير متوفرة في ${branchName(search.branch)}.`}</p>
            <Link to={href('browse')} go={() => go('browse')} className={m.btn}>
              تعديل الفرع أو التاريخ
            </Link>
          </div>
        ) : (
          <button type="button" className={m.primary} onClick={onBook}>
            احجز {arCount(days, 'يومًا واحداً', 'يومين', 'أيام', 'يومًا')} بـ {sar(makeBill(car, days, 'basic', []).total, 2)}
          </button>
        )}
      </div>
    </>
  );
}

type FieldKey = 'name' | 'phone' | 'age' | 'license' | 'terms';

interface Driver {
  name: string;
  phone: string;
  license: string;
}

function BookPage({ car, paint, search, onDone, go, href }: Nav & { car: Car; paint: Paint; search: SearchState; onDone: (r: Rental) => void }) {
  const [saved, setSaved] = usePersisted<Driver | null>('miftah:driver', null);
  const [keep, setKeep] = useState(!!saved);
  const [insurance, setInsurance] = useState<InsuranceId>('plus');
  const [extras, setExtras] = useState<string[]>([]);
  const [form, setForm] = useState({ name: saved?.name ?? '', phone: saved?.phone ?? '', age: '', license: saved?.license ?? '', terms: false });
  const [method, setMethod] = useState<string>('mada');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const days = daysBetween(search.from, search.to);
  const bill = makeBill(car, days, insurance, extras);
  const errors: Partial<Record<FieldKey, string>> = {};
  if (form.name.trim().length < 3) errors.name = 'اكتب اسم السائق كما في رخصة القيادة';
  if (!/^05\d{8}$/.test(form.phone)) errors.phone = 'اكتب جوالًا من 10 أرقام يبدأ بـ 05';
  if (!(Number(form.age) >= 21 && Number(form.age) <= 80)) errors.age = 'أدخل عمرًا من 21 إلى 80 سنة';
  if (!form.license) errors.license = 'أدخل تاريخ الانتهاء';
  else if (form.license < search.to) errors.license = 'استخدم رخصة سارية حتى يوم الإرجاع';
  if (!form.terms) errors.terms = 'وافق على شروط الإيجار للمتابعة';
  const errorText = (k: FieldKey) =>
    tried && errors[k] ? (
      <small id={`err-${k}`} className={m.error}>
        {errors[k]}
      </small>
    ) : null;
  const a11y = (k: FieldKey) => ({ 'aria-invalid': tried && !!errors[k], 'aria-describedby': tried && errors[k] ? `err-${k}` : undefined });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length) {
      const formEl = e.currentTarget;
      requestAnimationFrame(() => formEl.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSaved(keep ? { name: form.name.trim(), phone: form.phone, license: form.license } : null);
    run(
      () =>
        onDone({
          code: `MF-${10000 + Math.floor(Math.random() * 90000)}`,
          carId: car.id,
          paint: paint.id,
          branch: search.branch,
          from: search.from,
          to: search.to,
          insurance,
          extras,
          driver: form.name.trim(),
          method: methods.find((x) => x.id === method)?.name ?? '',
          marks: [],
          inspected: { pickup: false, return: false },
          unlocked: false,
          extendedDays: 0,
        }),
      1100,
    );
  };

  return (
    <form className={m.body} onSubmit={submit} noValidate>
      <Back to="browse" label="السيارات" current="الحجز" go={go} href={href} />
      <h1 className={m.h1}>الحجز</h1>
      <div className={m.summary}>
        <CarArt body={car.body} paint={paint} label={car.name} />
        <p>
          <strong>{car.name}</strong>، من {gDate(search.from)} إلى {gDate(search.to)}
          <br />
          {branchName(search.branch)}
        </p>
      </div>

      <fieldset className={m.group}>
        <legend>1. التأمين</legend>
        {insurances.map((i) => (
          <label key={i.id} className={m.option}>
            <input type="radio" name="insurance" checked={insurance === i.id} onChange={() => setInsurance(i.id)} />
            <span>
              <strong>{i.name}</strong>
              <small>{i.note}</small>
            </span>
            <em>{i.daily ? `${sar(i.daily)} / يوم` : 'مشمول'}</em>
          </label>
        ))}
      </fieldset>

      <fieldset className={m.group}>
        <legend>2. الإضافات</legend>
        {extrasList.map((x) => (
          <label key={x.id} className={m.option}>
            <input
              type="checkbox"
              checked={extras.includes(x.id)}
              onChange={(e) => setExtras((all) => (e.target.checked ? [...all, x.id] : all.filter((id) => id !== x.id)))}
            />
            <span>
              <strong>{x.name}</strong>
            </span>
            <em>{sar(x.daily)} / يوم</em>
          </label>
        ))}
      </fieldset>

      <fieldset className={m.group}>
        <legend>3. بيانات السائق</legend>
        <label className={m.field}>
          <span>الاسم الكامل</span>
          <input autoComplete="off" value={form.name} placeholder="كما في الرخصة" onChange={(e) => setForm({ ...form, name: e.target.value })} {...a11y('name')} />
          {errorText('name')}
        </label>
        <label className={m.field}>
          <span>رقم الجوال</span>
          <input
            className={m.ltr}
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            maxLength={10}
            placeholder="05xxxxxxxx"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })}
            {...a11y('phone')}
          />
          {errorText('phone')}
        </label>
        <div className={m.dates}>
          <label className={m.field}>
            <span>العمر</span>
            <input inputMode="numeric" maxLength={2} value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value.replace(/\D/g, '') })} {...a11y('age')} />
            {errorText('age')}
          </label>
          <label className={m.field}>
            <span>انتهاء الرخصة</span>
            <input type="date" value={form.license} onChange={(e) => setForm({ ...form, license: e.target.value })} {...a11y('license')} />
            {errorText('license')}
          </label>
        </div>
        <label className={m.check}>
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          <span>احفظ بياناتي على هذا الجهاز</span>
        </label>
        {saved && (
          <button
            type="button"
            className={m.textBtn}
            onClick={() => {
              setSaved(null);
              setKeep(false);
              setForm({ ...form, name: '', phone: '', license: '' });
            }}
          >
            مسح بياناتي
          </button>
        )}
      </fieldset>

      <h2 className={m.step}>4. الفاتورة والدفع</h2>
      <Bill bill={bill} />

      <fieldset className={m.group}>
        <legend>طريقة الدفع</legend>
        <p className={m.hint}>لا يُخصم أي مبلغ.</p>
        {methods.map((x) => (
          <label key={x.id} className={m.option}>
            <input type="radio" name="method" checked={method === x.id} onChange={() => setMethod(x.id)} />
            <span>
              <strong>{x.name}</strong>
            </span>
          </label>
        ))}
        <label className={m.check}>
          <input type="checkbox" checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })} {...a11y('terms')} />
          <span>أوافق على إرجاع السيارة في موعدها وبمستوى الوقود نفسه.</span>
        </label>
        {errorText('terms')}
      </fieldset>

      {tried && Object.keys(errors).length > 0 && (
        <p className={m.error} role="alert">
          أكمل الحقول المشار إليها قبل الدفع.
        </p>
      )}
      <button type="submit" className={m.primary} disabled={pending}>
        {pending ? 'جارٍ تأكيد الدفع' : `ادفع ${sar(bill.total, 2)}`}
      </button>
    </form>
  );
}

function RentalPage({
  rental,
  history,
  patch,
  onExtend,
  onAskReturn,
  onAskCancel,
  onAgain,
  show,
  go,
  href,
}: Nav & {
  rental: Rental | null;
  history: Past[];
  patch: (p: Partial<Rental>) => void;
  onExtend: () => void;
  onAskReturn: () => void;
  onAskCancel: () => void;
  onAgain: (past: Past) => void;
  show: Show;
}) {
  const car = rental ? findCar(rental.carId) : undefined;
  const today = todayIso();

  const past = (
    <section>
      <h2 className={m.h2}>إيجارات سابقة</h2>
      {history.length === 0 ? (
        <p className={m.hint}>لا توجد إيجارات منتهية.</p>
      ) : (
        <div className={m.scrollX} tabIndex={0} role="region" aria-label="جدول الإيجارات السابقة">
          <table className={m.history}>
            <thead>
              <tr>
                <th scope="col">السيارة</th>
                <th scope="col">المدة</th>
                <th scope="col">الإجمالي</th>
                <th scope="col">الضمان</th>
                <th scope="col">العقد</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.code}>
                  <td>
                    <strong>{findCar(h.carId)?.name}</strong>
                    <small className={s.num}>{h.code}</small>
                  </td>
                  <td>
                    {gDate(h.from)} إلى {gDate(h.to)}
                  </td>
                  <td className={s.num}>{sar(h.bill.total, 2)}</td>
                  <td>
                    <Status t={holdReason(h.marks) ? 'warn' : 'ok'}>
                      {holdReason(h.marks) ? 'ضمان محجوز' : 'رُد الضمان'} {sar(h.bill.deposit)}
                    </Status>
                    {holdReason(h.marks) && <small className={m.holdReason}>محجوز: {holdReason(h.marks)}</small>}
                  </td>
                  <td>
                    <DocLinks text={contractText(h)} show={show} />
                    <button type="button" className={m.textBtn} onClick={() => onAgain(h)}>
                      احجز مثلها
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  if (!rental || !car) {
    return (
      <div className={m.body}>
        <h1 className={m.h1}>إيجاري</h1>
        <Blank
          title="لا يوجد إيجار نشط"
          hint="احجز سيارة ليظهر هنا العقد والمفتاح."
          action={
            <Link to={href('browse')} go={() => go('browse')} className={m.primary}>
              اعرض السيارات
            </Link>
          }
        />
        {past}
      </div>
    );
  }

  const days = daysBetween(rental.from, rental.to);
  const waiting = today < rental.from;
  const late = today > rental.to;
  const lateDays = Math.max(0, daysBetween(rental.to, today));
  const bill = makeBill(car, days, rental.insurance, rental.extras, lateDays);
  // an extension has to reach today at least
  const canExtend = days + Math.max(1, lateDays) <= 30;
  const left = daysBetween(today, rental.to);

  return (
    <>
      <div className={m.body}>
        <header className={m.rentalHead}>
          <h1 className={m.h1}>إيجاري</h1>
          <Plate car={car} />
          <Status t={late ? 'bad' : waiting ? 'info' : 'ok'}>
            {late ? `متأخر ${arCount(lateDays, 'يومًا واحدًا', 'يومين', 'أيام', 'يومًا')}` : waiting ? `الاستلام ${gDate(rental.from)}` : left === 0 ? 'الإرجاع اليوم' : `متبقٍ ${arCount(left, 'يوم واحد', 'يومان', 'أيام', 'يومًا')}`}
          </Status>
          <p>
            {car.name}، رقم الحجز <span className={s.num}>{rental.code}</span>
          </p>
        </header>
        {rental.unlocked ? (
          <div className={m.opened} role="status">
            <Icon name="check" size={24} />
            <strong>السيارة مفتوحة</strong>
            <button
              type="button"
              className={m.btn}
              onClick={() => {
                patch({ unlocked: false });
                show('قُفلت السيارة');
              }}
            >
              قفل السيارة
            </button>
          </div>
        ) : (
          <>
            <SlideUnlock
              disabled={waiting}
              onUnlock={() => {
                patch({ unlocked: true });
                show('فُتحت السيارة');
              }}
            />
            {waiting && <p className={m.hint}>يعمل المفتاح يوم الاستلام.</p>}
          </>
        )}

        <dl className={m.facts}>
          <div>
            <dt>الاستلام</dt>
            <dd>{gDate(rental.from, { weekday: 'long', day: 'numeric', month: 'long' })}</dd>
          </div>
          <div>
            <dt>الإرجاع</dt>
            <dd>{gDate(rental.to, { weekday: 'long', day: 'numeric', month: 'long' })}</dd>
          </div>
          <div>
            <dt>الفرع</dt>
            <dd>
              {branchName(rental.branch)}، {branchHours(rental.branch)}
            </dd>
          </div>
          <div>
            <dt>السائق</dt>
            <dd>{rental.driver}</dd>
          </div>
        </dl>

        {!rental.inspected.pickup && (
          <div className={m.note}>
            <p>سجّل الأضرار الموجودة قبل تحريك السيارة.</p>
            <Link to={href('inspect')} go={() => go('inspect')} className={m.btn}>
              فحص الاستلام
            </Link>
          </div>
        )}

        <div className={m.actions}>
          <button type="button" className={m.primary} onClick={onExtend} disabled={!canExtend}>
            مدّد
          </button>
          <button type="button" className={m.btn} onClick={waiting ? onAskCancel : onAskReturn}>
            {waiting ? 'ألغِ الحجز' : 'أرجع السيارة'}
          </button>
        </div>
        {!canExtend && <p className={m.hint}>أقصى مدة 30 يومًا. أرجع السيارة إلى الفرع.</p>}

        {rental.extendedDays > 0 && (
          <p className={m.extended}>
            مُدِّد الإيجار {arCount(rental.extendedDays, 'يومًا واحداً', 'يومين', 'أيام', 'يومًا')} وحُدِّثت الفاتورة.
          </p>
        )}
        <Bill bill={bill} title={`الفاتورة، الدفع: ${rental.method}`} />
        <DocLinks text={contractText({ ...rental, bill })} show={show} />
        {past}
      </div>
    </>
  );
}

function ExtendSheet({ rental, car, onClose, onConfirm }: { rental: Rental; car: Car; onClose: () => void; onConfirm: (days: number) => void }) {
  const min = Math.max(1, daysBetween(rental.to, todayIso()));
  const [add, setAdd] = useState(min);
  const [pending, run] = usePending();
  const days = daysBetween(rental.from, rental.to);
  const bill = makeBill(car, days, rental.insurance, rental.extras);
  const next = makeBill(car, days + add, rental.insurance, rental.extras);
  return (
    <Sheet title="مدّد الإيجار" onClose={onClose}>
      <div className={m.sheetBody}>
        <div className={m.stepper}>
          <button type="button" aria-label="إنقاص يوم" disabled={add <= min} onClick={() => setAdd(add - 1)}>
            <Icon name="minus" />
          </button>
          <p aria-live="polite">
            <b className={s.num}>{add === 1 ? 'يوم' : add === 2 ? 'يومان' : add}</b> {add === 1 ? 'إضافي' : add === 2 ? 'إضافيان' : add <= 10 ? 'أيام إضافية' : 'يومًا إضافياً'}
          </p>
          <button type="button" aria-label="زيادة يوم" disabled={add >= 30 - days} onClick={() => setAdd(add + 1)}>
            <Icon name="plus" />
          </button>
        </div>
        <dl className={m.compare}>
          <div>
            <dt>الإرجاع الجديد</dt>
            <dd>{gDate(addDays(rental.to, add))}</dd>
          </div>
          <div>
            <dt>الفاتورة الحالية</dt>
            <dd className={s.num}>{sar(bill.total, 2)}</dd>
          </div>
          <div>
            <dt>الفاتورة بعد التمديد</dt>
            <dd className={s.num}>{sar(next.total, 2)}</dd>
          </div>
          <div className={m.billTotal}>
            <dt>{next.total >= bill.total ? 'تدفع الآن' : 'يعود إليك'}</dt>
            <dd className={s.num}>{sar(Math.abs(next.total - bill.total), 2)}</dd>
          </div>
        </dl>
        {days < 7 && days + add >= 7 && <p className={m.hint}>يُطبّق خصم الأسبوع على كامل المدة.</p>}
        <button type="button" className={m.primary} disabled={pending} onClick={() => run(() => onConfirm(add))}>
          {pending ? 'جارٍ التمديد' : 'مدّد'}
        </button>
      </div>
    </Sheet>
  );
}

function ReturnDialog({ rental, car, onClose, onReturn, onInspect }: { rental: Rental; car: Car; onClose: () => void; onReturn: () => void; onInspect: () => void }) {
  const lateDays = Math.max(0, daysBetween(rental.to, todayIso()));
  const days = daysBetween(rental.from, rental.to);
  const lateFee = makeBill(car, days, rental.insurance, rental.extras, lateDays).total - makeBill(car, days, rental.insurance, rental.extras).total;
  const newMarks = rental.marks.filter((x) => x.phase === 'return').length;
  const early = daysBetween(todayIso(), rental.to) > 0;
  return (
    <Dialog title="أرجع السيارة" onClose={onClose}>
      <p className={m.dialogPlate}>
        <Plate car={car} />
      </p>
      <p>
        {newMarks
          ? `سجّلت علامات جديدة (${newMarks})، فيبقى مبلغ الضمان محجوزًا حتى يراجعها الفرع.`
          : rental.inspected.return
            ? `لا توجد أضرار جديدة. يُرد الضمان ${sar(car.deposit)} خلال 5 أيام عمل.`
            : 'لم تحفظ فحص الإرجاع. افحص أولًا أو أرجع الآن.'}
        {early && ' الإرجاع المبكر لا يغيّر الفاتورة المدفوعة.'}
      </p>
      {lateDays > 0 && (
        <p className={m.error}>
          رسوم تأخير <span className={s.num}>{lateDays}</span> × {sar(car.daily)} مع الضريبة: {sar(lateFee, 2)}
        </p>
      )}
      <div className={m.actions}>
        <button type="button" className={m.primary} onClick={onReturn}>
          أرجع
        </button>
        <button type="button" className={m.btn} onClick={rental.inspected.return ? onClose : onInspect}>
          {rental.inspected.return ? 'رجوع' : 'افحص أولًا'}
        </button>
      </div>
    </Dialog>
  );
}

function InspectPage({ rental, initial, patch, show, go, href }: Nav & { rental: Rental | null; initial: Phase; patch: (p: Partial<Rental>) => void; show: Show }) {
  const [phase, setPhase] = useState<Phase>(initial);
  const [kind, setKind] = useState<string>(damageKinds[0]);
  const [zone, setZone] = useState<string>(zones[0].id);
  const [removed, setRemoved] = useState<Mark | null>(null);

  // the pickup report is final once saved
  const locked = phase === 'pickup' && !!rental?.inspected.pickup;

  if (!rental) {
    return (
      <div className={m.body}>
        <h1 className={m.h1}>فحص السيارة</h1>
        <Blank
          title="لا يوجد محضر أضرار"
          hint="احجز سيارة، ثم سجّل الأضرار عند الاستلام وقبل الإرجاع."
          action={
            <Link to={href('browse')} go={() => go('browse')} className={m.primary}>
              اعرض السيارات
            </Link>
          }
        />
      </div>
    );
  }

  const car = findCar(rental.carId);
  const shown = phase === 'pickup' ? rental.marks.filter((x) => x.phase === 'pickup') : rental.marks;
  const add = (x: number, y: number, zoneName: string) => {
    if (locked) return;
    const mark: Mark = { id: uid(), phase, x, y, zone: zoneName, kind };
    patch({ marks: [...rental.marks, mark], inspected: { ...rental.inspected, [phase]: false } });
    setRemoved(null);
  };
  const addFromList = () => {
    const z = zones.find((v) => v.id === zone) ?? zones[0];
    // إزاحة صغيرة حتى لا تتراكب علامات المنطقة الواحدة
    const n = rental.marks.filter((v) => v.zone === z.name).length;
    add(z.x + ((n % 3) - 1) * (n ? 14 : 0), z.y + Math.floor(n / 3) * 16, z.name);
  };
  const remove = (mark: Mark) => {
    patch({ marks: rental.marks.filter((v) => v.id !== mark.id), inspected: { ...rental.inspected, [mark.phase]: false } });
    setRemoved(mark);
  };

  return (
    <div className={m.body}>
      <header className={m.rentalHead}>
        <h1 className={m.h1}>فحص السيارة</h1>
        {car && <Plate car={car} />}
      </header>
      <div className={m.phases} role="group" aria-label="مرحلة الفحص">
        {(['pickup', 'return'] as const).map((p) => (
          <button key={p} type="button" aria-pressed={phase === p} onClick={() => setPhase(p)}>
            {phaseLabel[p]}
            {rental.inspected[p] && <Icon name="check" size={16} />}
            {rental.inspected[p] && <span className={m.srOnly}>، محفوظ</span>}
          </button>
        ))}
      </div>
      <p className={m.hint}>
        {locked ? 'محضر الاستلام محفوظ ولا يُعدّل. سجّل أي ضرر جديد قبل الإرجاع.' : 'اختر نوع الضرر ثم المس مكانه على الرسم.'}
        {phase === 'return' && ' علامات الاستلام تظهر مفرغة للمقارنة.'}
      </p>
      {!locked && (
        <fieldset className={m.kinds}>
          <legend>نوع الضرر</legend>
          {damageKinds.map((k) => (
            <label key={k}>
              <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />
              <span>{k}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className={m.pad}>
        <span aria-hidden="true">جانب السائق</span>
        <Outline marks={shown} phase={phase} onTap={(x, y) => add(x, y, zoneAt(x, y))} />
        <span aria-hidden="true">جانب الراكب</span>
      </div>
      {!locked && (
        <div className={m.addRow}>
          <select aria-label="موضع الضرر" value={zone} onChange={(e) => setZone(e.target.value)}>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
          <button type="button" className={m.btn} onClick={addFromList}>
            <Icon name="plus" />
            أضف علامة
          </button>
        </div>
      )}

      {removed && (
        <div className={m.undo} role="status">
          <span>
            حُذفت علامة {removed.kind} في {removed.zone}
          </span>
          <button
            type="button"
            className={m.textBtn}
            onClick={() => {
              patch({ marks: [...rental.marks, removed], inspected: { ...rental.inspected, [removed.phase]: false } });
              setRemoved(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}

      {shown.length === 0 ? (
        <Blank title="لا توجد علامات" hint={locked ? undefined : 'السيارة سليمة: احفظ الفحص كما هو.'} />
      ) : (
        <div className={m.scrollX}>
          <table className={m.marks}>
            <caption className={m.srOnly}>علامات الأضرار بأرقامها على الرسم</caption>
            <thead>
              <tr>
                <th scope="col">الرقم</th>
                <th scope="col">الضرر</th>
                <th scope="col">سُجّل</th>
                <th scope="col">
                  <span className={m.srOnly}>حذف</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((mk, i) => (
                <tr key={mk.id}>
                  <td>
                    <i className={mk.phase === phase ? m.tagNow : m.tagOld}>{i + 1}</i>
                  </td>
                  <td>
                    {mk.kind} في {mk.zone}
                  </td>
                  <td>{phaseLabel[mk.phase]}</td>
                  <td>
                    {mk.phase === phase && !locked && (
                      <button type="button" aria-label={`حذف العلامة ${i + 1}: ${mk.kind} في ${mk.zone}`} onClick={() => remove(mk)}>
                        <Icon name="trash" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <button type="button" className={m.btn} onClick={() => copyText(damageText(rental.code, rental.carId, rental.from, rental.marks), 'نُسخ محضر الأضرار', show)}>
        نسخ محضر الأضرار
      </button>
      <button
        type="button"
        className={m.primary}
        disabled={rental.inspected[phase]}
        onClick={() => {
          patch({ inspected: { ...rental.inspected, [phase]: true } });
          show(phase === 'pickup' ? 'حُفظ فحص الاستلام' : 'حُفظ فحص الإرجاع');
          go('rental');
        }}
      >
        {rental.inspected[phase] ? 'الفحص محفوظ' : 'حفظ الفحص'}
      </button>
    </div>
  );
}

const titles: Record<Page, string> = { browse: 'السيارات', car: 'تفاصيل السيارة', book: 'الحجز', rental: 'إيجاري', inspect: 'فحص السيارة' };

export default function Miftah() {
  const { page, param, go, href } = useRoute('miftah', pages, 'browse');
  const [search, setSearch] = usePersisted<SearchState>('miftah:search', seedSearch);
  const [chosen, setChosen] = usePersisted<Record<string, string>>('miftah:paint', {});
  const [pick, setPick] = usePersisted('miftah:pick', '');
  const [rental, setRental] = usePersisted<Rental | null>('miftah:rental', null);
  const [history, setHistory] = usePersisted<Past[]>('miftah:rentals', seedHistory);
  const [toast, show] = useToast();
  const [modal, setModal] = useState<'extend' | 'return' | 'cancel' | null>(null);
  // a saved search goes stale overnight: move it to today and keep its length
  useEffect(() => {
    if (search.from >= todayIso()) return;
    const length = Math.min(30, Math.max(1, daysBetween(search.from, search.to) || 3));
    setSearch({ ...search, from: todayIso(), to: addDays(todayIso(), length) });
  }, []);
  // banner action: drop the seeded past rentals, keep the visitor's own
  useStartBlank(() => {
    const seeded = new Set(seedHistory().map((h) => h.code));
    setHistory((all) => all.filter((h) => !seeded.has(h.code)));
  });
  const rentedCar = rental ? findCar(rental.carId) : undefined;
  useTitle(`${titles[page]} | مفتاح`);

  const patch = (p: Partial<Rental>) => setRental((r) => (r ? { ...r, ...p } : r));
  const book = (r: Rental) => {
    setRental(r);
    setPick('');
    show(`تأكد الحجز ${r.code}`);
    go('rental');
  };
  const giveBack = () => {
    const car = rental && findCar(rental.carId);
    if (!rental || !car) return;
    const lateDays = Math.max(0, daysBetween(rental.to, todayIso()));
    const bill = makeBill(car, daysBetween(rental.from, rental.to), rental.insurance, rental.extras, lateDays);
    const { code, branch, from, to, driver, insurance, extras, marks } = rental;
    const held = !!holdReason(marks);
    setHistory((all) => [{ code, carId: car.id, branch, from, to, driver, insurance, extras, bill, marks }, ...all]);
    setRental(null);
    setModal(null);
    show(`أُرجعت السيارة. مبلغ الضمان ${sar(car.deposit)} ${held ? 'محجوز للمراجعة' : 'قيد الرد'}`);
  };

  const again = (h: Past) => {
    const length = Math.max(1, daysBetween(h.from, h.to));
    setSearch({ branch: h.branch, from: todayIso(), to: addDays(todayIso(), length) });
    go('car', h.carId);
  };

  const nav = { go, href };
  const lost = (title: string, hint: string) => (
    <div className={m.body}>
      <h1 className={m.h1}>{title}</h1>
      <Blank
        title={hint}
        action={
          <Link to={href('browse')} go={() => go('browse')} className={m.primary}>
            اعرض السيارات
          </Link>
        }
      />
    </div>
  );

  const renderPage = () => {
    switch (page) {
      case 'browse':
        return <BrowsePage search={search} setSearch={setSearch} chosen={chosen} {...nav} />;
      case 'car': {
        const car = findCar(param);
        if (!car) return lost('سيارة غير موجودة', 'اختر سيارة من القائمة');
        return (
          <CarPage
            key={car.id}
            car={car}
            search={search}
            chosen={chosen}
            setPaint={(id) => setChosen((all) => ({ ...all, [car.id]: id }))}
            busy={!!rental}
            onBook={() => {
              setPick(car.id);
              go('book');
            }}
            {...nav}
          />
        );
      }
      case 'book': {
        const car = findCar(pick);
        if (rental) return lost('الحجز', 'أرجع سيارتك الحالية أولًا');
        if (!car || dateError(search) || !car.at.includes(search.branch)) return lost('الحجز', 'اختر سيارة وتاريخًا صالحًا أولًا');
        return <BookPage car={car} paint={paintOf(car, chosen)} search={search} onDone={book} {...nav} />;
      }
      case 'rental':
        return <RentalPage rental={rental} history={history} patch={patch} onExtend={() => setModal('extend')} onAskReturn={() => setModal('return')} show={show} onAskCancel={() => setModal('cancel')} onAgain={again} {...nav} />;
      case 'inspect':
        return <InspectPage key={param} rental={rental} initial={param === 'return' || rental?.inspected.pickup ? 'return' : 'pickup'} patch={patch} show={show} {...nav} />;
    }
  };

  const tab: Page = page === 'car' || page === 'book' ? 'browse' : page;

  return (
    <PhoneStage
      className={m.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <nav className={m.nav} aria-label="أقسام التطبيق">
          {(
            [
              { id: 'browse', label: 'السيارات' },
              { id: 'rental', label: rental ? 'إيجاري (1)' : 'إيجاري' },
              { id: 'inspect', label: 'الفحص' },
            ] as const
          ).map((item) => (
            <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={tab === item.id}>
              {item.label}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {page === 'rental' && modal === 'extend' && rental && rentedCar && (
            <ExtendSheet
              rental={rental}
              car={rentedCar}
              onClose={() => setModal(null)}
              onConfirm={(added) => {
                patch({ to: addDays(rental.to, added), extendedDays: rental.extendedDays + added });
                setModal(null);
                show(`مُدِّد الإيجار إلى ${gDate(addDays(rental.to, added))}`);
              }}
            />
          )}
          {page === 'rental' && modal === 'cancel' && rental && (
            <Dialog title="ألغِ الحجز" onClose={() => setModal(null)}>
              <p>
                يُلغى الحجز <span className={s.num}>{rental.code}</span> ولا تُحتسب رسوم.
              </p>
              <div className={m.actions}>
                <button
                  type="button"
                  className={m.primary}
                  onClick={() => {
                    setRental(null);
                    setModal(null);
                    show(`أُلغي الحجز ${rental.code}`);
                  }}
                >
                  ألغِ الحجز
                </button>
                <button type="button" className={m.btn} onClick={() => setModal(null)}>
                  رجوع
                </button>
              </div>
            </Dialog>
          )}
          {page === 'rental' && modal === 'return' && rental && rentedCar && (
            <ReturnDialog
              car={rentedCar}
              rental={rental}
              onClose={() => setModal(null)}
              onReturn={giveBack}
              onInspect={() => {
                setModal(null);
                go('inspect', 'return');
              }}
            />
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {renderPage()}
    </PhoneStage>
  );
}
