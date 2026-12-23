import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import x from './tahlil.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
  lavender: { color: '#8e5cc9', label: 'أنبوب بنفسجي' },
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
  about: string;
}

const TESTS: Test[] = [
  { id: 'cbc', name: 'صورة الدم الكاملة', price: 65, fast: 0, tube: 'lavender', markers: ['hb', 'wbc', 'plt'], about: 'تعداد مكونات الدم الأساسية من عينة واحدة.' },
  { id: 'glucose', name: 'سكر صائم', price: 35, fast: 8, tube: 'grey', markers: ['fbs'], about: 'مستوى السكر بعد ساعات من الصيام.' },
  { id: 'a1c', name: 'السكر التراكمي', price: 80, fast: 0, tube: 'lavender', markers: ['a1c'], about: 'متوسط السكر خلال الأشهر الأخيرة.' },
  { id: 'lipid', name: 'دهون الدم', price: 110, fast: 10, tube: 'gold', markers: ['chol', 'ldl', 'hdl', 'tg'], about: 'الكوليسترول بأنواعه والدهون الثلاثية.' },
  { id: 'vitd', name: 'فيتامين د', price: 120, fast: 0, tube: 'gold', markers: ['vitd'], about: 'مستوى فيتامين د في الدم.' },
  { id: 'b12', name: 'فيتامين ب12', price: 95, fast: 0, tube: 'gold', markers: ['b12'], about: 'مستوى فيتامين ب12.' },
  { id: 'iron', name: 'مخزون الحديد', price: 75, fast: 0, tube: 'gold', markers: ['ferritin'], about: 'قياس مخزون الحديد في الجسم.' },
  { id: 'thyroid', name: 'الغدة الدرقية', price: 90, fast: 0, tube: 'gold', markers: ['tsh'], about: 'الهرمون المنبه للغدة الدرقية.' },
  { id: 'kidney', name: 'وظائف الكلى', price: 60, fast: 0, tube: 'mint', markers: ['creat'], about: 'مؤشر الكرياتينين.' },
  { id: 'liver', name: 'وظائف الكبد', price: 70, fast: 0, tube: 'mint', markers: ['alt'], about: 'إنزيم ALT في الدم.' },
];

interface Pack {
  id: string;
  name: string;
  price: number;
  tests: string[];
  about: string;
}

const PACKS: Pack[] = [
  { id: 'yearly', name: 'الفحص السنوي', price: 320, tests: ['cbc', 'glucose', 'lipid', 'kidney', 'liver'], about: 'نظرة عامة مرة في السنة.' },
  { id: 'energy', name: 'باقة التعب والخمول', price: 330, tests: ['cbc', 'vitd', 'b12', 'iron', 'thyroid'], about: 'فيتامينات وحديد ودرقية.' },
  { id: 'sugar', name: 'متابعة السكر', price: 150, tests: ['glucose', 'a1c', 'kidney'], about: 'للمتابعة الدورية.' },
];

const testById = new Map(TESTS.map((t) => [t.id, t]));
const packById = new Map(PACKS.map((p) => [p.id, p]));

const itemName = (id: string) => packById.get(id)?.name ?? testById.get(id)?.name ?? id;
const itemPrice = (id: string) => packById.get(id)?.price ?? testById.get(id)?.price ?? 0;
const expand = (ids: string[]) => [...new Set(ids.flatMap((id) => packById.get(id)?.tests ?? [id]))].flatMap((id) => testById.get(id) ?? []);
const fastHours = (ids: string[]) => expand(ids).reduce((a, t) => Math.max(a, t.fast), 0);
const testCount = (n: number) => arCount(n, 'تحليل واحد', 'تحليلان', 'تحاليل', 'تحليلاً');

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
}

const SEED_MEMBERS: Member[] = [
  { id: 'me', name: 'سلمان العتيبي', relation: 'أنا', age: 36 },
  { id: 'noura', name: 'نورة العتيبي', relation: 'الزوجة', age: 33 },
  { id: 'faisal', name: 'فيصل العتيبي', relation: 'الابن', age: 9 },
];

const seedVisits = (): Visit[] => [
  { id: 'TH-3108', member: 'me', items: ['lipid', 'vitd'], date: addDays(todayIso(), 1), minute: 420, district: 'حي الياسمين', address: 'شارع الندى، منزل 14، الدور الأرضي', phone: '0551234567', pay: 'الدفع عند الزيارة', total: 299, status: 'upcoming', checks: [] },
];

