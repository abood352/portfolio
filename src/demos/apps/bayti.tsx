import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import x from './bayti.module.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { PhoneStage, Sheet, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['home', 'room', 'climate', 'scenes', 'energy', 'security', 'setup'] as const;
type Page = (typeof PAGES)[number];
type TabId = Exclude<Page, 'room' | 'setup'>;

/* ───────── البيانات ───────── */
type RoomId = 'majlis' | 'bedroom' | 'kitchen' | 'kids' | 'yard';
type Kind = 'light' | 'ac' | 'tv' | 'curtain' | 'plug';
interface Device {
  id: string;
  room: RoomId;
  kind: Kind;
  name: string;
  on: boolean;
  level: number;
  warmth: number;
  watts: number;
  offline?: boolean;
}
type Patch = Partial<Pick<Device, 'on' | 'level' | 'warmth'>>;
type Prayer = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
interface Scene {
  id: string;
  name: string;
  trigger: Prayer | 'manual';
  actions: Record<string, Patch>;
  setpoint?: number;
  lock?: boolean;
  custom?: boolean;
  /** Fires at its prayer time while the app is open */
  auto?: boolean;
}
interface Door {
  id: string;
  name: string;
  locked: boolean;
  since?: number;
  by?: string;
}
interface Reading {
  date: string;
  value: number;
}
type Times = Record<Prayer, number>;
interface LogEntry {
  id: string;
  text: string;
  kind: 'door' | 'scene';
  date: string;
  time: number;
}

const ROOMS: { id: RoomId; name: string; temp: number | null; box: [number, number, number, number] }[] = [
  { id: 'majlis', name: 'المجلس', temp: 24.6, box: [0, 0, 124, 104] },
  { id: 'bedroom', name: 'غرفة النوم', temp: 23.8, box: [124, 0, 230, 104] },
  { id: 'kitchen', name: 'المطبخ', temp: 27.3, box: [0, 104, 124, 192] },
  { id: 'kids', name: 'غرفة الأطفال', temp: 25.9, box: [124, 104, 230, 192] },
  { id: 'yard', name: 'الحوش', temp: null, box: [0, 192, 230, 244] },
];
const tempText = (v: number | null) => (v === null ? 'لا قراءة' : `${v.toFixed(1)}°`);

// Breaker numbers as labelled on the panel; devices added later take the spare range
const CIRCUIT: Record<string, string> = {
  'mj-light': 'C01',
  'mj-ac': 'C04',
  'mj-tv': 'C07',
  'br-light': 'C09',
  'br-ac': 'C12',
  'br-curtain': 'C14',
  'kt-light': 'C17',
  'kt-plug': 'C18',
  'kd-light': 'C21',
  'kd-ac': 'C23',
  'yd-light': 'C26',
};
const circuit = (d: Device, all: Device[]) => CIRCUIT[d.id] ?? `C${31 + 2 * all.filter((v) => !CIRCUIT[v.id]).findIndex((v) => v.id === d.id)}`;

const PRAYERS: Record<Prayer, { name: string; time: number }> = {
  fajr: { name: 'الفجر', time: 312 },
  dhuhr: { name: 'الظهر', time: 711 },
  asr: { name: 'العصر', time: 892 },
  maghrib: { name: 'المغرب', time: 1033 },
  isha: { name: 'العشاء', time: 1123 },
};
const PRAYER_IDS = Object.keys(PRAYERS) as Prayer[];

const dev = (id: string, room: RoomId, kind: Kind, name: string, on: boolean, level: number, watts: number, warmth = 70): Device => ({
  id,
  room,
  kind,
  name,
  on,
  level,
  watts,
  warmth,
});

const SEED_DEVICES: Device[] = [
  dev('mj-light', 'majlis', 'light', 'ثريا المجلس', true, 70, 90, 85),
  dev('mj-ac', 'majlis', 'ac', 'مكيف المجلس سبليت 30 ألف وحدة', true, 100, 2640),
  dev('mj-tv', 'majlis', 'tv', 'التلفاز', false, 100, 140),
  dev('br-light', 'bedroom', 'light', 'إضاءة السرير', false, 40, 53, 90),
  dev('br-ac', 'bedroom', 'ac', 'مكيف غرفة النوم', true, 100, 1735),
  dev('br-curtain', 'bedroom', 'curtain', 'الستارة', true, 40, 8),
  dev('kt-light', 'kitchen', 'light', 'سبوت المطبخ', true, 90, 86, 25),
  dev('kt-plug', 'kitchen', 'plug', 'فيش دلة القهوة والغلاية', false, 100, 900),
  dev('kd-light', 'kids', 'light', 'إضاءة الأطفال', false, 55, 45, 75),
  { ...dev('kd-ac', 'kids', 'ac', 'مكيف الأطفال', false, 100, 1285), offline: true },
  dev('yd-light', 'yard', 'light', 'فوانيس الحوش', false, 80, 120, 95),
];

const off = (...ids: string[]): Record<string, Patch> => Object.fromEntries(ids.map((id) => [id, { on: false }]));
const ALL_OFF = off('mj-light', 'mj-ac', 'mj-tv', 'br-light', 'br-ac', 'kt-light', 'kt-plug', 'kd-light', 'kd-ac');

const SEED_SCENES: Scene[] = [
  {
    id: 'wake',
    name: 'دوام ومدارس',
    trigger: 'fajr',
    auto: true,
    actions: {
      'br-light': { on: true, level: 35, warmth: 100 },
      'br-curtain': { on: true, level: 80 },
      'kt-light': { on: true, level: 60, warmth: 60 },
      'kt-plug': { on: true },
    },
  },
  {
    id: 'guests',
    name: 'ضيوف المجلس',
    trigger: 'maghrib',
    auto: true,
    actions: {
      'mj-light': { on: true, level: 100, warmth: 90 },
      'mj-ac': { on: true },
      'yd-light': { on: true, level: 100, warmth: 100 },
      'kt-light': { on: true, level: 80, warmth: 50 },
    },
    setpoint: 22,
  },
  {
    id: 'sleep',
    name: 'نوم',
    trigger: 'isha',
    auto: false,
    actions: {
      ...off('mj-light', 'mj-tv', 'kt-light', 'kt-plug', 'kd-light'),
      'br-light': { on: true, level: 15, warmth: 100 },
      'br-curtain': { on: true, level: 0 },
      'br-ac': { on: true },
    },
    setpoint: 24,
    lock: true,
  },
  {
    id: 'away',
    name: 'طلعة',
    trigger: 'manual',
    actions: { ...ALL_OFF, 'yd-light': { on: true, level: 40 }, 'br-curtain': { on: true, level: 0 } },
    setpoint: 27,
    lock: true,
  },
];

const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();

const SEED_DOORS: Door[] = [
  { id: 'main', name: 'الباب الرئيسي', locked: false, since: minutesOfDay(new Date(Date.now() - 95 * 60_000)), by: 'أبو فيصل' },
  { id: 'back', name: 'باب المطبخ الخلفي', locked: true },
  { id: 'garage', name: 'باب الكراج', locked: true },
];

const localIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Sample log, dated back from the first visit so no event is in the future
const seedLog = (): LogEntry[] => {
  const rows: [number, LogEntry['kind'], string][] = [
    [95, 'door', 'فتح أبو فيصل قفل الباب الرئيسي'],
    [410, 'scene', 'شغّلت أم فيصل مشهد دوام ومدارس'],
    [583, 'door', 'أقفل سلطان باب الكراج'],
    [1580, 'door', 'رمز خاطئ مرتين على الباب الرئيسي'],
    [1612, 'door', 'فُتح الباب الرئيسي ببصمة أم فيصل'],
    [1720, 'door', 'أقفل سلطان باب الكراج'],
    [3100, 'door', 'فُتح باب المطبخ الخلفي برمز العاملة'],
    [3127, 'door', 'أقفلت العاملة باب المطبخ الخلفي'],
    [5870, 'scene', 'شغّل سلطان مشهد طلعة وأُقفلت الأبواب'],
    [6214, 'door', 'فُتح باب الكراج من التطبيق'],
    [11540, 'scene', 'شغّلت أم فيصل مشهد ضيوف المجلس'],
    [11893, 'scene', 'اشتغل تلقائيًا مشهد دوام ومدارس'],
    [20180, 'door', 'أقفل أبو فيصل الباب الرئيسي'],
    [20436, 'door', 'فُتح الباب الرئيسي برمز العاملة'],
  ];
  return rows.map(([ago, kind, text], i) => {
    const d = new Date(Date.now() - ago * 60_000);
    return { id: `l${i + 1}`, kind, text, date: localIso(d), time: minutesOfDay(d) };
  });
};

const seedReadings = (): Reading[] => [
  { date: addDays(todayIso(), -24), value: 49655 },
  { date: addDays(todayIso(), -54), value: 48213 },
];

const nowMinutes = () => minutesOfDay(new Date());
const DEFAULT_TIMES = Object.fromEntries(PRAYER_IDS.map((p) => [p, PRAYERS[p].time])) as Times;
const nextPrayer = (times: Times) => PRAYER_IDS.find((p) => times[p] > nowMinutes()) ?? 'fajr';
const isActive = (d: Device) => !d.offline && d.on && (d.kind !== 'curtain' || d.level > 0);
const toggled = (d: Device): Patch => (d.kind === 'curtain' ? { on: true, level: isActive(d) ? 0 : 100 } : { on: !d.on });

/* ───────── الاستهلاك: قيم تقديرية ثابتة للنموذج ───────── */
const BASE_KWH = 520;
const RATE = 0.18;
const acFactor = (setpoint: number) => Math.max(0.35, 1 + (24 - setpoint) * 0.09);

function estimate(devices: Device[], setpoint: number) {
  let cooling = 0;
  let lighting = 0;
  let other = 0;
  for (const d of devices) {
    if (d.offline) continue;
    if (d.kind === 'ac') cooling += (d.watts * acFactor(setpoint) * 10 * 30) / 1000;
    else if (d.kind === 'light') lighting += (d.watts * 0.7 * 6 * 30) / 1000;
    else other += (d.watts * (d.kind === 'plug' ? 1 : 4) * 30) / 1000;
  }
  cooling = Math.round(cooling);
  lighting = Math.round(lighting);
  other = Math.round(other + BASE_KWH);
  const kwh = cooling + lighting + other;
  const vat = Math.round(kwh * RATE * 15) / 100;
  return { cooling, lighting, other, kwh, vat, bill: Math.round(kwh * RATE * 100) / 100 + vat };
}

/* ───────── مخطط البيت ───────── */
const LETTER: Record<Exclude<Kind, 'light'>, string> = { ac: 'ك', tv: 'ت', curtain: 'س', plug: 'ف' };

// Door openings on the plan: the gap in the wall, then the leaf and its swing when unlocked
const DOOR_PLAN: Record<string, { gap: string; swing: string }> = {
  main: { gap: 'M40 244H66', swing: 'M40 244V218A26 26 0 0 1 66 244' },
  back: { gap: 'M0 130V154', swing: 'M0 130H24A24 24 0 0 1 0 154' },
  garage: { gap: 'M230 202V232', swing: 'M230 202H200A30 30 0 0 0 230 232' },
};

function Symbol({ device, id, cx, cy }: { device: Device; id: string; cx: number; cy: number }) {
  return (
    <g className={`${x.symbol} ${isActive(device) ? x.symbolOn : ''}`}>
      {device.kind === 'light' ? (
        <>
          <circle cx={cx} cy={cy} r="7" />
          <path d={`M${cx - 5} ${cy - 5}l10 10M${cx + 5} ${cy - 5}l-10 10`} />
        </>
      ) : (
        <>
          <rect x={cx - 7} y={cy - 7} width="14" height="14" />
          <text className={x.letter} x={cx} y={cy + 3} textAnchor="middle">
            {LETTER[device.kind]}
          </text>
        </>
      )}
      <text className={x.planId} x={cx} y={cy + 17} textAnchor="middle" direction="ltr">
        {id}
      </text>
    </g>
  );
}

interface HouseProps {
  devices: Device[];
  doors?: Door[];
  focus?: RoomId;
  link?: { href: (room: RoomId) => string; go: (room: RoomId) => void };
}

function House({ devices, doors = [], focus, link }: HouseProps) {
  let viewBox = '-6 -6 242 256';
  if (focus) {
    const [a, b, c, d] = ROOMS.find((r) => r.id === focus)!.box;
    viewBox = `${a - 4} ${b - 4} ${c - a + 8} ${d - b + 8}`;
  }
  const lit = ROOMS.filter((r) => devices.some((d) => d.room === r.id && d.kind === 'light' && d.on && !d.offline)).map((r) => r.name);
  const open = doors.filter((d) => !d.locked).map((d) => d.name);
  return (
    <svg
      className={`${x.house} ${focus ? x.houseFocus : ''}`}
      viewBox={viewBox}
      role={link ? 'group' : 'img'}
      aria-label={`مخطط البيت. ${lit.length ? `الغرف المضاءة: ${lit.join('، ')}` : 'كل الأنوار مطفأة'}${open.length ? `. أبواب مفتوحة: ${open.join('، ')}` : ''}`}
    >
      {ROOMS.filter((r) => !focus || r.id === focus).map((r) => {
        const [a, b, c, d] = r.box;
        const own = devices.filter((v) => v.room === r.id);
        const cols = r.id === 'yard' ? 6 : 3;
        const cell = (c - a - 8) / cols;
        const light = own.find((v) => v.kind === 'light' && v.on && !v.offline);
        const body = (
          <g>
            <rect className={`${x.wall} ${lit.includes(r.name) ? x.lit : ''}`} x={a} y={b} width={c - a} height={d - b} />
            {!focus && (
              <text className={x.roomName} x={(a + c) / 2} y={b + 15} textAnchor="middle">
                {r.name}
              </text>
            )}
            {own.slice(0, 6).map((v, i) => {
              const inRow = Math.min(cols, own.length - Math.floor(i / cols) * cols);
              const cx = (a + c) / 2 + ((inRow - 1) / 2 - (i % cols)) * cell;
              return <Symbol key={v.id} device={v} id={circuit(v, devices)} cx={cx} cy={b + (r.id === 'yard' ? 28 : 34) + Math.floor(i / cols) * 32} />;
            })}
          </g>
        );
        if (!link) return <g key={r.id}>{body}</g>;
        const on = own.filter(isActive).length;
        return (
          <a
            key={r.id}
            className={x.roomLink}
            href={link.href(r.id)}
            aria-label={`${r.name}: ${light ? `الإضاءة ${light.level}%` : 'الإضاءة مطفأة'}، الأجهزة العاملة: ${on}`}
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey || e.shiftKey) return;
              e.preventDefault();
              link.go(r.id);
            }}
          >
            {body}
          </a>
        );
      })}
      {!focus &&
        doors.map((d) => {
          const plan = DOOR_PLAN[d.id];
          if (!plan) return null;
          return (
            <g key={d.id}>
              <path className={x.gap} d={plan.gap} />
              <path className={d.locked ? x.doorShut : x.doorSwing} d={d.locked ? plan.gap : plan.swing} />
            </g>
          );
        })}
    </svg>
  );
}

