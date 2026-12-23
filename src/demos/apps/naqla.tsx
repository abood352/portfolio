import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './naqla.module.css';
import { Empty, PhoneStage, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['inventory', 'quote', 'schedule', 'moves', 'move'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── catalog ───────── */
type RoomId = 'living' | 'bed' | 'kitchen' | 'office' | 'other';

interface Thing {
  id: string;
  room: RoomId;
  name: string;
  /** cubic metres per piece */
  vol: number;
  /** needs a technician to take apart and rebuild */
  apart?: boolean;
}

const ROOMS: { id: RoomId; label: string }[] = [
  { id: 'living', label: 'المجلس' },
  { id: 'bed', label: 'النوم' },
  { id: 'kitchen', label: 'المطبخ' },
  { id: 'office', label: 'المكتب' },
  { id: 'other', label: 'متفرقات' },
];

const THINGS: Thing[] = [
  { id: 'sofa3', room: 'living', name: 'كنب ثلاثي', vol: 1.8 },
  { id: 'sofa1', room: 'living', name: 'كرسي كنب مفرد', vol: 0.8 },
  { id: 'majlis', room: 'living', name: 'جلسة أرضية', vol: 1.2 },
  { id: 'tv', room: 'living', name: 'شاشة تلفاز', vol: 0.3 },
  { id: 'tvunit', room: 'living', name: 'طاولة تلفاز', vol: 0.7, apart: true },
  { id: 'coffee', room: 'living', name: 'طاولة قهوة', vol: 0.4 },
  { id: 'carpet', room: 'living', name: 'سجادة ملفوفة', vol: 0.3 },
  { id: 'kingbed', room: 'bed', name: 'سرير مزدوج مع مرتبة', vol: 2.4, apart: true },
  { id: 'kidbed', room: 'bed', name: 'سرير مفرد', vol: 1.3, apart: true },
  { id: 'wardrobe', room: 'bed', name: 'دولاب ملابس', vol: 2.2, apart: true },
  { id: 'dresser', room: 'bed', name: 'تسريحة', vol: 0.8 },
  { id: 'night', room: 'bed', name: 'كومدينة', vol: 0.2 },
  { id: 'fridge', room: 'kitchen', name: 'ثلاجة', vol: 1.3 },
  { id: 'oven', room: 'kitchen', name: 'فرن وموقد', vol: 0.7 },
  { id: 'washer', room: 'kitchen', name: 'غسالة', vol: 0.6 },
  { id: 'dining', room: 'kitchen', name: 'طاولة طعام', vol: 1.1, apart: true },
  { id: 'chair', room: 'kitchen', name: 'كرسي طعام', vol: 0.25 },
  { id: 'desk', room: 'office', name: 'مكتب', vol: 0.9, apart: true },
  { id: 'ochair', room: 'office', name: 'كرسي مكتب', vol: 0.4 },
  { id: 'shelf', room: 'office', name: 'مكتبة كتب', vol: 1.0, apart: true },
  { id: 'box', room: 'other', name: 'كرتون متوسط', vol: 0.1 },
  { id: 'bag', room: 'other', name: 'حقيبة كبيرة', vol: 0.15 },
  { id: 'bike', room: 'other', name: 'دراجة', vol: 0.5 },
  { id: 'ac', room: 'other', name: 'مكيف منفصل', vol: 0.4, apart: true },
];

type Inventory = Record<string, number>;
const SEED_INV: Inventory = { sofa3: 1, sofa1: 2, tv: 1, coffee: 1, kingbed: 1, wardrobe: 1, fridge: 1, washer: 1, box: 12 };
const MAX_PIECES = 60;

const TRUCKS = [
  { name: 'دينا صغيرة', cap: 14, base: 260, crew: 2 },
  { name: 'دينا كبيرة', cap: 24, base: 420, crew: 3 },
  { name: 'شاحنة مغلقة', cap: 40, base: 650, crew: 4 },
];

const DISTRICTS = ['الملقا', 'الياسمين', 'النرجس', 'العليا', 'السليمانية', 'الروضة', 'النسيم', 'الشفا'];
const SLOTS = ['8:00 ص', '11:00 ص', '2:00 م', '5:00 م'];

type Packing = 'self' | 'fragile' | 'full';
const PACKING: { id: Packing; label: string; hint: string }[] = [
  { id: 'self', label: 'أغلّف بنفسي', hint: 'يحمل الفريق ما جهزته' },
  { id: 'fragile', label: 'القابل للكسر فقط', hint: 'زجاج وشاشات وتحف' },
  { id: 'full', label: 'تغليف كامل', hint: 'كل قطعة وكل كرتون' },
];

interface Place {
  district: string;
  floor: number;
  lift: boolean;
}
interface Plan {
  from: Place;
  to: Place;
  packing: Packing;
  apart: boolean;
}
const SEED_PLAN: Plan = {
  from: { district: 'النرجس', floor: 2, lift: false },
  to: { district: 'العليا', floor: 4, lift: true },
  packing: 'fragile',
  apart: true,
};

interface Order {
  id: string;
  date: string;
  slot: string;
  name: string;
  phone: string;
  note: string;
  plan: Plan;
  items: Inventory;
  total: number;
  /** progress of the move-day simulation, see STAGES */
  tick: number;
  rating: number;
  cancelled: boolean;
}

function seedOrders(): Order[] {
  const past: Inventory = { desk: 1, ochair: 1, shelf: 2, box: 18 };
  const live: Inventory = { sofa3: 1, majlis: 2, tv: 1, carpet: 2, kingbed: 1, kidbed: 2, wardrobe: 2, fridge: 1, oven: 1, washer: 1, box: 24 };
  const plan: Plan = { ...SEED_PLAN, from: { district: 'الروضة', floor: 1, lift: false }, to: { district: 'الملقا', floor: 0, lift: false } };
  return [
    { id: 'nq-4182', date: todayIso(), slot: SLOTS[0], name: 'ريم العتيبي', phone: '0551234567', note: 'الدخول من الباب الجانبي', plan, items: live, total: quote(live, plan).total, tick: 7, rating: 0, cancelled: false },
    { id: 'nq-3906', date: addDays(todayIso(), -24), slot: SLOTS[2], name: 'ريم العتيبي', phone: '0551234567', note: '', plan: SEED_PLAN, items: past, total: quote(past, SEED_PLAN).total, tick: 99, rating: 5, cancelled: false },
  ];
}

/* ───────── estimate ───────── */
const volumeOf = (items: Inventory) => Math.round(THINGS.reduce((a, t) => a + t.vol * (items[t.id] ?? 0), 0) * 10) / 10;
const piecesOf = (items: Inventory) => THINGS.reduce((a, t) => a + (items[t.id] ?? 0), 0);

/** smallest truck that keeps 10% room to stack; beyond that, several of the largest */
function truckFor(vol: number) {
  const need = vol * 1.1;
  const big = TRUCKS[TRUCKS.length - 1];
  const one = TRUCKS.find((t) => t.cap >= need);
  const count = one ? 1 : Math.ceil(need / big.cap);
  const t = one ?? big;
  return { ...t, count, fill: vol / (t.cap * count) };
}

function quote(items: Inventory, plan: Plan) {
  const vol = volumeOf(items);
  const truck = truckFor(vol);
  const km = 6 + Math.abs(DISTRICTS.indexOf(plan.from.district) - DISTRICTS.indexOf(plan.to.district)) * 4;
  const apartCount = plan.apart ? THINGS.reduce((a, t) => a + (t.apart ? (items[t.id] ?? 0) : 0), 0) : 0;
  const stairs = (p: Place) => (p.floor === 0 ? 0 : p.lift ? 30 : p.floor * 45);
  const lines = [
    { label: `${truck.name}${truck.count > 1 ? ` (${truck.count})` : ''} وفريق من ${truck.crew * truck.count}`, amount: truck.base * truck.count },
    { label: `تحميل ${fmt(vol, 1)} م³`, amount: Math.round(vol * 9) },
    { label: `المسافة ${km} كم تقريباً`, amount: km * 4 },
    { label: 'التغليف', amount: plan.packing === 'full' ? Math.round(vol * 16) : plan.packing === 'fragile' ? 150 : 0 },
    { label: `فك وتركيب ${arCount(apartCount, 'قطعة', 'قطعتين', 'قطع', 'قطعة')}`, amount: apartCount * 35 },
    { label: 'الأدوار والمصعد', amount: stairs(plan.from) + stairs(plan.to) },
  ].filter((l) => l.amount > 0);
  const sub = lines.reduce((a, l) => a + l.amount, 0);
  const vat = Math.round(sub * 0.15);
  return { vol, truck, lines, sub, vat, total: sub + vat };
}

/* ───────── move day ───────── */
const STAGES = [
  { label: 'تم تأكيد الحجز', hint: 'الفريق يراجع الجرد', ticks: 2 },
  { label: 'الفريق في الطريق', hint: 'يصلكم خلال دقائق', ticks: 3 },
  { label: 'الفك والتغليف', hint: 'تغليف القطع وترقيم الكراتين', ticks: 3 },
  { label: 'التحميل', hint: 'القطع الكبيرة أولاً ثم الكراتين', ticks: 8 },
  { label: 'الشاحنة على الطريق', hint: 'الحمولة مربوطة ومؤمنة بالأحزمة', ticks: 5 },
  { label: 'التنزيل والتركيب', hint: 'توزيع القطع على غرفها', ticks: 6 },
];
const DONE_AT = STAGES.reduce((a, st) => a + st.ticks, 0);
const LOADING = 3;
const DRIVING = 4;

function progressOf(tick: number) {
  let start = 0;
  for (let i = 0; i < STAGES.length; i++) {
    const end = start + STAGES[i].ticks;
    if (tick < end) {
      const part = (tick - start) / STAGES[i].ticks;
      const loaded = i < LOADING ? 0 : i === LOADING ? part : i === DRIVING ? 1 : 1 - part;
      return { stage: i, loaded, done: false };
    }
    start = end;
  }
  return { stage: STAGES.length, loaded: 0, done: true };
}

const CREW = [
  { name: 'سلمان الحربي', role: 'قائد الفريق' },
  { name: 'ياسر الشهري', role: 'سائق الشاحنة' },
  { name: 'ماجد القحطاني', role: 'فني فك وتركيب' },
  { name: 'بدر الدوسري', role: 'تغليف وتحميل' },
];

/* ───────── signature: the filling truck ───────── */
const COLS = 8;
const ROWS = 4;
const CELLS = COLS * ROWS;
const TONES = [x.c1, x.c2, x.c3, x.c4];

/** Cab faces left (forward in RTL); the load stacks from behind the cab towards the rear door. */
function Truck({ fill, moving, label }: { fill: number; moving?: boolean; label: string }) {
  const shown = fill <= 0 ? 0 : Math.max(1, Math.round(Math.min(1, fill) * CELLS));
  return (
    <svg className={`${x.truck} ${moving ? x.moving : ''}`} viewBox="0 0 360 170" role="img" aria-label={label}>
      <line x1="4" y1="158" x2="356" y2="158" className={x.road} />
      <g className={x.chassis}>
        <rect x="100" y="12" width="250" height="118" rx="6" className={x.cargo} />
        {Array.from({ length: CELLS }, (_, i) => {
          const col = Math.floor(i / ROWS);
          const row = i % ROWS;
          const cx = 105 + col * 30;
          const cy = 125 - (row + 1) * 27;
          return (
            <g key={i} className={`${x.crate} ${i < shown ? x.in : ''} ${TONES[(col * 3 + row) % TONES.length]}`}>
              <rect x={cx} y={cy} width="28" height="25" rx="3" />
              <path d={(col + row) % 2 ? `M${cx + 14} ${cy}v9` : `M${cx + 5} ${cy + 13}h18`} />
            </g>
          );
        })}
        <path d="M94 130V50H52c-7 0-11 3-14 9L20 96c-2 3-3 6-3 10v24z" className={x.cab} />
        <path d="M82 62H55c-3 0-5 1-6 4L37 92h45z" className={x.window} />
        <rect x="17" y="112" width="11" height="9" rx="2" className={x.lamp} />
        <rect x="14" y="128" width="338" height="10" rx="3" className={x.base} />
      </g>
      {[52, 250, 304].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="140" r="18" className={x.tyre} />
          <g className={x.hub} style={{ transformOrigin: `${cx}px 140px` }}>
            <circle cx={cx} cy="140" r="8" />
            <path d={`M${cx - 8} 140h16M${cx} 132v16`} />
          </g>
        </g>
      ))}
    </svg>
  );
}