const seedReports = (): Report[] => [
  { id: 'R-2290', member: 'me', date: addDays(todayIso(), -34), title: 'الفحص السنوي', values: { hb: 15.1, wbc: 6.4, plt: 262, fbs: 94, chol: 214, ldl: 141, hdl: 44, tg: 162, vitd: 24, creat: 0.98, alt: 31 } },
  { id: 'R-1874', member: 'me', date: addDays(todayIso(), -176), title: 'متابعة دورية', values: { hb: 14.8, fbs: 102, chol: 231, ldl: 156, hdl: 39, tg: 188, vitd: 18, creat: 1.02, alt: 44 } },
  { id: 'R-1402', member: 'me', date: addDays(todayIso(), -372), title: 'الفحص السنوي', values: { hb: 14.6, wbc: 7.1, plt: 248, fbs: 108, chol: 246, ldl: 168, hdl: 36, tg: 214, vitd: 12, creat: 1.05, alt: 62 } },
  { id: 'R-2105', member: 'noura', date: addDays(todayIso(), -61), title: 'باقة التعب والخمول', values: { hb: 11.4, wbc: 5.8, plt: 301, vitd: 41, b12: 388, ferritin: 11, tsh: 2.35 } },
  { id: 'R-1990', member: 'faisal', date: addDays(todayIso(), -118), title: 'صورة الدم', values: { hb: 12.9, wbc: 8.2, plt: 334 } },
];

type Flag = 'low' | 'ok' | 'high';
const flagOf = (m: Marker, v: number): Flag => (v < m.low ? 'low' : v > m.high ? 'high' : 'ok');
const FLAG_LABEL: Record<Flag, string> = { low: 'أقل من المدى', ok: 'ضمن المدى', high: 'أعلى من المدى' };
const rangeText = (m: Marker) => m.low === 0 ? `أقل من ${m.high}` : `من ${m.low} إلى ${m.high}`;
const outCount = (r: Report) => Object.entries(r.values).filter(([k, v]) => flagOf(MARKERS[k], v) !== 'ok').length;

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

/* ───────── signature: reference range bar ───────── */
function RangeBar({ marker, value }: { marker: Marker; value: number }) {
  const min = Math.min(marker.min, value);
  const max = Math.max(marker.max, value);
  const pct = (n: number) => ((n - min) / (max - min)) * 100;
  const low = pct(Math.max(marker.low, min));
  const high = pct(marker.high);
  const flag = flagOf(marker, value);
  return (
    <div className={x.range} role="img" aria-label={`${marker.name}: ${value} ${marker.unit}، ${FLAG_LABEL[flag]}، المدى ${rangeText(marker)}`}>
      <div className={x.rail}>
        <i className={x.zoneOut} style={{ width: `${low}%` }} />
        <i className={x.zoneOk} style={{ width: `${high - low}%` }} />
        <i className={x.zoneOut} style={{ width: `${100 - high}%` }} />
      </div>
      <span className={`${x.pin} ${x[flag]}`} style={{ insetInlineStart: `${pct(value)}%` } as CSSProperties} />
      <div className={x.ticks} aria-hidden="true">
        {marker.low > 0 && <span style={{ insetInlineStart: `${low}%` }}>{marker.low}</span>}
        {high < 98 && <span style={{ insetInlineStart: `${high}%` }}>{marker.high}</span>}
      </div>
    </div>
  );
}

function FlagChip({ flag }: { flag: Flag }) {
  return (<span className={`${x.chip} ${x[flag]}`}><b aria-hidden="true">{flag === 'ok' ? '✓' : flag === 'high' ? '↑' : '↓'}</b>{FLAG_LABEL[flag]}</span>);
}

function Trend({ markerKey, reports }: { markerKey: string; reports: Report[] }) {
  const m = MARKERS[markerKey];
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
      <rect className={x.band} x="8" y={bandTop} width={W - 16} height={Math.max(0, bandBottom - bandTop)} rx="6" />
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
      {kinds.map((k) => (
        <svg key={k} width="12" height="34" viewBox="0 0 12 34">
          <rect x="1" y="0" width="10" height="7" rx="2" fill={TUBES[k].color} />
          <path d="M2 8h8v20a4 4 0 0 1-8 0z" fill="#fff" stroke="#b9a8da" />
          <path d="M2.6 19h6.8v9a3.4 3.4 0 0 1-6.8 0z" fill="#a3293d" />
        </svg>
      ))}
    </span>
  );
}

function Head({ title, sub, back }: { title: string; sub?: string; back?: { to: string; go: () => void } }) {
  return (
    <header className={x.head}>{back && (<Link to={back.to} go={back.go} className={x.back}><Icon name="arrowR" size={18} />رجوع</Link>)}<h1>{title}</h1>{sub && <p>{sub}</p>}</header>
  );
}

function NotFound({ title, to, go }: { title: string; to: string; go: () => void }) {
  return <Empty icon="search" title={title} hint="ربما أُلغي أو أعيد ضبط البيانات." action={<Link to={to} go={go} className={s.btnPrimary}>العودة إلى القائمة</Link>} />;
}

