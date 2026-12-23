import '@fontsource/reem-kufi/500.css';
import '@fontsource/reem-kufi/700.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import x from './bayti.module.css';
import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { Empty, PhoneStage, Sheet, TabBar, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'room', 'climate', 'scenes', 'energy', 'security'] as const;
type Page = (typeof PAGES)[number];
type TabId = Exclude<Page, 'room'>;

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
}
interface Door {
  id: string;
  name: string;
  locked: boolean;
}
interface LogEntry {
  id: string;
  text: string;
  kind: 'door' | 'scene';
  date: string;
  time: number;
}

const ROOMS: { id: RoomId; name: string; icon: IconName; temp: number; box: [number, number, number, number] }[] = [
  { id: 'majlis', name: 'المجلس', icon: 'users', temp: 25, box: [0, 0, 124, 104] },
  { id: 'bedroom', name: 'غرفة النوم', icon: 'bed', temp: 24, box: [124, 0, 230, 104] },
  { id: 'kitchen', name: 'المطبخ', icon: 'zap', temp: 27, box: [0, 104, 124, 192] },
  { id: 'kids', name: 'غرفة الأطفال', icon: 'star', temp: 26, box: [124, 104, 230, 192] },
  { id: 'yard', name: 'الحوش', icon: 'leaf', temp: 21, box: [0, 192, 230, 244] },
];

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
  dev('mj-ac', 'majlis', 'ac', 'مكيف المجلس', true, 100, 1900),
  dev('mj-tv', 'majlis', 'tv', 'التلفاز', false, 100, 140),
  dev('br-light', 'bedroom', 'light', 'إضاءة السرير', false, 40, 40, 90),
  dev('br-ac', 'bedroom', 'ac', 'مكيف غرفة النوم', true, 100, 1500),
  dev('br-curtain', 'bedroom', 'curtain', 'الستارة', true, 40, 8),
  dev('kt-light', 'kitchen', 'light', 'إضاءة المطبخ', true, 90, 60, 25),
  dev('kt-plug', 'kitchen', 'plug', 'مقبس القهوة', false, 100, 900),
  dev('kd-light', 'kids', 'light', 'إضاءة الأطفال', false, 55, 45, 75),
  dev('kd-ac', 'kids', 'ac', 'مكيف الأطفال', false, 100, 1400),
  dev('yd-light', 'yard', 'light', 'فوانيس الحوش', false, 80, 120, 95),
];

const off = (...ids: string[]): Record<string, Patch> => Object.fromEntries(ids.map((id) => [id, { on: false }]));
const ALL_OFF = off('mj-light', 'mj-ac', 'mj-tv', 'br-light', 'br-ac', 'kt-light', 'kt-plug', 'kd-light', 'kd-ac');

const SEED_SCENES: Scene[] = [
  {
    id: 'wake',
    name: 'استيقاظ هادئ',
    trigger: 'fajr',
    actions: {
      'br-light': { on: true, level: 35, warmth: 100 },
      'br-curtain': { on: true, level: 80 },
      'kt-light': { on: true, level: 60, warmth: 60 },
      'kt-plug': { on: true },
    },
  },
  {
    id: 'guests',
    name: 'ضيافة المغرب',
    trigger: 'maghrib',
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
    name: 'سكون الليل',
    trigger: 'isha',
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
    name: 'أنا خارج البيت',
    trigger: 'manual',
    actions: { ...ALL_OFF, 'yd-light': { on: true, level: 40 }, 'br-curtain': { on: true, level: 0 } },
    setpoint: 27,
    lock: true,
  },
];

const SEED_DOORS: Door[] = [
  { id: 'main', name: 'الباب الرئيسي', locked: false },
  { id: 'back', name: 'باب المطبخ الخلفي', locked: true },
  { id: 'garage', name: 'باب الكراج', locked: true },
];

const seedLog = (): LogEntry[] => {
  const today = todayIso();
  return [
    { id: 'l1', text: 'فُتح قفل الباب الرئيسي برمز أبو فيصل', kind: 'door', date: today, time: 965 },
    { id: 'l2', text: 'شُغّل مشهد استيقاظ هادئ', kind: 'scene', date: today, time: 316 },
    { id: 'l3', text: 'أُقفل باب الكراج', kind: 'door', date: addDays(today, -1), time: 1340 },
    { id: 'l4', text: 'أُقفل باب المطبخ الخلفي', kind: 'door', date: addDays(today, -1), time: 1125 },
  ];
};

const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const nextPrayer = () => PRAYER_IDS.find((p) => PRAYERS[p].time > nowMinutes()) ?? 'fajr';

/* ───────── الاستهلاك: قيم تقديرية ثابتة للنموذج ───────── */
const BASE_KWH = 520;
const RATE = 0.18;
const acFactor = (setpoint: number) => Math.max(0.35, 1 + (24 - setpoint) * 0.09);

