import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import { useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Empty, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './diyafa.module.css';

const pages = ['chart', 'today', 'booking', 'housekeeping', 'rates'] as const;
type Page = (typeof pages)[number];
type RoomType = 'std' | 'dlx' | 'ste';
type Season = 'normal' | 'weekend' | 'peak';
type Hk = 'dirty' | 'clean' | 'inspected' | 'ooo';
type Status = 'reserved' | 'in' | 'out';
type Rates = Record<Season, Record<RoomType, number>>;

interface Room {
  no: string;
  type: RoomType;
  hk: Hk;
}
interface Line {
  id: string;
  label: string;
  amount: number;
  date: string;
}
interface Booking {
  id: string;
  guest: string;
  phone: string;
  city: string;
  room: string;
  from: string;
  /** agreed price of each night; its length is the number of nights */
  prices: number[];
  status: Status;
  charges: Line[];
  payments: Line[];
  outOn?: string;
}
interface Move {
  id: string;
  room: string;
  from: string;
}

const TYPE: Record<RoomType, string> = { std: 'قياسية', dlx: 'فاخرة', ste: 'جناح' };
const TYPES = Object.keys(TYPE) as RoomType[];
const SEASON: Record<Season, string> = { normal: 'أيام الأسبوع', weekend: 'ليلتا الخميس والجمعة', peak: 'موسم الإجازة' };
const SEASONS = Object.keys(SEASON) as Season[];
const HK: Record<Hk, { label: string; tone: Tone }> = {
  dirty: { label: 'تحتاج تنظيفًا', tone: 'warn' },
  clean: { label: 'نظيفة', tone: 'info' },
  inspected: { label: 'مفحوصة', tone: 'ok' },
  ooo: { label: 'خارج الخدمة', tone: 'bad' },
};
const STATUS: Record<Status, { label: string; tone: Tone }> = {
  reserved: { label: 'حجز قادم', tone: 'warn' },
  in: { label: 'مقيم', tone: 'ok' },
  out: { label: 'غادر', tone: 'info' },
};
const EXTRAS = [
  { label: 'عشاء في الغرفة', amount: 120 },
  { label: 'غسيل ملابس', amount: 60 },
  { label: 'توصيل إلى المطار', amount: 150 },
  { label: 'ميني بار', amount: 45 },
];
const DAYS = 14;
const CELL = 58;
const ROW = 54;

const baseRates: Rates = {
  normal: { std: 380, dlx: 520, ste: 890 },
  weekend: { std: 450, dlx: 610, ste: 1040 },
  peak: { std: 560, dlx: 760, ste: 1290 },
};
const weekday = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const seasonOf = (iso: string): Season => {
  const ahead = daysBetween(todayIso(), iso);
  if (ahead >= 7 && ahead <= 20) return 'peak';
  return weekday(iso) === 4 || weekday(iso) === 5 ? 'weekend' : 'normal';
};
const quote = (rates: Rates, type: RoomType, from: string, nights: number) =>
  Array.from({ length: nights }, (_, i) => rates[seasonOf(addDays(from, i))][type]);

const seedRooms = (): Room[] => {
  const hk: Record<string, Hk> = { '104': 'dirty', '201': 'dirty', '101': 'inspected', '102': 'inspected', '301': 'inspected', '303': 'ooo' };
  return ['101', '102', '103', '104', '201', '202', '203', '301', '302', '303'].map((no) => ({
    no,
    type: no[0] === '1' ? 'std' : no[0] === '2' ? 'dlx' : 'ste',
    hk: hk[no] ?? 'clean',
  }));
};

function seedBookings(): Booking[] {
  const t = todayIso();
  const rows: [string, string, string, string, number, number, Status, number][] = [
    ['1001', 'سلمان العتيبي', 'الرياض', '101', -2, 2, 'in', 400],
    ['1002', 'نورة القحطاني', 'أبها', '102', 0, 3, 'reserved', 300],
    ['1003', 'فيصل الحربي', 'المدينة المنورة', '201', 0, 2, 'reserved', 0],
    ['1004', 'ريم الدوسري', 'الدمام', '103', -1, 4, 'in', 500],
    ['1005', 'عبدالله الشهري', 'جدة', '202', -3, 3, 'in', -1],
    ['1006', 'هند المطيري', 'بريدة', '301', 1, 4, 'reserved', 900],
    ['1007', 'ماجد الغامدي', 'الطائف', '104', 3, 3, 'reserved', 0],
    ['1008', 'لمى السبيعي', 'تبوك', '101', 1, 3, 'reserved', 0],
    ['1009', 'تركي الزهراني', 'جازان', '203', -1, 2, 'in', 600],
    ['1010', 'أروى العنزي', 'حائل', '302', 5, 5, 'reserved', 1000],
    ['1012', 'بدر الرشيد', 'الخبر', '102', 4, 2, 'reserved', 0],
    ['1013', 'جواهر الشمري', 'نجران', '201', 3, 4, 'reserved', 0],
    ['1014', 'يزيد البقمي', 'ينبع', '103', 5, 3, 'reserved', 0],
    ['0990', 'منيرة الخالدي', 'الأحساء', '104', -4, 2, 'out', -1],
  ];
  return rows.map(([n, guest, city, room, off, nights, status, paid], i) => {
    const from = addDays(t, off);
    const type: RoomType = room[0] === '1' ? 'std' : room[0] === '2' ? 'dlx' : 'ste';
    const prices = quote(baseRates, type, from, nights);
    const charges = status === 'in' && paid !== -1 ? [{ id: `c${n}`, label: 'عشاء في الغرفة', amount: 120, date: from }] : [];
    const b: Booking = { id: `b-${n}`, guest, phone: `05${50120340 + i * 7919}`, city, room, from, prices, status, charges, payments: [] };
    const amount = paid === -1 ? totals(b).total : paid;
    if (amount) b.payments = [{ id: `p${n}`, label: 'بطاقة بنكية', amount, date: from }];
    if (status === 'out') b.outOn = addDays(from, nights);
    return b;
  });
}

const cents = (n: number) => Math.round(n * 100) / 100;
function totals(b: Booking) {
  const stay = b.prices.reduce((a, p) => a + p, 0);
  const extra = b.charges.reduce((a, c) => a + c.amount, 0);
  const vat = cents((stay + extra) * 0.15);
  const total = cents(stay + extra + vat);
  const paid = cents(b.payments.reduce((a, p) => a + p.amount, 0));
  return { stay, extra, vat, total, paid, due: cents(total - paid) };
}
const endOf = (b: Booking) => addDays(b.from, b.prices.length);
const nightsLabel = (n: number) => (n === 1 ? 'ليلة واحدة' : n === 2 ? 'ليلتان' : n <= 10 ? `${n} ليالٍ` : `${n} ليلة`);
const ready = (r: Room) => r.hk === 'clean' || r.hk === 'inspected';

function conflict(bookings: Booking[], id: string, room: string, from: string, nights: number) {
  const to = addDays(from, nights);
  return bookings.find((o) => o.id !== id && o.room === room && o.status !== 'out' && from < endOf(o) && o.from < to);
}

/** Why a booking cannot go to this room and date, or an empty string. */
function moveProblem(bookings: Booking[], rooms: Room[], b: Booking, room: string, from: string) {
  const target = rooms.find((r) => r.no === room);
  if (!target || !from) return 'اختر الغرفة والتاريخ.';
  if (b.status === 'out') return 'لا يمكن نقل حجز غادر صاحبه.';
  if (b.status === 'in' && from !== b.from) return 'النزيل مقيم، يمكن تغيير الغرفة فقط دون تاريخ الوصول.';
  if (b.status === 'reserved' && from !== b.from && from < todayIso()) return 'لا يمكن النقل إلى تاريخ مضى.';
  if (room === b.room && from === b.from) return 'لم يتغير شيء بعد.';
  if (target.hk === 'ooo') return `الغرفة ${room} خارج الخدمة.`;
  if (b.status === 'in' && !ready(target)) return `الغرفة ${room} لم تُنظَّف بعد.`;
  const guest = bookings.find((o) => o.id !== b.id && o.room === room && o.status === 'in');
  if (b.status === 'in' && guest) return `الغرفة ${room} ما زالت مشغولة بالنزيل ${guest.guest}.`;
  const other = conflict(bookings, b.id, room, from, b.prices.length);
  return other ? `تعارض مع حجز ${other.guest} من ${gDate(other.from)} إلى ${gDate(endOf(other))}.` : '';
}

interface Ctx {
  bookings: Booking[];
  rooms: Room[];
  rates: Rates;
  patch: (id: string, fn: (b: Booking) => Booking) => void;
  setHk: (no: string, hk: Hk) => void;
  notify: (text: string, tone?: 'ok' | 'err') => void;
  open: (id: string) => void;
  hrefOf: (id: string) => string;
  askMove: (m: Move) => void;
}

/* ───────── مخطط الحجوزات ───────── */
function Chart({ ctx, onNew }: { ctx: Ctx; onNew: () => void }) {
  const { bookings, rooms } = ctx;
  const today = todayIso();
  const [start, setStart] = useState(() => addDays(today, -2));
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const origin = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(start, i));
  const usable = rooms.filter((r) => r.hk !== 'ooo').length;
  const occupied = (d: string) =>
    bookings.filter((b) => b.from <= d && d < endOf(b) && (b.status !== 'out' || d < (b.outOn ?? ''))).length;

  const down = (e: ReactPointerEvent<HTMLButtonElement>, b: Booking) => {
    dragged.current = false;
    if (b.status === 'out' || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    origin.current = { x: e.clientX, y: e.clientY, moved: false };
    setDrag({ id: b.id, dx: 0, dy: 0 });
  };
  const move = (e: ReactPointerEvent) => {
    const o = origin.current;
    if (!o || !drag) return;
    const dx = e.clientX - o.x;
    const dy = e.clientY - o.y;
    if (Math.hypot(dx, dy) > 6) o.moved = true;
    if (o.moved) setDrag({ id: drag.id, dx, dy });
  };
  const cancel = () => {
    origin.current = null;
    setDrag(null);
  };
  const up = (b: Booking) => {
    if (origin.current?.moved && drag) {
      dragged.current = true;
      const row = rooms.findIndex((r) => r.no === b.room);
      const next = rooms[Math.max(0, Math.min(rooms.length - 1, row + Math.round(drag.dy / ROW)))];
      // a checked-in stay can only change room
      const from = b.status === 'in' ? b.from : addDays(b.from, Math.round(drag.dx / CELL));
      if (next.no !== b.room || from !== b.from) ctx.askMove({ id: b.id, room: next.no, from });
    }
    cancel();
  };

  return (
    <>
      <header className={x.head}>
        <div>
          <h1>مخطط الغرف</h1>
          <p>
            من {gDate(days[0])} إلى {gDate(days[DAYS - 1])}. اسحب الحجز لنقله، أو افتحه للتعديل.
          </p>
        </div>
        <div className={s.row} dir="ltr">
          <button type="button" className={s.btn} onClick={() => setStart(addDays(start, -7))} aria-label="الأسبوع السابق">
            <Icon name="chevL" />
          </button>
          <button type="button" className={s.btn} dir="rtl" onClick={() => setStart(addDays(today, -2))}>
            اليوم
          </button>
          <button type="button" className={s.btn} onClick={() => setStart(addDays(start, 7))} aria-label="الأسبوع التالي">
            <Icon name="chevR" />
          </button>
          <button type="button" className={s.btnPrimary} dir="rtl" onClick={onNew}>
            <Icon name="plus" /> حجز جديد
          </button>
        </div>
      </header>

      <div className={x.scroller} role="region" aria-label="مخطط الحجوزات، قابل للتمرير أفقيًا" tabIndex={0}>
        <div className={x.board} style={{ '--cell': `${CELL}px`, '--row': `${ROW}px`, '--days': DAYS } as CSSProperties}>
          <div className={x.occRow}>
            <span className={x.corner}>الإشغال</span>
            {days.map((d) => {
              const pct = Math.round((occupied(d) / Math.max(1, usable)) * 100);
              return (
                <span key={d} className={x.occ} role="img" aria-label={`إشغال ${gDate(d)} ${pct}%`}>
                  <i style={{ transform: `scaleY(${Math.min(1, pct / 100)})` }} />
                  <b className={s.num}>{pct}%</b>
                </span>
              );
            })}
          </div>
          <div className={x.dateRow}>
            <span className={x.corner}>الغرفة</span>
            {days.map((d) => (
              <span key={d} className={`${x.date} ${d === today ? x.isToday : ''}`}>
                <small>{d === today ? 'اليوم' : gDate(d, { weekday: 'short' })}</small>
                <b>{gDate(d, { day: 'numeric' })}</b>
              </span>
            ))}
          </div>
          {rooms.map((r) => (
            <div key={r.no} className={x.roomRow}>
              <span className={x.roomName}>
                <b className={s.num}>{r.no}</b>
                <small>{r.hk === 'ooo' ? 'خارج الخدمة' : TYPE[r.type]}</small>
              </span>
              <div className={`${x.track} ${r.hk === 'ooo' ? x.closed : ''}`}>
                {bookings
                  .filter((b) => b.room === r.no)
                  .map((b) => {
                    const off = daysBetween(start, b.from);
                    const lead = Math.max(0, off);
                    const tail = Math.min(DAYS, off + b.prices.length);
                    if (tail <= lead) return null;
                    const held = drag?.id === b.id ? drag : null;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className={`${x.bar} ${x[b.status]} ${held ? x.held : ''}`}
                        style={{
                          insetInlineStart: lead * CELL + 2,
                          width: (tail - lead) * CELL - 4,
                          transform: held ? `translate(${held.dx}px, ${held.dy}px)` : undefined,
                        }}
                        aria-label={`${b.guest}، غرفة ${b.room}، من ${gDate(b.from)}، ${nightsLabel(b.prices.length)}، ${STATUS[b.status].label}`}
                        onPointerDown={(e) => down(e, b)}
                        onPointerMove={move}
                        onPointerUp={() => up(b)}
                        onPointerCancel={cancel}
                        onClick={() => {
                          if (!dragged.current) ctx.open(b.id);
                          dragged.current = false;
                        }}
                      >
                        <span>{b.guest}</span>
                        <small>{STATUS[b.status].label}</small>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <ul className={x.legend}>
        <li><i className={x.in} />مقيم (لون ممتلئ)</li>
        <li><i className={x.reserved} />حجز قادم (إطار متقطع)</li>
        <li><i className={x.out} />غادر (مخطط)</li>
      </ul>
    </>
  );
}

/* ───────── وصول ومغادرة اليوم ───────── */
function Today({ ctx }: { ctx: Ctx }) {
  const { bookings } = ctx;
  const t = todayIso();
  const lists: { title: string; icon: IconName; empty: string; rows: Booking[] }[] = [
    { title: 'في انتظار الوصول', icon: 'door', empty: 'وصل جميع القادمين اليوم.', rows: bookings.filter((b) => b.status === 'reserved' && b.from <= t) },
    { title: 'مغادرة مستحقة', icon: 'clock', empty: 'لا مغادرات متبقية لليوم.', rows: bookings.filter((b) => b.status === 'in' && endOf(b) <= t) },
    { title: 'سجلوا دخولهم وما زالوا', icon: 'bed', empty: 'لا نزلاء مقيمين حتى الآن.', rows: bookings.filter((b) => b.status === 'in' && endOf(b) > t) },
    { title: 'غادروا اليوم', icon: 'check', empty: 'لم يغادر أحد بعد.', rows: bookings.filter((b) => b.status === 'out' && b.outOn === t) },
  ];
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>اليوم</h1>
          <p>{gDate(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
      </header>
      <div className={x.ledger}>
        {lists.map((list) => (
          <section key={list.title} className={x.panel}>
            <h2>
              <Icon name={list.icon} /> {list.title} <span className={`${x.count} ${s.num}`}>{list.rows.length}</span>
            </h2>
            {list.rows.length === 0 ? (
              <p className={x.quiet}>{list.empty}</p>
            ) : (
              <ul className={x.rows}>
                {list.rows.map((b) => {
                  const { due } = totals(b);
                  return (
                    <li key={b.id}>
                      <Link to={ctx.hrefOf(b.id)} go={() => ctx.open(b.id)} className={x.rowLink}>
                        <b className={`${x.plate} ${s.num}`}>{b.room}</b>
                        <span className={s.grow}>
                          <strong>{b.guest}</strong>
                          <small>
                            {nightsLabel(b.prices.length)}
                            {b.status === 'reserved' && b.from < t ? '، تأخر وصوله' : ''}
                            {due > 0 ? `، المتبقي ${sar(due, 2)}` : '، مدفوع بالكامل'}
                          </small>
                        </span>
                        <Icon name="chevL" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

/* ───────── قائمة الحجوزات ───────── */
function Guests({ ctx }: { ctx: Ctx }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status | 'all'>('all');
  const term = q.trim();
  const rows = ctx.bookings
    .filter((b) => (status === 'all' || b.status === status) && (!term || b.guest.includes(term) || b.room.includes(term) || b.phone.includes(term)))
    .sort((a, b) => a.from.localeCompare(b.from));
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>الحجوزات</h1>
          <p>افتح حجزًا لعرض حساب النزيل وتسجيل الدخول أو المغادرة.</p>
        </div>
      </header>
      <div className={x.filters}>
        <label className={`${s.field} ${s.grow}`}>
          <span>بحث بالاسم أو الغرفة أو الجوال</span>
          <input className={s.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className={s.segmented} role="group" aria-label="حالة الحجز">
          {(['all', 'reserved', 'in', 'out'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={status === v} onClick={() => setStatus(v)}>
              {v === 'all' ? 'الكل' : STATUS[v].label}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <Empty
          icon="search"
          title="لا توجد حجوزات مطابقة"
          hint="جرّب اسمًا آخر أو أزل التصفية."
          action={
            <button type="button" className={s.btn} onClick={() => { setQ(''); setStatus('all'); }}>
              مسح البحث
            </button>
          }
        />
      ) : (
        <ul className={`${x.rows} ${x.panel}`}>
          {rows.map((b) => (
            <li key={b.id}>
              <Link to={ctx.hrefOf(b.id)} go={() => ctx.open(b.id)} className={x.rowLink}>
                <b className={`${x.plate} ${s.num}`}>{b.room}</b>
                <span className={s.grow}>
                  <strong>{b.guest}</strong>
                  <small>
                    {gDate(b.from)}، {nightsLabel(b.prices.length)}
                  </small>
                </span>
                <Tag t={STATUS[b.status].tone}>{STATUS[b.status].label}</Tag>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ───────── حساب النزيل ───────── */
function Folio({ ctx, b }: { ctx: Ctx; b: Booking }) {
  const t = todayIso();
  const room = ctx.rooms.find((r) => r.no === b.room) as Room;
  const sum = totals(b);
  const [label, setLabel] = useState('');
  const [price, setPrice] = useState('');
  const [chargeError, setChargeError] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('بطاقة بنكية');
  const [payError, setPayError] = useState('');
  const [modal, setModal] = useState<'checkin' | 'checkout' | Line | null>(null);
  const [paying, runPay] = usePending();
  const arriving = b.status === 'reserved' && b.from <= t && t < endOf(b);

  const addCharge = (name: string, value: number) => {
    ctx.patch(b.id, (o) => ({ ...o, charges: [...o.charges, { id: uid(), label: name, amount: value, date: t }] }));
    ctx.notify(`أضيف ${name} إلى الحساب`);
  };
  const submitCharge = (e: FormEvent) => {
    e.preventDefault();
    const value = Number(price);
    if (!label.trim()) return setChargeError('اكتب وصف الخدمة.');
    if (!(value > 0) || value > 20000) return setChargeError('أدخل مبلغًا بين 1 و20000.');
    setChargeError('');
    addCharge(label.trim(), cents(value));
    setLabel('');
    setPrice('');
  };
  const pay = (e: FormEvent) => {
    e.preventDefault();
    const value = cents(Number(amount));
    if (!(value > 0)) return setPayError('أدخل مبلغًا أكبر من صفر.');
    if (value > sum.due) return setPayError(`المبلغ يتجاوز المتبقي ${sar(sum.due, 2)}.`);
    setPayError('');
    runPay(() => {
      ctx.patch(b.id, (o) => ({ ...o, payments: [...o.payments, { id: uid(), label: method, amount: value, date: t }] }));
      setAmount('');
      ctx.notify('سُجلت الدفعة');
    });
  };

  return (
    <>
      <Link to={ctx.hrefOf('')} go={() => ctx.open('')} className={x.back}>
        <Icon name="arrowR" /> كل الحجوزات
      </Link>
      <header className={x.guestHead}>
        <b className={`${x.door} ${s.num}`}>{b.room}</b>
        <div className={s.grow}>
          <h1>{b.guest}</h1>
          <p>
            {b.city}، <span className={s.num}>{b.phone}</span>
          </p>
          <p>
            {gDate(b.from)} إلى {gDate(endOf(b))}، {nightsLabel(b.prices.length)}، غرفة {TYPE[room.type]}
          </p>
          <div className={s.row}>
            <Tag t={STATUS[b.status].tone}>{STATUS[b.status].label}</Tag>
            {b.status !== 'out' && <Tag t={HK[room.hk].tone}>الغرفة {HK[room.hk].label}</Tag>}
          </div>
        </div>
        <div className={x.actions}>
          {arriving && (
            <button type="button" className={s.btnPrimary} onClick={() => setModal('checkin')}>
              <Icon name="door" /> تسجيل الدخول
            </button>
          )}
          {b.status === 'in' && (
            <button type="button" className={s.btnPrimary} disabled={sum.due > 0} aria-describedby="due-note" onClick={() => setModal('checkout')}>
              <Icon name={sum.due > 0 ? 'lock' : 'check'} /> تسجيل المغادرة
            </button>
          )}
          {b.status !== 'out' && (
            <button type="button" className={s.btn} onClick={() => ctx.askMove({ id: b.id, room: b.room, from: b.from })}>
              <Icon name="swap" /> نقل الحجز
            </button>
          )}
          {b.status === 'in' && sum.due > 0 && (
            <small id="due-note">المغادرة مقفلة حتى يُسدَّد المتبقي {sar(sum.due, 2)}</small>
          )}
          {b.status === 'reserved' && !arriving && <small>يُتاح تسجيل الدخول يوم الوصول.</small>}
        </div>
      </header>

      <div className={x.folio}>
        <section className={x.bill} aria-label="كشف الحساب">
          <h2>كشف الحساب</h2>
          <ul>
            {b.prices.map((p, i) => (
              <li key={i}>
                <span>
                  إقامة ليلة <small>{gDate(addDays(b.from, i))}</small>
                </span>
                <b>{sar(p, 2)}</b>
              </li>
            ))}
            {b.charges.map((c) => (
              <li key={c.id}>
                <span>
                  {c.label} <small>{gDate(c.date)}</small>
                </span>
                {b.status === 'in' && (
                  <button type="button" className={x.remove} aria-label={`حذف ${c.label}`} onClick={() => setModal(c)}>
                    <Icon name="trash" />
                  </button>
                )}
                <b>{sar(c.amount, 2)}</b>
              </li>
            ))}
          </ul>
          <dl>
            <div><dt>المجموع قبل الضريبة</dt><dd>{sar(sum.stay + sum.extra, 2)}</dd></div>
            <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(sum.vat, 2)}</dd></div>
            <div><dt>الإجمالي</dt><dd>{sar(sum.total, 2)}</dd></div>
            {b.payments.map((p) => (
              <div key={p.id} className={x.paid}><dt>دفعة، {p.label}</dt><dd>{sar(p.amount, 2)}</dd></div>
            ))}
            <div className={x.due}>
              <dt>{sum.due > 0 ? 'المتبقي' : sum.due < 0 ? 'رصيد للنزيل' : 'الحساب مسدد'}</dt>
              <dd>{sar(Math.abs(sum.due), 2)}</dd>
            </div>
          </dl>
        </section>

        <div className={s.stack}>
          {b.status === 'in' && (
            <section className={x.panel}>
              <h2>إضافة خدمة</h2>
              <div className={s.row}>
                {EXTRAS.map((e) => (
                  <button key={e.label} type="button" className={s.btn} onClick={() => addCharge(e.label, e.amount)}>
                    {e.label} {sar(e.amount)}
                  </button>
                ))}
              </div>
              <form className={s.formGrid} onSubmit={submitCharge} noValidate>
                <label className={s.field}>
                  <span>خدمة أخرى</span>
                  <input className={s.input} value={label} onChange={(e) => setLabel(e.target.value)} />
                </label>
                <label className={s.field}>
                  <span>المبلغ قبل الضريبة</span>
                  <input className={s.input} type="number" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                </label>
                <button type="submit" className={s.btn}>إضافة</button>
              </form>
              {chargeError && <p className={x.error} role="alert">{chargeError}</p>}
            </section>
          )}
          {b.status !== 'out' && sum.due > 0 && (
            <section className={x.panel}>
              <h2>تسجيل دفعة</h2>
              <div className={s.segmented} role="group" aria-label="طريقة الدفع">
                {['بطاقة بنكية', 'نقدًا', 'تحويل بنكي'].map((m) => (
                  <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}>
                    {m}
                  </button>
                ))}
              </div>
              <form className={s.formGrid} onSubmit={pay} noValidate>
                <label className={s.field}>
                  <span>المبلغ</span>
                  <input className={s.input} type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </label>
                <button type="button" className={s.btn} onClick={() => setAmount(sum.due.toFixed(2))}>كامل المتبقي</button>
                <button type="submit" className={s.btnPrimary} disabled={paying}>
                  {paying ? 'جارٍ التسجيل' : 'تسجيل الدفعة'}
                </button>
              </form>
              {payError && <p className={x.error} role="alert">{payError}</p>}
            </section>
          )}
          {b.status === 'out' && (
            <section className={x.panel}>
              <h2>أُغلق الحساب</h2>
              <p className={x.quiet}>غادر النزيل في {gDate(b.outOn ?? endOf(b))}. لا يمكن تعديل هذا الحساب.</p>
            </section>
          )}
        </div>
      </div>

      {modal === 'checkin' && <CheckIn ctx={ctx} b={b} room={room} onClose={() => setModal(null)} />}
      {modal === 'checkout' && (
        <Dialog title="تأكيد المغادرة" onClose={() => setModal(null)}>
          <p>
            سيُغلق حساب {b.guest} وتتحول الغرفة {b.room} إلى «تحتاج تنظيفًا».
            {endOf(b) > t ? ' هذه مغادرة مبكرة، ويبقى سعر الإقامة المتفق عليه كما هو.' : ''}
          </p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btn} onClick={() => setModal(null)}>تراجع</button>
            <button
              type="button"
              className={s.btnPrimary}
              onClick={() => {
                ctx.patch(b.id, (o) => ({ ...o, status: 'out', outOn: t }));
                ctx.setHk(b.room, 'dirty');
                ctx.notify(`غادر ${b.guest}، والغرفة ${b.room} بانتظار التنظيف`);
                setModal(null);
              }}
            >
              تسجيل المغادرة
            </button>
          </div>
        </Dialog>
      )}
      {modal && typeof modal === 'object' && (
        <Dialog title="حذف الخدمة" onClose={() => setModal(null)}>
          <p>حذف «{modal.label}» بمبلغ {sar(modal.amount, 2)} من الحساب؟</p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btn} onClick={() => setModal(null)}>تراجع</button>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                ctx.patch(b.id, (o) => ({ ...o, charges: o.charges.filter((c) => c.id !== modal.id) }));
                setModal(null);
              }}
            >
              حذف
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function CheckIn({ ctx, b, room, onClose }: { ctx: Ctx; b: Booking; room: Room; onClose: () => void }) {
  const [digits, setDigits] = useState('');
  const [signed, setSigned] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [pending, run] = usePending();
  const occupant = ctx.bookings.find((o) => o.id !== b.id && o.room === b.room && o.status === 'in');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(digits)) return setError('أدخل آخر 4 أرقام من الهوية.');
    if (!signed) return setError('يلزم توقيع النزيل على بطاقة التسجيل.');
    setError('');
    run(() => {
      ctx.patch(b.id, (o) => ({ ...o, status: 'in' }));
      setDone(true);
    }, 900);
  };

  return (
    <Dialog title={done ? 'صدر مفتاح الغرفة' : `تسجيل دخول ${b.guest}`} onClose={onClose}>
      {done ? (
        <div className={x.issued} role="status">
          <div className={x.keycard}>
            <span>ضيافة</span>
            <b className={s.num}>{b.room}</b>
            <span>{b.guest}</span>
            <small>صالحة حتى {gDate(endOf(b))}</small>
          </div>
          <button type="button" className={s.btnPrimary} onClick={onClose} autoFocus>
            تم تسليم المفتاح
          </button>
        </div>
      ) : occupant || !ready(room) ? (
        <>
          <p>
            {occupant
              ? `الغرفة ${b.room} ما زالت مشغولة بالنزيل ${occupant.guest}.`
              : `الغرفة ${b.room} ${HK[room.hk].label}، ولا يمكن تسليمها الآن.`}
          </p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btn} onClick={() => { onClose(); ctx.askMove({ id: b.id, room: b.room, from: b.from }); }}>
              اختيار غرفة أخرى
            </button>
            {!occupant && room.hk === 'dirty' && (
              <button type="button" className={s.btnPrimary} onClick={() => ctx.setHk(room.no, 'clean')}>
                تأكيد أنها نُظّفت
              </button>
            )}
          </div>
        </>
      ) : (
        <form className={s.stack} onSubmit={submit} noValidate>
          <label className={s.field}>
            <span>آخر 4 أرقام من هوية النزيل</span>
            <input className={s.input} inputMode="numeric" maxLength={4} value={digits} onChange={(e) => setDigits(e.target.value)} />
          </label>
          <label className={x.check}>
            <input type="checkbox" checked={signed} onChange={(e) => setSigned(e.target.checked)} />
            وقّع النزيل على بطاقة التسجيل
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <button type="submit" className={s.btnPrimary} disabled={pending}>
            {pending ? 'جارٍ إصدار المفتاح' : 'إصدار مفتاح الغرفة'}
          </button>
        </form>
      )}
    </Dialog>
  );
}

/* ───────── نقل وحجز جديد ───────── */
function MoveDialog({ ctx, start, onClose }: { ctx: Ctx; start: Move; onClose: () => void }) {
  const [room, setRoom] = useState(start.room);
  const [from, setFrom] = useState(start.from);
  const b = ctx.bookings.find((o) => o.id === start.id);
  if (!b) return null;
  const problem = moveProblem(ctx.bookings, ctx.rooms, b, room, from);
  const unchanged = room === b.room && from === b.from;
  return (
    <Dialog title={`نقل حجز ${b.guest}`} onClose={onClose}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          if (problem) return;
          ctx.patch(b.id, (o) => ({ ...o, room, from }));
          if (b.status === 'in' && room !== b.room) ctx.setHk(b.room, 'dirty');
          ctx.notify(`نُقل الحجز إلى الغرفة ${room}، الوصول ${gDate(from)}`);
          onClose();
        }}
      >
        <p className={x.quiet}>
          الآن: غرفة {b.room}، {gDate(b.from)}، {nightsLabel(b.prices.length)}. يبقى السعر المتفق عليه.
        </p>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>الغرفة</span>
            <select className={s.input} value={room} onChange={(e) => setRoom(e.target.value)}>
              {ctx.rooms.map((r) => (
                <option key={r.no} value={r.no}>
                  {r.no}، {TYPE[r.type]}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>تاريخ الوصول</span>
            <input className={s.input} type="date" value={from} disabled={b.status === 'in'} onChange={(e) => setFrom(e.target.value)} />
          </label>
        </div>
        {problem ? (
          <p className={unchanged ? x.quiet : x.error} role="status">{problem}</p>
        ) : (
          <p className={x.good} role="status">الغرفة متاحة طوال المدة.</p>
        )}
        <div className={x.dialogActions}>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
          <button type="submit" className={s.btnPrimary} disabled={!!problem}>تأكيد النقل</button>
        </div>
      </form>
    </Dialog>
  );
}

function NewBooking({ ctx, onClose, onSave }: { ctx: Ctx; onClose: () => void; onSave: (b: Booking) => void }) {
  const t = todayIso();
  const [guest, setGuest] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('الرياض');
  const [room, setRoom] = useState('104');
  const [from, setFrom] = useState(t);
  const [nights, setNights] = useState(2);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const target = ctx.rooms.find((r) => r.no === room) as Room;
  const validDate = !!from && from >= t;
  const prices = validDate ? quote(ctx.rates, target.type, from, nights) : [];
  const clash = validDate ? conflict(ctx.bookings, '', room, from, nights) : undefined;
  const nameError = tried && guest.trim().length < 3 ? 'اكتب اسم النزيل كاملًا.' : '';
  const phoneError = tried && !/^05\d{8}$/.test(phone) ? 'رقم الجوال 10 أرقام يبدأ بـ 05.' : '';
  const roomError = !validDate
    ? 'اختر تاريخًا من اليوم فصاعدًا.'
    : target.hk === 'ooo'
      ? `الغرفة ${room} خارج الخدمة.`
      : clash
        ? `الغرفة محجوزة للنزيل ${clash.guest} خلال هذه المدة.`
        : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (guest.trim().length < 3 || !/^05\d{8}$/.test(phone) || roomError) return;
    run(() =>
      onSave({ id: `b-${uid()}`, guest: guest.trim(), phone, city: city.trim() || 'غير محددة', room, from, prices, status: 'reserved', charges: [], payments: [] }),
    );
  };

  return (
    <Dialog title="حجز جديد" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>اسم النزيل</span>
          <input className={s.input} value={guest} aria-invalid={!!nameError} onChange={(e) => setGuest(e.target.value)} />
          {nameError && <em className={x.error}>{nameError}</em>}
        </label>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>الجوال</span>
            <input className={s.input} type="tel" dir="ltr" value={phone} aria-invalid={!!phoneError} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label className={s.field}>
            <span>المدينة</span>
            <input className={s.input} value={city} onChange={(e) => setCity(e.target.value)} />
          </label>
          <label className={s.field}>
            <span>الغرفة</span>
            <select className={s.input} value={room} onChange={(e) => setRoom(e.target.value)}>
              {ctx.rooms.map((r) => (
                <option key={r.no} value={r.no}>
                  {r.no}، {TYPE[r.type]}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>الوصول</span>
            <input className={s.input} type="date" min={t} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className={s.field}>
            <span>عدد الليالي</span>
            <select className={s.input} value={nights} onChange={(e) => setNights(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>{nightsLabel(n)}</option>
              ))}
            </select>
          </label>
        </div>
        {phoneError && <p className={x.error} role="alert">{phoneError}</p>}
        {roomError ? (
          <p className={x.error} role="alert">{roomError}</p>
        ) : (
          <p className={x.good}>
            سعر الإقامة {sar(prices.reduce((a, p) => a + p, 0))} قبل الضريبة، حسب أسعار المواسم.
          </p>
        )}
        <div className={x.dialogActions}>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
          <button type="submit" className={s.btnPrimary} disabled={pending || !!roomError}>
            {pending ? 'جارٍ الحفظ' : 'حفظ الحجز'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── الإشراف الداخلي ───────── */
function Housekeeping({ ctx }: { ctx: Ctx }) {
  const [closing, setClosing] = useState<Room | null>(null);
  const columns = Object.keys(HK) as Hk[];
  const change = (no: string, hk: Hk, text: string) => {
    ctx.setHk(no, hk);
    ctx.notify(`الغرفة ${no}: ${text}`);
  };
  const upcoming = (no: string) => ctx.bookings.filter((b) => b.room === no && b.status !== 'out').length;
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>الإشراف الداخلي</h1>
          <p>حالة كل غرفة كما يراها فريق التنظيف والاستقبال.</p>
        </div>
      </header>
      <div className={x.rack}>
        {columns.map((hk) => {
          const list = ctx.rooms.filter((r) => r.hk === hk);
          return (
            <section key={hk} className={x.column}>
              <h2>
                {HK[hk].label} <span className={`${x.count} ${s.num}`}>{list.length}</span>
              </h2>
              {list.length === 0 && <p className={x.quiet}>لا غرف في هذه الحالة.</p>}
              {list.map((r) => {
                const guest = ctx.bookings.find((b) => b.room === r.no && b.status === 'in');
                return (
                  <article key={r.no} className={`${x.room} ${x[`hk_${r.hk}`]}`}>
                    <div className={s.spread}>
                      <b className={`${x.plate} ${s.num}`}>{r.no}</b>
                      <span>{TYPE[r.type]}</span>
                    </div>
                    <p className={x.quiet}>{guest ? `مشغولة: ${guest.guest}` : 'شاغرة'}</p>
                    <div className={s.row}>
                      {r.hk === 'dirty' && (
                        <button type="button" className={s.btnPrimary} onClick={() => change(r.no, 'clean', 'نُظّفت')}>تم التنظيف</button>
                      )}
                      {r.hk === 'clean' && (
                        <button type="button" className={s.btnPrimary} onClick={() => change(r.no, 'inspected', 'فُحصت')}>اعتماد الفحص</button>
                      )}
                      {r.hk === 'ooo' && (
                        <button type="button" className={s.btnPrimary} onClick={() => change(r.no, 'dirty', 'عادت للخدمة وتحتاج تنظيفًا')}>إعادة للخدمة</button>
                      )}
                      {ready(r) && (
                        <button type="button" className={s.btn} onClick={() => change(r.no, 'dirty', 'تحتاج تنظيفًا')}>تحتاج تنظيفًا</button>
                      )}
                      {r.hk !== 'ooo' && !guest && (
                        <button type="button" className={s.btn} onClick={() => setClosing(r)}>إخراج من الخدمة</button>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
      {closing && (
        <Dialog title={`إخراج الغرفة ${closing.no} من الخدمة`} onClose={() => setClosing(null)}>
          <p>
            {upcoming(closing.no) > 0
              ? `على هذه الغرفة حجوزات قادمة (${upcoming(closing.no)}). انقلها أولًا من المخطط.`
              : 'لن تقبل الغرفة حجوزات جديدة حتى تعيدها للخدمة.'}
          </p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btn} onClick={() => setClosing(null)}>تراجع</button>
            <button
              type="button"
              className={s.btnDanger}
              disabled={upcoming(closing.no) > 0}
              onClick={() => {
                change(closing.no, 'ooo', 'خارج الخدمة');
                setClosing(null);
              }}
            >
              إخراج من الخدمة
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── الأسعار ───────── */
function RatesPage({ rates, onSave }: { rates: Rates; onSave: (r: Rates) => void }) {
  const flat = () =>
    Object.fromEntries(SEASONS.flatMap((se) => TYPES.map((ty) => [`${se}.${ty}`, String(rates[se][ty])]))) as Record<string, string>;
  const [draft, setDraft] = useState(flat);
  const [type, setType] = useState<RoomType>('std');
  const [pending, run] = usePending();
  const bad = (v: string) => !/^\d+$/.test(v) || Number(v) < 50 || Number(v) > 10000;
  const invalid = Object.values(draft).some(bad);
  const dirty = SEASONS.some((se) => TYPES.some((ty) => draft[`${se}.${ty}`] !== String(rates[se][ty])));
  const next = Array.from({ length: DAYS }, (_, i) => addDays(todayIso(), i));
  const max = Math.max(...next.map((d) => rates[seasonOf(d)][type]));
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    run(() =>
      onSave(
        Object.fromEntries(
          SEASONS.map((se) => [se, Object.fromEntries(TYPES.map((ty) => [ty, Number(draft[`${se}.${ty}`])]))]),
        ) as Rates,
      ),
    );
  };
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>أسعار الليلة</h1>
          <p>
            بالريال قبل الضريبة. موسم الإجازة من {gDate(addDays(todayIso(), 7))} إلى {gDate(addDays(todayIso(), 20))}. التغيير يسري على الحجوزات الجديدة.
          </p>
        </div>
      </header>
      <form className={x.panel} onSubmit={save} noValidate>
        {TYPES.map((ty) => (
          <fieldset key={ty} className={x.rateRow}>
            <legend>{ty === 'ste' ? 'الأجنحة' : `الغرف ال${TYPE[ty]}`}</legend>
            {SEASONS.map((se) => {
              const key = `${se}.${ty}`;
              return (
                <label key={se} className={s.field}>
                  <span>{SEASON[se]}</span>
                  <input
                    className={s.input}
                    inputMode="numeric"
                    dir="ltr"
                    value={draft[key]}
                    aria-invalid={bad(draft[key])}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                  />
                  {bad(draft[key]) && <em className={x.error}>رقم صحيح من 50 إلى 10000</em>}
                </label>
              );
            })}
          </fieldset>
        ))}
        <div className={x.dialogActions}>
          <button type="button" className={s.btn} disabled={!dirty} onClick={() => setDraft(flat())}>تجاهل التعديلات</button>
          <button type="submit" className={s.btnPrimary} disabled={!dirty || invalid || pending}>
            {pending ? 'جارٍ الحفظ' : 'حفظ الأسعار'}
          </button>
        </div>
      </form>
      <section className={x.panel}>
        <div className={x.filters}>
          <h2 className={s.grow}>الأسبوعان القادمان</h2>
          <div className={s.segmented} role="group" aria-label="نوع الغرفة">
            {TYPES.map((ty) => (
              <button key={ty} type="button" aria-pressed={type === ty} onClick={() => setType(ty)}>{TYPE[ty]}</button>
            ))}
          </div>
        </div>
        <div className={x.skylineWrap}>
          <ol className={x.skyline}>
            {next.map((d) => {
              const value = rates[seasonOf(d)][type];
              return (
                <li key={d} aria-label={`${gDate(d)}: ${sar(value)}، ${SEASON[seasonOf(d)]}`}>
                  <b className={s.num}>{value}</b>
                  <i className={x[seasonOf(d)]} style={{ height: `${(value / max) * 110}px` }} />
                  <span>{gDate(d, { day: 'numeric' })}</span>
                </li>
              );
            })}
          </ol>
        </div>
        <p className={x.quiet}>الأعمدة الفاتحة لأيام الأسبوع، النحاسية لنهاية الأسبوع، والعنابية لموسم الإجازة.</p>
      </section>
    </>
  );
}

const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'chart', label: 'المخطط', icon: 'calendar' },
  { id: 'today', label: 'اليوم', icon: 'clock' },
  { id: 'booking', label: 'الحجوزات', icon: 'book' },
  { id: 'housekeeping', label: 'الإشراف', icon: 'bed' },
  { id: 'rates', label: 'الأسعار', icon: 'tag' },
];

export default function Diyafa() {
  const { page, param, go, href } = useRoute('diyafa', pages, pages[0]);
  const [bookings, setBookings] = usePersisted('diyafa:bookings', seedBookings);
  const [rooms, setRooms] = usePersisted('diyafa:rooms', seedRooms);
  const [rates, setRates] = usePersisted('diyafa:rates', baseRates);
  const [toast, notify] = useToast();
  const [moving, setMoving] = useState<Move | null>(null);
  const [creating, setCreating] = useState(false);
  const current = bookings.find((b) => b.id === param);
  useTitle(`${page === 'booking' && current ? current.guest : NAV.find((n) => n.id === page)?.label} — ضيافة`);

  const ctx: Ctx = {
    bookings,
    rooms,
    rates,
    patch: (id, fn) => setBookings((list) => list.map((b) => (b.id === id ? fn(b) : b))),
    setHk: (no, hk) => setRooms((list) => list.map((r) => (r.no === no ? { ...r, hk } : r))),
    notify,
    open: (id) => go('booking', id || undefined),
    hrefOf: (id) => href('booking', id),
    askMove: setMoving,
  };

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <div className={x.brand}>
          <svg viewBox="0 0 32 38" width="30" height="36" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M3 36V16a13 13 0 0 1 26 0v20Z" />
            <circle cx="16" cy="16" r="4.5" />
            <path d="M16 20.500V30M16 26h4M16 30h3" />
          </svg>
          <span>
            <strong>ضيافة</strong>
            <small>إدارة الفندق</small>
          </span>
        </div>
        <nav className={x.nav} aria-label="أقسام النظام">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id} className={x.navLink}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
      </header>

      <main key={`${page}/${param}`} className={x.main}>
        {page === 'chart' && <Chart ctx={ctx} onNew={() => setCreating(true)} />}
        {page === 'today' && <Today ctx={ctx} />}
        {page === 'booking' &&
          (current ? (
            <Folio ctx={ctx} b={current} />
          ) : param ? (
            <>
              <h1>الحجز غير موجود</h1>
              <Empty
                icon="search"
                title="لا يوجد حجز بهذا الرقم"
                hint="ربما أعيدت البيانات إلى حالتها الأولى."
                action={<Link to={href('booking')} go={() => go('booking')} className={s.btn}>العودة إلى الحجوزات</Link>}
              />
            </>
          ) : (
            <Guests ctx={ctx} />
          ))}
        {page === 'housekeeping' && <Housekeeping ctx={ctx} />}
        {page === 'rates' && (
          <RatesPage
            rates={rates}
            onSave={(r) => {
              setRates(r);
              notify('حُفظت الأسعار الجديدة');
            }}
          />
        )}
      </main>

      {moving && <MoveDialog key={`${moving.id}${moving.room}${moving.from}`} ctx={ctx} start={moving} onClose={() => setMoving(null)} />}
      {creating && (
        <NewBooking
          ctx={ctx}
          onClose={() => setCreating(false)}
          onSave={(b) => {
            setBookings((list) => [...list, b]);
            setCreating(false);
            notify(`سُجل حجز ${b.guest}`);
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}
