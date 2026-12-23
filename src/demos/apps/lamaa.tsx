import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import x from './lamaa.module.css';
import { Empty, PhoneStage, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'book', 'track', 'washes', 'plan'] as const;
type Page = (typeof PAGES)[number];

type CarType = 'sedan' | 'suv' | 'pickup';
type PackId = 'quick' | 'full' | 'shine';
type PlanId = 'calm' | 'weekly' | 'family';
type Status = 'active' | 'done' | 'cancelled';

const CARS: { id: CarType; name: string; hint: string; extra: number }[] = [
  { id: 'sedan', name: 'سيدان', hint: 'سيارة صالون', extra: 0 },
  { id: 'suv', name: 'دفع رباعي', hint: 'عائلية مرتفعة', extra: 15 },
  { id: 'pickup', name: 'بيك أب', hint: 'بحوض خلفي', extra: 20 },
];

const PACKS: { id: PackId; name: string; price: number; minutes: number; tier: number; includes: string }[] = [
  { id: 'quick', name: 'غسلة سريعة', price: 35, minutes: 25, tier: 1, includes: 'هيكل خارجي وجنوط وتجفيف' },
  { id: 'full', name: 'داخلي وخارجي', price: 60, minutes: 45, tier: 2, includes: 'الغسلة السريعة مع المقاعد والأرضيات والزجاج' },
  { id: 'shine', name: 'لمعة كاملة', price: 110, minutes: 90, tier: 3, includes: 'داخلي وخارجي مع تلميع الطلاء وحماية مؤقتة' },
];

const ADDONS = [
  { id: 'seats', name: 'تنظيف المقاعد بالبخار', price: 40, minutes: 25 },
  { id: 'engine', name: 'تنظيف غرفة المحرك', price: 30, minutes: 15 },
  { id: 'scent', name: 'تعطير المقصورة', price: 10, minutes: 5 },
  { id: 'glass', name: 'طارد المطر للزجاج', price: 25, minutes: 10 },
];

const PLANS: { id: PlanId; name: string; washes: number; price: number; tier: number; note: string }[] = [
  { id: 'calm', name: 'الهادئة', washes: 4, price: 119, tier: 1, note: 'غسلة سريعة كل أسبوع' },
  { id: 'weekly', name: 'الأسبوعية', washes: 4, price: 199, tier: 2, note: 'داخلي وخارجي كل أسبوع' },
  { id: 'family', name: 'العائلية', washes: 8, price: 359, tier: 2, note: 'لسيارتين في البيت نفسه' },
];

const PLACES = [
  { id: 'home', label: 'البيت', district: 'حي النرجس', detail: 'موقف الفيلا، البوابة الرمادية' },
  { id: 'work', label: 'العمل', district: 'حي العليا', detail: 'القبو الثاني، موقف 214' },
  { id: 'other', label: 'مكان آخر', district: '', detail: '' },
];
const DISTRICTS = ['حي النرجس', 'حي العليا', 'حي الياسمين', 'حي الملقا', 'حي الصحافة', 'حي الروضة'];
const SLOTS = [8 * 60, 10 * 60, 12 * 60, 14 * 60, 16 * 60, 18 * 60, 20 * 60, 22 * 60];
const VAT = 0.15;

/* simulation clock in seconds: each stage starts at `at` */
const STAGES = [
  { at: 0, name: 'تأكد الحجز', note: 'جهزنا لك مغسلاً متنقلاً' },
  { at: 4, name: 'في الطريق', note: 'العربة تتجه إلى موقعك' },
  { at: 24, name: 'وصل المغسل', note: 'يفحص السيارة قبل البدء' },
  { at: 28, name: 'الغسيل', note: 'تابع اللمعة وهي تظهر' },
  { at: 48, name: 'اكتملت', note: 'سيارتك جاهزة' },
];
const DONE_AT = 48;

interface Booking {
  id: string;
  car: CarType;
  pack: PackId;
  addons: string[];
  district: string;
  detail: string;
  date: string;
  slot: number;
  total: number;
  usedBalance: boolean;
  status: Status;
  tick: number;
  paused: boolean;
  rating: number;
}

interface Sub {
  plan: PlanId | null;
  balance: number;
  renews: string;
}

interface Draft {
  car: CarType;
  pack: PackId;
  addons: string[];
  place: string;
  district: string;
  detail: string;
  day: number;
  slot: number | null;
  phone: string;
  useBalance: boolean;
}

const seedBookings = (): Booking[] => {
  const base = { tick: DONE_AT, paused: false };
  return [
    { ...base, id: 'lm-2048', car: 'sedan', pack: 'full', addons: ['scent'], district: 'حي النرجس', detail: 'موقف الفيلا، البوابة الرمادية', date: addDays(todayIso(), -6), slot: 16 * 60, total: 12, usedBalance: true, status: 'done', rating: 5 },
    { ...base, id: 'lm-2031', car: 'suv', pack: 'shine', addons: ['seats'], district: 'حي الملقا', detail: 'أمام المسجد، سيارة بيضاء', date: addDays(todayIso(), -19), slot: 10 * 60, total: 190, usedBalance: false, status: 'done', rating: 0 },
    { ...base, id: 'lm-2017', car: 'sedan', pack: 'quick', addons: [], district: 'حي العليا', detail: 'القبو الثاني، موقف 214', date: addDays(todayIso(), -27), slot: 12 * 60, total: 40, usedBalance: false, status: 'cancelled', rating: 0 },
  ];
};
const seedSub = (): Sub => ({ plan: 'weekly', balance: 3, renews: addDays(todayIso(), 21) });

