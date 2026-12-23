import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './mazad.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['hall', 'lot', 'watch', 'mine', 'pay'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

const ME = 'me';
const MY_PADDLE = 47;
const PREMIUM = 0.1;
const VAT = 0.15;
const SHIPPING = 120;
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
  tint: string;
  start: number;
  step: number;
  estimate: [number, number];
  /** highest amount the simulated rivals will reach */
  cap: number;
  /** a rival considers bidding every `pace` seconds */
  pace: number;
  city: string;
  condition: string;
  note: string;
}

const LOTS: Lot[] = [
  { id: 'dallah', no: 12, title: 'دلة نحاسية منقوشة', category: 'مقتنيات', kind: 'pot', tint: '#f3d9a4', start: 600, step: 50, estimate: [900, 1600], cap: 1500, pace: 7, city: 'الرياض', condition: 'جيدة جداً', note: 'دلة من النحاس بنقش هندسي يدوي ومقبض أصلي. على قاعدتها أثر استعمال خفيف.' },
  { id: 'chrono', no: 13, title: 'ساعة يد بتعبئة يدوية', category: 'ساعات', kind: 'watch', tint: '#d9e2ea', start: 2400, step: 200, estimate: [3500, 5200], cap: 4800, pace: 9, city: 'جدة', condition: 'تعمل بانتظام', note: 'علبة فولاذية بقطر 36 ملم وميناء فاتح. السوار الجلدي مستبدل حديثاً.' },
  { id: 'rug', no: 14, title: 'سجادة صوف منسوجة يدوياً', category: 'سجاد', kind: 'rug', tint: '#e9c3b8', start: 1800, step: 150, estimate: [2800, 4000], cap: 3600, pace: 11, city: 'أبها', condition: 'جيدة', note: 'مقاس 2 × 3 أمتار بألوان نباتية. بهتان بسيط في أحد الأطراف.' },
  { id: 'canvas', no: 15, title: 'لوحة زيتية: ميناء عند الغروب', category: 'فنون', kind: 'canvas', tint: '#c9d8e6', start: 1200, step: 100, estimate: [2000, 3200], cap: 2700, pace: 8, city: 'الدمام', condition: 'ممتازة', note: 'زيت على قماش 60 × 80 سم بإطار خشبي. تحمل توقيع الرسامة الافتراضية هيا المطيري.' },
  { id: 'chair', no: 16, title: 'كرسي خشب ساج بمقعد جلد', category: 'أثاث', kind: 'chair', tint: '#e8d3bd', start: 700, step: 50, estimate: [1100, 1700], cap: 1450, pace: 10, city: 'الرياض', condition: 'مرمم', note: 'هيكل ساج متين وجلد أعيد شده. ارتفاع المقعد 45 سم.' },
  { id: 'camera', no: 17, title: 'كاميرا فيلم بعدسة ثابتة', category: 'مقتنيات', kind: 'camera', tint: '#d5d0e3', start: 500, step: 50, estimate: [800, 1200], cap: 1050, pace: 12, city: 'الخبر', condition: 'للعرض، الغالق يعمل', note: 'هيكل معدني مع حقيبة جلدية. لم يختبر عداد الضوء.' },
  { id: 'vase', no: 18, title: 'مزهرية خزف مزججة', category: 'فنون', kind: 'vase', tint: '#bfe0d6', start: 400, step: 40, estimate: [700, 1100], cap: 960, pace: 9, city: 'المدينة المنورة', condition: 'ممتازة', note: 'ارتفاع 38 سم بطلاء أخضر متدرج، دون شروخ.' },
  { id: 'lantern', no: 11, title: 'فانوس نحاسي بزجاج ملون', category: 'مقتنيات', kind: 'lantern', tint: '#f0dfb0', start: 300, step: 25, estimate: [450, 700], cap: 650, pace: 9, city: 'الطائف', condition: 'جيدة', note: 'أربعة ألواح زجاجية سليمة وحلقة تعليق.' },
  { id: 'coins', no: 10, title: 'مجموعة عملات تذكارية', category: 'مقتنيات', kind: 'coin', tint: '#ecdcae', start: 900, step: 100, estimate: [1400, 2000], cap: 1900, pace: 9, city: 'تبوك', condition: 'محفوظة في علبة', note: 'اثنتا عشرة قطعة تذكارية متخيلة في علبة مبطنة.' },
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
  method: Method;
  total: number;
}
interface State {
  t: number;
  paused: boolean;
  lots: Record<string, LotState>;
  watch: string[];
  orders: Record<string, Order>;
}

