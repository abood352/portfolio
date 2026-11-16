import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt, usePersisted, useToast } from '../kit';
import { AppLayout, Bar, PageHead, s, Stat, Tag, Toast } from '../ui';

/* ───────── خريطة مدينة مبسّطة (إحداثيات SVG) ───────── */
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
const places = [
  { at: [70, 95] as Pt, name: 'المستودع المركزي' },
  { at: [520, 620 - 20] as Pt, name: 'سوق الحميدية' },
  { at: [905, 365] as Pt, name: 'المنطقة الصناعية' },
  { at: [820, 25] as Pt, name: 'مركز التوزيع الشمالي' },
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

/* ───────── المركبات ───────── */
interface Vehicle {
  id: string;
  plate: string;
  driver: string;
  route: number;
  dist: number;
  dir: 1 | -1;
  speed: number;
  fuel: number;
  temp: number | null;
  stoppedFor: number;
  /** أحداث مفروضة للمحاكاة */
  plan: { stopAt: number; stopTicks: number };
  odometer: number;
  overspeed: number;
  stops: number;
  temps: number[];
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
    { id: 'v1', plate: 'دمشق 512384', driver: 'أبو سامر', route: 0, temp: null },
    { id: 'v2', plate: 'دمشق 774102', driver: 'وسيم ق.', route: 1, temp: 3.2 },
    { id: 'v3', plate: 'ريف دمشق 30871', driver: 'جورج ح.', route: 2, temp: null },
    { id: 'v4', plate: 'دمشق 661925', driver: 'محمد ع.', route: 3, temp: 4.1 },
    { id: 'v5', plate: 'حمص 220417', driver: 'علي ص.', route: 4, temp: null },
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
    track: [],
  }));

/** دقيقة محاكاة لكل نبضة */
const TICK_MS = 700;
const MIN_PER_TICK = 1;
const KM_PER_PX = 0.02;

type Tab = 'map' | 'alerts' | 'rules' | 'reports';
const colors = ['#428177', '#b9a779', '#d0566a', '#6fb3a6', '#c79a3c'];