const packOf = (id: PackId) => PACKS.find((p) => p.id === id) ?? PACKS[0];
const carOf = (id: CarType) => CARS.find((c) => c.id === id) ?? CARS[0];
const stageOf = (tick: number) => STAGES.reduce((i, st, n) => (tick >= st.at ? n : i), 0);
const washes = (n: number) => (n === 0 ? 'لا غسلات' : arCount(n, 'غسلة واحدة', 'غسلتان', 'غسلات', 'غسلة'));

function priceOf(d: Draft, sub: Sub) {
  const pack = packOf(d.pack);
  const plan = PLANS.find((p) => p.id === sub.plan);
  const canUse = !!plan && sub.balance > 0 && plan.tier >= pack.tier;
  const covered = canUse && d.useBalance;
  const base = covered ? 0 : pack.price;
  const size = carOf(d.car).extra;
  const chosen = ADDONS.filter((a) => d.addons.includes(a.id));
  const extras = chosen.reduce((n, a) => n + a.price, 0);
  const net = base + size + extras;
  const vat = net * VAT;
  const minutes = pack.minutes + chosen.reduce((n, a) => n + a.minutes, 0);
  return { canUse, covered, base, size, chosen, vat, total: net + vat, minutes };
}

/** deterministic "already taken" slots, so the list differs by day without randomness */
function slotState(day: number, slot: number): 'open' | 'taken' | 'past' {
  const now = new Date();
  if (day === 0 && slot < now.getHours() * 60 + now.getMinutes() + 60) return 'past';
  return (slot / 120 + day * 3) % 5 === 0 ? 'taken' : 'open';
}

/* ───────── car art ───────── */
const BODY: Record<CarType, { body: string; glass: string[] }> = {
  sedan: {
    body: 'M24 138 L24 112 Q28 96 58 92 L104 86 Q132 56 168 54 L218 54 Q246 58 272 88 L318 96 Q338 101 338 120 L338 138 Z',
    glass: ['M118 86 Q140 64 168 63 L184 63 L184 86 Z', 'M194 63 L217 63 Q238 66 256 86 L194 86 Z'],
  },
  suv: {
    body: 'M24 138 L24 108 Q28 92 58 88 L92 84 Q108 46 140 42 L280 42 Q304 44 312 70 L332 92 Q338 100 338 116 L338 138 Z',
    glass: ['M106 82 Q118 53 142 52 L174 52 L174 82 Z', 'M184 52 L232 52 L232 82 L184 82 Z', 'M242 52 L278 52 Q294 54 300 82 L242 82 Z'],
  },
  pickup: {
    body: 'M24 138 L24 110 Q28 94 56 90 L94 86 Q108 50 136 46 L204 46 Q214 48 214 60 L214 90 L334 90 Q340 92 340 100 L340 138 Z',
    glass: ['M108 84 Q118 56 138 55 L156 55 L156 84 Z', 'M166 55 L202 55 L204 84 L166 84 Z'],
  },
};

const SPLATS = [
  [52, 122, 17, 9], [96, 108, 9, 6], [148, 126, 26, 10], [203, 112, 11, 8], [236, 130, 24, 9], [305, 114, 15, 10],
  [128, 98, 5, 4], [262, 100, 7, 5], [176, 74, 8, 5], [320, 132, 12, 7], [70, 100, 5, 3], [222, 72, 5, 4],
];

function Wheel({ cx, dirty }: { cx: number; dirty: boolean }) {
  return (
    <g>
      <circle cx={cx} cy={138} r={31} fill={dirty ? '#d9d2c3' : '#b3e5fc'} />
      <circle cx={cx} cy={138} r={26} fill={dirty ? '#4a443b' : '#0b2b40'} />
      <circle cx={cx} cy={138} r={13} fill={dirty ? '#968a76' : '#eef9ff'} />
      {[0, 60, 120].map((a) => (
        <rect key={a} x={cx - 1.5} y={126} width={3} height={24} rx={1.5} fill={dirty ? '#6d6455' : '#0288d1'} transform={`rotate(${a} ${cx} 138)`} />
      ))}
    </g>
  );
}

