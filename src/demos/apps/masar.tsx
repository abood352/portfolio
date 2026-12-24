import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { fmt, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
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
const routeNames = ['خط 1: الكسوة ← عدرا الصناعية', 'خط 2: ألبان، المزة وكفرسوسة', 'خط 3: جرمانا وصحنايا', 'خط 4: مجمدات، حرستا ← دوما', 'راجع من حمص'];
const routeEnds = [
  ['الكسوة', 'عدرا'],
  ['المزة', 'كفرسوسة'],
  ['جرمانا', 'صحنايا'],
  ['حرستا', 'دوما'],
  ['حمص', 'دمشق'],
];
const places = [
  { at: [70, 95] as Pt, name: 'مستودع الكسوة' },
  { at: [530, 600] as Pt, name: 'سوق الهال (الزبلطاني)' },
  { at: [905, 365] as Pt, name: 'عدرا الصناعية' },
  { at: [835, 28] as Pt, name: 'براد حرستا' },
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

interface Car {
  id: string;
  plate: string;
  driver: string;
  phone: string;
  kind: string;
  load: string;
  route: number;
  shop: boolean;
}
interface Sim {
  dist: number;
  dir: 1 | -1;
  speed: number;
  fuel: number;
  used: number;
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
type Vehicle = Car & Sim;
interface Day {
  date: string;
  tick: number;
  sim: Record<string, Sim>;
  alerts: Alert[];
}
interface Rules {
  speed: number;
  stopMin: number;
  tempMax: number;
  fuelMin: number;
}
type AlertKind = 'speed' | 'stop' | 'temp' | 'fuel';
const alertLabel: Record<AlertKind, string> = { speed: 'تجاوز السرعة', stop: 'واقف خارج البرنامج', temp: 'حرارة البراد عالية', fuel: 'وقود منخفض' };
interface Alert {
  id: string;
  vehicle: string;
  kind: AlertKind;
  detail: string;
  at: number;
  ack: boolean;
  note: string;
}

const seedCars: Car[] = [
  { id: 'v1', plate: 'دمشق 512384', driver: 'أبو سامر', phone: '0944 318 205', kind: 'شاحنة نقل', load: 'إذن 2481/ح', route: 0, shop: false },
  { id: 'v2', plate: 'دمشق 774102', driver: 'وسيم قدور', phone: '0933 762 419', kind: 'براد', load: 'إذن 2482/ح', route: 1, shop: false },
  { id: 'v3', plate: 'ريف دمشق 30871', driver: 'عبد الرحمن الحاج إبراهيم', phone: '0988 140 637', kind: 'فان توزيع', load: 'إذن 2483/ح', route: 2, shop: false },
  { id: 'v4', plate: 'دمشق 661925', driver: 'محمد عيسى', phone: '0955 207 884', kind: 'براد', load: 'إذن 2484/ح', route: 3, shop: false },
  { id: 'v5', plate: 'حمص 220417', driver: 'علي صبح', phone: '', kind: 'شاحنة نقل', load: '', route: 4, shop: true },
  { id: 'v6', plate: 'ريف دمشق 48216', driver: 'مازن الشيخ', phone: '0991 473 062', kind: 'فان توزيع', load: 'إذن 2486/ح', route: 0, shop: false },
  { id: 'v7', plate: 'دمشق 309758', driver: '', phone: '', kind: 'شاحنة نقل', load: 'إذن 2487/ح', route: 2, shop: false },
  { id: 'v8', plate: 'دمشق 846031', driver: 'فادي نصر الله', phone: '0947 605 193', kind: 'براد', load: 'إذن 2489/ح', route: 3, shop: false },
];
const isCold = (kind: string) => /براد|تبريد/.test(kind);
function newSim(c: Car, i: number): Sim {
  return {
    dist: metrics[c.route].total * [0.13, 0.57, 0.31, 0.82, 0.44, 0.07, 0.69, 0.23][i % 8],
    dir: 1,
    speed: c.shop ? 0 : 40,
    fuel: [86, 79, 91, 74, 88, 83, 77, 81][i % 8],
    used: 0,
    temp: isCold(c.kind) ? (c.id === 'v4' ? 4.1 : 3.2) : null,
    stoppedFor: 0,
    plan: { stopAt: 12 + i * 9, stopTicks: 8 + (i % 5) * 2 },
    odometer: 0,
    overspeed: 0,
    stops: 0,
    temps: [],
    speeds: [],
    track: [],
  };
}

const TICK_MS = 700;
const KM_PER_PX = 0.02;
const TANK_L = 120;
const defaultRules: Rules = { speed: 70, stopMin: 6, tempMax: 6, fuelMin: 20 };
const clockOf = (tick: number) => {
  const m = 6 * 60 + 43 + tick;
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

// One tick is one minute of the working day.
function step(day: Day, cars: Car[], r: Rules): Day {
  const tick = day.tick + 1;
  const sim: Record<string, Sim> = {};
  const raised: Alert[] = [];
  cars.forEach((c, i) => {
    const v = day.sim[c.id] ?? newSim(c, i);
    const n = { ...v };
    // The roster can change a car's kind after its readings started.
    if (!isCold(c.kind)) {
      n.temp = null;
      n.temps = [];
    } else if (v.temp === null) n.temp = 3.2;
    const target = 35 + 30 * Math.sin((tick + c.route * 7) / 6) + (c.id === 'v3' && tick % 40 > 30 ? 25 : 0);
    const stopping = tick >= v.plan.stopAt && tick < v.plan.stopAt + v.plan.stopTicks;
    if (c.shop) {
      n.speed = 0;
      n.stoppedFor = 0;
    } else if (stopping || v.fuel <= 0) {
      n.speed = 0;
      n.stoppedFor = v.stoppedFor + 1;
      if (v.stoppedFor === 0) n.stops += 1;
    } else {
      if (tick >= v.plan.stopAt + v.plan.stopTicks) n.plan = { stopAt: tick + 25 + Math.floor(Math.random() * 30), stopTicks: 3 + Math.floor(Math.random() * 9) };
      n.stoppedFor = 0;
      n.speed = Math.max(10, Math.round(v.speed + (target - v.speed) * 0.5 + (Math.random() - 0.5) * 6));
    }
    const km = n.speed / 60;
    n.dist = v.dist + (km / KM_PER_PX) * v.dir;
    if (n.dist >= metrics[c.route].total || n.dist <= 0) {
      n.dir = v.dir === 1 ? -1 : 1;
      n.dist = Math.max(0, Math.min(metrics[c.route].total, n.dist));
    }
    n.odometer = v.odometer + km;
    n.fuel = Math.max(0, v.fuel - (n.speed > 0 ? 0.08 + n.speed / 1500 : 0));
    n.used = v.used + (v.fuel - n.fuel);
    if (v.temp !== null && n.temp !== null) {
      const drift = c.id === 'v4' && tick % 60 > 35 ? 0.35 : -0.12;
      n.temp = Math.max(1.5, Math.min(11, v.temp + drift + (Math.random() - 0.5) * 0.3));
      n.temps = [...v.temps, n.temp].slice(-60);
    }
    n.speeds = [...v.speeds, n.speed].slice(-60);
    n.track = [...v.track, pointAt(c.route, n.dist)].slice(-120);
    const add = (kind: AlertKind, detail: string) => raised.push({ id: `${c.id}-${kind}-${tick}`, vehicle: c.id, kind, detail, at: tick, ack: false, note: '' });
    if (n.speed > r.speed && v.speed <= r.speed) {
      n.overspeed += 1;
      add('speed', `${n.speed} كم/سا، الحد ${r.speed}`);
    }
    if (n.stoppedFor === r.stopMin) add('stop', `واقف ${n.stoppedFor} د، الحد ${r.stopMin} د`);
    if (n.temp !== null && v.temp !== null && n.temp > r.tempMax && v.temp <= r.tempMax) add('temp', `${n.temp.toFixed(1)} °م، الحد ${r.tempMax}`);
    if (n.fuel < r.fuelMin && v.fuel >= r.fuelMin) add('fuel', `${Math.round(n.fuel)}%، الحد ${r.fuelMin}%`);
    sim[c.id] = n;
  });
  return { date: day.date, tick, sim, alerts: raised.length ? [...raised, ...day.alerts].slice(0, 120) : day.alerts };
}

// The demo opens mid-shift: run the morning first, then pin the current readings.
function openDay(cars: Car[], rules: Rules): Day {
  let day: Day = { date: new Date().toDateString(), tick: 0, sim: {}, alerts: [] };
  for (let i = 0; i < 180; i++) day = step(day, cars, rules);
  const fuel = [83, 41, 67, 18, 56, 72, 34, 91];
  const speed = [52, 64, 0, 38, 0, 47, 29, 58];
  cars.forEach((c, i) => {
    const now = day.sim[c.id];
    if (!now || !seedCars.some((y) => y.id === c.id)) return;
    const parked = speed[i % 8] === 0;
    day.sim[c.id] = { ...now, fuel: fuel[i % 8], speed: c.shop ? 0 : speed[i % 8], overspeed: c.id === 'v2' ? 1 : 0, stoppedFor: !c.shop && parked ? 3 : 0, plan: { stopAt: parked ? 178 : 195 + i * 9, stopTicks: parked ? 8 : 6 } };
    if (c.shop) day.sim[c.id] = { ...day.sim[c.id], odometer: 0, used: 0, stops: 0, track: [], speeds: [] };
  });
  const sample: Alert[] = [
    { id: 'a-fuel', vehicle: 'v4', kind: 'fuel', detail: '19%، الحد 20%', at: 161, ack: false, note: '' },
    { id: 'a-speed', vehicle: 'v2', kind: 'speed', detail: '78 كم/سا، الحد 70', at: 132, ack: true, note: 'حكيت معه' },
    { id: 'a-stop', vehicle: 'v3', kind: 'stop', detail: 'واقف 6 د، الحد 6 د', at: 94, ack: false, note: '' },
  ];
  day.alerts = sample.filter((a) => cars.some((c) => c.id === a.vehicle));
  return day;
}

const driverOf = (c: Car) => c.driver || 'لم يُحدَّد سائق';
const copyText = (text: string) => navigator.clipboard?.writeText(text) ?? Promise.reject();

const pages = ['live', 'vehicles', 'vehicle', 'alerts', 'rules', 'reports'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { live: 'الخريطة', vehicles: 'السيارات', vehicle: 'سيارة', alerts: 'التنبيهات', rules: 'حدود التنبيه', reports: 'جرد اليوم' };

interface Routing {
  page: Page;
  href: (to: Page, p?: string) => string;
  go: (to: Page, p?: string) => void;
}
// Module level on purpose: a component declared during render would remount every tick.
function L({ r, to, p, children, className }: { r: Routing; to: Page; p?: string; children: ReactNode; className?: string }) {
  return (
    <Link to={r.href(to, p)} go={() => r.go(to, p)} className={className} current={r.page === to || (to === 'vehicles' && r.page === 'vehicle')}>
      {children}
    </Link>
  );
}

export default function Masar() {
  const { page, param, go, href } = useRoute('masar', pages, 'live');
  const [rules, setRules] = usePersisted<Rules>('masar:rules', defaultRules);
  const [cars, setCars] = usePersisted<Car[]>('masar:roster3', seedCars);
  const [day, setDay] = usePersisted<Day>('masar:day3', () => openDay(cars, rules));
  const [running, setRunning] = useState(true);
  const [rate, setRate] = useState(1);
  const [selected, setSelected] = useState('v2');
  const [replay, setReplay] = useState<number | null>(null);
  const [removed, setRemoved] = useState<{ car: Car; index: number } | null>(null);
  const [paste, setPaste] = useState('');
  const [pasteError, setPasteError] = useState('');
  const [toast, show] = useToast();
  const live = useRef({ cars, rules });
  live.current = { cars, rules };
  const { tick, alerts } = day;
  const vehicles: Vehicle[] = cars.map((c, i) => ({ ...(day.sim[c.id] ?? newSim(c, i)), ...c }));
  const detail = page === 'vehicle' ? vehicles.find((v) => v.id === param) : undefined;
  useTitle(`${detail?.plate ?? pageTitle[page]} · مسار`);

  useEffect(() => {
    if (day.date !== new Date().toDateString()) setDay(openDay(live.current.cars, live.current.rules));
  }, [day.date, setDay]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setDay((d) => step(d, live.current.cars, live.current.rules)), TICK_MS / rate);
    return () => clearInterval(timer);
  }, [running, rate, setDay]);

  // Toast only what needs action now: cold chain and unscheduled stops.
  const seenTick = useRef(tick);
  useEffect(() => {
    const fresh = alerts.find((a) => a.at > seenTick.current && (a.kind === 'temp' || a.kind === 'stop'));
    seenTick.current = tick;
    if (fresh) show(`${alertLabel[fresh.kind]}: ${live.current.cars.find((c) => c.id === fresh.vehicle)?.plate ?? ''}`, 'err');
  }, [tick, alerts, show]);

  const setAlerts = (fn: (a: Alert[]) => Alert[]) => setDay((d) => ({ ...d, alerts: fn(d.alerts) }));

  useStartBlank(() => {
    const seeded = new Set(seedCars.map((c) => c.id));
    setCars((all) => all.filter((c) => !seeded.has(c.id)));
    setDay((d) => ({
      ...d,
      sim: Object.fromEntries(Object.entries(d.sim).filter(([id]) => !seeded.has(id))),
      alerts: d.alerts.filter((a) => !seeded.has(a.vehicle)),
    }));
    setRemoved(null);
    setReplay(null);
    if (seeded.has(param)) go('vehicles');
  });
  const patchAlert = (id: string, patch: Partial<Alert>) => setAlerts((all) => all.map((y) => (y.id === id ? { ...y, ...patch } : y)));
  const patchCar = (id: string, patch: Partial<Car>) => setCars((all) => all.map((y) => (y.id === id ? { ...y, ...patch } : y)));
  const copy = (text: string) => void copyText(text).then(() => show('انتسخ'), () => show('ما انتسخ، المتصفح منع النسخ', 'err'));

  const addPasted = () => {
    const rows = paste
      .split(/\r?\n/)
      .map((line) => line.split(/[\t,،]/).map((p) => p.trim()))
      .filter((p) => p[0]);
    if (!rows.length) return setPasteError('ألصق سطر واحد على الأقل: لوحة، سائق، هاتف');
    setCars((all) => [...all, ...rows.map(([plate, driver = '', phone = ''], i) => ({ id: uid(), plate, driver, phone, kind: 'شاحنة نقل', load: '', route: (all.length + i) % routes.length, shop: false }))]);
    setPaste('');
    setPasteError('');
    show(`انضاف للقائمة: ${rows.length}`);
  };
  const removeCar = (car: Car) => {
    setRemoved({ car, index: cars.findIndex((c) => c.id === car.id) });
    setCars((all) => all.filter((c) => c.id !== car.id));
  };
  const undoRemove = () => {
    if (!removed) return;
    setCars((all) => [...all.slice(0, removed.index), removed.car, ...all.slice(removed.index)]);
    setRemoved(null);
  };

  const open = alerts.filter((a) => !a.ack && cars.some((c) => c.id === a.vehicle));
  const state = (v: Vehicle) => (v.shop ? 'warn' : v.speed === 0 ? (v.stoppedFor >= rules.stopMin ? 'bad' : 'warn') : v.speed > rules.speed ? 'bad' : 'ok');
  const stateLabel = (v: Vehicle) => (v.shop ? (v.id === 'v5' ? 'بالورشة، غيار زيت' : 'بالورشة') : v.speed === 0 ? `واقف ${v.stoppedFor} د` : v.speed > rules.speed ? 'سرعة زائدة' : 'ماشي');
  const vehicle: Vehicle | undefined = vehicles.find((v) => v.id === selected) ?? vehicles[0];
  const car = (id: string) => cars.find((c) => c.id === id);
  const plate = (id: string) => car(id)?.plate ?? 'سيارة محذوفة';
  const r: Routing = { page, href, go };
  const moving = vehicles.filter((v) => v.speed > 0);
  const replayAt = vehicle && replay !== null ? Math.max(0, Math.min(vehicle.track.length - 1, replay - (tick - vehicle.track.length + 1))) : null;
  const report = vehicles.map((v) => ({ v, openCount: open.filter((a) => a.vehicle === v.id).length, litres: (v.used / 100) * TANK_L }));
  const today = new Date().toLocaleDateString('ar-SY-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  const reportText = () =>
    [`جرد ${today}، الساعة ${clockOf(tick)}`, ...report.map(({ v, openCount }) => `${v.driver || v.plate}: ${v.odometer.toFixed(1)} كم، توقفات ${v.stops}، تجاوزات ${v.overspeed}، تنبيهات مفتوحة ${openCount}`)].join('\n');
  const downloadCsv = () => {
    const cell = (c: string | number) => `"${String(c).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['السائق', 'اللوحة', 'كم', 'لتر', 'توقفات', 'تجاوزات', 'تنبيهات مفتوحة'], ...report.map(({ v, openCount, litres }) => [v.driver, v.plate, v.odometer.toFixed(1), litres.toFixed(1), v.stops, v.overspeed, openCount])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'masar-daily.csv';
    a.click();
    URL.revokeObjectURL(url);
  };
  const alertActions = (a: Alert) => {
    const c = car(a.vehicle);
    return (
      <div className={x.alertActions}>
        {c?.phone ? (
          <a className={x.btn} href={`tel:${c.phone.replace(/\s/g, '')}`}>
            اتصال
          </a>
        ) : (
          c && (
            <L r={r} to="vehicles" className={x.link}>
              أضف رقم
            </L>
          )
        )}
        <button className={x.btn} onClick={() => copy(`${plate(a.vehicle)}: ${alertLabel[a.kind]}، ${a.detail}، الساعة ${clockOf(a.at)}`)}>
          نسخ للسائق
        </button>
        <input className={x.noteInput} value={a.note} onChange={(e) => patchAlert(a.id, { note: e.target.value })} placeholder="ملاحظة، مثلاً: عطل دولاب" aria-label={`ملاحظة متابعة ${plate(a.vehicle)}`} />
        {a.ack ? (
          <span className={x.done}>تمت المتابعة</span>
        ) : (
          <button className={x.btn} onClick={() => patchAlert(a.id, { ack: true })}>
            تمت المتابعة
          </button>
        )}
      </div>
    );
  };

  const nav: { id: Page; label: string; icon: IconName; count?: number }[] = [
    { id: 'live', label: 'الخريطة', icon: 'map' },
    { id: 'vehicles', label: 'السيارات', icon: 'truck' },
    { id: 'alerts', label: 'التنبيهات', icon: 'alert', count: open.length },
    { id: 'rules', label: 'الحدود', icon: 'sliders' },
    { id: 'reports', label: 'جرد اليوم', icon: 'chart' },
  ];

  return (
    <div className={x.theme}>
      <header className={x.bar}>
        <span className={x.brand}>مسار</span>
        <nav className={x.tabs} aria-label="الأقسام">
          {nav.map((n) => (
            <L r={r} key={n.id} to={n.id}>
              <Icon name={n.icon} size={18} />
              <span>{n.label}</span>
              {!!n.count && <em className={x.num}>{n.count}</em>}
            </L>
          ))}
        </nav>
        <div className={x.clock}>
          <span className={x.paused}>{running ? 'محاكاة' : 'موقوفة'}</span>
          <span className={x.time}>{clockOf(tick)}</span>
          <div className={x.ctrl}>
            <button onClick={() => setRunning(!running)} aria-label={running ? 'إيقاف' : 'تشغيل'}>
              <Icon name={running ? 'pause' : 'play'} size={12} />
            </button>
            {[1, 3, 8].map((n) => (
              <button key={n} aria-pressed={rate === n} onClick={() => setRate(n)}>
                {n}×
              </button>
            ))}
          </div>
        </div>
      </header>

      {page === 'live' && (
        <div className={x.stage}>
          <section className={`${x.pane} ${x.listPane}`} aria-label="السيارات">
            <div className={x.scroll}>
              {!vehicles.length && <p className={x.empty}>ما في سيارات. ألصق القائمة من Excel</p>}
              {vehicles.map((v, i) => (
                <button key={v.id} className={`${x.vrow} ${v.id === vehicle?.id ? x.vrowOn : ''}`} aria-pressed={v.id === vehicle?.id} onClick={() => (setSelected(v.id), setReplay(null))}>
                  <span className={`${x.no} ${state(v) === 'bad' ? x.noBad : ''}`}>{i + 1}</span>
                  <span className={x.vmain}>
                    <span className={x.line}>
                      <b>{v.plate}</b>
                      <span className={x.num}>{v.speed} كم/سا</span>
                    </span>
                    <span className={x.line}>
                      <span>{driverOf(v)}</span>
                      <span className={x[state(v)]}>{stateLabel(v)}</span>
                    </span>
                    <Strip v={v} broken={state(v) === 'bad'} />
                  </span>
                </button>
              ))}
            </div>
            <p className={x.summary}>
              {moving.length} من {vehicles.length} على الطريق، تنبيهات مفتوحة: {open.length}، {fmt(vehicles.reduce((a, v) => a + v.odometer, 0), 1)} كم
            </p>
          </section>
          <div className={x.mapPane}>
            <MapView vehicles={vehicles} selected={vehicle?.id ?? ''} onSelect={(id) => (setSelected(id), setReplay(null))} replay={replayAt} state={state} />
          </div>
          <section className={`${x.pane} ${x.inspector}`} aria-label="السيارة المحددة">
            {vehicle && (
              <>
                <div className={x.groupHead}>
                  <h2>{vehicle.plate}</h2>
                  <L r={r} to="vehicle" p={vehicle.id} className={x.link}>
                    التفاصيل
                  </L>
                </div>
                <div className={x.pad}>
                  <p className={x.speed}>
                    {vehicle.speed} <small>كم/سا</small>
                  </p>
                  <Strip v={vehicle} broken={state(vehicle) === 'bad'} />
                </div>
                <dl className={x.props}>
                  <Prop label="الحالة">
                    <span className={x[state(vehicle)]}>{stateLabel(vehicle)}</span>
                  </Prop>
                  <Prop label="السائق">{driverOf(vehicle)}</Prop>
                  <Prop label="النوع">{vehicle.kind}</Prop>
                  <Prop label="الخط">{routeNames[vehicle.route]}</Prop>
                  {vehicle.load && <Prop label="الحمولة">{vehicle.load}</Prop>}
                  <Prop label="الوقود">{Math.round(vehicle.fuel)}%</Prop>
                  {vehicle.temp !== null && <Prop label="الحرارة">{vehicle.temp.toFixed(1)} °م</Prop>}
                  <Prop label="مسافة اليوم">{vehicle.odometer.toFixed(1)} كم</Prop>
                </dl>
                <div className={x.pad}>
                  <p className={x.caption}>{vehicle.temp !== null ? 'حرارة البراد' : 'السرعة'}، آخر ساعة</p>
                  <Spark values={vehicle.temp !== null ? vehicle.temps : vehicle.speeds} limit={vehicle.temp !== null ? rules.tempMax : rules.speed} max={vehicle.temp !== null ? 12 : 110} />
                  {vehicle.track.length > 5 && (
                    <div className={x.replay}>
                      <label>
                        <span>مسار اليوم {replayAt !== null ? `عند ${clockOf(tick - (vehicle.track.length - 1 - replayAt))}` : ''}</span>
                        <input type="range" min={tick - vehicle.track.length + 1} max={tick} value={replay ?? tick} onChange={(e) => setReplay(Number(e.target.value) >= tick ? null : Number(e.target.value))} />
                      </label>
                      <button className={x.btn} disabled={replay === null} onClick={() => setReplay(null)}>
                        الآن
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
            <div className={x.groupHead}>
              <h2>آخر التنبيهات</h2>
              <L r={r} to="alerts" className={x.link}>
                الكل
              </L>
            </div>
            <ul className={x.rows}>
              {alerts.slice(0, 8).map((a) => (
                <li key={a.id} className={`${x.alertRow} ${a.ack ? x.acked : ''}`}>
                  <span className={x.vmain}>
                    <b>{alertLabel[a.kind]}</b>
                    <span>
                      {plate(a.vehicle)}، {a.detail}
                    </span>
                  </span>
                  <span className={x.num}>{clockOf(a.at)}</span>
                </li>
              ))}
              {!alerts.length && <li className={x.empty}>ما في تنبيهات.</li>}
            </ul>
          </section>
        </div>
      )}

      {page !== 'live' && (
        <main className={x.page} key={page + param}>
          {page === 'vehicles' && (
            <>
              <div className={x.title}>
                <h1>السيارات</h1>
                <span>
                  {moving.length} من {vehicles.length} على الطريق
                </span>
              </div>
              {[...new Set(vehicles.map((v) => v.kind))].map((kind) => (
                <section key={kind}>
                  <h2 className={x.group}>{kind || 'بلا نوع'}</h2>
                  <ul className={`${x.rows} ${x.sheet}`}>
                    {vehicles.map(
                      (v, i) =>
                        v.kind === kind && (
                          <li key={v.id}>
                            <L r={r} to="vehicle" p={v.id} className={x.fleetRow}>
                              <span className={`${x.no} ${state(v) === 'bad' ? x.noBad : ''}`}>{i + 1}</span>
                              <span className={x.vmain}>
                                <b>{v.plate}</b>
                                <span>{driverOf(v)}</span>
                              </span>
                              <Strip v={v} broken={state(v) === 'bad'} />
                              <span className={x.figures}>
                                <span className={x.num}>{v.speed} كم/سا</span>
                                <span className={`${x.num} ${v.fuel < rules.fuelMin ? x.bad : ''}`}>وقود {Math.round(v.fuel)}%</span>
                                <span className={x.num}>{v.temp === null ? '' : `${v.temp.toFixed(1)} °م`}</span>
                                <span className={x[state(v)]}>{stateLabel(v)}</span>
                              </span>
                            </L>
                          </li>
                        ),
                    )}
                  </ul>
                </section>
              ))}
              <section className={x.roster}>
                <h2 className={x.group}>سياراتي</h2>
                {removed && (
                  <p className={x.undo} role="status">
                    انحذفت {removed.car.plate}
                    <button className={x.btn} onClick={undoRemove}>
                      تراجع
                    </button>
                  </p>
                )}
                {!cars.length && <p className={x.empty}>ما في سيارات. ألصق القائمة من Excel</p>}
                {cars.map((c) => (
                  <div key={c.id} className={x.rosterRow}>
                    {(
                      [
                        ['plate', 'اللوحة'],
                        ['driver', 'السائق'],
                        ['phone', 'الهاتف'],
                        ['kind', 'النوع'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key}>
                        <span>{label}</span>
                        <input value={c[key]} inputMode={key === 'phone' ? 'tel' : undefined} placeholder={key === 'phone' ? '09xx xxx xxx' : undefined} onChange={(e) => patchCar(c.id, { [key]: e.target.value })} />
                      </label>
                    ))}
                    <label className={x.check}>
                      <input type="checkbox" checked={c.shop} onChange={(e) => patchCar(c.id, { shop: e.target.checked })} />
                      بالورشة
                    </label>
                    <button className={x.btn} onClick={() => removeCar(c)} aria-label={`حذف ${c.plate}`}>
                      حذف
                    </button>
                  </div>
                ))}
                <label className={x.paste}>
                  <span>إضافة من Excel: لوحة، سائق، هاتف (كل سيارة بسطر)</span>
                  <textarea rows={3} value={paste} onChange={(e) => (setPaste(e.target.value), setPasteError(''))} aria-invalid={!!pasteError} placeholder="دمشق 418230، سليم حداد، 0932 555 014" />
                </label>
                {pasteError && (
                  <p role="alert" className={x.error}>
                    {pasteError}
                  </p>
                )}
                <button className={x.btnMain} onClick={addPasted}>
                  أضف
                </button>
              </section>
            </>
          )}

          {page === 'vehicle' &&
            (detail ? (
              <>
                <div className={x.title}>
                  <h1>{detail.plate}</h1>
                  <span className={x[state(detail)]}>{stateLabel(detail)}</span>
                  <L r={r} to="vehicles" className={x.link}>
                    كل السيارات
                  </L>
                </div>
                <div className={x.two}>
                  <div className={x.detailMap}>
                    <MapView vehicles={vehicles} selected={detail.id} onSelect={(id) => go('vehicle', id)} replay={null} state={state} />
                  </div>
                  <div className={x.sheet}>
                    <div className={x.pad}>
                      <Strip v={detail} broken={state(detail) === 'bad'} />
                    </div>
                    <dl className={x.props}>
                      <Prop label="السائق">{driverOf(detail)}</Prop>
                      <Prop label="النوع">{detail.kind}</Prop>
                      <Prop label="الخط">{routeNames[detail.route]}</Prop>
                      {detail.load && <Prop label="الحمولة">{detail.load}</Prop>}
                      <Prop label="السرعة الآن">{detail.speed} كم/سا</Prop>
                      <Prop label="مسافة اليوم">{detail.odometer.toFixed(1)} كم</Prop>
                      <Prop label="تجاوزات السرعة">{detail.overspeed}</Prop>
                      <Prop label="التوقفات">{detail.stops}</Prop>
                    </dl>
                  </div>
                </div>
                <div>
                  <p className={x.caption}>السرعة، آخر ساعة</p>
                  <Spark values={detail.speeds} limit={rules.speed} max={110} tall />
                  {detail.temp !== null && (
                    <>
                      <p className={x.caption}>حرارة البراد، آخر ساعة</p>
                      <Spark values={detail.temps} limit={rules.tempMax} max={12} tall />
                    </>
                  )}
                </div>
                <section>
                  <h2 className={x.group}>تنبيهات السيارة</h2>
                  <ul className={`${x.rows} ${x.sheet}`}>
                    {alerts
                      .filter((a) => a.vehicle === detail.id)
                      .map((a) => (
                        <li key={a.id} className={`${x.alertItem} ${a.ack ? x.acked : ''}`}>
                          <div className={x.line}>
                            <span>
                              <b>{alertLabel[a.kind]}</b>، {a.detail}
                            </span>
                            <span className={x.num}>{clockOf(a.at)}</span>
                          </div>
                          {alertActions(a)}
                        </li>
                      ))}
                    {!alerts.some((a) => a.vehicle === detail.id) && <li className={x.empty}>ما في تنبيهات لهالسيارة.</li>}
                  </ul>
                </section>
              </>
            ) : (
              <p className={x.empty}>
                ما في سيارة بهالرقم.{' '}
                <L r={r} to="vehicles" className={x.link}>
                  السيارات
                </L>
              </p>
            ))}

          {page === 'alerts' && (
            <>
              <div className={x.title}>
                <h1>التنبيهات</h1>
                <button className={`${x.btn} ${x.end}`} disabled={!open.length} onClick={() => setAlerts((a) => a.map((y) => ({ ...y, ack: true })))}>
                  تمت متابعة الكل
                </button>
              </div>
              {(
                [
                  ['مفتوحة', open],
                  ['تمت متابعتها', alerts.filter((a) => a.ack)],
                ] as const
              ).map(([name, list]) => (
                <section key={name}>
                  <h2 className={x.group}>
                    {name} <span className={x.num}>{list.length}</span>
                  </h2>
                  <ul className={`${x.rows} ${x.sheet}`}>
                    {list.map((a) => (
                      <li key={a.id} className={`${x.alertItem} ${a.ack ? x.acked : ''}`}>
                        <div className={x.line}>
                          <span>
                            <b>{alertLabel[a.kind]}</b>، {a.detail}،{' '}
                            <L r={r} to="vehicle" p={a.vehicle} className={x.link}>
                              {plate(a.vehicle)}
                            </L>
                          </span>
                          <span className={x.num}>{clockOf(a.at)}</span>
                        </div>
                        {alertActions(a)}
                      </li>
                    ))}
                    {!list.length && <li className={x.empty}>ما في تنبيهات {name}.</li>}
                  </ul>
                </section>
              ))}
            </>
          )}

          {page === 'rules' && (
            <>
              <div className={x.title}>
                <h1>حدود التنبيه</h1>
              </div>
              <ul className={`${x.rows} ${x.sheet}`}>
                {(
                  [
                    ['speed', 'حد السرعة', 'كم/سا', 30, 120, 5],
                    ['stopMin', 'تنبيه الوقوف بعد', 'د', 2, 20, 1],
                    ['tempMax', 'أعلى حرارة للبراد', '°م', 2, 10, 0.5],
                    ['fuelMin', 'تنبيه الوقود تحت', '%', 5, 50, 5],
                  ] as [keyof Rules, string, string, number, number, number][]
                ).map(([key, label, unit, min, max, stepBy]) => (
                  <li key={key} className={x.setting}>
                    <label htmlFor={`rule-${key}`}>{label}</label>
                    <input id={`rule-${key}`} type="range" min={min} max={max} step={stepBy} value={rules[key]} onChange={(e) => setRules({ ...rules, [key]: Number(e.target.value) })} />
                    <span className={x.num}>
                      {rules[key]} {unit}
                    </span>
                  </li>
                ))}
                <li className={x.setting}>
                  <button className={x.textBtn} onClick={() => (setRules(defaultRules), show('رجعت الحدود الأصلية'))}>
                    رجّع الحدود الأصلية
                  </button>
                </li>
              </ul>
            </>
          )}

          {page === 'reports' && (
            <>
              <div className={x.title}>
                <h1>جرد اليوم</h1>
                <span>
                  {today}، لحد الساعة {clockOf(tick)}
                </span>
                <div className={`${x.reportActions} ${x.end}`}>
                  <button className={x.btnMain} disabled={!cars.length} onClick={() => copy(reportText())}>
                    نسخ للواتساب
                  </button>
                  <button className={x.textBtn} disabled={!cars.length} onClick={downloadCsv}>
                    تنزيل CSV
                  </button>
                </div>
              </div>
              <div className={x.tableWrap}>
                <table className={x.table}>
                  <thead>
                    <tr>
                      <th>السائق</th>
                      <th>السيارة</th>
                      <th>المسافة</th>
                      <th>مصروف الوقود (تقديري)</th>
                      <th>توقفات</th>
                      <th>تجاوزات</th>
                      <th>تنبيهات مفتوحة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.map(({ v, openCount, litres }) => (
                      <tr key={v.id}>
                        <td>{driverOf(v)}</td>
                        <td>
                          <L r={r} to="vehicle" p={v.id} className={x.link}>
                            {v.plate}
                          </L>
                        </td>
                        <td className={x.num}>{fmt(v.odometer, 1)} كم</td>
                        <td className={x.num}>{fmt(litres, 1)} لتر</td>
                        <td className={x.num}>{v.stops}</td>
                        <td className={x.num}>{v.overspeed}</td>
                        <td className={x.num}>{openCount}</td>
                      </tr>
                    ))}
                    {!report.length && (
                      <tr>
                        <td colSpan={7}>ما في سيارات. ألصق القائمة من Excel</td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={2}>المجموع</td>
                      <td className={x.num}>{fmt(report.reduce((a, y) => a + y.v.odometer, 0), 1)} كم</td>
                      <td className={x.num}>{fmt(report.reduce((a, y) => a + y.litres, 0), 1)} لتر</td>
                      <td className={x.num}>{report.reduce((a, y) => a + y.v.stops, 0)}</td>
                      <td className={x.num}>{report.reduce((a, y) => a + y.v.overspeed, 0)}</td>
                      <td className={x.num}>{report.reduce((a, y) => a + y.openCount, 0)}</td>
                    </tr>
                  </tfoot>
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

function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

// Route strip: origin at the inline start, destination at the end, fill shows progress along the line.
function Strip({ v, broken }: { v: Vehicle; broken: boolean }) {
  const [from, to] = routeEnds[v.route];
  const at = `${Math.max(0, Math.min(100, (v.dist / metrics[v.route].total) * 100))}%`;
  return (
    <span className={x.strip}>
      <span className={x.track} aria-hidden="true">
        <i className={x.fill} style={{ inlineSize: at }} />
        <i className={`${x.mark} ${broken ? x.markBad : ''}`} style={{ insetInlineStart: at }} />
      </span>
      <span className={x.ends}>
        <span>{from}</span>
        {v.dir === -1 && <span>عائد</span>}
        <span>{to}</span>
      </span>
    </span>
  );
}

function MapView({ vehicles, selected, onSelect, replay, state }: { vehicles: Vehicle[]; selected: string; onSelect: (id: string) => void; replay: number | null; state: (v: Vehicle) => string }) {
  const v = vehicles.find((y) => y.id === selected);
  const trail = v ? (replay === null ? v.track : v.track.slice(0, replay + 1)) : [];
  const line = (pts: Pt[]) => pts.map((p) => p.join(',')).join(' ');
  return (
    <svg className={x.map} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="خريطة مواقع السيارات">
      <rect x={-500} y={-600} width={W + 1000} height={H + 1200} fill="#E6E8EB" />
      {roads.map((road, i) => (
        <polyline key={i} points={line(road)} stroke="#FFFFFF" strokeWidth="11" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {places.map((p) => (
        <g key={p.name}>
          <rect x={p.at[0] - 4} y={p.at[1] - 4} width="8" height="8" fill="#565D66" />
          <text x={p.at[0] < 200 ? p.at[0] + 12 : p.at[0] - 12} y={p.at[1] + 5} fill="#33383F" fontSize="15" fontWeight="500" paintOrder="stroke" stroke="#E6E8EB" strokeWidth="4" fontFamily="'IBM Plex Sans Arabic', sans-serif" textAnchor={p.at[0] < 200 ? 'end' : 'start'}>
            {p.name}
          </text>
        </g>
      ))}
      {v && <polyline points={line(routes[v.route])} stroke="#A9B0B8" strokeWidth="5" fill="none" strokeLinejoin="round" />}
      <polyline points={line(trail)} stroke="#2B2F36" strokeWidth="3" fill="none" />
      {vehicles.map((y, i) => {
        const [px, py] = (y.id === selected && replay !== null && y.track[replay]) || pointAt(y.route, y.dist);
        const bad = state(y) === 'bad';
        const on = y.id === selected;
        const size = on ? 30 : 24;
        return (
          <g key={y.id} transform={`translate(${px} ${py})`} className={x.marker} onClick={() => onSelect(y.id)}>
            <rect x={-size / 2} y={-size / 2} width={size} height={size} rx="4" fill={bad ? '#B3202A' : on ? '#2B2F36' : '#FFFFFF'} stroke={on && bad ? '#1B1E22' : bad ? '#B3202A' : '#2B2F36'} strokeWidth={on ? 3 : 1.5} />
            <text y="5" textAnchor="middle" fontSize="14" fontWeight="600" fontFamily="Rubik, sans-serif" fill={bad || on ? '#FFFFFF' : '#1B1E22'}>
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Spark({ values, limit, max, tall }: { values: number[]; limit: number; max: number; tall?: boolean }) {
  if (values.length < 2) return <p className={x.caption}>ما في قراءات لسا</p>;
  const w = 300;
  const h = tall ? 110 : 64;
  const top = Math.max(max, limit + 10);
  const y = (v: number) => h - (v / top) * h;
  const pts = values.map((v, i) => `${(i / 59) * w},${y(v)}`).join(' ');
  return (
    <svg className={x.spark} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ height: h }} role="img" aria-label="منحنى القراءات">
      <line x1="0" x2={w} y1={y(limit)} y2={y(limit)} stroke="#B3202A" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      <polyline points={pts} fill="none" stroke="#2B2F36" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
