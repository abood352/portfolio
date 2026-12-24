import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './mazad.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['hall', 'lot', 'watch', 'mine', 'pay'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

const ME = 'me';
const MY_PADDLE = 147;
const PREMIUM = 0.1;
const VAT = 0.15;
/** added when the destination city differs from where the lot is stored */
const INTERCITY = 60;
const PAY_DAYS = 3;
const DAY_MS = 86_400_000;
const CITIES = ['الرياض', 'جدة', 'أبها', 'الدمام', 'الخبر', 'المدينة المنورة', 'الطائف', 'تبوك'];
/** a bid inside the last window pushes the close back, so nobody wins by sniping */
const EXTEND = 15;

/* ───────── catalog ───────── */
type Kind = 'watch' | 'rug' | 'vase' | 'canvas' | 'chair' | 'camera' | 'pot' | 'coin' | 'lantern';
type Category = 'ساعات' | 'سجاد' | 'فنون' | 'مقتنيات' | 'أثاث';
const CATEGORIES: ('الكل' | Category)[] = ['الكل', 'ساعات', 'سجاد', 'فنون', 'مقتنيات', 'أثاث'];

interface Lot {
  id: string;
  no: number;
  title: string;
  category: Category;
  kind: Kind;
  start: number;
  step: number;
  estimate?: [number, number];
  /** packing and courier fee inside the lot's own city */
  ship: number;
  /** where the winner collects it */
  pickup: string;
  /** highest amount the simulated rivals will reach */
  cap: number;
  /** a rival considers bidding every `pace` seconds */
  pace: number;
  city: string;
  condition: string;
  note: string;
}

const LOTS: Lot[] = [
  { id: 'dallah', no: 12, title: 'دلة بغدادية نحاس، ختم على القاعدة', category: 'مقتنيات', kind: 'pot', start: 600, step: 50, estimate: [900, 1600], cap: 1500, pace: 7, ship: 45, pickup: 'مخزن القاعة، حي العليا بالرياض', city: 'الرياض', condition: 'جيدة، أثر استعمال على القاعدة', note: 'نحاس بنقش هندسي يدوي ومقبض أصلي. الختم على القاعدة ظاهر جزئياً.' },
  { id: 'chrono', no: 13, title: 'ساعة سويسرية تعبئة يدوية، 36 ملم، الستينات تقريباً', category: 'ساعات', kind: 'watch', start: 2400, step: 200, estimate: [3500, 5200], cap: 4800, pace: 9, ship: 35, pickup: 'نقطة التسليم، حي الروضة بجدة', city: 'جدة', condition: 'جيدة، خدوش في العلبة', note: 'علبة فولاذية وميناء فاتح. السوار الجلدي مستبدل وليس أصلياً.' },
  { id: 'rug', no: 14, title: 'سجادة صوف يدوية 196 × 287 سم، ألوان نباتية، من مقتنيات بيت قديم في رجال ألمع', category: 'سجاد', kind: 'rug', start: 1800, step: 150, estimate: [2800, 4000], cap: 3600, pace: 11, ship: 140, pickup: 'نقطة التسليم، حي المنسك بأبها', city: 'أبها', condition: 'جيدة، بهتان في أحد الأطراف', note: 'صوف منسوج يدوياً، 196 × 287 سم. الأهداب متفاوتة الطول.' },
  { id: 'canvas', no: 15, title: 'لوحة زيتية: ميناء عند الغروب', category: 'فنون', kind: 'canvas', start: 1200, step: 100, estimate: [2000, 3200], cap: 2700, pace: 8, ship: 95, pickup: 'نقطة التسليم، حي الشاطئ بالدمام', city: 'الدمام', condition: 'جيدة جداً، خدش صغير في الإطار', note: 'زيت على قماش 60 × 80 سم. موقعة أسفل اليمين «هـ. المطيري». خدش صغير في الإطار.' },
  { id: 'chair', no: 16, title: 'كرسي خشب ساج بمقعد جلد', category: 'أثاث', kind: 'chair', start: 700, step: 50, estimate: [1100, 1700], cap: 1450, pace: 10, ship: 120, pickup: 'مخزن القاعة، حي العليا بالرياض', city: 'الرياض', condition: 'جيدة، مرمم بجلد معاد الشد', note: 'هيكل ساج وجلد أعيد شده. ارتفاع المقعد 45 سم.' },
  { id: 'camera', no: 17, title: 'كاميرا فيلم بعدسة ثابتة', category: 'مقتنيات', kind: 'camera', start: 500, step: 50, estimate: [800, 1200], cap: 1050, pace: 12, ship: 40, pickup: 'نقطة التسليم، حي العقربية بالخبر', city: 'الخبر', condition: 'مقبولة، الغالق يعمل، العداد غير مفحوص', note: 'هيكل معدني مع حقيبة جلدية بها تشقق عند الحزام.' },
  { id: 'vase', no: 18, title: 'مزهرية خزف مزججة', category: 'فنون', kind: 'vase', start: 400, step: 40, estimate: [700, 1100], cap: 960, pace: 9, ship: 75, pickup: 'نقطة التسليم، حي قباء بالمدينة المنورة', city: 'المدينة المنورة', condition: 'ممتازة، دون شروخ', note: 'ارتفاع 38 سم بطلاء أخضر متدرج. نقطتا طلاء ناقص عند القاعدة.' },
  { id: 'lantern', no: 11, title: 'فانوس نحاسي بزجاج ملون', category: 'مقتنيات', kind: 'lantern', start: 300, step: 25, cap: 650, pace: 9, ship: 55, pickup: 'نقطة التسليم، حي شهار بالطائف', city: 'الطائف', condition: 'جيدة، أكسدة على الحلقة', note: 'أربعة ألواح زجاجية سليمة وحلقة تعليق.' },
  { id: 'coins', no: 10, title: 'مجموعة عملات تذكارية', category: 'مقتنيات', kind: 'coin', start: 900, step: 100, estimate: [1400, 2000], cap: 1900, pace: 9, ship: 30, pickup: 'نقطة التسليم، حي المروج بتبوك', city: 'تبوك', condition: 'جيدة، أكسدة على قطعتين', note: '11 قطعة من أصل 12 في علبة مبطنة. قطعتان عليهما أكسدة.' },
];
const lotById = new Map(LOTS.map((l) => [l.id, l]));

