import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-kufi-arabic/800.css';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import m from './maarid.module.css';

/* ───────── البيانات ───────── */
const pages = ['browse', 'car', 'compare', 'sell', 'mine'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

const bodies = { sedan: 'سيدان', suv: 'دفع رباعي', hatch: 'هاتشباك', pickup: 'بيك أب' } as const;
type Body = keyof typeof bodies;

type Zone =
  | 'front' | 'engine' | 'glass' | 'roof' | 'cabin' | 'trunk' | 'rear'
  | 'doorR' | 'doorL' | 'tireFR' | 'tireFL' | 'tireRR' | 'tireRL';
type Level = 'ok' | 'note' | 'fault' | 'none';
type Issue = 'note' | 'fault';
type Group = 'engine' | 'body' | 'cabin' | 'tires' | 'electric';

const zones: Record<Zone, { label: string; group: Group; x: number; y: number; ok: string }> = {
  front: { label: 'الصدام الأمامي', group: 'body', x: 50, y: 6, ok: 'لا خدوش ولا إعادة دهان.' },
  engine: { label: 'المحرك وناقل الحركة', group: 'engine', x: 50, y: 19, ok: 'لا تسريب، وصوت المحرك منتظم.' },
  glass: { label: 'الزجاج والأنوار', group: 'electric', x: 50, y: 32, ok: 'الزجاج سليم وكل الأنوار تعمل.' },
  roof: { label: 'السقف والهيكل', group: 'body', x: 50, y: 45, ok: 'سماكة الدهان ضمن الطبيعي.' },
  cabin: { label: 'المقصورة والمكيف', group: 'cabin', x: 50, y: 59, ok: 'المقاعد نظيفة والمكيف يبرّد جيداً.' },
  trunk: { label: 'البطارية والكهرباء', group: 'electric', x: 50, y: 80, ok: 'البطارية وشاحنها بحالة جيدة.' },
  rear: { label: 'الصدام الخلفي', group: 'body', x: 50, y: 93, ok: 'لا آثار صدمات.' },
  doorR: { label: 'أبواب الجانب الأيمن', group: 'body', x: 84, y: 49, ok: 'الأبواب مستقيمة ودهانها أصلي.' },
  doorL: { label: 'أبواب الجانب الأيسر', group: 'body', x: 16, y: 49, ok: 'الأبواب مستقيمة ودهانها أصلي.' },
  tireFR: { label: 'الإطار الأمامي الأيمن', group: 'tires', x: 84, y: 22, ok: 'عمق النقشة جيد.' },
  tireFL: { label: 'الإطار الأمامي الأيسر', group: 'tires', x: 16, y: 22, ok: 'عمق النقشة جيد.' },
  tireRR: { label: 'الإطار الخلفي الأيمن', group: 'tires', x: 84, y: 76, ok: 'عمق النقشة جيد.' },
  tireRL: { label: 'الإطار الخلفي الأيسر', group: 'tires', x: 16, y: 76, ok: 'عمق النقشة جيد.' },
};
const zoneIds = Object.keys(zones) as Zone[];
const groups: Record<Group, string> = { engine: 'المحرك', body: 'الهيكل والدهان', cabin: 'المقصورة', tires: 'الإطارات', electric: 'الكهرباء' };
const groupIds = Object.keys(groups) as Group[];
const levels: Record<Level, { label: string; mark: string }> = {
  ok: { label: 'سليم', mark: '✓' },
  note: { label: 'ملاحظة', mark: '!' },
  fault: { label: 'يحتاج إصلاح', mark: '×' },
  none: { label: 'لم تُفحص', mark: '·' },
};

interface Finding {
  zone: Zone;
  level: Issue;
  text: string;
}
interface Car {
  id: string;
  ref: string;
  listed: string;
  name: string;
  year: number;
  body: Body;
  price: number;
  km: number;
  city: string;
  paint: string;
  paintName: string;
  gear: string;
  engine: string;
  owners: number;
  phone: string;
  notes: string;
  /** Zones the inspection recorded; empty means the car was never inspected. */
  checked: Zone[];
  inspectedOn: string;
  inspector?: string;
  reportNo?: string;
  findings: Finding[];
}

const f = (zone: Zone, level: Issue, text: string): Finding => ({ zone, level, text });
const car = (
  id: string, ref: number, days: number, name: string, year: number, body: Body, price: number, km: number, city: string,
  paint: string, paintName: string, engine: string, owners: number, phone: string, findings: Finding[], extra?: Partial<Car>,
): Car => ({
  id, ref: `MR-${ref}`, listed: addDays(todayIso(), -days), name, year, body, price, km, city, paint, paintName,
  gear: 'أوتوماتيك', engine, owners, phone, notes: '', checked: zoneIds, inspectedOn: addDays(todayIso(), -(days + 2)), findings, ...extra,
});

const inspectors = ['سلطان العتيبي', 'ماجد الشهري', 'يزيد القحطاني'];
const stock: Car[] = ([
  car('rimal-s5', 24817, 2, 'تويوتا كامري GLE', 2022, 'sedan', 67900, 41183, 'الرياض', '#b91c3c', 'أحمر', '2.5 لتر', 1, '0551840372', [f('doorR', 'note', 'خدش 8 سم، الباب الخلفي الأيمن، يزول بالتلميع.')]),
  car('sarab-x7', 24796, 9, 'نيسان باترول SE تيتانيوم', 2021, 'suv', 113500, 92640, 'جدة', '#1e3a5f', 'كحلي', '4.0 لتر', 2, '0504417896', [f('front', 'note', 'رش تجميلي على الصدام الأمامي، باقي البدي صبغ وكالة.'), f('tireFL', 'note', 'الأمامي الأيسر 3.1 مم، إنتاج 2022.'), f('tireFR', 'note', 'الأمامي الأيمن 3.4 مم، إنتاج 2022.')]),
  car('nada-gx', 24803, 6, 'هيونداي أكسنت سمارت', 2023, 'sedan', 48750, 18812, 'الدمام', '#e5e7eb', 'أبيض لؤلؤي', '1.6 لتر', 1, '0538265014', []),
  car('wadi-t', 24702, 31, 'تويوتا هايلوكس غمارتين', 2019, 'pickup', 56000, 154380, 'بريدة', '#8a6d3b', 'ذهبي رملي', '2.7 لتر', 3, '0567092451', [f('engine', 'fault', 'تهريب زيت من غطاء المكينة، يغيّر الوجه.'), f('rear', 'fault', 'اعوجاج 4 سم في الصدام الخلفي، يحتاج سمكرة.'), f('cabin', 'note', 'شق 5 سم في جلد مقعد السائق.'), f('tireRL', 'note', 'الخلفي الأيسر 2.2 مم، يبدّل قريباً.')], { gear: 'عادي' }),
  car('rimal-s3', 24688, 38, 'هيونداي إلنترا', 2020, 'sedan', 42300, 98725, 'المدينة المنورة', '#475569', 'رمادي', '1.6 لتر', 2, '0592318870', [f('glass', 'note', 'نقرة 4 مم أسفل الزجاج الأمامي جهة الراكب.'), f('trunk', 'fault', 'البطارية 11.8 فولت، تحتاج تبديل.')]),
  car('sarab-x3', 24781, 13, 'كيا سبورتاج', 2022, 'suv', 78400, 37460, 'الرياض', '#f1f5f9', 'أبيض', '2.0 لتر', 1, '0546603129', [f('doorL', 'note', 'طعجة 3 سم، الباب الأيسر، شفط بدون رش.')]),
  car('shihab-r', 24809, 4, 'مازدا 6', 2024, 'sedan', 97250, 9415, 'الخبر', '#111827', 'أسود', '2.5 لتر', 1, '0503957742', [], { checked: [], inspectedOn: '' }),
  car('nada-mini', 24655, 47, 'كيا بيكانتو', 2018, 'hatch', 26800, 121090, 'أبها', '#2563eb', 'أزرق', '1.25 لتر', 3, '0559024681', [f('roof', 'note', 'بهتان دهان 30 سم في السقف.'), f('cabin', 'fault', 'المكيف ضعيف، يحتاج تعبئة وفحص تهريب.'), f('tireRR', 'fault', 'تشقق في الخلفي الأيمن، يبدّل.')]),
  car('wadi-4x', 24764, 17, 'فورد رينجر', 2023, 'pickup', 103900, 28940, 'تبوك', '#166534', 'أخضر داكن', '2.0 لتر تيربو', 1, '0531776205', [f('front', 'note', 'نقرات حصى على الكبوت، أقل من 5 مم.')]),
  car('wadi-l', 24741, 22, 'ميتسوبيشي L200 غمارتين ديزل دبل 4×4', 2017, 'pickup', 52600, 213540, 'حائل', '#f1f5f9', 'أبيض', '', 2, '', [], { gear: 'عادي', checked: [], inspectedOn: '', notes: 'على السوم، القير والدبل شغالين.' }),
] as Car[]).map((c, i) => (c.checked.length ? { ...c, inspector: inspectors[(i * 2) % 3], reportNo: `F-${3187 + i * 17}` } : c));

interface Drive {
  id: string;
  car: string;
  name: string;
  phone: string;
  date: string;
  slot: number;
}

interface Terms {
  down: number;
  months: number;
  rate: number;
}
interface Filters {
  q: string;
  body: Body | 'all';
  city: string;
  max: number;
  sort: string;
}
/** max 0 means no price cap */
const noFilters: Filters = { q: '', body: 'all', city: 'all', max: 0, sort: 'score' };

/* ───────── الحسابات ───────── */
const groupScore = (c: Car, g: Group) =>
  Math.max(40, 100 - c.findings.filter((x) => zones[x.zone].group === g).reduce((sum, x) => sum + (x.level === 'fault' ? 24 : 7), 0));
const groupChecked = (c: Car, g: Group) => c.checked.some((z) => zones[z].group === g);
const hasFault = (c: Car) => c.findings.some((x) => x.level === 'fault');
const complete = (c: Car) => c.checked.length === zoneIds.length;
const score = (c: Car) => {
  const done = groupIds.filter((g) => groupChecked(c, g));
  if (!done.length) return 0;
  const avg = Math.round(done.reduce((sum, g) => sum + groupScore(c, g), 0) / done.length);
  return hasFault(c) ? Math.min(avg, 79) : avg;
};
const grade = (c: Car) => {
  if (hasFault(c)) return 'تحتاج إصلاح';
  if (!complete(c)) return 'فحص غير مكتمل';
  const n = score(c);
  return n >= 97 ? 'ممتازة' : n >= 92 ? 'جيدة جداً' : n >= 85 ? 'جيدة' : 'مقبولة';
};
const levelOf = (c: Car, z: Zone): Level => c.findings.find((x) => x.zone === z)?.level ?? (c.checked.includes(z) ? 'ok' : 'none');
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
const adText = (c: Car) =>
  [
    `${c.name} ${c.year}`,
    `الممشى: ${fmt(c.km)} كم`,
    `السعر: ${sar(c.price)}`,
    `المدينة: ${c.city}`,
    `القير: ${c.gear}`,
    ...(c.checked.length ? [`الفحص: ${grade(c)}`, ...c.findings.map((x) => `- ${x.text}`)] : ['لم تُفحص']),
    ...(c.notes ? [c.notes] : []),
    `رقم الإعلان: ${c.ref}`,
  ].join('\n');
const monthly = (amount: number, rate: number, months: number) => {
  const r = rate / 100 / 12;
  return r === 0 ? amount / months : (amount * r) / (1 - Math.pow(1 + r, -months));
};
const phoneOk = (v: string) => /^05\d{8}$/.test(v.replace(/\s/g, ''));

/* ───────── الرسوم ───────── */
const shapes: Record<Body, { body: string; glass: string }> = {
  sedan: { body: 'M8 62V50q2-9 18-11l30-3 24-18q6-4 14-4h38q9 0 16 6l20 17 24 4q12 3 12 14v7z', glass: 'M64 36 84 22q4-3 10-3h18v17zM118 19h14q7 0 12 4l16 13h-42z' },
  suv: { body: 'M10 62V40q1-8 12-9l30-3 20-16q4-4 12-4h82q9 0 13 8l11 22q12 3 12 12v12z', glass: 'M60 29 77 15q3-2 8-2h30v16zM122 13h44q5 0 8 5l6 11h-58z' },
  hatch: { body: 'M20 62V48q3-9 18-11l20-3 26-20q5-4 14-4h52q10 0 16 8l18 24q6 4 6 12v8z', glass: 'M66 34 89 17q4-3 9-3h20v20zM125 14h24q7 0 11 6l11 14h-46z' },
  pickup: { body: 'M8 62V46q2-8 16-9l26-3 20-19q4-4 11-4h38q8 0 9 9l2 18h70q6 0 6 6v18z', glass: 'M59 34 74 19q3-3 8-3h15v18zM103 16h16q5 0 6 6l1 12h-23z' },
};

function CarArt({ body, paint, label }: { body: Body; paint: string; label?: string }) {
  const shape = shapes[body];
  return (
    <svg className={m.art} viewBox="0 0 220 84" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={shape.body} fill={paint} stroke="#111111" strokeWidth="1.5" strokeLinejoin="round" />
      <path d={shape.glass} fill="#dfe3e2" stroke="#111111" strokeWidth="1" />
      {[52, 170].map((x) => (
        <g key={x}>
          <circle cx={x} cy="62" r="15" fill="#111111" stroke="#fff" strokeWidth="2" />
          <circle cx={x} cy="62" r="6.5" fill="#cfc8b8" />
        </g>
      ))}
    </svg>
  );
}

function Mark({ level, n }: { level: Level; n?: number }) {
  return (
    <i className={`${m.mark} ${m[level]}`} aria-hidden="true">
      <b>{n ?? levels[level].mark}</b>
    </i>
  );
}

/** One-line empty state with an optional action. */
function Nothing({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={m.empty}>
      <p>
        <b>{title}</b> {hint}
      </p>
      {action}
    </div>
  );
}

/** Native modal dialog: focus trap and Escape come with the element. */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // layout effect, so close() runs while the node is still attached and focus returns to the opener
  useLayoutEffect(() => {
    const node = ref.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={m.dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={m.dialogBody}>
        <h3>{title}</h3>
        {children}
      </div>
    </dialog>
  );
}

/* ───────── تقرير الفحص ───────── */
type Record_ = (zone: Zone, level: Exclude<Level, 'none'>, text: string) => void;

function ZoneEditor({ zone, level, text, onRecord }: { zone: Zone; level: Level; text: string; onRecord: Record_ }) {
  const [draft, setDraft] = useState(text);
  const [error, setError] = useState(false);
  const save = (l: Exclude<Level, 'none'>) => {
    if (l !== 'ok' && !draft.trim()) return setError(true);
    setError(false);
    if (l === 'ok') setDraft('');
    onRecord(zone, l, draft.trim());
  };
  return (
    <div className={m.editor}>
      <label className={m.field}>
        الملاحظة
        <input className={m.input} value={draft} maxLength={120} onChange={(e) => setDraft(e.target.value)} placeholder="طعجة 3 سم، الباب الأيسر" aria-invalid={error} />
        {error && <span className={m.error}>اكتب المكان والمقاس.</span>}
      </label>
      <div className={m.chips} role="group" aria-label="نتيجة الفحص">
        {(['ok', 'note', 'fault'] as const).map((l) => (
          <button key={l} type="button" aria-pressed={level === l} onClick={() => save(l)}>
            {levels[l].label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Scorecard({ car: c, onRecord }: { car: Car; onRecord?: Record_ }) {
  const [zone, setZone] = useState<Zone>(c.findings[0]?.zone ?? 'engine');
  const total = score(c);
  const count = (l: Level) => zoneIds.filter((z) => levelOf(c, z) === l).length;
  const current = c.findings.find((x) => x.zone === zone);
  const note = (z: Zone) => c.findings.find((x) => x.zone === z)?.text ?? (c.checked.includes(z) ? zones[z].ok : 'لم تُفحص');

  return (
    <section className={m.inspect} aria-label="تقرير الفحص">
      <header className={m.inspectHead}>
        <div className={m.headRow}>
          <h2>تقرير الفحص</h2>
          <button type="button" className={m.print} onClick={() => window.print()}>اطبع التقرير</button>
        </div>
        <dl className={m.sheetMeta}>
          {c.reportNo && (
            <div><dt>رقم التقرير</dt><dd className={m.num}>{c.reportNo}</dd></div>
          )}
          {c.inspectedOn && (
            <div><dt>تاريخ الفحص</dt><dd>{longDate(c.inspectedOn)}</dd></div>
          )}
          {c.inspector && (
            <div><dt>الفاحص</dt><dd>{c.inspector}</dd></div>
          )}
          <div><dt>النقاط المفحوصة</dt><dd className={m.num}>{c.checked.length} من {zoneIds.length}</dd></div>
          <div className={m.total}>
            <dt>الدرجة</dt>
            <dd>
              {c.checked.length ? <><strong className={m.num}>{total}</strong> من 100، {grade(c)}</> : 'لم تُفحص'}
            </dd>
          </div>
        </dl>
      </header>
      <div className={m.inspectBody}>
        <div className={m.side}>
          <div className={m.diagram}>
            <svg viewBox="0 0 280 520" aria-hidden="true">
              {[[34, 80], [218, 80], [34, 362], [218, 362]].map(([x, y]) => (
                <rect key={`${x}-${y}`} x={x} y={y} width="28" height="70" fill="#111111" />
              ))}
              <path d="M140 8c48 0 86 12 90 55l6 100v220l-8 95c-6 30-44 34-88 34s-82-4-88-34l-8-95V163l6-100C54 20 92 8 140 8z" className={m.shell} />
              <path d="M74 150q66-28 132 0l-12 52H86zM86 355h108l10 45q-64 22-128 0zM68 190l14 22v132l-14 30zM212 190l-14 22v132l14 30z" className={m.pane} />
            </svg>
            {zoneIds.map((z, i) => (
              <button
                key={z}
                type="button"
                className={m.point}
                style={{ left: `${zones[z].x}%`, top: `${zones[z].y}%` }}
                aria-pressed={zone === z}
                aria-label={`${i + 1}. ${zones[z].label}: ${levels[levelOf(c, z)].label}`}
                onClick={() => setZone(z)}
              >
                <Mark level={levelOf(c, z)} n={i + 1} />
              </button>
            ))}
          </div>
          <ul className={m.legend}>
            {(Object.keys(levels) as Level[]).map((l) => (
              <li key={l}>
                <Mark level={l} /> {levels[l].label} <span className={m.num}>{count(l)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={m.sheet}>
          <ol className={m.points}>
            {zoneIds.map((z, i) => (
              <li key={z}>
                <button type="button" className={m.line} aria-pressed={zone === z} onClick={() => setZone(z)}>
                  <span className={m.num}>{i + 1}</span>
                  <b>{zones[z].label}</b>
                  <span className={m.result}>
                    <Mark level={levelOf(c, z)} /> {levels[levelOf(c, z)].label}
                  </span>
                  <span className={m.remark}>{note(z)}</span>
                </button>
                {onRecord && zone === z && <ZoneEditor zone={z} level={levelOf(c, z)} text={current?.text ?? ''} onRecord={onRecord} />}
              </li>
            ))}
          </ol>
          <dl className={m.grades}>
            {groupIds.map((g) => (
              <div key={g}>
                <dt>{groups[g]}</dt>
                <dd className={m.num}>{groupChecked(c, g) ? groupScore(c, g) : 'لم تُفحص'}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

/* ───────── حاسبة التمويل ───────── */
function Finance({ price, terms, onTerms }: { price: number; terms: Terms; onTerms: (t: Terms) => void }) {
  const { down, months, rate } = terms;
  const setDown = (v: number) => onTerms({ ...terms, down: v });
  const setMonths = (v: number) => onTerms({ ...terms, months: v });
  const setRate = (v: number) => onTerms({ ...terms, rate: v });
  const loan = price * (1 - down / 100);
  const pay = monthly(loan, rate, months);
  return (
    <section className={`${m.section} ${m.finance}`} aria-label="حاسبة التمويل">
      <h2>حاسبة التمويل</h2>
      <label className={m.range}>
        <span>
          الدفعة الأولى <b className={m.num}>{down}%، {sar(Math.round((price * down) / 100))}</b>
        </span>
        <input type="range" min={0} max={60} step={5} value={down} onChange={(e) => setDown(Number(e.target.value))} />
      </label>
      <div className={m.chips} role="group" aria-label="مدة التمويل بالأشهر">
        {[12, 24, 36, 48, 60].map((n) => (
          <button key={n} type="button" aria-pressed={months === n} onClick={() => setMonths(n)}>
            {n} شهراً
          </button>
        ))}
      </div>
      <label className={m.range}>
        <span>
          هامش الربح السنوي المفترض <b className={m.num}>{rate.toFixed(1)}%</b>
        </span>
        <input type="range" min={2} max={9} step={0.5} value={rate} onChange={(e) => setRate(Number(e.target.value))} />
      </label>
      <div className={m.pay}>
        <span>القسط الشهري التقريبي</span>
        <strong className={m.num}>{sar(Math.round(pay))}</strong>
        <small>
          إجمالي ما تدفعه {sar(Math.round(pay * months + price - loan))}. تقدير للتوضيح وليس عرض تمويل.
        </small>
      </div>
    </section>
  );
}

/* ───────── حجز تجربة القيادة ───────── */
const slots = [600, 720, 960, 1080, 1200];

function Booking({ car: c, taken, onClose, onSave }: { car: Car; taken: Drive[]; onClose: () => void; onSave: (d: Drive) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState(addDays(todayIso(), 1));
  const [slot, setSlot] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const busy = (t: number) => taken.some((d) => d.car === c.id && d.date === date && d.slot === t);
  const errors = {
    name: name.trim().length < 3 ? 'اكتب اسمك (3 أحرف على الأقل).' : '',
    phone: phoneOk(phone) ? '' : 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام.',
    date: date > todayIso() && date <= addDays(todayIso(), 30) ? '' : 'اختر يوماً خلال الثلاثين يوماً القادمة.',
    slot: slot === null || busy(slot) ? 'اختر وقتاً متاحاً.' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean) || slot === null) return;
    run(() => onSave({ id: uid(), car: c.id, name: name.trim(), phone: phone.replace(/\s/g, ''), date, slot }));
  };
  return (
    <Modal title={`تجربة قيادة ${c.name}`} onClose={onClose}>
      <form className={m.stack} onSubmit={submit} noValidate>
        <label className={m.field}>
          الاسم
          <input className={m.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} autoComplete="off" />
          {tried && errors.name && <span className={m.error}>{errors.name}</span>}
        </label>
        <label className={m.field}>
          رقم الجوال
          <input className={m.input} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !!errors.phone} autoComplete="off" />
          {tried && errors.phone && <span className={m.error}>{errors.phone}</span>}
        </label>
        <label className={m.field}>
          اليوم
          <input className={m.input} type="date" min={addDays(todayIso(), 1)} max={addDays(todayIso(), 30)} value={date} onChange={(e) => setDate(e.target.value)} />
          {tried && errors.date && <span className={m.error}>{errors.date}</span>}
        </label>
        <div className={m.chips} role="group" aria-label="الوقت">
          {slots.map((t) => (
            <button key={t} type="button" disabled={busy(t)} aria-pressed={slot === t} onClick={() => setSlot(t)}>
              {timeLabel(t)}{busy(t) && ' (محجوز)'}
            </button>
          ))}
        </div>
        {tried && errors.slot && <span className={m.error}>{errors.slot}</span>}
        <button type="submit" className={m.primary} disabled={pending}>
          {pending ? 'يجري الحجز…' : 'احجز'}
        </button>
      </form>
    </Modal>
  );
}

/* ───────── بطاقة سيارة ───────── */
interface PickProps {
  compare: string[];
  saved: string[];
  toggleCompare: (id: string) => void;
  toggleSaved: (id: string) => void;
}

function CarCard({ car: c, href, go, compare, saved, toggleCompare, toggleSaved }: PickProps & { car: Car; href: Href; go: Go }) {
  return (
    <li className={m.row}>
      <div className={m.thumb}>
        <CarArt body={c.body} paint={c.paint} />
      </div>
      <div className={m.info}>
        <Link to={href('car', c.id)} go={() => go('car', c.id)} className={m.title}>
          {c.name} <span className={m.num}>{c.year}</span>
        </Link>
        <p className={m.meta}>
          <span className={m.num}>{fmt(c.km)}</span> كم، {c.city}، {c.gear}، <span className={m.num}>{c.ref}</span>
        </p>
      </div>
      <p className={m.score}>
        {complete(c) ? (
          <>
            <b className={m.num}>{score(c)}</b>
            <small>من 100</small>
          </>
        ) : (
          <small>{c.checked.length ? `فحص ${c.checked.length} من ${zoneIds.length}` : 'لم تُفحص'}</small>
        )}
      </p>
      <strong className={m.price}>{sar(c.price)}</strong>
      <div className={m.actions}>
        <button type="button" className={m.toggle} aria-pressed={compare.includes(c.id)} onClick={() => toggleCompare(c.id)}>
          {compare.includes(c.id) ? 'في المقارنة' : 'قارن'}
        </button>
        <button type="button" className={m.toggle} aria-pressed={saved.includes(c.id)} onClick={() => toggleSaved(c.id)}>
          {saved.includes(c.id) ? 'محفوظة' : 'احفظ'}
        </button>
      </div>
    </li>
  );
}

/* ───────── التصفح ───────── */
function Browse({ cars, href, go, filters, onFilters, ...pick }: PickProps & { cars: Car[]; href: Href; go: Go; filters: Filters; onFilters: (f: Filters) => void }) {
  const { q, body, city, max, sort } = filters;
  const set = (patch: Partial<Filters>) => onFilters({ ...filters, ...patch });
  const list = cars
    .filter((c) => (body === 'all' || c.body === body) && (city === 'all' || c.city === city) && (!max || c.price <= max))
    .filter((c) => `${c.name} ${c.year} ${c.paintName} ${c.ref}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (sort === 'price' ? a.price - b.price : sort === 'km' ? a.km - b.km : (complete(b) ? score(b) : 0) - (complete(a) ? score(a) : 0)));
  const reset = () => onFilters({ ...noFilters, sort });
  return (
    <div className={m.browse}>
      <h1>السيارات المعروضة</h1>
      <div className={m.toolbar}>
      <label className={m.search}>
        <Icon name="search" />
        <span className={m.hidden}>ابحث بالطراز أو السنة أو اللون</span>
        <input type="search" value={q} onChange={(e) => set({ q: e.target.value })} placeholder="كامري، 2022، أبيض" />
      </label>
      <div className={m.filters}>
        <div className={m.chips} role="group" aria-label="نوع الهيكل">
          {(['all', ...Object.keys(bodies)] as (Body | 'all')[]).map((b) => (
            <button key={b} type="button" aria-pressed={body === b} onClick={() => set({ body: b })}>
              {b === 'all' ? 'الكل' : bodies[b]}
            </button>
          ))}
        </div>
        <label className={m.field}>
          المدينة
          <select className={m.input} value={city} onChange={(e) => set({ city: e.target.value })}>
            <option value="all">كل المدن</option>
            {[...new Set(cars.map((c) => c.city))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className={m.field}>
          أعلى سعر
          <select className={m.input} value={max} onChange={(e) => set({ max: Number(e.target.value) })}>
            <option value={0}>بدون حد</option>
            {[40000, 60000, 80000, 100000, 150000, 250000].map((n) => (
              <option key={n} value={n}>{sar(n)}</option>
            ))}
          </select>
        </label>
        <label className={m.field}>
          الترتيب
          <select className={m.input} value={sort} onChange={(e) => set({ sort: e.target.value })}>
            <option value="score">الأعلى في الفحص</option>
            <option value="price">الأقل سعراً</option>
            <option value="km">الأقل ممشى</option>
          </select>
        </label>
      </div>
      </div>
      <p className={m.count} role="status">
        {list.length ? arCount(list.length, 'سيارة واحدة', 'سيارتان', 'سيارات', 'سيارة') : 'لا نتائج'}
      </p>
      {list.length ? (
        <ul className={m.list}>
          {list.map((c) => (
            <CarCard key={c.id} car={c} href={href} go={go} {...pick} />
          ))}
        </ul>
      ) : (
        <Nothing
          title="لا سيارة تطابق بحثك."
          hint="وسّع السعر أو امسح الكلمات."
          action={<button type="button" className={m.primary} onClick={reset}>امسح البحث</button>}
        />
      )}
    </div>
  );
}

/* ───────── صفحة السيارة ───────── */
function CarPage({ car: c, href, go, drives, onBook, own, onRecord, terms, onTerms, notify, compare, saved, toggleCompare, toggleSaved }: PickProps & {
  car: Car; href: Href; go: Go; drives: Drive[]; onBook: () => void; own: boolean; onRecord: Record_;
  terms: Terms; onTerms: (t: Terms) => void; notify: (text: string, tone?: 'ok' | 'err') => void;
}) {
  const mine = drives.filter((d) => d.car === c.id);
  const copy = () => {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(adText(c)))
      .then(() => notify('نُسخ الإعلان'), () => notify('تعذّر النسخ', 'err'));
  };
  return (
    <div className={`${m.page} ${m.report}`}>
      <Link to={href('browse')} go={() => go('browse')} className={m.back}>
        <Icon name="arrowR" size={16} /> كل السيارات
      </Link>
      <div className={m.carHead}>
        <div className={m.showroom}>
          <CarArt body={c.body} paint={c.paint} label={`رسم ${c.name} بلون ${c.paintName}`} />
        </div>
        <div className={m.stack}>
          <h1>{c.name} <span className={m.num}>{c.year}</span></h1>
          <strong className={m.bigPrice}>{sar(c.price)}</strong>
          <dl className={m.specs}>
            <div><dt>رقم الإعلان</dt><dd className={m.num}>{c.ref}</dd></div>
            <div><dt>تاريخ النشر</dt><dd>{longDate(c.listed)}</dd></div>
            <div><dt>الممشى</dt><dd><span className={m.num}>{fmt(c.km)}</span> كم</dd></div>
            <div><dt>المكينة</dt><dd>{c.engine || 'غير محددة'}</dd></div>
            <div><dt>القير</dt><dd>{c.gear}</dd></div>
            <div><dt>اللون</dt><dd>{c.paintName}</dd></div>
            <div><dt>المدينة</dt><dd>{c.city}</dd></div>
            <div><dt>الملاك السابقون</dt><dd><span className={m.num}>{c.owners}</span></dd></div>
          </dl>
          {c.notes && <p className={m.notes}>{c.notes}</p>}
          <div className={m.contact}>
            <button type="button" className={m.toggle} onClick={copy}>انسخ الإعلان</button>
            {c.phone ? (
              <a className={m.toggle} href={`https://wa.me/966${c.phone.slice(1)}?text=${encodeURIComponent(`بخصوص الإعلان ${c.ref}`)}`} target="_blank" rel="noreferrer">واتساب</a>
            ) : (
              <span className={m.meta}>لا يوجد رقم</span>
            )}
          </div>
          <div className={m.headRow}>
            {!own && <button type="button" className={m.primary} onClick={onBook}>احجز تجربة قيادة</button>}
            <button type="button" className={m.toggle} aria-pressed={compare.includes(c.id)} onClick={() => toggleCompare(c.id)}>
              {compare.includes(c.id) ? 'في المقارنة' : 'قارن'}
            </button>
            <button type="button" className={m.toggle} aria-pressed={saved.includes(c.id)} onClick={() => toggleSaved(c.id)}>
              {saved.includes(c.id) ? 'محفوظة' : 'احفظ'}
            </button>
          </div>
          {mine.length > 0 && (
            <p className={m.booked}>
              <Icon name="check" size={16} />
              <span>موعدك: {gDate(mine[0].date)} الساعة {timeLabel(mine[0].slot)}.</span>
              <Link to={href('mine')} go={() => go('mine')}>إدارة المواعيد</Link>
            </p>
          )}
        </div>
      </div>
      {c.checked.length || own ? (
        <Scorecard car={c} onRecord={own ? onRecord : undefined} />
      ) : (
        <Nothing title="هذه السيارة لم تُفحص." hint="افحصها قبل الشراء." />
      )}
      <Finance price={c.price} terms={terms} onTerms={onTerms} />
    </div>
  );
}

/* ───────── المقارنة ───────── */
function Compare({ cars, ids, href, go, remove, add, terms }: { cars: Car[]; ids: string[]; href: Href; go: Go; remove: (id: string) => void; add: (id: string) => void; terms: Terms }) {
  const picked = ids.map((id) => cars.find((c) => c.id === id)).filter((c): c is Car => !!c);
  // a value is "best" only when a single car holds it
  const only = (values: number[], pickOne: (...n: number[]) => number) => {
    const top = pickOne(...values);
    return values.length > 1 && values.filter((v) => v === top).length === 1 ? top : null;
  };
  const low = only(picked.map((c) => c.price), Math.min);
  const lowKm = only(picked.map((c) => c.km), Math.min);
  const top = only(picked.filter(complete).map(score), Math.max);
  const best = (on: boolean, word = 'الأقل') => (on ? <em className={m.best}>{word}</em> : null);
  return (
    <div className={m.page}>
      <h1>قارن حتى ثلاث سيارات</h1>
      {picked.length < 3 && (
        <label className={`${m.field} ${m.adder}`}>
          أضف سيارة
          <select className={m.input} value="" onChange={(e) => e.target.value && add(e.target.value)}>
            <option value="">اختر من المعرض</option>
            {cars.filter((c) => !ids.includes(c.id)).map((c) => (
              <option key={c.id} value={c.id}>{c.name} {c.year}</option>
            ))}
          </select>
        </label>
      )}
      {picked.length === 0 ? (
        <Nothing title="المقارنة فارغة." hint="اختر من القائمة أو من صفحة السيارات." action={<Link to={href('browse')} go={() => go('browse')} className={m.primary}>تصفح السيارات</Link>} />
      ) : (
        <div className={m.scroller} tabIndex={0} role="region" aria-label="جدول المقارنة">
          <table className={m.table}>
            <thead>
              <tr>
                <th scope="col"><span className={m.hidden}>البند</span></th>
                {picked.map((c) => (
                  <th scope="col" key={c.id}>
                    <CarArt body={c.body} paint={c.paint} />
                    <Link to={href('car', c.id)} go={() => go('car', c.id)}>{c.name} {c.year}</Link>
                    <button type="button" className={m.toggle} onClick={() => remove(c.id)} aria-label={`أزل ${c.name} من المقارنة`}>
                      <Icon name="x" size={14} /> إزالة
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row">السعر</th>{picked.map((c) => <td key={c.id}>{sar(c.price)} {best(c.price === low)}</td>)}</tr>
              <tr><th scope="row">قسط {terms.months} شهراً</th>{picked.map((c) => <td key={c.id}>{sar(Math.round(monthly(c.price * (1 - terms.down / 100), terms.rate, terms.months)))}</td>)}</tr>
              <tr><th scope="row">الممشى</th>{picked.map((c) => <td key={c.id}><span className={m.num}>{fmt(c.km)}</span> كم {best(c.km === lowKm)}</td>)}</tr>
              <tr><th scope="row">درجة الفحص</th>{picked.map((c) => <td key={c.id}>{c.checked.length ? <><span className={m.num}>{score(c)}</span> {grade(c)} {best(complete(c) && score(c) === top, 'الأعلى')}</> : 'لم تُفحص'}</td>)}</tr>
              {groupIds.map((g) => (
                <tr key={g}><th scope="row">{groups[g]}</th>{picked.map((c) => <td key={c.id} className={m.num}>{groupChecked(c, g) ? groupScore(c, g) : 'لم تُفحص'}</td>)}</tr>
              ))}
              <tr><th scope="row">المكينة</th>{picked.map((c) => <td key={c.id}>{c.engine || 'غير محددة'}</td>)}</tr>
              <tr><th scope="row">القير</th>{picked.map((c) => <td key={c.id}>{c.gear}</td>)}</tr>
              <tr><th scope="row">المدينة</th>{picked.map((c) => <td key={c.id}>{c.city}</td>)}</tr>
            </tbody>
          </table>
          <p className={m.meta}>القسط بدفعة أولى {terms.down}% وهامش مفترض {terms.rate.toFixed(1)}%.</p>
        </div>
      )}
    </div>
  );
}

/* ───────── معالج بيع السيارة ───────── */
const basePrice: Record<Body, number> = { sedan: 82000, suv: 118000, hatch: 58000, pickup: 105000 };
const conditions = [
  { id: 'great', label: 'ممتازة', hint: 'لا حوادث ولا أعطال', k: 1.05 },
  { id: 'good', label: 'جيدة', hint: 'خدوش بسيطة وصيانة منتظمة', k: 0.96 },
  { id: 'fair', label: 'تحتاج عناية', hint: 'أعطال أو دهان متعدد', k: 0.83 },
] as const;
const paints = [['أبيض', '#f1f5f9'], ['أسود', '#111827'], ['رمادي', '#64748b'], ['أحمر', '#b91c3c'], ['أزرق', '#2563eb']] as const;
const cities = ['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها', 'تبوك'];
const steps = ['السيارة', 'الاستخدام', 'التقدير'];

function Sell({ publish }: { publish: (c: Car) => void }) {
  const thisYear = new Date().getFullYear();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [body, setBody] = useState<Body>('sedan');
  const [year, setYear] = useState(thisYear - 4);
  const [km, setKm] = useState('');
  const [city, setCity] = useState(cities[0]);
  const [paint, setPaint] = useState(0);
  const [cond, setCond] = useState<(typeof conditions)[number]['id']>('good');
  const [asking, setAsking] = useState('');
  const [gear, setGear] = useState('أوتوماتيك');
  const [owners, setOwners] = useState(1);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const kmValue = Number(km);
  const k = conditions.find((c) => c.id === cond)!.k;
  const estimate = Math.round((basePrice[body] * Math.pow(0.91, thisYear - year) * Math.max(0.65, 1 - kmValue / 600000) * k) / 500) * 500;
  const nameError = name.trim().length < 2 ? 'اكتب اسم الطراز.' : '';
  const kmError = km === '' || !Number.isFinite(kmValue) || kmValue < 0 || kmValue > 600000 ? 'أدخل الممشى بين 0 و 600,000 كم.' : '';
  const price = asking === '' ? estimate : Number(asking);
  const priceError = !(price >= 5000 && price <= 500000) ? 'السعر بين 5,000 و 500,000 ر.س.' : '';

  const phoneError = phone && !phoneOk(phone) ? 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام.' : '';

  const next = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if ((step === 0 && nameError) || (step === 1 && kmError)) return;
    if (step < 2) {
      setTried(false);
      setStep(step + 1);
      return;
    }
    if (priceError || phoneError) return;
    run(() =>
      publish({
        id: `mine-${uid()}`, ref: `MR-${24830 + Math.floor(Math.random() * 160)}`, listed: todayIso(), name: name.trim(), year, body, price, km: kmValue, city,
        paint: paints[paint][1], paintName: paints[paint][0], gear, engine: '', owners, phone: phone.replace(/\s/g, ''), notes: notes.trim(),
        checked: [], inspectedOn: '', findings: [],
      }),
    );
  };

  return (
    <div className={`${m.page} ${m.narrow}`}>
      <h1>بيع سيارة</h1>
      <ol className={m.steps}>
        {steps.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className={i < step ? m.done : undefined}>
            <b className={m.num}>{i + 1}</b> {label}
          </li>
        ))}
      </ol>
      <form className={m.form} onSubmit={next} noValidate>
        {step === 0 && (
          <>
            <label className={m.field}>
              اسم الطراز
              <input className={m.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: تويوتا كامري GLE" aria-invalid={tried && !!nameError} />
              {tried && nameError && <span className={m.error}>{nameError}</span>}
            </label>
            <div className={m.bodyPick} role="group" aria-label="نوع الهيكل">
              {(Object.keys(bodies) as Body[]).map((b) => (
                <button key={b} type="button" aria-pressed={body === b} onClick={() => setBody(b)}>
                  <CarArt body={b} paint="#cfc8b8" />
                  {bodies[b]}
                </button>
              ))}
            </div>
            <label className={m.field}>
              سنة الصنع
              <select className={m.input} value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {Array.from({ length: 15 }, (_, i) => thisYear - i).map((y) => <option key={y}>{y}</option>)}
              </select>
            </label>
            <label className={m.field}>
              القير
              <select className={m.input} value={gear} onChange={(e) => setGear(e.target.value)}>
                <option>أوتوماتيك</option>
                <option>عادي</option>
              </select>
            </label>
            <label className={m.field}>
              عدد الملاك السابقين
              <select className={m.input} value={owners} onChange={(e) => setOwners(Number(e.target.value))}>
                {[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          </>
        )}
        {step === 1 && (
          <>
            <label className={m.field}>
              الممشى بالكيلومتر
              <input className={m.input} inputMode="numeric" dir="ltr" value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!kmError} />
              {tried && kmError && <span className={m.error}>{kmError}</span>}
            </label>
            <label className={m.field}>
              المدينة
              <select className={m.input} value={city} onChange={(e) => setCity(e.target.value)}>
                {cities.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className={m.field}>
              اللون
              <select className={m.input} value={paint} onChange={(e) => setPaint(Number(e.target.value))}>
                {paints.map(([label], i) => <option key={label} value={i}>{label}</option>)}
              </select>
            </label>
            <div className={m.conds} role="group" aria-label="حالة السيارة">
              {conditions.map((c) => (
                <button key={c.id} type="button" aria-pressed={cond === c.id} onClick={() => setCond(c.id)}>
                  <b>{c.label}</b>
                  <small>{c.hint}</small>
                </button>
              ))}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <CarArt body={body} paint={paints[paint][1]} label={`${name} ${year}`} />
            <div className={m.estimate}>
              <span>النطاق المتوقع لسعر {name.trim()} {year}</span>
              <strong>{sar(Math.round((estimate * 0.93) / 500) * 500)} إلى {sar(Math.round((estimate * 1.07) / 500) * 500)}</strong>
              <small>حسب فئة الهيكل والسنة والممشى والحالة، وليس تقييماً معتمداً.</small>
            </div>
            <label className={m.field}>
              سعرك المطلوب
              <input className={m.input} inputMode="numeric" dir="ltr" value={asking} placeholder={String(estimate)} onChange={(e) => setAsking(e.target.value.replace(/\D/g, ''))} aria-invalid={!!asking && !!priceError} />
              {priceError && (asking || tried) && <span className={m.error}>{priceError}</span>}
            </label>
            <label className={m.field}>
              رقم الجوال (اختياري)
              <input className={m.input} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !!phoneError} autoComplete="off" />
              {tried && phoneError && <span className={m.error}>{phoneError}</span>}
            </label>
            <label className={m.field}>
              ملاحظات الإعلان
              <textarea className={m.input} rows={3} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="صبغ وكالة، صيانة منتظمة، على السوم" />
            </label>
          </>
        )}
        <div className={m.spread}>
          <button type="button" className={m.toggle} disabled={step === 0 || pending} onClick={() => setStep(step - 1)}>السابق</button>
          <button type="submit" className={m.primary} disabled={pending}>
            {step < 2 ? 'التالي' : pending ? 'يجري النشر…' : 'انشر الإعلان'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ───────── سياراتي ───────── */
function Mine({ cars, drives, listings, href, go, cancel, unlist, ...pick }: PickProps & {
  cars: Car[]; drives: Drive[]; listings: Car[]; href: Href; go: Go; cancel: (d: Drive) => void; unlist: (c: Car) => void;
}) {
  const savedCars = cars.filter((c) => pick.saved.includes(c.id));
  return (
    <div className={m.page}>
      <h1>حسابي</h1>
      <section className={m.section}>
        <h2>مواعيد تجربة القيادة</h2>
        {drives.length === 0 && <Nothing title="لا مواعيد قادمة." hint="احجز من صفحة السيارة." />}
        <ul className={m.rows}>
          {drives.map((d) => {
            const c = cars.find((x) => x.id === d.car);
            return (
              <li key={d.id}>
                <div className={m.grow}>
                  {c ? <Link to={href('car', c.id)} go={() => go('car', c.id)}>{c.name} {c.year}</Link> : <b>إعلان محذوف</b>}
                  <p className={m.meta}>{gDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(d.slot)}، باسم {d.name}</p>
                </div>
                <button type="button" className={m.toggle} onClick={() => cancel(d)}>ألغِ</button>
              </li>
            );
          })}
        </ul>
      </section>
      <section className={m.section}>
        <h2>إعلاناتي</h2>
        {listings.length === 0 && (
          <Nothing title="لا إعلانات." action={<Link to={href('sell')} go={() => go('sell')} className={m.primary}>بيع سيارة</Link>} />
        )}
        <ul className={m.rows}>
          {listings.map((c) => (
            <li key={c.id}>
              <div className={m.grow}>
                <Link to={href('car', c.id)} go={() => go('car', c.id)}>{c.name} {c.year}</Link>
                <p className={m.meta}>{c.ref}، {sar(c.price)}، {c.checked.length ? grade(c) : 'لم تُفحص'}</p>
              </div>
              <button type="button" className={m.danger} onClick={() => unlist(c)}>احذف</button>
            </li>
          ))}
        </ul>
      </section>
      <section className={m.section}>
        <h2>السيارات المحفوظة</h2>
        {savedCars.length ? (
          <ul className={m.list}>
            {savedCars.map((c) => <CarCard key={c.id} car={c} href={href} go={go} {...pick} />)}
          </ul>
        ) : (
          <Nothing title="لا سيارات محفوظة." hint="اضغط «احفظ» على أي سيارة." />
        )}
      </section>
    </div>
  );
}

/* ───────── التطبيق ───────── */
const nav: { id: Page; label: string }[] = [
  { id: 'browse', label: 'السيارات' },
  { id: 'compare', label: 'المقارنة' },
  { id: 'sell', label: 'بيع سيارة' },
  { id: 'mine', label: 'حسابي' },
];

export default function Maarid() {
  const { page, param, go, href } = useRoute('maarid', pages, pages[0]);
  const [storedCompare, setCompare] = usePersisted<string[]>('maarid:compare', []);
  const [saved, setSaved] = usePersisted<string[]>('maarid:saved', []);
  const [drives, setDrives] = usePersisted<Drive[]>('maarid:drives', []);
  const [listings, setListings] = usePersisted<Car[]>('maarid:ads', []);
  const [terms, setTerms] = usePersisted<Terms>('maarid:terms', { down: 20, months: 48, rate: 4.5 });
  const [filters, setFilters] = useState<Filters>(noFilters);
  const [cancelled, setCancelled] = useState<Drive | null>(null);
  useEffect(() => {
    if (!cancelled) return;
    const t = setTimeout(() => setCancelled(null), 8000);
    return () => clearTimeout(t);
  }, [cancelled]);
  // past drives drop off; the nearest one comes first
  const upcoming = drives.filter((d) => d.date >= todayIso()).sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot);
  const record: Record_ = (zone, level, text) =>
    setListings(listings.map((c) => (c.id !== param ? c : {
      ...c,
      checked: c.checked.includes(zone) ? c.checked : [...c.checked, zone],
      inspectedOn: todayIso(),
      findings: [...c.findings.filter((x) => x.zone !== zone), ...(level === 'ok' ? [] : [{ zone, level, text }])],
    })));
  const [booking, setBooking] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Car | null>(null);
  const [toast, show] = useToast();
  const cars = [...listings, ...stock];
  // ids left over from deleted or older ads must not count toward the three slots
  const compare = storedCompare.filter((id) => cars.some((c) => c.id === id));
  const current = page === 'car' ? cars.find((c) => c.id === param) : undefined;
  const bookingCar = cars.find((c) => c.id === booking);

  const title = current ? current.name : page === 'car' ? 'سيارة غير موجودة' : nav.find((n) => n.id === page)!.label;
  useTitle(`${title} | معرض`);

  const addCompare = (id: string) => {
    if (compare.length >= 3) return show('المقارنة تتسع لثلاث سيارات. أزل واحدة أولاً.', 'err');
    setCompare([...compare, id]);
  };
  const pick: PickProps = {
    compare,
    saved,
    toggleCompare: (id) => (compare.includes(id) ? setCompare(compare.filter((x) => x !== id)) : addCompare(id)),
    toggleSaved: (id) => setSaved(saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id]),
  };

  return (
    <div className={m.theme}>
      <header className={m.top}>
        <Link to={href('browse')} go={() => go('browse')} className={m.logo}>
          معرض
        </Link>
        <nav aria-label="أقسام الموقع">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              {n.label}
              {n.id === 'compare' && compare.length > 0 && <b className={m.num}>{compare.length}</b>}
            </Link>
          ))}
        </nav>
      </header>
      <main className={m.main}>
        {page === 'browse' && <Browse cars={cars} href={href} go={go} filters={filters} onFilters={setFilters} {...pick} />}
        {page === 'car' &&
          (current ? (
            <CarPage key={current.id} car={current} href={href} go={go} drives={upcoming} onBook={() => setBooking(current.id)} own={listings.some((c) => c.id === current.id)} onRecord={record} terms={terms} onTerms={setTerms} notify={show} {...pick} />
          ) : (
            <>
              <h1 className={m.hidden}>سيارة غير موجودة</h1>
              <Nothing title="هذه السيارة غير موجودة." hint="ربما حُذف الإعلان." action={<Link to={href('browse')} go={() => go('browse')} className={m.primary}>عد إلى السيارات</Link>} />
            </>
          ))}
        {page === 'compare' && <Compare cars={cars} ids={compare} href={href} go={go} add={addCompare} remove={pick.toggleCompare} terms={terms} />}
        {page === 'sell' && (
          <Sell
            publish={(c) => {
              setListings([c, ...listings]);
              show('نُشر إعلانك');
              go('car', c.id);
            }}
          />
        )}
        {page === 'mine' && (
          <Mine
            cars={cars} drives={upcoming} listings={listings} href={href} go={go} {...pick}
            cancel={(d) => {
              setDrives(drives.filter((x) => x.id !== d.id));
              setCancelled(d);
            }}
            unlist={setRemoving}
          />
        )}
      </main>
      {bookingCar && (
        <Booking
          car={bookingCar}
          taken={drives}
          onClose={() => setBooking(null)}
          onSave={(d) => {
            setDrives([...drives, d]);
            setBooking(null);
            show('حُجز موعد تجربة القيادة');
          }}
        />
      )}
      {removing && (
        <Modal title="حذف الإعلان" onClose={() => setRemoving(null)}>
          <p>سيُحذف إعلان {removing.name} ومواعيده. لا يمكن التراجع.</p>
          <div className={m.headRow}>
            <button type="button" className={m.toggle} onClick={() => setRemoving(null)}>أبقه</button>
            <button
              type="button"
              className={m.danger}
              onClick={() => {
                setListings(listings.filter((c) => c.id !== removing.id));
                setDrives(drives.filter((d) => d.car !== removing.id));
                setCompare(compare.filter((x) => x !== removing.id));
                setSaved(saved.filter((x) => x !== removing.id));
                setRemoving(null);
                show('حُذف الإعلان');
              }}
            >
              احذف الإعلان
            </button>
          </div>
        </Modal>
      )}
      {cancelled && (
        <div className={m.undo} role="status">
          <span>أُلغي الموعد</span>
          <button
            type="button"
            className={m.toggle}
            onClick={() => {
              setDrives([...drives, cancelled]);
              setCancelled(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}
