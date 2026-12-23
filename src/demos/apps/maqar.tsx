import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/reem-kufi/700.css';
import x from './maqar.module.css';
import { useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import { arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';

const pages = ['map', 'bookings', 'daypass', 'plans'] as const;
type Page = (typeof pages)[number];
const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'map', label: 'المخطط', icon: 'map' },
  { id: 'bookings', label: 'حجوزاتي', icon: 'calendar' },
  { id: 'daypass', label: 'تصريح يومي', icon: 'tag' },
  { id: 'plans', label: 'الباقات والرصيد', icon: 'wallet' },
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
  { id: 'R1', kind: 'room', name: 'غرفة النخيل', x: 20, y: 20, w: 220, h: 150, rate: 6, seats: 8, about: 'شاشة عرض وسبورة وطاولة مستطيلة.' },
  { id: 'R2', kind: 'room', name: 'غرفة الواحة', x: 252, y: 20, w: 160, h: 150, rate: 4, seats: 5, about: 'شاشة للمكالمات المرئية وعزل صوتي.' },
  { id: 'R3', kind: 'room', name: 'غرفة الكثيب', x: 424, y: 20, w: 130, h: 150, rate: 3, seats: 4, about: 'طاولة دائرية للنقاش السريع.' },
  { id: 'B1', kind: 'booth', name: 'كابينة الهدوء 1', x: 700, y: 210, w: 76, h: 68, rate: 2, seats: 1, about: 'كابينة معزولة للمكالمات.' },
  { id: 'B2', kind: 'booth', name: 'كابينة الهدوء 2', x: 700, y: 292, w: 76, h: 68, rate: 2, seats: 1, about: 'كابينة معزولة مع مصدر كهرباء.' },
  desk(1, 60, 254, 'بجوار النافذة الغربية.'),
  desk(2, 130, 254, 'شاشة إضافية مثبتة.'),
  desk(3, 200, 254, 'قريب من ركن القهوة.'),
  desk(4, 60, 310, 'بجوار النافذة الغربية.'),
  desk(5, 130, 310, 'مكتب قابل لرفع الارتفاع.'),
  desk(6, 200, 310, 'مقبس شبكة سلكية.'),
  desk(7, 370, 254, 'منطقة العمل الصامت.'),
  desk(8, 440, 254, 'منطقة العمل الصامت.'),
  desk(9, 510, 254, 'شاشة إضافية مثبتة.'),
  desk(10, 370, 310, 'منطقة العمل الصامت.'),
  desk(11, 440, 310, 'مكتب قابل لرفع الارتفاع.'),
  desk(12, 510, 310, 'إضاءة طبيعية من الشمال.'),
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
}
interface Pass {
  id: string;
  name: string;
  mobile: string;
  date: string;
  pay: 'sar' | 'credits';
}

const seedBookings = (): Booking[] => {
  const t = todayIso();
  const b = (id: string, spaceId: string, date: string, start: number, hours: number, cost: number): Booking => ({
    id, spaceId, date, start, hours, cost, coffee: 0, pages: 0, guests: 0, cancelled: false, refund: 0,
  });
  return [
    b('MQ-4182', 'R2', addDays(t, 3), 10, 2, 8),
    b('MQ-4177', 'D5', addDays(t, 1), 9, 4, 4),
    b('MQ-4093', 'B1', addDays(t, -4), 13, 1, 2),
    { ...b('MQ-4051', 'R1', addDays(t, -9), 15, 2, 12), cancelled: true, refund: 12 },
  ];
};
const seedWallet = (): Wallet => ({
  plan: 'flex',
  credits: 34,
  log: [
    { id: 'l2', date: addDays(todayIso(), -2), label: 'حجز غرفة الواحة', delta: -8 },
    { id: 'l1', date: addDays(todayIso(), -12), label: 'رصيد باقة مرنة', delta: 40 },
  ],
});