/* ───────── tests (catalog) ───────── */
function TestsPage({ cart, toggle, open, visit, href, go }: { cart: string[]; toggle: (id: string) => void; open: (id: string) => void; visit?: Visit; href: Href; go: Go }) {
  const [tab, setTab] = useState<'packs' | 'singles'>('packs');
  const [query, setQuery] = useState('');
  const q = query.trim();
  const singles = TESTS.filter((t) => !q || t.name.includes(q) || t.markers.some((k) => MARKERS[k].name.includes(q)));
  const packs = PACKS.filter((p) => !q || p.name.includes(q) || expand(p.tests).some((t) => t.name.includes(q)));
  const covered = new Set(cart.flatMap((id) => packById.get(id)?.tests ?? []));
  const t = totals(cart);
  const addButton = (id: string) => {
    const inCart = cart.includes(id);
    const inPack = covered.has(id);
    return (
      <button type="button" className={`${x.add} ${inCart ? x.added : ''}`} aria-pressed={inCart} disabled={inPack} onClick={() => toggle(id)} aria-label={`${inCart ? 'إزالة' : 'إضافة'} ${itemName(id)}`}>
        <Icon name={inCart || inPack ? 'check' : 'plus'} size={18} />
        {inPack ? 'ضمن باقة' : inCart ? 'مضاف' : 'أضف'}
      </button>
    );
  };
  const rows = tab === 'packs' ? packs.length : singles.length;
  return (
    <div className={x.page}>
      <Head title="تحاليلك من البيت" sub="اختر التحاليل، وحدد موعد الزيارة، وتابع نتائجك." />
      {visit && (
        <Link to={href('visits', visit.id)} go={() => go('visits', visit.id)} className={x.nextVisit}>
          <Icon name="clock" size={22} />
          <span><strong>زيارتك القادمة {longDate(visit.date)}</strong><small>{timeLabel(visit.minute)}، اضغط لعرض التحضير وعداد الصيام</small></span>
          <Icon name="chevL" />
        </Link>
      )}
      <label className={x.search}>
        <Icon name="search" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن تحليل أو مؤشر" aria-label="ابحث عن تحليل أو مؤشر" />
      </label>
      <div className={x.switch} role="group" aria-label="نوع العرض">
        <button type="button" aria-pressed={tab === 'packs'} onClick={() => setTab('packs')}>الباقات ({packs.length})</button>
        <button type="button" aria-pressed={tab === 'singles'} onClick={() => setTab('singles')}>تحاليل مفردة ({singles.length})</button>
      </div>
      {rows === 0 ? (
        <Empty icon="search" title="لا يوجد تحليل بهذا الاسم" hint="جرّب اسماً أقصر أو انتقل إلى القسم الآخر." action={<button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
      ) : (
        <ul className={x.list}>
          {tab === 'packs'
            ? packs.map((p) => {
                const inside = expand(p.tests);
                const save = inside.reduce((a, i) => a + i.price, 0) - p.price;
                return (
                  <li key={p.id} className={x.pack}>
                    <div className={x.packTop}><Tubes tests={inside} /><div><h2>{p.name}</h2><p>{p.about}</p></div></div>
                    <p className={x.inside}>{inside.map((i) => i.name).join('، ')}</p>
                    <div className={x.foot}><span><strong>{money(p.price)}</strong>{save > 0 && <small>توفير {money(save)}</small>}</span>{addButton(p.id)}</div>
                  </li>
                );
              })
            : singles.map((i) => (
                <li key={i.id} className={x.single}>
                  <Tubes tests={[i]} />
                  <button type="button" className={x.info} onClick={() => open(i.id)}>
                    <strong>{i.name}</strong>
                    <small>{i.fast ? `صيام ${i.fast} ساعات` : 'بدون صيام'}، {money(i.price)}</small>
                  </button>
                  {addButton(i.id)}
                </li>
              ))}
        </ul>
      )}
      {cart.length > 0 && (
        <Link to={href('book')} go={() => go('book')} className={x.cartBar}>
          <span><strong>{testCount(expand(cart).length)}</strong><small>{money(t.total)} شامل الضريبة</small></span>
          <span className={x.cartGo}>حدد موعد الزيارة<Icon name="arrowL" /></span>
        </Link>
      )}
    </div>
  );
}

/* ───────── booking ───────── */
const DISTRICTS = ['حي الياسمين', 'حي الملقا', 'حي النرجس', 'حي الروضة', 'حي العقيق'];
const SLOTS = [390, 420, 450, 480, 510, 540, 600, 660];
const PAYS = ['الدفع عند الزيارة', 'بطاقة عند الزيارة'];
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

function BookPage({ cart, toggle, members, onBook, href, go }: { cart: string[]; toggle: (id: string) => void; members: Member[]; onBook: (d: Draft) => void; href: Href; go: Go }) {
  const [d, setD] = useState<Draft>(() => ({ member: members[0]?.id ?? '', district: '', address: '', phone: '', date: addDays(todayIso(), 1), minute: 0, pay: PAYS[0] }));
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
        <Empty icon="bag" title="لم تختر أي تحليل بعد" hint="أضف باقة أو تحليلاً ثم حدد موعد الزيارة." action={<Link to={href('tests')} go={() => go('tests')} className={s.btnPrimary}>تصفح التحاليل</Link>} />
      </div>
    );
  }
  const t = totals(cart);
  const hours = fastHours(cart);
  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <Head title="حجز زيارة منزلية" sub={hours ? `طلبك يحتاج صياماً ${hours} ساعات قبل الموعد.` : 'طلبك لا يحتاج صياماً.'} back={back} />
      <section className={x.block}>
        <h2>التحاليل</h2>
        <ul className={x.lines}>
          {cart.map((id) => (
            <li key={id}>
              <span>{itemName(id)}</span>
              <span>{money(itemPrice(id))}</span>
              <button type="button" onClick={() => toggle(id)} aria-label={`إزالة ${itemName(id)}`}><Icon name="x" size={16} /></button>
            </li>
          ))}
        </ul>
      </section>
      <section className={x.block}>
        <h2>لمن الزيارة؟</h2>
        <div className={x.chips} role="group" aria-label="أفراد العائلة">
          {members.map((m) => (<button key={m.id} type="button" aria-pressed={d.member === m.id} onClick={() => set({ member: m.id })}>{m.name.split(' ')[0]}</button>))}
        </div>
      </section>
      <section className={x.block}>
        <h2>الموعد</h2>
        <div className={x.days} role="group" aria-label="اليوم">
          {Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i + 1)).map((day) => (
            <button key={day} type="button" aria-pressed={d.date === day} onClick={() => set({ date: day, minute: 0 })}>
              <small>{gDate(day, { weekday: 'short' })}</small>
              <strong>{Number(day.slice(8))}</strong>
            </button>
          ))}
        </div>
        <div className={x.slots} role="group" aria-label="الوقت">
          {SLOTS.map((m) => (
            <button key={m} type="button" disabled={taken(d.date, m)} aria-pressed={d.minute === m} onClick={() => set({ minute: m })}>{taken(d.date, m) ? 'محجوز' : timeLabel(m)}</button>
          ))}
        </div>
        {err('minute')}
      </section>
      <section className={x.block}>
        <h2>العنوان</h2>
        <label className={s.field}>
          <span>الحي</span>
          <select className={s.input} value={d.district} onChange={(e) => set({ district: e.target.value })} aria-invalid={tried && !!errors.district}>
            <option value="">اختر الحي</option>
            {DISTRICTS.map((n) => <option key={n}>{n}</option>)}
          </select>
          {err('district')}
        </label>
        <label className={s.field}>
          <span>الشارع ورقم المنزل</span>
          <input className={s.input} value={d.address} onChange={(e) => set({ address: e.target.value })} aria-invalid={tried && !!errors.address} />
          {err('address')}
        </label>
        <label className={s.field}>
          <span>رقم الجوال</span>
          <input className={s.input} type="tel" inputMode="numeric" dir="ltr" placeholder="05xxxxxxxx" value={d.phone} onChange={(e) => set({ phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} aria-invalid={tried && !!errors.phone} />
          {err('phone')}
        </label>
        <label className={s.field}>
          <span>طريقة الدفع</span>
          <select className={s.input} value={d.pay} onChange={(e) => set({ pay: e.target.value })}>{PAYS.map((p) => <option key={p}>{p}</option>)}</select>
        </label>
      </section>
      <dl className={x.sum}>
        <div><dt>التحاليل</dt><dd>{money(t.sub)}</dd></div>
        <div><dt>رسوم الزيارة</dt><dd>{t.fee ? money(t.fee) : 'مجانية'}</dd></div>
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{money(t.vat)}</dd></div>
        <div className={x.sumTotal}><dt>الإجمالي</dt><dd>{money(t.total)}</dd></div>
      </dl>
      {tried && Object.values(errors).some(Boolean) && <p className={x.err}>أكمل الحقول المشار إليها لتأكيد الحجز.</p>}
      <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'نحجز موعدك…' : 'تأكيد الحجز'}</button>
    </form>
  );
}