const bidsUp = (from: number, step: number, who: Bid['who'][]): Bid[] => who.map((w, i) => ({ who: w, amount: from + step * i, at: i - who.length }));

function seed(): State {
  const make = (id: string, end: number, who: Bid['who'][]): [string, LotState] => {
    const l = lotById.get(id)!;
    return [id, { bids: bidsUp(l.start, l.step, who), end, max: 0 }];
  };
  return {
    t: 0,
    paused: false,
    watch: ['chrono', 'canvas'],
    orders: {},
    lots: Object.fromEntries([
      make('dallah', 95, [12, 31, 12, 58]),
      make('chrono', 210, [8, 23, 8]),
      make('rug', 420, [31, 5]),
      make('canvas', 660, [19, 64, 19, 64, ME]),
      make('chair', 1100, [5]),
      make('camera', 1900, []),
      make('vase', 3900, [23, 40]),
      make('lantern', -1, [12, ME, 31, ME, 12, ME]),
      make('coins', -1, [ME, 8, 58]),
    ]),
  };
}

const priceOf = (l: Lot, st: LotState) => st.bids.at(-1)?.amount ?? l.start;
const minNext = (l: Lot, st: LotState) => (st.bids.length ? priceOf(l, st) + l.step : l.start);
const leading = (st: LotState) => st.bids.at(-1)?.who === ME;
const bidByMe = (st: LotState) => st.bids.some((b) => b.who === ME);

function push(st: LotState, bid: Bid): LotState {
  const end = st.end - bid.at < EXTEND ? bid.at + EXTEND : st.end;
  return { ...st, end, bids: [...st.bids, bid] };
}

/** the proxy bidder: answer a rival with one step, never above my ceiling */
function autoAnswer(l: Lot, st: LotState, t: number): LotState {
  if (!st.max || leading(st) || st.end <= t) return st;
  const next = minNext(l, st);
  return next <= st.max ? push(st, { who: ME, amount: next, at: t, auto: true }) : st;
}

const PADDLES = [5, 8, 12, 19, 23, 31, 40, 58, 64];

function tick(state: State): State {
  const t = state.t + 1;
  const lots: Record<string, LotState> = {};
  for (const l of LOTS) {
    let st = state.lots[l.id];
    const offset = l.no * 3;
    if (st.end > t && (t + offset) % l.pace === 0) {
      const next = minNext(l, st);
      let who = PADDLES[(t * 7 + l.no) % PADDLES.length];
      if (who === st.bids.at(-1)?.who) who = PADDLES[(t * 7 + l.no + 1) % PADDLES.length];
      if (next <= l.cap) st = autoAnswer(l, push(st, { who, amount: next, at: t }), t);
    }
    lots[l.id] = st;
  }
  return { ...state, t, lots };
}

function clock(secs: number) {
  const v = Math.max(0, secs);
  const mm = String(Math.floor((v % 3600) / 60)).padStart(2, '0');
  const ss = String(v % 60).padStart(2, '0');
  return v >= 3600 ? `${Math.floor(v / 3600)}:${mm}:${ss}` : `${mm}:${ss}`;
}

function bill(hammer: number, delivery: Delivery) {
  const premium = Math.round(hammer * PREMIUM);
  const shipping = delivery === 'ship' ? SHIPPING : 0;
  const vat = Math.round((hammer + premium + shipping) * VAT);
  return { hammer, premium, shipping, vat, total: hammer + premium + shipping + vat };
}

const bidsLabel = (n: number) => (n === 0 ? 'لا مزايدات بعد' : arCount(n, 'مزايدة واحدة', 'مزايدتان', 'مزايدات', 'مزايدة'));

