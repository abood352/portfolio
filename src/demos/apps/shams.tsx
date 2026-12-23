import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/reem-kufi/600.css';
import x from './shams.module.css';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import { Empty, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';

const pages = ['live', 'day', 'panels', 'savings', 'alerts'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;

const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'live', label: 'الآن', icon: 'zap' },
  { id: 'day', label: 'منحنى اليوم', icon: 'activity' },
  { id: 'panels', label: 'خريطة الألواح', icon: 'grid' },
  { id: 'savings', label: 'التوفير', icon: 'money' },
  { id: 'alerts', label: 'التنبيهات', icon: 'bell' },
];

/* ───────── نموذج الطاقة ───────── */
const STEP = 10;
const STEPS = 1440 / STEP;
const PEAK_KW = 8.4;
const BATTERY_KWH = 13.5;
const BATTERY_KW = 5;
const SUNRISE = 6 * 60;
const SUNSET = 18 * 60;

interface Load {
  id: string;
  name: string;
  kw: number;
  hours: number;
  start: number;
  on: boolean;
}

const LOADS: Load[] = [
  { id: 'ac', name: 'مكيف المجلس', kw: 2.2, hours: 6, start: 13, on: true },
  { id: 'heater', name: 'سخان الماء', kw: 1.8, hours: 2, start: 5, on: true },
  { id: 'washer', name: 'الغسالة والمجفف', kw: 2, hours: 2, start: 19, on: true },
  { id: 'ev', name: 'شاحن السيارة الكهربائية', kw: 3.6, hours: 3, start: 20, on: true },
  { id: 'pool', name: 'مضخة المسبح', kw: 1.1, hours: 4, start: 17, on: true },
];

interface Panel {
  id: string;
  string: 'A' | 'B';
  no: number;
  health: number;
  issue: 'none' | 'dust' | 'shade';
}

const WEAK: Record<string, [number, Panel['issue']]> = {
  a3: [78, 'shade'],
  b6: [71, 'dust'],
  b7: [52, 'dust'],
  b8: [64, 'dust'],
};

const PANELS: Panel[] = (['A', 'B'] as const).flatMap((st) =>
  Array.from({ length: 10 }, (_, i) => {
    const id = `${st.toLowerCase()}${i + 1}`;
    const weak = WEAK[id];
    return { id, string: st, no: i + 1, health: weak ? weak[0] : 95 + ((i * 3 + (st === 'A' ? 1 : 2)) % 5), issue: weak ? weak[1] : 'none' } as Panel;
  }),
);

const panelName = (p: Panel) => `${p.string}${p.no}`;
const applyCleaning = (cleaned: string[]) =>
  PANELS.map((p): Panel => (cleaned.includes(p.id) ? { ...p, health: 98, issue: 'none' } : p));
const efficiency = (panels: Panel[]) => panels.reduce((a, p) => a + p.health, 0) / (panels.length * 100);

interface Point {
  t: number;
  solar: number;
  load: number;
  battery: number; // موجب: شحن، سالب: تفريغ
  grid: number; // موجب: سحب من الشبكة، سالب: تصدير
  soc: number;
}

function sunShape(t: number) {
  if (t <= SUNRISE || t >= SUNSET) return 0;
  return Math.pow(Math.sin((Math.PI * (t - SUNRISE)) / (SUNSET - SUNRISE)), 1.3);
}

const inWindow = (t: number, l: Load) => (t / 60 - l.start + 24) % 24 < l.hours;

function baseLoad(t: number) {
  const h = t / 60;
  const bump = (c: number, w: number, a: number) => a * Math.exp(-((h - c) ** 2) / w);
  return 0.55 + bump(7, 1.5, 0.9) + bump(13, 6, 0.5) + bump(20, 5, 1.6);
}

function simulate(eff: number, loads: Load[], reserve: number): Point[] {
  const dt = STEP / 60;
  const floor = (reserve / 100) * BATTERY_KWH;
  let stored = BATTERY_KWH * 0.42;
  return Array.from({ length: STEPS }, (_, i) => {
    const t = i * STEP;
    const cloud = 1 - 0.07 * Math.max(0, Math.sin(t / 37)) * Math.max(0, Math.sin(t / 91 + 2));
    const solar = PEAK_KW * eff * sunShape(t) * cloud;
    const load = baseLoad(t) + loads.reduce((a, l) => a + (l.on && inWindow(t, l) ? l.kw : 0), 0);
    const surplus = solar - load;
    const battery =
      surplus >= 0
        ? Math.min(surplus, BATTERY_KW, (BATTERY_KWH - stored) / dt)
        : -Math.min(-surplus, BATTERY_KW, Math.max(0, stored - floor) / dt);
    stored += battery * dt;
    return { t, solar, load, battery, grid: load + battery - solar, soc: (stored / BATTERY_KWH) * 100 };
  });
}

interface Totals {
  solar: number;
  load: number;
  imported: number;
  exported: number;
}

