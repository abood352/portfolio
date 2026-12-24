import '@fontsource/cairo/400.css';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast, type Tone } from '../ui';
import x from './diyafa.module.css';

const pages = ['chart', 'today', 'booking', 'housekeeping', 'rates', 'setup'] as const;
type Page = (typeof pages)[number];
type RoomType = 'std' | 'dlx' | 'ste';
type Season = 'normal' | 'weekend' | 'peak';
type Hk = 'dirty' | 'clean' | 'inspected' | 'ooo';
type Status = 'reserved' | 'in' | 'out' | 'cancelled';
type Rates = Record<Season, Record<RoomType, number>>;

interface Room {
  no: string;
  type: RoomType;
  hk: Hk;
  /** why the room is out of service */
  note?: string;
}
interface Line {
  id: string;
  label: string;
  amount: number;
  date: string;
}
interface Booking {
  id: string;
  /** reference shown to the guest and on the bill */
  ref: string;
  source: string;
  cancelReason?: string;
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
interface Hotel {
  name: string;
  vat: string;
}
interface Move {
  id: string;
  room: string;
  from: string;
}

const TYPE: Record<RoomType, string> = { std: 'قياسية', dlx: 'فاخرة', ste: 'جناح' };
const TYPES = Object.keys(TYPE) as RoomType[];
const SEASON: Record<Season, string> = { normal: 'أيام الأسبوع', weekend: 'ليلتا الخميس والجمعة', peak: 'إجازة منتصف العام' };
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
  cancelled: { label: 'ملغى', tone: 'bad' },
};
const EXTRAS = [
  { label: 'عشاء في الغرفة', amount: 120 },
  { label: 'غسيل 6 قطع', amount: 72 },
  { label: 'إفطار شخصين', amount: 90 },
  { label: 'ميني بار', amount: 38.5 },
];
const SOURCES = ['مباشر', 'هاتف', 'Booking'];
const METHODS = ['مدى', 'فيزا', 'نقدًا', 'تحويل', 'منصة حجز'];
const HOTEL: Hotel = { name: 'فندق ضيافة', vat: '300000000000003' };
const DAYS = 14;
const CELL = 58;
const ROW = 44;

const baseRates: Rates = {
  normal: { std: 385, dlx: 525, ste: 895 },
  weekend: { std: 465, dlx: 615, ste: 1045 },
  peak: { std: 575, dlx: 765, ste: 1295 },
};
/** Calendar date on the desk's clock; the shared helper is UTC and lags after midnight. */
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};
const money = (n: number) => sar(n, 2);
const weekday = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const seasonOf = (iso: string): Season => {
  const ahead = daysBetween(today(), iso);
  if (ahead >= 7 && ahead <= 20) return 'peak';
  return weekday(iso) === 4 || weekday(iso) === 5 ? 'weekend' : 'normal';
};
const quote = (rates: Rates, type: RoomType, from: string, nights: number) =>
  Array.from({ length: nights }, (_, i) => rates[seasonOf(addDays(from, i))][type]);

const seedRooms = (): Room[] => {
  const hk: Record<string, Hk> = { '104': 'dirty', '201': 'dirty', '102': 'inspected', '301': 'inspected', '303': 'ooo' };
  return ['101', '102', '103', '104', '201', '202', '203', '301', '302', '303'].map((no) => ({
    no,
    type: no[0] === '1' ? 'std' : no[0] === '2' ? 'dlx' : 'ste',
    hk: hk[no] ?? 'clean',
    note: no === '303' ? 'تسريب مكيف، بانتظار الفني' : undefined,
  }));
};

function seedBookings(): Booking[] {
  const t = today();
  type Row = [string, string, string, string, string, number, number, Status, number, string, string];
  // a paid amount of -1 settles the whole bill
  const rows: Row[] = [
    ['24817', '0417', 'سلمان العتيبي', 'الرياض', '101', -2, 2, 'in', 437.5, '0504417283', 'مدى'],
    ['24823', '0422', 'نورة القحطاني', 'جدة', '102', 0, 3, 'reserved', 300, '0556902148', 'تحويل'],
    ['24831', '0431', 'فيصل الحربي', '', '201', 0, 2, 'reserved', 0, '0538820571', ''],
    ['24838', '0438', 'ريم الدوسري', 'الدمام', '103', -1, 4, 'in', 1284.5, '0562047719', 'منصة حجز'],
    ['24852', '0456', 'عبدالله الشهري', 'جدة', '202', -4, 3, 'in', 500, '0509371624', 'نقدًا'],
    ['24857', '0461', 'هند المطيري', 'الرياض', '301', 1, 4, 'reserved', 900, '0547725903', 'فيزا'],
    ['24869', '0467', 'محمد عبدالرحمن بن سعد آل عبدالوهاب', 'الرياض', '104', 3, 3, 'reserved', 0, '0551183460', ''],
    ['24874', '0473', 'لمى السبيعي', 'الخبر', '101', 1, 3, 'reserved', 0, '0533096817', ''],
    ['24886', '0480', 'تركي الزهراني', 'الدمام', '203', -1, 2, 'in', 600, '0590264358', 'مدى'],
    ['24893', '0488', 'أروى العنزي', 'جدة', '302', 5, 5, 'reserved', 1000, '0568539042', 'تحويل'],
    ['24905', '0495', 'Rajesh Kumar', 'الرياض', '102', 4, 2, 'reserved', 0, '0572610986', ''],
    ['24911', '0503', 'جواهر الشمري', '', '201', 3, 4, 'reserved', 0, '', ''],
    ['24926', '0509', 'شركة أساس للمقاولات – م. وليد باحمدان', 'الدمام', '103', 5, 3, 'reserved', 0, '0501948275', ''],
    ['24742', '0398', 'منيرة العتيبي', 'الرياض', '104', -4, 2, 'out', -1, '0543357091', 'فيزا'],
  ];
  const charged: Record<string, [string, number, number]> = {
    '24817': ['ميني بار', 38.5, -1],
    '24838': ['غسيل 6 قطع', 72, 0],
    '24852': ['إفطار شخصين', 90, -2],
  };
  return rows.map(([n, ref, guest, city, room, off, nights, status, paid, phone, method], i) => {
    const from = addDays(t, off);
    const type: RoomType = room[0] === '1' ? 'std' : room[0] === '2' ? 'dlx' : 'ste';
    const prices = quote(baseRates, type, from, nights);
    const extra = charged[n];
    const charges = extra ? [{ id: `c${n}`, label: extra[0], amount: extra[1], date: addDays(t, extra[2]) }] : [];
    const b: Booking = { id: `b-${n}`, ref: `DY-2612-${ref}`, source: SOURCES[i % 3], guest, phone, city, room, from, prices, status, charges, payments: [] };
    const amount = paid === -1 ? totals(b).total : paid;
    if (amount) b.payments = [{ id: `p${n}`, label: method, amount, date: from }];
    if (status === 'out') b.outOn = addDays(from, nights);
    return b;
  });
}

