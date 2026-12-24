import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import x from './tahlil.module.css';
import { PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['tests', 'book', 'visits', 'results', 'family'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

const VAT = 0.15;
const VISIT_FEE = 30;
const FREE_VISIT_FROM = 250;

/* ───────── markers (illustrative reference ranges) ───────── */
interface Marker {
  name: string;
  unit: string;
  low: number;
  high: number;
  min: number;
  max: number;
  digits: number;
}

const MARKERS: Record<string, Marker> = {
  hb: { name: 'الهيموغلوبين', unit: 'g/dL', low: 12, high: 17, min: 8, max: 20, digits: 1 },
  wbc: { name: 'كريات الدم البيضاء', unit: '10³/µL', low: 4, high: 11, min: 2, max: 15, digits: 1 },
  plt: { name: 'الصفائح الدموية', unit: '10³/µL', low: 150, high: 450, min: 50, max: 600, digits: 0 },
  fbs: { name: 'سكر الدم صائماً', unit: 'mg/dL', low: 70, high: 99, min: 40, max: 160, digits: 0 },
  a1c: { name: 'السكر التراكمي', unit: '%', low: 4, high: 5.6, min: 3, max: 9, digits: 1 },
  chol: { name: 'الكوليسترول الكلي', unit: 'mg/dL', low: 0, high: 200, min: 0, max: 300, digits: 0 },
  ldl: { name: 'الكوليسترول الضار LDL', unit: 'mg/dL', low: 0, high: 130, min: 0, max: 220, digits: 0 },
  hdl: { name: 'الكوليسترول النافع HDL', unit: 'mg/dL', low: 40, high: 90, min: 10, max: 100, digits: 0 },
  tg: { name: 'الدهون الثلاثية', unit: 'mg/dL', low: 0, high: 150, min: 0, max: 300, digits: 0 },
  vitd: { name: 'فيتامين د', unit: 'ng/mL', low: 30, high: 100, min: 0, max: 120, digits: 0 },
  b12: { name: 'فيتامين ب12', unit: 'pg/mL', low: 200, high: 900, min: 0, max: 1100, digits: 0 },
  ferritin: { name: 'مخزون الحديد', unit: 'ng/mL', low: 20, high: 250, min: 0, max: 320, digits: 0 },
  tsh: { name: 'الهرمون المنبه للدرقية', unit: 'mIU/L', low: 0.4, high: 4, min: 0, max: 7, digits: 2 },
  creat: { name: 'الكرياتينين', unit: 'mg/dL', low: 0.6, high: 1.3, min: 0.2, max: 2, digits: 2 },
  alt: { name: 'إنزيم الكبد ALT', unit: 'U/L', low: 7, high: 56, min: 0, max: 90, digits: 0 },
};

/* ───────── catalog ───────── */
type Tube = 'lavender' | 'gold' | 'grey' | 'mint';
const TUBES: Record<Tube, { color: string; label: string }> = {
  lavender: { color: '#7a5a8c', label: 'أنبوب بنفسجي' },
  gold: { color: '#d99a1e', label: 'أنبوب ذهبي' },
  grey: { color: '#7d8590', label: 'أنبوب رمادي' },
  mint: { color: '#2f9e77', label: 'أنبوب أخضر' },
};

interface Test {
  id: string;
  name: string;
  price: number;
  fast: number;
  tube: Tube;
  markers: string[];
}

const TESTS: Test[] = [
  { id: 'cbc', name: 'صورة الدم الكاملة', price: 62, fast: 0, tube: 'lavender', markers: ['hb', 'wbc', 'plt'] },
  { id: 'glucose', name: 'سكر صائم', price: 34, fast: 8, tube: 'grey', markers: ['fbs'] },
  { id: 'a1c', name: 'السكر التراكمي', price: 84, fast: 0, tube: 'lavender', markers: ['a1c'] },
  { id: 'lipid', name: 'دهون الدم', price: 112, fast: 10, tube: 'gold', markers: ['chol', 'ldl', 'hdl', 'tg'] },
  { id: 'vitd', name: 'فيتامين د', price: 118, fast: 0, tube: 'gold', markers: ['vitd'] },
  { id: 'b12', name: 'فيتامين ب12', price: 96, fast: 0, tube: 'gold', markers: ['b12'] },
  { id: 'iron', name: 'مخزون الحديد', price: 73, fast: 0, tube: 'gold', markers: ['ferritin'] },
  { id: 'thyroid', name: 'الغدة الدرقية', price: 87, fast: 0, tube: 'gold', markers: ['tsh'] },
  { id: 'kidney', name: 'وظائف الكلى', price: 58, fast: 0, tube: 'mint', markers: ['creat'] },
  { id: 'liver', name: 'وظائف الكبد', price: 66, fast: 0, tube: 'mint', markers: ['alt'] },
];

interface Pack {
  id: string;
  name: string;
  price: number;
  tests: string[];
}

const PACKS: Pack[] = [
  { id: 'yearly', name: 'الفحص السنوي', price: 289, tests: ['cbc', 'glucose', 'lipid', 'kidney', 'liver'] },
  { id: 'energy', name: 'باقة التعب والخمول', price: 345, tests: ['cbc', 'vitd', 'b12', 'iron', 'thyroid'] },
  { id: 'sugar', name: 'متابعة السكر', price: 149, tests: ['glucose', 'a1c', 'kidney'] },
];

const testById = new Map(TESTS.map((t) => [t.id, t]));
const packById = new Map(PACKS.map((p) => [p.id, p]));

const itemName = (id: string) => packById.get(id)?.name ?? testById.get(id)?.name ?? id;
const itemPrice = (id: string) => packById.get(id)?.price ?? testById.get(id)?.price ?? 0;
const expand = (ids: string[]) => [...new Set(ids.flatMap((id) => packById.get(id)?.tests ?? [id]))].flatMap((id) => testById.get(id) ?? []);
const fastHours = (ids: string[]) => expand(ids).reduce((a, t) => Math.max(a, t.fast), 0);
const testCount = (n: number) => arCount(n, 'تحليل واحد', 'تحليلان', 'تحاليل', 'تحليلاً');
const fastText = (hours: number) => (hours ? `صيام ${hours} ساعات` : 'بدون صيام');
const TURNAROUND = 'النتيجة خلال 24 ساعة';
/** tests that two packages would bill twice */
const overlap = (a: string, b: string) => (packById.get(a)?.tests ?? []).filter((id) => packById.get(b)?.tests.includes(id));
/** folds hamza forms and taa marbuta so search is forgiving */
const norm = (v: string) => v.trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');

function totals(ids: string[]) {
  const sub = ids.reduce((a, id) => a + itemPrice(id), 0);
  const fee = sub >= FREE_VISIT_FROM || sub === 0 ? 0 : VISIT_FEE;
  const vat = (sub + fee) * VAT;
  return { sub, fee, vat, total: sub + fee + vat };
}
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);

/* ───────── people, visits, reports ───────── */
interface Member {
  id: string;
  name: string;
  relation: string;
  age: number;
  phone?: string;
}
interface Visit {
  id: string;
  member: string;
  items: string[];
  date: string;
  minute: number;
  district: string;
  address: string;
  phone: string;
  pay: string;
  total: number;
  status: 'upcoming' | 'done';
  checks: string[];
}
interface Report {
  id: string;
  member: string;
  date: string;
  title: string;
  values: Record<string, number>;
  lab?: string;
}

const SEED_MEMBERS: Member[] = [
  { id: 'me', name: 'عبدالمجيد بن سعد الحربي', relation: 'أنا', age: 41, phone: '0554817263' },
  { id: 'noura', name: 'أم ريان', relation: 'الزوجة', age: 38, phone: '0557804132' },
  { id: 'faisal', name: 'ريان', relation: 'الابن', age: 7 },
  { id: 'saad', name: 'سعد الحربي', relation: 'الأب', age: 69 },
];

const HOME = { district: 'حي الياسمين', address: 'شارع أنس بن مالك، فيلا 27، الباب الجانبي', phone: '0554817263', pay: 'نقداً عند الزيارة' };

const seedVisits = (): Visit[] => [
  { ...HOME, id: 'TL-26-04055', member: 'noura', phone: '0557804132', items: ['energy'], date: addDays(todayIso(), -61), minute: 540, total: 396.75, status: 'done', checks: [] },
  { ...HOME, id: 'TL-26-03122', member: 'me', items: ['lipid', 'glucose', 'kidney', 'liver'], date: addDays(todayIso(), -176), minute: 450, total: 310.5, status: 'done', checks: [] },
  { ...HOME, id: 'TL-26-04817', member: 'me', items: ['lipid', 'vitd'], date: addDays(todayIso(), 1), minute: 420, total: 299, status: 'upcoming', checks: [] },
];

const seedReports = (): Report[] => [
  { id: 'LAB-118342', member: 'me', date: addDays(todayIso(), -34), title: 'الفحص السنوي + فيتامين د', values: { hb: 15.1, wbc: 6.4, plt: 262, fbs: 94, chol: 214, ldl: 141, hdl: 44, tg: 162, vitd: 24, creat: 0.98, alt: 31 } },
  { id: 'LAB-104907', member: 'me', date: addDays(todayIso(), -176), title: 'دهون وسكر وكلى وكبد', values: { fbs: 102, chol: 231, ldl: 156, hdl: 39, tg: 188, creat: 1.02, alt: 44 } },
  { id: 'LAB-096734', member: 'me', date: addDays(todayIso(), -263), title: 'دهون وفيتامين د (جزئي)', values: { ldl: 149, vitd: 19 } },
  { id: 'LAB-087215', member: 'me', date: addDays(todayIso(), -372), title: 'الفحص السنوي + فيتامين د', values: { hb: 14.6, wbc: 7.1, plt: 248, fbs: 108, chol: 246, ldl: 168, hdl: 36, tg: 214, vitd: 12, creat: 1.05, alt: 62 } },
  { id: 'LAB-112506', member: 'noura', date: addDays(todayIso(), -61), title: 'باقة التعب والخمول', values: { hb: 11.4, wbc: 5.8, plt: 301, vitd: 41, b12: 388, ferritin: 11, tsh: 2.35 } },
  { id: 'LAB-108831', member: 'faisal', date: addDays(todayIso(), -118), title: 'صورة الدم', values: { hb: 12.9, wbc: 8.2, plt: 334 } },
];

/** earlier links keep opening the same records */
const LEGACY_IDS: Record<string, string> = { 'TH-3108': 'TL-26-04817', 'R-2290': 'LAB-118342', 'R-1874': 'LAB-104907', 'R-1402': 'LAB-087215', 'R-2105': 'LAB-112506', 'R-1990': 'LAB-108831' };

const short = (name: string) => name.split(' ').slice(0, /^(أم|أبو) /.test(name) ? 2 : 1).join(' ');
const nextNo = (ids: string[], floor: number) => Math.max(floor, ...ids.map((id) => Number(id.split('-').pop()) || 0)) + 1;
const reportId = (reports: Report[]) => `LAB-${String(nextNo(reports.map((r) => r.id), 118342)).padStart(6, '0')}`;

/* children under 13 have their own blood count ranges */
const CHILD_RANGES: Record<string, { low: number; high: number }> = { hb: { low: 11.5, high: 15.5 }, wbc: { low: 5, high: 14.5 } };
const markerFor = (key: string, age = 30): Marker => ({ ...MARKERS[key], ...(age && age < 13 ? CHILD_RANGES[key] : undefined) });
const rangeLabel = (key: string, age = 30) => (age && age < 13 ? (CHILD_RANGES[key] ? 'مدى الأطفال' : 'مدى البالغين') : 'المدى المرجعي');

type Flag = 'low' | 'ok' | 'high';
const flagOf = (m: Marker, v: number): Flag => (v < m.low ? 'low' : v > m.high ? 'high' : 'ok');
const FLAG_LABEL: Record<Flag, string> = { low: 'أقل من المدى', ok: 'ضمن المدى', high: 'أعلى من المدى' };
const rangeText = (m: Marker) => m.low === 0 ? `أقل من ${m.high}` : `من ${m.low} إلى ${m.high}`;
const outCount = (r: Report, age?: number) => Object.entries(r.values).filter(([k, v]) => flagOf(markerFor(k, age), v) !== 'ok').length;

/** stable fake result: previous value nudged toward the range, or a seeded point near it */
function fakeValue(key: string, seed: string, prev?: number) {
  const m = MARKERS[key];
  const h = [...`${seed}${key}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100_003, 7) / 100_003;
  const mid = m.low === 0 ? m.high * 0.75 : (m.low + m.high) / 2;
  const v = prev === undefined ? mid + (h - 0.5) * (m.high - m.low) * 1.3 : prev + (mid - prev) * 0.35 + (h - 0.5) * (m.high - m.low) * 0.15;
  return Number(Math.max(m.min, Math.min(m.max, v)).toFixed(m.digits));
}

const visitTime = (v: Visit) => new Date(`${v.date}T00:00:00`).getTime() + v.minute * 60_000;
const clock = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
const timeOfDay = (ms: number) => { const d = new Date(ms); return timeLabel(d.getHours() * 60 + d.getMinutes()); };
const longDate = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/* ───────── signature: reference bracket ───────── */
function RangeBar({ marker, value }: { marker: Marker; value: number }) {
  const min = Math.min(marker.min, value);
  const max = Math.max(marker.max, value);
  const at = (n: number) => ({ left: `${((n - min) / (max - min)) * 100}%` }) as CSSProperties;
  const flag = flagOf(marker, value);
  return (
    <span className={x.range} role="img" aria-label={`${marker.name}: ${value} ${marker.unit}، ${FLAG_LABEL[flag]}، المدى ${rangeText(marker)}`}>
      <i style={at(Math.max(marker.low, min))} />
      <i style={at(marker.high)} />
      <b className={x[flag] ?? ''} style={at(value)} />
    </span>
  );
}

const Letter = ({ flag }: { flag: Flag }) => <em className={`${x.letter} ${x[flag] ?? ''}`} aria-hidden="true">{flag === 'high' ? 'H' : flag === 'low' ? 'L' : ''}</em>;

function Trend({ markerKey, reports, age }: { markerKey: string; reports: Report[]; age?: number }) {
  const m = markerFor(markerKey, age);
  const points = reports.filter((r) => r.values[markerKey] !== undefined).sort((a, b) => a.date.localeCompare(b.date)).slice(-5);
  if (points.length < 2) return <p className={x.muted}>يظهر خط الاتجاه بعد نتيجتين على الأقل لهذا المؤشر.</p>;
  const vals = points.map((p) => p.values[markerKey]);
  const lo = Math.min(...vals, m.low === 0 ? m.high * 0.5 : m.low);
  const hi = Math.max(...vals, m.high);
  const pad = (hi - lo) * 0.2 || 1;
  const bottom = lo - pad;
  const top = hi + pad;
  const W = 320;
  const H = 150;
  const px = (i: number) => 30 + (i * (W - 60)) / (points.length - 1);
  const py = (v: number) => 14 + ((top - v) / (top - bottom)) * (H - 44);
  const bandTop = py(m.high);
  const bandBottom = py(Math.max(m.low, bottom));
  return (
    <svg className={x.trend} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`اتجاه ${m.name}: ${points.map((p) => `${p.values[markerKey]} في ${gDate(p.date, { month: 'long', year: 'numeric' })}`).join('، ')}`}>
      <rect className={x.band} x="8" y={bandTop} width={W - 16} height={Math.max(0, bandBottom - bandTop)} />
      <polyline className={x.line} points={points.map((p, i) => `${px(i)},${py(p.values[markerKey])}`).join(' ')} />
      {points.map((p, i) => {
        const v = p.values[markerKey];
        const cy = py(v);
        const flag = flagOf(m, v);
        return (
          <g key={p.id}>
            {flag === 'ok' ? <circle className={x.dotOk} cx={px(i)} cy={cy} r="5" /> : <rect className={x.dotOut} x={px(i) - 5} y={cy - 5} width="10" height="10" transform={`rotate(45 ${px(i)} ${cy})`} />}
            <text className={x.val} x={px(i)} y={cy - 10}>{v}</text>
            <text className={x.axis} x={px(i)} y={H - 8}>{gDate(p.date, { month: 'short', year: '2-digit' })}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Tubes({ tests }: { tests: Test[] }) {
  const kinds = [...new Set(tests.map((t) => t.tube))];
  return (
    <span className={x.tubes} role="img" aria-label={`أنابيب السحب: ${kinds.map((k) => TUBES[k].label).join('، ')}`}>
      {kinds.map((k) => <i key={k} style={{ background: TUBES[k].color }} title={TUBES[k].label} />)}
    </span>
  );
}

function Head({ title, facts, back }: { title: string; facts?: string; back?: { to: string; go: () => void } }) {
  return (
    <header className={x.head}>{back && (<Link to={back.to} go={back.go} className={x.back}><Icon name="arrowR" size={16} />رجوع</Link>)}<h1>{title}</h1>{facts && <p>{facts}</p>}</header>
  );
}

/** an empty grid is a single plain row with the next action */
function Blank({ text, action }: { text: string; action?: ReactNode }) {
  return <div className={x.blank}><span>{text}</span>{action}</div>;
}

function NotFound({ title, to, go }: { title: string; to: string; go: () => void }) {
  return <div className={x.page}><Head title={title} /><Blank text="ربما أُلغي أو أعيد ضبط البيانات." action={<Link to={to} go={go} className={x.link}>العودة إلى القائمة</Link>} /></div>;
}

/* ───────── tests (catalog) ───────── */
function TestsPage({ cart, toggle, open, visit, href, go }: { cart: string[]; toggle: (id: string) => void; open: (id: string) => void; visit?: Visit; href: Href; go: Go }) {
  const [query, setQuery] = useState('');
  const q = norm(query);
  const hit = (test: Test) => norm(test.name).includes(q) || test.markers.some((k) => norm(MARKERS[k].name).includes(q));
  const singles = TESTS.filter((t) => !q || hit(t));
  const packs = PACKS.filter((p) => !q || norm(p.name).includes(q) || expand(p.tests).some(hit));
  const missed = !!visit && visitTime(visit) < Date.now();
  const hours = visit ? fastHours(visit.items) : 0;
  const covered = new Set(cart.flatMap((id) => packById.get(id)?.tests ?? []));
  const t = totals(cart);
  const box = (id: string) => {
    const inCart = cart.includes(id);
    const inPack = covered.has(id);
    return (
      <td className={x.tick}>
        <label><input type="checkbox" checked={inCart || inPack} disabled={inPack} onChange={() => toggle(id)} aria-label={inPack ? `${itemName(id)} ضمن باقة` : `${inCart ? 'إزالة' : 'إضافة'} ${itemName(id)}`} /></label>
      </td>
    );
  };
  const cells = (tests: Test[], price: number) => (
    <>
      <td><Tubes tests={tests} /></td>
      <td>{fastHours(tests.map((i) => i.id)) ? `${fastHours(tests.map((i) => i.id))} ساعات` : 'لا'}</td>
      <td className={x.num}>{price}</td>
    </>
  );
  const name = (test: Test) => <th scope="row"><button type="button" className={x.cellBtn} onClick={() => open(test.id)}>{test.name}</button></th>;
  return (
    <div className={x.page}>
      <Head title="التحاليل" />
      {visit && (
        <Link to={href('visits', visit.id)} go={() => go('visits', visit.id)} className={x.nextVisit}>
          {missed ? 'فات موعد' : 'زيارتك القادمة'} {longDate(visit.date)}، {timeLabel(visit.minute)}، {missed ? 'غيّر الموعد' : hours ? `صيام من ${timeOfDay(visitTime(visit) - hours * 3_600_000)}` : 'بدون صيام'}
        </Link>
      )}
      <label className={x.search}>
        <Icon name="search" size={16} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن تحليل أو مؤشر" aria-label="ابحث عن تحليل أو مؤشر" />
      </label>
      {packs.length + singles.length === 0 ? (
        <Blank text="لا يوجد تحليل بهذا الاسم" action={<button type="button" className={x.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
      ) : (
        <div className={x.wrap}>
          <table className={x.table}>
            <thead>
              <tr><th className={x.tick}><span className={x.sr}>اختيار</span></th><th>التحليل</th><th>الأنبوب</th><th>الصيام</th><th>السعر ر.س</th></tr>
            </thead>
            {packs.map((p) => {
              const inside = expand(p.tests);
              const save = inside.reduce((a, i) => a + i.price, 0) - p.price;
              return (
                <tbody key={p.id}>
                  <tr className={x.packRow}>
                    {box(p.id)}
                    <th scope="rowgroup">{p.name}{save > 0 && <span className={x.muted}>، أوفر بـ {money(save)}</span>}</th>
                    {cells(inside, p.price)}
                  </tr>
                  {inside.map((i) => (<tr key={i.id} className={x.sub}><td className={x.tick} />{name(i)}{cells([i], i.price)}</tr>))}
                </tbody>
              );
            })}
            {singles.length > 0 && (
              <tbody>
                <tr className={x.group}><th colSpan={5} scope="rowgroup">تحاليل مفردة ({singles.length})</th></tr>
                {singles.map((i) => (<tr key={i.id}>{box(i.id)}{name(i)}{cells([i], i.price)}</tr>))}
              </tbody>
            )}
          </table>
        </div>
      )}
      <p className={x.muted}>{TURNAROUND}. الأسعار قبل ضريبة القيمة المضافة.</p>
      {cart.length > 0 && (
        <Link to={href('book')} go={() => go('book')} className={x.cartBar}>
          <span><strong>{testCount(expand(cart).length)}</strong>، {money(t.total)} شامل الضريبة</span>
          <span className={x.cartGo}>احجز الموعد<Icon name="arrowL" size={16} /></span>
        </Link>
      )}
    </div>
  );
}

/* ───────── booking ───────── */
const DISTRICTS = ['حي الياسمين', 'حي الملقا', 'حي النرجس', 'حي الروضة', 'حي العقيق'];
const SLOTS = [390, 420, 450, 480, 510, 540, 600, 660];
const PAYS = ['نقداً عند الزيارة', 'مدى عند الزيارة'];
const taken = (date: string, minute: number) => (Number(date.slice(8)) * 7 + minute / 30) % 5 === 0;

interface Draft {
  member: string;
  district: string;
  address: string;
  phone: string;
  date: string;
  minute: number;
  pay: string;
}

function BookPage({ cart, toggle, members, last, onBook, href, go }: { last?: Visit; cart: string[]; toggle: (id: string) => void; members: Member[]; onBook: (d: Draft) => void; href: Href; go: Go }) {
  const [d, setD] = useState<Draft>(() => ({ member: members[0]?.id ?? '', district: last?.district ?? '', address: last?.address ?? '', phone: last?.phone ?? '', date: addDays(todayIso(), 1), minute: 0, pay: last && PAYS.includes(last.pay) ? last.pay : PAYS[0] }));
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = (patch: Partial<Draft>) => setD((old) => ({ ...old, ...patch }));
  const errors = {
    district: d.district ? '' : 'اختر الحي',
    address: d.address.trim().length >= 8 ? '' : 'اكتب الشارع ورقم المنزل',
    phone: /^05\d{8}$/.test(d.phone) ? '' : 'رقم الجوال 10 أرقام يبدأ بـ 05',
    minute: d.minute && !taken(d.date, d.minute) ? '' : 'اختر وقتاً متاحاً',
  };
  const err = (k: keyof typeof errors) => (tried && errors[k] ? <em className={x.err} role="alert">{errors[k]}</em> : null);
  const submit = (e: FormEvent) => { e.preventDefault(); setTried(true); if (Object.values(errors).some(Boolean)) return; run(() => onBook(d)); };
  const back = { to: href('tests'), go: () => go('tests') };
  if (cart.length === 0) {
    return (
      <div className={x.page}>
        <Head title="حجز زيارة" back={back} />
        <Blank text="لم تختر أي تحليل بعد" action={<Link to={href('tests')} go={() => go('tests')} className={x.link}>أضف تحليلاً</Link>} />
      </div>
    );
  }
  const t = totals(cart);
  const hours = fastHours(cart);
  const days = Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i + 1));
  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <Head title="حجز زيارة منزلية" facts={hours ? `صيام ${hours} ساعات قبل الموعد` : 'لا يلزم صيام'} back={back} />
      <div className={x.props}>
        <label>
          <span>لمن الزيارة</span>
          <span><select className={x.input} value={d.member} onChange={(e) => set({ member: e.target.value })}>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></span>
        </label>
        <label>
          <span>الحي</span>
          <span>
            <select className={x.input} value={d.district} onChange={(e) => set({ district: e.target.value })} aria-invalid={tried && !!errors.district}>
              <option value="">اختر الحي</option>
              {DISTRICTS.map((n) => <option key={n}>{n}</option>)}
            </select>
            {err('district')}
          </span>
        </label>
        <label>
          <span>الشارع والمنزل</span>
          <span>
            <input className={x.input} value={d.address} onChange={(e) => set({ address: e.target.value })} aria-invalid={tried && !!errors.address} />
            {err('address')}
          </span>
        </label>
        <label>
          <span>رقم الجوال</span>
          <span>
            <input className={x.input} type="tel" inputMode="numeric" dir="ltr" placeholder="05xxxxxxxx" value={d.phone} onChange={(e) => set({ phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} aria-invalid={tried && !!errors.phone} />
            {err('phone')}
          </span>
        </label>
        <label>
          <span>طريقة الدفع</span>
          <span><select className={x.input} value={d.pay} onChange={(e) => set({ pay: e.target.value })}>{PAYS.map((p) => <option key={p}>{p}</option>)}</select></span>
        </label>
      </div>
      <p className={x.title}>الموعد{d.minute ? `: ${longDate(d.date)}، ${timeLabel(d.minute)}` : ''}</p>
      <div className={`${x.wrap} ${x.scrollDays}`}>
        <table className={`${x.table} ${x.slots}`}>
          <thead>
            <tr><th>الوقت</th>{days.map((day) => <th key={day}><small>{gDate(day, { weekday: 'short' })}</small>{Number(day.slice(8))}</th>)}</tr>
          </thead>
          <tbody>
            {SLOTS.map((m) => (
              <tr key={m}>
                <th scope="row">{timeLabel(m)}</th>
                {days.map((day) => {
                  const on = d.date === day && d.minute === m;
                  return (
                    <td key={day}>
                      <button type="button" className={x.slot} disabled={taken(day, m)} aria-pressed={on} aria-label={`${longDate(day)} ${timeLabel(m)}${taken(day, m) ? ' محجوز' : ''}`} onClick={() => set({ date: day, minute: m })}>
                        {taken(day, m) ? 'محجوز' : on && <Icon name="check" size={16} />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {err('minute')}
      <div className={x.wrap}>
        <table className={x.table}>
          <thead><tr><th>البند</th><th>ر.س</th><th className={x.tick}><span className={x.sr}>إزالة</span></th></tr></thead>
          <tbody>
            {cart.map((id) => (
              <tr key={id}>
                <th scope="row">{itemName(id)}</th>
                <td className={x.num}>{money(itemPrice(id))}</td>
                <td className={x.tick}><button type="button" className={x.iconBtn} onClick={() => toggle(id)} aria-label={`إزالة ${itemName(id)}`}><Icon name="x" size={16} /></button></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th>رسوم الزيارة</th><td className={x.num}>{t.fee ? money(t.fee) : 'مجانية'}</td><td /></tr>
            <tr><th>ضريبة القيمة المضافة 15%</th><td className={x.num}>{money(t.vat)}</td><td /></tr>
            <tr><th>الإجمالي</th><td className={x.num}>{money(t.total)}</td><td /></tr>
          </tfoot>
        </table>
      </div>
      {tried && Object.values(errors).some(Boolean) && <p className={x.err}>أكمل الحقول المشار إليها لتأكيد الحجز.</p>}
      <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending}>{pending ? 'جارٍ الحجز' : 'تأكيد الحجز'}</button>
    </form>
  );
}

/* ───────── visits ───────── */
function FastCells({ visit, hours }: { visit: Visit; hours: number }) {
  const now = useNow();
  const at = visitTime(visit);
  const start = at - hours * 3_600_000;
  return (
    <div className={x.wrap}>
      <table className={x.table}>
        <thead><tr><th>{hours ? 'الصيام من' : 'الصيام'}</th><th>{hours ? 'إلى' : 'الموعد'}</th><th>{hours && now < start ? 'يبدأ بعد' : 'المتبقي'}</th></tr></thead>
        <tbody>
          <tr>
            <td>{hours ? timeOfDay(start) : 'لا يلزم'}</td>
            <td>{timeOfDay(at)}</td>
            <td className={x.num}>{clock((hours && now < start ? start : at) - now)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function VisitDetail({ visit, members, onCheck, onCancel, onMove, onSample, href, go }: { visit: Visit; members: Member[]; onCheck: (item: string) => void; onCancel: () => void; onMove: () => void; onSample: () => void; href: Href; go: Go }) {
  const [pending, run] = usePending();
  const now = useNow();
  const missed = visit.status === 'upcoming' && visitTime(visit) < now;
  const hours = fastHours(visit.items);
  const who = members.find((m) => m.id === visit.member)?.name ?? 'فرد محذوف';
  const prep = [hours ? `صم ${hours} ساعات، والماء مسموح` : 'تناول طعامك كالمعتاد', 'جهّز الهوية أو رقمها', 'اشرب كأس ماء قبل وصول أخصائي السحب', 'اكتب أدويتك لأخصائي السحب',];
  return (
    <div className={x.page}>
      <Head title={`طلب ${visit.id}`} facts={`${who}، ${longDate(visit.date)} الساعة ${timeLabel(visit.minute)}`} back={{ to: href('visits'), go: () => go('visits') }} />
      {missed ? (
        <section className={x.missed}>
          <h2>فات الموعد</h2>
          <button type="button" className={x.primary} onClick={onMove}>غيّر الموعد</button>
        </section>
      ) : visit.status === 'upcoming' ? (
        <>
          <FastCells visit={visit} hours={hours} />
          <section className={x.sheetBlock}>
            <h2>تعليمات التحضير ({visit.checks.length} من {prep.length})</h2>
            {prep.map((p) => (<label key={p} className={x.check}><input type="checkbox" checked={visit.checks.includes(p)} onChange={() => onCheck(p)} /><span>{p}</span></label>))}
          </section>
        </>
      ) : (
        <p className={x.note}>سُحبت العينة. النتيجة في صفحة النتائج.</p>
      )}
      <dl className={x.props}>
        <dt>التحاليل</dt><dd>{expand(visit.items).map((t) => t.name).join('، ')}</dd>
        <dt>الأنابيب</dt><dd><Tubes tests={expand(visit.items)} /></dd>
        <dt>العنوان</dt><dd>{visit.district}، {visit.address}</dd>
        <dt>الجوال</dt><dd><bdi dir="ltr">{visit.phone}</bdi></dd>
        <dt>الدفع</dt><dd>{visit.pay}</dd>
        <dt>الإجمالي</dt><dd>{money(visit.total)}</dd>
      </dl>
      {visit.status === 'upcoming' && (
        <>
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={onMove}>غيّر الموعد</button>
            <button type="button" className={x.danger} onClick={onCancel}>ألغِ الطلب</button>
          </div>
          {!missed && (
            <button type="button" className={x.demoLink} disabled={pending} onClick={() => run(onSample, 1100)}>
              {pending ? 'جارٍ تحليل العينة' : 'استلام النتيجة'}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function VisitsPage({ visits, members, href, go }: { visits: Visit[]; members: Member[]; href: Href; go: Go }) {
  const sorted = [...visits].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || visitTime(a) - visitTime(b));
  return (
    <div className={x.page}>
      <Head title="زياراتي" />
      {sorted.length === 0 ? (
        <Blank text="لا توجد زيارات" action={<Link to={href('tests')} go={() => go('tests')} className={x.link}>أضف تحليلاً</Link>} />
      ) : (
        <div className={x.wrap}>
          <table className={`${x.table} ${x.visits}`}>
            <thead><tr><th>الرقم</th><th>التاريخ</th><th>لمن</th><th>التحاليل</th><th>الحالة</th></tr></thead>
            <tbody>
              {sorted.map((v) => (
                <tr key={v.id}>
                  <th scope="row"><Link to={href('visits', v.id)} go={() => go('visits', v.id)} className={x.link}><bdi dir="ltr">{v.id}</bdi></Link></th>
                  <td>{gDate(v.date, { day: 'numeric', month: 'short' })}، {timeLabel(v.minute)}</td>
                  <td>{short(members.find((m) => m.id === v.member)?.name ?? 'فرد محذوف')}</td>
                  <td>{v.items.map(itemName).join('، ')}</td>
                  <td>{v.status === 'done' ? 'مكتملة' : visitTime(v) < Date.now() ? 'فات الموعد' : 'قادمة'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ───────── results ───────── */
function ReportDetail({ report, reports, member, age, say, href, go }: { age?: number; say: (text: string, tone?: 'ok' | 'err') => void; report: Report; reports: Report[]; member: string; href: Href; go: Go }) {
  const [only, setOnly] = useState(false);
  const [openKey, setOpenKey] = useState('');
  const history = reports.filter((r) => r.member === report.member && r.date <= report.date);
  const earlier = history.filter((r) => r.date < report.date).sort((a, b) => b.date.localeCompare(a.date));
  const all = Object.entries(report.values);
  const out = outCount(report, age);
  const shown = only ? all.filter(([k, v]) => flagOf(markerFor(k, age), v) !== 'ok') : all;
  const fullDate = gDate(report.date, { day: 'numeric', month: 'long', year: 'numeric' });
  const copy = () => {
    const lines = all.map(([k, v]) => {
      const m = markerFor(k, age);
      const flag = flagOf(m, v);
      return `${m.name}: ${v} ${m.unit} (${rangeText(m)})${flag === 'high' ? ' H' : flag === 'low' ? ' L' : ''}`;
    });
    const text = [member, `${report.title}، ${fullDate}`, report.id, ...lines].join('\n');
    if (!navigator.clipboard) return say('تعذّر النسخ', 'err');
    navigator.clipboard.writeText(text).then(() => say('نُسخت النتيجة'), () => say('تعذّر النسخ', 'err'));
  };
  return (
    <div className={x.page}>
      <Head title={report.title} facts={`${member}، ${fullDate}`} back={{ to: href('results'), go: () => go('results') }} />
      <p className={x.muted}>رقم التقرير <bdi dir="ltr">{report.id}</bdi>{report.lab ? `، ${report.lab}` : ''}</p>
      <div className={x.toolbar}>
        <button type="button" className={`${x.btn} ${x.filterBtn}`} aria-pressed={only} onClick={() => setOnly((v) => !v)}><Icon name="filter" size={16} />الخارج عن المدى فقط</button>
        <button type="button" className={x.btn} onClick={copy}><Icon name="copy" size={16} />انسخ للواتساب</button>
        <button type="button" className={x.btn} onClick={() => window.print()}><Icon name="printer" size={16} />طباعة / PDF</button>
      </div>
      {shown.length === 0 ? (<Blank text="كل المؤشرات ضمن المدى" action={<button type="button" className={x.btn} onClick={() => setOnly(false)}>عرض الكل</button>} />) : (
        <div className={x.wrap}>
          <table className={`${x.table} ${x.report}`}>
            <thead><tr><th>المؤشر</th><th>القيمة</th><th>العلامة</th><th>المدى</th><th>السابق</th></tr></thead>
            <tbody>
              {shown.map(([key, value]) => {
                const m = markerFor(key, age);
                const flag = flagOf(m, value);
                const prev = earlier.find((r) => key in r.values)?.values[key];
                return (
                  <tr key={key}>
                    <th scope="row"><button type="button" className={x.cellBtn} aria-expanded={openKey === key} onClick={() => setOpenKey(openKey === key ? '' : key)}>{m.name}</button></th>
                    <td className={flag === 'ok' ? '' : x[flag]}><span className={x.val2}>{value.toFixed(m.digits)}<RangeBar marker={m} value={value} /></span></td>
                    <td><Letter flag={flag} /><span className={x.sr}>{FLAG_LABEL[flag]}</span></td>
                    <td>{rangeText(m)} <bdi className={x.muted}>{m.unit}</bdi>{!!age && age < 13 && <div className={x.muted}>{rangeLabel(key, age)}</div>}</td>
                    <td className={x.num}>{prev?.toFixed(m.digits)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot><tr><td colSpan={5}>خارج المدى: {out} من {all.length}</td></tr></tfoot>
          </table>
        </div>
      )}
      {openKey && (
        <section className={x.trendBox}>
          <p className={x.title}>{MARKERS[openKey].name} عبر النتائج السابقة</p>
          <Trend markerKey={openKey} reports={history} age={age} />
        </section>
      )}
      <p className={x.muted}>المدى يختلف بين المختبرات وحسب العمر والجنس. راجع طبيبك.</p>
    </div>
  );
}

function ResultsPage({ reports, members, who, setWho, onAdd, href, go }: { onAdd: () => void; reports: Report[]; members: Member[]; who: string; setWho: (id: string) => void; href: Href; go: Go }) {
  const mine = reports.filter((r) => r.member === who).sort((a, b) => b.date.localeCompare(a.date));
  const keys = Object.keys(MARKERS).filter((k) => mine.some((r) => k in r.values));
  const [picked, setPicked] = useState({ key: 'ldl', id: '' });
  const key = keys.includes(picked.key) ? picked.key : keys[0];
  const current = mine.find((r) => r.id === picked.id && key in r.values) ?? mine.find((r) => key in r.values);
  const age = members.find((m) => m.id === who)?.age;
  return (
    <div className={x.page}>
      <Head title="النتائج" />
      <div className={x.chips} role="group" aria-label="صاحب النتائج">
        {members.map((m) => (<button key={m.id} type="button" aria-pressed={who === m.id} onClick={() => setWho(m.id)}>{short(m.name)}</button>))}
        <button type="button" className={x.addResult} onClick={onAdd}><Icon name="plus" size={16} />أضف نتيجة</button>
      </div>
      {!key || !current ? (
        <Blank text="لا توجد نتائج بعد" action={<button type="button" className={x.btn} onClick={onAdd}>أضف نتيجة</button>} />
      ) : (
        <>
          <div className={x.formula} aria-live="polite">
            <strong>{MARKERS[key].name}</strong>
            <span>{gDate(current.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <strong dir="ltr">{current.values[key].toFixed(MARKERS[key].digits)} {MARKERS[key].unit}</strong>
            <span>{rangeLabel(key, age)}: {rangeText(markerFor(key, age))}</span>
          </div>
          <div className={x.wrap}>
            <table className={`${x.table} ${x.matrix}`}>
              <thead>
                <tr>
                  <th>المؤشر</th><th>المدى</th>
                  {mine.map((r) => (
                    <th key={r.id}>
                      <Link to={href('results', r.id)} go={() => go('results', r.id)} className={x.link}>{gDate(r.date, { day: 'numeric', month: 'short', year: '2-digit' })}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => {
                  const m = markerFor(k, age);
                  return (
                    <tr key={k}>
                      <th scope="row">{m.name}</th>
                      <td><bdi dir="ltr">{m.low === 0 ? `< ${m.high}` : `${m.low}-${m.high}`}</bdi></td>
                      {mine.map((r) => {
                        const v = r.values[k];
                        if (v === undefined) return <td key={r.id} />;
                        const flag = flagOf(m, v);
                        const on = k === key && r.id === current.id;
                        return (
                          <td key={r.id} className={`${flag === 'ok' ? '' : x[flag]} ${on ? x.picked : ''}`}>
                            <button type="button" className={x.cellBtn} aria-pressed={on} onClick={() => setPicked({ key: k, id: r.id })}>
                              <span className={x.val2}>{v.toFixed(m.digits)}<Letter flag={flag} /><RangeBar marker={m} value={v} /></span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr><th>خارج المدى</th><td />{mine.map((r) => <td key={r.id} className={x.num}>{outCount(r, age)}</td>)}</tr>
              </tfoot>
            </table>
          </div>
          <section className={x.trendBox}>
            <p className={x.title}>اتجاه {MARKERS[key].name}</p>
            <Trend markerKey={key} reports={mine} age={age} />
          </section>
        </>
      )}
    </div>
  );
}

/* ───────── manual result entry ───────── */
const ALIASES: Record<string, string> = { hb: 'hb hgb hemoglobin haemoglobin', wbc: 'wbc', plt: 'plt platelets', fbs: 'fbs glucose fpg', a1c: 'a1c hba1c', chol: 'chol cholesterol tc totalcholesterol', ldl: 'ldl ldlc', hdl: 'hdl hdlc', tg: 'tg triglycerides', vitd: 'vitd vitamind 25ohd', b12: 'b12 vitb12 vitaminb12', ferritin: 'ferritin', tsh: 'tsh', creat: 'creat creatinine', alt: 'alt sgpt' };
const squash = (v: string) => norm(v).replace(/[^a-z0-9\u0621-\u064a]/g, '');

/** reads lines such as "LDL 141" or "Vitamin D: 24 ng/mL" */
function parseLines(text: string) {
  const found: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(.+?)[\s:=]+(\d+(?:\.\d+)?)(?:\s.*)?$/);
    if (!m) continue;
    const label = squash(m[1]);
    const key = Object.keys(MARKERS).find((k) => squash(MARKERS[k].name) === label || ALIASES[k].split(' ').includes(label));
    if (key) found[key] = m[2];
  }
  return found;
}

function ResultForm({ onSave }: { onSave: (date: string, lab: string, values: Record<string, number>) => void }) {
  const [date, setDate] = useState(todayIso());
  const [lab, setLab] = useState('');
  const [paste, setPaste] = useState('');
  const [vals, setVals] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const filled = Object.entries(vals).filter(([, v]) => v !== '' && Number.isFinite(Number(v)));
  const dateErr = !date || date > todayIso() ? 'اختر تاريخاً لا يتجاوز اليوم' : '';
  const valErr = filled.length ? '' : 'أدخل قيمة واحدة على الأقل';
  return (
    <form
      className={x.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!dateErr && !valErr) onSave(date, lab.trim(), Object.fromEntries(filled.map(([k, v]) => [k, Number(v)])));
      }}
    >
      <label className={x.field}>
        <span>تاريخ العينة</span>
        <input className={x.input} type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />
        {tried && dateErr && <em className={x.err} role="alert">{dateErr}</em>}
      </label>
      <label className={x.field}>
        <span>اسم المختبر</span>
        <input className={x.input} value={lab} onChange={(e) => setLab(e.target.value)} />
      </label>
      <label className={x.field}>
        <span>الصق النتيجة، قيمة في كل سطر</span>
        <textarea className={x.input} rows={3} dir="ltr" placeholder="LDL 141" value={paste} onChange={(e) => { setPaste(e.target.value); setVals((old) => ({ ...old, ...parseLines(e.target.value) })); }} />
      </label>
      <div className={x.markerFields}>
        {Object.entries(MARKERS).map(([k, m]) => (
          <label key={k} className={x.field}>
            <span>{m.name} <bdi>{m.unit}</bdi></span>
            <input className={x.input} inputMode="decimal" dir="ltr" value={vals[k] ?? ''} onChange={(e) => setVals((old) => ({ ...old, [k]: e.target.value.replace(/[^\d.]/g, '') }))} />
          </label>
        ))}
      </div>
      {tried && valErr && <p className={x.err} role="alert">{valErr}</p>}
      <button type="submit" className={`${x.primary} ${x.wide}`}>احفظ التقرير</button>
    </form>
  );
}

/* ───────── family ───────── */
const RELATIONS = ['الزوجة', 'الزوج', 'الابن', 'الابنة', 'الأب', 'الأم'];

function MemberForm({ initial, fixedRelation, submit, onSave }: { initial?: Member; fixedRelation?: boolean; submit: string; onSave: (m: Member) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [age, setAge] = useState(initial?.age ? String(initial.age) : '');
  const [relation, setRelation] = useState(initial?.relation ?? RELATIONS[2]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameErr = name.trim().length < 3 ? 'اكتب الاسم (3 أحرف على الأقل)' : '';
  const ageErr = !age || Number(age) < 1 || Number(age) > 110 ? 'العمر من 1 إلى 110' : '';
  return (
    <form
      className={x.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!nameErr && !ageErr) run(() => onSave({ ...initial, id: initial?.id ?? uid(), name: name.trim(), relation, age: Number(age) }), 500);
      }}
    >
      <label className={x.field}>
        <span>الاسم</span>
        <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameErr} />
        {tried && nameErr && <em className={x.err} role="alert">{nameErr}</em>}
      </label>
      <label className={x.field}>
        <span>العمر</span>
        <input className={x.input} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} aria-invalid={tried && !!ageErr} />
        {tried && ageErr && <em className={x.err} role="alert">{ageErr}</em>}
      </label>
      {!fixedRelation && (
        <label className={x.field}>
          <span>صلة القرابة</span>
          <select className={x.input} value={relation} onChange={(e) => setRelation(e.target.value)}>{RELATIONS.map((r) => <option key={r}>{r}</option>)}</select>
        </label>
      )}
      <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : submit}</button>
    </form>
  );
}

function MemberRow({ member, latest, onPatch, onEdit, onRemove, onResults }: { member: Member; latest?: Report; onPatch: (m: Member) => void; onEdit: (m: Member) => void; onRemove: (m: Member) => void; onResults: (id: string) => void }) {
  const [name, setName] = useState(member.name);
  const [age, setAge] = useState(String(member.age || ''));
  const [seen, setSeen] = useState(member);
  if (seen !== member) {
    // the edit sheet changed this person, so the cells follow
    setSeen(member);
    setName(member.name);
    setAge(String(member.age || ''));
  }
  const nameErr = name.trim().length < 3 ? '3 أحرف على الأقل' : '';
  const ageErr = (!age && member.age) || (age && (Number(age) < 1 || Number(age) > 110)) ? 'من 1 إلى 110' : '';
  const commit = () => {
    if (!nameErr && !ageErr && (name.trim() !== member.name || Number(age) !== member.age)) onPatch({ ...member, name: name.trim(), age: Number(age) });
  };
  return (
    <tr>
      <td className={`${x.edit} ${x.nameCol}`}>
        <input className={x.input} value={name} aria-label={`اسم ${member.relation}`} aria-invalid={!!nameErr} onChange={(e) => setName(e.target.value)} onBlur={commit} />
        {nameErr && <em className={x.err} role="alert">{nameErr}</em>}
      </td>
      <td>{member.relation}</td>
      <td className={`${x.edit} ${x.ageCol}`}>
        <input className={x.input} inputMode="numeric" value={age} aria-label={`عمر ${member.name}`} aria-invalid={!!ageErr} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} onBlur={commit} />
        {ageErr && <em className={x.err} role="alert">{ageErr}</em>}
      </td>
      <td>{member.phone && <bdi dir="ltr">{member.phone}</bdi>}</td>
      <td>{latest && gDate(latest.date)}</td>
      <td>
        <span className={x.rowActions}>
          <button type="button" className={x.btn} onClick={() => onResults(member.id)}>النتائج</button>
          <button type="button" className={x.iconBtn} aria-label={`عدّل ${member.name}`} onClick={() => onEdit(member)}><Icon name="edit" size={16} /></button>
          {member.id !== 'me' && (<button type="button" className={x.iconBtn} aria-label={`حذف ${member.name}`} onClick={() => onRemove(member)}><Icon name="trash" size={16} /></button>)}
        </span>
      </td>
    </tr>
  );
}

function FamilyPage({ members, reports, onAdd, onEdit, onPatch, onRemove, onResults }: { onEdit: (m: Member) => void; onPatch: (m: Member) => void; members: Member[]; reports: Report[]; onAdd: () => void; onRemove: (m: Member) => void; onResults: (id: string) => void }) {
  return (
    <div className={x.page}>
      <Head title="العائلة" />
      <div className={x.wrap}>
        <table className={`${x.table} ${x.family}`}>
          <thead><tr><th>الاسم</th><th>الصلة</th><th>العمر</th><th>الجوال</th><th>آخر نتيجة</th><th><span className={x.sr}>إجراءات</span></th></tr></thead>
          <tbody>
            {members.map((m) => (
              <MemberRow key={m.id} member={m} latest={reports.filter((r) => r.member === m.id).sort((a, b) => b.date.localeCompare(a.date))[0]} onPatch={onPatch} onEdit={onEdit} onRemove={onRemove} onResults={onResults} />
            ))}
            <tr><td colSpan={6}><button type="button" className={x.cellBtn} onClick={onAdd}><Icon name="plus" size={16} />أضف فرداً</button></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { tests: 'التحاليل', book: 'حجز زيارة', visits: 'زياراتي', results: 'النتائج', family: 'العائلة' };

type Overlay = { kind: 'test'; id: string } | { kind: 'move'; id: string } | { kind: 'cancel'; id: string } | { kind: 'add' } | { kind: 'edit'; member: Member } | { kind: 'result' } | { kind: 'remove'; member: Member } | null;

function MoveSheet({ visit, onSave }: { visit: Visit; onSave: (date: string, minute: number) => void }) {
  const [date, setDate] = useState(() => (visit.date > todayIso() ? visit.date : addDays(todayIso(), 1)));
  const [minute, setMinute] = useState(visit.minute);
  // the visit's own slot must not read as booked by someone else
  const busy = (m: number) => taken(date, m) && !(date === visit.date && m === visit.minute);
  return (
    <div className={x.form}>
      <label className={x.field}>
        <span>اليوم</span>
        <select className={x.input} value={date} onChange={(e) => setDate(e.target.value)}>
          {Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i + 1)).map((d) => <option key={d} value={d}>{longDate(d)}</option>)}
        </select>
      </label>
      <div className={x.chips} role="group" aria-label="الوقت">
        {SLOTS.map((m) => (
          <button key={m} type="button" disabled={busy(m)} aria-pressed={minute === m} onClick={() => setMinute(m)}>{busy(m) ? 'محجوز' : timeLabel(m)}</button>
        ))}
      </div>
      <button type="button" className={`${x.primary} ${x.wide}`} disabled={busy(minute)} onClick={() => onSave(date, minute)}>حفظ الموعد الجديد</button>
    </div>
  );
}

export default function Tahlil() {
  const { page, param: rawParam, go, href } = useRoute('tahlil', PAGES, PAGES[0]);
  const param = LEGACY_IDS[rawParam] ?? rawParam;
  const [cart, setCart] = usePersisted<string[]>('tahlil:cart:2', []);
  const [members, setMembers] = usePersisted<Member[]>('tahlil:members:2', SEED_MEMBERS);
  const [visits, setVisits] = usePersisted<Visit[]>('tahlil:visits:2', seedVisits);
  const [reports, setReports] = usePersisted<Report[]>('tahlil:reports:2', seedReports);
  const [who, setWho] = useState('me');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, say] = useToast();
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  useTitle(`${TITLES[page]} | تحليل`);
  useStartBlank(() => {
    // drop the seeded records and keep whatever the visitor added or edited
    const seededVisits = new Set(seedVisits().map((v) => v.id));
    const seededReports = new Set(seedReports().map((r) => r.id));
    const untouched = (m: Member) => SEED_MEMBERS.some((s) => JSON.stringify(s) === JSON.stringify(m));
    const ownVisits = visits.filter((v) => !seededVisits.has(v.id));
    const ownReports = reports.filter((r) => !seededReports.has(r.id));
    const linked = new Set([...ownVisits, ...ownReports].map((r) => r.member));
    const kept = members.filter((m) => m.id !== 'me' && (linked.has(m.id) || !untouched(m)));
    const me = members.find((m) => m.id === 'me');
    setMembers([me && !untouched(me) ? me : { id: 'me', name: 'حسابي', relation: 'أنا', age: 0 }, ...kept]);
    setVisits(ownVisits);
    setReports(ownReports);
    setWho('me');
    setOverlay(null);
    setUndo(null);
  });

  const close = () => setOverlay(null);
  const toggle = (id: string) => {
    if (cart.includes(id)) {
      setCart(cart.filter((c) => c !== id));
      return;
    }
    const pack = packById.get(id);
    const clash = cart.find((c) => overlap(c, id).length > 0);
    if (clash) {
      say(`يتكرر مع ${itemName(clash)}: ${overlap(clash, id).map(itemName).join('، ')}`, 'err');
      return;
    }
    // a package replaces the single tests it already contains
    setCart([...cart.filter((c) => !pack?.tests.includes(c)), id]);
    say(`أضيف ${itemName(id)}`);
  };

  const book = (d: Draft) => {
    const no = `TL-26-${String(nextNo(visits.map((v) => v.id), 4817)).padStart(5, '0')}`;
    setVisits([...visits, { ...d, id: no, items: cart, total: totals(cart).total, status: 'upcoming', checks: [] }]);
    setCart([]);
    say('تم حجز الزيارة');
    go('visits', no);
  };

  const patchVisit = (id: string, patch: Partial<Visit>) => setVisits((all) => all.map((v) => (v.id === id ? { ...v, ...patch } : v)));

  const sample = (v: Visit) => {
    const prev = reports.filter((r) => r.member === v.member).sort((a, b) => b.date.localeCompare(a.date));
    const values = Object.fromEntries(expand(v.items) .flatMap((t) => t.markers) .map((k) => [k, fakeValue(k, v.id, prev.find((r) => k in r.values)?.values[k])]),);
    const id = reportId(reports);
    setReports([...reports, { id, member: v.member, date: v.date, title: v.items.map(itemName).join('، '), values }]);
    patchVisit(v.id, { status: 'done' });
    setWho(v.member);
    say('وصلت النتيجة');
    go('results', id);
  };

  const memberName = (id: string) => members.find((m) => m.id === id)?.name ?? 'فرد محذوف';
  const upcoming = visits.filter((v) => v.status === 'upcoming').sort((a, b) => visitTime(a) - visitTime(b));
  const activeWho = members.some((m) => m.id === who) ? who : 'me';
  const addResult = (date: string, lab: string, values: Record<string, number>) => {
    const id = reportId(reports);
    setReports([...reports, { id, member: activeWho, date, lab, title: lab ? `تحاليل ${lab}` : 'نتيجة مدخلة', values }]);
    close();
    say('حُفظ التقرير');
    go('results', id);
  };

  let body;
  if (page === 'book') {
    body = <BookPage last={visits[visits.length - 1]} cart={cart} toggle={toggle} members={members} onBook={book} href={href} go={go} />;
  } else if (page === 'visits') {
    const v = visits.find((i) => i.id === param);
    body = !param ? (
      <VisitsPage visits={visits} members={members} href={href} go={go} />
    ) : !v ? (
      <NotFound title="الزيارة غير موجودة" to={href('visits')} go={() => go('visits')} />
    ) : (
      <VisitDetail
        key={v.id}
        visit={v}
        members={members}
        onCheck={(item) => patchVisit(v.id, { checks: v.checks.includes(item) ? v.checks.filter((c) => c !== item) : [...v.checks, item] })}
        onCancel={() => setOverlay({ kind: 'cancel', id: v.id })}
        onMove={() => setOverlay({ kind: 'move', id: v.id })}
        onSample={() => sample(v)}
        href={href}
        go={go}
      />
    );
  } else if (page === 'results') {
    const r = reports.find((i) => i.id === param);
    body = !param ? (
      <ResultsPage reports={reports} members={members} who={activeWho} setWho={setWho} onAdd={() => setOverlay({ kind: 'result' })} href={href} go={go} />
    ) : !r ? (
      <NotFound title="التقرير غير موجود" to={href('results')} go={() => go('results')} />
    ) : (
      <ReportDetail key={r.id} age={members.find((m) => m.id === r.member)?.age} say={say} report={r} reports={reports} member={memberName(r.member)} href={href} go={go} />
    );
  } else if (page === 'family') {
    body = (
      <FamilyPage
        members={members}
        reports={reports}
        onAdd={() => setOverlay({ kind: 'add' })}
        onRemove={(member) => setOverlay({ kind: 'remove', member })}
        onEdit={(member) => setOverlay({ kind: 'edit', member })}
        onPatch={(next) => setMembers((all) => all.map((i) => (i.id === next.id ? next : i)))}
        onResults={(id) => {
          setWho(id);
          go('results');
        }}
      />
    );
  } else {
    body = <TestsPage cart={cart} toggle={toggle} open={(id) => setOverlay({ kind: 'test', id })} visit={upcoming.find((v) => visitTime(v) >= Date.now()) ?? upcoming[0]} href={href} go={go} />;
  }

  let layer = null;
  if (overlay?.kind === 'test') {
    const t = testById.get(overlay.id)!;
    const covered = cart.some((c) => packById.get(c)?.tests.includes(t.id));
    layer = (
      <Sheet title={t.name} onClose={close}>
        <div className={x.form}>
          <p>عينة دم في {TUBES[t.tube].label} · {fastText(t.fast)} · {TURNAROUND}</p>
          <ul className={x.ranges}>{t.markers.map((k) => (<li key={k}><span>{MARKERS[k].name}</span><span>{rangeText(MARKERS[k])} <bdi>{MARKERS[k].unit}</bdi></span></li>))}</ul>
          <button
            type="button"
            className={`${x.primary} ${x.wide}`}
            disabled={covered}
            onClick={() => {
              toggle(t.id);
              close();
            }}
          >
            {covered ? 'ضمن باقة في طلبك' : cart.includes(t.id) ? 'أزل من الطلب' : `أضف إلى الطلب، ${money(t.price)}`}
          </button>
        </div>
      </Sheet>
    );
  } else if (overlay?.kind === 'move') {
    const v = visits.find((i) => i.id === overlay.id);
    layer = v && (
      <Sheet title="تغيير الموعد" onClose={close}><MoveSheet visit={v} onSave={(date, minute) => { patchVisit(v.id, { date, minute }); close(); say('تغيّر الموعد'); }} /></Sheet>
    );
  } else if (overlay?.kind === 'add') {
    layer = (
      <Sheet title="فرد جديد" onClose={close}><MemberForm submit="أضف إلى العائلة" onSave={(m) => { setMembers([...members, m]); close(); say('أضيف الفرد'); }} /></Sheet>
    );
  } else if (overlay?.kind === 'edit') {
    const m = overlay.member;
    layer = (
      <Sheet title="تعديل البيانات" onClose={close}><MemberForm initial={m} fixedRelation={m.id === 'me'} submit="احفظ" onSave={(next) => { setMembers(members.map((i) => (i.id === next.id ? next : i))); close(); say('حُفظ التعديل'); }} /></Sheet>
    );
  } else if (overlay?.kind === 'result') {
    layer = (
      <Sheet title={`نتيجة: ${short(memberName(activeWho))}`} onClose={close}><ResultForm onSave={addResult} /></Sheet>
    );
  } else if (overlay?.kind === 'cancel') {
    const id = overlay.id;
    layer = (
      <Sheet title="إلغاء الطلب؟" onClose={close}>
        <p>يُحذف الموعد من قائمتك.</p>
        <div className={x.actions}>
          <button type="button" className={x.btn} onClick={close}>إبقاء الموعد</button>
          <button type="button" className={x.danger} onClick={() => {
            const gone = visits.find((v) => v.id === id);
            setVisits(visits.filter((v) => v.id !== id));
            if (gone) setUndo({ text: 'أُلغي الطلب', run: () => setVisits((all) => [...all, gone]) });
            close();
            go('visits');
          }}>ألغِ الطلب</button>
        </div>
      </Sheet>
    );
  } else if (overlay?.kind === 'remove') {
    const m = overlay.member;
    const booked = visits.some((v) => v.member === m.id && v.status === 'upcoming');
    layer = (
      <Sheet title={`حذف ${m.name}؟`} onClose={close}>
        <p>{booked ? 'لهذا الفرد زيارة قادمة. ألغِ الزيارة أولاً ثم احذفه.' : 'تختفي نتائجه من التطبيق معه.'}</p>
        <div className={x.actions}>
          <button type="button" className={x.btn} onClick={close}>إبقاء</button>
          <button
            type="button"
            className={x.danger}
            disabled={booked}
            onClick={() => {
              setMembers(members.filter((i) => i.id !== m.id));
              setReports(reports.filter((r) => r.member !== m.id));
              close();
              const gone = reports.filter((r) => r.member === m.id);
              setUndo({ text: 'حُذف الفرد', run: () => { setMembers((all) => [...all, m]); setReports((all) => [...all, ...gone]); } });
            }}
          >
            حذف
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <TabBar
          items={[
            { id: 'tests', label: 'التحاليل', icon: 'grid', count: cart.length },
            { id: 'visits', label: 'زياراتي', icon: 'calendar', count: upcoming.length },
            { id: 'results', label: 'النتائج', icon: 'activity' },
            { id: 'family', label: 'العائلة', icon: 'users' },
          ]}
          current={page === 'book' ? 'tests' : page}
          href={(p: Page) => href(p)}
          go={(p: Page) => go(p)}
        />
      }
      overlay={
        <>
          {layer}
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button type="button" onClick={() => { undo.run(); setUndo(null); }}>تراجع</button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