/* ───────── state ───────── */
interface Bid {
  who: number | typeof ME;
  amount: number;
  at: number;
  auto?: boolean;
}
interface LotState {
  bids: Bid[];
  /** closing time (epoch ms); for a lot you won this is also the moment it was won */
  end: number;
  max: number;
}
type Delivery = 'pickup' | 'ship';
type Method = 'transfer' | 'card' | 'desk';
interface Order {
  code: string;
  delivery: Delivery;
  name: string;
  phone: string;
  day: string;
  slot: string;
  place: string;
  city: string;
  method: Method;
  total: number;
}
interface State {
  /** last simulated instant (epoch ms) */
  now: number;
  lots: Record<string, LotState>;
  watch: string[];
  orders: Record<string, Order>;
}

function seed(): State {
  const now = Date.now();
  const make = (id: string, secs: number, who: Bid['who'][]): [string, LotState] => {
    const l = lotById.get(id)!;
    const bids = who.map((w, i): Bid => ({ who: w, amount: l.start + l.step * i, at: now - (who.length - i) * 47_000 }));
    return [id, { bids, end: now + secs * 1000, max: 0 }];
  };
  return {
    now,
    watch: ['chrono', 'canvas'],
    orders: {},
    lots: Object.fromEntries([
      make('dallah', 95, [119, 158, 119, 203]),
      make('chrono', 210, [112, 133, 112]),
      make('rug', 420, [158, 104]),
      make('canvas', 660, [126, 216, 126, 216, ME]),
      make('chair', 1100, [104]),
      make('camera', 1900, []),
      make('vase', 3900, [133, 171]),
      make('lantern', -1, [119, ME, 158, ME, 119, ME]),
      make('coins', -1, [ME, 112, 203]),
    ]),
  };
}

/** reopen the catalog; lots already won by this paddle stay as they are */
function nextSession(state: State): State {
  const fresh = seed();
  for (const l of LOTS) {
    const st = state.lots[l.id];
    if (st.end <= state.now && leading(st)) fresh.lots[l.id] = st;
  }
  return { ...fresh, orders: state.orders, watch: state.watch };
}

/** most recent Thursday, the day the session opens */
function sessionDay(now: number) {
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 3) % 7));
  return d.toISOString();
}

const priceOf = (l: Lot, st: LotState) => st.bids.at(-1)?.amount ?? l.start;
const minNext = (l: Lot, st: LotState) => (st.bids.length ? priceOf(l, st) + l.step : l.start);
const leading = (st: LotState) => st.bids.at(-1)?.who === ME;
const bidByMe = (st: LotState) => st.bids.some((b) => b.who === ME);

function push(st: LotState, bid: Bid): LotState {
  const end = st.end - bid.at < EXTEND * 1000 ? bid.at + EXTEND * 1000 : st.end;
  return { ...st, end, bids: [...st.bids, bid] };
}

/** the proxy bidder: answer a rival with one step, never above my ceiling */
function autoAnswer(l: Lot, st: LotState, t: number): LotState {
  if (!st.max || leading(st) || st.end <= t) return st;
  const next = minNext(l, st);
  return next <= st.max ? push(st, { who: ME, amount: next, at: t, auto: true }) : st;
}

const PADDLES = [104, 112, 119, 126, 133, 158, 171, 203, 216];

/** replay every second since the last tick, so time keeps moving while the tab is closed */
function tick(state: State, now: number): State {
  if (now - state.now < 1000) return state;
  const lots = { ...state.lots };
  let at = state.now + 1000;
  for (; at <= now && LOTS.some((l) => lots[l.id].end > at); at += 1000) {
    const sec = Math.floor(at / 1000);
    for (const l of LOTS) {
      let st = lots[l.id];
      if (st.end <= at || (sec + l.no * 3) % l.pace !== 0) continue;
      const next = minNext(l, st);
      if (next > l.cap) continue;
      let who = PADDLES[(sec * 7 + l.no) % PADDLES.length];
      if (who === st.bids.at(-1)?.who) who = PADDLES[(sec * 7 + l.no + 1) % PADDLES.length];
      st = autoAnswer(l, push(st, { who, amount: next, at }), at);
      lots[l.id] = st;
    }
  }
  return { ...state, now, lots };
}

const secsLeft = (st: LotState, now: number) => Math.ceil((st.end - now) / 1000);