/* ───────── عناصر مشتركة ───────── */
function Switch({ on, label, onToggle, words = ['يعمل', 'طافي'], disabled }: { on: boolean; label: string; onToggle: () => void; words?: [string, string]; disabled?: boolean }) {
  return (
    <button type="button" className={x.switch} aria-pressed={on} aria-label={label} onClick={onToggle} disabled={disabled}>
      <span className={x.track}>
        <i />
      </span>
      <small>{on ? words[0] : words[1]}</small>
    </button>
  );
}

function Slider({ label, value, text, min = 0, onChange }: { label: string; value: number; text: string; min?: number; onChange: (v: number) => void }) {
  return (
    <label className={x.slider}>
      <span>
        {label}
        <b>{text}</b>
      </span>
      <input type="range" min={min} max={100} step={5} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

const TEMP_MIN = 16;
const TEMP_MAX = 30;
const clampTemp = (v: number) => Math.min(TEMP_MAX, Math.max(TEMP_MIN, v));

function Blank({ title, hint, action }: { title: string; hint?: string; action: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* ───────── الصفحات ───────── */
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function HomePage({ devices, doors, times, nav, leaving, onAway }: { devices: Device[]; doors: Door[]; times: Times; nav: Nav; leaving: boolean; onAway: () => void }) {
  const prayer = nextPrayer(times);
  const open = doors.filter((d) => !d.locked);
  const running = devices.filter(isActive).length;
  return (
    <>
      <header className={x.head}>
        <h1>البيت</h1>
        <p>
          {hijri(todayIso())} · {PRAYERS[prayer].name} <span className={x.num}>{timeLabel(times[prayer])}</span>
        </p>
      </header>
      <House devices={devices} doors={doors} link={{ href: (r) => nav.href('room', r), go: (r) => nav.go('room', r) }} />
      <p className={x.summary}>
        <span>
          الأجهزة العاملة: <b className={x.num}>{running}</b>
        </span>
        <Link to={nav.href('security')} go={() => nav.go('security')} className={open.length ? x.warnLink : x.textLink}>
          {!open.length
            ? 'الأبواب مقفلة'
            : open.length === 1
              ? `${open[0].name} مفتوح${open[0].since !== undefined ? ` من ${timeLabel(open[0].since)}` : ''}`
              : `أبواب مفتوحة: ${open.length}`}
        </Link>
      </p>
      <ul className={x.list}>
        {ROOMS.map((r) => {
          const own = devices.filter((d) => d.room === r.id);
          const on = own.filter(isActive).length;
          return (
            <li key={r.id}>
              <Link to={nav.href('room', r.id)} go={() => nav.go('room', r.id)} className={x.rowLink}>
                <span className={x.grow}>
                  <strong>{r.name}</strong>
                  <small className={x.ids}>{own.map((d) => circuit(d, devices)).join(' ')}</small>
                </span>
                <span className={x.cell}>{tempText(r.temp)}</span>
                <span className={x.cellState}>{!own.length ? 'لا أجهزة' : on ? `يعمل ${on} من ${own.length}` : 'كله طافي'}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <button type="button" className={`${x.btn} ${x.wide}`} onClick={onAway} disabled={leaving}>
        {leaving ? 'لحظة' : 'أنا خارج البيت'}
      </button>
      <Link to={nav.href('setup')} go={() => nav.go('setup')} className={x.textLink}>
        جهّز بيتك
      </Link>
    </>
  );
}

interface RoomProps {
  id: string;
  devices: Device[];
  setpoint: number;
  nav: Nav;
  patch: (id: string, p: Patch) => void;
}

function RoomPage({ id, devices, setpoint, nav, patch }: RoomProps) {
  const room = ROOMS.find((r) => r.id === id);
  if (!room) {
    return (
      <>
        <h1 className={x.srTitle}>الغرفة غير موجودة</h1>
        <Blank
          title="لا توجد غرفة بهذا الاسم"
          hint="ربما تغيّر الرابط. ارجع إلى مخطط البيت واختر غرفة."
          action={
            <Link to={nav.href('home')} go={() => nav.go('home')} className={x.btnPrimary}>
              العودة إلى البيت
            </Link>
          }
        />
      </>
    );
  }
  const own = devices.filter((d) => d.room === room.id);
  const anyOn = own.some((d) => d.kind !== 'curtain' && isActive(d));
  return (
    <>
      <header className={x.head}>
        <Link to={nav.href('home')} go={() => nav.go('home')} className={x.back}>
          <Icon name="arrowR" />
          البيت
        </Link>
        <h1>{room.name}</h1>
        <p>
          الحرارة <span className={x.num}>{tempText(room.temp)}</span>
        </p>
      </header>
      <House devices={devices} focus={room.id} />
      {!own.length && (
        <Blank
          title="لا أجهزة في هذه الغرفة"
          action={
            <Link to={nav.href('setup', room.id)} go={() => nav.go('setup', room.id)} className={x.btnPrimary}>
              أضف جهاز
            </Link>
          }
        />
      )}
      <ul className={x.list}>
        {own.map((d) => (
          <li key={d.id} className={x.device}>
            <div className={x.deviceHead}>
              <span className={x.circuit}>{circuit(d, devices)}</span>
              <span className={x.grow}>
                <strong>{d.name}</strong>
                <small>
                  {d.offline && 'غير متصل منذ 3 أيام'}
                  {!d.offline && d.kind === 'ac' && (d.on ? `مضبوط على ${setpoint}°م` : 'طافي')}
                  {!d.offline && d.kind === 'light' && (d.on ? `السطوع ${d.level}%` : 'طافية')}
                  {!d.offline && d.kind === 'curtain' && (isActive(d) ? `مفتوحة ${d.level}%` : 'مغلقة')}
                  {!d.offline && (d.kind === 'tv' || d.kind === 'plug') && `${fmt(d.watts)} واط`}
                </small>
              </span>
              <Switch
                on={d.kind === 'curtain' ? isActive(d) : d.on && !d.offline}
                words={d.kind === 'curtain' ? ['مفتوحة', 'مغلقة'] : undefined}
                disabled={d.offline}
                label={d.name}
                onToggle={() => patch(d.id, toggled(d))}
              />
            </div>
            {d.kind === 'light' && (
              <>
                <Slider label="السطوع" value={d.level} min={10} text={`${d.level}%`} onChange={(level) => patch(d.id, { level, on: true })} />
                <Slider
                  label="دفء الضوء"
                  value={d.warmth}
                  text={d.warmth >= 66 ? 'دافئ' : d.warmth >= 33 ? 'محايد' : 'أبيض بارد'}
                  onChange={(warmth) => patch(d.id, { warmth, on: true })}
                />
              </>
            )}
            {d.kind === 'curtain' && <Slider label="مقدار الفتح" value={d.level} text={`${d.level}%`} onChange={(level) => patch(d.id, { level, on: true })} />}
            {d.kind === 'ac' && (
              <Link to={nav.href('climate')} go={() => nav.go('climate')} className={x.textLink}>
                تغيير درجة الحرارة
                <Icon name="chevL" size={16} />
              </Link>
            )}
          </li>
        ))}
      </ul>
      {own.length > 0 && (
        <button type="button" className={`${x.btn} ${x.wide}`} disabled={!anyOn} onClick={() => own.forEach((d) => d.kind !== 'curtain' && patch(d.id, { on: false }))}>
          {anyOn ? 'طفّ كل الغرفة' : 'كل أجهزة الغرفة طافية'}
        </button>
      )}
    </>
  );
}

interface ClimateProps {
  devices: Device[];
  setpoint: number;
  setSetpoint: (v: number) => void;
  patch: (id: string, p: Patch) => void;
  nav: Nav;
}

function ClimatePage({ devices, setpoint, setSetpoint, patch, nav }: ClimateProps) {
  const acs = devices.filter((d) => d.kind === 'ac');
  const { bill } = estimate(devices, setpoint);
  return (
    <>
      <header className={x.head}>
        <h1>التكييف</h1>
        {!acs.some(isActive) && <p role="status">كل المكيفات طافية، والدرجة تنطبق عند التشغيل</p>}
      </header>
      <div className={x.setpoint}>
        <button type="button" onClick={() => setSetpoint(clampTemp(setpoint - 1))} disabled={setpoint <= TEMP_MIN} aria-label="خفض درجة">
          <Icon name="minus" />
        </button>
        <output className={x.num}>{setpoint}°</output>
        <button type="button" onClick={() => setSetpoint(clampTemp(setpoint + 1))} disabled={setpoint >= TEMP_MAX} aria-label="رفع درجة">
          <Icon name="plus" />
        </button>
      </div>
      <label className={x.slider}>
        <span>
          الدرجة المطلوبة
          <b className={x.num}>
            {TEMP_MIN}-{TEMP_MAX}
          </b>
        </span>
        <input type="range" min={TEMP_MIN} max={TEMP_MAX} step={1} value={setpoint} aria-valuetext={`${setpoint} درجة مئوية`} onChange={(e) => setSetpoint(Number(e.target.value))} />
      </label>
      <div className={x.tableWrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col">الغرفة</th>
              <th scope="col">الحالية</th>
              <th scope="col">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {acs.map((d) => {
              const room = ROOMS.find((r) => r.id === d.room)!;
              return (
                <tr key={d.id}>
                  <th scope="row">
                    {room.name}
                    <small className={x.ids}>{circuit(d, devices)}</small>
                  </th>
                  <td className={x.num}>{tempText(room.temp)}</td>
                  <td>
                    <span className={x.stateCell}>
                      <span>{d.offline ? 'منقطع من 3 أيام' : !d.on ? 'طافي' : room.temp !== null && room.temp <= setpoint ? 'وصل للدرجة' : 'يبرّد'}</span>
                      <Switch on={d.on && !d.offline} disabled={d.offline} label={d.name} onToggle={() => patch(d.id, { on: !d.on })} />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={x.summary}>
        <span>
          تقدير فاتورة الشهر <b>{sar(bill)}</b>
        </span>
        <Link to={nav.href('energy')} go={() => nav.go('energy')} className={x.textLink}>
          تفاصيل الكهرباء
        </Link>
      </p>
    </>
  );
}

interface ScenesProps {
  devices: Device[];
  scenes: Scene[];
  running: string | null;
  lastRun: string | null;
  onRun: (scene: Scene) => void;
  onNew: () => void;
  onDelete: (scene: Scene) => void;
  onEdit: (scene: Scene) => void;
  onAuto: (scene: Scene) => void;
  times: Times;
  setTimes: (t: Times) => void;
  nav: Nav;
}

function ScenesPage({ devices, scenes, running, lastRun, onRun, onNew, onDelete, onEdit, onAuto, times, setTimes, nav }: ScenesProps) {
  const prayer = nextPrayer(times);
  return (
    <>
      <header className={x.head}>
        <h1>المشاهد</h1>
      </header>
      <ul className={x.list}>
        {scenes.map((c) => {
          const count = devices.filter((d) => c.actions[d.id]).length;
          const next = c.trigger === prayer;
          return (
            <li key={c.id} className={`${x.scene} ${next ? x.sceneNext : ''}`}>
              <div className={x.sceneMain}>
                <span className={x.time}>{c.trigger === 'manual' ? 'يدوي' : timeLabel(times[c.trigger])}</span>
                <span className={x.grow}>
                  <strong>
                    {c.name}
                    {next && <em>التالي</em>}
                  </strong>
                  <small>
                    {c.trigger === 'manual' ? '' : `أذان ${PRAYERS[c.trigger].name} · `}
                    {count ? `أجهزة: ${count}` : 'دون تغيير الأجهزة'}
                    {c.setpoint ? ` · تكييف ${c.setpoint}°م` : ''}
                    {c.lock ? ' · قفل الأبواب' : ''}
                  </small>
                </span>
                <button type="button" className={x.run} onClick={() => onRun(c)} disabled={running !== null} aria-label={`تشغيل مشهد ${c.name}`}>
                  {running === c.id ? 'لحظة' : lastRun === c.id ? 'تم' : 'تشغيل'}
                </button>
              </div>
              <div className={x.sceneTools}>
                {c.trigger !== 'manual' && <Switch on={!!c.auto} words={['تلقائي', 'يدوي']} label={`تشغيل ${c.name} مع الأذان`} onToggle={() => onAuto(c)} />}
                <button type="button" className={x.iconBtn} onClick={() => onEdit(c)} aria-label={`عدّل مشهد ${c.name}`}>
                  <Icon name="edit" size={16} />
                </button>
                {c.custom && (
                  <button type="button" className={x.iconBtn} onClick={() => onDelete(c)} aria-label={`حذف مشهد ${c.name}`}>
                    <Icon name="trash" size={16} />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" className={`${x.btnPrimary} ${x.wide}`} onClick={onNew}>
        مشهد جديد
      </button>
      <fieldset className={x.fieldset}>
        <legend>مواقيت يدوية</legend>
        {PRAYER_IDS.map((p) => (
          <label key={p} className={x.formRow}>
            <span>{PRAYERS[p].name}</span>
            <input
              className={x.input}
              type="time"
              value={`${String(Math.floor(times[p] / 60)).padStart(2, '0')}:${String(times[p] % 60).padStart(2, '0')}`}
              onChange={(e) => {
                const [h, m] = e.target.value.split(':').map(Number);
                if (e.target.value) setTimes({ ...times, [p]: h * 60 + m });
              }}
            />
          </label>
        ))}
      </fieldset>
      {lastRun && (
        <Link to={nav.href('security')} go={() => nav.go('security')} className={x.textLink}>
          عرض سجل البيت
          <Icon name="chevL" size={16} />
        </Link>
      )}
    </>
  );
}

type Choice = 'keep' | 'on' | 'off';
const choiceOf = (d: Device, p?: Patch): Choice => (!p ? 'keep' : p.on === false || (d.kind === 'curtain' && p.level === 0) ? 'off' : 'on');

function SceneForm({ devices, initial, onSave }: { devices: Device[]; initial?: Scene; onSave: (scene: Scene) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [trigger, setTrigger] = useState<Scene['trigger']>(initial?.trigger ?? 'manual');
  const [choices, setChoices] = useState<Record<string, Choice>>(() => Object.fromEntries(devices.map((d) => [d.id, choiceOf(d, initial?.actions[d.id])])));
  const [temp, setTemp] = useState(initial?.setpoint ? String(initial.setpoint) : '');
  const [lock, setLock] = useState(!!initial?.lock);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const chosen = devices.filter((d) => (choices[d.id] ?? 'keep') !== 'keep');
  const action = (d: Device): Patch => {
    const before = initial?.actions[d.id];
    if (before && choiceOf(d, before) === choices[d.id]) return before;
    const on = choices[d.id] === 'on';
    return d.kind === 'curtain' ? { on: true, level: on ? 100 : 0 } : { on };
  };
  const nameError = !name.trim() ? 'اكتب اسمًا للمشهد' : '';
  const actionError = !chosen.length && !temp && !lock ? 'اختر تغييرًا واحدًا على الأقل' : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || actionError) return;
    run(() =>
      onSave({
        ...initial,
        id: initial?.id ?? uid(),
        name: name.trim(),
        trigger,
        actions: Object.fromEntries(chosen.map((d) => [d.id, action(d)])),
        setpoint: temp ? Number(temp) : undefined,
        lock,
        custom: initial ? initial.custom : true,
        auto: trigger === 'manual' ? false : (initial?.auto ?? true),
      }),
    );
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>اسم المشهد</span>
        <input className={x.input} value={name} maxLength={30} aria-invalid={tried && !!nameError} onChange={(e) => setName(e.target.value)} />
        {tried && nameError && <em className={x.error}>{nameError}</em>}
      </label>
      <label className={x.field}>
        <span>الموعد</span>
        <select className={x.input} value={trigger} onChange={(e) => setTrigger(e.target.value as Scene['trigger'])}>
          <option value="manual">تشغيل يدوي</option>
          {PRAYER_IDS.map((p) => (
            <option key={p} value={p}>
              عند أذان {PRAYERS[p].name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className={x.fieldset}>
        <legend>الأجهزة</legend>
        {devices.map((d) => (
            <label key={d.id} className={x.formRow}>
              <span>{d.name}</span>
              <select className={x.input} value={choices[d.id] ?? 'keep'} onChange={(e) => setChoices({ ...choices, [d.id]: e.target.value as Choice })}>
                <option value="keep">بلا تغيير</option>
                <option value="on">{d.kind === 'curtain' ? 'افتح' : 'شغّل'}</option>
                <option value="off">{d.kind === 'curtain' ? 'اقفل' : 'طفّ'}</option>
              </select>
            </label>
        ))}
      </fieldset>
      <label className={x.field}>
        <span>حرارة التكييف</span>
        <select className={x.input} value={temp} onChange={(e) => setTemp(e.target.value)}>
          <option value="">بلا تغيير</option>
          {Array.from({ length: TEMP_MAX - TEMP_MIN + 1 }, (_, i) => TEMP_MIN + i).map((t) => (
            <option key={t} value={t}>
              {t}°
            </option>
          ))}
        </select>
      </label>
      <label className={x.check}>
        <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
        اقفل كل الأبواب
      </label>
      {tried && actionError && (
        <em className={x.error} role="alert">
          {actionError}
        </em>
      )}
      <button type="submit" className={`${x.btnPrimary} ${x.wide}`} disabled={pending}>
        {pending ? 'لحظة' : 'احفظ المشهد'}
      </button>
    </form>
  );
}

const WEEK = [52, 58, 49, 63, 67, 55];
// Typical consumption per calendar month (January first), Riyadh
const MONTH_KWH = [1094, 1127, 1468, 2036, 2671, 2958, 3187, 3342, 2764, 2108, 1386, 1152];
const daysText = (n: number) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يومًا`);
const billFor = (kwh: number) => (Math.min(kwh, 6000) * 0.18 + Math.max(0, kwh - 6000) * 0.3) * 1.15;
const daysSince = (from: string, to: string) => Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));

function MeterCalc({ readings, onSave }: { readings: Reading[]; onSave: (r: Reading[]) => void }) {
  const base = readings.find((v) => v.date < localIso());
  const [prev, setPrev] = useState(String(base?.value ?? ''));
  const [prevDate, setPrevDate] = useState(base?.date ?? addDays(todayIso(), -30));
  const [current, setCurrent] = useState('');
  const [note, setNote] = useState('');
  const today = localIso();
  const typed = current !== '';
  const error = !typed ? '' : prev === '' ? 'اكتب القراءة السابقة' : Number(current) < Number(prev) ? 'القراءة الحالية أقل من السابقة' : !prevDate || prevDate >= today ? 'تاريخ القراءة السابقة لازم يكون قبل اليوم' : '';
  // With nothing typed, show the period between the two last saved readings
  const period =
    typed && !error
      ? { kwh: Number(current) - Number(prev), days: daysSince(prevDate, today), value: Number(current) }
      : !typed && readings.length > 1 && readings[0].value >= readings[1].value
        ? { kwh: readings[0].value - readings[1].value, days: daysSince(readings[1].date, readings[0].date), value: readings[0].value }
        : null;
  const month = period ? (period.kwh / period.days) * 30 : 0;

  const copy = async () => {
    if (!period) return;
    const text = `قراءة العداد: ${period.value}\nالاستهلاك: ${fmt(period.kwh)} ك.و.س خلال ${daysText(period.days)}\nتقدير 30 يوم: ${fmt(month)} ك.و.س · ${sar(billFor(month))} شامل الضريبة`;
    try {
      await navigator.clipboard.writeText(text);
      setNote('انتسخ · الصقه في واتساب');
    } catch {
      setNote('النسخ غير متاح في هذا المتصفح');
    }
  };

  return (
    <section className={x.meter} aria-label="قراءة العداد">
      <div className={x.bill}>
        <small>{typed ? 'فاتورة 30 يوم حسب قراءة اليوم' : 'فاتورة 30 يوم حسب آخر قراءتين'} · شاملة الضريبة 15%</small>
        <strong aria-live="polite">{period ? sar(billFor(month)) : '· · ·'}</strong>
        {period ? (
          <span>
            {fmt(period.kwh)} ك.و.س في {daysText(period.days)} · {fmt(period.kwh / period.days, 1)} ك.و.س يوميًا · {fmt(month)} ك.و.س لكل 30 يوم
          </span>
        ) : (
          <span>اكتب قراءة العداد الحالية</span>
        )}
      </div>
      <form
        className={x.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!typed || error) return;
          const older = readings.filter((v) => v.date !== today);
          onSave([{ date: today, value: Number(current) }, ...(older.length ? older : [{ date: prevDate, value: Number(prev) }])].slice(0, 12));
          setCurrent('');
          setNote('انحفظت القراءة');
        }}
      >
        <label className={x.field}>
          <span>القراءة السابقة (ك.و.س)</span>
          <input className={x.input} inputMode="numeric" value={prev} onChange={(e) => setPrev(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label className={x.field}>
          <span>تاريخها</span>
          <input className={x.input} type="date" max={today} value={prevDate} onChange={(e) => setPrevDate(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>القراءة الحالية (ك.و.س)</span>
          <input className={x.input} inputMode="numeric" value={current} aria-invalid={!!error} onChange={(e) => setCurrent(e.target.value.replace(/\D/g, ''))} />
          {error && <em className={x.error}>{error}</em>}
        </label>
        <button type="submit" className={`${x.btnPrimary} ${x.wide}`} disabled={!typed || !!error}>
          احفظ القراءة
        </button>
        <button type="button" className={`${x.btn} ${x.wide}`} disabled={!period} onClick={copy}>
          انسخ
        </button>
        <p role="status" className={x.sub}>
          {note}
        </p>
      </form>
      <ul className={x.history}>
        {readings.map((v, i) => (
          <li key={`${v.date}-${i}`}>
            <span>{gDate(v.date)}</span>
            <b className={x.num}>{v.value}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EnergyPage({ devices, setpoint, nav, readings, onReadings }: { devices: Device[]; setpoint: number; nav: Nav; readings: Reading[]; onReadings: (r: Reading[]) => void }) {
  const [range, setRange] = useState<'week' | 'month'>('week');
  const use = estimate(devices, setpoint);
  const today = todayIso();
  const points =
    range === 'week'
      ? [...WEEK, use.kwh / 30].map((v, i) => ({ v, label: gDate(addDays(today, i - 6), { weekday: 'narrow' }) }))
      : Array.from({ length: 6 }, (_, i) => {
          const day = addDays(`${today.slice(0, 7)}-15`, (i - 5) * 30);
          return { v: i === 5 ? use.kwh : MONTH_KWH[Number(day.slice(5, 7)) - 1], label: gDate(day, { month: 'short' }) };
        });
  const max = Math.max(...points.map((p) => p.v));
  const slot = 320 / points.length;
  const degree = estimate(devices, setpoint + 1).bill - use.bill;
  const parts = [
    { name: 'التكييف', v: use.cooling },
    { name: 'الإنارة', v: use.lighting },
    { name: 'أجهزة أخرى', v: use.other },
  ];
  return (
    <>
      <header className={x.head}>
        <h1>الكهرباء</h1>
      </header>
      <MeterCalc readings={readings} onSave={onReadings} />
      <h2 className={x.title}>تقدير شهري من أجهزة البيت</h2>
      <div className={x.tableWrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col">البند</th>
              <th scope="col">ك.و.س</th>
              <th scope="col">المبلغ</th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.name}>
                <th scope="row">{p.name}</th>
                <td className={x.num}>{fmt(p.v)}</td>
                <td>{sar(p.v * RATE, 2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">ضريبة القيمة المضافة 15%</th>
              <td />
              <td>{sar(use.vat, 2)}</td>
            </tr>
            <tr>
              <th scope="row">الإجمالي</th>
              <td className={x.num}>{fmt(use.kwh)}</td>
              <td>{sar(use.bill, 2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className={x.tip}>
        {use.cooling && setpoint < TEMP_MAX
          ? `من ${setpoint}°م إلى ${setpoint + 1}°م: أقل بـ ${sar(Math.abs(degree))} شهريًا`
          : use.cooling
            ? 'التكييف على أعلى درجة'
            : 'لا يوجد مكيف متصل'}
      </p>
      <Link to={nav.href('climate')} go={() => nav.go('climate')} className={x.textLink}>
        ضبط التكييف
      </Link>
      <div className={x.sectionHead}>
        <h2 className={x.title}>الاستهلاك</h2>
        <div className={x.segmented}>
          <button type="button" aria-pressed={range === 'week'} onClick={() => setRange('week')}>
            أسبوع
          </button>
          <button type="button" aria-pressed={range === 'month'} onClick={() => setRange('month')}>
            6 أشهر
          </button>
        </div>
      </div>
      <svg
        className={x.chart}
        viewBox="0 0 320 170"
        role="img"
        aria-label={`الاستهلاك بالكيلوواط ساعة: ${points.map((p) => `${p.label} ${Math.round(p.v)}`).join('، ')}`}
      >
        {points.map((p, i) => {
          const h = (p.v / max) * 122;
          const last = i === points.length - 1;
          return (
            <g key={i}>
              <rect x={i * slot + slot * 0.2} y={144 - h} width={slot * 0.6} height={h} fill={last ? 'var(--accent)' : 'var(--border-strong)'} />
              <text x={i * slot + slot / 2} y={138 - h} textAnchor="middle">
                {Math.round(p.v)}
              </text>
              <text x={i * slot + slot / 2} y="162" textAnchor="middle">
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </>
  );
}

interface SecurityProps {
  doors: Door[];
  log: LogEntry[];
  busy: string | null;
  onDoor: (door: Door) => void;
}

function SecurityPage({ doors, log, busy, onDoor }: SecurityProps) {
  const [kind, setKind] = useState<'all' | LogEntry['kind']>('all');
  const [query, setQuery] = useState('');
  const open = doors.filter((d) => !d.locked);
  const shown = log.filter((e) => (kind === 'all' || e.kind === kind) && e.text.includes(query.trim()));
  const filters: { id: typeof kind; label: string }[] = [
    { id: 'all', label: 'الكل' },
    { id: 'door', label: 'الأبواب' },
    { id: 'scene', label: 'المشاهد' },
  ];
  return (
    <>
      <header className={x.head}>
        <h1>الأمان</h1>
        <p>{open.length ? `أبواب مفتوحة: ${open.length}` : 'كل الأبواب مقفلة'}</p>
      </header>
      <ul className={x.list}>
        {doors.map((d) => (
          <li key={d.id} className={x.door}>
            <span className={x.grow}>
              <strong>{d.name}</strong>
              <small className={d.locked ? undefined : x.warnText}>
                {d.locked ? 'مقفل' : `مفتوح${d.since !== undefined ? ` من ${timeLabel(d.since)}` : ''}${d.by ? ` · ${d.by}` : ''}`}
              </small>
            </span>
            <button type="button" className={d.locked ? x.btn : x.btnPrimary} disabled={busy !== null} onClick={() => onDoor(d)}>
              {busy === d.id ? 'لحظة' : d.locked ? 'افتح' : 'اقفل'}
              <span className={x.srOnly}> {d.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <h2 className={x.title}>سجل البيت</h2>
      <div className={x.segmented}>
        {filters.map((f) => (
          <button key={f.id} type="button" aria-pressed={kind === f.id} onClick={() => setKind(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <input className={`${x.input} ${x.search}`} type="search" value={query} placeholder="ابحث في السجل" aria-label="ابحث في السجل" onChange={(e) => setQuery(e.target.value)} />
      {shown.length ? (
        [...new Set(shown.map((e) => e.date))].map((date) => (
          <section key={date} className={x.day}>
            <h3>{date === localIso() ? 'اليوم' : gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
            <ol className={x.log}>
              {shown
                .filter((e) => e.date === date)
                .map((e) => (
                  <li key={e.id}>
                    <time>{timeLabel(e.time)}</time>
                    <span>{e.text}</span>
                  </li>
                ))}
            </ol>
          </section>
        ))
      ) : (
        <Blank
          title="لا توجد أحداث مطابقة"
          action={
            <button
              type="button"
              className={x.btn}
              onClick={() => {
                setQuery('');
                setKind('all');
              }}
            >
              امسح البحث
            </button>
          }
        />
      )}
    </>
  );
}

/* ───────── Home setup ───────── */
const KINDS: Record<Kind, string> = { light: 'إنارة', ac: 'مكيف', tv: 'تلفاز', curtain: 'ستارة', plug: 'فيش' };

function DeviceFields({ device, onChange }: { device: Device; onChange: (p: Partial<Device>) => void }) {
  return (
    <>
      <label className={x.field}>
        <span>اسم الجهاز</span>
        <input className={x.input} value={device.name} maxLength={40} onChange={(e) => onChange({ name: e.target.value })} onBlur={() => !device.name.trim() && device.id && onChange({ name: KINDS[device.kind] })} />
      </label>
      <label className={x.field}>
        <span>الغرفة</span>
        <select className={x.input} value={device.room} onChange={(e) => onChange({ room: e.target.value as RoomId })}>
          {ROOMS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <label className={x.field}>
        <span>النوع</span>
        <select className={x.input} value={device.kind} onChange={(e) => onChange({ kind: e.target.value as Kind })}>
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <option key={k} value={k}>
              {KINDS[k]}
            </option>
          ))}
        </select>
      </label>
      <label className={x.field}>
        <span>القدرة (واط)</span>
        <input className={x.input} inputMode="numeric" value={device.watts || ''} onChange={(e) => onChange({ watts: Math.min(20000, Number(e.target.value.replace(/\D/g, ''))) })} />
      </label>
    </>
  );
}

interface SetupProps {
  room: string;
  devices: Device[];
  setDevices: (next: (list: Device[]) => Device[]) => void;
  onRemove: (device: Device) => void;
  nav: Nav;
}

function SetupPage({ room, devices, setDevices, onRemove, nav }: SetupProps) {
  const blank = () => dev('', ROOMS.find((r) => r.id === room)?.id ?? 'majlis', 'light', '', false, 70, 0);
  const [draft, setDraft] = useState<Device>(blank);
  const [open, setOpen] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const error = !draft.name.trim() ? 'اكتب اسم الجهاز' : !draft.watts ? 'اكتب القدرة بالواط' : '';
  return (
    <>
      <header className={x.head}>
        <Link to={nav.href('home')} go={() => nav.go('home')} className={x.back}>
          <Icon name="arrowR" />
          البيت
        </Link>
        <h1>جهّز بيتك</h1>
      </header>
      {!devices.length && <p className={x.hint}>لا أجهزة بعد</p>}
      <ul className={x.list}>
        {devices.map((d) => (
          <li key={d.id} className={x.device}>
            <div className={x.deviceHead}>
              <span className={x.circuit}>{circuit(d, devices)}</span>
              <span className={x.grow}>
                <strong>{d.name || KINDS[d.kind]}</strong>
                <small>
                  {ROOMS.find((r) => r.id === d.room)?.name} · {KINDS[d.kind]} · {fmt(d.watts)} واط
                </small>
              </span>
              <button type="button" className={x.iconBtn} aria-expanded={open === d.id} aria-label={`عدّل ${d.name}`} onClick={() => setOpen(open === d.id ? null : d.id)}>
                <Icon name="edit" />
              </button>
              <button type="button" className={x.iconBtn} aria-label={`احذف ${d.name}`} onClick={() => onRemove(d)}>
                <Icon name="trash" />
              </button>
            </div>
            {open === d.id && <DeviceFields device={d} onChange={(p) => setDevices((list) => list.map((v) => (v.id === d.id ? { ...v, ...p } : v)))} />}
          </li>
        ))}
      </ul>
      <h2 className={x.title}>جهاز جديد</h2>
      <form
        className={x.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (error) return;
          setDevices((list) => [...list, { ...draft, id: uid(), name: draft.name.trim() }]);
          setDraft(blank());
          setTried(false);
        }}
      >
        <DeviceFields device={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />
        {tried && error && (
          <em className={x.error} role="alert">
            {error}
          </em>
        )}
        <button type="submit" className={`${x.btnPrimary} ${x.wide}`}>
          أضف
        </button>
      </form>
    </>
  );
}

/* ───────── التطبيق ───────── */
const TITLES: Record<Page, string> = { home: 'البيت', room: 'الغرفة', climate: 'التكييف', scenes: 'المشاهد', energy: 'الكهرباء', security: 'الأمان', setup: 'جهّز بيتك' };

export default function Bayti() {
  const { page, param, go, href } = useRoute<Page>('bayti', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [devices, setDevices] = usePersisted<Device[]>('bayti:devices2', SEED_DEVICES);
  const [setpoint, setSetpoint] = usePersisted('bayti:setpoint', 22);
  const [scenes, setScenes] = usePersisted<Scene[]>('bayti:scenes2', SEED_SCENES);
  const [doors, setDoors] = usePersisted<Door[]>('bayti:doors2', SEED_DOORS);
  const [log, setLog] = usePersisted<LogEntry[]>('bayti:log3', seedLog);
  const [readings, setReadings] = usePersisted<Reading[]>('bayti:readings', seedReadings);
  const [times, setTimes] = usePersisted<Times>('bayti:times', DEFAULT_TIMES);
  const [editing, setEditing] = useState<Scene | null>(null);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  const fired = useRef(new Set<string>());
  const [running, setRunning] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<string | null>(null);
  const [busyDoor, setBusyDoor] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [unlocking, setUnlocking] = useState<Door | null>(null);
  const [toast, notify] = useToast();
  const [, runScene] = usePending();
  const [, runDoor] = usePending();
  useTitle(`${page === 'room' ? (ROOMS.find((r) => r.id === param)?.name ?? TITLES.room) : TITLES[page]} · بيتي`);
  // removes the seeded records and keeps the devices, scenes and readings added here
  useStartBlank(() => {
    const seededDevices = new Set(SEED_DEVICES.map((d) => d.id));
    const seededLog = new Set(seedLog().map((e) => e.id));
    const seededValues = new Set(seedReadings().map((r) => r.value));
    setDevices((list) => list.filter((d) => !seededDevices.has(d.id)));
    setLog((list) => list.filter((e) => !seededLog.has(e.id)));
    setReadings((list) => list.filter((r) => !seededValues.has(r.value)));
    setDoors((list) => list.map((d) => ({ ...d, locked: true, since: undefined, by: undefined })));
    setUndo(null);
    setLastRun(null);
    go('home');
  });

  const record = (text: string, kind: LogEntry['kind']) =>
    setLog((list) => [{ id: uid(), text, kind, date: localIso(), time: nowMinutes() }, ...list].slice(0, 40));

  const patch = (id: string, p: Patch) => {
    setDevices((list) => list.map((d) => (d.id === id ? { ...d, ...p } : d)));
    setLastRun(null);
  };

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  const applyScene = (scene: Scene, auto = false) => {
    if (running) return;
    setRunning(scene.id);
    runScene(() => {
      const before = { devices, setpoint, doors };
      setUndo({
        text: `اشتغل مشهد ${scene.name}`,
        restore: () => {
          setDevices(before.devices);
          setSetpoint(before.setpoint);
          setDoors(before.doors);
          setLastRun(null);
          record(`تراجع عن مشهد ${scene.name}`, 'scene');
        },
      });
      setDevices((list) => list.map((d) => (d.offline ? d : { ...d, ...(scene.id === 'away' && !CIRCUIT[d.id] && d.kind !== 'curtain' ? { on: false } : scene.actions[d.id]) })));
      if (scene.setpoint) setSetpoint(scene.setpoint);
      if (scene.lock) setDoors((list) => list.map((d) => ({ ...d, locked: true })));
      record(`${auto ? 'اشتغل تلقائيًا' : 'اشتغل من التطبيق'} مشهد ${scene.name}${scene.lock ? ' وأُقفلت الأبواب' : ''}`, 'scene');
      setRunning(null);
      setLastRun(scene.id);
    }, 800);
  };

  // Prayer-triggered scenes, checked while the app is open
  const tick = useRef<() => void>(() => {});
  tick.current = () => {
    const now = nowMinutes();
    const due = scenes.find((c) => c.auto && c.trigger !== 'manual' && times[c.trigger] === now && !fired.current.has(`${localIso()}:${c.id}`));
    if (!due || running) return;
    fired.current.add(`${localIso()}:${due.id}`);
    applyScene(due, true);
  };
  useEffect(() => {
    const t = setInterval(() => tick.current(), 15_000);
    return () => clearInterval(t);
  }, []);

  const setLock = (door: Door, locked: boolean) => {
    setBusyDoor(door.id);
    runDoor(() => {
      setDoors((list) => list.map((d) => (d.id === door.id ? { ...d, locked, since: locked ? undefined : nowMinutes(), by: locked ? undefined : 'من التطبيق' } : d)));
      record(`${locked ? 'أُقفل' : 'فُتح قفل'} ${door.name} من التطبيق`, 'door');
      setBusyDoor(null);
      notify(locked ? `انقفل ${door.name}` : `انفتح ${door.name}`);
    }, 600);
  };

  const openDoors = doors.filter((d) => !d.locked).length;
  const tabs: { id: TabId; label: string; icon: IconName; count?: number }[] = [
    { id: 'home', label: 'البيت', icon: 'home' },
    { id: 'climate', label: 'التكييف', icon: 'thermo' },
    { id: 'scenes', label: 'المشاهد', icon: 'play' },
    { id: 'energy', label: 'الكهرباء', icon: 'zap' },
    { id: 'security', label: 'الأمان', icon: 'shield', count: openDoors },
  ];

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.brand}>
          <p className={x.logo}>بيتي</p>
          <p>بيت العائلة · لوحة <span className={x.num}>DB-2</span> · آخر مزامنة 9:42 م</p>
          <ul aria-label="دليل الدوائر">
            {devices.map((d) => (
              <li key={d.id}>
                <span className={x.circuit}>{circuit(d, devices)}</span>
                <span className={x.grow}>{d.name}</span>
                <b className={isActive(d) ? undefined : x.idle}>{d.offline ? 'منقطع' : isActive(d) ? 'يعمل' : 'طافي'}</b>
              </li>
            ))}
          </ul>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {tabs.map((tab) => (
            <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} current={tab.id === (page === 'room' || page === 'setup' ? 'home' : page)} className={x.tab}>
              <Icon name={tab.icon} size={20} />
              <span>
                {tab.label}
                {!!tab.count && <b>{tab.count}</b>}
              </span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {creating && (
            <Sheet title="مشهد جديد" onClose={() => setCreating(false)}>
              <SceneForm
                devices={devices}
                onSave={(scene) => {
                  setScenes((list) => [...list, scene]);
                  setCreating(false);
                  notify(`انحفظ مشهد ${scene.name}`);
                }}
              />
            </Sheet>
          )}
          {unlocking && (
            <Sheet title={`فتح قفل ${unlocking.name}؟`} onClose={() => setUnlocking(null)}>
              <p>يبقى الباب مفتوحًا إلى أن تقفله</p>
              <div className={x.row}>
                <button
                  type="button"
                  className={x.btnPrimary}
                  onClick={() => {
                    setLock(unlocking, false);
                    setUnlocking(null);
                  }}
                >
                  افتح
                </button>
                <button type="button" className={x.btn} onClick={() => setUnlocking(null)}>
                  إلغاء
                </button>
              </div>
            </Sheet>
          )}
          {editing && (
            <Sheet title={`عدّل ${editing.name}`} onClose={() => setEditing(null)}>
              <SceneForm
                devices={devices}
                initial={editing}
                onSave={(scene) => {
                  setScenes((list) => list.map((c) => (c.id === scene.id ? scene : c)));
                  setEditing(null);
                  notify(`انحفظ مشهد ${scene.name}`);
                }}
              />
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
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
          <div className={x.toast}>
            <Toast toast={toast} />
          </div>
        </>
      }
    >
      <main className={x.page}>
        {page === 'home' && (
          <HomePage devices={devices} doors={doors} times={times} nav={nav} leaving={running !== null} onAway={() => applyScene(scenes.find((c) => c.id === 'away') ?? SEED_SCENES[3])} />
        )}
        {page === 'room' && <RoomPage id={param} devices={devices} setpoint={setpoint} nav={nav} patch={patch} />}
        {page === 'climate' && <ClimatePage devices={devices} setpoint={setpoint} setSetpoint={setSetpoint} patch={patch} nav={nav} />}
        {page === 'scenes' && (
          <ScenesPage devices={devices} scenes={scenes} running={running} lastRun={lastRun} onRun={applyScene} onNew={() => setCreating(true)}
            onDelete={(scene) => {
              const before = scenes;
              setScenes((list) => list.filter((c) => c.id !== scene.id));
              setUndo({ text: `انحذف مشهد ${scene.name}`, restore: () => setScenes(before) });
            }}
            onEdit={setEditing}
            onAuto={(scene) => setScenes((list) => list.map((c) => (c.id === scene.id ? { ...c, auto: !c.auto } : c)))}
            times={times}
            setTimes={setTimes}
            nav={nav}
          />
        )}
        {page === 'energy' && <EnergyPage devices={devices} setpoint={setpoint} nav={nav} readings={readings} onReadings={setReadings} />}
        {page === 'setup' && (
          <SetupPage
            room={param}
            devices={devices}
            setDevices={setDevices}
            nav={nav}
            onRemove={(device) => {
              const before = devices;
              setDevices((list) => list.filter((v) => v.id !== device.id));
              setUndo({ text: `انحذف ${device.name}`, restore: () => setDevices(before) });
            }}
          />
        )}
        {page === 'security' && <SecurityPage doors={doors} log={log} busy={busyDoor} onDoor={(d) => (d.locked ? setUnlocking(d) : setLock(d, true))} />}
      </main>
    </PhoneStage>
  );
}