function CarArt({ type, dirty }: { type: CarType; dirty: boolean }) {
  const shape = BODY[type];
  return (
    <svg viewBox="0 0 360 190" className={x.carArt} aria-hidden="true" focusable="false">
      <rect width="360" height="190" fill={dirty ? '#d9d2c3' : '#b3e5fc'} />
      {[60, 120, 180, 240, 300].map((n) => (
        <path key={n} d={`M${n} 0 V150`} stroke={dirty ? '#cdc5b3' : '#c9edfd'} strokeWidth="2" />
      ))}
      <rect y="160" width="360" height="30" fill={dirty ? '#b9ae99' : '#7fd0f7'} />
      <ellipse cx="181" cy="167" rx="164" ry="7" fill={dirty ? '#9c907b' : '#3aaee6'} />
      <path d={shape.body} fill={dirty ? '#738587' : '#0288d1'} />
      {shape.glass.map((d) => (
        <path key={d} d={d} fill={dirty ? '#a49f8e' : '#e3f5fe'} />
      ))}
      <rect x="28" y="106" width="16" height="10" rx="4" fill={dirty ? '#b7ad8c' : '#fff3b0'} />
      <rect x="322" y="106" width="14" height="10" rx="3" fill={dirty ? '#8a6e66' : '#ff6f61'} />
      <path d="M126 122 H236" stroke={dirty ? '#627174' : '#01679f'} strokeWidth="3" strokeLinecap="round" />
      <Wheel cx={90} dirty={dirty} />
      <Wheel cx={272} dirty={dirty} />
      {dirty ? (
        <g fill="#8b7350">
          {SPLATS.map(([cx, cy, rx, ry]) => (
            <g key={`${cx}-${cy}`}>
              <ellipse cx={cx} cy={cy} rx={rx} ry={ry} opacity="0.85" />
              <circle cx={cx + rx} cy={cy - ry} r="2.5" />
              <circle cx={cx - rx - 3} cy={cy + 2} r="1.8" />
            </g>
          ))}
        </g>
      ) : (
        <g fill="#ffffff">
          <path d="M40 104 Q90 94 150 96" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.7" />
          <path d="M196 100 H300" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.55" />
          {[
            [66, 48, 1.4],
            [292, 34, 1],
            [332, 74, 0.7],
            [160, 24, 0.8],
          ].map(([sx, sy, k]) => (
            <path key={sx} d="M0 -12 Q2 -2 12 0 Q2 2 0 12 Q-2 2 -12 0 Q-2 -2 0 -12Z" transform={`translate(${sx} ${sy}) scale(${k})`} />
          ))}
        </g>
      )}
    </svg>
  );
}

/** Signature: drag the squeegee to compare the same car before and after washing. */
function Compare({ type }: { type: CarType }) {
  const [pos, setPos] = useState(52);
  const stage = useRef<HTMLDivElement>(null);
  const move = (e: ReactPointerEvent) => {
    const box = stage.current?.getBoundingClientRect();
    if (!box) return;
    setPos(Math.round(Math.max(0, Math.min(100, ((e.clientX - box.left) / box.width) * 100))));
  };
  return (
    <figure className={x.compare}>
      <div
        ref={stage}
        className={x.stage}
        role="img"
        aria-label={`مقارنة ${carOf(type).name} قبل الغسيل وبعده، الجزء النظيف ${pos} بالمئة`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e)}
      >
        <CarArt type={type} dirty={false} />
        <div className={x.dirtyLayer} style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
          <CarArt type={type} dirty />
        </div>
        <span className={x.after}>بعد</span>
        <span className={x.before}>قبل</span>
        <span className={x.handle} style={{ left: `${pos}%` }} aria-hidden="true">
          <b>
            <Icon name="swap" size={20} />
          </b>
        </span>
      </div>
      <figcaption className={x.compareCtl}>
        <button type="button" onClick={() => setPos(0)} aria-pressed={pos === 0}>
          كما وصلت
        </button>
        <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="مقدار ما يظهر بعد الغسيل" />
        <button type="button" onClick={() => setPos(100)} aria-pressed={pos === 100}>
          بعد اللمعة
        </button>
      </figcaption>
    </figure>
  );
}

function Drops({ balance, of }: { balance: number; of: number }) {
  return (
    <div className={x.drops} role="img" aria-label={balance > of ? `المتبقي ${washes(balance)}` : `المتبقي ${balance} من ${of} غسلات`}>
      {Array.from({ length: Math.max(of, balance) }, (_, i) => (
        <svg key={i} viewBox="0 0 24 30" className={i < balance ? x.dropFull : x.dropEmpty}>
          <path d="M12 2 C17 10 22 14 22 19.5 A10 9.5 0 0 1 2 19.5 C2 14 7 10 12 2Z" />
          {i < balance ? <path d="M7 19 Q7 23 11 24.5" className={x.dropShine} /> : <path d="M7 20 H17" className={x.dropDash} />}
        </svg>
      ))}
    </div>
  );
}

function CarPicker({ value, onChange }: { value: CarType; onChange: (c: CarType) => void }) {
  return (
    <div className={x.cars} role="group" aria-label="نوع السيارة">
      {CARS.map((c) => (
        <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(c.id)}>
          <svg viewBox="0 36 360 140" aria-hidden="true">
            <path d={BODY[c.id].body} />
            <circle cx="90" cy="138" r="28" />
            <circle cx="272" cy="138" r="28" />
          </svg>
          <strong>{c.name}</strong>
          <small>{c.extra ? `+${c.extra} ر.س` : 'السعر الأساسي'}</small>
        </button>
      ))}
    </div>
  );
}

/* van route on the schematic map */
const ROUTE: [number, number][] = [[320, 36], [236, 36], [236, 96], [128, 96], [128, 140], [46, 140]];

function along(t: number): [number, number] {
  const legs = ROUTE.slice(1).map((p, i) => Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]));
  let left = legs.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, t));
  for (let i = 0; i < legs.length; i++) {
    if (left <= legs[i]) {
      const k = left / legs[i];
      return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * k, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * k];
    }
    left -= legs[i];
  }
  return ROUTE[ROUTE.length - 1];
}