function estimate(devices: Device[], setpoint: number) {
  let cooling = 0;
  let lighting = 0;
  let other = 0;
  for (const d of devices) {
    if (!d.on) continue;
    if (d.kind === 'ac') cooling += (d.watts * acFactor(setpoint) * 10 * 30) / 1000;
    else if (d.kind === 'light') lighting += (d.watts * (d.level / 100) * 6 * 30) / 1000;
    else other += (d.watts * (d.kind === 'plug' ? 1 : 4) * 30) / 1000;
  }
  other += BASE_KWH;
  const kwh = cooling + lighting + other;
  return { cooling, lighting, other, kwh, bill: kwh * RATE * 1.15 };
}

/* ───────── رسم البيت ───────── */
const iso = (px: number, py: number, pz = 0): [number, number] => [218 + (px - py) * 0.866, 86 + (px + py) * 0.5 - pz];
const poly = (pts: [number, number, number?][]) => pts.map(([a, b, c]) => iso(a, b, c).join(',')).join(' ');

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `rgb(${ch(16)} ${ch(8)} ${ch(0)})`;
}
const lightColor = (warmth: number) => mix('#cfe0ff', '#ffb454', warmth / 100);

function Block({ at, size, z = 0, tone }: { at: [number, number]; size: [number, number, number]; z?: number; tone: string }) {
  const [a, b] = at;
  const [w, d, h] = size;
  return (
    <g>
      <polygon fill={mix(tone, '#000000', 0.35)} points={poly([[a, b + d, z], [a + w, b + d, z], [a + w, b + d, z + h], [a, b + d, z + h]])} />
      <polygon fill={mix(tone, '#000000', 0.18)} points={poly([[a + w, b, z], [a + w, b + d, z], [a + w, b + d, z + h], [a + w, b, z + h]])} />
      <polygon fill={tone} points={poly([[a, b, z + h], [a + w, b, z + h], [a + w, b + d, z + h], [a, b + d, z + h]])} />
    </g>
  );
}

function Furniture({ room, devices }: { room: RoomId; devices: Device[] }) {
  const by = (kind: Kind) => devices.find((d) => d.room === room && d.kind === kind);
  const tv = by('tv');
  const curtain = by('curtain');
  switch (room) {
    case 'majlis':
      return (
        <g>
          <Block at={[8, 8]} size={[16, 82, 14]} tone="#8a4f5c" />
          <Block at={[24, 8]} size={[76, 16, 14]} tone="#8a4f5c" />
          <Block at={[52, 48]} size={[30, 24, 9]} tone="#a9825a" />
          <polygon fill={tv?.on ? '#8fd3ff' : '#141a26'} stroke="#59627a" points={poly([[104, 2, 24], [120, 2, 24], [120, 2, 52], [104, 2, 52]])} />
        </g>
      );
    case 'bedroom': {
      const open = curtain?.on ? curtain.level / 100 : 0;
      const right = 214;
      const left = 166;
      return (
        <g>
          <polygon fill="#7fb4e8" points={poly([[left, 2, 22], [right, 2, 22], [right, 2, 58], [left, 2, 58]])} />
          <polygon
            fill="#4b4f7c"
            points={poly([[left + (right - left) * open, 2, 18], [right, 2, 18], [right, 2, 62], [left + (right - left) * open, 2, 62]])}
          />
          <Block at={[134, 10]} size={[46, 62, 12]} tone="#8f9bff" />
          <Block at={[138, 14]} size={[38, 14, 6]} z={12} tone="#e9ecf7" />
          <Block at={[188, 12]} size={[16, 16, 16]} tone="#a9825a" />
        </g>
      );
    }
    case 'kitchen':
      return (
        <g>
          <Block at={[6, 110]} size={[20, 74, 28]} tone="#6f8c91" />
          <Block at={[10, 160]} size={[10, 10, 12]} z={28} tone={by('plug')?.on ? '#ffb454' : '#454d63'} />
          <Block at={[60, 134]} size={[36, 28, 20]} tone="#b9a58a" />
        </g>
      );
    case 'kids':
      return (
        <g>
          <Block at={[134, 112]} size={[30, 58, 11]} tone="#5fa58c" />
          <Block at={[138, 116]} size={[22, 12, 5]} z={11} tone="#e9ecf7" />
          <Block at={[188, 140]} size={[14, 14, 14]} tone="#d9775f" />
          <Block at={[206, 122]} size={[10, 10, 10]} tone="#e6c15a" />
        </g>
      );
    case 'yard':
      return (
        <g>
          {[24, 184].map((px) => (
            <g key={px}>
              <Block at={[px, 210]} size={[14, 14, 8]} tone="#a9825a" />
              <Block at={[px - 3, 207]} size={[20, 20, 18]} z={8} tone="#3f7a58" />
            </g>
          ))}
          <Block at={[92, 224]} size={[46, 10, 5]} tone="#59627a" />
        </g>
      );
  }
}

interface HouseProps {
  devices: Device[];
  focus?: RoomId;
  link?: { href: (room: RoomId) => string; go: (room: RoomId) => void };
}