const cents = (n: number) => Math.round(n * 100) / 100;
function totals(b: Booking) {
  const stay = b.status === 'cancelled' ? 0 : b.prices.reduce((a, p) => a + p, 0);
  const extra = b.charges.reduce((a, c) => a + c.amount, 0);
  const vat = cents((stay + extra) * 0.15);
  const total = cents(stay + extra + vat);
  const paid = cents(b.payments.reduce((a, p) => a + p.amount, 0));
  return { stay, extra, vat, total, paid, due: cents(total - paid) };
}
const endOf = (b: Booking) => addDays(b.from, b.prices.length);
const nightsLabel = (n: number) => (n === 1 ? 'ليلة واحدة' : n === 2 ? 'ليلتان' : n <= 10 ? `${n} ليالٍ` : `${n} ليلة`);
const State = ({ t, children }: { t: Tone; children: ReactNode }) => <span className={`${x.state} ${x[t]}`}>{children}</span>;
const ready = (r: Room) => r.hk === 'clean' || r.hk === 'inspected';

function conflict(bookings: Booking[], id: string, room: string, from: string, nights: number) {
  const to = addDays(from, nights);
  return bookings.find((o) => o.id !== id && o.room === room && o.status !== 'out' && o.status !== 'cancelled' && from < endOf(o) && o.from < to);
}

/** Why a booking cannot go to this room and date, or an empty string. */
function moveProblem(bookings: Booking[], rooms: Room[], b: Booking, room: string, from: string) {
  const target = rooms.find((r) => r.no === room);
  if (!target || !from) return 'اختر الغرفة والتاريخ.';
  if (b.status === 'out' || b.status === 'cancelled') return 'لا يمكن نقل حجز مغلق.';
  if (b.status === 'in' && from !== b.from) return 'النزيل مقيم، يمكن تغيير الغرفة فقط دون تاريخ الوصول.';
  if (b.status === 'reserved' && from !== b.from && from < today()) return 'لا يمكن النقل إلى تاريخ مضى.';
  if (room === b.room && from === b.from) return 'لم يتغير شيء بعد.';
  if (target.hk === 'ooo') return `الغرفة ${room} خارج الخدمة.`;
  if (b.status === 'in' && !ready(target)) return `الغرفة ${room} لم تُنظَّف بعد.`;
  const guest = bookings.find((o) => o.id !== b.id && o.room === room && o.status === 'in');
  if (b.status === 'in' && guest) return `الغرفة ${room} ما زالت مشغولة بالنزيل ${guest.guest}.`;
  const other = conflict(bookings, b.id, room, from, b.prices.length);
  return other ? `الغرفة ${room} محجوزة باسم ${other.guest} من ${gDate(other.from)} إلى ${gDate(endOf(other))}. اختر غرفة أو تاريخًا آخر.` : '';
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
  hotel: Hotel;
  undo: (text: string, fn: () => void) => void;
}

function checkOut(ctx: Ctx, b: Booking) {
  const before = ctx.rooms.find((r) => r.no === b.room)?.hk ?? 'clean';
  ctx.patch(b.id, (o) => ({ ...o, status: 'out', outOn: today() }));
  ctx.setHk(b.room, 'dirty');
  ctx.undo(`غادر ${b.guest} من الغرفة ${b.room}`, () => {
    ctx.patch(b.id, (o) => ({ ...o, status: b.status, outOn: b.outOn }));
    ctx.setHk(b.room, before);
  });
}

function cancelBooking(ctx: Ctx, b: Booking, reason: string) {
  ctx.patch(b.id, (o) => ({ ...o, status: 'cancelled', cancelReason: reason }));
  ctx.undo(`أُلغي حجز ${b.guest}، غرفة ${b.room}`, () => ctx.patch(b.id, (o) => ({ ...o, status: b.status, cancelReason: b.cancelReason })));
}

/* ───────── مخطط الحجوزات ───────── */
function Chart({ ctx, onNew }: { ctx: Ctx; onNew: () => void }) {
  const { bookings, rooms } = ctx;
  const now = today();
  const [start, setStart] = useState(() => addDays(now, -2));
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const origin = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(start, i));
  const usable = rooms.filter((r) => r.hk !== 'ooo').length;
  const occupied = (d: string) =>
    bookings.filter(
      (b) => b.status !== 'cancelled' && b.from <= d && (d < endOf(b) || (b.status === 'in' && d === now)) && (b.status !== 'out' || d < (b.outOn ?? '')),
    ).length;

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
      const from = b.status === 'in' ? b.from : addDays(b.from, Math.round(-drag.dx / CELL));
      if (next.no !== b.room || from !== b.from) ctx.askMove({ id: b.id, room: next.no, from });
    }
    cancel();
  };

  const todayAt = daysBetween(start, now);

  return (
    <>
      <header className={x.toolbar}>
        <h1>مخطط الغرف</h1>
        <p className={x.range}>
          من {gDate(days[0])} إلى {gDate(days[DAYS - 1])}
        </p>
        <div className={x.row}>
          <button type="button" className={x.btn} onClick={() => setStart(addDays(start, -7))} aria-label="الأسبوع السابق">
            <Icon name="chevR" />
          </button>
          <button type="button" className={x.btn} onClick={() => setStart(addDays(start, 7))} aria-label="الأسبوع التالي">
            <Icon name="chevL" />
          </button>
          <button type="button" className={x.btn} onClick={() => setStart(addDays(now, -2))}>
            اليوم <kbd>T</kbd>
          </button>
          <button type="button" className={x.primary} onClick={onNew}>
            حجز جديد <kbd>N</kbd>
          </button>
        </div>
      </header>

      <div className={x.scroller} role="region" aria-label="مخطط الحجوزات، قابل للتمرير أفقيًا" tabIndex={0}>
        <div className={x.board} style={{ '--cell': `${CELL}px`, '--row': `${ROW}px`, '--days': DAYS } as CSSProperties}>
          <div className={x.dateRow}>
            <span className={x.corner}>الغرفة</span>
            {days.map((d) => (
              <span key={d} className={`${x.date} ${d === now ? x.isToday : ''}`}>
                <small>{d === now ? 'اليوم' : gDate(d, { weekday: 'short' })}</small>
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
                  .filter((b) => b.room === r.no && b.status !== 'cancelled')
                  .map((b) => {
                    const off = daysBetween(start, b.from);
                    // half-day bars: arrive mid-day, leave mid-day, so a turnover shows both guests
                    const lead = Math.max(0, off + 0.5);
                    const tail = Math.min(DAYS, off + b.prices.length + 0.5);
                    if (tail <= lead) return null;
                    const due = totals(b).due;
                    const held = drag?.id === b.id ? drag : null;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className={`${x.bar} ${x[b.status]} ${off + 0.5 < 0 ? x.clipStart : ''} ${off + b.prices.length + 0.5 > DAYS ? x.clipEnd : ''} ${held ? x.held : ''}`}
                        style={{
                          insetInlineStart: lead * CELL + 1,
                          width: (tail - lead) * CELL - 2,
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
                        <small className={s.num}>{due > 0 ? money(due) : STATUS[b.status].label}</small>
                      </button>
                    );
                  })}
                {todayAt >= 0 && todayAt < DAYS && <i className={x.nowLine} style={{ insetInlineStart: (todayAt + 0.5) * CELL }} aria-hidden="true" />}
              </div>
            </div>
          ))}
          <div className={x.occRow}>
            <span className={x.corner}>الإشغال</span>
            {days.map((d) => (
              <span key={d} className={`${x.occ} ${s.num}`} aria-label={`إشغال ${gDate(d)}: ${occupied(d)} من ${usable}`} role="img">
                {occupied(d)}/{usable}
              </span>
            ))}
          </div>
        </div>
      </div>
      <ul className={x.legend}>
        <li><i className={x.in} />مقيم</li>
        <li><i className={x.reserved} />حجز قادم</li>
        <li><i className={x.out} />غادر</li>
      </ul>
    </>
  );
}