function RouteMap({ tick, district }: { tick: number; district: string }) {
  const t = (tick - STAGES[1].at) / (STAGES[2].at - STAGES[1].at);
  const [vx, vy] = along(t);
  const path = ROUTE.map((p) => p.join(',')).join(' ');
  return (
    <svg viewBox="0 0 360 180" className={x.map} role="img" aria-label={`خريطة توضيحية لمسار العربة إلى ${district}`}>
      <rect width="360" height="180" fill="#e3f4fd" />
      {[[20, 14, 90, 60], [140, 14, 70, 56], [262, 62, 80, 62], [150, 118, 96, 46], [18, 96, 74, 26], [266, 138, 76, 30]].map(([bx, by, w, h]) => (
        <rect key={`${bx}-${by}`} x={bx} y={by} width={w} height={h} rx="10" fill="#cde9f8" />
      ))}
      <polyline points={path} fill="none" stroke="#ffffff" strokeWidth="16" strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={path} fill="none" stroke="#0288d1" strokeWidth="3" strokeDasharray="7 8" strokeLinecap="round" />
      <g transform="translate(46 140)">
        <path d="M0 0 C-12 -16 -12 -30 0 -30 C12 -30 12 -16 0 0Z" fill="#06324f" />
        <circle cy="-20" r="4" fill="#ffffff" />
      </g>
      <g className={x.van} style={{ transform: `translate(${vx}px, ${vy}px)` }}>
        <circle r="17" fill="#0277bd" stroke="#ffffff" strokeWidth="3" />
        <path d="M-9 4 V-6 H3 V-2 H7 L10 2 V4 Z" fill="#ffffff" />
        <circle cx="-5" cy="5" r="2.6" fill="#06324f" />
        <circle cx="5" cy="5" r="2.6" fill="#06324f" />
      </g>
    </svg>
  );
}

const STATUS_LABEL: Record<Status, string> = { active: 'جارية', done: 'مكتملة', cancelled: 'ملغاة' };
const TITLES: Record<Page, string> = { home: 'الرئيسية', book: 'حجز غسلة', track: 'تتبع المغسل', washes: 'غسلاتي', plan: 'الاشتراك' };
const newDraft = (): Draft => ({ car: 'sedan', pack: 'full', addons: [], place: 'home', district: PLACES[0].district, detail: PLACES[0].detail, day: 1, slot: null, phone: '', useBalance: true });