/* ───────── small pieces ───────── */
function Art({ kind, tint }: { kind: Kind; tint: string }) {
  const shapes: Record<Kind, ReactNode> = {
    watch: (<><path d="M38 6h24v22H38zM38 72h24v22H38z" fill="#7a1f2b" /><circle cx="50" cy="50" r="26" fill="#fff" stroke="#3a2a2d" strokeWidth="5" /><path d="M50 34v16l11 7" stroke="#3a2a2d" strokeWidth="4" fill="none" /></>),
    rug: (<><rect x="20" y="12" width="60" height="76" fill="#7a1f2b" /><rect x="27" y="19" width="46" height="62" fill="none" stroke="#e0a526" strokeWidth="3" /><path d="M50 30l16 20-16 20-16-20z" fill="#e0a526" /><path d="M24 6v6M36 6v6M50 6v6M64 6v6M76 6v6M24 88v6M36 88v6M50 88v6M64 88v6M76 88v6" stroke="#7a1f2b" strokeWidth="3" /></>),
    vase: (<><path d="M40 12h20l-3 14c14 8 21 20 19 34-2 16-12 28-26 28S26 76 24 60c-2-14 5-26 19-34z" fill="#1f6f63" /><path d="M27 52c14 8 32 8 46 0" stroke="#e0a526" strokeWidth="4" fill="none" /></>),
    canvas: (<><rect x="10" y="18" width="80" height="64" fill="#8a5a22" /><rect x="17" y="25" width="66" height="50" fill="#f2b35c" /><circle cx="60" cy="46" r="10" fill="#fdeec9" /><path d="M17 55h66v20H17z" fill="#2f5874" /><path d="M32 55V34l14 18z" fill="#7a1f2b" /></>),
    chair: (<><path d="M30 10h8v80h-8zM66 46h8v44h-8z" fill="#8a5a22" /><rect x="30" y="16" width="30" height="24" rx="4" fill="#7a1f2b" /><rect x="28" y="48" width="48" height="11" rx="4" fill="#7a1f2b" /></>),
    camera: (<><rect x="12" y="30" width="76" height="48" rx="7" fill="#3a2a2d" /><path d="M32 30l6-10h24l6 10z" fill="#8c8288" /><circle cx="50" cy="54" r="18" fill="#e9e6ea" /><circle cx="50" cy="54" r="10" fill="#2f5874" /></>),
    pot: (<><path d="M34 38h30c10 16 12 34 4 48H30c-8-14-6-32 4-48z" fill="#b97a1a" /><path d="M38 38c0-10 6-14 11-18 5 4 11 8 11 18zM34 50L12 32l5-3 22 12zM66 46c20-4 22 26 4 30" fill="#b97a1a" stroke="#b97a1a" strokeWidth="3" /><circle cx="49" cy="14" r="5" fill="#7a1f2b" /><path d="M31 66h36" stroke="#fdeec9" strokeWidth="4" /></>),
    coin: (<><circle cx="40" cy="44" r="27" fill="#e0a526" stroke="#8a5a00" strokeWidth="3" /><circle cx="62" cy="60" r="27" fill="#f0c354" stroke="#8a5a00" strokeWidth="3" /><path d="M62 45l4 10h11l-9 7 3 11-9-6-9 6 3-11-9-7h11z" fill="#8a5a00" /></>),
    lantern: (<><path d="M42 8h16v10H42zM30 30l20-14 20 14zM34 76h32l-6 14H40z" fill="#7a5a1a" /><path d="M32 32h36l-4 42H36z" fill="#e0a526" /><path d="M50 32v42M34 53h32" stroke="#7a1f2b" strokeWidth="3" /></>),
  };
  return (
    <span className={x.art} style={{ background: tint }} aria-hidden="true">
      <svg viewBox="0 0 100 100">{shapes[kind]}</svg>
    </span>
  );
}