function totals(points: Point[]): Totals {
  const dt = STEP / 60;
  return points.reduce(
    (a, p) => ({
      solar: a.solar + p.solar * dt,
      load: a.load + p.load * dt,
      imported: a.imported + Math.max(0, p.grid) * dt,
      exported: a.exported + Math.max(0, -p.grid) * dt,
    }),
    { solar: 0, load: 0, imported: 0, exported: 0 },
  );
}

interface Tariff {
  buy: number;
  sell: number;
}

const VAT = 1.15;
const dayBill = (t: Totals, tariff: Tariff) => t.imported * tariff.buy * VAT - t.exported * tariff.sell;
const daySaving = (t: Totals, tariff: Tariff) => t.load * tariff.buy * VAT - dayBill(t, tariff);
const selfShare = (t: Totals) => (t.load ? Math.round((1 - t.imported / t.load) * 100) : 0);

interface Visit {
  id: string;
  date: string;
  slot: string;
  mobile: string;
  note: string;
  panels: string[];
}

const SLOTS = ['7:00 ص إلى 9:00 ص', '9:00 ص إلى 11:00 ص', '4:00 م إلى 6:00 م'];

interface Alert {
  id: string;
  tone: Tone;
  level: string;
  title: string;
  body: string;
  page: Page;
  param?: string;
  cta: string;
}

function buildAlerts(panels: Panel[], points: Point[], reserve: number, visit: Visit | null): Alert[] {
  const list: Alert[] = [];
  const dusty = panels.filter((p) => p.issue === 'dust');
  if (dusty.length) {
    const worst = dusty.reduce((a, p) => (p.health < a.health ? p : a));
    list.push({
      id: 'dust',
      tone: 'bad',
      level: 'عاجل',
      title: `غبار على السلسلة B يخفض إنتاج ${dusty.length} ألواح`,
      body: visit ? `زيارة التنظيف محجوزة يوم ${gDate(visit.date)}.` : `أضعفها اللوح ${panelName(worst)} بكفاءة ${worst.health}%. احجز زيارة تنظيف.`,
      page: 'panels',
      param: worst.id,
      cta: visit ? 'عرض الزيارة' : 'فحص اللوح',
    });
  }
  const shaded = panels.find((p) => p.issue === 'shade');
  if (shaded)
    list.push({
      id: 'shade',
      tone: 'warn',
      level: 'متابعة',
      title: `ظل متكرر على اللوح ${panelName(shaded)} بعد العصر`,
      body: 'راجع ما حول اللوح: خزان أو طبق استقبال أو جدار سطح.',
      page: 'panels',
      param: shaded.id,
      cta: 'فحص اللوح',
    });
  const low = points.find((p) => p.t >= 18 * 60 && p.soc <= reserve + 0.5);
  if (low)
    list.push({
      id: 'battery',
      tone: 'warn',
      level: 'متابعة',
      title: `البطارية تبلغ حد الاحتياط عند ${timeLabel(low.t)}`,
      body: 'انقل بعض الأحمال المسائية إلى ساعات الشمس لتقليل السحب من الشبكة.',
      page: 'day',
      cta: 'إعادة جدولة الأحمال',
    });
  if (totals(points).exported > 8)
    list.push({
      id: 'surplus',
      tone: 'info',
      level: 'اقتراح',
      title: `لديك فائض ${fmt(totals(points).exported, 1)} ك.و.س يذهب إلى الشبكة اليوم`,
      body: 'تشغيل الغسالة أو شاحن السيارة ظهراً يستفيد منه داخل البيت.',
      page: 'day',
      cta: 'فتح الجدولة',
    });
  return list;
}

const kw = (n: number) => fmt(Math.abs(n), 1);

/* ───────── مخطط تدفق الطاقة ───────── */
function Flow({ d, power, reverse, color, running }: { d: string; power: number; reverse?: boolean; color: string; running: boolean }) {
  const active = Math.abs(power) > 0.05;
  return (
    <g>
      <path d={d} className={x.wire} />
      {active && (
        <path
          d={d}
          className={x.current}
          style={{
            stroke: color,
            strokeWidth: 3 + Math.min(5, Math.abs(power)),
            animationDuration: `${Math.max(0.35, 1.8 - Math.abs(power) * 0.22)}s`,
            animationDirection: reverse ? 'reverse' : 'normal',
            animationPlayState: running ? 'running' : 'paused',
          }}
        />
      )}
    </g>
  );
}

function Node({ cx, cy, icon, color, title, value, sub }: { cx: number; cy: number; icon: IconName; color: string; title: string; value: string; sub: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={55} className={x.node} style={{ stroke: color }} />
      <svg x={cx - 11} y={cy - 40} width={22} height={22} style={{ color }}>
        <Icon name={icon} size={22} />
      </svg>
      <text x={cx} y={cy + 4} className={x.nodeValue}>{value}</text>
      <text x={cx} y={cy + 22} className={x.nodeSub}>{sub}</text>
      <text x={cx} y={cy + 76} className={x.nodeTitle}>{title}</text>
    </g>
  );
}

