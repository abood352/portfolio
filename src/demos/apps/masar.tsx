import '@fontsource/noto-kufi-arabic/400.css';
import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { fmt, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, Link, s, Tag, Toast } from '../ui';
import x from './masar.module.css';

/* ───────── خريطة مدينة مبسّطة ───────── */
type Pt = [number, number];
const W = 1000;
const H = 620;
const roads: Pt[][] = [
  [[40, 120], [300, 110], [520, 150], [760, 120], [960, 140]],
  [[60, 330], [260, 310], [500, 330], [720, 300], [950, 340]],
  [[80, 540], [320, 520], [560, 560], [800, 520], [940, 560]],
  [[160, 40], [180, 220], [150, 420], [190, 600]],
  [[480, 30], [500, 200], [470, 400], [520, 600]],
  [[820, 40], [800, 230], [840, 430], [810, 600]],
  [[300, 110], [500, 330], [800, 520]],
];
const routes: Pt[][] = [
  [[40, 120], [300, 110], [520, 150], [500, 200], [500, 330], [720, 300], [950, 340]],
  [[160, 40], [180, 220], [260, 310], [500, 330], [470, 400], [520, 600]],
  [[80, 540], [320, 520], [560, 560], [800, 520], [840, 430], [800, 230], [820, 40]],
  [[300, 110], [500, 330], [800, 520], [940, 560]],
  [[960, 140], [760, 120], [800, 230], [720, 300], [500, 330], [260, 310], [60, 330]],
];
const routeNames = ['المستودع ← المنطقة الصناعية', 'الشمال ← سوق الحميدية', 'الجنوب ← مركز التوزيع الشمالي', 'المركز ← الجنوب الشرقي', 'الشرق ← الغرب'];
const places = [
  { at: [70, 95] as Pt, name: 'المستودع المركزي' },
  { at: [530, 600] as Pt, name: 'سوق الحميدية' },
  { at: [905, 365] as Pt, name: 'المنطقة الصناعية' },
  { at: [835, 28] as Pt, name: 'مركز التوزيع الشمالي' },
];

function measure(route: Pt[]) {
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    const d = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
    seg.push(d);
    total += d;
  }
  return { seg, total };
}
const metrics = routes.map(measure);
function pointAt(r: number, dist: number): Pt {
  const { seg } = metrics[r];
  let d = dist;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i]) {
      const t = d / seg[i];
      const a = routes[r][i];
      const b = routes[r][i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    d -= seg[i];
  }
  return routes[r][routes[r].length - 1];
}

interface Vehicle {
  id: string;
  plate: string;
  driver: string;
  kind: string;
  route: number;
  dist: number;
  dir: 1 | -1;
  speed: number;
  fuel: number;
  temp: number | null;
  stoppedFor: number;
  plan: { stopAt: number; stopTicks: number };
  odometer: number;
  overspeed: number;
  stops: number;
  temps: number[];
  speeds: number[];
  track: Pt[];
}
interface Rules {
  speed: number;
  stopMin: number;
  tempMax: number;
  fuelMin: number;
}
type AlertKind = 'speed' | 'stop' | 'temp' | 'fuel';
const alertLabel: Record<AlertKind, string> = { speed: 'تجاوز السرعة', stop: 'توقف غير مجدول', temp: 'ارتفاع حرارة التبريد', fuel: 'وقود منخفض' };
const alertIcon: Record<AlertKind, IconName> = { speed: 'zap', stop: 'pause', temp: 'snow', fuel: 'fuel' };
interface Alert {
  id: string;
  vehicle: string;
  kind: AlertKind;
  detail: string;
  at: number;
  ack: boolean;
}