function clock(secs: number) {
  const v = Math.max(0, secs);
  const mm = String(Math.floor((v % 3600) / 60)).padStart(2, '0');
  const ss = String(v % 60).padStart(2, '0');
  return v >= 3600 ? `${Math.floor(v / 3600)}:${mm}:${ss}` : `${mm}:${ss}`;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function bill(hammer: number, shipping = 0) {
  const premium = round2(hammer * PREMIUM);
  const vat = round2((hammer + premium + shipping) * VAT);
  return { hammer, premium, shipping, vat, total: round2(hammer + premium + shipping + vat) };
}

const shippingFee = (l: Lot, city: string) => l.ship + (city === l.city ? 0 : INTERCITY);
const invoiceNo = (l: Lot) => `26-${String(370 + l.no).padStart(4, '0')}`;
const clockTime = (ms: number) => new Date(ms).toLocaleTimeString('en-GB');
const paddleOf = (b: Bid) => (b.who === ME ? MY_PADDLE : b.who);

function downloadCsv(lot: Lot, bids: Bid[]) {
  const rows = [['المضرب', 'المبلغ (ر.س)', 'الوقت', 'تلقائية'], ...bids.map((b) => [paddleOf(b), b.amount, clockTime(b.at), b.auto ? 'نعم' : 'لا'])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `mazad-lot-${lot.no}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const bidsLabel = (n: number) => (n === 0 ? 'لا مزايدات بعد' : arCount(n, 'مزايدة واحدة', 'مزايدتان', 'مزايدات', 'مزايدة'));

/* ───────── small pieces ───────── */
function Art({ kind }: { kind: Kind }) {
  const ink = '#17190f';
  const green = '#1f5138';
  const wheat = '#e9d6a0';
  const paper = '#fcf8ee';
  const shapes: Record<Kind, ReactNode> = {
    watch: (<><path d="M38 6h24v22H38zM38 72h24v22H38z" fill={green} /><circle cx="50" cy="50" r="26" fill={paper} stroke={ink} strokeWidth="5" /><path d="M50 34v16l11 7" stroke={ink} strokeWidth="4" fill="none" /></>),
    rug: (<><rect x="20" y="12" width="60" height="76" fill={green} /><rect x="27" y="19" width="46" height="62" fill="none" stroke={wheat} strokeWidth="3" /><path d="M50 30l16 20-16 20-16-20z" fill={wheat} /><path d="M24 6v6M36 6v6M50 6v6M64 6v6M76 6v6M24 88v6M36 88v6M50 88v6M64 88v6M76 88v6" stroke={green} strokeWidth="3" /></>),
    vase: (<><path d="M40 12h20l-3 14c14 8 21 20 19 34-2 16-12 28-26 28S26 76 24 60c-2-14 5-26 19-34z" fill={green} /><path d="M27 52c14 8 32 8 46 0" stroke={wheat} strokeWidth="4" fill="none" /></>),
    canvas: (<><rect x="10" y="18" width="80" height="64" fill={ink} /><rect x="17" y="25" width="66" height="50" fill={wheat} /><circle cx="60" cy="46" r="10" fill={paper} /><path d="M17 55h66v20H17z" fill={green} /><path d="M32 55V34l14 18z" fill={ink} /></>),
    chair: (<><path d="M30 10h8v80h-8zM66 46h8v44h-8z" fill={ink} /><rect x="30" y="16" width="30" height="24" fill={green} /><rect x="28" y="48" width="48" height="11" fill={green} /></>),
    camera: (<><rect x="12" y="30" width="76" height="48" rx="3" fill={ink} /><path d="M32 30l6-10h24l6 10z" fill={green} /><circle cx="50" cy="54" r="18" fill={paper} /><circle cx="50" cy="54" r="10" fill={green} /></>),
    pot: (<><path d="M34 38h30c10 16 12 34 4 48H30c-8-14-6-32 4-48z" fill={wheat} stroke={ink} strokeWidth="3" /><path d="M38 38c0-10 6-14 11-18 5 4 11 8 11 18z" fill={wheat} stroke={ink} strokeWidth="3" /><path d="M34 50L12 32M66 46c20-4 22 26 4 30" fill="none" stroke={ink} strokeWidth="4" /><circle cx="49" cy="14" r="5" fill={green} /><path d="M31 66h36" stroke={green} strokeWidth="4" /></>),
    coin: (<><circle cx="40" cy="44" r="27" fill={wheat} stroke={ink} strokeWidth="3" /><circle cx="62" cy="60" r="27" fill={wheat} stroke={ink} strokeWidth="3" /><path d="M62 45l4 10h11l-9 7 3 11-9-6-9 6 3-11-9-7h11z" fill={green} /></>),
    lantern: (<><path d="M42 8h16v10H42zM30 30l20-14 20 14zM34 76h32l-6 14H40z" fill={ink} /><path d="M32 32h36l-4 42H36z" fill={wheat} /><path d="M50 32v42M34 53h32" stroke={green} strokeWidth="3" /></>),
  };
  return (
    <span className={x.art} aria-hidden="true">
      <svg viewBox="0 0 100 100">{shapes[kind]}</svg>
    </span>
  );
}

function Nothing({ title, hint, action }: { title: string; hint?: string; action: ReactNode }) {
  return (
    <div className={x.nothing}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Countdown({ left }: { left: number }) {
  if (left <= 0) return <span className={x.closed}>أغلقت</span>;
  const urgent = left <= 30;
  return (
    <span className={`${x.count} ${urgent ? x.urgent : ''}`}>
      <Icon name="clock" size={14} />
      <span className={x.digits}>{clock(left)}</span>
      {urgent && <span>ينتهي الآن</span>}
    </span>
  );
}

function Standing({ st, left }: { st: LotState; left: number }) {
  if (!bidByMe(st)) return null;
  const lead = leading(st);
  const text = left <= 0 ? (lead ? 'رست عليك' : 'لم ترسُ عليك') : lead ? 'أنت المتصدر' : 'تجاوزك مزايد';
  return (
    <span className={`${x.standing} ${lead ? x.good : x.behind}`}>
      <Icon name={lead ? 'check' : 'alert'} size={13} />
      {text}
    </span>
  );
}

function WatchButton({ on, title, toggle }: { on: boolean; title: string; toggle: () => void }) {
  return (
    <button type="button" className={`${x.watch} ${on ? x.watchOn : ''}`} aria-pressed={on} aria-label={`متابعة ${title}`} onClick={toggle}>
      <Icon name="eye" size={20} />
    </button>
  );
}

interface RowProps {
  lot: Lot;
  st: LotState;
  now: number;
  watched: boolean;
  toggle: () => void;
  href: Href;
  go: Go;
}

function LotRow({ lot, st, now, watched, toggle, href, go }: RowProps) {
  const left = secsLeft(st, now);
  return (
    <li className={x.row}>
      <Link to={href('lot', lot.id)} go={() => go('lot', lot.id)} className={x.rowLink}>
        <span className={x.lotNo}>
          <span className={x.srOnly}>القطعة </span>
          {lot.no}
        </span>
        <Art kind={lot.kind} />
        <span className={x.rowText}>
          <strong>{lot.title}</strong>
          <span className={x.meta}>{bidsLabel(st.bids.length)}</span>
          <span className={x.rowPrice}>{sar(priceOf(lot, st))}</span>
          <span className={x.rowFoot}>
            <Countdown left={left} />
            <Standing st={st} left={left} />
          </span>
        </span>
      </Link>
      <WatchButton on={watched} title={lot.title} toggle={toggle} />
    </li>
  );
}

/** the auctioneer's book: newest first, each beaten amount struck through, the next line left blank */
function Book({ lot, st, left }: { lot: Lot; st: LotState; left: number }) {
  const [all, setAll] = useState(false);
  const ordered = st.bids.map((b, i) => ({ b, i })).reverse();
  const shown = all ? ordered : ordered.slice(0, 6);
  const cols = all ? 4 : 3;
  const last = st.bids.at(-1);
  return (
    <section className={x.log}>
      <h2>دفتر الدلال</h2>
      <div className={x.scrollX}>
        <table className={x.logTable}>
          <thead>
            <tr>
              <th scope="col">المضرب</th>
              <th scope="col">المبلغ</th>
              <th scope="col">الطريقة</th>
              {all && <th scope="col">الوقت</th>}
            </tr>
          </thead>
          <tbody>
            {left > 0 && (
              <tr className={x.blank}>
                <td>
                  <span className={x.srOnly}>المزايدة التالية لم تُسجّل بعد</span>
                </td>
                <td />
                <td />
                {all && <td />}
              </tr>
            )}
            {shown.map(({ b, i }) => (
              <tr key={i} className={b.who === ME ? x.mineRow : undefined}>
                <td>
                  {paddleOf(b)}
                  {b.who === ME ? ' (أنت)' : ''}
                </td>
                <td>{i === st.bids.length - 1 ? <strong>{sar(b.amount)}</strong> : <s>{sar(b.amount)}</s>}</td>
                <td>{b.auto ? 'تلقائي' : 'يدوي'}</td>
                {all && <td className={x.digits}>{clockTime(b.at)}</td>}
              </tr>
            ))}
          </tbody>
          {left <= 0 && (
            <tfoot>
              <tr>
                <td colSpan={cols}>{last ? `رست على المضرب ${paddleOf(last)}` : 'أغلقت دون مزايدات'}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {st.bids.length === 0 && left > 0 && <p className={x.meta}>لا مزايدات بعد. تبدأ من سعر الافتتاح.</p>}
      {st.bids.length > 0 && (
        <div className={x.actions}>
          <button type="button" className={x.textBtn} aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'آخر المزايدات فقط' : `كل المزايدات (${st.bids.length})`}
          </button>
          <button type="button" className={x.textBtn} onClick={() => downloadCsv(lot, st.bids)}>تصدير CSV</button>
        </div>
      )}
    </section>
  );
}

/* ───────── pages ───────── */
interface ListProps {
  state: State;
  toggleWatch: (id: string) => void;
  href: Href;
  go: Go;
}

function Hall({ state, toggleWatch, reopen, href, go }: ListProps & { reopen: () => void }) {
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('الكل');
  const [query, setQuery] = useState('');
  const { now } = state;
  const open = LOTS.filter((l) => state.lots[l.id].end > now).sort((a, b) => state.lots[a.id].end - state.lots[b.id].end);
  const block = open[0];
  const q = query.trim();
  const match = (l: Lot) => (cat === 'الكل' || l.category === cat) && (l.title.includes(q) || String(l.no) === q);
  const closed = LOTS.filter((l) => state.lots[l.id].end <= now && match(l));
  const list = [...open.filter(match), ...closed];
  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1 className={x.brand}>مزاد</h1>
          <p className={x.meta}>جلسة الخميس {gDate(sessionDay(now))} · مضرب <span className={x.num}>{MY_PADDLE}</span></p>
        </div>
      </header>

      {!block && (
        <div className={x.next}>
          <p>انتهت الجلسة. أغلقت {LOTS.length} قطع.</p>
          <button type="button" className={x.primary} onClick={reopen}>الجلسة التالية</button>
        </div>
      )}

      {block && (
        <Link to={href('lot', block.id)} go={() => go('lot', block.id)} className={x.block}>
          <span className={x.blockTop}>
            <span>تحت المطرقة الآن</span>
            <Countdown left={secsLeft(state.lots[block.id], now)} />
          </span>
          <span className={x.blockBody}>
            <Art kind={block.kind} />
            <span>
              <strong>{block.title}</strong>
              <span className={x.blockPrice} key={priceOf(block, state.lots[block.id])}>{sar(priceOf(block, state.lots[block.id]))}</span>
              <span>{bidsLabel(state.lots[block.id].bids.length)}</span>
            </span>
          </span>
        </Link>
      )}

      <label className={x.search}>
        <Icon name="search" size={18} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالاسم أو رقم القطعة" aria-label="ابحث بالاسم أو رقم القطعة" />
      </label>
      <div className={x.chips} role="group" aria-label="التصنيف">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Nothing
          title="لا قطع تطابق البحث"
          action={<button type="button" className={x.btn} onClick={() => { setQuery(''); setCat('الكل'); }}>مسح البحث</button>}
        />
      ) : (
        <ul className={x.list}>
          {list.map((l) => (
            <LotRow key={l.id} lot={l} st={state.lots[l.id]} now={now} watched={state.watch.includes(l.id)} toggle={() => toggleWatch(l.id)} href={href} go={go} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Watch({ state, toggleWatch, href, go }: ListProps) {
  const [tab, setTab] = useState<'watch' | 'bids'>('watch');
  const { now } = state;
  const list = LOTS.filter((l) => (tab === 'watch' ? state.watch.includes(l.id) : bidByMe(state.lots[l.id])));
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>متابعتي</h1>
      </header>
      <div className={x.chips} role="group" aria-label="القائمة">
        <button type="button" aria-pressed={tab === 'watch'} onClick={() => setTab('watch')}>أتابعها</button>
        <button type="button" aria-pressed={tab === 'bids'} onClick={() => setTab('bids')}>زايدت عليها</button>
      </div>
      {list.length === 0 ? (
        <Nothing
          title={tab === 'watch' ? 'لا تتابع أي قطعة' : 'لم تزايد على أي قطعة'}
          hint="اختر قطعة من القاعة لتظهر هنا."
          action={<Link to={href('hall')} go={() => go('hall')} className={x.primary}>افتح القاعة</Link>}
        />
      ) : (
        <ul className={x.list}>
          {list.map((l) => (
            <LotRow key={l.id} lot={l} st={state.lots[l.id]} now={now} watched={state.watch.includes(l.id)} toggle={() => toggleWatch(l.id)} href={href} go={go} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Mine({ state, href, go }: { state: State; href: Href; go: Go }) {
  const done = LOTS.filter((l) => state.lots[l.id].end <= state.now);
  const won = done.filter((l) => leading(state.lots[l.id]));
  const lost = done.filter((l) => bidByMe(state.lots[l.id]) && !leading(state.lots[l.id]));
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>مشترياتي</h1>
      </header>
      {won.length === 0 ? (
        <Nothing
          title="لم ترسُ عليك قطعة بعد"
          hint="ترسو القطعة على أعلى مزايد عند انتهاء العداد."
          action={<Link to={href('hall')} go={() => go('hall')} className={x.primary}>افتح القاعة</Link>}
        />
      ) : (
        <ul className={x.list}>
          {won.map((l) => {
            const order = state.orders[l.id];
            const due = state.lots[l.id].end + PAY_DAYS * DAY_MS;
            const overdue = !order && state.now > due;
            return (
              <li key={l.id} className={x.wonCard}>
                <div className={x.wonTop}>
                  <Art kind={l.kind} />
                  <div>
                    <strong>{l.title}</strong>
                    <p className={x.meta}>رست بمبلغ {sar(priceOf(l, state.lots[l.id]))}</p>
                    <span className={`${x.standing} ${order ? x.good : x.behind}`}>
                      <Icon name={order ? 'check' : 'clock'} size={13} />
                      {order ? (order.delivery === 'ship' ? 'الشحن مجدول' : 'الاستلام محجوز') : overdue ? `تأخر السداد منذ ${gDate(new Date(due).toISOString())}` : `السداد حتى ${gDate(new Date(due).toISOString())}`}
                    </span>
                  </div>
                </div>
                <Link to={href('pay', l.id)} go={() => go('pay', l.id)} className={order ? x.btn : x.primary}>
                  {order ? 'اعرض الفاتورة' : 'سدد الفاتورة'}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {lost.length > 0 && (
        <section className={x.lost}>
          <h2>لم ترسُ عليك</h2>
          <ul className={x.list}>
            {lost.map((l) => (
              <li key={l.id} className={x.row}>
                <Link to={href('lot', l.id)} go={() => go('lot', l.id)} className={x.rowLink}>
                  <span className={x.rowText}>
                    <strong>{l.title}</strong>
                    <span className={x.meta}>القطعة {l.no}، رست بمبلغ {sar(priceOf(l, state.lots[l.id]))}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Missing({ text, href, go }: { text: string; href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1>الصفحة غير متاحة</h1>
      <Nothing title={text} action={<Link to={href('hall')} go={() => go('hall')} className={x.primary}>العودة إلى القاعة</Link>} />
    </div>
  );
}

interface LotProps {
  lot: Lot;
  st: LotState;
  now: number;
  watched: boolean;
  toggle: () => void;
  onBid: (amount: number) => void;
  onAuto: () => void;
  stopAuto: () => void;
  href: Href;
  go: Go;
}

function LotPage({ lot, st, now, watched, toggle, onBid, onAuto, stopAuto, href, go }: LotProps) {
  const [extra, setExtra] = useState(0);
  const left = secsLeft(st, now);
  const amount = minNext(lot, st) + extra * lot.step;
  const lead = leading(st);
  return (
    <div className={x.page}>
      <header className={x.head}>
        <Link to={href('hall')} go={() => go('hall')} className={x.back}>
          <Icon name="arrowR" size={18} />
          القاعة
        </Link>
      </header>

      <div className={x.hero}>
        <Art kind={lot.kind} />
        <WatchButton on={watched} title={lot.title} toggle={toggle} />
      </div>
      <div>
        <h1>{lot.title}</h1>
        <p className={x.meta}>القطعة <span className={x.num}>{lot.no}</span> من {lot.category}، {lot.estimate ? `التقدير ${sar(lot.estimate[0])} إلى ${sar(lot.estimate[1])}` : 'دون تقدير'}</p>
      </div>

      <div className={x.board}>
        <div>
          <span>{left <= 0 ? 'سعر الإغلاق' : st.bids.length ? 'السعر الحالي' : 'سعر الافتتاح'}</span>
          <strong key={st.bids.length} className={x.boardPrice}>{sar(priceOf(lot, st))}</strong>
        </div>
        <div className={x.boardTime}>
          <Countdown left={left} />
          <Standing st={st} left={left} />
        </div>
      </div>
      <p className={x.srOnly} role="status">{lead ? 'أنت المتصدر' : bidByMe(st) ? 'تجاوزك مزايد' : ''}</p>

      {left > 0 ? (
        <div className={x.bidBox}>
          <div className={x.stepper}>
            <button type="button" aria-label="أقل بدرجة" disabled={extra === 0} onClick={() => setExtra(extra - 1)}>
              <Icon name="minus" />
            </button>
            <output aria-live="off">{sar(amount)}</output>
            <button type="button" aria-label="أعلى بدرجة" disabled={extra >= 20} onClick={() => setExtra(extra + 1)}>
              <Icon name="plus" />
            </button>
          </div>
          <button type="button" className={x.paddle} disabled={lead} onClick={() => { onBid(amount); setExtra(0); }}>
            {lead ? 'سعرك هو الأعلى الآن' : `زايد بـ ${sar(amount)}`}
          </button>
          <p className={x.meta}>أقل زيادة {sar(lot.step)}. أي مزايدة في آخر <span className={x.num}>{EXTEND}</span> ثانية تمدد الوقت.</p>
          {st.max > 0 ? (
            <div className={x.auto}>
              <p>
                <strong>المزايدة التلقائية حتى {sar(st.max)}</strong>
                <span>{st.max < minNext(lot, st) && !lead ? 'تجاوز السعر سقفك. ارفع السقف لتستمر.' : 'تعمل'}</span>
              </p>
              <button type="button" className={x.btn} onClick={onAuto}>تعديل</button>
              <button type="button" className={x.btn} onClick={stopAuto}>إيقاف</button>
            </div>
          ) : (
            <button type="button" className={x.btn} onClick={onAuto}>
              حدد سقفاً للمزايدة التلقائية
            </button>
          )}
        </div>
      ) : (
        <div className={x.bidBox}>
          {lead ? (
            <Link to={href('pay', lot.id)} go={() => go('pay', lot.id)} className={x.paddle}>سدد الفاتورة</Link>
          ) : (
            <p>أغلقت هذه القطعة.</p>
          )}
        </div>
      )}

      <Book key={lot.id} lot={lot} st={st} left={left} />

      <section className={x.about}>
        <h2>تقرير الحالة</h2>
        <p>{lot.note}</p>
        <dl>
          <div><dt>الحالة</dt><dd>{lot.condition}</dd></div>
          <div><dt>المعاينة والاستلام</dt><dd>{lot.pickup}</dd></div>
          <div><dt>عمولة الشراء</dt><dd className={x.num}>{PREMIUM * 100}%</dd></div>
        </dl>
      </section>
    </div>
  );
}

const SLOTS = ['من 10 صباحاً إلى 12 ظهراً', 'من 4 إلى 6 مساءً', 'من 7 إلى 9 مساءً'];
const METHODS: { id: Method; label: string }[] = [
  { id: 'transfer', label: 'تحويل بنكي' },
  { id: 'card', label: 'بطاقة عبر رابط دفع' },
  { id: 'desk', label: 'الدفع عند مكتب التسليم' },
];

interface PayProps {
  lot: Lot;
  hammer: number;
  order: Order | undefined;
  save: (o: Order) => void;
  cancel: () => void;
  notify: (text: string, tone?: 'ok' | 'err') => void;
  href: Href;
  go: Go;
}

function Pay({ lot, hammer, order, save, cancel, notify, href, go }: PayProps) {
  const [delivery, setDelivery] = useState<Delivery>('pickup');
  const [method, setMethod] = useState<Method>('transfer');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState(lot.city);
  const [address, setAddress] = useState('');
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState(SLOTS[1]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const sum = bill(hammer, (order?.delivery ?? delivery) === 'ship' ? shippingFee(lot, order?.city ?? city) : 0);
  const days = [1, 2, 3, 4, 5].map((n) => addDays(todayIso(), n));
  const errors = {
    name: name.trim().length < 3 ? 'اكتب اسم المستلم كاملاً' : '',
    phone: /^05\d{8}$/.test(phone) ? '' : 'اكتب رقم جوال من 10 خانات يبدأ بـ 05',
    address: delivery === 'ship' && address.trim().length < 8 ? 'اكتب الحي والشارع' : '',
    day: day ? '' : 'اختر يوماً',
    method: delivery === 'ship' && method === 'desk' ? 'الدفع عند المكتب متاح مع الاستلام فقط' : '',
  };
  const err = (key: keyof typeof errors) => (tried && errors[key] ? <em className={x.error} role="alert">{errors[key]}</em> : null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() =>
      save({ code: `MZ-${lot.no}${phone.slice(-3)}`, delivery, name: name.trim(), phone, day, slot, place: delivery === 'ship' ? `${city}، ${address.trim()}` : lot.pickup, city, method, total: sum.total }),
    );
  };

  const copyInvoice = async () => {
    if (!order) return;
    const text = [
      `فاتورة ${invoiceNo(lot)}`,
      `القطعة ${lot.no}: ${lot.title}`,
      `سعر الترسية: ${sar(sum.hammer, 2)}`,
      `عمولة الشراء: ${sar(sum.premium, 2)}`,
      `الشحن: ${sar(sum.shipping, 2)}`,
      `الضريبة 15%: ${sar(sum.vat, 2)}`,
      `الإجمالي: ${sar(sum.total, 2)}`,
      `رمز التسليم: ${order.code}`,
      `المكان: ${order.place}`,
      `التاريخ: ${gDate(order.day)}، ${order.slot}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notify('نُسخت الفاتورة');
    } catch {
      notify('تعذر النسخ من هذا المتصفح', 'err');
    }
  };

  return (
    <div className={x.page}>
      <header className={x.head}>
        <Link to={href('mine')} go={() => go('mine')} className={x.back}>
          <Icon name="arrowR" size={18} />
          مشترياتي
        </Link>
      </header>
      <div>
        <h1>{order ? 'الفاتورة' : 'سداد الفاتورة'}</h1>
        <p className={x.meta}>{lot.title}، القطعة <span className={x.num}>{lot.no}</span></p>
      </div>

      <div className={order ? x.printArea : undefined}>
      <dl className={x.invoice}>
        <div><dt>رقم الفاتورة</dt><dd className={x.num}>{invoiceNo(lot)}</dd></div>
        <div><dt>القطعة</dt><dd>{lot.no}</dd></div>
        <div><dt>سعر الترسية</dt><dd>{sar(sum.hammer, 2)}</dd></div>
        <div><dt>عمولة الشراء 10%</dt><dd>{sar(sum.premium, 2)}</dd></div>
        {sum.shipping > 0 && <div><dt>الشحن</dt><dd>{sar(sum.shipping, 2)}</dd></div>}
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(sum.vat, 2)}</dd></div>
        <div className={x.total}><dt>الإجمالي</dt><dd>{sar(sum.total, 2)}</dd></div>
      </dl>

      {order ? (
        <div className={x.ticket}>
          <p>رمز التسليم</p>
          <strong className={x.code}>{order.code}</strong>
          <p>{order.name}، <span className={x.num}>{order.phone}</span></p>
          <p>{order.delivery === 'ship' ? 'يصل إلى' : 'تستلم من'} {order.place}</p>
          <p>يوم {gDate(order.day, { weekday: 'long', day: 'numeric', month: 'long' })}، {order.slot}</p>
          <p>الدفع: {METHODS.find((m) => m.id === order.method)?.label}</p>
          <div className={x.invoiceActions}>
            <button type="button" className={x.primary} onClick={copyInvoice}>نسخ للواتساب</button>
            <button type="button" className={x.btn} onClick={() => window.print()}>طباعة</button>
            <button type="button" className={x.danger} onClick={cancel}>ألغِ الحجز</button>
          </div>
        </div>
      ) : (
        <form className={x.form} onSubmit={submit} noValidate>
          <div className={x.chips} role="group" aria-label="طريقة التسليم">
            <button type="button" aria-pressed={delivery === 'pickup'} onClick={() => setDelivery('pickup')}>أستلم بنفسي</button>
            <button type="button" aria-pressed={delivery === 'ship'} onClick={() => setDelivery('ship')}>شحن إلى عنواني</button>
          </div>
          <label className={x.field}>
            <span>اسم المستلم</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={tried && !!errors.name} />
            {err('name')}
          </label>
          <label className={x.field}>
            <span>رقم الجوال</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="tel" placeholder="05XXXXXXXX" aria-invalid={tried && !!errors.phone} />
            {err('phone')}
          </label>
          {delivery === 'pickup' ? (
            <p>مكان الاستلام: {lot.pickup}</p>
          ) : (
            <>
              <label className={x.field}>
                <span>مدينة التوصيل</span>
                <select value={city} onChange={(e) => setCity(e.target.value)}>
                  {CITIES.map((p) => <option key={p}>{p}</option>)}
                </select>
              </label>
              <p className={x.meta}>الشحن من {lot.city} إلى {city}: {sar(shippingFee(lot, city))}</p>
              <label className={x.field}>
                <span>العنوان</span>
                <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="الحي، الشارع" aria-invalid={tried && !!errors.address} />
                {err('address')}
              </label>
            </>
          )}
          <label className={x.field}>
            <span>{delivery === 'ship' ? 'يوم التوصيل' : 'يوم الاستلام'}</span>
            <select value={day} onChange={(e) => setDay(e.target.value)} aria-invalid={tried && !!errors.day}>
              <option value="">اختر يوماً</option>
              {days.map((d) => <option key={d} value={d}>{gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}</option>)}
            </select>
            {err('day')}
          </label>
          <label className={x.field}>
            <span>الفترة</span>
            <select value={slot} onChange={(e) => setSlot(e.target.value)}>
              {SLOTS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <fieldset className={x.methods}>
            <legend>طريقة الدفع</legend>
            {METHODS.map((m) => (
              <label key={m.id}>
                <input type="radio" name="method" checked={method === m.id} onChange={() => setMethod(m.id)} />
                {m.label}
              </label>
            ))}
            {err('method')}
          </fieldset>
          <button type="submit" className={x.paddle} disabled={pending}>
            {pending ? 'جارٍ الحجز' : `احجز بمبلغ ${sar(sum.total, 2)}`}
          </button>
          <p className={x.meta}>لا يُخصم أي مبلغ من هذه الصفحة.</p>
        </form>
      )}
      </div>
    </div>
  );
}