function FlowDiagram({ p, running }: { p: Point; running: boolean }) {
  const label = `الألواح تنتج ${kw(p.solar)} كيلوواط، البيت يستهلك ${kw(p.load)}، البطارية ${fmt(p.soc)} بالمئة، ${p.grid > 0.05 ? 'السحب من' : p.grid < -0.05 ? 'التصدير إلى' : 'لا تبادل مع'} الشبكة ${p.grid ? kw(p.grid) : ''}`;
  return (
    <svg className={x.diagram} viewBox="0 0 440 488" role="img" aria-label={label}>
      <Flow d="M220 135 V 230" power={p.solar} color="var(--accent)" running={running} />
      <Flow d="M135 230 H 220" power={p.battery} reverse={p.battery > 0} color="var(--ok)" running={running} />
      <Flow d="M305 230 H 220" power={p.grid} reverse={p.grid < 0} color="var(--info)" running={running} />
      <Flow d="M220 230 V 325" power={p.load} color="var(--text-strong)" running={running} />
      <circle cx={220} cy={230} r={9} className={x.hub} />
      <Node cx={220} cy={80} icon="sun" color="var(--accent)" title="" value={kw(p.solar)} sub="ك.و" />
      <text x={310} y={84} className={x.nodeTitle}>الألواح</text>
      <Node
        cx={80}
        cy={230}
        icon="layers"
        color="var(--ok)"
        title={p.battery > 0.05 ? 'البطارية تشحن' : p.battery < -0.05 ? 'البطارية تغذي' : 'البطارية ساكنة'}
        value={`${fmt(p.soc)}%`}
        sub={`${kw(p.battery)} ك.و`}
      />
      <Node
        cx={360}
        cy={230}
        icon="globe"
        color="var(--info)"
        title={p.grid > 0.05 ? 'سحب من الشبكة' : p.grid < -0.05 ? 'تصدير للشبكة' : 'الشبكة خاملة'}
        value={kw(p.grid)}
        sub="ك.و"
      />
      <Node cx={220} cy={380} icon="home" color="var(--text-strong)" title="استهلاك البيت" value={kw(p.load)} sub="ك.و" />
    </svg>
  );
}

function headline(p: Point) {
  if (p.solar >= p.load) return p.battery > 0.05 ? 'الشمس تكفي البيت وتشحن البطارية' : 'الشمس تكفي البيت والفائض يذهب للشبكة';
  if (p.solar > 0.05) return 'الشمس تغطي جزءاً من حاجة البيت';
  return p.grid > 0.05 ? 'الليل: البيت يعتمد على الشبكة' : 'الليل: البيت يعمل من البطارية';
}

interface LiveProps {
  points: Point[];
  minute: number;
  setMinute: (m: number) => void;
  running: boolean;
  setRunning: (r: boolean) => void;
  loads: Load[];
  alerts: Alert[];
  tariff: Tariff;
  href: Href;
  go: Go;
}

function Live({ points, minute, setMinute, running, setRunning, loads, alerts, tariff, href, go }: LiveProps) {
  const p = points[Math.floor(minute / STEP)];
  const soFar = totals(points.slice(0, Math.floor(minute / STEP) + 1));
  const active = loads.filter((l) => l.on && inWindow(p.t, l));
  return (
    <div className={x.live}>
      <section className={x.stage} aria-label="تدفق الطاقة">
        <FlowDiagram p={p} running={running} />
        <div className={x.transport}>
          <button type="button" className={x.playBtn} onClick={() => setRunning(!running)} aria-label={running ? 'إيقاف المحاكاة مؤقتاً' : 'تشغيل المحاكاة'}>
            <Icon name={running ? 'pause' : 'play'} />
          </button>
          <div className={x.scrub}>
            <input
              type="range"
              min={0}
              max={1440 - STEP}
              step={STEP}
              value={minute}
              onChange={(e) => {
                setRunning(false);
                setMinute(Number(e.target.value));
              }}
              aria-label="وقت اليوم"
              aria-valuetext={timeLabel(minute)}
            />
          </div>
          <output className={x.clock}>{timeLabel(minute)}</output>
        </div>
      </section>

      <section className={x.readout}>
        <h1>{headline(p)}</h1>
        <p>محاكاة ليوم واحد في منزل بحي الياسمين في الرياض. اسحب شريط الوقت أو أوقف التشغيل لتفحص أي لحظة.</p>
        <dl className={x.ledger}>
          <div>
            <dt>إنتاج منذ منتصف الليل</dt>
            <dd>
              <span className={s.num}>{fmt(soFar.solar, 1)}</span> ك.و.س
            </dd>
          </div>
          <div>
            <dt>استهلاك منذ منتصف الليل</dt>
            <dd>
              <span className={s.num}>{fmt(soFar.load, 1)}</span> ك.و.س
            </dd>
          </div>
          <div><dt>الاكتفاء من غير الشبكة</dt><dd className={s.num}>{selfShare(soFar)}%</dd></div>
          <div><dt>وفّرت حتى الآن</dt><dd>{sar(daySaving(soFar, tariff), 2)}</dd></div>
        </dl>
        <h2>يعمل الآن</h2>
        {active.length ? (
          <ul className={x.chips}>
            {active.map((l) => (
              <li key={l.id}>{l.name} <span className={s.num}>{l.kw}</span> ك.و</li>
            ))}
          </ul>
        ) : (
          <p className={x.muted}>لا توجد أحمال كبيرة في هذا الوقت، الاستهلاك أساسي فقط.</p>
        )}
        {alerts[0] && (
          <Link className={x.topAlert} to={href(alerts[0].page, alerts[0].param)} go={() => go(alerts[0].page, alerts[0].param)}>
            <Icon name="alert" />
            <span>
              <strong>{alerts[0].title}</strong>
              {alerts[0].cta}
            </span>
            <Icon name="chevL" />
          </Link>
        )}
      </section>
    </div>
  );
}