const PLANS = [
  { id: 'light', name: 'خفيفة', price: 290, credits: 18, perks: ['دخول في أيام العمل', 'قهوة بالرصيد', 'حجز قبل 7 أيام'] },
  { id: 'flex', name: 'مرنة', price: 590, credits: 40, perks: ['دخول طوال الأسبوع', 'خزانة شخصية', 'حجز قبل 14 يوماً'] },
  { id: 'team', name: 'فريق', price: 1450, credits: 110, perks: ['حتى 4 أعضاء', 'أولوية في غرف الاجتماعات', 'عنوان بريدي للفريق'] },
];
const PACKS = [
  { id: 'p10', credits: 10, price: 160 },
  { id: 'p25', credits: 25, price: 370 },
  { id: 'p50', credits: 50, price: 690 },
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

function Bars({ code }: { code: string }) {
  let h = hash(code);
  let at = 0;
  const bars = Array.from({ length: 34 }, (_, i) => {
    h = Math.imul(h ^ (i + 7), 16777619) >>> 0;
    const w = 2 + (h % 4);
    const bar = <rect key={i} x={at} y={0} width={w} height={44} />;
    at += w + 3;
    return bar;
  });
  return (
    <svg className={x.bars} viewBox={`0 0 ${at} 44`} role="img" aria-label={`رمز الدخول ${code}`} preserveAspectRatio="none">
      {bars}
    </svg>
  );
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
          <pattern id="mq-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" className={x.gridLine} />
          </pattern>
          <pattern id="mq-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" className={x.hatchBg} />
            <rect width="3" height="8" className={x.hatchInk} />
          </pattern>
        </defs>
        <rect width="800" height="420" fill="url(#mq-grid)" />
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
              className={`${x.space} ${x[st]} ${on ? x.picked : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${p.name}، ${STATUS_LABEL[st]}`}
              onClick={() => onPick(p.id)}
              onKeyDown={(e) => key(e, p.id)}
            >
              <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={p.kind === 'booth' ? 22 : 6} fill={st === 'busy' ? 'url(#mq-hatch)' : undefined} />
              {p.kind === 'room' && (
                <rect className={x.table} x={cx - p.w * 0.25} y={cy + 16} width={p.w * 0.5} height={30} rx={p.id === 'R3' ? 15 : 4} />
              )}
              <rect className={x.plate} x={cx - (p.kind === 'room' ? 52 : 25)} y={cy - (p.kind === 'room' ? 36 : 19)} width={p.kind === 'room' ? 104 : 50} height={38} rx="4" />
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
      <div className={s.empty}>
        <p>{text}</p>
        {children}
      </div>
    </div>
  );
}

