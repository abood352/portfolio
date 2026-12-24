import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import x from './maqar.module.css';
import { useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { addDays, fmt, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import { arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';

const pages = ['map', 'bookings', 'daypass', 'plans'] as const;
type Page = (typeof pages)[number];
const NAV: { id: Page; label: string }[] = [
  { id: 'map', label: 'المخطط' },
  { id: 'bookings', label: 'حجوزاتي' },
  { id: 'daypass', label: 'دخول يومي' },
  { id: 'plans', label: 'الباقات والرصيد' },
];

const OPEN = 8;
const CLOSE = 22;
const HOURS = Array.from({ length: CLOSE - OPEN }, (_, i) => OPEN + i);
const MAX_HOURS = 6;
const COFFEE_COST = 1;
const PRINT_COST = 1; // لكل 10 صفحات
const GUEST_COST = 3;
const PASS_SAR = 85;
const PASS_CREDITS = 8;

type Kind = 'desk' | 'room' | 'booth';
interface Space {
  id: string;
  kind: Kind;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rate: number;
  seats: number;
  about: string;
}

const desk = (n: number, px: number, py: number, about: string): Space => ({
  id: `D${n}`, kind: 'desk', name: `المكتب ${n}`, x: px, y: py, w: 62, h: 48, rate: 1, seats: 1, about,
});

const SPACES: Space[] = [
  { id: 'R1', kind: 'room', name: 'قاعة طويق', x: 20, y: 20, w: 220, h: 150, rate: 6, seats: 8, about: 'شاشة 65 بوصة، HDMI، سبورة 2 م' },
  { id: 'R2', kind: 'room', name: 'غرفة سدير', x: 252, y: 20, w: 160, h: 150, rate: 4, seats: 5, about: 'كاميرا وميكروفون للاجتماعات' },
  { id: 'R3', kind: 'room', name: 'غرفة 3', x: 424, y: 20, w: 130, h: 150, rate: 3, seats: 4, about: 'طاولة دائرية، بدون شاشة' },
  { id: 'B1', kind: 'booth', name: 'كابينة الهدوء 1', x: 700, y: 210, w: 76, h: 68, rate: 2, seats: 1, about: 'كرسي ورف للحاسب' },
  { id: 'B2', kind: 'booth', name: 'كابينة الهدوء 2', x: 700, y: 292, w: 76, h: 68, rate: 2, seats: 1, about: 'مقبس كهرباء ومصباح' },
  desk(1, 60, 254, 'بجوار النافذة الغربية'),
  desk(2, 130, 254, 'شاشة 27 بوصة'),
  desk(3, 200, 254, 'خلف ماكينة القهوة'),
  desk(4, 60, 310, 'المقبس تحت الطاولة يمين'),
  desk(5, 130, 310, 'يرتفع كهربائياً للعمل وقوفاً'),
  desk(6, 200, 310, 'منفذ شبكة سلكي'),
  desk(7, 370, 254, 'قريب من الطابعة'),
  desk(8, 440, 254, 'ظهره للجدار'),
  desk(9, 510, 254, 'شاشتان 24 بوصة'),
  desk(10, 370, 310, 'مقبسان على سطح الطاولة'),
  desk(11, 440, 310, 'ارتفاع يدوي بمقبض'),
  desk(12, 510, 310, 'نافذة شمالية'),
];
const spaceOf = (id: string) => SPACES.find((p) => p.id === id);
const KIND_LABEL: Record<Kind, string> = { desk: 'مكتب', room: 'غرفة اجتماعات', booth: 'كابينة مكالمات' };

interface Addons {
  coffee: number;
  pages: number;
  guests: number;
}
interface Booking extends Addons {
  id: string;
  spaceId: string;
  date: string;
  start: number;
  hours: number;
  cost: number;
  cancelled: boolean;
  refund: number;
  name?: string;
}
interface Entry {
  id: string;
  date: string;
  label: string;
  delta: number;
}
interface Wallet {
  plan: string;
  credits: number;
  log: Entry[];
  renewsOn: string;
  nextPlan?: string;
  /** The visitor's own ledger: no made-up occupancy from other members. */
  own?: boolean;
}
interface Pass {
  id: string;
  name: string;
  mobile: string;
  date: string;
  pay: 'sar' | 'credits';
}

/** Local calendar day of a timestamp (todayIso is UTC). */
const localDay = (ms = Date.now()) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const weekendDay = (date: string) => [5, 6].includes(new Date(`${date}T12:00:00`).getDay());

const seedBookings = (): Booking[] => {
  const t = localDay();
  const b = (n: string, spaceId: string, date: string, start: number, hours: number, cost: number): Booking => ({
    id: `MQ-26-${n}`, spaceId, date, start, hours, cost, coffee: 0, pages: 0, guests: 0, cancelled: false, refund: 0,
  });
  return [
    b('07318', 'R2', addDays(t, 3), 10, 2, 8),
    b('07291', 'D5', addDays(t, 1), 9, 4, 4),
    { ...b('07104', 'B1', addDays(t, -4), 13, 1, 5), coffee: 1, pages: 20 },
    { ...b('06958', 'D11', addDays(t, -7), 14, 3, 3), cancelled: true, refund: 1 },
    { ...b('06887', 'R1', addDays(t, -9), 15, 2, 12), cancelled: true, refund: 12 },
  ];
};
const seedWallet = (): Wallet => {
  const t = localDay();
  const rows: [number, string, number][] = [
    [-1, 'تصريح يومي', -8],
    [-2, 'حجز غرفة سدير', -8],
    [-3, 'حجز المكتب 5', -4],
    [-4, 'حجز كابينة الهدوء 1', -5],
    [-7, 'استرداد المكتب 11', 1],
    [-8, 'حجز المكتب 11', -3],
    [-10, 'استرداد قاعة طويق', 12],
    [-14, 'حجز قاعة طويق', -12],
    [-26, 'تجديد باقة مرنة', 40],
    [-32, 'رصيد مرحّل', 11],
  ];
  return {
    plan: 'flex',
    credits: rows.reduce((sum, row) => sum + row[2], 0),
    renewsOn: addDays(t, 4),
    log: rows.map(([ago, label, delta], i) => ({ id: `l${rows.length - i}`, date: addDays(t, ago), label, delta })),
  };
};
const seedPasses = (): Pass[] => {
  const t = localDay();
  return [
    { id: 'DP-7K2QM', name: 'عبدالرحمن بن عبدالعزيز آل الشيخ مبارك', mobile: '0551830427', date: addDays(t, 2), pay: 'sar' },
    { id: 'DP-3HX8D', name: 'Priya Nair', mobile: '0504476192', date: addDays(t, 5), pay: 'credits' },
    { id: 'DP-9RB4T', name: 'أبو فهد', mobile: '', date: addDays(t, -6), pay: 'sar' },
  ];
};

/** References step irregularly above the highest one in use. */
const nextRef = (list: Booking[]) => {
  const top = Math.max(7318, ...list.map((b) => Number(b.id.split('-').pop())));
  return `MQ-26-${String(top + 7 + Math.floor(Math.random() * 23)).padStart(5, '0')}`;
};

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const PLANS = [
  { id: 'light', name: 'خفيفة', price: 345, credits: 18, days: 7, perks: ['دخول في أيام العمل', 'قهوة بالرصيد', 'حجز قبل 7 أيام'] },
  { id: 'flex', name: 'مرنة', price: 690, credits: 40, days: 14, perks: ['دخول طوال الأسبوع', 'قهوة بالرصيد', 'حجز قبل 14 يوماً'] },
  { id: 'team', name: 'فريق', price: 1595, credits: 110, days: 14, perks: ['دخول طوال الأسبوع', 'قهوة بالرصيد', 'حجز قبل 14 يوماً'] },
];
const PACKS = [
  { id: 'p10', credits: 10, price: 165 },
  { id: 'p25', credits: 25, price: 385 },
  { id: 'p50', credits: 50, price: 715 },
];

/* إشغال الآخرين: ثابت لكل مساحة ويوم */
function hash(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
function othersBusy(spaceId: string, date: string, hour: number) {
  const block = Math.floor((hour - OPEN + (hash(spaceId) % 3)) / 2);
  return hash(`${spaceId}|${date}|${block}`) % 100 < 32;
}

const startsAt = (date: string, hour: number) => new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`).getTime();
const range = (start: number, hours: number) => `${timeLabel(start * 60)} إلى ${timeLabel((start + hours) * 60)}`;
const credit = (n: number) => arCount(n, 'نقطة واحدة', 'نقطتان', 'نقاط', 'نقطة');
const hoursText = (n: number) => arCount(n, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة');

/** سياسة الإلغاء: قبل 24 ساعة كامل، حتى ساعتين نصف، ثم بلا استرداد. */
function refundFor(b: Booking, now: number) {
  const left = (startsAt(b.date, b.start) - now) / 3_600_000;
  if (left <= 0) return { tier: -1, amount: 0 };
  if (left >= 24) return { tier: 0, amount: b.cost };
  if (left >= 2) return { tier: 1, amount: Math.floor(b.cost / 2) };
  return { tier: 2, amount: 0 };
}
const RULES = ['قبل 24 ساعة أو أكثر: استرداد كامل الرصيد', 'من ساعتين إلى 24 ساعة: استرداد نصف الرصيد', 'أقل من ساعتين: إلغاء دون استرداد'];

/** Drawing title block: ruled label/value cells along the bottom edge of a sheet. */
function TitleBlock({ cells }: { cells: [string, ReactNode][] }) {
  return (
    <dl className={x.titleBlock}>
      {cells.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Prints one paper: the print stylesheet hides its siblings. */
function printPaper(from: HTMLElement) {
  const paper = from.closest<HTMLElement>('[data-paper]');
  paper?.setAttribute('data-print', '');
  window.print();
  paper?.removeAttribute('data-print');
}

type Status = 'free' | 'busy' | 'mine' | 'past';
const STATUS_LABEL: Record<Status, string> = { free: 'متاح', busy: 'محجوز', mine: 'حجزك', past: 'مضى' };

function FloorMap({ hour, selected, statusOf, onPick }: { hour: number; selected: string; statusOf: (id: string) => Status; onPick: (id: string) => void }) {
  const key = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPick(id);
    }
  };
  return (
    <div className={x.plan}>
      <svg viewBox="0 0 800 420" role="group" aria-label={`مخطط المقر عند الساعة ${timeLabel(hour * 60)}`}>
        <defs>
          <pattern id="mq-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" className={x.hatchBg} />
            <rect width="3" height="8" className={x.hatchInk} />
          </pattern>
        </defs>
        <path className={x.wall} d="M8 8H792V412H446M354 412H8Z" />
        <path className={x.door} d="M354 412a92 92 0 0 1 92-92M446 412V320" />
        <path className={x.window} d="M8 230V370M600 8H760" />
        <g className={x.decor} aria-hidden="true">
          <rect x="590" y="40" width="180" height="56" rx="4" />
          <circle cx="620" cy="68" r="12" />
          <circle cx="660" cy="68" r="12" />
          <text x="680" y="124">ركن القهوة</text>
          <rect x="520" y="372" width="150" height="26" rx="4" />
          <text x="595" y="364">الاستقبال</text>
          <text x="161" y="232">منطقة التعاون</text>
          <text x="471" y="232">المنطقة الصامتة</text>
          <text x="400" y="404">المدخل</text>
        </g>
        {SPACES.map((p) => {
          const st = statusOf(p.id);
          const on = selected === p.id;
          const cx = p.x + p.w / 2;
          const cy = p.y + p.h / 2;
          return (
            <g
              key={p.id}
              className={`${x.space} ${x[st]} ${on ? x.picked : ''} ${on && st === 'busy' ? x.taken : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${p.name}، ${STATUS_LABEL[st]}`}
              onClick={() => onPick(p.id)}
              onKeyDown={(e) => key(e, p.id)}
            >
              <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={p.kind === 'booth' ? 3 : 0} fill={st === 'busy' ? 'url(#mq-hatch)' : undefined} />
              {p.kind === 'room' && (
                <rect className={x.deskTable} x={cx - p.w * 0.25} y={cy + 16} width={p.w * 0.5} height={30} rx={p.id === 'R3' ? 15 : 4} />
              )}
              <rect className={x.plate} x={cx - (p.kind === 'room' ? 52 : 25)} y={cy - (p.kind === 'room' ? 36 : 19)} width={p.kind === 'room' ? 104 : 50} height={38} rx="0" />
              <text x={cx} y={cy - (p.kind === 'room' ? 20 : 3)}>{p.kind === 'room' ? p.name : p.id}</text>
              <text className={x.sub} x={cx} y={cy - (p.kind === 'room' ? 4 : -13)}>{STATUS_LABEL[st]}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Stepper({ label, note, value, max, step, onChange }: { label: string; note: string; value: number; max: number; step: number; onChange: (n: number) => void }) {
  return (
    <div className={x.stepper}>
      <div>
        <b>{label}</b>
        <small>{note}</small>
      </div>
      <div className={x.stepBtns}>
        <button type="button" onClick={() => onChange(Math.max(0, value - step))} disabled={value <= 0} aria-label={`إنقاص ${label}`}>
          <Icon name="minus" size={16} />
        </button>
        <output className={s.num} aria-live="polite">{value}</output>
        <button type="button" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label={`زيادة ${label}`}>
          <Icon name="plus" size={16} />
        </button>
      </div>
    </div>
  );
}

function Missing({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className={x.page}>
      <h1>غير موجود</h1>
      <div className={x.empty}>
        <p>{text}</p>
        {children}
      </div>
    </div>
  );
}

export default function Maqar() {
  const { page, param, go, href } = useRoute('maqar', pages, pages[0]);
  const [bookings, setBookings] = usePersisted<Booking[]>('maqar:bookings2', seedBookings);
  const [wallet, setWallet] = usePersisted<Wallet>('maqar:wallet2', seedWallet);
  const [passes, setPasses] = usePersisted<Pass[]>('maqar:passes2', seedPasses);
  const [toast, show] = useToast();
  const [pending, run] = usePending();

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const today = localDay(now);
  const nowHour = new Date(now).getHours();
  const firstDate = nowHour >= CLOSE - 1 ? addDays(today, 1) : today;

  const plan = PLANS.find((p) => p.id === wallet.plan) ?? PLANS[1];
  const bookable = Array.from({ length: plan.days }, (_, i) => addDays(firstDate, i)).filter((d) => plan.id !== 'light' || !weekendDay(d));
  const [picked, setDate] = useState(firstDate);
  const date = bookable.includes(picked) ? picked : bookable[0];

  useEffect(() => {
    if (today < wallet.renewsOn) return;
    setWallet((w) => {
      if (today < w.renewsOn) return w;
      const next = PLANS.find((p) => p.id === (w.nextPlan ?? w.plan)) ?? PLANS[1];
      const renewed = { ...w, plan: next.id, nextPlan: undefined, renewsOn: addDays(today, 30) };
      return { ...renewed, credits: w.credits + next.credits, log: [{ id: uid(), date: today, label: `تجديد باقة ${next.name}`, delta: next.credits }, ...w.log] };
    });
  }, [today, wallet.renewsOn, setWallet]);
  const [start, setStart] = useState(() => {
    const h = new Date().getHours();
    return h >= CLOSE - 1 || h < OPEN ? 10 : h;
  });
  const [hours, setHours] = useState(2);
  const [addons, setAddons] = useState<Addons>({ coffee: 0, pages: 0, guests: 0 });
  const [pick, setPick] = useState({ at: '', id: '' });
  const [view, setView] = useState<'map' | 'list'>('map');
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (page !== 'map' || start >= CLOSE - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setStart((h) => h + 1), 900);
    return () => clearTimeout(t);
  }, [playing, start, page]);

  const [cancelId, setCancelId] = useState('');
  const [passId, setPassId] = useState('');
  const [holder, setHolder] = useState('');
  const [filter, setFilter] = useState<'next' | 'past' | 'cancelled'>('next');
  const [query, setQuery] = useState('');
  const [buy, setBuy] = useState<{ kind: 'plan' | 'pack'; id: string } | null>(null);
  const [form, setForm] = useState({ name: '', mobile: '', date: firstDate, pay: 'sar' as Pass['pay'] });
  const [errors, setErrors] = useState<{ name?: string; mobile?: string; date?: string; pay?: string }>({});

  const current = NAV.find((n) => n.id === page);
  useTitle(`${current?.label} · مقر`);

  const sel = pick.at === param && pick.id ? pick.id : page === 'map' && param ? param : 'D3';
  const space = spaceOf(sel) ?? SPACES[0];
  const active = bookings.filter((b) => !b.cancelled);

  const isPast = (h: number) => startsAt(date, h) + 3_600_000 <= now;
  const statusAt = (id: string, h: number): Status => {
    if (active.some((b) => b.spaceId === id && b.date === date && h >= b.start && h < b.start + b.hours)) return 'mine';
    return !wallet.own && othersBusy(id, date, h) ? 'busy' : 'free';
  };
  /* plan, list and counter: a free seat at a time that already passed is not bookable */
  const shownAt = (id: string): Status => {
    const st = statusAt(id, start);
    return st === 'free' && isPast(start) ? 'past' : st;
  };
  const fits = (id: string, from: number, len: number) =>
    from + len <= CLOSE && Array.from({ length: len }, (_, i) => from + i).every((h) => !isPast(h) && statusAt(id, h) === 'free');

  const wanted = Array.from({ length: hours }, (_, i) => start + i);
  const clash = wanted.filter((h) => h < CLOSE && statusAt(space.id, h) === 'busy');
  const own = active.find((b) => b.date === date && start < b.start + b.hours && b.start < start + hours);
  const guests = space.kind === 'room' ? Math.min(addons.guests, space.seats - 1) : 0;
  const cost = space.rate * hours + addons.coffee * COFFEE_COST + (addons.pages / 10) * PRINT_COST + guests * GUEST_COST;
  const suggestion = HOURS.filter((h) => fits(space.id, h, hours) && !active.some((b) => b.date === date && h < b.start + b.hours && b.start < h + hours)).sort(
    (a, b) => Math.abs(a - start) - Math.abs(b - start),
  )[0];

  const problem = isPast(start)
    ? 'مضى هذا الوقت. اختر ساعة لاحقة.'
    : start + hours > CLOSE
      ? `يغلق المقر ${timeLabel(CLOSE * 60)}. قلّل المدة أو ابدأ أبكر.`
      : own
        ? `لديك حجز ${range(own.start, own.hours)} في ${spaceOf(own.spaceId)?.name}. غيّر الوقت.`
        : clash.length
          ? `محجوز ${clash.map((h) => timeLabel(h * 60)).join(' و')}. ${suggestion === undefined ? 'اختر يوماً آخر.' : `أقرب وقت ${timeLabel(suggestion * 60)}.`}`
          : cost > wallet.credits
            ? `رصيدك ${credit(wallet.credits)} والمطلوب ${credit(cost)}. اشحن الرصيد.`
            : '';

  const choose = (id: string) => setPick({ at: param, id });
  const tapHour = (h: number) => {
    if (h > start && h < start + MAX_HOURS && fits(space.id, start, h - start + 1)) setHours(h - start + 1);
    else {
      setStart(h);
      setHours(1);
    }
  };

  const spend = (label: string, delta: number) =>
    setWallet((w) => ({ ...w, credits: w.credits + delta, log: [{ id: uid(), date: localDay(), label, delta }, ...w.log] }));

  const confirmBooking = () => {
    if (problem) return;
    const id = nextRef(bookings);
    run(() => {
      setBookings((list) => [{ id, spaceId: space.id, date, start, hours, coffee: addons.coffee, pages: addons.pages, guests, cost, cancelled: false, refund: 0, name: holder.trim() || undefined }, ...list]);
      setHolder('');
      spend(`حجز ${space.name}`, -cost);
      setAddons({ coffee: 0, pages: 0, guests: 0 });
      show('تم الحجز');
      go('bookings', id);
    });
  };

  const toCancel = bookings.find((b) => b.id === cancelId);
  const cancel = () => {
    if (!toCancel) return;
    const r = refundFor(toCancel, Date.now());
    setCancelId('');
    if (r.tier < 0) return show('بدأ الحجز ولا يمكن إلغاؤه', 'err');
    setBookings((list) => list.map((b) => (b.id === toCancel.id ? { ...b, cancelled: true, refund: r.amount } : b)));
    if (r.amount) spend(`استرداد ${spaceOf(toCancel.spaceId)?.name}`, r.amount);
    show(r.amount ? `أُلغي الحجز وأعيد إلى رصيدك: ${credit(r.amount)}` : 'أُلغي الحجز دون استرداد');
  };

  const submitPass = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (form.name.trim().length < 3) next.name = 'اكتب الاسم كاملاً (3 أحرف على الأقل).';
    if (!/^05\d{8}$/.test(form.mobile)) next.mobile = 'رقم الجوال 10 أرقام ويبدأ بـ 05.';
    if (!form.date || form.date < firstDate || form.date > addDays(today, 14)) next.date = 'اختر يوماً خلال الأسبوعين القادمين.';
    else if (passes.some((p) => p.date === form.date && p.mobile === form.mobile)) next.date = 'يوجد تصريح لهذا الجوال في اليوم نفسه.';
    if (form.pay === 'credits' && wallet.credits < PASS_CREDITS) next.pay = `تحتاج إلى ${credit(PASS_CREDITS)} ورصيدك لا يكفي.`;
    setErrors(next);
    if (Object.keys(next).length) return;
    run(() => {
      const id = `DP-${uid().toUpperCase().slice(0, 5)}`;
      setPasses((list) => [{ id, name: form.name.trim(), mobile: form.mobile, date: form.date, pay: form.pay }, ...list]);
      if (form.pay === 'credits') spend('تصريح يومي', -PASS_CREDITS);
      setForm((f) => ({ ...f, name: '', mobile: '' }));
      show('صدر التصريح اليومي');
    }, 900);
  };

  const cancelPass = (p: Pass) => {
    setPassId('');
    setPasses((list) => list.filter((v) => v.id !== p.id));
    if (p.pay === 'credits') spend('استرداد تصريح يومي', PASS_CREDITS);
    show(p.pay === 'credits' ? 'أُلغي التصريح وعاد الرصيد' : 'أُلغي التصريح، ويعود المبلغ إلى بطاقتك');
  };

  const item = buy?.kind === 'plan' ? PLANS.find((p) => p.id === buy.id) : PACKS.find((p) => p.id === buy?.id);
  const itemName = item ? ('name' in item ? `باقة ${item.name}` : `شحن ${credit(item.credits)}`) : '';
  const purchase = () => {
    if (!item || !buy) return;
    run(() => {
      if ('name' in item) {
        setWallet((w) => ({ ...w, nextPlan: item.id }));
        show(`تبدأ باقة ${item.name} في ${gDate(wallet.renewsOn)}`);
      } else {
        spend(itemName, item.credits);
        show(`أضيف إلى رصيدك: ${credit(item.credits)}`);
      }
      setBuy(null);
    });
  };

  // keeps what the visitor booked and starts the balance from the plan's monthly credits
  useStartBlank(() => {
    const seeded = new Set([...seedBookings(), ...seedPasses(), ...seedWallet().log].map((r) => r.id));
    setBookings((list) => list.filter((b) => !seeded.has(b.id)));
    setPasses((list) => list.filter((p) => !seeded.has(p.id)));
    setWallet((w) => {
      if (w.own) return w;
      const base = PLANS.find((p) => p.id === w.plan) ?? PLANS[1];
      const mine = w.log.filter((l) => !seeded.has(l.id));
      const credits = Math.max(0, mine.reduce((sum, l) => sum + l.delta, base.credits));
      return { ...w, own: true, credits, log: [...mine, { id: uid(), date: localDay(), label: `رصيد باقة ${base.name}`, delta: base.credits }] };
    });
    setCancelId('');
    setPassId('');
  });

  const exportCsv = () => {
    let balance = wallet.credits - wallet.log.reduce((sum, l) => sum + l.delta, 0);
    const rows = [...wallet.log].reverse().map((l) => {
      balance += l.delta;
      return [l.date, `"${l.label.replace(/"/g, '""')}"`, l.delta, balance].join(',');
    });
    download('maqar-balance.csv', 'text/csv;charset=utf-8', `\uFEFF${['التاريخ,الوصف,الحركة,الرصيد', ...rows].join('\r\n')}`);
  };

  const copyBooking = async (b: Booking) => {
    const text = [`حجز ${b.id}`, spaceOf(b.spaceId)?.name, gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' }), range(b.start, b.hours), b.name].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      show('نُسخ الحجز');
    } catch {
      show('تعذر النسخ. انسخ البيانات يدوياً.', 'err');
    }
  };

  const addToCalendar = (b: Booking) => {
    const at = (h: number) => `${b.date.replace(/-/g, '')}T${String(h).padStart(2, '0')}0000`;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//maqar//booking//AR', 'BEGIN:VEVENT', `UID:${b.id}@maqar`, `DTSTAMP:${stamp}Z`, `DTSTART:${at(b.start)}`, `DTEND:${at(b.start + b.hours)}`, `SUMMARY:${spaceOf(b.spaceId)?.name} · ${b.id}`, 'END:VEVENT', 'END:VCALENDAR'];
    download(`${b.id}.ics`, 'text/calendar;charset=utf-8', lines.join('\r\n'));
  };

  const freeNow = SPACES.filter((p) => shownAt(p.id) === 'free').length;
  const takenNow = SPACES.filter((p) => statusAt(p.id, start) !== 'free').length;

  const dayOption = (d: string) => `${d === today ? 'اليوم، ' : ''}${gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}`;

  const mapPage = () => {
    if (param && !spaceOf(param))
      return (
        <Missing text="لا توجد مساحة بهذا الرمز.">
          <Link to={href('map')} go={() => go('map')} className={x.btnPrimary}>المخطط</Link>
        </Missing>
      );
    return (
      <div className={x.booking}>
        <section className={x.sheet} aria-labelledby="mq-title">
          <div className={x.sheetHead}>
            <h1 id="mq-title">مخطط الدور</h1>
            <div className={x.toggle} role="group" aria-label="طريقة العرض">
              <button type="button" aria-pressed={view === 'map'} onClick={() => setView('map')}>مخطط</button>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>قائمة</button>
            </div>
          </div>

          <div className={x.when}>
            <label className={s.field}>
              <span>اليوم</span>
              <select className={s.input} value={date} onChange={(e) => setDate(e.target.value)}>
                {bookable.map((d) => (
                  <option key={d} value={d}>{dayOption(d)}</option>
                ))}
              </select>
            </label>
            <label className={s.field}>
              <span>من الساعة</span>
              <select className={s.input} value={start} onChange={(e) => setStart(Number(e.target.value))}>
                {HOURS.map((h) => (
                  <option key={h} value={h} disabled={isPast(h)}>{timeLabel(h * 60)}</option>
                ))}
              </select>
            </label>
            <label className={s.field}>
              <span>المدة</span>
              <select className={s.input} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {Array.from({ length: MAX_HOURS }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{hoursText(n)}</option>
                ))}
              </select>
            </label>
          </div>

          {view === 'map' ? (
            <FloorMap hour={start} selected={space.id} statusOf={shownAt} onPick={choose} />
          ) : (
            <div className={x.tableWrap}>
              <table className={x.table}>
                <thead>
                  <tr><th>المساحة</th><th>النوع</th><th>السعة</th><th>نقطة/ساعة</th><th>الحالة</th></tr>
                </thead>
                <tbody>
                  {SPACES.map((p) => {
                    const st = shownAt(p.id);
                    return (
                      <tr key={p.id} className={space.id === p.id ? x.rowOn : ''}>
                        <td>
                          <button type="button" className={x.cellBtn} aria-pressed={space.id === p.id} onClick={() => choose(p.id)}>{p.name}</button>
                        </td>
                        <td>{KIND_LABEL[p.kind]}</td>
                        <td className={s.num}>{p.seats}</td>
                        <td className={s.num}>{p.rate}</td>
                        <td className={x[`t_${st}`]}>{STATUS_LABEL[st]}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <ul className={x.legend}>
            <li><i className={x.kFree} />متاح</li>
            <li><i className={x.kBusy} />محجوز</li>
            <li><i className={x.kMine} />حجزك</li>
            <li><i className={x.kPicked} />المختار</li>
            <li><i className={x.kClash} />تعارض</li>
          </ul>

          <div className={x.timeline}>
            <h2>جدول {space.name}</h2>
            <div className={x.scroller}>
              <div className={x.hours}>
                {HOURS.map((h) => {
                  const st = statusAt(space.id, h);
                  const past = isPast(h);
                  const inRange = h >= start && h < start + hours;
                  const label = past ? 'مضى' : STATUS_LABEL[st];
                  return (
                    <button
                      key={h}
                      type="button"
                      className={`${x.slot} ${past && st === 'busy' ? '' : x[`s_${st}`]} ${inRange ? x.inRange : ''} ${inRange && st === 'busy' ? x.clash : ''}`}
                      disabled={past || st !== 'free'}
                      aria-pressed={inRange}
                      aria-label={`${timeLabel(h * 60)}، ${label}`}
                      onClick={() => tapHour(h)}
                    >
                      <span className={s.num}>{h % 12 || 12}</span>
                      <small>{inRange && st === 'free' && !past ? 'مختار' : label}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <TitleBlock
            cells={[
              ['اللوحة', 'الدور'],
              ['التاريخ', gDate(date, { day: 'numeric', month: 'long' })],
              ['الساعة', timeLabel(start * 60)],
              ['المتاح', `${freeNow} من ${SPACES.length}`],
              [
                'الإشغال',
                <span className={x.occupancy}>
                  <span>مشغول: {takenNow}</span>
                  <button type="button" aria-pressed={playing} disabled={!playing && start >= CLOSE - 1} onClick={() => setPlaying((v) => !v)}>
                    <Icon name={playing ? 'pause' : 'play'} size={14} />
                    {playing ? 'أوقف' : 'اعرض اليوم'}
                  </button>
                </span>,
              ],
            ]}
          />
        </section>

        <aside className={x.ticket} aria-label="ملخص الحجز">
          <div className={x.ticketHead}>
            <h2>{space.name}</h2>
            <p>{KIND_LABEL[space.kind]}، {arCount(space.seats, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصاً')}</p>
            <p>{space.about}</p>
          </div>
          <div className={x.ticketBody}>
            <p className={x.whenLine}>
              <Icon name="clock" size={16} />
              {gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}، {range(start, hours)}
            </p>
            <Stepper label="قهوة" note={`${credit(COFFEE_COST)} للكوب`} value={addons.coffee} max={6} step={1} onChange={(coffee) => setAddons((a) => ({ ...a, coffee }))} />
            <Stepper label="صفحات الطباعة" note={`${credit(PRINT_COST)} لكل 10 صفحات`} value={addons.pages} max={100} step={10} onChange={(n) => setAddons((a) => ({ ...a, pages: n }))} />
            {space.kind === 'room' ? (
              <Stepper label="ضيوف" note={`${credit(GUEST_COST)} للضيف`} value={guests} max={space.seats - 1} step={1} onChange={(n) => setAddons((a) => ({ ...a, guests: n }))} />
            ) : (
              <p className={x.hint}>استضافة الضيوف متاحة في غرف الاجتماعات فقط.</p>
            )}
            <label className={s.field}>
              <span>الحجز باسم (اختياري)</span>
              <input className={s.input} value={holder} maxLength={60} onChange={(e) => setHolder(e.target.value)} />
            </label>
          </div>
          <div className={x.total}>
            <div>
              <span>الإجمالي</span>
              <strong>{credit(cost)}</strong>
            </div>
            <div>
              <span>رصيدك بعد الحجز</span>
              <span className={s.num}>{fmt(Math.max(0, wallet.credits - cost))}</span>
            </div>
            {problem && <p className={x.error} role="alert">{problem}</p>}
            {(clash.length > 0 || own || isPast(start)) && suggestion !== undefined && (
              <button type="button" className={x.btn} onClick={() => setStart(suggestion)}>أقرب وقت {timeLabel(suggestion * 60)}</button>
            )}
            {cost > wallet.credits && <Link to={href('plans')} go={() => go('plans')} className={x.textLink}>اشحن الرصيد</Link>}
            <button type="button" className={x.btnPrimary} disabled={!!problem || pending} onClick={confirmBooking}>
              {pending ? 'جارٍ الحجز…' : 'احجز'}
            </button>
          </div>
        </aside>
      </div>
    );
  };

  const bookingDetail = (b: Booking) => {
    const p = spaceOf(b.spaceId);
    const r = refundFor(b, now);
    return (
      <div className={x.page}>
        <Link to={href('bookings')} go={() => go('bookings')} className={`${x.textLink} ${x.noPrint}`}>
          <Icon name="arrowR" size={16} /> كل الحجوزات
        </Link>
        <div className={x.confirm}>
          <article className={x.paper} data-paper="">
            <div className={x.paperBody}>
              <h1>تأكيد حجز: {p?.name}</h1>
              <dl className={x.lines}>
                <div><dt>الإضافات</dt><dd>{[b.coffee && `قهوة ${b.coffee}`, b.pages && `طباعة ${arCount(b.pages, 'صفحة', 'صفحتان', 'صفحات', 'صفحة')}`, b.guests && `ضيوف ${b.guests}`].filter(Boolean).join('، ') || 'بدون'}</dd></div>
                {b.name && <div><dt>باسم</dt><dd className={x.who}>{b.name}</dd></div>}
                <div><dt>المدفوع</dt><dd>{credit(b.cost)}</dd></div>
              </dl>
              {b.cancelled && <p className={x.stamp}>ملغى · المسترد {credit(b.refund)}</p>}
              <h2>سياسة الإلغاء</h2>
              <ul className={x.rules}>
                {RULES.map((t, i) => {
                  const here = !b.cancelled && r.tier === i;
                  return (
                    <li key={t} className={here ? x.ruleOn : ''}>
                      {t}
                      {here && <span> (ينطبق الآن)</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
            <TitleBlock
              cells={[
                [b.cancelled ? 'الرمز' : 'رمز الدخول', <bdi dir="ltr" className={x.codeText}>{b.id}</bdi>],
                ['اليوم', gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })],
                ['الوقت', range(b.start, b.hours)],
              ]}
            />
          </article>
          <div className={x.side}>
            <button type="button" className={x.btn} onClick={(e) => printPaper(e.currentTarget.closest(`.${x.confirm}`)!.querySelector('article')!)}>
              <Icon name="printer" size={16} />
              طباعة
            </button>
            <Link to={href('map', b.spaceId)} go={() => go('map', b.spaceId)} className={x.btn}>احجز مجدداً</Link>
            {!b.cancelled && (
              <>
                <button type="button" className={x.btn} onClick={() => copyBooking(b)}>نسخ للواتساب</button>
                <button type="button" className={x.btn} onClick={() => addToCalendar(b)}>إضافة للتقويم</button>
                <button type="button" className={x.btnDanger} disabled={r.tier < 0} onClick={() => setCancelId(b.id)}>
                  {r.tier < 0 ? 'بدأ الحجز ولا يمكن إلغاؤه' : 'إلغاء الحجز'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  const bookingsPage = () => {
    if (param) {
      const b = bookings.find((v) => v.id === param);
      return b ? bookingDetail(b) : (
        <Missing text="لا يوجد حجز بهذا الرمز.">
          <Link to={href('bookings')} go={() => go('bookings')} className={x.btnPrimary}>كل الحجوزات</Link>
        </Missing>
      );
    }
    const ended = (b: Booking) => startsAt(b.date, b.start) + b.hours * 3_600_000 <= now;
    const group = bookings
      .filter((b) => (filter === 'cancelled' ? b.cancelled : !b.cancelled && (filter === 'past') === ended(b)))
      .sort((a, b) => (filter === 'next' ? 1 : -1) * (startsAt(a.date, a.start) - startsAt(b.date, b.start)));
    const rows = group.filter((b) => `${spaceOf(b.spaceId)?.name} ${b.id} ${b.name ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));
    return (
      <div className={x.page}>
        <h1>حجوزاتي</h1>
        <div className={x.tools}>
          <div className={x.toggle} role="group" aria-label="تصفية الحجوزات">
            {([['next', 'القادمة'], ['past', 'السابقة'], ['cancelled', 'الملغاة']] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="المساحة أو الرمز أو الاسم" aria-label="بحث في الحجوزات" />
        </div>
        {rows.length === 0 ? (
          <div className={x.empty}>
            {query ? (
              <>
                <p>لا نتائج للبحث «{query}».</p>
                <button type="button" className={x.btn} onClick={() => setQuery('')}>امسح البحث</button>
              </>
            ) : (
              <>
                <p>لا حجوزات</p>
                <Link to={href('map')} go={() => go('map')} className={x.btnPrimary}>احجز</Link>
              </>
            )}
          </div>
        ) : (
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                <tr><th className={x.hideSm}>الرمز</th><th>المساحة</th><th>اليوم</th><th>الوقت</th><th>النقاط</th></tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id}>
                    <td className={`${x.hideSm} ${s.num}`}>{b.id}</td>
                    <td>
                      <Link to={href('bookings', b.id)} go={() => go('bookings', b.id)} className={x.cellLink}>{spaceOf(b.spaceId)?.name}</Link>
                      {b.name && <small className={x.who}>{b.name}</small>}
                    </td>
                    <td>{gDate(b.date, { day: 'numeric', month: 'long' })}</td>
                    <td>{range(b.start, b.hours)}{b.cancelled && <small>ملغى</small>}</td>
                    <td className={s.num}>{b.cost}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className={x.hideSm} />
                  <td colSpan={3}>مجموع النقاط المعروضة</td>
                  <td className={s.num}>{rows.reduce((sum, b) => sum + b.cost, 0)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    );
  };

  const passPage = () => (
    <div className={x.page}>
      <h1>دخول يومي</h1>
      <p className={x.lead}>{timeLabel(OPEN * 60)} إلى {timeLabel(CLOSE * 60)} · قهوة · {sar(PASS_SAR)} شامل ضريبة 15% أو {credit(PASS_CREDITS)}</p>
      <div className={x.split}>
        <form className={x.form} onSubmit={submitPass} noValidate>
          <label className={s.field}>
            <span>اسم الزائر</span>
            <input className={s.input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={!!errors.name} />
            {errors.name && <em className={x.error}>{errors.name}</em>}
          </label>
          <label className={s.field}>
            <span>رقم الجوال</span>
            <input className={s.input} dir="ltr" inputMode="numeric" maxLength={10} placeholder="05XXXXXXXX" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '') })} aria-invalid={!!errors.mobile} />
            {errors.mobile && <em className={x.error}>{errors.mobile}</em>}
          </label>
          <label className={s.field}>
            <span>يوم الزيارة</span>
            <select className={s.input} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-invalid={!!errors.date}>
              {Array.from({ length: 15 }, (_, i) => addDays(today, i)).filter((d) => d >= firstDate).map((d) => (
                <option key={d} value={d}>{dayOption(d)}</option>
              ))}
            </select>
            {errors.date && <em className={x.error}>{errors.date}</em>}
          </label>
          <label className={s.field}>
            <span>طريقة الدفع</span>
            <select className={s.input} value={form.pay} onChange={(e) => setForm({ ...form, pay: e.target.value as Pass['pay'] })}>
              <option value="sar">بطاقة: {sar(PASS_SAR)}</option>
              <option value="credits">من الرصيد: {credit(PASS_CREDITS)}</option>
            </select>
            {errors.pay && <em className={x.error}>{errors.pay}</em>}
          </label>
          <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإصدار…' : 'أصدر التصريح'}</button>
        </form>
        <div>
          <h2>التصاريح</h2>
          {passes.length === 0 ? (
            <div className={x.empty}><p>لا توجد تصاريح</p></div>
          ) : (
            <ul className={x.passes}>
              {passes.map((p) => (
                <li key={p.id} className={x.paper} data-paper="">
                  <div className={x.paperBody}>
                    <b className={x.who}>{p.name}</b>
                    <span dir={p.mobile ? 'ltr' : undefined} className={x.mobile}>{p.mobile || 'بدون جوال'}</span>
                    <div className={`${x.actions} ${x.noPrint}`}>
                      <button type="button" className={x.btn} onClick={(e) => printPaper(e.currentTarget)}>
                        <Icon name="printer" size={16} />
                        طباعة
                      </button>
                      {p.date > today ? (
                        <button type="button" className={x.btnDanger} onClick={() => setPassId(p.id)}>إلغاء التصريح</button>
                      ) : (
                        <span className={x.hint}>{p.date === today ? 'لا يلغى في يوم الزيارة' : 'منتهٍ'}</span>
                      )}
                    </div>
                  </div>
                  <TitleBlock
                    cells={[
                      ['رمز الدخول', <bdi dir="ltr" className={x.codeText}>{p.id}</bdi>],
                      ['التاريخ', gDate(p.date, { weekday: 'long', day: 'numeric', month: 'long' })],
                      ['الساعة', range(OPEN, CLOSE - OPEN)],
                    ]}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );

  const statement = () => {
    let balance = wallet.credits - wallet.log.reduce((sum, l) => sum + l.delta, 0);
    return [...wallet.log].reverse().map((l) => ({ ...l, balance: (balance += l.delta) }));
  };

  const plansPage = () => (
    <div className={x.page}>
      <h1>الباقات والرصيد</h1>
      <section className={x.paper} data-paper="" aria-labelledby="mq-statement">
        <div className={x.paperHead}>
          <h2 id="mq-statement">كشف الرصيد، باقة {plan.name}</h2>
          <div className={`${x.actions} ${x.noPrint}`}>
            <button type="button" className={x.btn} onClick={(e) => printPaper(e.currentTarget)}>
              <Icon name="printer" size={16} />
              طباعة
            </button>
            <button type="button" className={x.btn} onClick={exportCsv} disabled={!wallet.log.length}>تصدير CSV</button>
          </div>
        </div>
        {wallet.log.length === 0 ? (
          <div className={x.empty}><p>لا حركات</p></div>
        ) : (
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.ledger}`}>
              <thead>
                <tr><th>التاريخ</th><th>البيان</th><th>وارد</th><th>منصرف</th><th>الرصيد</th></tr>
              </thead>
              <tbody>
                {statement().map((l) => (
                  <tr key={l.id}>
                    <td>{gDate(l.date, { day: 'numeric', month: 'short' })}</td>
                    <td>{l.label}</td>
                    <td className={s.num}>{l.delta > 0 ? l.delta : ''}</td>
                    <td className={s.num}>{l.delta < 0 ? -l.delta : ''}</td>
                    <td className={s.num}>{l.balance}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>الرصيد الختامي</td>
                  <td className={`${x.closing} ${s.num}`}>{wallet.credits}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <h2>الباقات</h2>
      <div className={x.tableWrap}>
        <table className={`${x.table} ${x.compare}`}>
          <thead>
            <tr>
              <td />
              {PLANS.map((p) => (
                <th key={p.id} scope="col" className={wallet.plan === p.id ? x.colOn : ''}>{p.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">السعر شهرياً</th>
              {PLANS.map((p) => <td key={p.id}>{sar(p.price)}</td>)}
            </tr>
            <tr>
              <th scope="row">الرصيد كل شهر</th>
              {PLANS.map((p) => <td key={p.id}>{credit(p.credits)}</td>)}
            </tr>
            {[0, 1, 2].map((i) => (
              <tr key={i}>
                <th scope="row">{['أيام الدخول', 'القهوة', 'الحجز المسبق'][i]}</th>
                {PLANS.map((p) => <td key={p.id}>{p.perks[i]}</td>)}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              {PLANS.map((p) => (
                <td key={p.id}>
                  <button type="button" className={wallet.plan === p.id ? x.btn : x.btnPrimary} disabled={wallet.plan === p.id ? !wallet.nextPlan : wallet.nextPlan === p.id} onClick={() => (wallet.plan === p.id ? setWallet((w) => ({ ...w, nextPlan: undefined })) : setBuy({ kind: 'plan', id: p.id }))}>
                    {wallet.plan === p.id ? (wallet.nextPlan ? 'ابقَ عليها' : 'باقتك الحالية') : wallet.nextPlan === p.id ? `تبدأ ${gDate(wallet.renewsOn)}` : `انتقل إلى ${p.name}`}
                  </button>
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className={x.hint}>ساعة المكتب نقطة، الكابينة نقطتان، الغرف من 3 إلى 6 نقاط.</p>

      <h2>شحن إضافي</h2>
      <ul className={x.packs}>
        {PACKS.map((p) => (
          <li key={p.id}>
            <b>{credit(p.credits)}</b>
            <span>{sar(p.price)}</span>
            <button type="button" className={x.btn} onClick={() => setBuy({ kind: 'pack', id: p.id })}>شحن</button>
          </li>
        ))}
      </ul>
    </div>
  );

  const nextCount = active.filter((b) => startsAt(b.date, b.start) + b.hours * 3_600_000 > now).length;

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('map')} go={() => go('map')} className={x.brand}>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M3 3h26v26H19M13 29H3V3M3 16h11V3" />
            <rect x="19" y="10" width="6" height="6" />
          </svg>
          مقر
        </Link>
        <nav aria-label="أقسام الموقع" className={x.nav}>
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <span>{n.label}</span>
              {n.id === 'bookings' && nextCount > 0 && <span className={s.num}>({nextCount})</span>}
            </Link>
          ))}
        </nav>
        <Link to={href('plans')} go={() => go('plans')} className={x.credits}>
          <span>الرصيد</span>
          <b className={s.num}>{wallet.credits}</b>
        </Link>
      </header>

      <main>
        {page === 'map' && mapPage()}
        {page === 'bookings' && bookingsPage()}
        {page === 'daypass' && passPage()}
        {page === 'plans' && plansPage()}
      </main>

      {toCancel && (
        <Dialog title="إلغاء الحجز" onClose={() => setCancelId('')}>
          <p>
            {spaceOf(toCancel.spaceId)?.name}، {gDate(toCancel.date)}، {range(toCancel.start, toCancel.hours)}.
          </p>
          <p>
            يعود إلى رصيدك {credit(refundFor(toCancel, now).amount)} من أصل {credit(toCancel.cost)}.
          </p>
          <div className={x.actions}>
            <button type="button" className={x.btnDanger} onClick={cancel}>إلغاء الحجز</button>
            <button type="button" className={x.btn} onClick={() => setCancelId('')}>رجوع</button>
          </div>
        </Dialog>
      )}
      {item && (
        <Dialog title={itemName} onClose={() => setBuy(null)}>
          <dl className={x.invoice}>
            <div><dt>المبلغ قبل الضريبة</dt><dd>{sar(item.price / 1.15, 2)}</dd></div>
            <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(item.price - item.price / 1.15, 2)}</dd></div>
            <div><dt>الإجمالي</dt><dd>{sar(item.price, 2)}</dd></div>
          </dl>
          {buy?.kind === 'plan' && <p className={x.hint}>تبدأ {gDate(wallet.renewsOn)}</p>}
          <div className={x.actions}>
            <button type="button" className={x.btnPrimary} disabled={pending} onClick={purchase}>{pending ? 'جارٍ التنفيذ…' : 'أكّد'}</button>
            <button type="button" className={x.btn} onClick={() => setBuy(null)}>رجوع</button>
          </div>
        </Dialog>
      )}
      {passes.some((p) => p.id === passId) && (
        <Dialog title="إلغاء التصريح" onClose={() => setPassId('')}>
          <p>{passes.find((p) => p.id === passId)?.name}</p>
          <div className={x.actions}>
            <button type="button" className={x.btnDanger} onClick={() => passes.filter((p) => p.id === passId).forEach(cancelPass)}>إلغاء التصريح</button>
            <button type="button" className={x.btn} onClick={() => setPassId('')}>رجوع</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