/* ───────── visits ───────── */
function FastDial({ visit, hours }: { visit: Visit; hours: number }) {
  const now = useNow();
  const at = visitTime(visit);
  const start = at - hours * 3_600_000;
  const phase = now < start ? 'before' : now < at ? 'during' : 'done';
  const ratio = hours === 0 ? 0 : phase === 'before' ? 0 : phase === 'done' ? 1 : (now - start) / (at - start);
  const R = 76;
  const C = 2 * Math.PI * R;
  const label = hours === 0 ? 'إلى موعد الزيارة' : phase === 'before' ? 'يبدأ صيامك بعد' : phase === 'during' ? 'المتبقي من الصيام' : 'اكتمل الصيام';
  const target = hours && phase === 'before' ? start : at;
  return (
    <div className={x.dial}>
      <svg viewBox="0 0 180 180" aria-hidden="true">
        <circle cx="90" cy="90" r={R} className={x.dialTrack} />
        <circle cx="90" cy="90" r={R} className={x.dialFill} strokeDasharray={C} strokeDashoffset={C * (1 - ratio)} transform="rotate(-90 90 90)" />
      </svg>
      <div className={x.dialText}><small>{label}</small><strong dir="ltr">{clock(target - now)}</strong><small>{hours ? `الصيام من ${timeOfDay(start)}` : 'لا يلزم صيام'}</small></div>
    </div>
  );
}