function Stepper({ label, value, min = 0, max, set }: { label: string; value: number; min?: number; max: number; set: (n: number) => void }) {
  return (
    <div className={x.stepper}>
      <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label={`أنقص ${label}`}>
        <Icon name="minus" size={18} />
      </button>
      <output className={s.num} aria-live="polite" aria-label={label}>
        {value}
      </output>
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label={`زد ${label}`}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}

/* ───────── inventory ───────── */
function InventoryPage({ inv, setInv, askReset, go, href }: { inv: Inventory; setInv: (i: Inventory) => void; askReset: () => void; go: Go; href: Href }) {
  const [room, setRoom] = useState<RoomId>('living');
  const [query, setQuery] = useState('');
  const vol = volumeOf(inv);
  const pieces = piecesOf(inv);
  const truck = truckFor(vol);
  const q = query.trim();
  const list = THINGS.filter((t) => (q ? t.name.includes(q) : t.room === room));

  return (
    <>
      <header className={x.stage}>
        <div className={x.brand}>
          <h1>نقلة</h1>
          <p>عدّ أثاثك وشاهد الشاحنة تمتلئ</p>
        </div>
        <Truck fill={truck.fill} label={`حمولة الشاحنة ممتلئة بنسبة ${Math.round(truck.fill * 100)} بالمئة`} />
        <div className={x.gauge}>
          <p>
            <strong className={s.num}>{fmt(vol, 1)}</strong> م³
          </p>
          <p className={x.suggest}>
            {pieces === 0 ? (
              'الشاحنة فارغة، ابدأ من أي غرفة'
            ) : (
              <>
                تكفيك <b>{truck.count > 1 ? `${truck.count} × ${truck.name}` : truck.name}</b>
                <span>
                  سعة <span className={s.num}>{truck.cap * truck.count}</span> م³ ممتلئة <span className={s.num}>{Math.round(truck.fill * 100)}%</span>
                </span>
              </>
            )}
          </p>
        </div>
      </header>

      <div className={x.body}>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن قطعة" aria-label="ابحث عن قطعة أثاث" />
        </label>
        {!q && (
          <div className={x.rooms} role="group" aria-label="الغرف">
            {ROOMS.map((r) => {
              const n = THINGS.reduce((a, t) => a + (t.room === r.id ? (inv[t.id] ?? 0) : 0), 0);
              return (
                <button key={r.id} type="button" aria-pressed={room === r.id} onClick={() => setRoom(r.id)}>
                  {r.label}
                  <span className={s.num}>{n}</span>
                </button>
              );
            })}
          </div>
        )}
        {list.length === 0 ? (
          <Empty
            icon="search"
            title="لا توجد قطعة بهذا الاسم"
            hint="أضف كرتوناً من المتفرقات إن لم تجد قطعتك."
            action={
              <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setQuery('')}>
                امسح البحث
              </button>
            }
          />
        ) : (
          <ul className={x.things}>
            {list.map((t) => (
              <li key={t.id} className={inv[t.id] ? x.counted : undefined}>
                <div>
                  <strong>{t.name}</strong>
                  <small>
                    <span className={s.num}>{t.vol}</span> م³{t.apart ? '، تحتاج فكاً' : ''}
                  </small>
                </div>
                <Stepper label={t.name} value={inv[t.id] ?? 0} max={MAX_PIECES} set={(n) => setInv({ ...inv, [t.id]: n })} />
              </li>
            ))}
          </ul>
        )}
        {pieces > 0 ? (
          <div className={x.actions}>
            <Link to={href('quote')} go={() => go('quote')} className={`${s.btnPrimary} ${x.cta}`}>
              احسب السعر لـ {arCount(pieces, 'قطعة واحدة', 'قطعتين', 'قطع', 'قطعة')}
              <Icon name="arrowL" size={18} />
            </Link>
            <button type="button" className={x.textBtn} onClick={askReset}>
              صفّر الجرد
            </button>
          </div>
        ) : (
          <p className={x.note}>أضف قطعة واحدة على الأقل لتظهر لك التسعيرة.</p>
        )}
      </div>
    </>
  );
}