/* ───────── منحنى اليوم وجدولة الأحمال ───────── */
const NARROW = '(max-width: 600px)';

function DayChart({ points, minute }: { points: Point[]; minute: number }) {
  // A smaller viewBox on phones keeps the whole day in view with readable labels.
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches);
  useEffect(() => {
    const query = matchMedia(NARROW);
    const sync = () => setNarrow(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  const W = narrow ? 340 : 720;
  const H = narrow ? 220 : 260;
  const end = 16; // room for the "24:00" label
  const max = Math.ceil(Math.max(...points.map((p) => Math.max(p.solar, p.load))));
  const X = (t: number) => 34 + (t / 1440) * (W - 34 - end);
  const Y = (v: number) => H - 26 - (v / max) * (H - 40);
  const line = (key: 'solar' | 'load') => points.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)} ${Y(p[key]).toFixed(1)}`).join('');
  return (
    <div className={x.chartWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={x.chart} role="img" aria-label="منحنى إنتاج الألواح مقابل استهلاك البيت على مدار اليوم">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={34} x2={W - end} y1={Y(max * f)} y2={Y(max * f)} className={x.gridLine} />
            <text x={28} y={Y(max * f) + 4} textAnchor="end">{fmt(max * f, max * f % 1 ? 1 : 0)}</text>
          </g>
        ))}
        {[0, 6, 12, 18, 24].map((h) => (
          <text key={h} x={X(h * 60)} y={H - 6} textAnchor="middle">{`${h}:00`}</text>
        ))}
        <path d={`${line('solar')}L${X(1430)} ${Y(0)}L${X(0)} ${Y(0)}Z`} className={x.solarArea} />
        <path d={line('solar')} className={x.solarLine} />
        <path d={line('load')} className={x.loadLine} />
        <line x1={X(minute)} x2={X(minute)} y1={10} y2={H - 26} className={x.nowLine} />
      </svg>
    </div>
  );
}

function Day({ points, minute, loads, setLoads, tariff, show }: { points: Point[]; minute: number; loads: Load[]; setLoads: (l: Load[]) => void; tariff: Tariff; show: Show }) {
  const t = totals(points);
  const patch = (id: string, change: Partial<Load>) => setLoads(loads.map((l) => (l.id === id ? { ...l, ...change } : l)));
  const shift = () => {
    const before = loads;
    const noon: Record<string, number> = { heater: 11, washer: 10, ev: 9, pool: 12 };
    setLoads(loads.map((l) => (noon[l.id] === undefined ? l : { ...l, start: noon[l.id] })));
    show(before.every((l) => noon[l.id] === undefined || l.start === noon[l.id]) ? 'الأحمال المرنة في ساعات الشمس بالفعل' : 'نُقلت الأحمال المرنة إلى ساعات الشمس');
  };
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>منحنى اليوم</h1>
        <p>حرّك مواعيد الأحمال وشاهد أثرها على المنحنى والبطارية والتوفير.</p>
      </header>
      <section className={x.panelBox}>
        <ul className={x.legend}>
          <li>الإنتاج، مساحة ممتلئة</li>
          <li className={x.keyLoad}>الاستهلاك، خط متقطع</li>
          <li className={x.keyNow}>وقت المحاكاة</li>
        </ul>
        <DayChart points={points} minute={minute} />
        <dl className={x.inline}>
          <div>
            <dt>إنتاج اليوم</dt>
            <dd>
              <span className={s.num}>{fmt(t.solar, 1)}</span> ك.و.س
            </dd>
          </div>
          <div>
            <dt>من الشبكة</dt>
            <dd>
              <span className={s.num}>{fmt(t.imported, 1)}</span> ك.و.س
            </dd>
          </div>
          <div>
            <dt>إلى الشبكة</dt>
            <dd>
              <span className={s.num}>{fmt(t.exported, 1)}</span> ك.و.س
            </dd>
          </div>
          <div><dt>توفير اليوم</dt><dd>{sar(daySaving(t, tariff), 2)}</dd></div>
        </dl>
      </section>
      <section>
        <div className={x.sectionHead}>
          <h2>الأحمال القابلة للجدولة</h2>
          <button type="button" className={s.btn} onClick={shift}><Icon name="sun" size={16} /> انقلها إلى الشمس</button>
        </div>
        <ul className={x.loads}>
          {loads.map((l) => (
            <li key={l.id} className={l.on ? '' : x.off}>
              <div>
                <strong>{l.name}</strong>
                <span>
                  <span className={s.num}>{l.kw}</span> ك.و لمدة <span className={s.num}>{l.hours}</span> ساعات
                </span>
              </div>
              <div className={x.timeline} aria-hidden="true">
                {l.on && <i style={{ insetInlineStart: `${(l.start / 24) * 100}%`, width: `${(Math.min(l.hours, 24 - l.start) / 24) * 100}%` }} />}
                {l.on && l.start + l.hours > 24 && <i style={{ insetInlineStart: 0, width: `${((l.start + l.hours - 24) / 24) * 100}%` }} />}
              </div>
              <label className={x.startPick}>
                <span>يبدأ</span>
                <select className={s.input} value={l.start} disabled={!l.on} onChange={(e) => patch(l.id, { start: Number(e.target.value) })}>
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>{timeLabel(h * 60)}</option>
                  ))}
                </select>
              </label>
              <button type="button" className={x.toggle} aria-pressed={l.on} aria-label={`تشغيل ${l.name} اليوم`} onClick={() => patch(l.id, { on: !l.on })}>
                {l.on ? 'مفعّل' : 'متوقف'}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ───────── الألواح ───────── */
const issueText = { none: 'سليم', dust: 'غبار', shade: 'ظل' } as const;
const healthClass = (p: Panel) => (p.health >= 90 ? x.good : p.health >= 70 ? x.mid : x.poor);

interface PanelsProps {
  panels: Panel[];
  param: string;
  sun: number;
  visit: Visit | null;
  setVisit: (v: Visit | null) => void;
  complete: (ids: string[]) => void;
  show: Show;
  href: Href;
  go: Go;
}

function Panels({ panels, param, sun, visit, setVisit, complete, show, href, go }: PanelsProps) {
  const [filter, setFilter] = useState<'all' | 'weak'>('all');
  const selected = panels.find((p) => p.id === param);

  if (param && !selected)
    return (
      <div className={x.page}>
        <h1 className={x.srTitle}>لوح غير موجود</h1>
        <Empty
          icon="grid"
          title="لا يوجد لوح بهذا الرمز"
          hint="قد يكون الرابط قديماً."
          action={
            <Link className={s.btn} to={href('panels')} go={() => go('panels')}>العودة إلى الخريطة</Link>
          }
        />
      </div>
    );

  const weakCount = panels.filter((p) => p.health < 90).length;
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>خريطة الألواح</h1>
        <p>
          سلسلتان من <span className={s.num}>10</span> ألواح على السطح. الكفاءة العامة <span className={s.num}>{Math.round(efficiency(panels) * 100)}%</span>.
        </p>
      </header>
      <div className={x.panelsLayout}>
        <section className={x.roof}>
          <div className={s.segmented} role="group" aria-label="تصفية الألواح">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>كل الألواح</button>
            <button type="button" aria-pressed={filter === 'weak'} onClick={() => setFilter('weak')}>تحتاج انتباهاً ({weakCount})</button>
          </div>
          {filter === 'weak' && !weakCount ? (
            <Empty
              icon="check"
              title="كل الألواح سليمة"
              action={
                <button type="button" className={s.btn} onClick={() => setFilter('all')}>عرض كل الألواح</button>
              }
            />
          ) : (
            (['A', 'B'] as const).map((st) => {
              const all = panels.filter((p) => p.string === st);
              const list = filter === 'weak' ? all.filter((p) => p.health < 90) : all;
              const power = (PEAK_KW / 2) * sun * efficiency(all);
              return (
                <div key={st} className={x.string}>
                  <h2>
                    السلسلة {st}
                    <span>
                      <span className={s.num}>{fmt(power, 2)}</span> ك.و، <span className={s.num}>{sun > 0 ? Math.round(372 + 8 * efficiency(all)) : 0}</span> فولت
                    </span>
                  </h2>
                  {list.length ? (
                    <ul className={x.cells}>
                      {list.map((p) => (
                        <li key={p.id}>
                          <Link
                            className={`${x.cell} ${healthClass(p)}`}
                            current={p.id === param}
                            to={href('panels', p.id)}
                            go={() => go('panels', p.id)}
                          >
                            <b className={s.num}>{panelName(p)}</b>
                            <span className={s.num}>{p.health}%</span>
                            <small>{issueText[p.issue]}</small>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={x.muted}>لا مشاكل في هذه السلسلة.</p>
                  )}
                </div>
              );
            })
          )}
        </section>
        <aside className={x.detail} aria-label="تفاصيل اللوح">
          {selected ? (
            <PanelDetail key={selected.id} panel={selected} panels={panels} sun={sun} visit={visit} setVisit={setVisit} complete={complete} show={show} />
          ) : (
            <Empty icon="grid" title="اختر لوحاً من الخريطة" hint="تظهر هنا قراءته وما يمكنك فعله." />
          )}
        </aside>
      </div>
    </div>
  );
}

type PanelDetailProps = { panel: Panel; panels: Panel[]; sun: number; visit: Visit | null } & Pick<PanelsProps, 'setVisit' | 'complete' | 'show'>;

function PanelDetail({ panel, panels, sun, visit, setVisit, complete, show }: PanelDetailProps) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={s.stack}>
      <div className={s.spread}>
        <h2>اللوح {panelName(panel)}</h2>
        <Tag t={panel.health >= 90 ? 'ok' : panel.health >= 70 ? 'warn' : 'bad'}>{issueText[panel.issue]}</Tag>
      </div>
      <dl className={x.inline}>
        <div><dt>الكفاءة</dt><dd className={s.num}>{panel.health}%</dd></div>
        <div>
          <dt>القدرة الآن</dt>
          <dd>
            <span className={s.num}>{fmt((PEAK_KW / 20) * 1000 * sun * (panel.health / 100))}</span> واط
          </dd>
        </div>
      </dl>
      {panel.issue === 'none' && <p className={x.muted}>لا يحتاج هذا اللوح إلى إجراء.</p>}
      {panel.issue === 'shade' && <p>الظل لا يزول بالتنظيف. افحص ما يحجب الشمس عن هذه الزاوية من السطح بين الثالثة والخامسة عصراً.</p>}
      {panel.issue === 'dust' &&
        (visit ? (
          <div className={x.ticket}>
            <strong>زيارة تنظيف محجوزة</strong>
            <span>
              {gDate(visit.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {visit.slot}
            </span>
            <span>
              الألواح: <span className={s.num}>{visit.panels.map((id) => id.toUpperCase()).join(' ')}</span>
            </span>
            <span>
              للتواصل: <span className={s.num}>{visit.mobile}</span>
            </span>
            {visit.note && <span>ملاحظة: {visit.note}</span>}
            <div className={s.row}>
              <button
                type="button"
                className={s.btnPrimary}
                onClick={() => {
                  complete(visit.panels);
                  show('اكتمل التنظيف وارتفع إنتاج السلسلة B');
                }}
              >
                تم التنظيف (محاكاة)
              </button>
              <button type="button" className={s.btn} onClick={() => setConfirm(true)}>إلغاء الزيارة</button>
            </div>
          </div>
        ) : (
          <VisitForm ids={panels.filter((p) => p.issue === 'dust').map((p) => p.id)} setVisit={setVisit} show={show} />
        ))}
      {confirm && (
        <Dialog title="إلغاء زيارة التنظيف؟" onClose={() => setConfirm(false)}>
          <p>سيبقى الغبار على الألواح ويستمر نقص الإنتاج.</p>
          <div className={s.row}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                setVisit(null);
                setConfirm(false);
                show('أُلغيت الزيارة');
              }}
            >
              إلغاء الزيارة
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>الإبقاء عليها</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function VisitForm({ ids, setVisit, show }: { ids: string[]; setVisit: (v: Visit) => void; show: Show }) {
  const min = addDays(todayIso(), 1);
  const max = addDays(todayIso(), 30);
  const days = Array.from({ length: 30 }, (_, i) => addDays(todayIso(), i + 1));
  const [date, setDate] = useState(min);
  const [slot, setSlot] = useState(SLOTS[0]);
  const [mobile, setMobile] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ date?: string; mobile?: string }>({});
  const [pending, run] = usePending();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!date || date < min || date > max) next.date = 'اختر يوماً من الغد وحتى 30 يوماً.';
    if (!/^05\d{8}$/.test(mobile)) next.mobile = 'أدخل رقم جوال من 10 أرقام يبدأ بـ 05.';
    setErrors(next);
    if (next.date || next.mobile) return;
    run(() => {
      setVisit({ id: uid(), date, slot, mobile, note: note.trim(), panels: ids });
      show('حُجزت زيارة التنظيف');
    }, 800);
  };

  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <p>
        تنظيف <span className={s.num}>{ids.length}</span> ألواح متأثرة بالغبار في زيارة واحدة.
      </p>
      <Field label="يوم الزيارة" error={errors.date}>
        <select className={s.input} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date}>
          {days.map((d) => (
            <option key={d} value={d}>{gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}</option>
          ))}
        </select>
      </Field>
      <Field label="الفترة">
        <select className={s.input} value={slot} onChange={(e) => setSlot(e.target.value)}>
          {SLOTS.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </Field>
      <Field label="رقم الجوال" error={errors.mobile}>
        <input
          className={s.input}
          inputMode="numeric"
          dir="ltr"
          maxLength={10}
          placeholder="05XXXXXXXX"
          value={mobile}
          onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
          aria-invalid={!!errors.mobile}
        />
      </Field>
      <Field label="ملاحظة للفني (اختيارية)">
        <input className={s.input} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحجز…' : 'احجز الزيارة'}</button>
    </form>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={s.field}>
      <span>{label}</span>
      {children}
      {error && (
        <em className={x.error} role="alert">
          {error}
        </em>
      )}
    </label>
  );
}

/* ───────── التوفير ───────── */
const MONTHS = [0.72, 0.8, 0.9, 0.98, 1.06, 1.1, 1.07, 1.05, 1, 0.92, 0.8, 0.7];
const SYSTEM_COST = 38000;

/** Arabic keyboards may type Eastern digits and separators; keep the field in Latin digits. */
const latinDecimal = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[٫،,]/g, '.');

function Savings({ points, tariff, setTariff, show }: { points: Point[]; tariff: Tariff; setTariff: (t: Tariff) => void; show: Show }) {
  const [buy, setBuy] = useState(String(tariff.buy));
  const [sell, setSell] = useState(String(tariff.sell));
  const [error, setError] = useState('');
  const [pick, setPick] = useState(() => new Date().getMonth());
  const [pending, run] = usePending();
  const t = totals(points);
  const months = MONTHS.map((m, i) => ({
    name: gDate(`2026-${String(i + 1).padStart(2, '0')}-01`, { month: 'long' }),
    value: daySaving(t, tariff) * m * 30,
  }));
  const year = months.reduce((a, m) => a + m.value, 0);
  const max = Math.max(...months.map((m) => m.value), 1);
  const dirty = buy !== String(tariff.buy) || sell !== String(tariff.sell);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = Number(buy);
    const v = Number(sell);
    if (!(b >= 0.05 && b <= 2) || !(v >= 0 && v <= b) || sell.trim() === '') {
      setError('سعر الشراء بين 0.05 و2، وسعر التصدير بين 0 وسعر الشراء.');
      return;
    }
    setError('');
    run(() => {
      setTariff({ buy: b, sell: v });
      show('حُدّثت التعرفة وأُعيد الحساب');
    }, 600);
  };

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>
          تقدير التوفير السنوي <span className={s.num}>{fmt(year)}</span> ر.س
        </h1>
        <p>
          بهذا المعدل تسترد تكلفة النظام المفترضة {sar(SYSTEM_COST)} خلال <span className={s.num}>{year > 0 ? fmt(SYSTEM_COST / year, 1) : '0'}</span> سنوات. الأرقام تقديرية من بيانات المحاكاة.
        </p>
      </header>
      <section className={x.panelBox}>
        <h2>التوفير شهراً بشهر</h2>
        <div className={x.months} role="group" aria-label="اختر شهراً">
          {months.map((m, i) => (
            <button
              type="button"
              key={m.name}
              aria-pressed={pick === i}
              aria-label={`${m.name}: ${sar(m.value)}`}
              onClick={() => setPick(i)}
              style={{ '--h': Math.max(0, m.value / max) } as CSSProperties}
            >
              <i />
              <span className={s.num}>{i + 1}</span>
            </button>
          ))}
        </div>
        <p className={x.picked} aria-live="polite">{months[pick].name}: <strong>{sar(months[pick].value)}</strong></p>
      </section>
      <div className={x.duo}>
        <section className={x.panelBox}>
          <h2>فاتورة يوم المحاكاة</h2>
          <dl className={x.bill}>
            <div><dt>دون نظام شمسي، شاملة الضريبة</dt><dd>{sar(t.load * tariff.buy * VAT, 2)}</dd></div>
            <div><dt>السحب من الشبكة</dt><dd>{sar(t.imported * tariff.buy, 2)}</dd></div>
            <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(t.imported * tariff.buy * (VAT - 1), 2)}</dd></div>
            <div><dt>رصيد التصدير</dt><dd className={s.num}>-{fmt(t.exported * tariff.sell, 2)}</dd></div>
            <div className={x.total}>
              <dt>{dayBill(t, tariff) >= 0 ? 'المستحق مع النظام' : 'رصيد لصالحك'}</dt>
              <dd>{sar(Math.abs(dayBill(t, tariff)), 2)}</dd>
            </div>
          </dl>
        </section>
        <form className={`${x.panelBox} ${s.stack}`} onSubmit={submit} noValidate>
          <h2>التعرفة المستخدمة</h2>
          <p className={x.muted}>قيم افتراضية للتجربة، عدّلها لترى الفرق.</p>
          <Field label="سعر الشراء لكل ك.و.س (ر.س)">
            <input className={s.input} inputMode="decimal" dir="ltr" value={buy} onChange={(e) => setBuy(latinDecimal(e.target.value))} />
          </Field>
          <Field label="رصيد التصدير لكل ك.و.س (ر.س)" error={error}>
            <input className={s.input} inputMode="decimal" dir="ltr" value={sell} onChange={(e) => setSell(latinDecimal(e.target.value))} />
          </Field>
          <button type="submit" className={s.btnPrimary} disabled={pending || !dirty}>{pending ? 'جارٍ الحساب…' : 'حدّث التعرفة'}</button>
        </form>
      </div>
    </div>
  );
}

/* ───────── التنبيهات ───────── */
interface AlertsProps {
  alerts: Alert[];
  hidden: string[];
  setHidden: (h: string[]) => void;
  reserve: number;
  setReserve: (n: number) => void;
  href: Href;
  go: Go;
}

function Alerts({ alerts, hidden, setHidden, reserve, setReserve, href, go }: AlertsProps) {
  const [tab, setTab] = useState<'open' | 'hidden'>('open');
  const list = alerts.filter((a) => hidden.includes(a.id) === (tab === 'hidden'));
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>التنبيهات</h1>
        <p>تتغير حسب حالة الألواح وجدولة الأحمال. ما تعالجه يختفي من تلقاء نفسه.</p>
      </header>
      <div className={s.segmented} role="group" aria-label="حالة التنبيهات">
        <button type="button" aria-pressed={tab === 'open'} onClick={() => setTab('open')}>القائمة</button>
        <button type="button" aria-pressed={tab === 'hidden'} onClick={() => setTab('hidden')}>
          المؤجلة ({alerts.filter((a) => hidden.includes(a.id)).length})
        </button>
      </div>
      {list.length ? (
        <ul className={x.alerts}>
          {list.map((a) => (
            <li key={a.id} data-tone={a.tone}>
              <div>
                <Tag t={a.tone}>{a.level}</Tag>
                <h2>{a.title}</h2>
                <p>{a.body}</p>
              </div>
              <div className={s.row}>
                <Link className={s.btnPrimary} to={href(a.page, a.param)} go={() => go(a.page, a.param)}>{a.cta}</Link>
                <button type="button" className={s.btn} onClick={() => setHidden(tab === 'open' ? [...hidden, a.id] : hidden.filter((h) => h !== a.id))}>
                  {tab === 'open' ? 'أجّل' : 'أعده للقائمة'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="bell" title={tab === 'open' ? 'لا توجد تنبيهات مفتوحة' : 'لم تؤجل أي تنبيه'} />
      )}
      <section className={x.panelBox}>
        <h2>احتياط البطارية للانقطاع</h2>
        <p className={x.muted}>لا تُفرَّغ البطارية تحت هذه النسبة.</p>
        <div className={x.reserve}>
          <input type="range" min={5} max={60} step={5} value={reserve} onChange={(e) => setReserve(Number(e.target.value))} aria-label="نسبة احتياط البطارية" />
          <output className={s.num}>{reserve}%</output>
        </div>
      </section>
    </div>
  );
}

/* ───────── التطبيق ───────── */
export default function Shams() {
  const { page, param, go, href } = useRoute('shams', pages, pages[0]);
  const [loads, setLoads] = usePersisted<Load[]>('shams:loads', LOADS);
  const [cleaned, setCleaned] = usePersisted<string[]>('shams:cleaned', []);
  const [visit, setVisit] = usePersisted<Visit | null>('shams:visit', null);
  const [tariff, setTariff] = usePersisted<Tariff>('shams:tariff', { buy: 0.3, sell: 0.1 });
  const [reserve, setReserve] = usePersisted<number>('shams:reserve', 20);
  const [hidden, setHidden] = usePersisted<string[]>('shams:hidden', []);
  const [minute, setMinute] = useState(10 * 60 + 30);
  const [running, setRunning] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [toast, show] = useToast();
  useTitle(`${NAV.find((n) => n.id === page)?.label} — شمس`);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setMinute((m) => (m + STEP) % 1440), 1200);
    return () => clearInterval(timer);
  }, [running]);

  const panels = useMemo(() => applyCleaning(cleaned), [cleaned]);
  const points = useMemo(() => simulate(efficiency(panels), loads, reserve), [panels, loads, reserve]);
  const alerts = buildAlerts(panels, points, reserve, visit);
  const open = alerts.filter((a) => !hidden.includes(a.id));

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link className={x.brand} to={href('live')} go={() => go('live')}>
          <span aria-hidden="true" />
          شمس
        </Link>
        <nav aria-label="أقسام شمس">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <Icon name={n.icon} size={16} />
              {n.label}
              {n.id === 'alerts' && open.length > 0 && <b className={s.num}>{open.length}</b>}
            </Link>
          ))}
        </nav>
      </header>
      <main key={page} className={x.main}>
        {page === 'live' && (
          <Live
            points={points}
            minute={minute}
            setMinute={setMinute}
            running={running}
            setRunning={setRunning}
            loads={loads}
            alerts={open}
            tariff={tariff}
            href={href}
            go={go}
          />
        )}
        {page === 'day' && <Day points={points} minute={minute} loads={loads} setLoads={setLoads} tariff={tariff} show={show} />}
        {page === 'panels' && (
          <Panels
            panels={panels}
            param={param}
            sun={sunShape(minute)}
            visit={visit}
            setVisit={setVisit}
            complete={(ids) => {
              setCleaned([...cleaned, ...ids]);
              setVisit(null);
            }}
            show={show}
            href={href}
            go={go}
          />
        )}
        {page === 'savings' && <Savings points={points} tariff={tariff} setTariff={setTariff} show={show} />}
        {page === 'alerts' && <Alerts alerts={alerts} hidden={hidden} setHidden={setHidden} reserve={reserve} setReserve={setReserve} href={href} go={go} />}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