function VisitDetail({ visit, members, onCheck, onCancel, onMove, onSample, href, go }: { visit: Visit; members: Member[]; onCheck: (item: string) => void; onCancel: () => void; onMove: () => void; onSample: () => void; href: Href; go: Go }) {
  const [pending, run] = usePending();
  const hours = fastHours(visit.items);
  const who = members.find((m) => m.id === visit.member)?.name ?? 'فرد محذوف';
  const prep = [hours ? `صم ${hours} ساعات، والماء مسموح` : 'تناول طعامك كالمعتاد', 'جهّز الهوية أو رقمها', 'اشرب كأس ماء قبل وصول الأخصائي', 'اكتب الأدوية التي تتناولها لإخبار الأخصائي',];
  return (
    <div className={x.page}>
      <Head title={`زيارة ${visit.id}`} sub={`${who}، ${longDate(visit.date)} الساعة ${timeLabel(visit.minute)}`} back={{ to: href('visits'), go: () => go('visits') }} />
      {visit.status === 'upcoming' ? (
        <>
          <FastDial visit={visit} hours={hours} />
          <section className={x.block}>
            <h2>تعليمات التحضير ({visit.checks.length} من {prep.length})</h2>
            {prep.map((p) => (<label key={p} className={x.check}><input type="checkbox" checked={visit.checks.includes(p)} onChange={() => onCheck(p)} /><span>{p}</span></label>))}
          </section>
        </>
      ) : (
        <p className={x.note}>سُحبت العينة ونتيجتها متاحة في صفحة النتائج.</p>
      )}
      <section className={x.block}>
        <h2>تفاصيل الطلب</h2>
        <p>{expand(visit.items).map((t) => t.name).join('، ')}</p>
        <Tubes tests={expand(visit.items)} />
        <p className={x.muted}>{visit.district}، {visit.address}</p>
        <p className={x.muted}>{visit.pay}، <b>{money(visit.total)}</b></p>
      </section>
      {visit.status === 'upcoming' && (
        <>
          <div className={x.actions}>
            <button type="button" className={s.btn} onClick={onMove}>تغيير الموعد</button>
            <button type="button" className={s.btnDanger} onClick={onCancel}>إلغاء الزيارة</button>
          </div>
          <div className={x.demo}>
            <p>نموذج تجريبي: أنهِ الزيارة لترى كيف تصل النتيجة.</p>
            <button type="button" className={`${s.btnPrimary} ${x.wide}`} disabled={pending} onClick={() => run(onSample, 1100)}>
              {pending ? 'يجري تحليل العينة…' : 'محاكاة سحب العينة وإصدار النتيجة'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function VisitsPage({ visits, members, href, go }: { visits: Visit[]; members: Member[]; href: Href; go: Go }) {
  const sorted = [...visits].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || visitTime(a) - visitTime(b));
  return (
    <div className={x.page}>
      <Head title="زياراتي" sub="المواعيد القادمة والسابقة." />
      {sorted.length === 0 ? (
        <Empty icon="calendar" title="لا توجد زيارات" hint="اختر تحاليلك ثم حدد موعداً." action={<Link to={href('tests')} go={() => go('tests')} className={s.btnPrimary}>تصفح التحاليل</Link>} />
      ) : (
        <ul className={x.list}>
          {sorted.map((v) => (
            <li key={v.id}>
              <Link to={href('visits', v.id)} go={() => go('visits', v.id)} className={x.rowLink}>
                <span className={x.dateBox}><strong>{Number(v.date.slice(8))}</strong><small>{gDate(v.date, { month: 'short' })}</small></span>
                <span>
                  <strong>{v.items.map(itemName).join('، ')}</strong>
                  <small>{members.find((m) => m.id === v.member)?.name.split(' ')[0] ?? 'فرد محذوف'}، {timeLabel(v.minute)}، {v.status === 'done' ? 'مكتملة' : 'قادمة'}</small>
                </span>
                <Icon name="chevL" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── results ───────── */
function ReportDetail({ report, reports, member, href, go }: { report: Report; reports: Report[]; member: string; href: Href; go: Go }) {
  const [only, setOnly] = useState(false);
  const [openKey, setOpenKey] = useState('');
  const history = reports.filter((r) => r.member === report.member && r.date <= report.date);
  const all = Object.entries(report.values);
  const out = outCount(report);
  const shown = only ? all.filter(([k, v]) => flagOf(MARKERS[k], v) !== 'ok') : all;
  return (
    <div className={x.page}>
      <Head title={report.title} sub={`${member}، ${gDate(report.date, { day: 'numeric', month: 'long', year: 'numeric' })}`} back={{ to: href('results'), go: () => go('results') }} />
      <p className={x.verdict}><strong>{all.length - out} من {all.length}</strong> مؤشرات ضمن المدى المرجعي</p>
      <button type="button" className={x.filterBtn} aria-pressed={only} onClick={() => setOnly((v) => !v)}><Icon name="filter" size={16} />الخارج عن المدى فقط ({out})</button>
      {shown.length === 0 ? (<Empty icon="check" title="كل المؤشرات ضمن المدى" action={<button type="button" className={s.btn} onClick={() => setOnly(false)}>عرض الكل</button>} />) : (
        <ul className={x.list}>
          {shown.map(([key, value]) => {
            const m = MARKERS[key];
            const open = openKey === key;
            return (
              <li key={key} className={x.result}>
                <div className={x.resultTop}><h2>{m.name}</h2><span className={x.value} dir="ltr"><strong>{value.toFixed(m.digits)}</strong> <small>{m.unit}</small></span></div>
                <FlagChip flag={flagOf(m, value)} />
                <RangeBar marker={m} value={value} />
                <button type="button" className={x.trendBtn} aria-expanded={open} onClick={() => setOpenKey(open ? '' : key)}>
                  <Icon name="chart" size={16} />
                  {open ? 'إخفاء الاتجاه' : 'الاتجاه عبر النتائج السابقة'}
                </button>
                {open && <Trend markerKey={key} reports={history} />}
              </li>
            );
          })}
        </ul>
      )}
      <p className={x.disclaimer}>المدى المرجعي هنا توضيحي ضمن نموذج تجريبي، ولا يغني عن استشارة الطبيب.</p>
    </div>
  );
}

function ResultsPage({ reports, members, who, setWho, href, go }: { reports: Report[]; members: Member[]; who: string; setWho: (id: string) => void; href: Href; go: Go }) {
  const mine = reports.filter((r) => r.member === who).sort((a, b) => b.date.localeCompare(a.date));
  const keys = [...new Set(mine.flatMap((r) => Object.keys(r.values)))].filter((k) => mine.filter((r) => k in r.values).length > 1);
  const [picked, setPicked] = useState('ldl');
  const key = keys.includes(picked) ? picked : keys[0];
  return (
    <div className={x.page}>
      <Head title="النتائج" sub="تقاريرك وتغيّر مؤشراتك مع الوقت." />
      <div className={x.chips} role="group" aria-label="صاحب النتائج">
        {members.map((m) => (<button key={m.id} type="button" aria-pressed={who === m.id} onClick={() => setWho(m.id)}>{m.name.split(' ')[0]}</button>))}
      </div>
      {key && (
        <section className={x.block}>
          <label className={s.field}>
            <span>اتجاه المؤشر</span>
            <select className={s.input} value={key} onChange={(e) => setPicked(e.target.value)}>{keys.map((k) => <option key={k} value={k}>{MARKERS[k].name}</option>)}</select>
          </label>
          <Trend markerKey={key} reports={mine} />
          <p className={x.muted}>الشريط المظلل هو المدى المرجعي: {rangeText(MARKERS[key])} <bdi>{MARKERS[key].unit}</bdi></p>
        </section>
      )}
      {mine.length === 0 ? (
        <Empty icon="doc" title="لا توجد نتائج بعد" hint="تظهر التقارير هنا بعد أول زيارة." action={<Link to={href('tests')} go={() => go('tests')} className={s.btnPrimary}>احجز تحليلاً</Link>} />
      ) : (
        <ul className={x.list}>
          {mine.map((r) => {
            const out = outCount(r);
            return (
              <li key={r.id}>
                <Link to={href('results', r.id)} go={() => go('results', r.id)} className={x.rowLink}>
                  <span className={x.strip} aria-hidden="true">{Object.entries(r.values).map(([k, v]) => <i key={k} className={x[flagOf(MARKERS[k], v)]} />)}</span>
                  <span><strong>{r.title}</strong><small>{gDate(r.date, { day: 'numeric', month: 'long', year: 'numeric' })}، {out ? `خارج المدى: ${out}` : 'الكل ضمن المدى'}</small></span>
                  <Icon name="chevL" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ───────── family ───────── */
const RELATIONS = ['الزوجة', 'الزوج', 'الابن', 'الابنة', 'الأب', 'الأم'];

function MemberForm({ onAdd }: { onAdd: (m: Member) => void }) {
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [relation, setRelation] = useState(RELATIONS[2]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameErr = name.trim().length < 3 ? 'اكتب الاسم (3 أحرف على الأقل)' : '';
  const ageErr = !age || Number(age) < 1 || Number(age) > 110 ? 'العمر من 1 إلى 110' : '';
  return (
    <form
      className={s.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!nameErr && !ageErr) run(() => onAdd({ id: uid(), name: name.trim(), relation, age: Number(age) }), 500);
      }}
    >
      <label className={s.field}>
        <span>الاسم</span>
        <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameErr} />
        {tried && nameErr && <em className={x.err} role="alert">{nameErr}</em>}
      </label>
      <label className={s.field}>
        <span>العمر</span>
        <input className={s.input} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} aria-invalid={tried && !!ageErr} />
        {tried && ageErr && <em className={x.err} role="alert">{ageErr}</em>}
      </label>
      <label className={s.field}>
        <span>صلة القرابة</span>
        <select className={s.input} value={relation} onChange={(e) => setRelation(e.target.value)}>{RELATIONS.map((r) => <option key={r}>{r}</option>)}</select>
      </label>
      <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'نضيف الفرد…' : 'إضافة إلى العائلة'}</button>
    </form>
  );
}

function FamilyPage({ members, reports, onAdd, onRemove, onResults }: { members: Member[]; reports: Report[]; onAdd: () => void; onRemove: (m: Member) => void; onResults: (id: string) => void }) {
  return (
    <div className={x.page}>
      <Head title="العائلة" sub="احجز لهم وتابع نتائجهم من حساب واحد." />
      {members.length === 0 ? (<Empty icon="users" title="لا يوجد أفراد" />) : (
        <ul className={x.list}>
          {members.map((m) => {
            const latest = reports.filter((r) => r.member === m.id).sort((a, b) => b.date.localeCompare(a.date))[0];
            return (
              <li key={m.id} className={x.member}>
                <span className={x.face} aria-hidden="true">{m.name[0]}</span>
                <div>
                  <h2>{m.name}</h2>
                  <p>{m.relation}، {arCount(m.age, 'سنة واحدة', 'سنتان', 'سنوات', 'سنة')}</p>
                  <p>{latest ? `آخر نتيجة ${gDate(latest.date)}` : 'لا توجد نتائج بعد'}</p>
                </div>
                <div className={x.memberActions}>
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onResults(m.id)}>النتائج</button>
                  {m.id !== 'me' && (<button type="button" className={x.trash} aria-label={`حذف ${m.name}`} onClick={() => onRemove(m)}><Icon name="trash" /></button>)}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={onAdd}><Icon name="plus" />إضافة فرد</button>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { tests: 'التحاليل', book: 'حجز زيارة', visits: 'زياراتي', results: 'النتائج', family: 'العائلة' };

type Overlay = { kind: 'test'; id: string } | { kind: 'move'; id: string } | { kind: 'cancel'; id: string } | { kind: 'add' } | { kind: 'remove'; member: Member } | null;

function MoveSheet({ visit, onSave }: { visit: Visit; onSave: (date: string, minute: number) => void }) {
  const [date, setDate] = useState(() => (visit.date > todayIso() ? visit.date : addDays(todayIso(), 1)));
  const [minute, setMinute] = useState(visit.minute);
  // the visit's own slot must not read as booked by someone else
  const busy = (m: number) => taken(date, m) && !(date === visit.date && m === visit.minute);
  return (
    <div className={s.stack}>
      <label className={s.field}>
        <span>اليوم</span>
        <select className={s.input} value={date} onChange={(e) => setDate(e.target.value)}>
          {Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i + 1)).map((d) => <option key={d} value={d}>{longDate(d)}</option>)}
        </select>
      </label>
      <div className={x.slots} role="group" aria-label="الوقت">
        {SLOTS.map((m) => (
          <button key={m} type="button" disabled={busy(m)} aria-pressed={minute === m} onClick={() => setMinute(m)}>{busy(m) ? 'محجوز' : timeLabel(m)}</button>
        ))}
      </div>
      <button type="button" className={`${s.btnPrimary} ${x.wide}`} disabled={busy(minute)} onClick={() => onSave(date, minute)}>حفظ الموعد الجديد</button>
    </div>
  );
}

export default function Tahlil() {
  const { page, param, go, href } = useRoute('tahlil', PAGES, PAGES[0]);
  const [cart, setCart] = usePersisted<string[]>('tahlil:cart', []);
  const [members, setMembers] = usePersisted<Member[]>('tahlil:members', SEED_MEMBERS);
  const [visits, setVisits] = usePersisted<Visit[]>('tahlil:visits', seedVisits);
  const [reports, setReports] = usePersisted<Report[]>('tahlil:reports', seedReports);
  const [who, setWho] = useState('me');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, say] = useToast();
  useTitle(`${TITLES[page]} — تحليل`);

  const close = () => setOverlay(null);
  const toggle = (id: string) => {
    if (cart.includes(id)) {
      setCart(cart.filter((c) => c !== id));
      return;
    }
    const pack = packById.get(id);
    // a package replaces the single tests it already contains
    setCart([...cart.filter((c) => !pack?.tests.includes(c)), id]);
    say(`أضيف ${itemName(id)}`);
  };

  const book = (d: Draft) => {
    const no = `TH-${3109 + visits.length}${uid().slice(0, 2)}`;
    setVisits([...visits, { ...d, id: no, items: cart, total: totals(cart).total, status: 'upcoming', checks: [] }]);
    setCart([]);
    say('تم حجز الزيارة');
    go('visits', no);
  };

  const patchVisit = (id: string, patch: Partial<Visit>) => setVisits((all) => all.map((v) => (v.id === id ? { ...v, ...patch } : v)));

  const sample = (v: Visit) => {
    const prev = reports.filter((r) => r.member === v.member).sort((a, b) => b.date.localeCompare(a.date));
    const values = Object.fromEntries(expand(v.items) .flatMap((t) => t.markers) .map((k) => [k, fakeValue(k, v.id, prev.find((r) => k in r.values)?.values[k])]),);
    const id = `R-${v.id.slice(3)}`;
    setReports([...reports, { id, member: v.member, date: todayIso(), title: v.items.map(itemName).join('، '), values }]);
    patchVisit(v.id, { status: 'done' });
    setWho(v.member);
    say('وصلت النتيجة');
    go('results', id);
  };

  const memberName = (id: string) => members.find((m) => m.id === id)?.name ?? 'فرد محذوف';
  const upcoming = visits.filter((v) => v.status === 'upcoming').sort((a, b) => visitTime(a) - visitTime(b));

  let body;
  if (page === 'book') {
    body = <BookPage cart={cart} toggle={toggle} members={members} onBook={book} href={href} go={go} />;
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
      <ResultsPage reports={reports} members={members} who={members.some((m) => m.id === who) ? who : 'me'} setWho={setWho} href={href} go={go} />
    ) : !r ? (
      <NotFound title="التقرير غير موجود" to={href('results')} go={() => go('results')} />
    ) : (
      <ReportDetail key={r.id} report={r} reports={reports} member={memberName(r.member)} href={href} go={go} />
    );
  } else if (page === 'family') {
    body = (
      <FamilyPage
        members={members}
        reports={reports}
        onAdd={() => setOverlay({ kind: 'add' })}
        onRemove={(member) => setOverlay({ kind: 'remove', member })}
        onResults={(id) => {
          setWho(id);
          go('results');
        }}
      />
    );
  } else {
    body = <TestsPage cart={cart} toggle={toggle} open={(id) => setOverlay({ kind: 'test', id })} visit={upcoming[0]} href={href} go={go} />;
  }

  let layer = null;
  if (overlay?.kind === 'test') {
    const t = testById.get(overlay.id)!;
    const covered = cart.some((c) => packById.get(c)?.tests.includes(t.id));
    layer = (
      <Sheet title={t.name} onClose={close}>
        <div className={s.stack}>
          <p>{t.about}</p>
          <p className={x.muted}>{t.fast ? `يلزم صيام ${t.fast} ساعات، والماء مسموح.` : 'لا يلزم صيام.'} السحب في {TUBES[t.tube].label}.</p>
          <ul className={x.ranges}>{t.markers.map((k) => (<li key={k}><span>{MARKERS[k].name}</span><span>{rangeText(MARKERS[k])} <bdi>{MARKERS[k].unit}</bdi></span></li>))}</ul>
          <button
            type="button"
            className={`${s.btnPrimary} ${x.wide}`}
            disabled={covered}
            onClick={() => {
              toggle(t.id);
              close();
            }}
          >
            {covered ? 'ضمن باقة في طلبك' : cart.includes(t.id) ? 'إزالة من الطلب' : `أضف إلى الطلب، ${money(t.price)}`}
          </button>
        </div>
      </Sheet>
    );
  } else if (overlay?.kind === 'move') {
    const v = visits.find((i) => i.id === overlay.id);
    layer = v && (
      <Sheet title="تغيير الموعد" onClose={close}><MoveSheet visit={v} onSave={(date, minute) => { patchVisit(v.id, { date, minute }); close(); say('تغيّر موعد الزيارة'); }} /></Sheet>
    );
  } else if (overlay?.kind === 'add') {
    layer = (
      <Sheet title="فرد جديد" onClose={close}><MemberForm onAdd={(m) => { setMembers([...members, m]); close(); say('أضيف الفرد إلى العائلة'); }} /></Sheet>
    );
  } else if (overlay?.kind === 'cancel') {
    const id = overlay.id;
    layer = (
      <Dialog title="إلغاء الزيارة؟" onClose={close}>
        <p>سيُحذف الموعد من قائمتك ولا يمكن استرجاعه.</p>
        <div className={x.actions}>
          <button type="button" className={s.btn} onClick={close}>إبقاء الموعد</button>
          <button type="button" className={s.btnDanger} onClick={() => { setVisits(visits.filter((v) => v.id !== id)); close(); say('ألغيت الزيارة'); go('visits'); }}>إلغاء الزيارة</button>
        </div>
      </Dialog>
    );
  } else if (overlay?.kind === 'remove') {
    const m = overlay.member;
    const booked = visits.some((v) => v.member === m.id && v.status === 'upcoming');
    layer = (
      <Dialog title={`حذف ${m.name}؟`} onClose={close}>
        <p>{booked ? 'لهذا الفرد زيارة قادمة. ألغِ الزيارة أولاً ثم احذفه.' : 'تختفي نتائجه من التطبيق معه.'}</p>
        <div className={x.actions}>
          <button type="button" className={s.btn} onClick={close}>تراجع</button>
          <button
            type="button"
            className={s.btnDanger}
            disabled={booked}
            onClick={() => {
              setMembers(members.filter((i) => i.id !== m.id));
              setReports(reports.filter((r) => r.member !== m.id));
              close();
              say('حُذف الفرد');
            }}
          >
            حذف
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={<div className={x.aside}><p className={x.brand}>تحليل</p><p>تحاليل مخبرية منزلية: اختر، احجز الزيارة، وافهم نتيجتك على شريط المدى.</p></div>}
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
      overlay={<>{layer}<Toast toast={toast} /></>}
    >
      {body}
    </PhoneStage>
  );
}