/* ───────── sheets ───────── */
function AutoSheet({ lot, st, onSave, onClose }: { lot: Lot; st: LotState; onSave: (max: number) => void; onClose: () => void }) {
  const min = minNext(lot, st);
  const [value, setValue] = useState(String(st.max || min + lot.step * 4));
  const [tried, setTried] = useState(false);
  const n = Number(value);
  const [budget, setBudget] = useState('');
  const fit = (total: number) => {
    let k = Math.floor((total / ((1 + PREMIUM) * (1 + VAT)) - min) / lot.step) + 1;
    while (k >= 0 && bill(min + k * lot.step).total > total) k--;
    return k >= 0 ? min + k * lot.step : 0;
  };
  const fitted = budget ? fit(Number(budget)) : 0;
  const parts = bill(fitted);
  const error = !Number.isInteger(n) || n < min ? `السقف لا يقل عن ${sar(min)}` : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!error) onSave(n);
  };
  return (
    <Sheet title="المزايدة التلقائية" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <p>نزايد عنك بأقل زيادة كلما تجاوزك أحد، ونتوقف عند سقفك. لا يرى الآخرون هذا الرقم.</p>
        <label className={x.field}>
          <span>ميزانيتي شاملة (ر.س)</span>
          <input
            inputMode="numeric"
            value={budget}
            onChange={(e) => {
              const next = e.target.value.replace(/\D/g, '').slice(0, 7);
              setBudget(next);
              const v = fit(Number(next));
              if (v) setValue(String(v));
            }}
          />
        </label>
        {budget && (
          <p className={x.breakdown}>
            {fitted
              ? `سقفك ${sar(parts.hammer)} + عمولة ${sar(parts.premium, 2)} + ضريبة ${sar(parts.vat, 2)} = ${sar(parts.total, 2)} دون الشحن`
              : `أقل مزايدة تكلف ${sar(bill(min).total, 2)} دون الشحن`}
          </p>
        )}
        <label className={x.field}>
          <span>أعلى مبلغ تدفعه بالريال</span>
          <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 7))} aria-invalid={tried && !!error} />
          {tried && error && <em className={x.error} role="alert">{error}</em>}
        </label>
        <p className={x.meta}>لو رست عليك بالسقف يكون الإجمالي مع العمولة والضريبة {sar(bill(n || 0).total, 2)}.</p>
        <button type="submit" className={x.paddle}>فعّل المزايدة التلقائية</button>
      </form>
    </Sheet>
  );
}

