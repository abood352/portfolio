import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import x from './shams.module.css';
import { addDays, daysBetween, fmt, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast, type Tone } from '../ui';
import { arCount, gDate, PhoneStage, sar, TabBar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';

const pages = ['live', 'day', 'panels', 'savings', 'alerts'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;

const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'live', label: 'الآن', icon: 'zap' },
  { id: 'day', label: 'منحنى اليوم', icon: 'activity' },
  { id: 'panels', label: 'الألواح', icon: 'grid' },
  { id: 'savings', label: 'التوفير', icon: 'money' },
  { id: 'alerts', label: 'التنبيهات', icon: 'bell' },
];

/* ───────── نموذج الطاقة ───────── */
const STEP = 10;
const STEPS = 1440 / STEP;
const BATTERY_KW = 5;
const SYSTEM_LOSS = 0.8;

/** Riyadh calendar date, so the day does not lag behind between 00:00 and 03:00. */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
const MONTH_NOW = Number(today().slice(5, 7)) - 1;

/** Approximate Riyadh sunrise and sunset per month, in minutes after midnight. */
const SUN: [number, number][] = [
  [398, 1045], [385, 1065], [360, 1078], [330, 1090], [310, 1102], [305, 1125],
  [315, 1127], [330, 1105], [345, 1075], [357, 1045], [375, 1028], [392, 1028],
];
const [SUNRISE, SUNSET] = SUN[MONTH_NOW];

interface System {
  kwp: number;
  perString: number;
  battery: number; // kWh, 0 = no battery
  cost: number;
  city: string;
}

const SYSTEM: System = { kwp: 8.4, perString: 10, battery: 13.5, cost: 37450, city: 'الرياض، حي الياسمين' };

interface Load {
  id: string;
  name: string;
  kw: number;
  hours: number;
  start: number;
  on: boolean;
}

const LOADS: Load[] = [
  { id: 'ac', name: 'مكيف المجلس', kw: 2.15, hours: 6, start: 13, on: true },
  { id: 'bedroom', name: 'مكيف غرفة النوم (سبليت 24 ألف)', kw: 2.35, hours: 7, start: 22, on: true },
  { id: 'heater', name: 'سخان الماء', kw: 1.5, hours: 2, start: 5, on: true },
  { id: 'washer', name: 'الغسالة والمجفف', kw: 1.85, hours: 2, start: 19, on: true },
  { id: 'ev', name: 'شاحن السيارة الكهربائية', kw: 3.7, hours: 3, start: 20, on: true },
  { id: 'pool', name: 'مضخة المسبح', kw: 0.75, hours: 4, start: 17, on: true },
  { id: 'freezer', name: 'فريزر المستودع', kw: 0.18, hours: 24, start: 0, on: true },
];

interface Panel {
  id: string;
  string: 'A' | 'B';
  no: number;
  serial: string;
  health: number;
  issue: 'none' | 'dust' | 'shade';
}

const HEALTH = {
  A: [97.4, 96.1, 88.6, 97.9, 95.2, 96.8, 98.3, 94.7, 96.5, 97.0, 93.8],
  B: [95.9, 93.4, 96.2, 94.1, 97.3, 71.8, 52.6, 64.3, 92.7],
};
const ISSUES: Record<string, Panel['issue']> = { a3: 'shade', b6: 'dust', b7: 'dust', b8: 'dust' };
const SERIALS = [11836, 11837, 11841, 11842, 11844, 11849, 11850, 11853, 11857, 11858, 11902, 11903, 11905, 11911, 11912, 11914, 11915, 11920, 11923, 11924];

const buildPanels = (perString: number, washed: string[]): Panel[] =>
  (['A', 'B'] as const).flatMap((st, row) =>
    Array.from({ length: st === 'A' ? perString + 1 : perString - 1 }, (_, i): Panel => {
      const id = `${st.toLowerCase()}${i + 1}`;
      const n = row === 0 ? i : perString + 1 + i;
      const serial = `JKM-420N-2407-${SERIALS[n] ?? 11930 + n * 3}`;
      const clean = washed.includes(id) && ISSUES[id] === 'dust';
      return { id, string: st, no: i + 1, serial, health: clean ? 96.4 : (HEALTH[st][i] ?? 95.3 + (i % 3)), issue: clean ? 'none' : (ISSUES[id] ?? 'none') };
    }),
  );

const panelName = (p: Panel) => `${p.string}${p.no}`;
const efficiency = (panels: Panel[]) => panels.reduce((a, p) => a + p.health, 0) / (panels.length * 100);
const panelCount = (n: number) => arCount(n, 'لوح واحد', 'لوحين', 'ألواح', 'لوحاً');

interface Wash {
  id: string;
  date: string;
  panels: string[];
}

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