/* ───────── وصول ومغادرة اليوم ───────── */
function Today({ ctx }: { ctx: Ctx }) {
  const { bookings } = ctx;
  const t = today();
  const [arrivingId, setArrivingId] = useState('');
  const arrivingNow = bookings.find((b) => b.id === arrivingId);
  const lists: { title: string; empty: string; rows: Booking[] }[] = [
    { title: 'وصول اليوم', empty: 'لا وصول متبقٍ', rows: bookings.filter((b) => b.status === 'reserved' && b.from <= t) },
    { title: 'مغادرة مستحقة', empty: 'لا مغادرة متبقية', rows: bookings.filter((b) => b.status === 'in' && endOf(b) <= t) },
    { title: 'المقيمون', empty: 'لا مقيمين', rows: bookings.filter((b) => b.status === 'in' && endOf(b) > t) },
    { title: 'غادروا اليوم', empty: 'لا مغادرة مسجلة', rows: bookings.filter((b) => b.status === 'out' && b.outOn === t) },
  ];
  return (
    <>
      <header className={x.toolbar}>
        <h1>اليوم</h1>
        <p className={x.range}>{gDate(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </header>
      <div className={x.tableWrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col">الغرفة</th>
              <th scope="col">النزيل</th>
              <th scope="col">الليالي</th>
              <th scope="col">المتبقي</th>
              <th scope="col">الإجراء</th>
            </tr>
          </thead>
          {lists.map((list) => (
            <tbody key={list.title}>
              <tr className={x.group}>
                <th scope="colgroup" colSpan={5}>
                  {list.title} <span className={s.num}>({list.rows.length})</span>
                </th>
              </tr>
              {list.rows.length === 0 && (
                <tr>
                  <td colSpan={5} className={x.quiet}>{list.empty}</td>
                </tr>
              )}
              {list.rows.map((b) => {
                const { due } = totals(b);
                return (
                  <tr key={b.id}>
                    <td className={s.num}>{b.room}</td>
                    <td className={x.nameCell}>
                      <Link to={ctx.hrefOf(b.id)} go={() => ctx.open(b.id)} className={x.guestLink}>{b.guest}</Link>
                      <small>
                        <span className={s.num}>{b.phone || 'بدون جوال'}</span>
                        {b.status === 'reserved' && b.from < t ? '، تأخر وصوله' : ''}
                        {b.status === 'in' && endOf(b) < t ? `، انتهت إقامته ${gDate(endOf(b))}` : ''}
                      </small>
                    </td>
                    <td>{nightsLabel(b.prices.length)}</td>
                    <td className={due > 0 ? x.owed : x.quiet}>{due > 0 ? <span className={s.num}>{money(due)}</span> : 'مسدد'}</td>
                    <td>
                      <div className={x.cellActions}>
                        {b.status === 'reserved' && t < endOf(b) && (
                          <button type="button" className={x.primary} onClick={() => setArrivingId(b.id)}>دخول</button>
                        )}
                        {b.status === 'reserved' && b.from < t && (
                          <button type="button" className={x.btn} onClick={() => cancelBooking(ctx, b, 'لم يحضر')}>لم يحضر</button>
                        )}
                        {b.status === 'in' && endOf(b) <= t && (
                          <button type="button" className={x.primary} onClick={() => (due > 0 ? ctx.open(b.id) : checkOut(ctx, b))}>
                            {due > 0 ? 'حصّل المتبقي' : 'مغادرة'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      {arrivingNow && (
        <CheckIn ctx={ctx} b={arrivingNow} room={ctx.rooms.find((r) => r.no === arrivingNow.room) as Room} onClose={() => setArrivingId('')} />
      )}
    </>
  );
}

/* ───────── قائمة الحجوزات ───────── */
function Guests({ ctx, find, onFound }: { ctx: Ctx; find: boolean; onFound: () => void }) {
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!find) return;
    search.current?.focus();
    onFound();
  }, [find, onFound]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status | 'all'>('all');
  const term = q.trim();
  const rows = ctx.bookings
    .filter((b) => (status === 'all' || b.status === status) && (!term || [b.guest, b.room, b.phone, b.ref].some((v) => v.toLowerCase().includes(term.toLowerCase()))))
    .sort((a, b) => a.from.localeCompare(b.from));
  const exportCsv = () => {
    const head = ['المرجع', 'النزيل', 'الجوال', 'الغرفة', 'من', 'إلى', 'الليالي', 'الإجمالي', 'المدفوع', 'المتبقي', 'الحالة'];
    const body = rows.map((b) => {
      const sum = totals(b);
      return [b.ref, b.guest, b.phone, b.room, b.from, endOf(b), b.prices.length, sum.total.toFixed(2), sum.paid.toFixed(2), sum.due.toFixed(2), STATUS[b.status].label];
    });
    // typed text starting with = + - @ would run as a formula in a spreadsheet
    const cell = (v: string | number) => `"${String(v).replace(/^([=+@]|-(?!\d))/, "'$1").replace(/"/g, '""')}"`;
    const csv = [head, ...body].map((row) => row.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `bookings-${today()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <header className={x.toolbar}>
        <h1>الحجوزات</h1>
        <button type="button" className={x.btn} disabled={!rows.length} onClick={exportCsv}>تصدير CSV</button>
      </header>
      <div className={x.filters}>
        <label className={`${x.field} ${x.grow}`}>
          <span>بحث بالاسم أو الغرفة أو الجوال أو المرجع <kbd>/</kbd></span>
          <input ref={search} className={x.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className={x.segmented} role="group" aria-label="حالة الحجز">
          {(['all', 'reserved', 'in', 'out', 'cancelled'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={status === v} onClick={() => setStatus(v)}>
              {v === 'all' ? 'الكل' : STATUS[v].label}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <div className={x.empty}>
          <p>{ctx.bookings.length === 0 ? 'لا حجوزات. أضف أول حجز من المخطط' : 'لا توجد حجوزات مطابقة'}</p>
          {ctx.bookings.length > 0 && (
            <button type="button" className={x.btn} onClick={() => { setQ(''); setStatus('all'); }}>
              مسح البحث
            </button>
          )}
        </div>
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">الغرفة</th>
                <th scope="col">النزيل</th>
                <th scope="col">الجوال</th>
                <th scope="col">الوصول</th>
                <th scope="col">الليالي</th>
                <th scope="col">الحالة</th>
                <th scope="col">المتبقي</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td className={s.num}>{b.room}</td>
                  <td className={x.nameCell}>
                    <Link to={ctx.hrefOf(b.id)} go={() => ctx.open(b.id)} className={x.guestLink}>{b.guest}</Link>
                    <small className={s.num}>{b.ref}</small>
                  </td>
                  <td><span className={s.num}>{b.phone || 'بدون'}</span></td>
                  <td>{gDate(b.from, { day: 'numeric', month: 'short' })}</td>
                  <td className={s.num}>{b.prices.length}</td>
                  <td><State t={STATUS[b.status].tone}>{STATUS[b.status].label}</State></td>
                  <td><span className={s.num}>{money(Math.max(0, totals(b).due))}</span></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6}>عدد الحجوزات: <span className={s.num}>{rows.length}</span></td>
                <td><span className={s.num}>{money(cents(rows.reduce((a, b) => a + Math.max(0, totals(b).due), 0)))}</span></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── حساب النزيل ───────── */
function Folio({ ctx, b }: { ctx: Ctx; b: Booking }) {
  const t = today();
  const room = ctx.rooms.find((r) => r.no === b.room) as Room;
  const sum = totals(b);
  const [label, setLabel] = useState('');
  const [price, setPrice] = useState('');
  const [chargeError, setChargeError] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState(METHODS[0]);
  const [payError, setPayError] = useState('');
  const [modal, setModal] = useState<'checkin' | 'checkout' | 'cancel' | null>(null);
  const [paying, runPay] = usePending();
  const arriving = b.status === 'reserved' && b.from <= t && t < endOf(b);
  const live = b.status === 'reserved' || b.status === 'in';
  const [reason, setReason] = useState('طلب النزيل');

  const extend = () => {
    const night = endOf(b);
    const other = conflict(ctx.bookings, b.id, b.room, night, 1);
    if (other) return ctx.notify(`الغرفة ${b.room} محجوزة باسم ${other.guest} ليلة ${gDate(night)}. انقل أحد الحجزين أولًا`, 'err');
    ctx.patch(b.id, (o) => ({ ...o, prices: [...o.prices, ...quote(ctx.rates, room.type, night, 1)] }));
    ctx.undo(`مُددت الإقامة ليلة ${gDate(night)}`, () => ctx.patch(b.id, (o) => ({ ...o, prices: o.prices.slice(0, b.prices.length) })));
  };
  const removeCharge = (c: Line) => {
    ctx.patch(b.id, (o) => ({ ...o, charges: o.charges.filter((i) => i.id !== c.id) }));
    ctx.undo(`حُذف ${c.label}`, () => ctx.patch(b.id, (o) => ({ ...o, charges: [...o.charges, c] })));
  };
  const copy = () => {
    const text = [ctx.hotel.name, `المرجع ${b.ref}`, b.guest, `الغرفة ${b.room}`, `من ${gDate(b.from)} إلى ${gDate(endOf(b))}`,
      `الإجمالي شامل الضريبة ${money(sum.total)}`, `المدفوع ${money(sum.paid)}`, `المتبقي ${money(sum.due)}`].join('\n');
    navigator.clipboard?.writeText(text).then(
      () => ctx.notify('نُسخ الملخص'),
      () => ctx.notify('تعذر النسخ. انسخ من الفاتورة', 'err'),
    );
  };

  const addCharge = (name: string, value: number) => {
    ctx.patch(b.id, (o) => ({ ...o, charges: [...o.charges, { id: uid(), label: name, amount: value, date: t }] }));
    ctx.notify(`أُضيف ${name} إلى الحساب`);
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
    if (value > sum.due) return setPayError(`المبلغ أكبر من المتبقي ${money(sum.due)} على الغرفة ${b.room}.`);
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
        <div className={x.grow}>
          <h1>
            غرفة <span className={s.num}>{b.room}</span>، {b.guest}
          </h1>
          <p>
            {b.city && `${b.city}، `}<span className={s.num}>{b.phone || 'بدون جوال'}</span>، {b.source}، <span className={s.num}>{b.ref}</span>
          </p>
          <p>
            {gDate(b.from)} إلى {gDate(endOf(b))}، {nightsLabel(b.prices.length)}، غرفة {TYPE[room.type]}
          </p>
          <div className={x.row}>
            <State t={STATUS[b.status].tone}>{STATUS[b.status].label}</State>
            {live && <State t={HK[room.hk].tone}>الغرفة {HK[room.hk].label}</State>}
          </div>
        </div>
        <div className={x.actions}>
          {arriving && (
            <button type="button" className={x.primary} onClick={() => setModal('checkin')}>
              <Icon name="door" /> سجّل الدخول
            </button>
          )}
          {b.status === 'in' && (
            <button type="button" className={x.primary} disabled={sum.due > 0} aria-describedby="due-note" onClick={() => setModal('checkout')}>
              <Icon name={sum.due > 0 ? 'lock' : 'check'} /> سجّل المغادرة
            </button>
          )}
          {(b.status === 'in' || arriving) && (
            <button type="button" className={x.btn} onClick={extend}>مدّد ليلة</button>
          )}
          {b.status === 'reserved' && b.from < t && (
            <button type="button" className={x.btn} onClick={() => cancelBooking(ctx, b, 'لم يحضر')}>لم يحضر</button>
          )}
          {b.status === 'reserved' && (
            <button type="button" className={x.btn} onClick={() => setModal('cancel')}>إلغاء الحجز</button>
          )}
          {live && (
            <button type="button" className={x.btn} onClick={() => ctx.askMove({ id: b.id, room: b.room, from: b.from })}>
              <Icon name="swap" /> نقل الحجز
            </button>
          )}
          {b.status === 'in' && sum.due > 0 && (
            <small id="due-note">المغادرة بعد سداد {money(sum.due)}</small>
          )}
          {b.status === 'reserved' && b.from > t && <small>الدخول يوم {gDate(b.from)}</small>}
          {b.status === 'cancelled' && <small>سبب الإلغاء: {b.cancelReason}</small>}
        </div>
      </header>

      <div className={x.folio}>
        <section className={x.bill} aria-label="كشف الحساب">
          <h2>كشف الحساب</h2>
          <div className={x.billHead}>
            <strong>{ctx.hotel.name}</strong>
            <span>الرقم الضريبي <span className={s.num}>{ctx.hotel.vat}</span></span>
            <span><span className={s.num}>{b.ref}</span>، {b.guest}، غرفة {b.room}، {nightsLabel(b.prices.length)}</span>
          </div>
          <ul>
            {(b.status === 'cancelled' ? [] : b.prices).map((p, i) => (
              <li key={i}>
                <span>
                  ليلة <small>{gDate(addDays(b.from, i))}</small>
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
                  <button type="button" className={x.remove} aria-label={`حذف ${c.label}`} onClick={() => removeCharge(c)}>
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
            <div><dt>الإجمالي شامل الضريبة</dt><dd>{sar(sum.total, 2)}</dd></div>
            {b.payments.map((p) => (
              <div key={p.id} className={x.paid}><dt>دفعة، {p.label}</dt><dd>{sar(p.amount, 2)}</dd></div>
            ))}
            <div className={x.due}>
              <dt>{sum.due > 0 ? 'المتبقي' : sum.due < 0 ? 'رصيد للنزيل' : 'الحساب مسدد'}</dt>
              <dd>{sar(Math.abs(sum.due), 2)}</dd>
            </div>
          </dl>
          <div className={x.billActions}>
            <button type="button" className={x.btn} onClick={() => window.print()}>طباعة الفاتورة</button>
            <button type="button" className={x.btn} onClick={copy}>نسخ للواتساب</button>
          </div>
        </section>

        <div className={x.stack}>
          {b.status === 'in' && (
            <section className={x.part}>
              <h2>الخدمات</h2>
              <div className={x.row}>
                {EXTRAS.map((e) => (
                  <button key={e.label} type="button" className={x.btn} onClick={() => addCharge(e.label, e.amount)}>
                    {e.label} {money(e.amount)}
                  </button>
                ))}
              </div>
              <form className={x.formGrid} onSubmit={submitCharge} noValidate>
                <label className={x.field}>
                  <span>خدمة أخرى</span>
                  <input className={x.input} value={label} onChange={(e) => setLabel(e.target.value)} />
                </label>
                <label className={x.field}>
                  <span>المبلغ قبل الضريبة</span>
                  <input className={x.input} type="number" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                </label>
                <button type="submit" className={x.btn}>أضف</button>
              </form>
              {chargeError && <p className={x.error} role="alert">{chargeError}</p>}
            </section>
          )}
          {b.status !== 'out' && sum.due > 0 && (
            <section className={x.part}>
              <h2>الدفع</h2>
              <div className={x.segmented} role="group" aria-label="طريقة الدفع">
                {METHODS.map((m) => (
                  <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}>
                    {m}
                  </button>
                ))}
              </div>
              <form className={x.formGrid} onSubmit={pay} noValidate>
                <label className={x.field}>
                  <span>المبلغ</span>
                  <input className={x.input} type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </label>
                <button type="button" className={x.btn} onClick={() => setAmount(sum.due.toFixed(2))}>كامل المتبقي</button>
                <button type="submit" className={x.primary} disabled={paying}>
                  {paying ? 'جارٍ التسجيل' : 'سجّل دفعة'}
                </button>
              </form>
              {payError && <p className={x.error} role="alert">{payError}</p>}
            </section>
          )}
          {b.status === 'out' && (
            <section className={x.part}>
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
            <button type="button" className={x.btn} onClick={() => setModal(null)}>تراجع</button>
            <button
              type="button"
              className={x.primary}
              onClick={() => {
                checkOut(ctx, b);
                setModal(null);
              }}
            >
              سجّل المغادرة
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'cancel' && (
        <Dialog title="إلغاء الحجز" onClose={() => setModal(null)}>
          <label className={x.field}>
            <span>سبب الإلغاء</span>
            <select className={x.input} value={reason} onChange={(e) => setReason(e.target.value)}>
              {['طلب النزيل', 'لم يحضر', 'حجز مكرر', 'لم يُدفع العربون'].map((v) => <option key={v}>{v}</option>)}
            </select>
          </label>
          <div className={x.dialogActions}>
            <button type="button" className={x.btn} onClick={() => setModal(null)}>تراجع</button>
            <button type="button" className={x.danger} onClick={() => { cancelBooking(ctx, b, reason); setModal(null); }}>ألغِ الحجز</button>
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
    <Dialog title={done ? `سلّم مفتاح ${b.room}` : `تسجيل دخول ${b.guest}`} onClose={onClose}>
      {done ? (
        <div className={x.issued} role="status">
          <dl className={x.slip}>
            <div><dt>الفندق</dt><dd>{ctx.hotel.name}</dd></div>
            <div><dt>الغرفة</dt><dd className={s.num}>{b.room}</dd></div>
            <div><dt>النزيل</dt><dd>{b.guest}</dd></div>
            <div><dt>صالح حتى</dt><dd>{gDate(endOf(b))}</dd></div>
          </dl>
          <button type="button" className={x.primary} onClick={onClose} autoFocus>
            تم التسليم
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
            <button type="button" className={x.btn} onClick={() => { onClose(); ctx.askMove({ id: b.id, room: b.room, from: b.from }); }}>
              غيّر الغرفة
            </button>
            {!occupant && room.hk === 'dirty' && (
              <button type="button" className={x.primary} onClick={() => ctx.setHk(room.no, 'clean')}>
                سجّلها نظيفة
              </button>
            )}
          </div>
        </>
      ) : (
        <form className={x.stack} onSubmit={submit} noValidate>
          <label className={x.field}>
            <span>آخر 4 أرقام من هوية النزيل</span>
            <input className={x.input} inputMode="numeric" maxLength={4} value={digits} onChange={(e) => setDigits(e.target.value)} />
          </label>
          <label className={x.check}>
            <input type="checkbox" checked={signed} onChange={(e) => setSigned(e.target.checked)} />
            وقّع النزيل على بطاقة التسجيل
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <button type="submit" className={x.primary} disabled={pending}>
            {pending ? 'جارٍ التسجيل' : 'سجّل الدخول'}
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
        className={x.stack}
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
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>الغرفة</span>
            <select className={x.input} value={room} onChange={(e) => setRoom(e.target.value)}>
              {ctx.rooms.map((r) => (
                <option key={r.no} value={r.no}>
                  {r.no}، {TYPE[r.type]}
                </option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>تاريخ الوصول</span>
            <input className={x.input} type="date" value={from} disabled={b.status === 'in'} onChange={(e) => setFrom(e.target.value)} />
          </label>
        </div>
        {problem ? (
          <p className={unchanged ? x.quiet : x.error} role="status">{problem}</p>
        ) : (
          <p className={x.good} role="status">الغرفة متاحة طوال المدة.</p>
        )}
        <div className={x.dialogActions}>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
          <button type="submit" className={x.primary} disabled={!!problem}>انقل الحجز</button>
        </div>
      </form>
    </Dialog>
  );
}

function NewBooking({ ctx, onClose, onSave }: { ctx: Ctx; onClose: () => void; onSave: (b: Booking) => void }) {
  const t = today();
  const [guest, setGuest] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('الرياض');
  const [room, setRoom] = useState(
    () => (ctx.rooms.find((r) => r.hk !== 'ooo' && !conflict(ctx.bookings, '', r.no, t, 2)) ?? ctx.rooms[0]).no,
  );
  const [source, setSource] = useState(SOURCES[0]);
  const [from, setFrom] = useState(t);
  const [nights, setNights] = useState(2);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const target = ctx.rooms.find((r) => r.no === room) as Room;
  const validDate = !!from && from >= t;
  const prices = validDate ? quote(ctx.rates, target.type, from, nights) : [];
  const net = prices.reduce((a, p) => a + p, 0);
  const clash = validDate ? conflict(ctx.bookings, '', room, from, nights) : undefined;
  const nameError = tried && guest.trim().length < 3 ? 'اكتب اسم النزيل كاملًا.' : '';
  const phoneError = tried && phone && !/^05\d{8}$/.test(phone) ? 'رقم الجوال 10 أرقام يبدأ بـ 05.' : '';
  const roomError = !validDate
    ? 'اختر تاريخًا من اليوم فصاعدًا.'
    : target.hk === 'ooo'
      ? `الغرفة ${room} خارج الخدمة.`
      : clash
        ? `الغرفة ${room} محجوزة باسم ${clash.guest} من ${gDate(clash.from)}. اختر غرفة أو تاريخًا آخر.`
        : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (guest.trim().length < 3 || (phone && !/^05\d{8}$/.test(phone)) || roomError) return;
    run(() =>
      onSave({ id: `b-${uid()}`, ref: `DY-${t.slice(2, 4)}${t.slice(5, 7)}-${String(Math.max(416, ...ctx.bookings.map((b) => Number(b.ref.slice(-4)))) + 7).padStart(4, '0')}`, source, guest: guest.trim(), phone, city: city.trim(), room, from, prices, status: 'reserved', charges: [], payments: [] }),
    );
  };

  return (
    <Dialog title="حجز جديد" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>اسم النزيل</span>
          <input className={x.input} value={guest} aria-invalid={!!nameError} onChange={(e) => setGuest(e.target.value)} />
          {nameError && <em className={x.error}>{nameError}</em>}
        </label>
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>الجوال (اختياري)</span>
            <input className={x.input} type="tel" dir="ltr" value={phone} aria-invalid={!!phoneError} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label className={x.field}>
            <span>المدينة</span>
            <input className={x.input} value={city} onChange={(e) => setCity(e.target.value)} />
          </label>
          <label className={x.field}>
            <span>الغرفة</span>
            <select className={x.input} value={room} onChange={(e) => setRoom(e.target.value)}>
              {ctx.rooms.map((r) => (
                <option key={r.no} value={r.no}>
                  {r.no}، {TYPE[r.type]}
                </option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>المصدر</span>
            <select className={x.input} value={source} onChange={(e) => setSource(e.target.value)}>
              {SOURCES.map((v) => <option key={v}>{v}</option>)}
            </select>
          </label>
          <label className={x.field}>
            <span>الوصول</span>
            <input className={x.input} type="date" min={t} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className={x.field}>
            <span>عدد الليالي</span>
            <select className={x.input} value={nights} onChange={(e) => setNights(Number(e.target.value))}>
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
          <div className={x.quoteBox}>
            <ul>
              {prices.map((p, i) => (
                <li key={i}><span>{gDate(addDays(from, i), { weekday: 'short', day: 'numeric', month: 'short' })}</span> <b className={s.num}>{money(p)}</b></li>
              ))}
            </ul>
            <p className={x.good}>الإجمالي شامل الضريبة {money(cents(net + cents(net * 0.15)))}</p>
          </div>
        )}
        <div className={x.dialogActions}>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
          <button type="submit" className={x.primary} disabled={pending || !!roomError}>
            {pending ? 'جارٍ الحفظ' : 'احفظ الحجز'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── الإشراف الداخلي ───────── */
function Housekeeping({ ctx }: { ctx: Ctx }) {
  const [closing, setClosing] = useState<Room | null>(null);
  const states = Object.keys(HK) as Hk[];
  const nextArrival = (no: string) =>
    ctx.bookings.filter((b) => b.room === no && b.status === 'reserved' && b.from >= today()).map((b) => b.from).sort()[0];
  const change = (no: string, hk: Hk, text: string) => {
    ctx.setHk(no, hk);
    ctx.notify(`الغرفة ${no}: ${text}`);
  };
  const upcoming = (no: string) => ctx.bookings.filter((b) => b.room === no && (b.status === 'in' || b.status === 'reserved')).length;
  return (
    <>
      <header className={x.toolbar}>
        <h1>الإشراف الداخلي</h1>
        <p className={x.range}>{states.map((hk) => `${HK[hk].label}: ${ctx.rooms.filter((r) => r.hk === hk).length}`).join('، ')}</p>
      </header>
      <div className={x.tableWrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col">الغرفة</th>
              <th scope="col">النوع</th>
              <th scope="col">الحالة</th>
              <th scope="col">النزيل</th>
              <th scope="col">الوصول القادم</th>
              <th scope="col">الإجراء</th>
            </tr>
          </thead>
          <tbody>
            {[...ctx.rooms].sort((a, b) => a.no.localeCompare(b.no, 'en', { numeric: true })).map((r) => {
              const guest = ctx.bookings.find((b) => b.room === r.no && b.status === 'in');
              const next = nextArrival(r.no);
              return (
                <tr key={r.no}>
                  <td className={s.num}>{r.no}</td>
                  <td>{TYPE[r.type]}</td>
                  <td className={x.nameCell}>
                    <State t={HK[r.hk].tone}>{HK[r.hk].label}</State>
                    {r.hk === 'ooo' && r.note && <small>{r.note}</small>}
                  </td>
                  <td className={guest ? x.nameCell : x.quiet}>{guest ? guest.guest : 'شاغرة'}</td>
                  <td className={next ? undefined : x.quiet}>{next ? gDate(next, { day: 'numeric', month: 'short' }) : 'لا يوجد'}</td>
                  <td>
                    <div className={x.cellActions}>
                      {r.hk === 'dirty' && (
                        <button type="button" className={x.primary} onClick={() => change(r.no, 'clean', 'نُظّفت')}>نُظّفت</button>
                      )}
                      {r.hk === 'clean' && (
                        <button type="button" className={x.primary} onClick={() => change(r.no, 'inspected', 'فُحصت')}>اعتمد الفحص</button>
                      )}
                      {r.hk === 'ooo' && (
                        <button type="button" className={x.primary} onClick={() => change(r.no, 'dirty', 'عادت للخدمة وتحتاج تنظيفًا')}>أعدها للخدمة</button>
                      )}
                      {ready(r) && (
                        <button type="button" className={x.btn} onClick={() => change(r.no, 'dirty', 'تحتاج تنظيفًا')}>تحتاج تنظيفًا</button>
                      )}
                      {r.hk !== 'ooo' && !guest && (
                        <button type="button" className={x.btn} onClick={() => setClosing(r)}>إخراج من الخدمة</button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {closing && (
        <Dialog title={`إخراج الغرفة ${closing.no} من الخدمة`} onClose={() => setClosing(null)}>
          <p>
            {upcoming(closing.no) > 0
              ? `على هذه الغرفة حجوزات قادمة (${upcoming(closing.no)}). انقلها أولًا من المخطط.`
              : 'لن تقبل الغرفة حجوزات جديدة حتى تعيدها للخدمة.'}
          </p>
          <div className={x.dialogActions}>
            <button type="button" className={x.btn} onClick={() => setClosing(null)}>تراجع</button>
            <button
              type="button"
              className={x.danger}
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
function RatesPage({ rates, onSave, setup }: { rates: Rates; onSave: (r: Rates) => void; setup: { to: string; go: () => void } }) {
  const flat = () =>
    Object.fromEntries(SEASONS.flatMap((se) => TYPES.map((ty) => [`${se}.${ty}`, String(rates[se][ty])]))) as Record<string, string>;
  const [draft, setDraft] = useState(flat);
  const [type, setType] = useState<RoomType>('std');
  const [pending, run] = usePending();
  const bad = (v: string) => !/^\d+$/.test(v) || Number(v) < 50 || Number(v) > 10000;
  const invalid = Object.values(draft).some(bad);
  const dirty = SEASONS.some((se) => TYPES.some((ty) => draft[`${se}.${ty}`] !== String(rates[se][ty])));
  const next = Array.from({ length: DAYS }, (_, i) => addDays(today(), i));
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
      <header className={x.toolbar}>
        <h1>أسعار الليلة</h1>
        <Link to={setup.to} go={setup.go} className={x.textLink}>فندقي</Link>
      </header>
      <form className={x.stack} onSubmit={save} noValidate>
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.rateTable}`}>
            <thead>
              <tr>
                <th scope="col">نوع الغرفة</th>
                {SEASONS.map((se) => <th key={se} scope="col">{SEASON[se]}</th>)}
              </tr>
            </thead>
            <tbody>
              {TYPES.map((ty) => (
                <tr key={ty}>
                  <th scope="row">{TYPE[ty]}</th>
                  {SEASONS.map((se) => {
                    const key = `${se}.${ty}`;
                    return (
                      <td key={se}>
                        <input
                          className={x.input}
                          inputMode="numeric"
                          dir="ltr"
                          aria-label={`${TYPE[ty]}، ${SEASON[se]}`}
                          value={draft[key]}
                          aria-invalid={bad(draft[key])}
                          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                        />
                        {bad(draft[key]) && <em className={x.error}>من 50 إلى 10000</em>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={x.quiet}>
          بالريال قبل الضريبة. إجازة منتصف العام من {gDate(addDays(today(), 7))} إلى {gDate(addDays(today(), 20))}. التغيير يسري على الحجوزات الجديدة.
        </p>
        <div className={x.dialogActions}>
          <button type="button" className={x.btn} disabled={!dirty} onClick={() => setDraft(flat())}>تجاهل التعديلات</button>
          <button type="submit" className={x.primary} disabled={!dirty || invalid || pending}>
            {pending ? 'جارٍ الحفظ' : 'احفظ الأسعار'}
          </button>
        </div>
      </form>
      <section className={x.part}>
        <div className={x.toolbar}>
          <h2>الأسبوعان القادمان</h2>
          <div className={x.segmented} role="group" aria-label="نوع الغرفة">
            {TYPES.map((ty) => (
              <button key={ty} type="button" aria-pressed={type === ty} onClick={() => setType(ty)}>{TYPE[ty]}</button>
            ))}
          </div>
        </div>
        <div className={x.tableWrap} role="region" aria-label="سعر كل ليلة خلال أسبوعين" tabIndex={0}>
          <ol className={x.priceRow}>
            {next.map((d) => (
              <li key={d}>
                <span>{gDate(d, { weekday: 'short' })} <span className={s.num}>{gDate(d, { day: 'numeric' })}</span></span>
                <b className={s.num}>{rates[seasonOf(d)][type]}</b>
                <small>{SEASON[seasonOf(d)]}</small>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

/* ───────── فندقي ───────── */
/** Reads "101-108, 201" into room numbers; null when a part is neither a number nor a range. */
function parseRooms(text: string): string[] | null {
  const out: string[] = [];
  for (const part of text.split(/[,،]/).map((v) => v.trim()).filter(Boolean)) {
    const m = /^(\d{1,4})(?:\s*-\s*(\d{1,4}))?$/.exec(part);
    if (!m) return null;
    const a = Number(m[1]);
    const z = Number(m[2] ?? m[1]);
    if (z < a || z - a > 49) return null;
    for (let n = a; n <= z; n++) out.push(String(n));
  }
  return out;
}

function Setup({ ctx, onApply }: { ctx: Ctx; onApply: (h: Hotel, rooms: Room[]) => void }) {
  const [name, setName] = useState(ctx.hotel.name);
  const [vat, setVat] = useState(ctx.hotel.vat);
  const [nums, setNums] = useState(
    () => Object.fromEntries(TYPES.map((ty) => [ty, ctx.rooms.filter((r) => r.type === ty).map((r) => r.no).join(', ')])) as Record<RoomType, string>,
  );
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('اكتب اسم الفندق.');
    if (!/^3\d{13}3$/.test(vat)) return setError('الرقم الضريبي 15 رقمًا يبدأ وينتهي بالرقم 3.');
    const lists = TYPES.map((ty) => ({ ty, list: parseRooms(nums[ty]) }));
    if (lists.some((l) => !l.list)) return setError('اكتب الأرقام هكذا: 101-108 أو 101, 102.');
    const rooms = lists.flatMap((l) => (l.list ?? []).map((no): Room => ({ no, type: l.ty, hk: 'clean' })));
    if (!rooms.length) return setError('أضف غرفة واحدة على الأقل.');
    if (new Set(rooms.map((r) => r.no)).size !== rooms.length) return setError('رقم غرفة مكرر. راجع القوائم.');
    // Bookings stay on record, so their rooms must stay on the list; kept rooms keep their state.
    const lost = ctx.rooms.find((r) => !rooms.some((n) => n.no === r.no) && ctx.bookings.some((b) => b.room === r.no));
    if (lost) return setError(`على الغرفة ${lost.no} حجوزات مسجلة. أبقها في القائمة.`);
    setError('');
    onApply({ name: name.trim(), vat }, rooms.map((r) => ({ ...ctx.rooms.find((o) => o.no === r.no), ...r, hk: ctx.rooms.find((o) => o.no === r.no)?.hk ?? r.hk })));
  };
  return (
    <>
      <header className={x.toolbar}>
        <h1>فندقي</h1>
      </header>
      <form className={x.setup} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>اسم الفندق</span>
          <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>الرقم الضريبي</span>
          <input className={x.input} inputMode="numeric" dir="ltr" maxLength={15} value={vat} onChange={(e) => setVat(e.target.value)} />
        </label>
        {TYPES.map((ty) => (
          <label key={ty} className={x.field}>
            <span>أرقام الغرف: {TYPE[ty]}</span>
            <input className={x.input} dir="ltr" placeholder="101-108" value={nums[ty]} onChange={(e) => setNums({ ...nums, [ty]: e.target.value })} />
          </label>
        ))}
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={x.dialogActions}>
          <button type="submit" className={x.primary}>احفظ</button>
        </div>
      </form>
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
  const [bookings, setBookings] = usePersisted('diyafa:v2-stays', seedBookings);
  const [rooms, setRooms] = usePersisted('diyafa:v2-units', seedRooms);
  const [rates, setRates] = usePersisted('diyafa:v2-rates', baseRates);
  const [toast, notify] = useToast();
  const [moving, setMoving] = useState<Move | null>(null);
  const [creating, setCreating] = useState(false);
  const [hotel, setHotel] = usePersisted('diyafa:v2-hotel', HOTEL);
  const [undo, setUndo] = useState<{ text: string; fn: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(timer);
  }, [undo]);
  const [jump, setJump] = useState(0);
  const [find, setFind] = useState(false);
  const found = useCallback(() => setFind(false), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement;
      if (el.closest('input, select, textarea, [contenteditable]') || document.querySelector('[role="dialog"]')) return;
      if (e.code === 'KeyN') setCreating(true);
      else if (e.code === 'Slash') {
        setFind(true);
        go('booking');
      } else if (e.code === 'KeyT') {
        setJump((n) => n + 1);
        go('chart');
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);
  const current = bookings.find((b) => b.id === param);
  // Sample bookings have five-digit ids (b-24817); ids made at the desk are longer.
  useStartBlank(() => {
    setBookings((list) => list.filter((b) => !/^b-\d{5}$/.test(b.id)));
    // only rooms still in their sample state are cleared; the visitor's status and notes stay
    const seeded = new Map(seedRooms().map((r) => [r.no, r]));
    setRooms((list) => list.map((r) => (seeded.get(r.no)?.hk === r.hk && seeded.get(r.no)?.note === r.note ? { no: r.no, type: r.type, hk: 'clean' } : r)));
    setUndo(null);
    setMoving(null);
    setCreating(false);
    go('chart');
  });
  useTitle(`${page === 'booking' && current ? current.guest : NAV.find((n) => n.id === page)?.label ?? 'فندقي'} | ضيافة`);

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
    hotel,
    undo: (text, fn) => setUndo({ text, fn }),
  };

  return (
    <div className={x.theme}>
      <aside className={x.side}>
        <div className={x.brand}>
          <strong>ضيافة</strong>
          <small>{hotel.name}</small>
        </div>
        <nav className={x.nav} aria-label="أقسام النظام">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id} className={x.navLink}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
      </aside>

      <main key={`${page}/${param}`} className={x.main}>
        {page === 'chart' && <Chart key={jump} ctx={ctx} onNew={() => setCreating(true)} />}
        {page === 'today' && <Today ctx={ctx} />}
        {page === 'booking' &&
          (current ? (
            <Folio ctx={ctx} b={current} />
          ) : param ? (
            <>
              <h1>الحجز غير موجود</h1>
              <div className={x.empty}>
                <p>لا يوجد حجز بهذا الرقم</p>
                <Link to={href('booking')} go={() => go('booking')} className={x.btn}>العودة إلى الحجوزات</Link>
              </div>
            </>
          ) : (
            <Guests ctx={ctx} find={find} onFound={found} />
          ))}
        {page === 'housekeeping' && <Housekeeping ctx={ctx} />}
        {page === 'rates' && (
          <RatesPage
            setup={{ to: href('setup'), go: () => go('setup') }}
            rates={rates}
            onSave={(r) => {
              setRates(r);
              notify('حُفظت الأسعار الجديدة');
            }}
          />
        )}
        {page === 'setup' && (
          <Setup
            ctx={ctx}
            onApply={(h, list) => {
              setHotel(h);
              setRooms(list);
              setUndo(null);
              notify('حُفظت بيانات الفندق');
              go('rates');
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
            notify(`سُجل حجز ${b.guest}، غرفة ${b.room}`);
          }}
        />
      )}
      <Toast toast={toast} />
      {undo && (
        <div className={x.undo} role="status">
          <span>{undo.text}</span>
          <button type="button" onClick={() => { undo.fn(); setUndo(null); }}>تراجع</button>
        </div>
      )}
    </div>
  );
}