export default function Lamaa() {
  const { page, param, go, href } = useRoute<Page>('lamaa', PAGES, 'home');
  const [bookings, setBookings] = usePersisted<Booking[]>('lamaa:bookings', seedBookings);
  const [sub, setSub] = usePersisted<Sub>('lamaa:sub', seedSub);
  const [draft, setDraft] = usePersisted<Draft>('lamaa:draft', newDraft);
  const [errors, setErrors] = useState<{ district?: string; detail?: string; slot?: string; phone?: string }>({});
  const [filter, setFilter] = useState<'all' | 'done' | 'cancelled'>('all');
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'cancel'; id: string } | { kind: 'stop' } | { kind: 'plan'; id: PlanId } | null>(null);
  const [toast, notify] = useToast();
  const [pending, run] = usePending();

  const active = bookings.find((b) => b.status === 'active');
  const detail = page === 'washes' && param ? bookings.find((b) => b.id === param) : undefined;
  const plan = PLANS.find((p) => p.id === sub.plan);
  const price = priceOf(draft, sub);
  useTitle(`${detail ? `الغسلة ${detail.id}` : TITLES[page]} — لمعة`);

  const running = !!active && !active.paused;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setBookings((list) =>
        list.map((b) => {
          if (b.status !== 'active') return b;
          const tick = b.tick + 1;
          return { ...b, tick, status: tick >= DONE_AT ? 'done' : 'active' };
        }),
      );
    }, 1000);
    return () => clearInterval(t);
  }, [running, setBookings]);

  const patch = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }));
    setErrors({});
  };
  const patchBooking = (id: string, p: Partial<Booking>) => setBookings((list) => list.map((b) => (b.id === id ? { ...b, ...p } : b)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!draft.district) next.district = 'اختر الحي';
    if (draft.detail.trim().length < 6) next.detail = 'صف مكان السيارة بست أحرف على الأقل';
    if (draft.slot === null || slotState(draft.day, draft.slot) !== 'open') next.slot = 'اختر موعداً متاحاً';
    if (!/^05\d{8}$/.test(draft.phone.trim())) next.phone = 'اكتب رقم جوال من 10 أرقام يبدأ بـ 05';
    setErrors(next);
    const slot = draft.slot;
    if (Object.keys(next).length || slot === null || active) return;
    run(() => {
      const booking: Booking = {
        id: `lm-${uid().slice(0, 5)}`,
        car: draft.car,
        pack: draft.pack,
        addons: draft.addons,
        district: draft.district,
        detail: draft.detail.trim(),
        date: addDays(todayIso(), draft.day),
        slot,
        total: price.total,
        usedBalance: price.covered,
        status: 'active',
        tick: 0,
        paused: false,
        rating: 0,
      };
      setBookings((list) => [booking, ...list]);
      if (price.covered) setSub((v) => ({ ...v, balance: Math.max(0, v.balance - 1) }));
      patch({ slot: null, addons: [] });
      notify('تأكد حجزك');
      go('track');
    }, 900);
  };

  const rebook = (b: Booking) => {
    patch({ car: b.car, pack: b.pack, addons: b.addons, place: 'other', district: b.district, detail: b.detail, slot: null });
    go('book');
  };

  const confirmAction = () => {
    if (!confirm) return;
    if (confirm.kind === 'cancel') {
      const b = bookings.find((i) => i.id === confirm.id);
      if (b?.status === 'active' && b.tick < STAGES[3].at) {
        patchBooking(b.id, { status: 'cancelled' });
        if (b.usedBalance) setSub((v) => ({ ...v, balance: v.balance + 1 }));
        notify(b.usedBalance ? 'ألغي الحجز وعادت الغسلة إلى رصيدك' : 'ألغي الحجز');
      } else {
        notify('بدأ الغسيل ولم يعد الإلغاء ممكناً', 'err');
      }
    } else if (confirm.kind === 'stop') {
      setSub({ plan: null, balance: 0, renews: '' });
      notify('أوقفنا الاشتراك');
    } else {
      const chosen = PLANS.find((p) => p.id === confirm.id);
      if (chosen) {
        setSub((v) => ({ plan: chosen.id, balance: v.balance + chosen.washes, renews: addDays(todayIso(), 30) }));
        notify(`اشتركت في الباقة ${chosen.name}`);
      }
    }
    setConfirm(null);
  };

  const rate = (b: Booking) => (
    <div className={x.rating} role="group" aria-label="تقييم الغسلة">
      <span>{b.rating ? `قيّمت هذه الغسلة ${b.rating} من 5` : 'كيف كانت اللمعة؟'}</span>
      <div>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={n <= b.rating ? x.starOn : ''}
            aria-pressed={b.rating === n}
            aria-label={`${n} من 5`}
            onClick={() => {
              patchBooking(b.id, { rating: n });
              notify('شكراً، حفظنا تقييمك');
            }}
          >
            <Icon name="star" size={22} />
          </button>
        ))}
      </div>
    </div>
  );

  const homePage = (
    <>
      <header className={x.hero}>
        <div className={x.brandRow}>
          <span className={x.brand}>لمعة</span>
          <span className={x.where}>
            <Icon name="pin" size={16} />
            {PLACES[0].district}، الرياض
          </span>
        </div>
        <h1>اسحب وشاهد الفرق</h1>
        <p>نغسل سيارتك وهي في موقفها.</p>
      </header>
      <div className={x.body}>
        <Compare type={draft.car} />
        <CarPicker value={draft.car} onChange={(car) => patch({ car })} />
        {active ? (
          <Link to={href('track')} go={() => go('track')} className={x.live}>
            <Icon name="truck" />
            <span>
              <strong>{STAGES[stageOf(active.tick)].name}</strong>
              <small>{active.paused ? 'المحاكاة متوقفة مؤقتاً' : STAGES[stageOf(active.tick)].note}</small>
            </span>
            <Icon name="chevL" />
          </Link>
        ) : (
          <Link to={href('book')} go={() => go('book')} className={`${s.btn} ${s.btnPrimary} ${x.wide}`}>
            احجز غسلة
          </Link>
        )}
        <section className={x.balance} aria-labelledby="lm-balance">
          <h2 id="lm-balance">{plan ? `رصيدك ${washes(sub.balance)}` : 'لا يوجد اشتراك'}</h2>
          {plan && <Drops balance={sub.balance} of={plan.washes} />}
          <Link to={href('plan')} go={() => go('plan')} className={x.textLink}>
            {plan ? `الباقة ${plan.name}` : 'تعرف على الباقات'}
          </Link>
        </section>
        <section>
          <h2>الباقات لسيارتك</h2>
          <ul className={x.priceList}>
            {PACKS.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    patch({ pack: p.id });
                    go('book');
                  }}
                >
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p.includes}</small>
                  </span>
                  <b>{sar(p.price + carOf(draft.car).extra)}</b>
                </button>
              </li>
            ))}
          </ul>
          <p className={x.fine}>الأسعار قبل ضريبة القيمة المضافة 15%.</p>
        </section>
      </div>
    </>
  );

  const bookPage = (
    <div className={x.body}>
      <h1>حجز غسلة</h1>
      {active && (
        <p className={x.notice}>
          لديك حجز جارٍ. يمكنك تجهيز الطلب الآن وتأكيده بعد اكتماله.{' '}
          <Link to={href('track')} go={() => go('track')} className={x.textLink}>
            تابع الحجز
          </Link>
        </p>
      )}
      <form className={x.form} onSubmit={submit} noValidate>
        <fieldset>
          <legend>السيارة</legend>
          <CarPicker value={draft.car} onChange={(car) => patch({ car })} />
        </fieldset>

        <fieldset>
          <legend>الباقة</legend>
          {PACKS.map((p) => (
            <label key={p.id} className={`${x.choice} ${draft.pack === p.id ? x.chosen : ''}`}>
              <input type="radio" name="pack" checked={draft.pack === p.id} onChange={() => patch({ pack: p.id })} />
              <span>
                <strong>{p.name}</strong>
                <small>
                  {p.includes}، نحو {p.minutes} دقيقة
                </small>
              </span>
              <b>{sar(p.price)}</b>
            </label>
          ))}
        </fieldset>

        <fieldset>
          <legend>إضافات</legend>
          {ADDONS.map((a) => {
            const on = draft.addons.includes(a.id);
            return (
              <label key={a.id} className={`${x.choice} ${on ? x.chosen : ''}`}>
                <input type="checkbox" checked={on} onChange={() => patch({ addons: on ? draft.addons.filter((i) => i !== a.id) : [...draft.addons, a.id] })} />
                <span>
                  <strong>{a.name}</strong>
                  <small>تضيف {a.minutes} دقيقة</small>
                </span>
                <b>{sar(a.price)}</b>
              </label>
            );
          })}
        </fieldset>

        <fieldset>
          <legend>الموقع</legend>
          <div className={x.chips}>
            {PLACES.map((p) => (
              <button key={p.id} type="button" aria-pressed={draft.place === p.id} onClick={() => patch({ place: p.id, district: p.district, detail: p.detail })}>
                <Icon name="pin" size={16} />
                {p.label}
              </button>
            ))}
          </div>
          <label className={s.field}>
            الحي
            <select className={s.input} value={draft.district} onChange={(e) => patch({ district: e.target.value })} aria-invalid={!!errors.district}>
              <option value="">اختر الحي</option>
              {DISTRICTS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            {errors.district && <span className={x.error}>{errors.district}</span>}
          </label>
          <label className={s.field}>
            أين تقف السيارة
            <input className={s.input} value={draft.detail} onChange={(e) => patch({ detail: e.target.value })} aria-invalid={!!errors.detail} placeholder="رقم الموقف أو علامة قريبة" />
            {errors.detail && <span className={x.error}>{errors.detail}</span>}
          </label>
        </fieldset>

        <fieldset>
          <legend>الموعد</legend>
          <div className={x.days}>
            {[0, 1, 2, 3, 4].map((day) => (
              <button key={day} type="button" aria-pressed={draft.day === day} onClick={() => patch({ day, slot: null })}>
                <small>{day === 0 ? 'اليوم' : day === 1 ? 'غداً' : gDate(addDays(todayIso(), day), { weekday: 'long' })}</small>
                <strong>{gDate(addDays(todayIso(), day), { day: 'numeric', month: 'short' })}</strong>
              </button>
            ))}
          </div>
          {SLOTS.every((t) => slotState(draft.day, t) !== 'open') ? (
            <p className={x.notice}>انتهت مواعيد اليوم، اختر يوماً آخر.</p>
          ) : (
            <div className={x.slots}>
              {SLOTS.map((t) => {
                const state = slotState(draft.day, t);
                return (
                  <button key={t} type="button" disabled={state !== 'open'} aria-pressed={draft.slot === t && state === 'open'} onClick={() => patch({ slot: t })}>
                    {timeLabel(t)}
                    {state !== 'open' && <small>{state === 'taken' ? 'محجوز' : 'مضى'}</small>}
                  </button>
                );
              })}
            </div>
          )}
          {errors.slot && <span className={x.error}>{errors.slot}</span>}
        </fieldset>

        <label className={s.field}>
          رقم الجوال
          <input className={`${s.input} ${x.phone}`} inputMode="tel" autoComplete="off" maxLength={10} value={draft.phone} onChange={(e) => patch({ phone: e.target.value })} aria-invalid={!!errors.phone} placeholder="05xxxxxxxx" />
          {errors.phone && <span className={x.error}>{errors.phone}</span>}
        </label>

        <section className={x.receipt} aria-label="ملخص السعر">
          {price.canUse && (
            <label className={x.useBalance}>
              <input type="checkbox" checked={draft.useBalance} onChange={(e) => patch({ useBalance: e.target.checked })} />
              استخدم غسلة من رصيدي ({washes(sub.balance)})
            </label>
          )}
          <dl>
            <div>
              <dt>{packOf(draft.pack).name}</dt>
              <dd>{price.covered ? 'من الرصيد' : sar(price.base)}</dd>
            </div>
            {price.size > 0 && (
              <div>
                <dt>فرق حجم {carOf(draft.car).name}</dt>
                <dd>{sar(price.size)}</dd>
              </div>
            )}
            {price.chosen.map((a) => (
              <div key={a.id}>
                <dt>{a.name}</dt>
                <dd>{sar(a.price)}</dd>
              </div>
            ))}
            <div>
              <dt>ضريبة القيمة المضافة 15%</dt>
              <dd>{sar(price.vat, 2)}</dd>
            </div>
            <div className={x.total}>
              <dt>الإجمالي، نحو {price.minutes} دقيقة</dt>
              <dd>{sar(price.total, 2)}</dd>
            </div>
          </dl>
          <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending || !!active}>
            {pending ? 'نؤكد الحجز…' : 'أكد الحجز'}
          </button>
        </section>
      </form>
    </div>
  );

  const shown = active ?? (bookings[0]?.status === 'done' ? bookings[0] : undefined);
  const stage = shown ? stageOf(shown.tick) : 0;
  const washPct = shown ? Math.round(Math.max(0, Math.min(1, (shown.tick - STAGES[3].at) / (DONE_AT - STAGES[3].at))) * 100) : 0;
  const trackPage = (
    <div className={x.body}>
      <h1>تتبع المغسل</h1>
      {!shown ? (
        <Empty
          icon="truck"
          title="لا يوجد حجز للتتبع"
          hint="احجز غسلة وستظهر مراحلها هنا."
          action={
            <Link to={href('book')} go={() => go('book')} className={`${s.btn} ${s.btnPrimary}`}>
              احجز غسلة
            </Link>
          }
        />
      ) : (
        <>
          {stage === 3 ? (
            <div className={x.washing}>
              <CarArt type={shown.car} dirty={false} />
              <div className={x.dirtyLayer} style={{ clipPath: `inset(0 0 0 ${washPct}%)` }}>
                <CarArt type={shown.car} dirty />
              </div>
              <span className={x.pct}>{washPct}%</span>
            </div>
          ) : stage === 4 ? (
            <div className={x.washing}>
              <CarArt type={shown.car} dirty={false} />
            </div>
          ) : (
            <RouteMap tick={shown.tick} district={shown.district} />
          )}
          <p className={x.headline} role="status">
            <strong>{STAGES[stage].name}</strong>
            <span>{STAGES[stage].note}</span>
          </p>
          <div className={x.washer}>
            <span aria-hidden="true">س</span>
            <p>
              <strong>سالم الدوسري</strong>
              <small>
                عربة 14، {shown.district}، {timeLabel(shown.slot)}
              </small>
            </p>
          </div>
          {shown.status === 'active' && (
            <>
              <div className={x.actions}>
                <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => patchBooking(shown.id, { paused: !shown.paused })}>
                  <Icon name={shown.paused ? 'play' : 'pause'} size={18} />
                  {shown.paused ? 'استئناف المحاكاة' : 'إيقاف مؤقت'}
                </button>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} disabled={stage >= 3} onClick={() => setConfirm({ kind: 'cancel', id: shown.id })}>
                  إلغاء الحجز
                </button>
              </div>
              <p className={x.fine}>{stage >= 3 ? 'لا يمكن الإلغاء بعد بدء الغسيل.' : 'المراحل هنا محاكاة مسرّعة.'}</p>
            </>
          )}
          <ol className={x.steps}>
            {STAGES.map((st, i) => (
              <li key={st.name} className={i < stage || stage === 4 ? x.past : i === stage ? x.now : ''} aria-current={i === stage ? 'step' : undefined}>
                <span aria-hidden="true">{i < stage || stage === 4 ? <Icon name="check" size={16} /> : i + 1}</span>
                <p>
                  <strong>{st.name}</strong>
                  <small>{i < stage || stage === 4 ? 'تمت' : i === stage ? 'الآن' : 'لاحقاً'}</small>
                </p>
              </li>
            ))}
          </ol>
          {shown.status === 'done' && (
            <>
              {rate(shown)}
              <Link to={href('washes', shown.id)} go={() => go('washes', shown.id)} className={`${s.btn} ${x.wide}`}>
                عرض الإيصال
              </Link>
            </>
          )}
        </>
      )}
    </div>
  );

  const q = query.trim();
  const list = bookings.filter((b) => (filter === 'all' || b.status === filter) && (!q || `${b.district} ${packOf(b.pack).name} ${b.id}`.includes(q)));
  const washesPage = param ? (
    <div className={x.body}>
      <Link to={href('washes')} go={() => go('washes')} className={x.back}>
        <Icon name="arrowR" size={18} />
        كل الغسلات
      </Link>
      {!detail ? (
        <>
          <h1>غسلة غير موجودة</h1>
          <Empty icon="search" title="لم نجد هذه الغسلة" hint="ربما أعيدت بيانات النموذج." />
        </>
      ) : (
        <>
          <h1>{packOf(detail.pack).name}</h1>
          <Compare type={detail.car} />
          <section className={x.receipt}>
            <dl>
              {[
                ['رقم الحجز', detail.id],
                ['الحالة', STATUS_LABEL[detail.status]],
                ['الموعد', `${gDate(detail.date)}، ${timeLabel(detail.slot)}`],
                ['السيارة', carOf(detail.car).name],
                ['الموقع', `${detail.district}، ${detail.detail}`],
                ['الإضافات', ADDONS.filter((a) => detail.addons.includes(a.id)).map((a) => a.name).join('، ') || 'دون إضافات'],
                ['من الرصيد', detail.usedBalance ? 'غسلة واحدة' : 'لا'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              <div className={x.total}>
                <dt>المبلغ شامل الضريبة</dt>
                <dd>{sar(detail.total, 2)}</dd>
              </div>
            </dl>
          </section>
          {detail.status === 'done' && rate(detail)}
          {detail.status === 'active' ? (
            <Link to={href('track')} go={() => go('track')} className={`${s.btn} ${s.btnPrimary} ${x.wide}`}>
              تتبع المغسل
            </Link>
          ) : (
            <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} onClick={() => rebook(detail)}>
              احجز مثلها
            </button>
          )}
        </>
      )}
    </div>
  ) : (
    <div className={x.body}>
      <h1>غسلاتي</h1>
      <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالحي أو الباقة أو الرقم" aria-label="بحث في الغسلات" />
      <div className={x.chips} role="group" aria-label="تصفية حسب الحالة">
        {(['all', 'done', 'cancelled'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'الكل' : STATUS_LABEL[f]}
          </button>
        ))}
      </div>
      {list.length ? (
        <ul className={x.history}>
          {list.map((b) => (
            <li key={b.id}>
              <Link to={href('washes', b.id)} go={() => go('washes', b.id)} className={x.ticket}>
                <span>
                  <strong>{packOf(b.pack).name}</strong>
                  <small>
                    {gDate(b.date)}، {b.district}
                  </small>
                </span>
                <span>
                  <b>{sar(b.total, 2)}</b>
                  <em className={x[b.status]}>{STATUS_LABEL[b.status]}</em>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : bookings.length ? (
        <Empty
          icon="search"
          title="لا نتائج مطابقة"
          action={
            <button
              type="button"
              className={s.btn}
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              امسح البحث
            </button>
          }
        />
      ) : (
        <Empty icon="receipt" title="لا غسلات بعد" hint="أول حجز لك سيظهر هنا." />
      )}
    </div>
  );

  const spent = bookings.filter((b) => b.usedBalance && b.status !== 'cancelled');
  const planPage = (
    <div className={x.body}>
      <h1>الاشتراك الشهري</h1>
      {plan ? (
        <section className={x.wallet}>
          <p>الباقة {plan.name}</p>
          <strong>{washes(sub.balance)} في رصيدك</strong>
          <Drops balance={sub.balance} of={plan.washes} />
          <small>تتجدد في {gDate(sub.renews)}</small>
          <button type="button" onClick={() => setConfirm({ kind: 'stop' })}>
            إيقاف الاشتراك
          </button>
        </section>
      ) : (
        <Empty icon="wallet" title="لا يوجد اشتراك" hint="اختر باقة ليصبح لديك رصيد غسلات." />
      )}
      <ul className={x.plans}>
        {PLANS.map((p) => (
          <li key={p.id} className={p.id === sub.plan ? x.chosen : ''}>
            <div>
              <h2>{p.name}</h2>
              <p>
                {washes(p.washes)} شهرياً، {p.note}
              </p>
            </div>
            <b>{sar(p.price)}</b>
            <button type="button" className={`${s.btn} ${p.id === sub.plan ? '' : s.btnPrimary}`} disabled={p.id === sub.plan} onClick={() => setConfirm({ kind: 'plan', id: p.id })}>
              {p.id === sub.plan ? 'باقتك الحالية' : 'اشترك'}
            </button>
          </li>
        ))}
      </ul>
      <section>
        <h2>استخدامات الرصيد</h2>
        {spent.length ? (
          <ul className={x.usage}>
            {spent.map((b) => (
              <li key={b.id}>
                <Link to={href('washes', b.id)} go={() => go('washes', b.id)}>
                  <span>{packOf(b.pack).name}</span>
                  <small>{gDate(b.date)}</small>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={x.fine}>لم تستخدم أي غسلة من رصيدك بعد.</p>
        )}
      </section>
    </div>
  );

  const views: Record<Page, typeof homePage> = { home: homePage, book: bookPage, track: trackPage, washes: washesPage, plan: planPage };
  const planTarget = confirm?.kind === 'plan' ? PLANS.find((p) => p.id === confirm.id) : undefined;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideBrand}>لمعة</p>
          <p>غسيل سيارات يأتي إلى موقفك: اختر السيارة والباقة والموعد، ثم تابع العربة حتى تلمع سيارتك.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'home', label: 'الرئيسية', icon: 'home' },
            { id: 'book', label: 'احجز', icon: 'calendar' },
            { id: 'track', label: 'التتبع', icon: 'truck', count: active ? 1 : 0 },
            { id: 'washes', label: 'غسلاتي', icon: 'receipt' },
            { id: 'plan', label: 'الاشتراك', icon: 'wallet' },
          ]}
        />
      }
      overlay={
        <>
          {confirm && (
            <Dialog
              title={confirm.kind === 'cancel' ? 'إلغاء الحجز؟' : confirm.kind === 'stop' ? 'إيقاف الاشتراك؟' : `الاشتراك في الباقة ${planTarget?.name ?? ''}`}
              onClose={() => setConfirm(null)}
            >
              <p>
                {confirm.kind === 'cancel'
                  ? 'سيتوقف المغسل عن التوجه إليك.'
                  : confirm.kind === 'stop'
                    ? `ستفقد ${washes(sub.balance)} متبقية في رصيدك.`
                    : `${sar(planTarget?.price ?? 0)} شهرياً قبل الضريبة. لا يحدث خصم حقيقي في هذا النموذج.`}
              </p>
              <div className={x.actions}>
                <button type="button" className={`${s.btn} ${confirm.kind === 'plan' ? s.btnPrimary : s.btnDanger}`} onClick={confirmAction}>
                  {confirm.kind === 'cancel' ? 'ألغ الحجز' : confirm.kind === 'stop' ? 'أوقف الاشتراك' : 'اشترك'}
                </button>
                <button type="button" className={s.btn} onClick={() => setConfirm(null)}>
                  تراجع
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {views[page]}
    </PhoneStage>
  );
}