function House({ devices, focus, link }: HouseProps) {
  const gid = useId().replace(/:/g, '');
  let viewBox = '0 0 436 344';
  if (focus) {
    const [a, b, c, d] = ROOMS.find((r) => r.id === focus)!.box;
    const pts = [iso(a, b, 74), iso(c, b, 74), iso(a, d, 74), iso(a, d), iso(c, d), iso(c, b)];
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    viewBox = `${Math.min(...xs) - 14} ${Math.min(...ys) - 12} ${Math.max(...xs) - Math.min(...xs) + 28} ${Math.max(...ys) - Math.min(...ys) + 26}`;
  }
  const lit = ROOMS.filter((r) => devices.some((d) => d.room === r.id && d.kind === 'light' && d.on)).map((r) => r.name);
  return (
    <svg
      className={`${x.house} ${focus ? x.houseFocus : ''}`}
      viewBox={viewBox}
      role={link ? 'group' : 'img'}
      aria-label={`رسم البيت. ${lit.length ? `الغرف المضاءة: ${lit.join('، ')}` : 'كل الأنوار مطفأة'}`}
    >
      <polygon fill="#141a27" points={poly([[-6, -6, -10], [236, -6, -10], [236, 250, -10], [-6, 250, -10]])} />
      {ROOMS.map((r) => {
        const [a, b, c, d] = r.box;
        const light = devices.find((v) => v.room === r.id && v.kind === 'light');
        const ac = devices.find((v) => v.room === r.id && v.kind === 'ac');
        const power = light?.on ? light.level / 100 : 0;
        const color = lightColor(light?.warmth ?? 70);
        const [cx, cy] = iso((a + c) / 2, (b + d) / 2);
        const grad = `${gid}-${r.id}`;
        const floor = r.id === 'yard' ? '#22332f' : '#2d3650';
        const body = (
          <g className={focus && focus !== r.id ? x.dim : undefined}>
            {r.id !== 'yard' && a === 0 && <polygon fill="#333d58" points={poly([[a, b], [a, d], [a, d, 70], [a, b, 70]])} />}
            {r.id !== 'yard' && b === 0 && <polygon fill="#3b4664" points={poly([[a, b], [c, b], [c, b, 70], [a, b, 70]])} />}
            <polygon className={x.floor} fill={floor} stroke="#566083" points={poly([[a, b], [c, b], [c, d], [a, d]])} />
            <radialGradient id={grad}>
              <stop offset="0" stopColor={color} stopOpacity="0.95" />
              <stop offset="1" stopColor={color} stopOpacity="0.18" />
            </radialGradient>
            <g className={x.glow} style={{ opacity: power ? 0.2 + power * 0.7 : 0 }}>
              <polygon fill={`url(#${grad})`} points={poly([[a, b], [c, b], [c, d], [a, d]])} />
              {r.id !== 'yard' && a === 0 && <polygon fill={color} opacity="0.3" points={poly([[a, b], [a, d], [a, d, 70], [a, b, 70]])} />}
              {r.id !== 'yard' && b === 0 && <polygon fill={color} opacity="0.38" points={poly([[a, b], [c, b], [c, b, 70], [a, b, 70]])} />}
            </g>
            {r.id !== 'yard' && a > 0 && <Block at={[a - 2, b]} size={[4, d - b, 16]} tone="#566083" />}
            {r.id !== 'yard' && b > 0 && <Block at={[a, b - 2]} size={[c - a, 4, 16]} tone="#566083" />}
            <Furniture room={r.id} devices={devices} />
            {light && (
              <g>
                <line x1={cx} y1={cy - 62} x2={cx} y2={cy - 44} stroke="#8a93ad" />
                <circle cx={cx} cy={cy - 39} r="6" fill={power ? color : '#4a536b'} stroke="#dfe3f2" strokeWidth="0.8" />
                {power > 0 && <circle className={x.glow} cx={cx} cy={cy - 39} r={10 + power * 8} fill={color} opacity="0.28" />}
              </g>
            )}
            {ac?.on && (
              <g stroke="#bfe3ff" strokeWidth="1.8" fill="none" strokeLinecap="round">
                <path d={`M${cx + 14} ${cy - 30}q6-4 12 0t12 0M${cx + 14} ${cy - 22}q6-4 12 0t12 0`} />
              </g>
            )}
            {!focus && (
              <text className={x.roomName} x={cx} y={cy + 14} textAnchor="middle">
                {r.name}
              </text>
            )}
          </g>
        );
        if (!link) return <g key={r.id}>{body}</g>;
        const on = devices.filter((v) => v.room === r.id && v.on).length;
        return (
          <a
            key={r.id}
            className={x.roomLink}
            href={link.href(r.id)}
            aria-label={`${r.name}: ${power ? `الإضاءة ${light!.level}%` : 'الإضاءة مطفأة'}، الأجهزة العاملة: ${on}`}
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
    </svg>
  );
}

/* ───────── عناصر مشتركة ───────── */
function Switch({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" className={x.switch} aria-pressed={on} aria-label={label} onClick={onToggle}>
      <span className={x.track}>
        <i />
      </span>
      <small>{on ? 'يعمل' : 'متوقف'}</small>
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

const DIAL_MIN = 16;
const DIAL_MAX = 30;
const clampTemp = (v: number) => Math.min(DIAL_MAX, Math.max(DIAL_MIN, v));
const onArc = (deg: number, r: number): [number, number] => [130 + r * Math.cos((deg * Math.PI) / 180), 130 + r * Math.sin((deg * Math.PI) / 180)];
const arcPath = (from: number, to: number) => `M${onArc(from, 104).join(' ')}A104 104 0 ${to - from > 180 ? 1 : 0} 1 ${onArc(to, 104).join(' ')}`;

function Dial({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const angle = 135 + ((value - DIAL_MIN) / (DIAL_MAX - DIAL_MIN)) * 270;
  const [kx, ky] = onArc(angle, 104);

  const fromPointer = (e: PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    const deg = (Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) * 180) / Math.PI;
    let rel = (deg - 135 + 720) % 360;
    if (rel > 270) rel = rel > 315 ? 0 : 270;
    onChange(Math.round(DIAL_MIN + (rel / 270) * (DIAL_MAX - DIAL_MIN)));
  };

  const onKey = (e: KeyboardEvent) => {
    const step: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 3, PageDown: -3, Home: -99, End: 99 };
    if (!(e.key in step)) return;
    e.preventDefault();
    onChange(clampTemp(value + step[e.key]));
  };

  return (
    <svg
      ref={ref}
      className={x.dial}
      viewBox="0 0 260 260"
      role="slider"
      tabIndex={0}
      aria-label="درجة حرارة المكيفات"
      aria-valuemin={DIAL_MIN}
      aria-valuemax={DIAL_MAX}
      aria-valuenow={value}
      aria-valuetext={`${value} درجة مئوية`}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        fromPointer(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e);
      }}
    >
      <path d={arcPath(135, 405)} fill="none" stroke="var(--border-strong)" strokeWidth="18" strokeLinecap="round" />
      <path d={arcPath(135, Math.max(angle, 135.5))} fill="none" stroke={mix('#8f9bff', '#ffb454', (value - DIAL_MIN) / 14)} strokeWidth="18" strokeLinecap="round" />
      <circle cx={kx} cy={ky} r="15" fill="#fff" stroke="var(--bg)" strokeWidth="4" />
      <text x="130" y="142" textAnchor="middle" className={x.dialValue} direction="ltr">
        {value}°
      </text>
      <text x="130" y="172" textAnchor="middle" className={x.dialNote}>
        {value <= 21 ? 'بارد واستهلاكه عالٍ' : value <= 24 ? 'مريح' : 'موفّر للكهرباء'}
      </text>
    </svg>
  );
}

/* ───────── الصفحات ───────── */
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function HomePage({ devices, doors, nav, leaving, onAway }: { devices: Device[]; doors: Door[]; nav: Nav; leaving: boolean; onAway: () => void }) {
  const prayer = nextPrayer();
  const open = doors.filter((d) => !d.locked).length;
  const running = devices.filter((d) => d.on && d.kind !== 'curtain').length;
  return (
    <>
      <header className={x.head}>
        <h1>بيتك الآن</h1>
        <p>
          {hijri(todayIso())}. القادمة صلاة {PRAYERS[prayer].name} <span className={s.num}>{timeLabel(PRAYERS[prayer].time)}</span>
        </p>
      </header>
      <House devices={devices} link={{ href: (r) => nav.href('room', r), go: (r) => nav.go('room', r) }} />
      <p className={x.hint}>اضغط على أي غرفة للتحكم بأجهزتها.</p>
      <div className={x.quick}>
        <Link to={nav.href('security')} go={() => nav.go('security')} className={`${x.quickItem} ${open ? x.alert : ''}`}>
          <Icon name={open ? 'alert' : 'lock'} />
          {open ? (open === 1 ? 'باب واحد مفتوح' : `${open} أبواب مفتوحة`) : 'الأبواب مقفلة'}
        </Link>
        <button type="button" className={x.quickItem} onClick={onAway} disabled={leaving}>
          <Icon name="logout" />
          {leaving ? 'جارٍ التطبيق' : 'أنا خارج البيت'}
        </button>
      </div>
      <h2 className={x.title}>الغرف</h2>
      <p className={x.sub}>
        الأجهزة العاملة في البيت: <span className={s.num}>{running}</span>
      </p>
      <ul className={x.list}>
        {ROOMS.map((r) => {
          const own = devices.filter((d) => d.room === r.id);
          const on = own.filter((d) => d.on && d.kind !== 'curtain').length;
          return (
            <li key={r.id}>
              <Link to={nav.href('room', r.id)} go={() => nav.go('room', r.id)} className={x.rowLink}>
                <span className={`${x.chip} ${on ? x.chipOn : ''}`}>
                  <Icon name={r.icon} size={20} />
                </span>
                <span className={s.grow}>
                  <strong>{r.name}</strong>
                  <small>{on ? `يعمل ${on} من ${own.length}` : 'كل شيء متوقف'}</small>
                </span>
                <Icon name="chevL" />
              </Link>
            </li>
          );
        })}
      </ul>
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
        <Empty
          icon="search"
          title="لا توجد غرفة بهذا الاسم"
          hint="ربما تغيّر الرابط. ارجع إلى رسم البيت واختر غرفة."
          action={
            <Link to={nav.href('home')} go={() => nav.go('home')} className={s.btnPrimary}>
              العودة إلى البيت
            </Link>
          }
        />
      </>
    );
  }
  const own = devices.filter((d) => d.room === room.id);
  const anyOn = own.some((d) => d.on && d.kind !== 'curtain');
  return (
    <>
      <header className={x.head}>
        <Link to={nav.href('home')} go={() => nav.go('home')} className={x.back}>
          <Icon name="arrowR" />
          البيت
        </Link>
        <h1>{room.name}</h1>
        <p>
          الحرارة الحالية <span className={s.num}>{room.temp}°</span>
        </p>
      </header>
      <House devices={devices} focus={room.id} />
      <ul className={x.list}>
        {own.map((d) => (
          <li key={d.id} className={x.device}>
            <div className={x.deviceHead}>
              <span className={s.grow}>
                <strong>{d.name}</strong>
                <small>
                  {d.kind === 'ac' && `مضبوط على ${setpoint}°`}
                  {d.kind === 'light' && (d.on ? `السطوع ${d.level}%` : 'مطفأة')}
                  {d.kind === 'curtain' && (d.on && d.level ? `مفتوحة ${d.level}%` : 'مغلقة')}
                  {(d.kind === 'tv' || d.kind === 'plug') && `قدرة ${d.watts} واط`}
                </small>
              </span>
              <Switch on={d.on} label={d.name} onToggle={() => patch(d.id, { on: !d.on })} />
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
      <button
        type="button"
        className={`${s.btn} ${x.wide}`}
        disabled={!anyOn}
        onClick={() => own.forEach((d) => d.kind !== 'curtain' && patch(d.id, { on: false }))}
      >
        {anyOn ? 'إطفاء كل أجهزة الغرفة' : 'كل أجهزة الغرفة متوقفة'}
      </button>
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
        <p>اسحب المقبض أو استخدم الأسهم لضبط كل المكيفات.</p>
      </header>
      <Dial value={setpoint} onChange={setSetpoint} />
      <div className={x.stepper}>
        <button type="button" onClick={() => setSetpoint(clampTemp(setpoint - 1))} disabled={setpoint <= DIAL_MIN} aria-label="خفض درجة">
          <Icon name="minus" />
        </button>
        <Link to={nav.href('energy')} go={() => nav.go('energy')} className={x.billPill}>
          الفاتورة المتوقعة <b>{sar(bill)}</b>
        </Link>
        <button type="button" onClick={() => setSetpoint(clampTemp(setpoint + 1))} disabled={setpoint >= DIAL_MAX} aria-label="رفع درجة">
          <Icon name="plus" />
        </button>
      </div>
      <h2 className={x.title}>المكيفات</h2>
      <ul className={x.list}>
        {acs.map((d) => {
          const room = ROOMS.find((r) => r.id === d.room)!;
          return (
            <li key={d.id} className={x.device}>
              <div className={x.deviceHead}>
                <span className={s.grow}>
                  <strong>{room.name}</strong>
                  <small>
                    الحرارة الحالية <span className={s.num}>{room.temp}°</span>
                    {d.on ? (room.temp > setpoint ? '، يبرّد' : '، وصل للدرجة') : ''}
                  </small>
                </span>
                <Switch on={d.on} label={d.name} onToggle={() => patch(d.id, { on: !d.on })} />
              </div>
            </li>
          );
        })}
      </ul>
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
  nav: Nav;
}

function ScenesPage({ devices, scenes, running, lastRun, onRun, onNew, onDelete, nav }: ScenesProps) {
  const prayer = nextPrayer();
  const custom = scenes.some((c) => c.custom);
  return (
    <>
      <header className={x.head}>
        <h1>المشاهد</h1>
        <p>ضغطة واحدة تغيّر عدة غرف معًا. المشاهد المرتبطة بالصلاة تعرض موعدها، وتشغيلها هنا يدوي.</p>
      </header>
      <House devices={devices} />
      <ul className={x.list}>
        {scenes.map((c) => {
          const count = Object.keys(c.actions).length;
          return (
            <li key={c.id} className={`${x.scene} ${c.trigger === prayer ? x.sceneNext : ''}`}>
              <span className={x.chip}>
                <Icon name={c.trigger === 'fajr' ? 'sun' : c.trigger === 'manual' ? 'zap' : 'moon'} size={20} />
              </span>
              <span className={s.grow}>
                <strong>{c.name}</strong>
                <small>
                  {c.trigger === 'manual' ? 'تشغيل يدوي' : `عند أذان ${PRAYERS[c.trigger].name} ${timeLabel(PRAYERS[c.trigger].time)}`}
                  {c.trigger === prayer ? '، التالي' : ''}
                </small>
                <small>
                  {count ? `أجهزة: ${count}` : 'دون تغيير الأجهزة'}
                  {c.setpoint ? `، تكييف ${c.setpoint}°` : ''}
                  {c.lock ? '، قفل الأبواب' : ''}
                </small>
              </span>
              {c.custom && (
                <button type="button" className={x.iconBtn} onClick={() => onDelete(c)} aria-label={`حذف مشهد ${c.name}`}>
                  <Icon name="trash" />
                </button>
              )}
              <button type="button" className={x.run} onClick={() => onRun(c)} disabled={running !== null} aria-label={`تشغيل مشهد ${c.name}`}>
                {running === c.id ? <span className={x.spinner} /> : <Icon name={lastRun === c.id ? 'check' : 'play'} />}
              </button>
            </li>
          );
        })}
      </ul>
      {!custom && <p className={x.hint}>لم تنشئ مشهدًا خاصًا بعد. جرّب مشهدًا لوقت القهوة أو للمذاكرة.</p>}
      <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={onNew}>
        <Icon name="plus" />
        مشهد جديد
      </button>
      {lastRun && (
        <Link to={nav.href('security')} go={() => nav.go('security')} className={x.textLink}>
          عرض سجل البيت
          <Icon name="chevL" size={16} />
        </Link>
      )}
    </>
  );
}

function SceneForm({ devices, onSave }: { devices: Device[]; onSave: (scene: Scene) => void }) {
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<Scene['trigger']>('manual');
  const [lights, setLights] = useState<Record<string, 'keep' | 'on' | 'off'>>({});
  const [temp, setTemp] = useState('');
  const [lock, setLock] = useState(false);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const chosen = Object.entries(lights).filter(([, v]) => v !== 'keep');
  const nameError = !name.trim() ? 'اكتب اسمًا للمشهد' : '';
  const actionError = !chosen.length && !temp && !lock ? 'اختر تغييرًا واحدًا على الأقل' : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || actionError) return;
    run(() =>
      onSave({
        id: uid(),
        name: name.trim(),
        trigger,
        actions: Object.fromEntries(chosen.map(([id, v]) => [id, { on: v === 'on' }])),
        setpoint: temp ? Number(temp) : undefined,
        lock,
        custom: true,
      }),
    );
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>اسم المشهد</span>
        <input className={s.input} value={name} maxLength={30} aria-invalid={tried && !!nameError} onChange={(e) => setName(e.target.value)} />
        {tried && nameError && <em className={x.error}>{nameError}</em>}
      </label>
      <label className={s.field}>
        <span>الموعد</span>
        <select className={s.input} value={trigger} onChange={(e) => setTrigger(e.target.value as Scene['trigger'])}>
          <option value="manual">تشغيل يدوي</option>
          {PRAYER_IDS.map((p) => (
            <option key={p} value={p}>
              عند أذان {PRAYERS[p].name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className={x.fieldset}>
        <legend>الإنارة</legend>
        {devices
          .filter((d) => d.kind === 'light')
          .map((d) => (
            <label key={d.id} className={x.formRow}>
              <span>{d.name}</span>
              <select className={s.input} value={lights[d.id] ?? 'keep'} onChange={(e) => setLights({ ...lights, [d.id]: e.target.value as 'keep' | 'on' | 'off' })}>
                <option value="keep">بلا تغيير</option>
                <option value="on">تشغيل</option>
                <option value="off">إطفاء</option>
              </select>
            </label>
          ))}
      </fieldset>
      <label className={s.field}>
        <span>حرارة التكييف</span>
        <select className={s.input} value={temp} onChange={(e) => setTemp(e.target.value)}>
          <option value="">بلا تغيير</option>
          {[20, 22, 23, 24, 26, 28].map((t) => (
            <option key={t} value={t}>
              {t}°
            </option>
          ))}
        </select>
      </label>
      <label className={x.check}>
        <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
        أقفل جميع الأبواب
      </label>
      {tried && actionError && (
        <em className={x.error} role="alert">
          {actionError}
        </em>
      )}
      <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>
        {pending ? 'جارٍ الحفظ' : 'حفظ المشهد'}
      </button>
    </form>
  );
}

const WEEK = [52, 58, 49, 63, 67, 55];
const MONTHS = [1180, 1290, 1520, 1910, 2240];

function EnergyPage({ devices, setpoint, nav }: { devices: Device[]; setpoint: number; nav: Nav }) {
  const [range, setRange] = useState<'week' | 'month'>('week');
  const use = estimate(devices, setpoint);
  const today = todayIso();
  const points =
    range === 'week'
      ? [...WEEK, use.kwh / 30].map((v, i) => ({ v, label: gDate(addDays(today, i - 6), { weekday: 'narrow' }) }))
      : [...MONTHS, use.kwh].map((v, i) => ({ v, label: gDate(addDays(`${today.slice(0, 7)}-15`, (i - 5) * 30), { month: 'short' }) }));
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
        <p>تقدير مبني على الأجهزة المشغّلة الآن ودرجة التكييف.</p>
      </header>
      <div className={x.bill}>
        <small>فاتورة هذا الشهر المتوقعة، تشمل الضريبة 15%</small>
        <strong aria-live="polite">{sar(use.bill)}</strong>
        <span>
          <span className={s.num}>{fmt(use.kwh)}</span> ك.و.س بتعرفة تقديرية {sar(RATE, 2)}
        </span>
      </div>
      <p className={x.tip}>
        <Icon name="thermo" />
        {use.cooling && setpoint < DIAL_MAX
          ? `رفع التكييف من ${setpoint}° إلى ${setpoint + 1}° يوفّر ${sar(Math.abs(degree))} شهريًا.`
          : use.cooling
            ? 'التكييف على أعلى درجة موفّرة.'
            : 'لا يوجد مكيف يعمل الآن، فدرجة الحرارة لا تغيّر التقدير.'}
      </p>
      <Link to={nav.href('climate')} go={() => nav.go('climate')} className={x.textLink}>
        ضبط التكييف
        <Icon name="chevL" size={16} />
      </Link>
      <div className={x.sectionHead}>
        <h2 className={x.title}>الاستهلاك</h2>
        <div className={s.segmented}>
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
              <rect x={i * slot + slot * 0.2} y={144 - h} width={slot * 0.6} height={h} rx="6" fill={last ? 'var(--accent)' : 'var(--info)'} opacity={last ? 1 : 0.55} />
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
      <p className={x.hint}>العمود الأخير المضيء هو المتوقع الآن، والسابقة قيم تجريبية.</p>
      <h2 className={x.title}>أين تذهب الكهرباء</h2>
      <ul className={x.parts}>
        {parts.map((p) => (
          <li key={p.name}>
            <span>{p.name}</span>
            <b>{Math.round((p.v / use.kwh) * 100)}%</b>
            <i>
              <em style={{ transform: `scaleX(${p.v / use.kwh})` }} />
            </i>
          </li>
        ))}
      </ul>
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
        <p>{open.length ? `مفتوح الآن: ${open.map((d) => d.name).join('، ')}` : 'كل الأبواب مقفلة.'}</p>
      </header>
      <ul className={x.list}>
        {doors.map((d) => (
          <li key={d.id} className={`${x.door} ${d.locked ? '' : x.doorOpen}`}>
            <span className={x.chip}>
              <Icon name={d.locked ? 'lock' : 'door'} size={20} />
            </span>
            <span className={s.grow}>
              <strong>{d.name}</strong>
              <small>{d.locked ? 'مقفل' : 'غير مقفل'}</small>
            </span>
            <button type="button" className={`${d.locked ? s.btn : s.btnPrimary} ${x.tall}`} disabled={busy !== null} onClick={() => onDoor(d)}>
              {busy === d.id ? 'لحظة' : d.locked ? 'فتح القفل' : 'إقفال'}
              <span className={x.srOnly}> {d.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <h2 className={x.title}>سجل البيت</h2>
      <div className={s.segmented}>
        {filters.map((f) => (
          <button key={f.id} type="button" aria-pressed={kind === f.id} onClick={() => setKind(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <input className={`${s.input} ${x.search}`} type="search" value={query} placeholder="ابحث في السجل" aria-label="ابحث في السجل" onChange={(e) => setQuery(e.target.value)} />
      {shown.length ? (
        <ol className={x.log}>
          {shown.map((e) => (
            <li key={e.id}>
              <Icon name={e.kind === 'door' ? 'door' : 'sparkle'} size={16} />
              <span>
                {e.text}
                <small>
                  {e.date === todayIso() ? 'اليوم' : gDate(e.date)}، <span className={s.num}>{timeLabel(e.time)}</span>
                </small>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <Empty
          icon="search"
          title="لا توجد أحداث مطابقة"
          action={
            <button
              type="button"
              className={`${s.btn} ${x.tall}`}
              onClick={() => {
                setQuery('');
                setKind('all');
              }}
            >
              مسح البحث
            </button>
          }
        />
      )}
    </>
  );
}

/* ───────── التطبيق ───────── */
const TITLES: Record<Page, string> = { home: 'البيت', room: 'الغرفة', climate: 'التكييف', scenes: 'المشاهد', energy: 'الكهرباء', security: 'الأمان' };

export default function Bayti() {
  const { page, param, go, href } = useRoute<Page>('bayti', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [devices, setDevices] = usePersisted<Device[]>('bayti:devices', SEED_DEVICES);
  const [setpoint, setSetpoint] = usePersisted('bayti:setpoint', 22);
  const [scenes, setScenes] = usePersisted<Scene[]>('bayti:scenes', SEED_SCENES);
  const [doors, setDoors] = usePersisted<Door[]>('bayti:doors', SEED_DOORS);
  const [log, setLog] = usePersisted<LogEntry[]>('bayti:log', seedLog);
  const [running, setRunning] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<string | null>(null);
  const [busyDoor, setBusyDoor] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [unlocking, setUnlocking] = useState<Door | null>(null);
  const [deleting, setDeleting] = useState<Scene | null>(null);
  const [toast, notify] = useToast();
  const [, runScene] = usePending();
  const [, runDoor] = usePending();
  useTitle(`${page === 'room' ? (ROOMS.find((r) => r.id === param)?.name ?? TITLES.room) : TITLES[page]} — بيتي`);

  const record = (text: string, kind: LogEntry['kind']) =>
    setLog((list) => [{ id: uid(), text, kind, date: todayIso(), time: nowMinutes() }, ...list].slice(0, 40));

  const patch = (id: string, p: Patch) => {
    setDevices((list) => list.map((d) => (d.id === id ? { ...d, ...p } : d)));
    setLastRun(null);
  };

  const applyScene = (scene: Scene) => {
    if (running) return;
    setRunning(scene.id);
    runScene(() => {
      setDevices((list) => list.map((d) => ({ ...d, ...scene.actions[d.id] })));
      if (scene.setpoint) setSetpoint(scene.setpoint);
      if (scene.lock) setDoors((list) => list.map((d) => ({ ...d, locked: true })));
      record(`شُغّل مشهد ${scene.name}${scene.lock ? ' وأُقفلت الأبواب' : ''}`, 'scene');
      setRunning(null);
      setLastRun(scene.id);
      notify(`تم تشغيل مشهد ${scene.name}`);
    }, 800);
  };

  const setLock = (door: Door, locked: boolean) => {
    setBusyDoor(door.id);
    runDoor(() => {
      setDoors((list) => list.map((d) => (d.id === door.id ? { ...d, locked } : d)));
      record(`${locked ? 'أُقفل' : 'فُتح قفل'} ${door.name} من التطبيق`, 'door');
      setBusyDoor(null);
      notify(locked ? `تم إقفال ${door.name}` : `تم فتح قفل ${door.name}`);
    }, 600);
  };

  const lightsOn = devices.filter((d) => d.kind === 'light' && d.on).length;
  const openDoors = doors.filter((d) => !d.locked).length;
  const tabs: { id: TabId; label: string; icon: IconName; count?: number }[] = [
    { id: 'home', label: 'البيت', icon: 'home' },
    { id: 'climate', label: 'التكييف', icon: 'thermo' },
    { id: 'scenes', label: 'المشاهد', icon: 'sparkle' },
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
          <p>أنوار البيت وتكييفه وأبوابه في رسمة واحدة. أطفئ غرفة وشاهدها تنطفئ.</p>
          <dl>
            <div>
              <dt>أنوار مضاءة</dt>
              <dd>{lightsOn}</dd>
            </div>
            <div>
              <dt>أبواب غير مقفلة</dt>
              <dd>{openDoors}</dd>
            </div>
            <div>
              <dt>فاتورة متوقعة</dt>
              <dd>{sar(estimate(devices, setpoint).bill)}</dd>
            </div>
          </dl>
        </div>
      }
      tabs={<TabBar<TabId> items={tabs} current={page === 'room' ? 'home' : page} href={(id) => href(id)} go={(id) => go(id)} />}
      overlay={
        <>
          {creating && (
            <Sheet title="مشهد جديد" onClose={() => setCreating(false)}>
              <SceneForm
                devices={devices}
                onSave={(scene) => {
                  setScenes((list) => [...list, scene]);
                  setCreating(false);
                  notify(`حُفظ مشهد ${scene.name}`);
                }}
              />
            </Sheet>
          )}
          {unlocking && (
            <Dialog title={`فتح قفل ${unlocking.name}؟`} onClose={() => setUnlocking(null)}>
              <p>سيبقى الباب غير مقفل حتى تقفله.</p>
              <div className={s.row}>
                <button
                  type="button"
                  className={`${s.btnPrimary} ${x.tall}`}
                  onClick={() => {
                    setLock(unlocking, false);
                    setUnlocking(null);
                  }}
                >
                  فتح القفل
                </button>
                <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setUnlocking(null)}>
                  إلغاء
                </button>
              </div>
            </Dialog>
          )}
          {deleting && (
            <Dialog title={`حذف مشهد ${deleting.name}؟`} onClose={() => setDeleting(null)}>
              <p>لن تتغير أجهزة البيت، لكن المشهد سيُحذف نهائيًا.</p>
              <div className={s.row}>
                <button
                  type="button"
                  className={`${s.btnDanger} ${x.tall}`}
                  onClick={() => {
                    setScenes((list) => list.filter((c) => c.id !== deleting.id));
                    notify(`حُذف مشهد ${deleting.name}`);
                    setDeleting(null);
                  }}
                >
                  حذف
                </button>
                <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setDeleting(null)}>
                  إلغاء
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <main className={x.page}>
        {page === 'home' && (
          <HomePage devices={devices} doors={doors} nav={nav} leaving={running !== null} onAway={() => applyScene(scenes.find((c) => c.id === 'away') ?? SEED_SCENES[3])} />
        )}
        {page === 'room' && <RoomPage id={param} devices={devices} setpoint={setpoint} nav={nav} patch={patch} />}
        {page === 'climate' && <ClimatePage devices={devices} setpoint={setpoint} setSetpoint={setSetpoint} patch={patch} nav={nav} />}
        {page === 'scenes' && (
          <ScenesPage devices={devices} scenes={scenes} running={running} lastRun={lastRun} onRun={applyScene} onNew={() => setCreating(true)} onDelete={setDeleting} nav={nav} />
        )}
        {page === 'energy' && <EnergyPage devices={devices} setpoint={setpoint} nav={nav} />}
        {page === 'security' && <SecurityPage doors={doors} log={log} busy={busyDoor} onDoor={(d) => (d.locked ? setUnlocking(d) : setLock(d, true))} />}
      </main>
    </PhoneStage>
  );
}