function ConfirmSheet({ lot, amount, pending, stale, onConfirm, onClose }: { lot: Lot; amount: number; pending: boolean; stale: number; onConfirm: () => void; onClose: () => void }) {
  const late = stale > amount;
  return (
    <Sheet title="تأكيد المزايدة" onClose={onClose}>
      <div className={x.form}>
        <p>تزايد على {lot.title} بمبلغ</p>
        <strong className={x.confirmAmount}>{sar(amount)}</strong>
        <p className={x.meta}>الإجمالي عند الترسية شامل العمولة والضريبة {sar(bill(amount).total, 2)}.</p>
        {late && <em className={x.error} role="alert">ارتفع السعر قبل تأكيدك. أقل مزايدة الآن {sar(stale)}.</em>}
        <button type="button" className={x.paddle} disabled={pending || late} onClick={onConfirm}>
          {pending ? 'جارٍ تسجيل المزايدة' : 'أكد المزايدة'}
        </button>
      </div>
    </Sheet>
  );
}

/* ───────── app ───────── */
export default function Mazad() {
  const { page, param, go, href } = useRoute('mazad', PAGES, PAGES[0]);
  const [state, setState] = usePersisted<State>('mazad:state-v2', seed);
  const [toast, showToast] = useToast();
  const [confirm, setConfirm] = useState<{ id: string; amount: number } | null>(null);
  const [autoFor, setAutoFor] = useState<string | null>(null);
  const [outbid, setOutbid] = useState<string | null>(null);
  const [cancelFor, setCancelFor] = useState<string | null>(null);
  const [pending, run] = usePending();
  const latest = useRef(state);
  const seen = useRef(state);

  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    const step = () => setState((p) => tick(p, Date.now()));
    step();
    const timer = setInterval(step, 1000);
    return () => clearInterval(timer);
  }, [setState]);

  // compare with the previous snapshot to announce being outbid or winning
  useEffect(() => {
    const before = seen.current;
    seen.current = state;
    for (const l of LOTS) {
      const was = before.lots[l.id];
      const now = state.lots[l.id];
      if (was.end > before.now && now.end <= state.now && leading(now)) showToast(`رست عليك: ${l.title}`);
      else if (leading(was) && !leading(now)) setOutbid(l.id);
      else if (bidByMe(now) && !leading(now) && now.bids.length > was.bids.length + 1) setOutbid(l.id);
    }
  }, [state, showToast]);

  // the catalog stays; this paddle's watch list, bids and orders go
  useStartBlank(() => {
    const current = latest.current;
    const lots = Object.fromEntries(
      Object.entries(current.lots).map(([id, st]) => [id, { ...st, max: 0, bids: st.bids.map((b) => (b.who === ME ? { ...b, who: PADDLES[0], auto: false } : b)) }]),
    );
    const next: State = { ...current, lots, watch: [], orders: {} };
    // skip the outbid comparison for this change
    latest.current = next;
    seen.current = next;
    setState(next);
    setConfirm(null);
    setAutoFor(null);
    setOutbid(null);
    setCancelFor(null);
  });

  const lot = lotById.get(param);
  const titles: Record<Page, string> = { hall: 'القاعة', lot: lot?.title ?? 'قطعة', watch: 'متابعتي', mine: 'مشترياتي', pay: 'الدفع والاستلام' };
  useTitle(`${titles[page]} | مزاد`);

  const patchLot = (id: string, fn: (st: LotState, now: number) => LotState) =>
    setState((p) => ({ ...p, lots: { ...p.lots, [id]: fn(p.lots[id], Date.now()) } }));
  const toggleWatch = (id: string) =>
    setState((p) => ({ ...p, watch: p.watch.includes(id) ? p.watch.filter((w) => w !== id) : [...p.watch, id] }));

  const placeBid = (id: string, amount: number) => {
    const now = latest.current;
    const l = lotById.get(id)!;
    const st = now.lots[id];
    if (st.end <= Date.now()) {
      showToast('انتهى وقت هذه القطعة', 'err');
    } else if (amount < minNext(l, st)) {
      showToast('ارتفع السعر، راجع المبلغ الجديد', 'err');
      return;
    } else {
      patchLot(id, (cur, at) => (cur.end > at && amount >= minNext(l, cur) ? push(cur, { who: ME, amount, at }) : cur));
      showToast(`سُجلت مزايدتك بمبلغ ${sar(amount)}`);
      setOutbid(null);
    }
    setConfirm(null);
  };

  const saveAuto = (id: string, max: number) => {
    const l = lotById.get(id)!;
    const now = latest.current;
    if (now.lots[id].end <= Date.now()) {
      setAutoFor(null);
      showToast('انتهى وقت هذه القطعة', 'err');
      return;
    }
    patchLot(id, (cur, at) => autoAnswer(l, { ...cur, max }, at));
    setAutoFor(null);
    setOutbid(null);
    showToast(`المزايدة التلقائية تعمل حتى ${sar(max)}`);
  };

  const behind = LOTS.filter((l) => {
    const st = state.lots[l.id];
    return st.end > state.now && bidByMe(st) && !leading(st);
  }).length;
  const unpaid = LOTS.filter((l) => state.lots[l.id].end <= state.now && leading(state.lots[l.id]) && !state.orders[l.id]).length;

  const listProps: ListProps = { state, toggleWatch, href, go };
  let view: ReactNode;
  if (page === 'watch') view = <Watch {...listProps} />;
  else if (page === 'mine') view = <Mine state={state} href={href} go={go} />;
  else if (page === 'lot') {
    view = lot ? (
      <LotPage
        lot={lot}
        st={state.lots[lot.id]}
        now={state.now}
        watched={state.watch.includes(lot.id)}
        toggle={() => toggleWatch(lot.id)}
        onBid={(amount) => setConfirm({ id: lot.id, amount })}
        onAuto={() => setAutoFor(lot.id)}
        stopAuto={() => {
          patchLot(lot.id, (cur) => ({ ...cur, max: 0 }));
          showToast('أوقفنا المزايدة التلقائية');
        }}
        href={href}
        go={go}
      />
    ) : (
      <Missing text="لا توجد قطعة بهذا الرقم" href={href} go={go} />
    );
  } else if (page === 'pay') {
    const st = lot && state.lots[lot.id];
    view = lot && st && st.end <= state.now && leading(st) ? (
      <Pay
        key={lot.id}
        lot={lot}
        hammer={priceOf(lot, st)}
        order={state.orders[lot.id]}
        save={(o) => {
          setState((p) => ({ ...p, orders: { ...p.orders, [lot.id]: o } }));
          showToast('تأكد الحجز');
        }}
        cancel={() => setCancelFor(lot.id)}
        notify={showToast}
        href={href}
        go={go}
      />
    ) : (
      <Missing text="لا يوجد دفع مستحق لهذه القطعة" href={href} go={go} />
    );
  } else view = <Hall {...listProps} reopen={() => setState(nextSession)} />;

  const alertLot = outbid ? lotById.get(outbid) : undefined;
  const alertState = alertLot && state.lots[alertLot.id];
  const showAlert = alertLot && alertState && alertState.end > state.now && !leading(alertState);

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideBrand}>مزاد</p>
          <dl>
            <div><dt>المعاينة</dt><dd>الأربعاء من 4 إلى 9 مساءً</dd></div>
            <div><dt>عمولة الشراء</dt><dd>{PREMIUM * 100}%</dd></div>
            <div><dt>ضريبة القيمة المضافة</dt><dd>{VAT * 100}%</dd></div>
            <div><dt>مهلة السداد</dt><dd>{PAY_DAYS} أيام</dd></div>
          </dl>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام مزاد">
          {(
            [
              { id: 'hall', label: 'القاعة', count: 0 },
              { id: 'watch', label: 'متابعتي', count: behind },
              { id: 'mine', label: 'مشترياتي', count: unpaid },
            ] as const
          ).map((tab) => {
            const on = tab.id === (page === 'lot' ? 'hall' : page === 'pay' ? 'mine' : page);
            return (
              <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} className={on ? x.tabOn : x.tab} current={on}>
                <span>{tab.label}</span>
                {tab.count > 0 && <span className={x.tabCount}>{tab.count}</span>}
              </Link>
            );
          })}
        </nav>
      }
      overlay={
        <>
          {showAlert && (
            <div className={x.alert} role="alert">
              <div className={x.alertText}>
                <strong>تجاوزك مزايد</strong>
                <span>القطعة {alertLot.no}، {alertLot.title}. السعر الآن {sar(priceOf(alertLot, alertState))}</span>
              </div>
              <button type="button" className={x.alertGo} onClick={() => { setOutbid(null); go('lot', alertLot.id); }}>عُد للمزايدة</button>
              <button type="button" className={x.alertClose} aria-label="إغلاق التنبيه" onClick={() => setOutbid(null)}>
                <Icon name="x" size={18} />
              </button>
            </div>
          )}
          {confirm && (
            <ConfirmSheet
              lot={lotById.get(confirm.id)!}
              amount={confirm.amount}
              stale={minNext(lotById.get(confirm.id)!, state.lots[confirm.id])}
              pending={pending}
              onConfirm={() => run(() => placeBid(confirm.id, confirm.amount), 450)}
              onClose={() => { if (!pending) setConfirm(null); }}
            />
          )}
          {autoFor && <AutoSheet lot={lotById.get(autoFor)!} st={state.lots[autoFor]} onSave={(max) => saveAuto(autoFor, max)} onClose={() => setAutoFor(null)} />}
          {cancelFor && (
            <Sheet title="إلغاء الحجز؟" onClose={() => setCancelFor(null)}>
              <p>يلغى موعد التسليم ورمزه، وتبقى القطعة لك حتى تحجز من جديد.</p>
              <div className={x.actions}>
                <button
                  type="button"
                  className={x.danger}
                  onClick={() => {
                    setState((p) => ({ ...p, orders: Object.fromEntries(Object.entries(p.orders).filter(([k]) => k !== cancelFor)) }));
                    setCancelFor(null);
                    showToast('أُلغي الحجز');
                  }}
                >
                  ألغِ الحجز
                </button>
                <button type="button" className={x.btn} onClick={() => setCancelFor(null)}>أبقه</button>
              </div>
            </Sheet>
          )}
          <div className={toast?.tone === 'err' ? x.toastErr : x.toastOk}>
            <Toast toast={toast} />
          </div>
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