function simulate(sys: System, eff: number, loads: Load[], reserve: number): Point[] {
  const dt = STEP / 60;
  const cap = sys.battery;
  const floor = (reserve / 100) * cap;
  let stored = cap * 0.42;
  return Array.from({ length: STEPS }, (_, i) => {
    const t = i * STEP;
    const cloud = 1 - 0.07 * Math.max(0, Math.sin(t / 37)) * Math.max(0, Math.sin(t / 91 + 2));
    const solar = sys.kwp * SYSTEM_LOSS * eff * sunShape(t) * cloud;
    const load = baseLoad(t) + loads.reduce((a, l) => a + (l.on && inWindow(t, l) ? l.kw : 0), 0);
    const surplus = solar - load;
    const battery =
      surplus >= 0
        ? Math.min(surplus, BATTERY_KW, (cap - stored) / dt)
        : -Math.min(-surplus, BATTERY_KW, Math.max(0, stored - floor) / dt);
    stored += battery * dt;
    return { t, solar, load, battery, grid: load + battery - solar, soc: cap ? (stored / cap) * 100 : 0 };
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
  high: number; // price above TIER_LIMIT kWh per month
  sell: number;
}

const TIER_LIMIT = 6000;
const TARIFF: Tariff = { buy: 0.18, high: 0.3, sell: 0.07 };
const energyCost = (kwh: number, t: Tariff) => (Math.min(kwh, TIER_LIMIT) * t.buy + Math.max(0, kwh - TIER_LIMIT) * t.high) * VAT;

interface Reading {
  id: string;
  month: string; // YYYY-MM
  production: number;
  imported: number;
  exported: number | null;
}

const monthsAgo = (n: number) => {
  const [y, m] = today().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7);
};
const SAMPLE_READINGS = (): Reading[] =>
  (
    [
      [1046, 1183, 214],
      [1187, 1562, 137],
      [1312, 2874, null],
      [1398, 3941, 58],
      [1421, 4216, 41],
      [1459, 3688, 76],
    ] as const
  ).map(([production, imported, exported], i) => ({ id: `s${i}`, month: monthsAgo(i + 1), production, imported, exported }));

const monthBill = (r: Reading, t: Tariff) => energyCost(r.imported, t) - (r.exported ?? 0) * t.sell;
const monthSaving = (r: Reading, t: Tariff) =>
  r.exported === null ? null : energyCost(r.imported + Math.max(0, r.production - r.exported), t) - monthBill(r, t);
const monthLabel = (m: string) => gDate(`${m}-01`, { month: 'long', year: 'numeric' });
const money = (n: number) => sar(n, 2);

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

const isLate = (v: Visit) => v.date < today();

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

function buildAlerts(panels: Panel[], points: Point[], reserve: number, battery: number, visit: Visit | null): Alert[] {
  const list: Alert[] = [];
  const dusty = panels.filter((p) => p.issue === 'dust');
  if (dusty.length) {
    const worst = dusty.reduce((a, p) => (p.health < a.health ? p : a));
    const mates = panels.filter((p) => p.string === worst.string);
    const gap = Math.round(efficiency(mates) * 100 - worst.health);
    list.push({
      id: 'dust',
      tone: 'bad',
      level: 'عاجل',
      title: `${panelName(worst)} عند ${worst.health}%، أقل من متوسط السلسلة بـ ${arCount(gap, 'نقطة', 'نقطتين', 'نقاط', 'نقطة')}`,
      body: !visit
        ? `غبار على ${panelCount(dusty.length)}.`
        : isLate(visit)
          ? `زيارة الغسيل يوم ${gDate(visit.date)} متأخرة.`
          : `زيارة الغسيل محجوزة يوم ${gDate(visit.date)}.`,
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
  const low = battery ? points.find((p) => p.t >= SUNSET && p.soc <= reserve + 0.5) : undefined;
  if (low)
    list.push({
      id: 'battery',
      tone: 'warn',
      level: 'متابعة',
      title: `البطارية تبلغ حد الاحتياط عند ${timeLabel(low.t)}`,
      body: 'الأحمال المسائية تسحب من الشبكة بعدها.',
      page: 'day',
      cta: 'جدولة الأحمال',
    });
  if (totals(points).exported > 8)
    list.push({
      id: 'surplus',
      tone: 'info',
      level: 'اقتراح',
      title: `تصدير ${fmt(totals(points).exported, 1)} ك.و.س إلى الشبكة اليوم`,
      body: 'الغسالة وشاحن السيارة قابلان للتشغيل ظهراً.',
      page: 'day',
      cta: 'جدولة الأحمال',
    });
  return list;
}

const kw = (n: number) => fmt(Math.abs(n), 1);

/** Opening register values of the two-way meter for the current day, in kWh. */
const METER = { imported: 4827.6, exported: 11362.9 };

function Register({ code, label, value }: { code: string; label: string; value: number }) {
  const digits = [...value.toFixed(1).padStart(7, '0').replace('.', '')];
  return (
    <div className={x.register}>
      <span aria-hidden="true">
        <bdi dir="ltr">{code}</bdi> {label}
      </span>
      <span className={x.digits} dir="ltr" role="img" aria-label={`عداد ${label} ${code}: ${value.toFixed(1)} ك.و.س`}>
        {digits.map((d, i) => (
          <b key={i} aria-hidden="true">{d}</b>
        ))}
      </span>
    </div>
  );
}

/* ───────── مخطط تدفق الطاقة ───────── */
function Flow({ d, power, at, angle, color }: { d: string; power: number; at: [number, number]; angle: number; color: string }) {
  const active = Math.abs(power) > 0.05;
  return (
    <g>
      <path d={d} className={x.wire} />
      {active && (
        <>
          <path d={d} className={x.current} style={{ stroke: color, strokeWidth: 2 + Math.min(7, Math.abs(power)) }} />
          <path d="M-9 -11 L10 0 L-9 11 Z" className={x.arrow} style={{ fill: color }} transform={`translate(${at[0]} ${at[1]}) rotate(${angle})`} />
        </>
      )}
    </g>
  );
}

function Node({ cx, cy, icon, color, title, value, sub }: { cx: number; cy: number; icon: IconName; color: string; title: string; value: string; sub: string }) {
  return (
    <g>
      <rect x={cx - 55} y={cy - 55} width={110} height={110} rx={10} className={x.node} style={{ stroke: color }} />
      <svg x={cx - 11} y={cy - 40} width={22} height={22} style={{ color }}>
        <Icon name={icon} size={22} />
      </svg>
      <text x={cx} y={cy + 8} className={x.nodeValue}>{value}</text>
      <text x={cx} y={cy + 32} className={x.nodeSub}>{sub}</text>
      <text x={cx} y={cy + 78} className={x.nodeTitle}>{title}</text>
    </g>
  );
}

function FlowDiagram({ p, hasBattery }: { p: Point; hasBattery: boolean }) {
  const label = `الألواح تنتج ${kw(p.solar)} كيلوواط، البيت يستهلك ${kw(p.load)}، البطارية ${fmt(p.soc)} بالمئة، ${p.grid > 0.05 ? 'السحب من' : p.grid < -0.05 ? 'التصدير إلى' : 'لا تبادل مع'} الشبكة ${p.grid ? kw(p.grid) : ''}`;
  return (
    <svg className={x.diagram} viewBox="0 0 440 488" role="img" aria-label={label}>
      <Flow d="M220 135 V 230" power={p.solar} at={[220, 182]} angle={90} color="var(--accent)" />
      <Flow d="M135 230 H 220" power={p.battery} at={[177, 230]} angle={p.battery > 0 ? 180 : 0} color="var(--info)" />
      <Flow d="M305 230 H 220" power={p.grid} at={[263, 230]} angle={p.grid > 0 ? 180 : 0} color="var(--info)" />
      <Flow d="M220 230 V 325" power={p.load} at={[220, 280]} angle={90} color="var(--text-strong)" />
      <rect x={213} y={223} width={14} height={14} rx={3} className={x.hub} />
      <Node cx={220} cy={80} icon="sun" color="var(--accent)" title="" value={kw(p.solar)} sub="ك.و" />
      <text x={312} y={84} className={x.nodeTitle}>الألواح</text>
      <Node
        cx={80}
        cy={230}
        icon="layers"
        color="var(--border-strong)"
        title={!hasBattery ? 'لا توجد بطارية' : p.battery > 0.05 ? 'البطارية تشحن' : p.battery < -0.05 ? 'البطارية تغذي' : 'البطارية ساكنة'}
        value={hasBattery ? `${fmt(p.soc)}%` : '-'}
        sub={`${kw(p.battery)} ك.و`}
      />
      <Node
        cx={360}
        cy={230}
        icon="globe"
        color="var(--border-strong)"
        title={p.grid > 0.05 ? 'سحب من الشبكة' : p.grid < -0.05 ? 'تصدير للشبكة' : 'الشبكة خاملة'}
        value={kw(p.grid)}
        sub="ك.و"
      />
      <Node cx={220} cy={380} icon="home" color="var(--border-strong)" title="استهلاك البيت" value={kw(p.load)} sub="ك.و" />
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
  system: System;
  washedOn: string;
}

function Live({ system, washedOn, points, minute, setMinute, running, setRunning, loads, alerts, tariff, href, go }: LiveProps) {
  const p = points[Math.floor(minute / STEP)];
  const soFar = totals(points.slice(0, Math.floor(minute / STEP) + 1));
  const active = loads.filter((l) => l.on && inWindow(p.t, l));
  return (
    <div className={x.page}>
      <section className={x.hero}>
        <p className={x.brand}>شمس</p>
        <h1>{headline(p)}</h1>
        <div className={x.reading}>
          <p>
            <strong className={s.num}>{fmt(p.solar, 1)}</strong> ك.و من الألواح
          </p>
          <output className={s.num}>{timeLabel(minute)}</output>
        </div>
      </section>

      <FlowDiagram p={p} hasBattery={system.battery > 0} />
      <div className={x.transport}>
        <button type="button" className={x.playBtn} onClick={() => setRunning(!running)} aria-label={running ? 'إيقاف حركة اليوم مؤقتاً' : 'تشغيل حركة اليوم'}>
          <Icon name={running ? 'pause' : 'play'} />
        </button>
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

      <section className={x.meter} aria-label="عداد الكهرباء">
        <Register code="1.8.0" label="سحب" value={METER.imported + soFar.imported} />
        <Register code="2.8.0" label="تصدير" value={METER.exported + soFar.exported} />
      </section>

      <dl className={x.ledger}>
        <div><dt>الاكتفاء الذاتي</dt><dd className={s.num}>{selfShare(soFar)}%</dd></div>
        <div><dt>وفر اليوم</dt><dd>{sar(daySaving(soFar, tariff), 2)}</dd></div>
      </dl>

      <section>
        <h2>يعمل الآن</h2>
        {active.length ? (
          <ul className={x.running}>
            {active.map((l) => (
              <li key={l.id}>
                <span>{l.name}</span>
                <span><span className={s.num}>{l.kw}</span> ك.و</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={x.muted}>الاستهلاك أساسي فقط</p>
        )}
      </section>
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
      <p className={x.siteLine}>
        {system.city} · <bdi dir="ltr">{system.kwp} kWp</bdi> · {!washedOn ? 'لا يوجد غسيل مسجل' : <>آخر غسيل {daysBetween(washedOn, today()) < 1 ? 'اليوم' : `منذ ${arCount(daysBetween(washedOn, today()), 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`}</>}
      </p>
    </div>
  );
}

/* ───────── منحنى اليوم وجدولة الأحمال ───────── */
function DayChart({ points, minute }: { points: Point[]; minute: number }) {
  const W = 340;
  const H = 220;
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

function Day({ points, minute, loads, setLoads, tariff, show, offerUndo }: { points: Point[]; minute: number; loads: Load[]; setLoads: (l: Load[]) => void; tariff: Tariff; show: Show; offerUndo: OfferUndo }) {
  const t = totals(points);
  const [name, setName] = useState('');
  const [power, setPower] = useState('');
  const [hours, setHours] = useState('');
  const [error, setError] = useState('');
  const patch = (id: string, change: Partial<Load>) => setLoads(loads.map((l) => (l.id === id ? { ...l, ...change } : l)));
  const validKw = (n: number) => n > 0 && n <= 25;
  const validHours = (n: number) => Number.isInteger(n) && n >= 1 && n <= 24;
  const shift = () => {
    const before = loads;
    const noon: Record<string, number> = { heater: 11, washer: 10, ev: 9, pool: 12 };
    if (before.every((l) => noon[l.id] === undefined || l.start === noon[l.id])) return show('الأحمال المرنة في ساعات النهار');
    setLoads(loads.map((l) => (noon[l.id] === undefined ? l : { ...l, start: noon[l.id] })));
    offerUndo('نُقلت الأحمال المرنة إلى النهار', () => setLoads(before));
  };
  const remove = (load: Load) => {
    const before = loads;
    setLoads(loads.filter((l) => l.id !== load.id));
    offerUndo(`حُذف: ${load.name}`, () => setLoads(before));
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    const k = Number(power);
    const h = Number(hours);
    if (!name.trim() || !validKw(k) || !validHours(h)) return setError('أدخل الاسم، والقدرة حتى 25 ك.و، والساعات من 1 إلى 24.');
    setLoads([...loads, { id: uid(), name: name.trim(), kw: k, hours: h, start: 12, on: true }]);
    setName('');
    setPower('');
    setHours('');
    setError('');
    show('أُضيف الحمل');
  };
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>منحنى اليوم</h1>
      </header>
      <section>
        <ul className={x.legend}>
          <li>الإنتاج</li>
          <li className={x.keyLoad}>الاستهلاك</li>
          <li className={x.keyNow}>الوقت المحدد</li>
        </ul>
        <DayChart points={points} minute={minute} />
        <p className={x.summary}>
          الإنتاج <span className={s.num}>{fmt(t.solar, 1)}</span> ك.و.س، من الشبكة <span className={s.num}>{fmt(t.imported, 1)}</span>، إلى الشبكة{' '}
          <span className={s.num}>{fmt(t.exported, 1)}</span>، وفر اليوم {sar(daySaving(t, tariff), 2)}
        </p>
      </section>
      <section>
        <div className={x.sectionHead}>
          <h2>الأحمال</h2>
          <button type="button" className={x.btn} onClick={shift}><Icon name="sun" size={16} /> جدولة نهارية</button>
        </div>
        <ul className={x.loads}>
          {loads.map((l) => (
            <li key={l.id} className={l.on ? '' : x.off}>
              <div>
                <strong>{l.name}</strong>
                <span>
                  <span className={s.num}>{l.kw}</span> ك.و لمدة {arCount(l.hours, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}
                </span>
              </div>
              <button type="button" className={x.toggle} aria-pressed={l.on} aria-label={`تشغيل ${l.name} اليوم`} onClick={() => patch(l.id, { on: !l.on })}>
                {l.on ? 'مفعّل' : 'متوقف'}
              </button>
              <div className={x.timeline} aria-hidden="true">
                {l.on && <i style={{ insetInlineStart: `${(l.start / 24) * 100}%`, width: `${(Math.min(l.hours, 24 - l.start) / 24) * 100}%` }} />}
                {l.on && l.start + l.hours > 24 && <i style={{ insetInlineStart: 0, width: `${((l.start + l.hours - 24) / 24) * 100}%` }} />}
              </div>
              <label className={x.startPick}>
                <span>يبدأ</span>
                <select className={x.input} value={l.start} disabled={!l.on} onChange={(e) => patch(l.id, { start: Number(e.target.value) })}>
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>{timeLabel(h * 60)}</option>
                  ))}
                </select>
              </label>
              <details className={x.loadEdit}>
                <summary>تعديل</summary>
                <div>
                  <Field label="القدرة (ك.و)">
                    <input key={l.kw} className={x.input} inputMode="decimal" dir="ltr" defaultValue={l.kw} onBlur={(e) => { const n = Number(latinDecimal(e.target.value)); if (validKw(n)) patch(l.id, { kw: n }); else e.target.value = String(l.kw); }} />
                  </Field>
                  <Field label="الساعات">
                    <input key={l.hours} className={x.input} inputMode="numeric" dir="ltr" defaultValue={l.hours} onBlur={(e) => { const n = Number(latinDecimal(e.target.value)); if (validHours(n)) patch(l.id, { hours: n }); else e.target.value = String(l.hours); }} />
                  </Field>
                  <button type="button" className={x.btnDanger} onClick={() => remove(l)}>حذف الحمل</button>
                </div>
              </details>
            </li>
          ))}
        </ul>
        {!loads.length && <p className={x.muted}>لا توجد أحمال</p>}
        <form className={x.addRow} onSubmit={add} noValidate>
          <Field label="اسم الحمل">
            <input className={x.input} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="القدرة (ك.و)">
            <input className={x.input} inputMode="decimal" dir="ltr" value={power} onChange={(e) => setPower(latinDecimal(e.target.value))} />
          </Field>
          <Field label="الساعات">
            <input className={x.input} inputMode="numeric" dir="ltr" value={hours} onChange={(e) => setHours(latinDecimal(e.target.value))} />
          </Field>
          <button type="submit" className={x.btnPrimary}>إضافة حمل</button>
          {error && <em className={x.error} role="alert">{error}</em>}
        </form>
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
  system: System;
  filter: 'all' | 'weak';
  setFilter: (f: 'all' | 'weak') => void;
}

function Panels({ filter, setFilter, system, panels, param, sun, visit, setVisit, complete, show, href, go }: PanelsProps) {
  const selected = panels.find((p) => p.id === param);

  const back = (
    <Link className={x.back} to={href('panels')} go={() => go('panels')}>
      <Icon name="chevR" size={18} /> كل الألواح
    </Link>
  );
  if (param)
    return (
      <div className={x.page}>
        {back}
        {selected ? (
          <PanelDetail key={selected.id} system={system} panel={selected} panels={panels} sun={sun} visit={visit} setVisit={setVisit} complete={complete} show={show} />
        ) : (
          <>
            <h1>لوح غير موجود</h1>
            <p className={x.muted}>لا يوجد لوح بهذا الرمز، وقد يكون الرابط قديماً.</p>
          </>
        )}
      </div>
    );

  const weakCount = panels.filter((p) => p.health < 90).length;
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>خريطة الألواح</h1>
        <p className={x.siteLine}>
          السلسلة A {panelCount(system.perString + 1)} وB {panelCount(system.perString - 1)} · الكفاءة <span className={s.num}>{Math.round(efficiency(panels) * 100)}%</span>
        </p>
      </header>
        <section className={x.roof}>
          <div className={x.seg} role="group" aria-label="تصفية الألواح">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>كل الألواح</button>
            <button type="button" aria-pressed={filter === 'weak'} onClick={() => setFilter('weak')}>تحتاج انتباهاً ({weakCount})</button>
          </div>
          {filter === 'weak' && !weakCount ? (
            <div className={x.empty}>
              <p>كل الألواح سليمة</p>
              <button type="button" className={x.btn} onClick={() => setFilter('all')}>عرض كل الألواح</button>
            </div>
          ) : (
            (['A', 'B'] as const).map((st) => {
              const all = panels.filter((p) => p.string === st);
              const list = filter === 'weak' ? all.filter((p) => p.health < 90) : all;
              const power = system.kwp * (all.length / panels.length) * SYSTEM_LOSS * sun * efficiency(all);
              return (
                <div key={st} className={x.string}>
                  <h2>
                    السلسلة {st}
                    <span>
                      <span className={s.num}>{fmt(power, 2)}</span> ك.و، <span className={s.num}>{sun > 0 ? Math.round(all.length * (37.2 + 0.8 * efficiency(all))) : 0}</span> فولت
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
    </div>
  );
}

type PanelDetailProps = { system: System; panel: Panel; panels: Panel[]; sun: number; visit: Visit | null } & Pick<PanelsProps, 'setVisit' | 'complete' | 'show'>;

function PanelDetail({ system, panel, panels, sun, visit, setVisit, complete, show }: PanelDetailProps) {
  const [confirm, setConfirm] = useState(false);
  const [moving, setMoving] = useState(false);
  const copy = (ids: string[], booking: Visit | null) => {
    const lines = [
      'طلب فني ألواح شمسية',
      booking ? `الموعد: ${gDate(booking.date, { weekday: 'long', day: 'numeric', month: 'long' })}، ${booking.slot}` : '',
      `العنوان: ${system.city}`,
      ...panels.filter((p) => ids.includes(p.id)).map((p) => `${panelName(p)} | ${p.serial} | ${p.health}%`),
      booking ? `الجوال: ${booking.mobile}` : '',
      booking?.note ? `ملاحظة: ${booking.note}` : '',
    ];
    const done = navigator.clipboard?.writeText(lines.filter(Boolean).join('\n'));
    if (!done) return show('تعذر النسخ من هذا المتصفح', 'err');
    done.then(() => show('نُسخ النص'), () => show('تعذر النسخ من هذا المتصفح', 'err'));
  };
  return (
    <div className={s.stack}>
      <div className={s.spread}>
        <h1>اللوح {panelName(panel)}</h1>
        <span className={x.level} data-tone={panel.health >= 90 ? 'ok' : panel.health >= 70 ? 'warn' : 'bad'}>{issueText[panel.issue]}</span>
      </div>
      <dl className={x.inline}>
        <div><dt>الكفاءة</dt><dd className={s.num}>{panel.health}%</dd></div>
        <div>
          <dt>القدرة الآن</dt>
          <dd>
            <span className={s.num}>{fmt((system.kwp / (system.perString * 2)) * 1000 * SYSTEM_LOSS * sun * (panel.health / 100))}</span> واط
          </dd>
        </div>
      </dl>
      <p className={x.serial}>الرقم التسلسلي <bdi dir="ltr">{panel.serial}</bdi></p>
      {!(panel.issue === 'dust' && visit && !moving) && (
        <button type="button" className={x.btn} onClick={() => copy([panel.id], null)}>نسخ للفني</button>
      )}
      {panel.issue === 'shade' && <p>ظل بين 3 و5 عصراً لا يزول بالغسيل. افحص الخزان والطبق وجدار السطح.</p>}
      {panel.issue === 'dust' &&
        (visit && !moving ? (
          <div className={x.ticket}>
            <strong>{isLate(visit) ? 'زيارة غسيل متأخرة' : 'زيارة غسيل محجوزة'}</strong>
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
              <button type="button" className={x.btnPrimary} onClick={() => complete(visit.panels)}>تسجيل الغسيل</button>
              <button type="button" className={x.btn} onClick={() => setMoving(true)}>تغيير الموعد</button>
              <button type="button" className={x.btn} onClick={() => copy(visit.panels, visit)}>نسخ للفني</button>
              <button type="button" className={x.btn} onClick={() => setConfirm(true)}>إلغاء الزيارة</button>
            </div>
          </div>
        ) : (
          <VisitForm
            ids={panels.filter((p) => p.issue === 'dust').map((p) => p.id)}
            previous={visit}
            setVisit={(v) => {
              setVisit(v);
              setMoving(false);
            }}
            show={show}
          />
        ))}
      {confirm && (
        <Dialog title="إلغاء زيارة الغسيل؟" onClose={() => setConfirm(false)}>
          <p>الغبار باق على الألواح المحددة.</p>
          <div className={s.row}>
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                setVisit(null);
                setConfirm(false);
                show('أُلغيت الزيارة');
              }}
            >
              إلغاء الزيارة
            </button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>الإبقاء عليها</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function VisitForm({ ids, previous, setVisit, show }: { ids: string[]; previous: Visit | null; setVisit: (v: Visit) => void; show: Show }) {
  const min = addDays(today(), 1);
  const max = addDays(today(), 30);
  const days = Array.from({ length: 30 }, (_, i) => addDays(today(), i + 1));
  const [date, setDate] = useState(min);
  const [slot, setSlot] = useState(previous?.slot ?? SLOTS[0]);
  const [mobile, setMobile] = useState(previous?.mobile ?? '');
  const [note, setNote] = useState(previous?.note ?? '');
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
      show('حُجزت زيارة الغسيل');
    }, 800);
  };

  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <p>
        غسيل الغبار عن {panelCount(ids.length)}: <bdi dir="ltr">{ids.join(' ').toUpperCase()}</bdi>
      </p>
      <Field label="يوم الزيارة" error={errors.date}>
        <select className={x.input} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date}>
          {days.map((d) => (
            <option key={d} value={d}>{gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}</option>
          ))}
        </select>
      </Field>
      <Field label="الفترة">
        <select className={x.input} value={slot} onChange={(e) => setSlot(e.target.value)}>
          {SLOTS.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </Field>
      <Field label="رقم الجوال" error={errors.mobile}>
        <input
          className={x.input}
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
        <input className={x.input} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحجز…' : 'حجز الزيارة'}</button>
    </form>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={x.field}>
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

/** Arabic keyboards may type Eastern digits and separators; keep the field in Latin digits. */
const latinDecimal = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[٬,]/g, '').replace(/[٫،]/g, '.');

function SystemForm({ system, setSystem, show }: { system: System; setSystem: (v: System) => void; show: Show }) {
  const [draft, setDraft] = useState({ kwp: String(system.kwp), perString: String(system.perString), battery: String(system.battery), cost: String(system.cost), city: system.city });
  const [error, setError] = useState('');
  const field = (key: keyof typeof draft, label: string) => (
    <Field label={label}>
      <input
        className={x.input}
        inputMode={key === 'city' ? 'text' : 'decimal'}
        dir={key === 'city' ? 'rtl' : 'ltr'}
        value={draft[key]}
        onChange={(e) => setDraft({ ...draft, [key]: key === 'city' ? e.target.value : latinDecimal(e.target.value) })}
      />
    </Field>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: System = { kwp: Number(draft.kwp), perString: Number(draft.perString), battery: Number(draft.battery), cost: Number(draft.cost), city: draft.city.trim() };
    const ok =
      next.kwp >= 1 && next.kwp <= 100 && Number.isInteger(next.perString) && next.perString >= 4 && next.perString <= 14 &&
      draft.battery.trim() !== '' && next.battery >= 0 && next.battery <= 100 && next.cost >= 1000 && next.cost <= 1_000_000 && next.city !== '';
    if (!ok) return setError('القدرة 1 إلى 100، ألواح السلسلة 4 إلى 14، البطارية 0 إلى 100، التكلفة من 1,000، والمدينة مطلوبة.');
    setError('');
    setSystem(next);
    show('حُفظت بيانات النظام');
  };
  return (
    <form className={`${x.panelBox} ${x.systemForm}`} onSubmit={submit} noValidate>
      <h2>بيانات نظامي</h2>
      {field('kwp', 'قدرة الألواح (kWp)')}
      {field('perString', 'متوسط ألواح السلسلة')}
      {field('battery', 'البطارية (ك.و.س، 0 بلا بطارية)')}
      {field('cost', 'تكلفة النظام (ر.س)')}
      {field('city', 'المدينة والحي')}
      <button type="submit" className={x.btnPrimary}>حفظ البيانات</button>
      {error && <em className={x.error} role="alert">{error}</em>}
    </form>
  );
}

function Readings({ readings, setReadings, tariff, show, offerUndo }: { readings: Reading[]; setReadings: (r: Reading[]) => void; tariff: Tariff; show: Show; offerUndo: OfferUndo }) {
  const [month, setMonth] = useState(() => monthsAgo(0));
  const [values, setValues] = useState({ production: '', imported: '', exported: '' });
  const [error, setError] = useState('');
  const rows = [...readings].sort((a, b) => b.month.localeCompare(a.month));
  const sum = (get: (r: Reading) => number) => rows.reduce((a, r) => a + get(r), 0);
  const replace = (next: Reading[], text: string) => {
    const before = readings;
    setReadings(next);
    offerUndo(text, () => setReadings(before));
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    const production = Number(values.production);
    const imported = Number(values.imported);
    const exported = values.exported.trim() === '' ? null : Number(values.exported);
    const valid = (n: number) => n >= 0 && n <= 100000;
    if (!/^\d{4}-\d{2}$/.test(month) || month > monthsAgo(0)) return setError('اختر شهراً حالياً أو سابقاً.');
    if (readings.some((r) => r.month === month)) return setError('لهذا الشهر قراءة مسجلة.');
    if (!values.production.trim() || !values.imported.trim() || !valid(production) || !valid(imported) || (exported !== null && !valid(exported)))
      return setError('أدخل الإنتاج والاستيراد بأرقام من 0 إلى 100,000.');
    setReadings([...readings, { id: uid(), month, production, imported, exported }]);
    setValues({ production: '', imported: '', exported: '' });
    setError('');
    show('أُضيفت القراءة');
  };
  const exportCsv = () => {
    const header = 'الشهر,الإنتاج ك.و.س,الاستيراد ك.و.س,التصدير ك.و.س,الفاتورة ر.س,الوفر ر.س';
    const body = rows.map((r) => [r.month, r.production, r.imported, r.exported ?? '', monthBill(r, tariff).toFixed(2), monthSaving(r, tariff)?.toFixed(2) ?? ''].join(','));
    const url = URL.createObjectURL(new Blob(['\uFEFF' + [header, ...body].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shams-readings.csv';
    a.click();
    URL.revokeObjectURL(url);
  };
  const input = (key: keyof typeof values, label: string) => (
    <Field label={label}>
      <input className={x.input} inputMode="decimal" dir="ltr" value={values[key]} onChange={(e) => setValues({ ...values, [key]: latinDecimal(e.target.value) })} />
    </Field>
  );
  return (
    <section className={x.panelBox}>
      <div className={x.sectionHead}>
        <h2>قراءات العداد</h2>
        <div className={s.row}>
          {rows.length > 0 && <button type="button" className={x.btn} onClick={exportCsv}>تصدير CSV</button>}
        </div>
      </div>
      {rows.length ? (
        <div className={x.tableWrap} tabIndex={0} role="region" aria-label="جدول قراءات العداد">
          <table className={x.table}>
            <thead>
              <tr>
                <th>الشهر</th><th>الإنتاج (ك.و.س)</th><th>الاستيراد</th><th>التصدير</th><th>الفاتورة</th><th>الوفر</th><th aria-label="حذف" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const saving = monthSaving(r, tariff);
                return (
                  <tr key={r.id}>
                    <th scope="row">{monthLabel(r.month)}</th>
                    <td>{fmt(r.production)}</td>
                    <td>{fmt(r.imported)}</td>
                    <td>{r.exported === null ? '\u2014' : fmt(r.exported)}</td>
                    <td>{money(monthBill(r, tariff))}</td>
                    <td>{saving === null ? '\u2014' : money(saving)}</td>
                    <td>
                      <button type="button" className={x.rowDelete} aria-label={`حذف قراءة ${monthLabel(r.month)}`} onClick={() => replace(readings.filter((v) => v.id !== r.id), `حُذفت قراءة ${monthLabel(r.month)}`)}>
                        <Icon name="x" size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">المجموع</th>
                <td>{fmt(sum((r) => r.production))}</td>
                <td>{fmt(sum((r) => r.imported))}</td>
                <td>{fmt(sum((r) => r.exported ?? 0))}</td>
                <td>{money(sum((r) => monthBill(r, tariff)))}</td>
                <td>{money(sum((r) => monthSaving(r, tariff) ?? 0))}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <p className={x.empty}>لا توجد قراءات. أضف قراءة من العداد أو من تطبيق العاكس</p>
      )}
      <form className={x.addRow} onSubmit={add} noValidate>
        <Field label="الشهر">
          <input className={x.input} type="month" max={monthsAgo(0)} value={month} onChange={(e) => setMonth(e.target.value)} />
        </Field>
        {input('production', 'الإنتاج (ك.و.س)')}
        {input('imported', 'الاستيراد (ك.و.س)')}
        {input('exported', 'التصدير (ك.و.س)')}
        <button type="submit" className={x.btnPrimary}>إضافة قراءة</button>
        {error && <em className={x.error} role="alert">{error}</em>}
      </form>
    </section>
  );
}

interface SavingsProps {
  points: Point[];
  tariff: Tariff;
  setTariff: (t: Tariff) => void;
  system: System;
  setSystem: (v: System) => void;
  readings: Reading[];
  setReadings: (r: Reading[]) => void;
  show: Show;
  offerUndo: OfferUndo;
}

function Savings({ points, tariff, setTariff, system, setSystem, readings, setReadings, show, offerUndo }: SavingsProps) {
  const [buy, setBuy] = useState(String(tariff.buy));
  const [high, setHigh] = useState(String(tariff.high));
  const [sell, setSell] = useState(String(tariff.sell));
  const [error, setError] = useState('');
  const [pick, setPick] = useState(MONTH_NOW);
  const [pending, run] = usePending();
  const t = totals(points);
  const year0 = Number(today().slice(0, 4));
  const months = MONTHS.map((m, i) => ({
    name: gDate(`${year0}-${String(i + 1).padStart(2, '0')}-01`, { month: 'long' }),
    value: daySaving(t, tariff) * (m / MONTHS[MONTH_NOW]) * new Date(year0, i + 1, 0).getDate(),
  }));
  const year = months.reduce((a, m) => a + m.value, 0);
  const max = Math.max(...months.map((m) => m.value), 1);
  const dirty = buy !== String(tariff.buy) || high !== String(tariff.high) || sell !== String(tariff.sell);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = Number(buy);
    const h = Number(high);
    const v = Number(sell);
    if (!(b >= 0.05 && b <= 2) || !(h >= b && h <= 2) || !(v >= 0 && v <= b) || sell.trim() === '') {
      setError('سعر الشراء بين 0.05 و2، والشريحة الأعلى لا تقل عنه، والتصدير بين 0 وسعر الشراء.');
      return;
    }
    setError('');
    run(() => {
      setTariff({ buy: b, high: h, sell: v });
      show('حُدّثت التعرفة');
    }, 600);
  };

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>التوفير</h1>
        <p>
          التقدير السنوي {sar(year)}. تكلفة النظام {sar(system.cost)}
          {year > 0 && <>، وتُسترد خلال <span className={s.num}>{fmt(system.cost / year, 1)}</span> سنة</>}.
        </p>
      </header>
      <section className={x.panelBox}>
        <h2>فاتورة اليوم</h2>
        <dl className={x.bill}>
          <div><dt>قراءة السحب أول اليوم</dt><dd className={s.num}>{METER.imported.toFixed(1)}</dd></div>
          <div><dt>قراءة السحب آخر اليوم</dt><dd className={s.num}>{(METER.imported + t.imported).toFixed(1)}</dd></div>
          <div><dt>فرق السحب (ك.و.س)</dt><dd className={s.num}>{t.imported.toFixed(1)}</dd></div>
          <div><dt>قراءة التصدير أول اليوم</dt><dd className={s.num}>{METER.exported.toFixed(1)}</dd></div>
          <div><dt>قراءة التصدير آخر اليوم</dt><dd className={s.num}>{(METER.exported + t.exported).toFixed(1)}</dd></div>
          <div><dt>فرق التصدير (ك.و.س)</dt><dd className={s.num}>{t.exported.toFixed(1)}</dd></div>
          <div><dt>دون نظام شمسي، شاملة الضريبة</dt><dd>{money(t.load * tariff.buy * VAT)}</dd></div>
          <div><dt>السحب من الشبكة</dt><dd>{money(t.imported * tariff.buy)}</dd></div>
          <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{money(t.imported * tariff.buy * (VAT - 1))}</dd></div>
          <div><dt>رصيد التصدير</dt><dd><bdi dir="ltr" className={s.num}>-{fmt(t.exported * tariff.sell, 2)}</bdi> ر.س</dd></div>
          <div className={x.total}>
            <dt>{dayBill(t, tariff) >= 0 ? 'المستحق مع النظام' : 'رصيد لصالحك'}</dt>
            <dd>{money(Math.abs(dayBill(t, tariff)))}</dd>
          </div>
        </dl>
      </section>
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
      <Readings readings={readings} setReadings={setReadings} tariff={tariff} show={show} offerUndo={offerUndo} />
      <SystemForm system={system} setSystem={setSystem} show={show} />
        <form className={`${x.panelBox} ${s.stack}`} onSubmit={submit} noValidate>
          <h2>التعرفة</h2>
          <p className={x.muted}>راجع الأسعار الحالية في فاتورتك</p>
          <Field label="سعر الشراء حتى 6,000 ك.و.س شهرياً (ر.س)">
            <input className={x.input} inputMode="decimal" dir="ltr" value={buy} onChange={(e) => setBuy(latinDecimal(e.target.value))} />
          </Field>
          <Field label="سعر ما فوق 6,000 ك.و.س (ر.س)">
            <input className={x.input} inputMode="decimal" dir="ltr" value={high} onChange={(e) => setHigh(latinDecimal(e.target.value))} />
          </Field>
          <Field label="رصيد التصدير لكل ك.و.س (ر.س)" error={error}>
            <input className={x.input} inputMode="decimal" dir="ltr" value={sell} onChange={(e) => setSell(latinDecimal(e.target.value))} />
          </Field>
          <button type="submit" className={x.btnPrimary} disabled={pending || !dirty}>{pending ? 'جارٍ الحساب…' : 'تحديث التعرفة'}</button>
        </form>
    </div>
  );
}

/* ───────── التنبيهات ───────── */
interface AlertsProps {
  alerts: Alert[];
  hidden: Hidden[];
  setHidden: (h: Hidden[]) => void;
  battery: number;
  reserve: number;
  setReserve: (n: number) => void;
  href: Href;
  go: Go;
}

function Alerts({ alerts, battery, hidden, setHidden, reserve, setReserve, href, go }: AlertsProps) {
  const [tab, setTab] = useState<'open' | 'hidden'>('open');
  const list = alerts.filter((a) => isHidden(hidden, a.id) === (tab === 'hidden'));
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>التنبيهات</h1>
      </header>
      <div className={x.seg} role="group" aria-label="حالة التنبيهات">
        <button type="button" aria-pressed={tab === 'open'} onClick={() => setTab('open')}>القائمة</button>
        <button type="button" aria-pressed={tab === 'hidden'} onClick={() => setTab('hidden')}>
          المخفية ({alerts.filter((a) => isHidden(hidden, a.id)).length})
        </button>
      </div>
      {list.length ? (
        <ul className={x.alerts}>
          {list.map((a, i) => (
            <li key={a.id} data-tone={a.tone}>
              <div>
                <span className={x.level} data-tone={a.tone}>{a.level}</span>
                <h2>{a.title}</h2>
                <p>{a.body}</p>
                {tab === 'hidden' && <p>يعود يوم {gDate(addDays(hidden.find((h) => h.id === a.id)?.date ?? today(), HIDE_DAYS))}</p>}
              </div>
              <div className={s.row}>
                <Link className={i === 0 ? x.btnPrimary : x.btn} to={href(a.page, a.param)} go={() => go(a.page, a.param)}>{a.cta}</Link>
                <button type="button" className={x.btn} onClick={() => setHidden([...hidden.filter((h) => h.id !== a.id), ...(tab === 'open' ? [{ id: a.id, date: today() }] : [])])}>
                  {tab === 'open' ? 'إخفاء' : 'إظهار'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={x.empty}>{tab === 'open' ? 'لا توجد تنبيهات مفتوحة' : 'لا توجد تنبيهات مخفية'}</p>
      )}
      {battery > 0 && <section className={x.panelBox}>
        <h2>احتياط البطارية للانقطاع</h2>
        <p className={x.muted}>{fmt((battery * reserve) / 100, 1)} ك.و.س من {battery}</p>
        <div className={x.reserve}>
          <input type="range" min={5} max={60} step={5} value={reserve} onChange={(e) => setReserve(Number(e.target.value))} aria-label="نسبة احتياط البطارية" />
          <output className={s.num}>{reserve}%</output>
        </div>
      </section>}
    </div>
  );
}

type OfferUndo = (text: string, restore: () => void) => void;

interface Hidden {
  id: string;
  date: string;
}
const HIDE_DAYS = 7;
const isHidden = (list: Hidden[], id: string) => list.some((h) => h.id === id && daysBetween(h.date, today()) < HIDE_DAYS);

/* ───────── التطبيق ───────── */
export default function Shams() {
  const { page, param, go, href } = useRoute('shams', pages, pages[0]);
  const [loads, setLoads] = usePersisted<Load[]>('shams:loads2', LOADS);
  const [washes, setWashes] = usePersisted<Wash[]>('shams:washes', () => [{ id: 'w0', date: addDays(today(), -47), panels: [] }]);
  const [visit, setVisit] = usePersisted<Visit | null>('shams:visit', null);
  const [tariff, setTariff] = usePersisted<Tariff>('shams:tariff2', TARIFF);
  const [system, setSystem] = usePersisted<System>('shams:system', SYSTEM);
  const [readings, setReadings] = usePersisted<Reading[]>('shams:readings', SAMPLE_READINGS);
  const [reserve, setReserve] = usePersisted<number>('shams:reserve', 20);
  const [hidden, setHidden] = usePersisted<Hidden[]>('shams:hiddenAt', []);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  const offerUndo: OfferUndo = (text, restore) => setUndo({ text, restore });
  const [minute, setMinute] = useState(11 * 60 + 40);
  const [running, setRunning] = useState(false);
  const [toast, show] = useToast();
  const [filter, setFilter] = useState<'all' | 'weak'>('all');
  useTitle(`شمس | ${NAV.find((n) => n.id === page)?.label}`);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setMinute((m) => (m + STEP) % 1440), 1200);
    return () => clearInterval(timer);
  }, [running]);

  // seeded readings are s1, s2, ... and the seeded wash is w0; the visitor's entries stay
  useStartBlank(() => {
    setReadings((l) => l.filter((r) => !/^s\d+$/.test(r.id)));
    setWashes((l) => l.filter((w) => w.id !== 'w0'));
    setUndo(null);
  });

  const panels = useMemo(() => buildPanels(system.perString, washes.flatMap((w) => w.panels)), [system.perString, washes]);
  const points = useMemo(() => simulate(system, efficiency(panels), loads, reserve), [system, panels, loads, reserve]);
  const alerts = buildAlerts(panels, points, reserve, system.battery, visit);
  const open = alerts.filter((a) => !isHidden(hidden, a.id));
  const washedOn = washes.reduce((a, w) => (w.date > a ? w.date : a), '');

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={page + param}
      tabs={
        <TabBar
          items={NAV.map((n) => ({ ...n, count: n.id === 'alerts' ? open.length : undefined }))}
          current={page}
          href={(id) => href(id)}
          go={(id) => go(id)}
        />
      }
      overlay={
        <>
          {undo && (
            <div className={x.undoBar} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  undo.restore();
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            </div>
          )}
          <div className={x.toastHost}>
            <Toast toast={toast} />
          </div>
        </>
      }
    >
      <main className={x.main}>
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
            system={system}
            washedOn={washedOn}
          />
        )}
        {page === 'day' && <Day points={points} minute={minute} loads={loads} setLoads={setLoads} tariff={tariff} show={show} offerUndo={offerUndo} />}
        {page === 'panels' && (
          <Panels
            panels={panels}
            param={param}
            sun={sunShape(minute)}
            visit={visit}
            setVisit={setVisit}
            complete={(ids) => {
              const before = { washes, visit };
              setWashes([...washes, { id: uid(), date: today(), panels: ids }]);
              setVisit(null);
              offerUndo(`سُجل غسيل ${panelCount(ids.length)}`, () => {
                setWashes(before.washes);
                setVisit(before.visit);
              });
            }}
            system={system}
            filter={filter}
            setFilter={setFilter}
            show={show}
            href={href}
            go={go}
          />
        )}
        {page === 'panels' && !param && washes.length > 0 && (
          <section className={x.washLog}>
            <h2>سجل الغسيل</h2>
            <ul>
              {[...washes].reverse().map((w) => (
                <li key={w.id}>
                  {gDate(w.date, { day: 'numeric', month: 'long', year: 'numeric' })}
                  {w.panels.length > 0 && <bdi dir="ltr">{w.panels.join(' ').toUpperCase()}</bdi>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {page === 'savings' && (
          <Savings points={points} tariff={tariff} setTariff={setTariff} system={system} setSystem={setSystem} readings={readings} setReadings={setReadings} show={show} offerUndo={offerUndo} />
        )}
        {page === 'alerts' && <Alerts battery={system.battery} alerts={alerts} hidden={hidden} setHidden={setHidden} reserve={reserve} setReserve={setReserve} href={href} go={go} />}
      </main>
    </PhoneStage>
  );
}