function Countdown({ left }: { left: number }) {
  if (left <= 0) return <span className={x.closed}>أغلق المزاد</span>;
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

function SimButton({ paused, toggle }: { paused: boolean; toggle: () => void }) {
  return (
    <button type="button" className={x.sim} aria-pressed={paused} onClick={toggle}>
      <Icon name={paused ? 'play' : 'pause'} size={16} />
      {paused ? 'استئناف المزاد' : 'إيقاف مؤقت'}
    </button>
  );
}

interface RowProps {
  lot: Lot;
  st: LotState;
  t: number;
  watched: boolean;
  toggle: () => void;
  href: Href;
  go: Go;
}

function LotRow({ lot, st, t, watched, toggle, href, go }: RowProps) {
  const left = st.end - t;
  return (
    <li className={x.row}>
      <Link to={href('lot', lot.id)} go={() => go('lot', lot.id)} className={x.rowLink}>
        <Art kind={lot.kind} tint={lot.tint} />
        <span className={x.rowText}>
          <strong>{lot.title}</strong>
          <span className={x.meta}>القطعة <span className={s.num}>{lot.no}</span>، {bidsLabel(st.bids.length)}</span>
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

/** the signature: every bid is a rung, each one a step higher than the one below */
function Ladder({ lot, st, left }: { lot: Lot; st: LotState; left: number }) {
  const shown = st.bids.slice(-6).reverse();
  const top = minNext(lot, st);
  const base = shown.at(-1)?.amount ?? lot.start;
  const width = (amount: number) => `${62 + (38 * (amount - base)) / Math.max(1, top - base)}%`;
  return (
    <section className={x.ladderBox} aria-label="سلم المزايدات">
      <h2>سلم الأسعار</h2>
      <div className={x.ladder}>
        {left > 0 && (
          <div className={x.ghost} style={{ width: width(top) }}>
            <span>الدرجة التالية</span>
            <b>{sar(top)}</b>
          </div>
        )}
        <ol key={st.bids.length} className={x.rungs}>
          {shown.map((b, i) => (
            <li key={st.bids.length - i} className={`${x.rung} ${b.who === ME ? x.mineRung : ''} ${i === 0 ? x.newest : ''}`} style={{ width: width(b.amount) }}>
              <span>
                {b.who === ME ? (b.auto ? 'أنت، تلقائياً' : 'أنت') : `المضرب ${b.who}`}
              </span>
              <b>{sar(b.amount)}</b>
            </li>
          ))}
        </ol>
        {shown.length === 0 && <p className={x.meta}>السلم فارغ. أول مزايدة تبدأ من سعر الافتتاح.</p>}
      </div>
    </section>
  );
}

/* ───────── pages ───────── */
interface ListProps {
  state: State;
  toggleWatch: (id: string) => void;
  toggleSim: () => void;
  href: Href;
  go: Go;
}

function Hall({ state, toggleWatch, toggleSim, href, go }: ListProps) {
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('الكل');
  const [query, setQuery] = useState('');
  const { t } = state;
  const open = LOTS.filter((l) => state.lots[l.id].end > t).sort((a, b) => state.lots[a.id].end - state.lots[b.id].end);
  const block = open[0];
  const match = (l: Lot) => (cat === 'الكل' || l.category === cat) && l.title.includes(query.trim());
  const closed = LOTS.filter((l) => state.lots[l.id].end <= t && match(l));
  const list = [...open.filter(match), ...closed];
  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1 className={x.brand}>مزاد</h1>
          <p className={x.meta}>قاعة المساء، مضربك رقم <span className={s.num}>{MY_PADDLE}</span></p>
        </div>
        <SimButton paused={state.paused} toggle={toggleSim} />
      </header>

      {block && (
        <Link to={href('lot', block.id)} go={() => go('lot', block.id)} className={x.block}>
          <span className={x.blockTop}>
            <span>تحت المطرقة الآن</span>
            <Countdown left={state.lots[block.id].end - t} />
          </span>
          <span className={x.blockBody}>
            <Art kind={block.kind} tint={block.tint} />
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
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم القطعة" aria-label="ابحث باسم القطعة" />
      </label>
      <div className={x.chips} role="group" aria-label="التصنيف">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا قطع تطابق بحثك"
          action={<button type="button" className={s.btn} onClick={() => { setQuery(''); setCat('الكل'); }}>مسح البحث</button>}
        />
      ) : (
        <ul className={x.list}>
          {list.map((l) => (
            <LotRow key={l.id} lot={l} st={state.lots[l.id]} t={t} watched={state.watch.includes(l.id)} toggle={() => toggleWatch(l.id)} href={href} go={go} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Watch({ state, toggleWatch, toggleSim, href, go }: ListProps) {
  const [tab, setTab] = useState<'watch' | 'bids'>('watch');
  const { t } = state;
  const list = LOTS.filter((l) => (tab === 'watch' ? state.watch.includes(l.id) : bidByMe(state.lots[l.id])));
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>متابعتي</h1>
        <SimButton paused={state.paused} toggle={toggleSim} />
      </header>
      <div className={x.chips} role="group" aria-label="القائمة">
        <button type="button" aria-pressed={tab === 'watch'} onClick={() => setTab('watch')}>أتابعها</button>
        <button type="button" aria-pressed={tab === 'bids'} onClick={() => setTab('bids')}>زايدت عليها</button>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="eye"
          title={tab === 'watch' ? 'لا تتابع أي قطعة' : 'لم تزايد على أي قطعة'}
          hint="اختر قطعة من القاعة لتظهر هنا."
          action={<Link to={href('hall')} go={() => go('hall')} className={s.btnPrimary}>افتح القاعة</Link>}
        />
      ) : (
        <ul className={x.list}>
          {list.map((l) => (
            <LotRow key={l.id} lot={l} st={state.lots[l.id]} t={t} watched={state.watch.includes(l.id)} toggle={() => toggleWatch(l.id)} href={href} go={go} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Mine({ state, href, go }: { state: State; href: Href; go: Go }) {
  const won = LOTS.filter((l) => state.lots[l.id].end <= state.t && leading(state.lots[l.id]));
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>مشترياتي</h1>
      </header>
      {won.length === 0 ? (
        <Empty
          icon="award"
          title="لم ترسُ عليك قطعة بعد"
          hint="ابق متصدراً حتى ينتهي العداد لتفوز بالقطعة."
          action={<Link to={href('hall')} go={() => go('hall')} className={s.btnPrimary}>افتح القاعة</Link>}
        />
      ) : (
        <ul className={x.list}>
          {won.map((l) => {
            const order = state.orders[l.id];
            return (
              <li key={l.id} className={x.wonCard}>
                <div className={x.wonTop}>
                  <Art kind={l.kind} tint={l.tint} />
                  <div>
                    <strong>{l.title}</strong>
                    <p className={x.meta}>رست بمبلغ {sar(priceOf(l, state.lots[l.id]))}</p>
                    <span className={`${x.standing} ${order ? x.good : x.behind}`}>
                      <Icon name={order ? 'check' : 'clock'} size={13} />
                      {order ? (order.delivery === 'ship' ? 'الشحن مجدول' : 'الاستلام محجوز') : `بانتظار الدفع حتى ${gDate(addDays(todayIso(), 3))}`}
                    </span>
                  </div>
                </div>
                <Link to={href('pay', l.id)} go={() => go('pay', l.id)} className={order ? s.btn : s.btnPrimary}>
                  {order ? 'عرض بطاقة الاستلام' : 'ادفع واختر الاستلام'}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Missing({ text, href, go }: { text: string; href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1>الصفحة غير متاحة</h1>
      <Empty icon="search" title={text} action={<Link to={href('hall')} go={() => go('hall')} className={s.btnPrimary}>العودة إلى القاعة</Link>} />
    </div>
  );
}

interface LotProps {
  lot: Lot;
  st: LotState;
  t: number;
  paused: boolean;
  watched: boolean;
  toggle: () => void;
  toggleSim: () => void;
  onBid: (amount: number) => void;
  onAuto: () => void;
  stopAuto: () => void;
  href: Href;
  go: Go;
}

function LotPage({ lot, st, t, paused, watched, toggle, toggleSim, onBid, onAuto, stopAuto, href, go }: LotProps) {
  const [extra, setExtra] = useState(0);
  const left = st.end - t;
  const amount = minNext(lot, st) + extra * lot.step;
  const lead = leading(st);
  return (
    <div className={x.page}>
      <header className={x.head}>
        <Link to={href('hall')} go={() => go('hall')} className={x.back}>
          <Icon name="arrowR" size={18} />
          القاعة
        </Link>
        <SimButton paused={paused} toggle={toggleSim} />
      </header>

      <div className={x.hero} style={{ background: lot.tint }}>
        <Art kind={lot.kind} tint="transparent" />
        <WatchButton on={watched} title={lot.title} toggle={toggle} />
      </div>
      <div>
        <h1>{lot.title}</h1>
        <p className={x.meta}>القطعة <span className={s.num}>{lot.no}</span> من {lot.category}، التقدير {sar(lot.estimate[0])} إلى {sar(lot.estimate[1])}</p>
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
          <p className={x.meta}>أقل زيادة {sar(lot.step)}. أي مزايدة في آخر <span className={s.num}>{EXTEND}</span> ثانية تمدد الوقت.</p>
          {st.max > 0 ? (
            <div className={x.auto}>
              <p>
                <strong>المزايدة التلقائية حتى {sar(st.max)}</strong>
                <span>{st.max < minNext(lot, st) && !lead ? 'تجاوز السعر سقفك. ارفع السقف لتستمر.' : 'نرد عنك بأقل زيادة ممكنة.'}</span>
              </p>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={onAuto}>تعديل</button>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={stopAuto}>إيقاف</button>
            </div>
          ) : (
            <button type="button" className={s.btn} onClick={onAuto}>
              <Icon name="shield" size={16} />
              حدد سقفاً للمزايدة التلقائية
            </button>
          )}
        </div>
      ) : (
        <div className={x.bidBox}>
          {lead ? (
            <Link to={href('pay', lot.id)} go={() => go('pay', lot.id)} className={x.paddle}>مبروك، أكمل الدفع والاستلام</Link>
          ) : (
            <p>أغلقت هذه القطعة{st.bids.length ? ` للمضرب ${st.bids.at(-1)!.who}` : ' دون مزايدات'}.</p>
          )}
        </div>
      )}

      <Ladder lot={lot} st={st} left={left} />

      <section className={x.about}>
        <h2>وصف القطعة</h2>
        <p>{lot.note}</p>
        <dl>
          <div><dt>الحالة</dt><dd>{lot.condition}</dd></div>
          <div><dt>مكان المعاينة</dt><dd>{lot.city}</dd></div>
          <div><dt>عمولة الشراء</dt><dd className={s.num}>{PREMIUM * 100}%</dd></div>
        </dl>
      </section>
    </div>
  );
}

const PLACES = ['مخزن القاعة، حي العليا بالرياض', 'نقطة التسليم، حي الروضة بجدة'];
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
  href: Href;
  go: Go;
}

function Pay({ lot, hammer, order, save, cancel, href, go }: PayProps) {
  const [delivery, setDelivery] = useState<Delivery>('pickup');
  const [method, setMethod] = useState<Method>('transfer');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [place, setPlace] = useState(PLACES[0]);
  const [address, setAddress] = useState('');
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState(SLOTS[1]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const sum = bill(hammer, order?.delivery ?? delivery);
  const days = [1, 2, 3, 4, 5].map((n) => addDays(todayIso(), n));
  const errors = {
    name: name.trim().length < 3 ? 'اكتب اسم المستلم كاملاً' : '',
    phone: /^05\d{8}$/.test(phone) ? '' : 'اكتب رقم جوال من 10 خانات يبدأ بـ 05',
    address: delivery === 'ship' && address.trim().length < 8 ? 'اكتب المدينة والحي والشارع' : '',
    day: day ? '' : 'اختر يوماً',
    method: delivery === 'ship' && method === 'desk' ? 'الدفع عند المكتب متاح مع الاستلام فقط' : '',
  };
  const err = (key: keyof typeof errors) => (tried && errors[key] ? <em className={x.error} role="alert">{errors[key]}</em> : null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() =>
      save({ code: `MZ-${lot.no}${phone.slice(-3)}`, delivery, name: name.trim(), phone, day, slot, place: delivery === 'ship' ? address.trim() : place, method, total: sum.total }),
    );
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
        <h1>{order ? 'بطاقة الاستلام' : 'الدفع والاستلام'}</h1>
        <p className={x.meta}>{lot.title}، القطعة <span className={s.num}>{lot.no}</span></p>
      </div>

      <dl className={x.invoice}>
        <div><dt>سعر الترسية</dt><dd>{sar(sum.hammer)}</dd></div>
        <div><dt>عمولة الشراء 10%</dt><dd>{sar(sum.premium)}</dd></div>
        {sum.shipping > 0 && <div><dt>الشحن</dt><dd>{sar(sum.shipping)}</dd></div>}
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(sum.vat)}</dd></div>
        <div className={x.total}><dt>الإجمالي</dt><dd>{sar(sum.total)}</dd></div>
      </dl>

      {order ? (
        <div className={x.ticket}>
          <p>رمز التسليم</p>
          <strong className={x.code}>{order.code}</strong>
          <p>{order.name}، <span className={s.num}>{order.phone}</span></p>
          <p>{order.delivery === 'ship' ? 'يصل إلى' : 'تستلم من'} {order.place}</p>
          <p>يوم {gDate(order.day, { weekday: 'long', day: 'numeric', month: 'long' })}، {order.slot}</p>
          <p>الدفع: {METHODS.find((m) => m.id === order.method)?.label}</p>
          <button type="button" className={s.btnDanger} onClick={cancel}>إلغاء الحجز وتعديل البيانات</button>
        </div>
      ) : (
        <form className={x.form} onSubmit={submit} noValidate>
          <div className={x.chips} role="group" aria-label="طريقة التسليم">
            <button type="button" aria-pressed={delivery === 'pickup'} onClick={() => setDelivery('pickup')}>أستلم بنفسي</button>
            <button type="button" aria-pressed={delivery === 'ship'} onClick={() => setDelivery('ship')}>شحن إلى عنواني</button>
          </div>
          <label className={s.field}>
            <span>اسم المستلم</span>
            <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={tried && !!errors.name} />
            {err('name')}
          </label>
          <label className={s.field}>
            <span>رقم الجوال</span>
            <input className={s.input} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="tel" placeholder="05XXXXXXXX" aria-invalid={tried && !!errors.phone} />
            {err('phone')}
          </label>
          {delivery === 'pickup' ? (
            <label className={s.field}>
              <span>مكان الاستلام</span>
              <select className={s.input} value={place} onChange={(e) => setPlace(e.target.value)}>
                {PLACES.map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>
          ) : (
            <label className={s.field}>
              <span>العنوان</span>
              <input className={s.input} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="المدينة، الحي، الشارع" aria-invalid={tried && !!errors.address} />
              {err('address')}
            </label>
          )}
          <label className={s.field}>
            <span>{delivery === 'ship' ? 'يوم التوصيل' : 'يوم الاستلام'}</span>
            <select className={s.input} value={day} onChange={(e) => setDay(e.target.value)} aria-invalid={tried && !!errors.day}>
              <option value="">اختر يوماً</option>
              {days.map((d) => <option key={d} value={d}>{gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}</option>)}
            </select>
            {err('day')}
          </label>
          <label className={s.field}>
            <span>الفترة</span>
            <select className={s.input} value={slot} onChange={(e) => setSlot(e.target.value)}>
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
            {pending ? 'جارٍ تأكيد الحجز' : `أكد الحجز بمبلغ ${sar(sum.total)}`}
          </button>
          <p className={x.meta}>نموذج توضيحي: لا يُخصم أي مبلغ.</p>
        </form>
      )}
    </div>
  );
}

/* ───────── sheets ───────── */
function AutoSheet({ lot, st, onSave, onClose }: { lot: Lot; st: LotState; onSave: (max: number) => void; onClose: () => void }) {
  const min = minNext(lot, st);
  const [value, setValue] = useState(String(st.max || min + lot.step * 4));
  const [tried, setTried] = useState(false);
  const n = Number(value);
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
        <label className={s.field}>
          <span>أعلى مبلغ تدفعه بالريال</span>
          <input className={s.input} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 7))} aria-invalid={tried && !!error} />
          {tried && error && <em className={x.error} role="alert">{error}</em>}
        </label>
        <p className={x.meta}>لو رست عليك بالسقف يكون الإجمالي مع العمولة والضريبة {sar(bill(n || 0, 'pickup').total)}.</p>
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
        <p className={x.meta}>الإجمالي عند الترسية شامل العمولة والضريبة {sar(bill(amount, 'pickup').total)}.</p>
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
  const [state, setState] = usePersisted<State>('mazad:state', seed);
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
    if (state.paused) return;
    const timer = setInterval(() => setState(tick), 1000);
    return () => clearInterval(timer);
  }, [state.paused, setState]);

  // compare with the previous snapshot to announce being outbid or winning
  useEffect(() => {
    const before = seen.current;
    seen.current = state;
    for (const l of LOTS) {
      const was = before.lots[l.id];
      const now = state.lots[l.id];
      if (was.end > before.t && now.end <= state.t && leading(now)) showToast(`رست عليك: ${l.title}`);
      else if (leading(was) && !leading(now)) setOutbid(l.id);
      else if (bidByMe(now) && !leading(now) && now.bids.length > was.bids.length + 1) setOutbid(l.id);
    }
  }, [state, showToast]);

  const lot = lotById.get(param);
  const titles: Record<Page, string> = { hall: 'القاعة', lot: lot?.title ?? 'قطعة', watch: 'متابعتي', mine: 'مشترياتي', pay: 'الدفع والاستلام' };
  useTitle(`${titles[page]} — مزاد`);

  const patchLot = (id: string, fn: (st: LotState, t: number) => LotState) =>
    setState((p) => ({ ...p, lots: { ...p.lots, [id]: fn(p.lots[id], p.t) } }));
  const toggleWatch = (id: string) =>
    setState((p) => ({ ...p, watch: p.watch.includes(id) ? p.watch.filter((w) => w !== id) : [...p.watch, id] }));
  const toggleSim = () => setState((p) => ({ ...p, paused: !p.paused }));

  const placeBid = (id: string, amount: number) => {
    const now = latest.current;
    const l = lotById.get(id)!;
    const st = now.lots[id];
    if (st.end <= now.t) {
      showToast('انتهى وقت هذه القطعة', 'err');
    } else if (amount < minNext(l, st)) {
      showToast('ارتفع السعر، راجع المبلغ الجديد', 'err');
      return;
    } else {
      patchLot(id, (cur, t) => (cur.end > t && amount >= minNext(l, cur) ? push(cur, { who: ME, amount, at: t }) : cur));
      showToast(`سُجلت مزايدتك بمبلغ ${sar(amount)}`);
      setOutbid(null);
    }
    setConfirm(null);
  };

  const saveAuto = (id: string, max: number) => {
    const l = lotById.get(id)!;
    const now = latest.current;
    if (now.lots[id].end <= now.t) {
      setAutoFor(null);
      showToast('انتهى وقت هذه القطعة', 'err');
      return;
    }
    patchLot(id, (cur, t) => autoAnswer(l, { ...cur, max }, t));
    setAutoFor(null);
    setOutbid(null);
    showToast(`المزايدة التلقائية تعمل حتى ${sar(max)}`);
  };

  const behind = LOTS.filter((l) => {
    const st = state.lots[l.id];
    return st.end > state.t && bidByMe(st) && !leading(st);
  }).length;
  const unpaid = LOTS.filter((l) => state.lots[l.id].end <= state.t && leading(state.lots[l.id]) && !state.orders[l.id]).length;

  const listProps: ListProps = { state, toggleWatch, toggleSim, href, go };
  let view: ReactNode;
  if (page === 'watch') view = <Watch {...listProps} />;
  else if (page === 'mine') view = <Mine state={state} href={href} go={go} />;
  else if (page === 'lot') {
    view = lot ? (
      <LotPage
        lot={lot}
        st={state.lots[lot.id]}
        t={state.t}
        paused={state.paused}
        watched={state.watch.includes(lot.id)}
        toggle={() => toggleWatch(lot.id)}
        toggleSim={toggleSim}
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
    view = lot && st && st.end <= state.t && leading(st) ? (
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
        href={href}
        go={go}
      />
    ) : (
      <Missing text="لا يوجد دفع مستحق لهذه القطعة" href={href} go={go} />
    );
  } else view = <Hall {...listProps} />;

  const alertLot = outbid ? lotById.get(outbid) : undefined;
  const alertState = alertLot && state.lots[alertLot.id];
  const showAlert = alertLot && alertState && alertState.end > state.t && !leading(alertState);

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideBrand}>مزاد</p>
          <p>قاعة مزادات في جيبك. تابع القطعة، ارفع مضربك، واستلم ما يرسو عليك.</p>
          <ul>
            <li>الأسعار تتحرك أمامك درجة بعد درجة.</li>
            <li>المزايدة التلقائية تتوقف عند سقفك.</li>
            <li>كل الأسماء والقطع متخيلة.</li>
          </ul>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'lot' ? 'hall' : page === 'pay' ? 'mine' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'hall', label: 'القاعة', icon: 'home' },
            { id: 'watch', label: 'متابعتي', icon: 'eye', count: behind },
            { id: 'mine', label: 'مشترياتي', icon: 'award', count: unpaid },
          ]}
        />
      }
      overlay={
        <>
          {showAlert && (
            <div className={x.alert} role="alert">
              <div className={x.alertText}>
                <strong>تجاوزك مزايد</strong>
                <span>{alertLot.title} صارت بـ {sar(priceOf(alertLot, alertState))}</span>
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
            <Dialog title="إلغاء الحجز؟" onClose={() => setCancelFor(null)}>
              <p>يلغى موعد التسليم ورمزه، وتبقى القطعة لك حتى تحجز من جديد.</p>
              <div className={s.row}>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    setState((p) => ({ ...p, orders: Object.fromEntries(Object.entries(p.orders).filter(([k]) => k !== cancelFor)) }));
                    setCancelFor(null);
                    showToast('أُلغي الحجز');
                  }}
                >
                  ألغِ الحجز
                </button>
                <button type="button" className={s.btn} onClick={() => setCancelFor(null)}>أبقه</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