const seed = (): Vehicle[] =>
  [
    { id: 'v1', plate: 'دمشق 512384', driver: 'أبو سامر', kind: 'شاحنة نقل', route: 0, temp: null },
    { id: 'v2', plate: 'دمشق 774102', driver: 'وسيم قدور', kind: 'شاحنة تبريد', route: 1, temp: 3.2 },
    { id: 'v3', plate: 'ريف دمشق 30871', driver: 'جورج حنا', kind: 'فان توزيع', route: 2, temp: null },
    { id: 'v4', plate: 'دمشق 661925', driver: 'محمد عيسى', kind: 'شاحنة تبريد', route: 3, temp: 4.1 },
    { id: 'v5', plate: 'حمص 220417', driver: 'علي صبح', kind: 'شاحنة نقل', route: 4, temp: null },
  ].map((v, i) => ({
    ...v,
    dist: metrics[v.route].total * (0.1 + i * 0.17),
    dir: 1 as const,
    speed: 40,
    fuel: 92 - i * 14,
    stoppedFor: 0,
    plan: { stopAt: 12 + i * 9, stopTicks: 8 + i * 2 },
    odometer: 0,
    overspeed: 0,
    stops: 0,
    temps: [],
    speeds: [],
    track: [],
  }));

const TICK_MS = 700;
const KM_PER_PX = 0.02;
const colors = ['#1d4ed8', '#ea580c', '#9333ea', '#0f766e', '#db2777'];
const clockOf = (tick: number) => {
  const m = 7 * 60 + tick;
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

const pages = ['live', 'vehicles', 'vehicle', 'alerts', 'rules', 'reports'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { live: 'المراقبة الحية', vehicles: 'المركبات', vehicle: 'مركبة', alerts: 'التنبيهات', rules: 'قواعد التنبيه', reports: 'التقارير' };

export default function Masar() {
  const { page, param, go, href } = useRoute('masar', pages, 'live');
  const [rules, setRules] = usePersisted<Rules>('masar:rules', { speed: 70, stopMin: 6, tempMax: 6, fuelMin: 20 });
  const [vehicles, setVehicles] = useState(seed);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [rate, setRate] = useState(1);
  const [selected, setSelected] = useState('v2');
  const [replay, setReplay] = useState<number | null>(null);
  const [toast, show] = useToast();
  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  const vehiclesRef = useRef(vehicles);
  vehiclesRef.current = vehicles;
  const detail = page === 'vehicle' ? vehicles.find((v) => v.id === param) : undefined;
  useTitle(`${detail?.plate ?? pageTitle[page]} — مسار`);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTick((t) => t + 1), TICK_MS / rate);
    return () => clearInterval(timer);
  }, [running, rate]);

  useEffect(() => {
    if (tick === 0) return;
    const r = rulesRef.current;
    const raised: Alert[] = [];
    setVehicles(
      vehiclesRef.current.map((v) => {
        const n = { ...v };
        const target = 35 + 30 * Math.sin((tick + v.route * 7) / 6) + (v.id === 'v3' && tick % 40 > 30 ? 25 : 0);
        const stopping = tick >= v.plan.stopAt && tick < v.plan.stopAt + v.plan.stopTicks;
        if (stopping) {
          n.speed = 0;
          n.stoppedFor = v.stoppedFor + 1;
          if (v.stoppedFor === 0) n.stops += 1;
        } else {
          if (tick === v.plan.stopAt + v.plan.stopTicks) n.plan = { stopAt: tick + 25 + Math.floor(Math.random() * 30), stopTicks: 3 + Math.floor(Math.random() * 9) };
          n.stoppedFor = 0;
          n.speed = Math.max(10, Math.round(v.speed + (target - v.speed) * 0.5 + (Math.random() - 0.5) * 6));
        }
        const px = n.speed / KM_PER_PX / 60 / 6;
        n.dist = v.dist + px * v.dir;
        if (n.dist >= metrics[v.route].total || n.dist <= 0) {
          n.dir = v.dir === 1 ? -1 : 1;
          n.dist = Math.max(0, Math.min(metrics[v.route].total, n.dist));
        }
        n.odometer = v.odometer + n.speed / 60;
        n.fuel = Math.max(0, v.fuel - (n.speed > 0 ? 0.18 + n.speed / 900 : 0.02));
        if (n.fuel < 8) n.fuel = 95;
        if (v.temp !== null) {
          const drift = v.id === 'v4' && tick % 60 > 35 ? 0.35 : -0.12;
          n.temp = Math.max(1.5, Math.min(11, v.temp + drift + (Math.random() - 0.5) * 0.3));
          n.temps = [...v.temps, n.temp].slice(-60);
        }
        n.speeds = [...v.speeds, n.speed].slice(-60);
        n.track = [...v.track, pointAt(v.route, n.dist)].slice(-120);
        const add = (kind: AlertKind, d: string) => raised.push({ id: `${v.id}-${kind}-${tick}`, vehicle: v.id, kind, detail: d, at: tick, ack: false });
        if (n.speed > r.speed && v.speed <= r.speed) {
          n.overspeed += 1;
          add('speed', `${n.speed} كم/سا (الحد ${r.speed})`);
        }
        if (n.stoppedFor === r.stopMin) add('stop', `متوقف منذ ${n.stoppedFor} دقائق`);
        if (n.temp !== null && v.temp !== null && n.temp > r.tempMax && v.temp <= r.tempMax) add('temp', `${n.temp.toFixed(1)}° (الحد ${r.tempMax}°)`);
        if (n.fuel < r.fuelMin && v.fuel >= r.fuelMin) add('fuel', `${Math.round(n.fuel)}%`);
        return n;
      }),
    );
    if (raised.length) {
      setAlerts((a) => [...raised, ...a].slice(0, 120));
      const first = raised[0];
      show(`${alertLabel[first.kind]} — ${vehiclesRef.current.find((v) => v.id === first.vehicle)?.plate}`, 'err');
    }
  }, [tick, show]);

  const open = alerts.filter((a) => !a.ack);
  const state = (v: Vehicle) => (v.speed === 0 ? (v.stoppedFor >= rules.stopMin ? 'bad' : 'warn') : v.speed > rules.speed ? 'bad' : 'ok');
  const stateLabel = (v: Vehicle) => (v.speed === 0 ? `متوقف ${v.stoppedFor} د` : v.speed > rules.speed ? 'سرعة زائدة' : 'يسير');
  const vehicle = vehicles.find((v) => v.id === selected)!;
  const plate = (id: string) => vehicles.find((v) => v.id === id)?.plate;

  const L = ({ to, p, children, className }: { to: Page; p?: string; children: ReactNode; className?: string }) => (
    <Link to={href(to, p)} go={() => go(to, p)} className={className} current={page === to || (to === 'vehicles' && page === 'vehicle')}>
      {children}
    </Link>
  );
  const nav: { id: Page; label: string; icon: IconName; count?: number }[] = [
    { id: 'live', label: 'المراقبة الحية', icon: 'map' },
    { id: 'vehicles', label: 'المركبات', icon: 'truck' },
    { id: 'alerts', label: 'التنبيهات', icon: 'alert', count: open.length },
    { id: 'rules', label: 'القواعد', icon: 'sliders' },
    { id: 'reports', label: 'التقارير', icon: 'chart' },
  ];

  return (
    <div className={x.theme}>
      <header className={x.bar}>
        <span className={x.brand}>
          <i>م</i> مسار
        </span>
        <nav className={x.tabs} aria-label="الأقسام">
          {nav.map((n) => (
            <L key={n.id} to={n.id}>
              <Icon name={n.icon} size={16} />
              {n.label}
              {!!n.count && <em>{n.count}</em>}
            </L>
          ))}
        </nav>
        <div className={x.clock}>
          <span className={`${x.live} ${running ? '' : x.paused}`}>
            <span className={x.clockText}>{running ? 'بث مباشر' : 'متوقف'}</span>
          </span>
          <span className={x.mono}>{clockOf(tick)}</span>
          <div className={x.ctrl}>
            <button onClick={() => setRunning(!running)} aria-label={running ? 'إيقاف' : 'تشغيل'}>
              <Icon name={running ? 'pause' : 'play'} size={12} />
            </button>
            {[1, 3, 8].map((r) => (
              <button key={r} aria-pressed={rate === r} onClick={() => setRate(r)}>
                {r}×
              </button>
            ))}
          </div>
        </div>
      </header>

      {page === 'live' && (
        <div className={x.mapStage}>
          <MapView vehicles={vehicles} selected={selected} onSelect={(id) => (setSelected(id), setReplay(null))} replay={replay} state={state} />
          <div className={`${x.float} ${x.floatStart}`}>
            <div className={x.glass}>
              <div className={x.kpis}>
                <div className={x.kpi}>
                  <small>تسير الآن</small>
                  <b className={s.num}>
                    {vehicles.filter((v) => v.speed > 0).length}/{vehicles.length}
                  </b>
                </div>
                <div className={x.kpi}>
                  <small>تنبيهات مفتوحة</small>
                  <b className={s.num} style={{ color: open.length ? 'var(--danger)' : undefined }}>
                    {open.length}
                  </b>
                </div>
                <div className={x.kpi}>
                  <small>متوسط السرعة</small>
                  <b className={s.num}>{Math.round(vehicles.reduce((a, v) => a + v.speed, 0) / vehicles.length)}</b>
                </div>
                <div className={x.kpi}>
                  <small>مسافة اليوم</small>
                  <b className={s.num}>{fmt(vehicles.reduce((a, v) => a + v.odometer, 0), 1)} كم</b>
                </div>
              </div>
            </div>
            <div className={x.glass} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <h3>
                الأسطول <L to="vehicles" className={x.link}>الجدول</L>
              </h3>
              <div className={x.scrollList}>
                {vehicles.map((v, i) => (
                  <button key={v.id} className={`${x.vrow} ${v.id === selected ? x.vrowOn : ''}`} onClick={() => (setSelected(v.id), setReplay(null))}>
                    <span className={x.vdot} style={{ background: colors[i] }}>
                      {i + 1}
                    </span>
                    <span className={s.grow}>
                      <b style={{ color: 'var(--ink)', display: 'block' }}>{v.plate}</b>
                      <span className={s.small} style={{ color: 'var(--text-muted)' }}>
                        {v.driver} · <span className={s.num}>{v.speed}</span> كم/سا
                      </span>
                    </span>
                    <Tag t={state(v)}>{stateLabel(v)}</Tag>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className={`${x.float} ${x.floatEnd}`}>
            <div className={x.glass}>
              <h3>
                {vehicle.plate} <L to="vehicle" p={vehicle.id} className={x.link}>التفاصيل</L>
              </h3>
              <p className={s.small} style={{ color: 'var(--text-muted)', marginBottom: 8 }}>
                {vehicle.kind} · {routeNames[vehicle.route]}
              </p>
              <div className={x.kpis}>
                <div className={x.kpi}>
                  <small>السرعة</small>
                  <b className={s.num}>{vehicle.speed}</b>
                </div>
                <div className={x.kpi}>
                  <small>الوقود</small>
                  <b className={s.num}>{Math.round(vehicle.fuel)}%</b>
                </div>
                <div className={x.kpi}>
                  <small>الحرارة</small>
                  <b className={s.num}>{vehicle.temp === null ? '—' : `${vehicle.temp.toFixed(1)}°`}</b>
                </div>
                <div className={x.kpi}>
                  <small>المسافة</small>
                  <b className={s.num}>{vehicle.odometer.toFixed(1)}</b>
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <Spark values={vehicle.temp !== null ? vehicle.temps : vehicle.speeds} limit={vehicle.temp !== null ? rules.tempMax : rules.speed} max={vehicle.temp !== null ? 12 : 110} color={colors[vehicles.indexOf(vehicle)]} />
              </div>
              {vehicle.track.length > 5 && (
                <label className={s.field} style={{ marginTop: 8 }}>
                  <span>إعادة عرض المسار {replay !== null && `(قبل ${vehicle.track.length - 1 - replay} د)`}</span>
                  <input type="range" min={0} max={vehicle.track.length - 1} value={replay ?? vehicle.track.length - 1} onChange={(e) => setReplay(Number(e.target.value))} style={{ accentColor: '#f2a900', direction: 'ltr' }} />
                </label>
              )}
            </div>
            <div className={x.glass} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <h3>
                آخر التنبيهات <L to="alerts" className={x.link}>الكل</L>
              </h3>
              <div className={x.scrollList}>
                {alerts.slice(0, 12).map((a) => (
                  <div key={a.id} className={s.row} style={{ flexWrap: 'nowrap', padding: '6px 0', borderBottom: '1px solid var(--border)', opacity: a.ack ? 0.5 : 1 }}>
                    <Icon name={alertIcon[a.kind]} size={16} style={{ color: a.kind === 'fuel' ? 'var(--warn)' : 'var(--danger)' }} />
                    <span className={s.grow}>
                      <b style={{ color: 'var(--ink)' }}>{alertLabel[a.kind]}</b>
                      <span className={s.small} style={{ display: 'block', color: 'var(--text-muted)' }}>
                        {plate(a.vehicle)} · {a.detail}
                      </span>
                    </span>
                    <span className={x.mono} style={{ fontSize: '0.72rem', fontWeight: 400 }}>
                      {clockOf(a.at)}
                    </span>
                  </div>
                ))}
                {alerts.length === 0 && <p className={s.small} style={{ color: 'var(--text-muted)' }}>لا تنبيهات بعد.</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {page !== 'live' && (
        <main className={x.page} key={page + param}>
          {page === 'vehicles' && (
            <>
              <div className={x.title}>
                <h1>المركبات</h1>
                <p>{vehicles.length} مركبات في الخدمة اليوم</p>
              </div>
              <div className={x.panel}>
                <table className={x.table}>
                  <thead>
                    <tr>
                      <th>المركبة</th>
                      <th>السائق</th>
                      <th>النوع</th>
                      <th>الخط</th>
                      <th>السرعة</th>
                      <th>الوقود</th>
                      <th>الحرارة</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vehicles.map((v, i) => (
                      <tr key={v.id}>
                        <td>
                          <L to="vehicle" p={v.id} className={x.link}>
                            <span className={x.vdot} style={{ background: colors[i], display: 'inline-grid', marginInlineEnd: 8, verticalAlign: 'middle' }}>
                              {i + 1}
                            </span>
                            {v.plate}
                          </L>
                        </td>
                        <td>{v.driver}</td>
                        <td>{v.kind}</td>
                        <td>{routeNames[v.route]}</td>
                        <td className={s.num}>{v.speed} كم/سا</td>
                        <td style={{ minWidth: 110 }}>
                          <Bar value={v.fuel} color={v.fuel < rules.fuelMin ? 'var(--danger)' : '#1c2430'} />
                        </td>
                        <td className={s.num}>{v.temp === null ? '—' : `${v.temp.toFixed(1)}°`}</td>
                        <td>
                          <Tag t={state(v)}>{stateLabel(v)}</Tag>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {page === 'vehicle' &&
            (detail ? (
              <>
                <div className={x.title}>
                  <p className={s.small}>
                    <L to="vehicles" className={x.link}>
                      المركبات
                    </L>{' '}
                    ‹ {detail.plate}
                  </p>
                  <h1>
                    {detail.plate} <Tag t={state(detail)}>{stateLabel(detail)}</Tag>
                  </h1>
                  <p>
                    {detail.kind} · السائق {detail.driver} · {routeNames[detail.route]}
                  </p>
                </div>
                <div className={x.two}>
                  <div className={x.panel} style={{ overflow: 'hidden' }}>
                    <MapView vehicles={vehicles} selected={detail.id} onSelect={(id) => go('vehicle', id)} replay={null} state={state} />
                  </div>
                  <div className={s.stack} style={{ gap: 14 }}>
                    <div className={`${x.panel} ${x.panelPad}`}>
                      <div className={x.kpis}>
                        <div className={x.kpi}>
                          <small>السرعة الآن</small>
                          <b className={s.num}>{detail.speed} كم/سا</b>
                        </div>
                        <div className={x.kpi}>
                          <small>مسافة اليوم</small>
                          <b className={s.num}>{detail.odometer.toFixed(1)} كم</b>
                        </div>
                        <div className={x.kpi}>
                          <small>تجاوزات السرعة</small>
                          <b className={s.num}>{detail.overspeed}</b>
                        </div>
                        <div className={x.kpi}>
                          <small>التوقفات</small>
                          <b className={s.num}>{detail.stops}</b>
                        </div>
                      </div>
                    </div>
                    <div className={`${x.panel} ${x.panelPad}`}>
                      <p className={s.small} style={{ color: 'var(--text-muted)', marginBottom: 6 }}>
                        السرعة — آخر ساعة
                      </p>
                      <Spark values={detail.speeds} limit={rules.speed} max={110} color="#1d4ed8" tall />
                      {detail.temp !== null && (
                        <>
                          <p className={s.small} style={{ color: 'var(--text-muted)', margin: '12px 0 6px' }}>
                            حرارة صندوق التبريد
                          </p>
                          <Spark values={detail.temps} limit={rules.tempMax} max={12} color="#ea580c" tall />
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className={x.panel}>
                  <table className={x.table}>
                    <thead>
                      <tr>
                        <th>الوقت</th>
                        <th>التنبيه</th>
                        <th>التفاصيل</th>
                      </tr>
                    </thead>
                    <tbody>
                      {alerts
                        .filter((a) => a.vehicle === detail.id)
                        .map((a) => (
                          <tr key={a.id}>
                            <td className={x.mono}>{clockOf(a.at)}</td>
                            <td>{alertLabel[a.kind]}</td>
                            <td>{a.detail}</td>
                          </tr>
                        ))}
                      {!alerts.some((a) => a.vehicle === detail.id) && (
                        <tr>
                          <td colSpan={3} style={{ color: 'var(--text-muted)' }}>
                            لا تنبيهات لهذه المركبة.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className={s.empty}>لا مركبة بهذا الرقم.</p>
            ))}

          {page === 'alerts' && (
            <>
              <div className={`${x.title} ${s.spread}`}>
                <div>
                  <h1>التنبيهات</h1>
                  <p>{open.length} مفتوحة من {alerts.length}</p>
                </div>
                <button className={s.btn} disabled={!open.length} onClick={() => setAlerts((a) => a.map((y) => ({ ...y, ack: true })))}>
                  تأكيد الكل
                </button>
              </div>
              <div className={x.panel}>
                <table className={x.table}>
                  <thead>
                    <tr>
                      <th>الوقت</th>
                      <th>المركبة</th>
                      <th>التنبيه</th>
                      <th>التفاصيل</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {alerts.map((a) => (
                      <tr key={a.id} style={{ opacity: a.ack ? 0.5 : 1 }}>
                        <td className={x.mono}>{clockOf(a.at)}</td>
                        <td>
                          <L to="vehicle" p={a.vehicle} className={x.link}>
                            {plate(a.vehicle)}
                          </L>
                        </td>
                        <td>
                          <Tag t={a.kind === 'fuel' ? 'warn' : 'bad'}>{alertLabel[a.kind]}</Tag>
                        </td>
                        <td>{a.detail}</td>
                        <td>
                          {a.ack ? (
                            <span style={{ color: 'var(--text-muted)' }}>مؤكَّد</span>
                          ) : (
                            <button className={`${s.btnPrimary} ${s.sm}`} onClick={() => setAlerts((all) => all.map((y) => (y.id === a.id ? { ...y, ack: true } : y)))}>
                              تأكيد
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {alerts.length === 0 && (
                      <tr>
                        <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                          لا تنبيهات بعد. اترك المحاكاة تعمل أو خفّض حدود القواعد.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {page === 'rules' && (
            <>
              <div className={x.title}>
                <h1>قواعد التنبيه</h1>
                <p>تُقيَّم من النبضة التالية للمحاكاة وتُحفظ لزيارتك القادمة.</p>
              </div>
              <div className={x.grid}>
                {(
                  [
                    ['speed', 'حد السرعة', 'كم/سا', 30, 120, 5, 'zap'],
                    ['stopMin', 'توقف غير مجدول بعد', 'دقائق', 2, 20, 1, 'pause'],
                    ['tempMax', 'أعلى حرارة للتبريد', '°م', 2, 10, 0.5, 'snow'],
                    ['fuelMin', 'تنبيه الوقود تحت', '%', 5, 50, 5, 'fuel'],
                  ] as [keyof Rules, string, string, number, number, number, IconName][]
                ).map(([key, label, unit, min, max, step, icon]) => (
                  <div key={key} className={`${x.panel} ${x.panelPad}`}>
                    <p className={s.row} style={{ color: 'var(--text-muted)' }}>
                      <Icon name={icon} size={16} style={{ color: 'var(--amber)' }} /> {label}
                    </p>
                    <strong className={x.mono} style={{ fontSize: '1.8rem', display: 'block', margin: '6px 0' }}>
                      {rules[key]} <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>{unit}</span>
                    </strong>
                    <input type="range" min={min} max={max} step={step} value={rules[key]} onChange={(e) => setRules({ ...rules, [key]: Number(e.target.value) })} style={{ width: '100%', accentColor: '#f2a900', direction: 'ltr' }} aria-label={label} />
                  </div>
                ))}
              </div>
              <button className={s.btn} style={{ alignSelf: 'flex-start' }} onClick={() => (setRules({ speed: 70, stopMin: 6, tempMax: 6, fuelMin: 20 }), show('أُعيدت القيم الافتراضية'))}>
                القيم الافتراضية
              </button>
            </>
          )}

          {page === 'reports' && (
            <>
              <div className={x.title}>
                <h1>تقرير أداء السائقين</h1>
                <p>يُحسب من بيانات اليوم: المسافة، تجاوزات السرعة، والتوقفات.</p>
              </div>
              <div className={x.panel}>
                <table className={x.table}>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>السائق</th>
                      <th>المركبة</th>
                      <th>المسافة</th>
                      <th>تجاوزات</th>
                      <th>توقفات</th>
                      <th>التقييم</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vehicles
                      .map((v) => ({ v, score: Math.max(0, 100 - v.overspeed * 8 - v.stops * 3) }))
                      .sort((a, b) => b.score - a.score)
                      .map(({ v, score }, i) => (
                        <tr key={v.id}>
                          <td className={x.mono}>{i + 1}</td>
                          <td>{v.driver}</td>
                          <td>
                            <L to="vehicle" p={v.id} className={x.link}>
                              {v.plate}
                            </L>
                          </td>
                          <td className={s.num}>{v.odometer.toFixed(1)} كم</td>
                          <td className={s.num}>{v.overspeed}</td>
                          <td className={s.num}>{v.stops}</td>
                          <td style={{ minWidth: 150 }}>
                            <div className={s.row} style={{ flexWrap: 'nowrap' }}>
                              <div className={s.grow}>
                                <Bar value={score} color={score < 70 ? 'var(--danger)' : '#15803d'} />
                              </div>
                              <span className={x.mono}>{score}</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </main>
      )}
      <Toast toast={toast} />
    </div>
  );
}

function MapView({ vehicles, selected, onSelect, replay, state }: { vehicles: Vehicle[]; selected: string; onSelect: (id: string) => void; replay: number | null; state: (v: Vehicle) => string }) {
  const v = vehicles.find((y) => y.id === selected)!;
  const ci = vehicles.indexOf(v);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block', width: '100%', background: '#eceee6' }} role="img" aria-label="خريطة مواقع المركبات">
      <defs>
        <pattern id="mgrid" width="25" height="25" patternUnits="userSpaceOnUse">
          <rect width="25" height="25" fill="#eceee6" /><rect x="3" y="3" width="19" height="19" rx="2" fill="#e3e6dc" />
        </pattern>
        <filter id="glow">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <rect x={-500} y={-300} width={W + 1000} height={H + 600} fill="url(#mgrid)" />
      <ellipse cx="640" cy="215" rx="70" ry="42" fill="#cfe5c6" /><ellipse cx="300" cy="420" rx="60" ry="30" fill="#cfe5c6" /><path d="M-200 450 C 200 420 300 470 520 440 S 800 470 1200 430" stroke="#b9d5ea" strokeWidth="24" fill="none" />
      {roads.map((r, i) => (
        <polyline key={i} points={r.map((p) => p.join(',')).join(' ')} stroke="#d0d4ca" strokeWidth="15" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {roads.map((r, i) => (
        <polyline key={`c${i}`} points={r.map((p) => p.join(',')).join(' ')} stroke="#ffffff" strokeWidth="11" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {places.map((p) => (
        <g key={p.name}>
          <circle cx={p.at[0]} cy={p.at[1]} r="6" fill="#1c2430" stroke="#fff" strokeWidth="2" />
          <text x={p.at[0] - 12} y={p.at[1] + 5} fill="#4b5563" fontSize="14" fontWeight="600" paintOrder="stroke" stroke="#eceee6" strokeWidth="4" fontFamily="Noto Kufi Arabic, sans-serif" textAnchor="end">
            {p.name}
          </text>
        </g>
      ))}
      <polyline points={routes[v.route].map((p) => p.join(',')).join(' ')} stroke={colors[ci]} strokeOpacity=".25" strokeWidth="10" fill="none" strokeLinejoin="round" />
      <polyline points={v.track.map((p) => p.join(',')).join(' ')} stroke={colors[ci]} strokeWidth="3" fill="none" filter="url(#glow)" />
      <polyline points={v.track.map((p) => p.join(',')).join(' ')} stroke={colors[ci]} strokeWidth="2" fill="none" />
      {replay !== null && v.track[replay] && <circle cx={v.track[replay][0]} cy={v.track[replay][1]} r="12" fill="none" stroke="#1c2430" strokeWidth="2" strokeDasharray="4 3" />}
      {vehicles.map((y, i) => {
        const [px, py] = pointAt(y.route, y.dist);
        const st = state(y);
        return (
          <g key={y.id} transform={`translate(${px} ${py})`} style={{ cursor: 'pointer', transition: 'transform 700ms linear' }} onClick={() => onSelect(y.id)}>
            {st !== 'ok' && <circle r="22" fill={st === 'bad' ? '#dc2626' : '#f2a900'} opacity=".22"><animate attributeName="r" values="14;26;14" dur="1.6s" repeatCount="indefinite" /></circle>}
            <circle r={y.id === selected ? 14 : 10} fill={colors[i]} stroke="#fff" strokeWidth={3} />
            <text y="4.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Spark({ values, limit, max, color, tall }: { values: number[]; limit: number; max: number; color: string; tall?: boolean }) {
  if (values.length < 2) return <p className={s.small} style={{ color: 'var(--text-muted)' }}>تُجمع القراءات…</p>;
  const w = 300;
  const h = tall ? 110 : 64;
  const y = (v: number) => h - (v / max) * h;
  const pts = values.map((v, i) => `${(i / 59) * w},${y(v)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: h, direction: 'ltr' }} role="img" aria-label="منحنى القراءات">
      <polygon points={`0,${h} ${pts} ${((values.length - 1) / 59) * w},${h}`} fill={color} opacity=".12" />
      <line x1="0" x2={w} y1={y(limit)} y2={y(limit)} stroke="#dc2626" strokeDasharray="4 4" />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" />
    </svg>
  );
}