export default function Masar() {
  const [tab, setTab] = useState<Tab>('map');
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

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTick((t) => t + 1), TICK_MS / rate);
    return () => clearInterval(timer);
  }, [running, rate]);

  // خطوة المحاكاة: حركة، حساسات، ثم تقييم قواعد التنبيه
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
          n.stoppedFor = v.stoppedFor + MIN_PER_TICK;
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
        n.odometer = v.odometer + (n.speed / 60) * MIN_PER_TICK;
        n.fuel = Math.max(0, v.fuel - (n.speed > 0 ? 0.18 + n.speed / 900 : 0.02));
        if (n.fuel < 8) n.fuel = 95; // تعبئة في المحطة
        if (v.temp !== null) {
          const drift = v.id === 'v4' && tick % 60 > 35 ? 0.35 : -0.12;
          n.temp = Math.max(1.5, Math.min(11, v.temp + drift + (Math.random() - 0.5) * 0.3));
          n.temps = [...v.temps, n.temp].slice(-48);
        }
        n.track = [...v.track, pointAt(v.route, n.dist)].slice(-120);

        const add = (kind: AlertKind, detail: string) => raised.push({ id: `${v.id}-${kind}-${tick}`, vehicle: v.id, kind, detail, at: tick, ack: false });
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
    if (raised.length) setAlerts((a) => [...raised, ...a].slice(0, 80));
  }, [tick]);

  const vehicle = vehicles.find((v) => v.id === selected)!;
  const open = alerts.filter((a) => !a.ack);
  const lastAlert = open[0];
  useEffect(() => {
    if (lastAlert && lastAlert.at === tick) {
      const v = vehicles.find((x) => x.id === lastAlert.vehicle);
      show(`${alertLabel[lastAlert.kind]} — ${v?.plate}`, 'err');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastAlert?.id]);

  const clock = useMemo(() => {
    const m = 7 * 60 + tick * MIN_PER_TICK;
    return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }, [tick]);

  const state = (v: Vehicle) => (v.speed === 0 ? (v.stoppedFor >= rules.stopMin ? 'bad' : 'warn') : v.speed > rules.speed ? 'bad' : 'ok');
  const stateLabel = (v: Vehicle) => (v.speed === 0 ? `متوقف ${v.stoppedFor} د` : v.speed > rules.speed ? 'سرعة زائدة' : 'يسير');

  return (
    <>
      <AppLayout<Tab>
        current={tab}
        onNav={setTab}
        nav={[
          { id: 'map', label: 'الخريطة المباشرة' },
          { id: 'alerts', label: 'التنبيهات', count: open.length },
          { id: 'rules', label: 'قواعد التنبيه' },
          { id: 'reports', label: 'تقارير السائقين' },
        ]}
        note="محاكاة حية: المواقع وقراءات الحساسات تتولد في المتصفح كل لحظة، والتنبيهات تُقيَّم من القواعد التي تحددها."
      >
        <PageHead title={tab === 'map' ? 'الأسطول الآن' : tab === 'alerts' ? 'التنبيهات' : tab === 'rules' ? 'قواعد التنبيه' : 'تقارير السائقين'} sub={<>الوقت في المحاكاة <b className={s.num}>{clock}</b> · {vehicles.filter((v) => v.speed > 0).length} مركبات تسير</>}>
          <button className={s.btn} onClick={() => setRunning(!running)}>
            {running ? '❚❚ إيقاف' : '▶ تشغيل'}
          </button>
          <div className={s.segmented}>
            {[1, 3, 8].map((x) => (
              <button key={x} aria-pressed={rate === x} onClick={() => setRate(x)}>
                {x}×
              </button>
            ))}
          </div>
        </PageHead>

        {tab === 'map' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
            <div className={s.card} style={{ padding: 0, overflow: 'hidden', flex: '2 1 520px', minWidth: 0 }}>
              <svg viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', background: '#0d1f1d' }} role="img" aria-label="خريطة مواقع المركبات">
                <defs>
                  <pattern id="blocks" width="40" height="40" patternUnits="userSpaceOnUse">
                    <rect width="40" height="40" fill="#102624" />
                    <rect x="4" y="4" width="32" height="32" rx="4" fill="#15302d" />
                  </pattern>
                </defs>
                <rect width={W} height={H} fill="url(#blocks)" />
                <path d="M0 450 C 200 420 300 470 520 440 S 800 470 1000 430" stroke="#1f4b5a" strokeWidth="22" fill="none" opacity=".8" />
                {roads.map((r, i) => (
                  <polyline key={i} points={r.map((p) => p.join(',')).join(' ')} stroke="#2f4a46" strokeWidth="14" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                ))}
                {roads.map((r, i) => (
                  <polyline key={`c${i}`} points={r.map((p) => p.join(',')).join(' ')} stroke="#4f6b66" strokeWidth="1.5" strokeDasharray="10 12" fill="none" />
                ))}
                {places.map((p) => (
                  <g key={p.name}>
                    <rect x={p.at[0] - 6} y={p.at[1] - 6} width="12" height="12" rx="3" fill="#b9a779" />
                    <text x={p.at[0] + 12} y={p.at[1] + 5} fill="#edebe0" fontSize="16" fontFamily="Almarai, sans-serif" textAnchor="start" style={{ direction: 'rtl' }}>
                      {p.name}
                    </text>
                  </g>
                ))}
                {/* مسار المركبة المختارة وأثرها */}
                <polyline points={routes[vehicle.route].map((p) => p.join(',')).join(' ')} stroke={colors[vehicles.indexOf(vehicle)]} strokeOpacity=".35" strokeWidth="8" fill="none" strokeLinejoin="round" />
                <polyline points={vehicle.track.map((p) => p.join(',')).join(' ')} stroke={colors[vehicles.indexOf(vehicle)]} strokeWidth="3" fill="none" />
                {replay !== null && vehicle.track[replay] && <circle cx={vehicle.track[replay][0]} cy={vehicle.track[replay][1]} r="11" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="4 3" />}
                {vehicles.map((v, i) => {
                  const [x, y] = pointAt(v.route, v.dist);
                  const st = state(v);
                  return (
                    <g key={v.id} transform={`translate(${x} ${y})`} style={{ cursor: 'pointer' }} onClick={() => (setSelected(v.id), setReplay(null))}>
                      {st !== 'ok' && <circle r="20" fill={st === 'bad' ? '#d0566a' : '#c79a3c'} opacity=".25" />}
                      <circle r={v.id === selected ? 13 : 10} fill={colors[i]} stroke="#fff" strokeWidth={v.id === selected ? 4 : 2} />
                      <text y="5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#002623">
                        {i + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className={s.stack} style={{ flex: '1 1 300px', minWidth: 0 }}>
              <div className={s.card}>
                <div className={s.cardHead}>
                  <h3>{vehicle.plate}</h3>
                  <Tag t={state(vehicle)}>{stateLabel(vehicle)}</Tag>
                </div>
                <p className={s.muted}>السائق: {vehicle.driver}</p>
                <div className={s.stats} style={{ marginTop: 10, gridTemplateColumns: 'repeat(2, 1fr)' }}>
                  <Mini label="السرعة" value={`${vehicle.speed} كم/سا`} />
                  <Mini label="المسافة اليوم" value={`${vehicle.odometer.toFixed(1)} كم`} />
                  <Mini label="الوقود" value={`${Math.round(vehicle.fuel)}%`} />
                  <Mini label="الحرارة" value={vehicle.temp === null ? '—' : `${vehicle.temp.toFixed(1)}°`} />
                </div>
                <div style={{ marginTop: 10 }}>
                  <Bar value={vehicle.fuel} color={vehicle.fuel < rules.fuelMin ? 'var(--umber-light)' : undefined} />
                </div>
                {vehicle.temp !== null && (
                  <>
                    <p className={`${s.small} ${s.muted}`} style={{ marginTop: 12 }}>
                      حرارة صندوق التبريد (آخر {vehicle.temps.length} دقيقة)
                    </p>
                    <Spark values={vehicle.temps} limit={rules.tempMax} />
                  </>
                )}
                {vehicle.track.length > 5 && (
                  <label className={s.field} style={{ marginTop: 12 }}>
                    <span>إعادة عرض المسار {replay !== null && `(قبل ${vehicle.track.length - 1 - replay} دقيقة)`}</span>
                    <input type="range" min={0} max={vehicle.track.length - 1} value={replay ?? vehicle.track.length - 1} onChange={(e) => setReplay(Number(e.target.value))} style={{ accentColor: 'var(--accent)', direction: 'ltr' }} />
                  </label>
                )}
              </div>
              <div className={s.card}>
                <h3>المركبات</h3>
                <ul className={s.list}>
                  {vehicles.map((v, i) => (
                    <li key={v.id} style={{ cursor: 'pointer' }} onClick={() => (setSelected(v.id), setReplay(null))}>
                      <span className={s.avatar} style={{ background: colors[i], color: '#002623' }}>
                        {i + 1}
                      </span>
                      <div className={s.grow}>
                        <b>{v.plate}</b>
                        <div className={`${s.small} ${s.muted}`}>
                          {v.driver} · <span className={s.num}>{v.speed}</span> كم/سا
                        </div>
                      </div>
                      <Tag t={state(v)}>{stateLabel(v)}</Tag>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {tab === 'alerts' && (
          <>
            <div className={s.row}>
              <button className={s.btn} disabled={!open.length} onClick={() => setAlerts((a) => a.map((x) => ({ ...x, ack: true })))}>
                تأكيد الكل
              </button>
            </div>
            {alerts.length === 0 ? (
              <p className={s.empty}>لا تنبيهات بعد. اترك المحاكاة تعمل قليلاً أو خفّض حدود القواعد.</p>
            ) : (
              <div className={s.tableWrap}>
                <table className={s.table}>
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
                    {alerts.map((a) => {
                      const m = 7 * 60 + a.at;
                      return (
                        <tr key={a.id} style={{ opacity: a.ack ? 0.55 : 1 }}>
                          <td className={s.num}>{`${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`}</td>
                          <td>{vehicles.find((v) => v.id === a.vehicle)?.plate}</td>
                          <td>
                            <Tag t={a.kind === 'fuel' ? 'warn' : 'bad'}>{alertLabel[a.kind]}</Tag>
                          </td>
                          <td>{a.detail}</td>
                          <td>
                            {a.ack ? (
                              <span className={s.muted}>مؤكَّد</span>
                            ) : (
                              <div className={s.row}>
                                <button className={`${s.btn} ${s.sm}`} onClick={() => (setSelected(a.vehicle), setTab('map'))}>
                                  على الخريطة
                                </button>
                                <button className={`${s.btnPrimary} ${s.sm}`} onClick={() => setAlerts((all) => all.map((x) => (x.id === a.id ? { ...x, ack: true } : x)))}>
                                  تأكيد
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {tab === 'rules' && (
          <div className={s.grid}>
            {(
              [
                ['speed', 'حد السرعة', 'كم/سا', 30, 120, 5],
                ['stopMin', 'التوقف غير المجدول بعد', 'دقائق', 2, 20, 1],
                ['tempMax', 'أعلى حرارة للتبريد', '°م', 2, 10, 0.5],
                ['fuelMin', 'تنبيه الوقود تحت', '%', 5, 50, 5],
              ] as [keyof Rules, string, string, number, number, number][]
            ).map(([key, label, unit, min, max, step]) => (
              <div key={key} className={s.card}>
                <h3>{label}</h3>
                <strong className={s.num} style={{ fontSize: '1.6rem', color: 'var(--text-strong)' }}>
                  {rules[key]} {unit}
                </strong>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={rules[key]}
                  onChange={(e) => setRules({ ...rules, [key]: Number(e.target.value) })}
                  style={{ width: '100%', accentColor: 'var(--accent)', direction: 'ltr', marginTop: 10 }}
                  aria-label={label}
                />
              </div>
            ))}
            <div className={s.card}>
              <h3>تطبيق فوري</h3>
              <p className={s.muted}>تُقيَّم القواعد الجديدة من النبضة التالية للمحاكاة، وتُحفظ لزيارتك القادمة.</p>
              <button
                className={s.btn}
                style={{ marginTop: 10 }}
                onClick={() => {
                  setRules({ speed: 70, stopMin: 6, tempMax: 6, fuelMin: 20 });
                  show('أُعيدت القواعد الافتراضية');
                }}
              >
                القيم الافتراضية
              </button>
            </div>
          </div>
        )}

        {tab === 'reports' && (
          <>
            <div className={s.stats}>
              <Stat label="مسافة الأسطول اليوم" value={`${fmt(vehicles.reduce((a, v) => a + v.odometer, 0), 1)} كم`} />
              <Stat label="تجاوزات السرعة" value={vehicles.reduce((a, v) => a + v.overspeed, 0)} />
              <Stat label="التوقفات" value={vehicles.reduce((a, v) => a + v.stops, 0)} />
              <Stat label="تنبيهات مفتوحة" value={open.length} />
            </div>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>السائق</th>
                    <th>المركبة</th>
                    <th>المسافة</th>
                    <th>تجاوزات السرعة</th>
                    <th>التوقفات</th>
                    <th>التقييم</th>
                  </tr>
                </thead>
                <tbody>
                  {vehicles
                    .map((v) => ({ v, score: Math.max(0, 100 - v.overspeed * 8 - v.stops * 3) }))
                    .sort((a, b) => b.score - a.score)
                    .map(({ v, score }) => (
                      <tr key={v.id}>
                        <td>{v.driver}</td>
                        <td>{v.plate}</td>
                        <td className={s.num}>{v.odometer.toFixed(1)} كم</td>
                        <td className={s.num}>{v.overspeed}</td>
                        <td className={s.num}>{v.stops}</td>
                        <td style={{ minWidth: 140 }}>
                          <div className={s.row} style={{ flexWrap: 'nowrap' }}>
                            <div className={s.grow}>
                              <Bar value={score} color={score < 70 ? 'var(--umber-light)' : undefined} />
                            </div>
                            <span className={s.num}>{score}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </AppLayout>
      <Toast toast={toast} />
    </>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <small className={`${s.small} ${s.muted}`}>{label}</small>
      <b className={s.num} style={{ display: 'block', color: 'var(--text-strong)' }}>
        {value}
      </b>
    </div>
  );
}

function Spark({ values, limit }: { values: number[]; limit: number }) {
  if (values.length < 2) return <p className={`${s.small} ${s.muted}`}>تُجمع القراءات…</p>;
  const w = 300;
  const h = 70;
  const lo = 0;
  const hi = 12;
  const y = (v: number) => h - ((v - lo) / (hi - lo)) * h;
  const pts = values.map((v, i) => `${(i / 47) * w},${y(v)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 70, direction: 'ltr' }} role="img" aria-label="منحنى الحرارة">
      <line x1="0" x2={w} y1={y(limit)} y2={y(limit)} stroke="#d0566a" strokeDasharray="4 4" />
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" />
    </svg>
  );
}