/* ───────── quote ───────── */
function PlaceFields({ title, place, set }: { title: string; place: Place; set: (p: Place) => void }) {
  return (
    <fieldset className={x.card}>
      <legend>{title}</legend>
      <label className={s.field}>
        <span>الحي (الرياض)</span>
        <select className={s.input} value={place.district} onChange={(e) => set({ ...place, district: e.target.value })}>
          {DISTRICTS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <div className={x.line}>
        <span>{place.floor === 0 ? 'الدور الأرضي' : 'رقم الدور'}</span>
        <Stepper label={`دور ${title}`} value={place.floor} max={12} set={(floor) => set({ ...place, floor })} />
      </div>
      <label className={x.check}>
        <input type="checkbox" checked={place.lift} onChange={(e) => set({ ...place, lift: e.target.checked })} />
        <span>يوجد مصعد يتسع للأثاث</span>
      </label>
    </fieldset>
  );
}

function Receipt({ q }: { q: ReturnType<typeof quote> }) {
  return (
    <dl className={x.receipt}>
      {q.lines.map((l) => (
        <div key={l.label}>
          <dt>{l.label}</dt>
          <dd>{sar(l.amount)}</dd>
        </div>
      ))}
      <div>
        <dt>ضريبة القيمة المضافة 15%</dt>
        <dd>{sar(q.vat)}</dd>
      </div>
      <div className={x.sum}>
        <dt>الإجمالي</dt>
        <dd>{sar(q.total)}</dd>
      </div>
    </dl>
  );
}

function NothingCounted({ go, href }: { go: Go; href: Href }) {
  return (
    <Empty
      icon="truck"
      title="لم تضف أي قطعة بعد"
      hint="السعر يعتمد على ما في جردك."
      action={
        <Link to={href('inventory')} go={() => go('inventory')} className={`${s.btnPrimary} ${x.tap}`}>
          ابدأ الجرد
        </Link>
      }
    />
  );
}

function QuotePage({ inv, plan, setPlan, go, href }: { inv: Inventory; plan: Plan; setPlan: (p: Plan) => void; go: Go; href: Href }) {
  const q = quote(inv, plan);
  return (
    <div className={x.body}>
      <h1 className={x.title}>تسعيرتك الفورية</h1>
      {piecesOf(inv) === 0 ? (
        <NothingCounted go={go} href={href} />
      ) : (
        <>
          <p className={x.total} aria-live="polite">
            <strong>{sar(q.total)}</strong>
            <span>تقدير شامل الضريبة، يتحدث مع كل اختيار</span>
          </p>
          <PlaceFields title="من" place={plan.from} set={(from) => setPlan({ ...plan, from })} />
          <PlaceFields title="إلى" place={plan.to} set={(to) => setPlan({ ...plan, to })} />
          <fieldset className={x.card}>
            <legend>التغليف</legend>
            {PACKING.map((p) => (
              <label key={p.id} className={x.option}>
                <input type="radio" name="packing" checked={plan.packing === p.id} onChange={() => setPlan({ ...plan, packing: p.id })} />
                <span>
                  <strong>{p.label}</strong>
                  <small>{p.hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <label className={`${x.card} ${x.check}`}>
            <input type="checkbox" checked={plan.apart} onChange={(e) => setPlan({ ...plan, apart: e.target.checked })} />
            <span>فك وتركيب الأسرّة والدواليب وما يحتاج فنياً</span>
          </label>
          <h2 className={x.sub}>تفاصيل السعر</h2>
          <Receipt q={q} />
          <Link to={href('schedule')} go={() => go('schedule')} className={`${s.btnPrimary} ${x.cta}`}>
            اختر موعد النقل
            <Icon name="arrowL" size={18} />
          </Link>
        </>
      )}
    </div>
  );
}

/* ───────── schedule ───────── */
type Errors = Partial<Record<'slot' | 'name' | 'phone', string>>;

function SchedulePage({ inv, plan, orders, book, go, href }: { inv: Inventory; plan: Plan; orders: Order[]; book: (o: Order) => void; go: Go; href: Href }) {
  const [date, setDate] = useState(() => addDays(todayIso(), 1));
  const [slot, setSlot] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [pending, run] = usePending();
  const q = quote(inv, plan);
  const taken = (d: string, t: string) =>
    (Number(d.slice(-2)) + SLOTS.indexOf(t)) % 5 === 0 || orders.some((o) => !o.cancelled && o.date === d && o.slot === t);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!slot || taken(date, slot)) next.slot = 'اختر وقتاً متاحاً لهذا اليوم';
    if (name.trim().length < 3) next.name = 'اكتب اسمك (ثلاثة أحرف على الأقل)';
    if (!/^05\d{8}$/.test(phone.trim())) next.phone = 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام';
    setErrors(next);
    if (Object.keys(next).length) return;
    run(() => book({ id: `nq-${uid()}`, date, slot, name: name.trim(), phone: phone.trim(), note: note.trim(), plan, items: inv, total: q.total, tick: 0, rating: 0, cancelled: false }), 900);
  };

  return (
    <div className={x.body}>
      <h1 className={x.title}>موعد النقل</h1>
      {piecesOf(inv) === 0 ? (
        <NothingCounted go={go} href={href} />
      ) : (
        <form onSubmit={submit} noValidate className={x.form}>
          <p className={x.route}>
            <Icon name="pin" size={18} />
            من {plan.from.district} إلى {plan.to.district}، <span className={s.num}>{fmt(q.vol, 1)}</span> م³
          </p>
          <fieldset className={x.field}>
            <legend>اليوم</legend>
            <div className={x.days}>
              {Array.from({ length: 10 }, (_, i) => addDays(todayIso(), i + 1)).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={date === d}
                  onClick={() => {
                    setDate(d);
                    setSlot('');
                  }}
                >
                  <small>{gDate(d, { weekday: 'short' })}</small>
                  <strong className={s.num}>{Number(d.slice(-2))}</strong>
                  <small>{gDate(d, { month: 'short' })}</small>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className={x.field}>
            <legend>وقت وصول الفريق</legend>
            <div className={x.slots}>
              {SLOTS.map((t) => (
                <button key={t} type="button" aria-pressed={slot === t} disabled={taken(date, t)} onClick={() => setSlot(t)}>
                  {t}
                  {taken(date, t) && <small>محجوز</small>}
                </button>
              ))}
            </div>
            {errors.slot && <p className={x.error}>{errors.slot}</p>}
          </fieldset>
          <label className={s.field}>
            <span>الاسم</span>
            <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={!!errors.name} />
            {errors.name && <em className={x.error}>{errors.name}</em>}
          </label>
          <label className={s.field}>
            <span>رقم الجوال</span>
            <input className={s.input} dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05XXXXXXXX" autoComplete="tel" aria-invalid={!!errors.phone} />
            {errors.phone && <em className={x.error}>{errors.phone}</em>}
          </label>
          <label className={s.field}>
            <span>ملاحظة للفريق (اختياري)</span>
            <textarea className={s.input} rows={2} maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={pending}>
            {pending ? 'جارٍ تأكيد الحجز' : `أكد الحجز بمبلغ ${sar(q.total)}`}
          </button>
          <p className={x.note}>نموذج تجريبي: لا يوجد دفع ولا فريق حقيقي.</p>
        </form>
      )}
    </div>
  );
}

/* ───────── moves ───────── */
const statusOf = (o: Order) => {
  if (o.cancelled) return 'ملغي';
  const p = progressOf(o.tick);
  return p.done ? 'اكتمل' : STAGES[p.stage].label;
};

function MovesPage({ orders, go, href }: { orders: Order[]; go: Go; href: Href }) {
  return (
    <div className={x.body}>
      <h1 className={x.title}>نقلاتي</h1>
      {orders.length === 0 ? (
        <Empty
          icon="truck"
          title="لا توجد نقلات بعد"
          action={
            <Link to={href('inventory')} go={() => go('inventory')} className={`${s.btnPrimary} ${x.tap}`}>
              ابدأ أول جرد
            </Link>
          }
        />
      ) : (
        <ul className={x.moves}>
          {orders.map((o) => (
            <li key={o.id}>
              <Link to={href('move', o.id)} go={() => go('move', o.id)} className={x.move}>
                <span className={x.moveTop}>
                  <strong>
                    {o.plan.from.district} إلى {o.plan.to.district}
                  </strong>
                  <span className={`${x.status} ${o.cancelled ? x.off : progressOf(o.tick).done ? x.ok : x.live}`}>{statusOf(o)}</span>
                </span>
                <span className={x.moveMeta}>
                  {gDate(o.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {o.slot}
                </span>
                <span className={x.moveTop}>
                  <span className={x.moveMeta}>{arCount(piecesOf(o.items), 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة')}</span>
                  <b>{sar(o.total)}</b>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MovePage({ order, update, askCancel, go, href }: { order: Order; update: (patch: (o: Order) => Order) => void; askCancel: () => void; go: Go; href: Href }) {
  const [playing, setPlaying] = useState(false);
  const p = progressOf(order.tick);
  const truck = truckFor(volumeOf(order.items));
  const running = playing && !p.done && !order.cancelled;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => update((o) => ({ ...o, tick: Math.min(DONE_AT, o.tick + 1) })), 900);
    return () => clearInterval(t);
  }, [running, update]);

  const fill = p.loaded * truck.fill;
  const loadedPieces = Math.round(p.loaded * piecesOf(order.items));

  return (
    <>
      <header className={x.stage}>
        <Link to={href('moves')} go={() => go('moves')} className={x.back}>
          <Icon name="arrowR" size={18} />
          نقلاتي
        </Link>
        <div className={x.brand}>
          <h1>{order.cancelled ? 'نقلة ملغاة' : p.done ? 'وصل أثاثك' : STAGES[p.stage].label}</h1>
          <p>
            {order.plan.from.district} إلى {order.plan.to.district}
          </p>
        </div>
        <Truck fill={fill} moving={running && p.stage === DRIVING} label={`في الشاحنة ${loadedPieces} من ${piecesOf(order.items)} قطعة`} />
        <p className={x.loadLine}>
          في الشاحنة <span className={s.num}>{loadedPieces}</span> من <span className={s.num}>{piecesOf(order.items)}</span> قطعة
        </p>
      </header>

      <div className={x.body}>
        {!order.cancelled && !p.done && (
          <div className={x.controls}>
            <button type="button" className={`${s.btnPrimary} ${x.tap}`} onClick={() => setPlaying(!playing)} aria-pressed={playing}>
              <Icon name={playing ? 'pause' : 'play'} size={18} />
              {playing ? 'أوقف المحاكاة' : 'شغّل محاكاة يوم النقل'}
            </button>
            <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => update((o) => ({ ...o, tick: Math.min(DONE_AT, o.tick + 1) }))}>
              خطوة
            </button>
          </div>
        )}

        {p.done && !order.cancelled && (
          <div className={x.card}>
            <h2 className={x.sub}>{order.rating ? 'شكراً على تقييمك' : 'كيف كان الفريق؟'}</h2>
            <div className={x.stars} role="group" aria-label="تقييم الفريق">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={order.rating >= n} aria-label={`${n} من 5`} onClick={() => update((o) => ({ ...o, rating: n }))}>
                  <Icon name="star" size={26} />
                </button>
              ))}
              {order.rating > 0 && <span className={s.num}>{order.rating}/5</span>}
            </div>
          </div>
        )}

        {!order.cancelled && (
          <>
            <ol className={x.timeline}>
              {STAGES.map((st, i) => {
                const state = i < p.stage ? 'done' : i === p.stage ? 'now' : 'next';
                return (
                  <li key={st.label} className={x[state]} aria-current={state === 'now' ? 'step' : undefined}>
                    <span className={x.dot}>{state === 'done' ? <Icon name="check" size={14} /> : <span className={s.num}>{i + 1}</span>}</span>
                    <strong>{st.label}</strong>
                    <small>{state === 'done' ? 'انتهت' : state === 'now' ? st.hint : 'لم تبدأ'}</small>
                  </li>
                );
              })}
            </ol>
            <h2 className={x.sub}>فريقك</h2>
            <ul className={x.crew}>
              {CREW.slice(0, Math.min(CREW.length, truck.crew)).map((c) => (
                <li key={c.name}>
                  <span aria-hidden="true">{c.name[0]}</span>
                  <div>
                    <strong>{c.name}</strong>
                    <small>{c.role}</small>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className={x.sub}>الحجز</h2>
        <div className={x.card}>
          <p>
            {gDate(order.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {order.slot}
          </p>
          <p>
            {order.name}، <span className={s.num}>{order.phone}</span>
          </p>
          {order.note && <p className={x.note}>{order.note}</p>}
          <ul className={x.chips}>
            {THINGS.filter((t) => order.items[t.id]).map((t) => (
              <li key={t.id}>
                {t.name} <span className={s.num}>×{order.items[t.id]}</span>
              </li>
            ))}
          </ul>
          <p className={x.line}>
            <span>الإجمالي شامل الضريبة</span>
            <b>{sar(order.total)}</b>
          </p>
        </div>
        {!order.cancelled && p.stage < LOADING && (
          <button
            type="button"
            className={`${s.btnDanger} ${x.tap}`}
            onClick={() => {
              setPlaying(false);
              askCancel();
            }}
          >
            إلغاء الحجز
          </button>
        )}
      </div>
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { inventory: 'جرد الأثاث', quote: 'التسعيرة', schedule: 'الموعد', moves: 'نقلاتي', move: 'يوم النقل' };

export default function Naqla() {
  const { page, param, go, href } = useRoute('naqla', PAGES, PAGES[0]);
  useTitle(`${TITLES[page]} — نقلة`);
  const [inv, setInv] = usePersisted<Inventory>('naqla:inventory', SEED_INV);
  const [plan, setPlan] = usePersisted<Plan>('naqla:plan', SEED_PLAN);
  const [orders, setOrders] = usePersisted<Order[]>('naqla:orders', seedOrders);
  const [toast, show] = useToast();
  const [ask, setAsk] = useState<'reset' | 'cancel' | null>(null);
  const order = orders.find((o) => o.id === param);

  // stable per order so the simulation interval is not restarted on every tick
  const [updateOrder] = useState(() => (id: string) => (patch: (o: Order) => Order) => setOrders((all) => all.map((o) => (o.id === id ? patch(o) : o))));
  const [updaters] = useState(() => new Map<string, ReturnType<typeof updateOrder>>());
  const updaterFor = (id: string) => {
    let fn = updaters.get(id);
    if (!fn) {
      fn = updateOrder(id);
      updaters.set(id, fn);
    }
    return fn;
  };

  const book = (o: Order) => {
    setOrders((all) => [o, ...all]);
    show('تم تأكيد الحجز');
    go('move', o.id);
  };

  const confirm = () => {
    if (ask === 'reset') {
      setInv({});
      show('تم تصفير الجرد');
    } else if (order) {
      updaterFor(order.id)((o) => ({ ...o, cancelled: true }));
      show('تم إلغاء الحجز');
    }
    setAsk(null);
  };

  const tabs = (
    <TabBar<Page>
      current={page === 'move' ? 'moves' : page}
      href={(p) => href(p)}
      go={(p) => go(p)}
      items={[
        { id: 'inventory', label: 'الجرد', icon: 'layers' },
        { id: 'quote', label: 'السعر', icon: 'receipt' },
        { id: 'schedule', label: 'الموعد', icon: 'calendar' },
        { id: 'moves', label: 'نقلاتي', icon: 'truck', count: orders.filter((o) => !o.cancelled && !progressOf(o.tick).done).length },
      ]}
    />
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={tabs}
      aside={
        <div className={x.aside}>
          <p>نقلة</p>
          <span>اجرد غرفك قطعة قطعة، واعرف حجم الشاحنة والسعر قبل أن يطرق الفريق بابك.</span>
        </div>
      }
      overlay={
        <>
          {ask && (
            <Dialog title={ask === 'reset' ? 'تصفير الجرد؟' : 'إلغاء هذا الحجز؟'} onClose={() => setAsk(null)}>
              <p>{ask === 'reset' ? 'ستعود جميع العدادات إلى الصفر.' : 'سيلغى الموعد ولن يصل الفريق.'}</p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setAsk(null)}>
                  تراجع
                </button>
                <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={confirm}>
                  {ask === 'reset' ? 'صفّر الجرد' : 'ألغ الحجز'}
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'inventory' && <InventoryPage inv={inv} setInv={setInv} askReset={() => setAsk('reset')} go={go} href={href} />}
      {page === 'quote' && <QuotePage inv={inv} plan={plan} setPlan={setPlan} go={go} href={href} />}
      {page === 'schedule' && <SchedulePage inv={inv} plan={plan} orders={orders} book={book} go={go} href={href} />}
      {page === 'moves' && <MovesPage orders={orders} go={go} href={href} />}
      {page === 'move' &&
        (order ? (
          <MovePage key={order.id} order={order} update={updaterFor(order.id)} askCancel={() => setAsk('cancel')} go={go} href={href} />
        ) : (
          <div className={x.body}>
            <h1 className={x.title}>الحجز غير موجود</h1>
            <Empty
              icon="search"
              title="لم نعثر على هذه النقلة"
              action={
                <Link to={href('moves')} go={() => go('moves')} className={`${s.btnPrimary} ${x.tap}`}>
                  العودة إلى نقلاتي
                </Link>
              }
            />
          </div>
        ))}
    </PhoneStage>
  );
}