export default function Maqar() {
  const { page, param, go, href } = useRoute('maqar', pages, pages[0]);
  const [bookings, setBookings] = usePersisted<Booking[]>('maqar:bookings', seedBookings);
  const [wallet, setWallet] = usePersisted<Wallet>('maqar:wallet', seedWallet);
  const [passes, setPasses] = usePersisted<Pass[]>('maqar:passes', []);
  const [toast, show] = useToast();
  const [pending, run] = usePending();

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  /* local calendar day, to match nowHour and startsAt (todayIso is UTC) */
  const today = new Date(now - new Date(now).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const nowHour = new Date(now).getHours();
  const firstDate = nowHour >= CLOSE - 1 ? addDays(today, 1) : today;

  const [date, setDate] = useState(firstDate);
  const [start, setStart] = useState(() => {
    const h = new Date().getHours();
    return h >= CLOSE - 1 || h < OPEN ? 10 : h;
  });
  const [hours, setHours] = useState(2);
  const [addons, setAddons] = useState<Addons>({ coffee: 0, pages: 0, guests: 0 });
  const [pick, setPick] = useState({ at: '', id: '' });
  const [view, setView] = useState<'map' | 'list'>('map');

  /* محاكاة حركة الأعضاء في الساعة الحالية */
  const [live, setLive] = useState(true);
  const [walkIns, setWalkIns] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const isOpen = nowHour >= OPEN && nowHour < CLOSE;
  useEffect(() => {
    if (!live || !isOpen || page !== 'map') return;
    const t = setTimeout(() => {
      const id = SPACES[(tick * 7 + 5) % SPACES.length].id;
      setWalkIns((w) => (w.includes(id) ? w.filter((v) => v !== id) : [...w.slice(-3), id]));
      setTick((n) => n + 1);
    }, 4500);
    return () => clearTimeout(t);
  }, [live, isOpen, page, tick]);

  const [cancelId, setCancelId] = useState('');
  const [filter, setFilter] = useState<'next' | 'past' | 'cancelled'>('next');
  const [query, setQuery] = useState('');
  const [buy, setBuy] = useState<{ kind: 'plan' | 'pack'; id: string } | null>(null);
  const [form, setForm] = useState({ name: '', mobile: '', date: firstDate, pay: 'sar' as Pass['pay'] });
  const [errors, setErrors] = useState<{ name?: string; mobile?: string; date?: string; pay?: string }>({});

  const current = NAV.find((n) => n.id === page);
  useTitle(`${current?.label} — مقر`);

  const sel = pick.at === param && pick.id ? pick.id : page === 'map' && param ? param : 'D3';
  const space = spaceOf(sel) ?? SPACES[0];
  const active = bookings.filter((b) => !b.cancelled);

  const isPast = (h: number) => startsAt(date, h) + 3_600_000 <= now;
  const statusAt = (id: string, h: number): Status => {
    if (active.some((b) => b.spaceId === id && b.date === date && h >= b.start && h < b.start + b.hours)) return 'mine';
    if (date === today && h === nowHour && walkIns.includes(id)) return 'busy';
    return othersBusy(id, date, h) ? 'busy' : 'free';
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
  const problem = isPast(start)
    ? 'هذا الوقت مضى. اختر ساعة لاحقة أو يوماً آخر.'
    : start + hours > CLOSE
      ? `المقر يغلق الساعة ${timeLabel(CLOSE * 60)}. قلّل المدة أو ابدأ أبكر.`
      : own
        ? `لديك حجز آخر في هذا الوقت (${spaceOf(own.spaceId)?.name}، ${range(own.start, own.hours)}).`
        : clash.length
          ? `تعارض: ${space.name} محجوز عند ${clash.map((h) => timeLabel(h * 60)).join(' و')}.`
          : cost > wallet.credits
            ? `رصيدك ${credit(wallet.credits)} ولا يكفي. اشحن رصيدك أو قلّل الإضافات.`
            : '';
  const suggestion = HOURS.filter((h) => fits(space.id, h, hours) && !active.some((b) => b.date === date && h < b.start + b.hours && b.start < h + hours)).sort(
    (a, b) => Math.abs(a - start) - Math.abs(b - start),
  )[0];

  const choose = (id: string) => setPick({ at: param, id });
  const tapHour = (h: number) => {
    if (h > start && h < start + MAX_HOURS && fits(space.id, start, h - start + 1)) setHours(h - start + 1);
    else {
      setStart(h);
      setHours(1);
    }
  };

  const spend = (label: string, delta: number) =>
    setWallet((w) => ({ ...w, credits: w.credits + delta, log: [{ id: uid(), date: todayIso(), label, delta }, ...w.log] }));

  const confirmBooking = () => {
    if (problem) return;
    const id = `MQ-${4200 + bookings.length}`;
    run(() => {
      setBookings((list) => [{ id, spaceId: space.id, date, start, hours, coffee: addons.coffee, pages: addons.pages, guests, cost, cancelled: false, refund: 0 }, ...list]);
      spend(`حجز ${space.name}`, -cost);
      setAddons({ coffee: 0, pages: 0, guests: 0 });
      show('تم تأكيد الحجز');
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
    setPasses((list) => list.filter((v) => v.id !== p.id));
    if (p.pay === 'credits') spend('استرداد تصريح يومي', PASS_CREDITS);
    show(p.pay === 'credits' ? 'أُلغي التصريح وعاد الرصيد' : 'أُلغي التصريح، والاسترداد تجريبي');
  };

  const item = buy?.kind === 'plan' ? PLANS.find((p) => p.id === buy.id) : PACKS.find((p) => p.id === buy?.id);
  const itemName = item ? ('name' in item ? `باقة ${item.name}` : `شحن ${credit(item.credits)}`) : '';
  const purchase = () => {
    if (!item || !buy) return;
    run(() => {
      spend(itemName, item.credits);
      if (buy.kind === 'plan') setWallet((w) => ({ ...w, plan: buy.id }));
      setBuy(null);
      show(`أضيف إلى رصيدك: ${credit(item.credits)}`);
    });
  };

  const freeNow = SPACES.filter((p) => shownAt(p.id) === 'free').length;

  const dayOption = (d: string) => `${d === today ? 'اليوم، ' : ''}${gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}`;

  const mapPage = () => {
    if (param && !spaceOf(param))
      return (
        <Missing text="لا توجد مساحة بهذا الرمز.">
          <Link to={href('map')} go={() => go('map')} className={s.btnPrimary}>العودة إلى المخطط</Link>
        </Missing>
      );
    return (
      <div className={x.booking}>
        <section className={x.main} aria-labelledby="mq-title">
          <div className={x.head}>
            <div>
              <h1 id="mq-title">اختر مقعدك من المخطط</h1>
              <p>
                <span className={s.num}>{freeNow}</span> من <span className={s.num}>{SPACES.length}</span> مساحة متاحة عند {timeLabel(start * 60)}
              </p>
            </div>
            <div className={x.live}>
              <span className={`${x.dot} ${live && isOpen ? x.dotOn : ''}`} aria-hidden="true" />
              <span>{!isOpen ? 'المقر مغلق الآن' : live ? 'محاكاة الإشغال تعمل' : 'المحاكاة متوقفة'}</span>
              <button type="button" className={s.btn} onClick={() => setLive((v) => !v)} disabled={!isOpen} aria-label={live ? 'إيقاف المحاكاة' : 'تشغيل المحاكاة'}>
                <Icon name={live ? 'pause' : 'play'} size={16} />
              </button>
            </div>
          </div>

          <div className={x.when}>
            <label className={s.field}>
              <span>اليوم</span>
              <select className={s.input} value={date} onChange={(e) => setDate(e.target.value)}>
                {Array.from({ length: 10 }, (_, i) => addDays(firstDate, i)).map((d) => (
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

          <div className={x.mapBar}>
            <ul className={x.legend}>
              <li><i className={x.kFree} />متاح</li>
              <li><i className={x.kBusy} />محجوز</li>
              <li><i className={x.kMine} />حجزك</li>
            </ul>
            <div className={x.toggle} role="group" aria-label="طريقة العرض">
              <button type="button" aria-pressed={view === 'map'} onClick={() => setView('map')}>مخطط</button>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>قائمة</button>
            </div>
          </div>

          {view === 'map' ? (
            <FloorMap hour={start} selected={space.id} statusOf={shownAt} onPick={choose} />
          ) : (
            <ul className={x.list}>
              {SPACES.map((p) => {
                const st = shownAt(p.id);
                return (
                  <li key={p.id}>
                    <button type="button" aria-pressed={space.id === p.id} onClick={() => choose(p.id)}>
                      <b>{p.name}</b>
                      <span>{KIND_LABEL[p.kind]}، {credit(p.rate)} للساعة</span>
                      <em className={x[`t_${st}`]}>{STATUS_LABEL[st]}</em>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className={x.timeline}>
            <h2>جدول {space.name}</h2>
            <p>اضغط ساعة البداية، ثم ساعة لاحقة لتمديد الحجز.</p>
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
                      className={`${x.slot} ${x[`s_${st}`]} ${inRange ? x.inRange : ''} ${inRange && st === 'busy' ? x.clash : ''}`}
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
              <button type="button" className={s.btn} onClick={() => setStart(suggestion)}>أقرب وقت متاح: {timeLabel(suggestion * 60)}</button>
            )}
            {cost > wallet.credits && <Link to={href('plans')} go={() => go('plans')} className={x.textLink}>اشحن الرصيد</Link>}
            <button type="button" className={s.btnPrimary} disabled={!!problem || pending} onClick={confirmBooking}>
              {pending ? 'جارٍ التأكيد…' : 'تأكيد الحجز'}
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
        <Link to={href('bookings')} go={() => go('bookings')} className={x.textLink}>
          <Icon name="arrowR" size={16} /> كل الحجوزات
        </Link>
        <h1>{p?.name}</h1>
        <div className={x.pass}>
          <dl>
            <div><dt>الرمز</dt><dd className={s.num}>{b.id}</dd></div>
            <div><dt>اليوم</dt><dd>{gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })}</dd></div>
            <div><dt>الوقت</dt><dd>{range(b.start, b.hours)}</dd></div>
            <div><dt>الإضافات</dt><dd>قهوة <span className={s.num}>{b.coffee}</span>، طباعة <span className={s.num}>{b.pages}</span>، ضيوف <span className={s.num}>{b.guests}</span></dd></div>
            <div><dt>المدفوع</dt><dd>{credit(b.cost)}</dd></div>
          </dl>
          {b.cancelled ? <p className={x.stamp}>ملغى، المسترد: <span className={s.num}>{b.refund}</span></p> : <Bars code={b.id} />}
        </div>
        <h2>سياسة الإلغاء</h2>
        <ul className={x.rules}>
          {RULES.map((t, i) => {
            const here = !b.cancelled && r.tier === i;
            return (
              <li key={t} className={here ? x.ruleOn : ''}>
                {t}
                {here && <b>ينطبق الآن</b>}
              </li>
            );
          })}
        </ul>
        <div className={s.row}>
          <Link to={href('map', b.spaceId)} go={() => go('map', b.spaceId)} className={s.btn}>احجز المساحة مجدداً</Link>
          {!b.cancelled && (
            <button type="button" className={s.btnDanger} disabled={r.tier < 0} onClick={() => setCancelId(b.id)}>
              {r.tier < 0 ? 'بدأ الحجز ولا يمكن إلغاؤه' : 'إلغاء الحجز'}
            </button>
          )}
        </div>
      </div>
    );
  };

  const bookingsPage = () => {
    if (param) {
      const b = bookings.find((v) => v.id === param);
      return b ? bookingDetail(b) : (
        <Missing text="لا يوجد حجز بهذا الرمز.">
          <Link to={href('bookings')} go={() => go('bookings')} className={s.btnPrimary}>كل الحجوزات</Link>
        </Missing>
      );
    }
    const ended = (b: Booking) => startsAt(b.date, b.start) + b.hours * 3_600_000 <= now;
    const group = bookings
      .filter((b) => (filter === 'cancelled' ? b.cancelled : !b.cancelled && (filter === 'past') === ended(b)))
      .sort((a, b) => (filter === 'next' ? 1 : -1) * (startsAt(a.date, a.start) - startsAt(b.date, b.start)));
    const rows = group.filter((b) => `${spaceOf(b.spaceId)?.name} ${b.id}`.toLowerCase().includes(query.trim().toLowerCase()));
    return (
      <div className={x.page}>
        <h1>حجوزاتي</h1>
        <div className={x.tools}>
          <div className={x.toggle} role="group" aria-label="تصفية الحجوزات">
            {([['next', 'القادمة'], ['past', 'السابقة'], ['cancelled', 'الملغاة']] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم المساحة أو الرمز" aria-label="بحث في الحجوزات" />
        </div>
        {rows.length === 0 ? (
          <div className={s.empty}>
            {query ? (
              <>
                <p>لا نتائج للبحث «{query}».</p>
                <button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>
              </>
            ) : (
              <>
                <p>لا توجد حجوزات هنا.</p>
                <Link to={href('map')} go={() => go('map')} className={s.btnPrimary}>احجز من المخطط</Link>
              </>
            )}
          </div>
        ) : (
          <ul className={x.rows}>
            {rows.map((b) => (
              <li key={b.id}>
                <Link to={href('bookings', b.id)} go={() => go('bookings', b.id)} className={x.rowLink}>
                  <span className={x.stub}>
                    <b className={s.num}>{new Date(`${b.date}T00:00:00`).getDate()}</b>
                    <small>{gDate(b.date, { month: 'long' })}</small>
                  </span>
                  <span className={x.rowText}>
                    <b>{spaceOf(b.spaceId)?.name}</b>
                    <span>{range(b.start, b.hours)}</span>
                    <span>{credit(b.cost)}{b.cancelled ? '، ملغى' : ''}</span>
                  </span>
                  <Icon name="chevL" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const passPage = () => (
    <div className={x.page}>
      <h1>تصريح يوم كامل</h1>
      <p className={x.lead}>مقعد مرن من {timeLabel(OPEN * 60)} حتى {timeLabel(CLOSE * 60)} مع كوب قهوة. السعر {sar(PASS_SAR)} شامل ضريبة 15%، أو {credit(PASS_CREDITS)}.</p>
      <div className={x.split}>
        <form className={x.panel} onSubmit={submitPass} noValidate>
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
              <option value="sar">بطاقة (تجريبي): {sar(PASS_SAR)}</option>
              <option value="credits">من الرصيد: {credit(PASS_CREDITS)}</option>
            </select>
            {errors.pay && <em className={x.error}>{errors.pay}</em>}
          </label>
          <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإصدار…' : 'أصدر التصريح'}</button>
        </form>
        <div>
          <h2>تصاريحك</h2>
          {passes.length === 0 ? (
            <div className={s.empty}><p>لم تصدر أي تصريح بعد. املأ النموذج ليظهر هنا برمز الدخول.</p></div>
          ) : (
            <ul className={x.passes}>
              {passes.map((p) => (
                <li key={p.id} className={x.pass}>
                  <div className={s.spread}>
                    <b>{p.name}</b>
                    <span className={s.num}>{p.id}</span>
                  </div>
                  <span>{gDate(p.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                  <Bars code={p.id} />
                  <button type="button" className={s.btnDanger} disabled={p.date <= today} onClick={() => cancelPass(p)}>
                    {p.date <= today ? 'لا يلغى في يوم الزيارة' : 'إلغاء التصريح'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );

  const plansPage = () => (
    <div className={x.page}>
      <h1>الباقات والرصيد</h1>
      <div className={x.balance}>
        <div>
          <span>رصيدك الحالي</span>
          <strong className={s.num}>{wallet.credits}</strong>
          <span>نقطة، على الباقة ال{PLANS.find((p) => p.id === wallet.plan)?.name}</span>
        </div>
        <p>نقطة واحدة تساوي ساعة على مكتب. غرف الاجتماعات من {credit(3)} إلى {credit(6)} للساعة.</p>
      </div>
      <ul className={x.plans}>
        {PLANS.map((p) => (
          <li key={p.id} className={wallet.plan === p.id ? x.planOn : ''}>
            <h2>{p.name}</h2>
            <p className={x.price}>{sar(p.price)} <small>شهرياً</small></p>
            <p><b>{credit(p.credits)}</b> كل شهر</p>
            <ul>
              {p.perks.map((t) => (
                <li key={t}><Icon name="check" size={16} />{t}</li>
              ))}
            </ul>
            <button type="button" className={wallet.plan === p.id ? s.btn : s.btnPrimary} disabled={wallet.plan === p.id} onClick={() => setBuy({ kind: 'plan', id: p.id })}>
              {wallet.plan === p.id ? 'باقتك الحالية' : `انتقل إلى ${p.name}`}
            </button>
          </li>
        ))}
      </ul>
      <h2>شحن إضافي</h2>
      <div className={x.packs}>
        {PACKS.map((p) => (
          <button key={p.id} type="button" onClick={() => setBuy({ kind: 'pack', id: p.id })}>
            <b>{credit(p.credits)}</b>
            <span>{sar(p.price)}</span>
          </button>
        ))}
      </div>
      <h2>حركة الرصيد</h2>
      {wallet.log.length === 0 ? (
        <div className={s.empty}><p>لا توجد حركات بعد.</p></div>
      ) : (
        <ul className={x.log}>
          {wallet.log.map((l) => (
            <li key={l.id}>
              <span>{l.label}<small>{gDate(l.date)}</small></span>
              <b className={`${s.num} ${l.delta > 0 ? x.plus : ''}`}>{l.delta > 0 ? '+' : ''}{l.delta}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const nextCount = active.filter((b) => startsAt(b.date, b.start) > now).length;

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
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
              {n.id === 'bookings' && nextCount > 0 && <i className={s.num}>{nextCount}</i>}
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
            يعود إلى رصيدك <b className={s.num}>{refundFor(toCancel, now).amount}</b> من أصل <b className={s.num}>{toCancel.cost}</b>.
          </p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={cancel}>نعم، ألغِ الحجز</button>
            <button type="button" className={s.btn} onClick={() => setCancelId('')}>إبقاء الحجز</button>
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
          <p className={x.hint}>نموذج تجريبي، لا يُسحب أي مبلغ.</p>
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} disabled={pending} onClick={purchase}>{pending ? 'جارٍ التنفيذ…' : 'تأكيد الشراء'}</button>
            <button type="button" className={s.btn} onClick={() => setBuy(null)}>رجوع</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
