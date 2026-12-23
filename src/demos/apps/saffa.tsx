import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './saffa.module.css';
import { Empty, PhoneStage, Sheet, TabBar, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['map', 'lot', 'session', 'car', 'wallet'] as const;
type Page = (typeof PAGES)[number];

const VAT = 0.15;
const HOLD_MIN = 15;
const BAYS = 16;
const DURATIONS = [30, 60, 120, 180];
const PLATE = /^[ء-ي]( ?[ء-ي]){2} ?\d{1,4}$/;

/* ───────── lots ───────── */
interface Lot {
  id: string;
  name: string;
  district: string;
  zone: string;
  level: string;
  rate: number;
  meters: number;
  maxHours: number;
  shaded: boolean;
  /** marker position on the map, in percent */
  at: [number, number];
  taken: number[];
}

const LOTS: Lot[] = [
  { id: 'nakheel', name: 'ساحة النخيل', district: 'العليا', zone: 'A12', level: 'الدور الأرضي', rate: 6, meters: 120, maxHours: 4, shaded: true, at: [31, 30], taken: [0, 1, 3, 6, 7, 9, 12, 14] },
  { id: 'nada', name: 'مواقف برج الندى', district: 'العليا', zone: 'B07', level: 'القبو 1', rate: 8, meters: 260, maxHours: 6, shaded: true, at: [72, 22], taken: [0, 1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 15] },
  { id: 'waha', name: 'سوق الواحة', district: 'السليمانية', zone: 'C31', level: 'ساحة مكشوفة', rate: 4, meters: 430, maxHours: 3, shaded: false, at: [18, 72], taken: [2, 5, 11] },
  { id: 'rawabi', name: 'حديقة الروابي', district: 'الورود', zone: 'D04', level: 'ساحة مكشوفة', rate: 3, meters: 610, maxHours: 5, shaded: false, at: [76, 76], taken: [1, 4, 5, 6, 9, 10, 13] },
  { id: 'salam', name: 'محطة السلام', district: 'المروج', zone: 'E19', level: 'الدور الثاني', rate: 5, meters: 780, maxHours: 8, shaded: true, at: [52, 60], taken: Array.from({ length: BAYS }, (_, i) => i) },
];

const lotById = (id: string) => LOTS.find((l) => l.id === id);
const bayName = (i: number) => `${i < 8 ? 'أ' : 'ب'}${(i % 8) + 1}`;
const freeOf = (lot: Lot, mine: number | null) => BAYS - lot.taken.length - (mine !== null ? 1 : 0);

/* ───────── state ───────── */
interface Hold {
  lotId: string;
  bay: number;
  until: number;
}
interface Session {
  lotId: string;
  bay: number;
  plate: string;
  booked: number;
  /** milliseconds counted before the last resume */
  acc: number;
  since: number | null;
  pay: string;
}
interface Receipt {
  id: string;
  date: string;
  lotId: string;
  bay: number;
  plate: string;
  minutes: number;
  total: number;
  pay: string;
}
interface Method {
  id: string;
  label: string;
}
interface Spot {
  lotId: string;
  bay: number;
  note: string;
}

const SEED_METHODS: Method[] = [
  { id: 'wallet', label: 'رصيد المحفظة' },
  { id: 'card', label: 'بطاقة تنتهي بـ 4821' },
  { id: 'phone', label: 'الدفع عبر الجوال' },
];
const SEED_PLATES = ['ح ب ر 4127', 'س م ل 903'];

function seedHistory(): Receipt[] {
  return [
    { id: 'SF-3108', date: addDays(todayIso(), -2), lotId: 'nada', bay: 6, plate: 'ح ب ر 4127', minutes: 95, total: 16.1, pay: 'card' },
    { id: 'SF-2974', date: addDays(todayIso(), -6), lotId: 'waha', bay: 3, plate: 'س م ل 903', minutes: 40, total: 3.45, pay: 'wallet' },
    { id: 'SF-2861', date: addDays(todayIso(), -11), lotId: 'nakheel', bay: 10, plate: 'ح ب ر 4127', minutes: 120, total: 13.8, pay: 'wallet' },
  ];
}

const money = (n: number) => sar(n, 2);
/** billed per started quarter hour, VAT included */
const costOf = (lot: Lot, minutes: number) => Math.round(Math.max(1, Math.ceil(minutes / 15)) * (lot.rate / 4) * (1 + VAT) * 100) / 100;
const elapsedOf = (se: Session, now: number) => se.acc + (se.since === null ? 0 : Math.max(0, now - se.since));

function clock(ms: number) {
  const t = Math.floor(Math.abs(ms) / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`;
}

const minutesLabel = (m: number) => (m < 60 ? `${m} دقيقة` : m % 60 === 0 ? (m === 60 ? 'ساعة' : m === 120 ? 'ساعتان' : `${m / 60} ساعات`) : `${Math.floor(m / 60)} س ${m % 60} د`);

/* ───────── drawings ───────── */
function CityMap({ walk }: { walk?: Lot }) {
  const me: [number, number] = [50, 44];
  return (
    <svg viewBox="0 0 360 300" preserveAspectRatio="none" className={x.city} aria-hidden="true">
      <rect width="360" height="300" className={x.ground} />
      <g className={x.block}>
        <rect x="14" y="14" width="140" height="96" rx="8" />
        <rect x="200" y="14" width="146" height="96" rx="8" />
        <rect x="14" y="152" width="96" height="134" rx="8" />
        <rect x="232" y="152" width="114" height="134" rx="8" />
      </g>
      <rect x="132" y="152" width="78" height="134" rx="8" className={x.park} />
      <g className={x.road}>
        <path d="M0 131H360" />
        <path d="M177 0V131" />
        <path d="M121 131V300" />
        <path d="M221 131V300" />
      </g>
      <g className={x.lane}>
        <path d="M0 131H360" />
        <path d="M177 0V131" />
      </g>
      {walk && <path className={x.walk} d={`M${me[0] * 3.6} ${me[1] * 3}H${walk.at[0] * 3.6}V${walk.at[1] * 3}`} />}
      <circle cx={me[0] * 3.6} cy={me[1] * 3} r="15" className={x.halo} />
      <circle cx={me[0] * 3.6} cy={me[1] * 3} r="7" className={x.me} />
    </svg>
  );
}

function CarTop() {
  return (
    <svg viewBox="0 0 24 40" width="24" height="40" aria-hidden="true">
      <rect x="3" y="2" width="18" height="36" rx="7" fill="currentColor" />
      <rect x="6" y="10" width="12" height="7" rx="2" fill="#fff" opacity=".75" />
      <rect x="6" y="28" width="12" height="4" rx="1.5" fill="#fff" opacity=".55" />
    </svg>
  );
}

/** the signature dial: 60 painted ticks around a ring of remaining time */
function Dial({ fraction, over, paused, big, small }: { fraction: number; over: boolean; paused: boolean; big: string; small: string }) {
  const r = 108;
  const c = 2 * Math.PI * r;
  const f = over ? 1 : Math.max(0, Math.min(1, fraction));
  return (
    <div className={`${x.dial} ${over ? x.dialOver : ''} ${paused ? x.dialPaused : ''}`} role="timer" aria-label={`${small} ${big}`}>
      <svg viewBox="0 0 280 280" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) => (
          <line key={i} x1="140" y1="6" x2="140" y2={i % 5 === 0 ? 20 : 14} transform={`rotate(${i * 6} 140 140)`} className={i / 60 < f ? x.tickOn : x.tick} />
        ))}
        <circle cx="140" cy="140" r={r} className={x.track} />
        <circle cx="140" cy="140" r={r} className={x.progress} strokeDasharray={c} strokeDashoffset={c * (1 - f)} transform="rotate(-90 140 140)" />
      </svg>
      <div className={x.dialText} aria-hidden="true">
        <span>{small}</span>
        <strong className={s.num}>{big}</strong>
        {paused && <em>متوقف مؤقتاً</em>}
      </div>
    </div>
  );
}

/* ───────── app ───────── */
type SheetState = { kind: 'receipt'; receipt: Receipt } | { kind: 'topup' } | { kind: 'method' } | null;
type Confirm = 'hold' | 'end' | 'spot' | { method: string } | null;

export default function Saffa() {
  const { page, param, go, href } = useRoute<Page>('saffa', PAGES, PAGES[0]);
  const [hold, setHold] = usePersisted<Hold | null>('saffa:hold', null);
  const [session, setSession] = usePersisted<Session | null>('saffa:session', null);
  const [history, setHistory] = usePersisted<Receipt[]>('saffa:history', seedHistory);
  const [balance, setBalance] = usePersisted('saffa:balance', 45);
  const [methods, setMethods] = usePersisted('saffa:methods', SEED_METHODS);
  const [preferred, setPreferred] = usePersisted('saffa:preferred', 'wallet');
  const [plates, setPlates] = usePersisted('saffa:plates', SEED_PLATES);
  const [spot, setSpot] = usePersisted<Spot | null>('saffa:spot', null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [toast, say] = useToast();
  const [now, setNow] = useState(() => Date.now());

  const ticking = (session !== null && session.since !== null) || (hold !== null && hold.until > now);
  useEffect(() => {
    setNow(Date.now());
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);

  const holdLive = hold !== null && hold.until > now ? hold : null;
  const mineIn = (lotId: string) => (session?.lotId === lotId ? session.bay : holdLive?.lotId === lotId ? holdLive.bay : null);
  const lot = page === 'lot' ? lotById(param) : undefined;

  const titles: Record<Page, string> = { map: 'المواقف القريبة', lot: lot?.name ?? 'موقف غير موجود', session: 'المؤقت', car: 'سيارتي', wallet: 'الدفع' };
  useTitle(`${titles[page]} — صفّة`);

  const reserve = (lotId: string, bay: number) => {
    setHold({ lotId, bay, until: Date.now() + HOLD_MIN * 60_000 });
    setNow(Date.now());
    say(`حُجز الموقف ${bayName(bay)} لمدة ${HOLD_MIN} دقيقة`);
  };

  const start = (next: Omit<Session, 'acc' | 'since'>) => {
    const t = Date.now();
    setNow(t);
    setSession({ ...next, acc: 0, since: t });
    setSpot({ lotId: next.lotId, bay: next.bay, note: '' });
    setPlates((list) => (list.includes(next.plate) ? list : [next.plate, ...list].slice(0, 4)));
    setHold(null);
    say('بدأت جلسة الوقوف');
  };

  const end = () => {
    setConfirm(null);
    if (!session) return;
    const l = lotById(session.lotId);
    if (!l) return;
    const minutes = Math.max(1, Math.ceil(elapsedOf(session, Date.now()) / 60_000));
    const total = costOf(l, minutes);
    if (session.pay === 'wallet' && balance < total) {
      say('الرصيد لا يكفي. اشحن المحفظة أو غيّر طريقة الدفع', 'err');
      return;
    }
    if (session.pay === 'wallet') setBalance((b) => Math.round((b - total) * 100) / 100);
    const receipt: Receipt = { id: `SF-${uid().slice(0, 5).toUpperCase()}`, date: todayIso(), lotId: l.id, bay: session.bay, plate: session.plate, minutes, total, pay: session.pay };
    setHistory((h) => [receipt, ...h]);
    setSession(null);
    setSpot(null);
    go('wallet');
    setSheet({ kind: 'receipt', receipt });
  };

  const methodLabel = (id: string) => methods.find((m) => m.id === id)?.label ?? 'طريقة محذوفة';

  const overlay = (
    <>
      {sheet?.kind === 'receipt' && (
        <Sheet title={`إيصال ${sheet.receipt.id}`} onClose={() => setSheet(null)}>
          <dl className={x.facts}>
            <div><dt>الموقف</dt><dd>{lotById(sheet.receipt.lotId)?.name} — {bayName(sheet.receipt.bay)}</dd></div>
            <div><dt>اللوحة</dt><dd>{sheet.receipt.plate}</dd></div>
            <div><dt>التاريخ</dt><dd>{gDate(sheet.receipt.date)}</dd></div>
            <div><dt>المدة</dt><dd>{minutesLabel(sheet.receipt.minutes)}</dd></div>
            <div><dt>الدفع</dt><dd>{methodLabel(sheet.receipt.pay)}</dd></div>
            <div><dt>الإجمالي شامل ضريبة 15%</dt><dd>{money(sheet.receipt.total)}</dd></div>
          </dl>
        </Sheet>
      )}
      {sheet?.kind === 'topup' && (
        <Sheet title="شحن المحفظة" onClose={() => setSheet(null)}>
          <p className={x.muted}>مبلغ تجريبي، لا تتم أي عملية دفع.</p>
          <div className={x.amounts}>
            {[20, 50, 100, 200].map((a) => (
              <button key={a} type="button" className={s.btn} onClick={() => { setBalance((b) => b + a); setSheet(null); say(`أضيف ${sar(a)} إلى المحفظة`); }}>
                {sar(a)}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {sheet?.kind === 'method' && (
        <Sheet title="طريقة دفع جديدة" onClose={() => setSheet(null)}>
          <MethodForm
            onSave={(label) => {
              setMethods((m) => [...m, { id: uid(), label }]);
              setSheet(null);
              say('أضيفت طريقة الدفع');
            }}
          />
        </Sheet>
      )}
      {confirm === 'hold' && (
        <Dialog title="إلغاء الحجز؟" onClose={() => setConfirm(null)}>
          <p>سيعود الموقف متاحاً للآخرين.</p>
          <div className={x.actions}>
            <button type="button" className={`${s.btnDanger} ${x.tall}`} onClick={() => { setHold(null); setConfirm(null); say('أُلغي الحجز'); }}>إلغاء الحجز</button>
            <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setConfirm(null)}>الإبقاء عليه</button>
          </div>
        </Dialog>
      )}
      {confirm === 'end' && session && (
        <Dialog title="إنهاء الجلسة؟" onClose={() => setConfirm(null)}>
          <p>سيُحتسب المبلغ عن الوقت المنقضي ويُخصم من {methodLabel(session.pay)}.</p>
          <div className={x.actions}>
            <button type="button" className={`${s.btnPrimary} ${x.tall}`} onClick={end}>إنهاء ودفع</button>
            <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setConfirm(null)}>متابعة الوقوف</button>
          </div>
        </Dialog>
      )}
      {confirm === 'spot' && (
        <Dialog title="حذف مكان السيارة؟" onClose={() => setConfirm(null)}>
          <p>ستُحذف الملاحظة المحفوظة.</p>
          <div className={x.actions}>
            <button type="button" className={`${s.btnDanger} ${x.tall}`} onClick={() => { setSpot(null); setConfirm(null); say('حُذف مكان السيارة'); }}>حذف</button>
            <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
      {confirm !== null && typeof confirm === 'object' && (
        <Dialog title="حذف طريقة الدفع؟" onClose={() => setConfirm(null)}>
          <p>{methodLabel(confirm.method)}</p>
          <div className={x.actions}>
            <button
              type="button"
              className={`${s.btnDanger} ${x.tall}`}
              onClick={() => {
                const id = confirm.method;
                setMethods((m) => m.filter((it) => it.id !== id));
                if (preferred === id) setPreferred('wallet');
                if (session?.pay === id) setSession({ ...session, pay: 'wallet' });
                setConfirm(null);
                say('حُذفت طريقة الدفع');
              }}
            >
              حذف
            </button>
            <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.brand}>
          <span className={x.sign} aria-hidden="true">P</span>
          <p className={x.brandName}>صفّة</p>
          <p>ابحث عن موقف قريب، احجزه، وتابع وقت وقوفك حتى آخر ثانية.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'lot' ? 'map' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'map', label: 'المواقف', icon: 'map' },
            { id: 'session', label: 'المؤقت', icon: 'clock', count: session ? 1 : 0 },
            { id: 'car', label: 'سيارتي', icon: 'car' },
            { id: 'wallet', label: 'الدفع', icon: 'wallet' },
          ]}
        />
      }
      overlay={overlay}
    >
      {page === 'map' && <MapPage session={session} hold={holdLive} now={now} mineIn={mineIn} href={href} go={go} onCancelHold={() => setConfirm('hold')} />}

      {page === 'lot' &&
        (lot ? (
          <LotPage key={lot.id} lot={lot} hold={holdLive} session={session} href={href} go={go} onReserve={reserve} onCancelHold={() => setConfirm('hold')} />
        ) : (
          <div className={x.page}>
            <h1 className={x.title}>موقف غير موجود</h1>
            <Empty icon="pin" title="لا نعرف هذا الموقف" hint="ربما تغيّر الرابط." action={<Link to={href('map')} go={() => go('map')} className={`${s.btnPrimary} ${x.tall}`}>العودة للخريطة</Link>} />
          </div>
        ))}

      {page === 'session' &&
        (session && lotById(session.lotId) ? (
          <Running
            session={session}
            lot={lotById(session.lotId) as Lot}
            now={now}
            methods={methods}
            onChange={(next) => {
              setNow(Date.now());
              setSession(next);
            }}
            onExtended={(m) => say(`مُدّدت الجلسة ${minutesLabel(m)}`)}
            onEnd={() => setConfirm('end')}
          />
        ) : (
          <StartPage hold={holdLive} methods={methods} preferred={preferred} balance={balance} plates={plates} onStart={start} />
        ))}

      {page === 'car' && (
        <CarPage
          key={spot ? `${spot.lotId}-${spot.bay}` : 'none'}
          spot={spot}
          onSave={(next) => {
            setSpot(next);
            say('حُفظ مكان سيارتك');
          }}
          onDelete={() => setConfirm('spot')}
        />
      )}

      {page === 'wallet' && (
        <div className={x.page}>
          <h1 className={x.title}>الدفع</h1>
          <section className={x.balance}>
            <span>رصيد المحفظة</span>
            <strong className={s.num}>{money(balance)}</strong>
            <button type="button" className={x.yellow} onClick={() => setSheet({ kind: 'topup' })}>
              <Icon name="plus" size={18} /> شحن الرصيد
            </button>
          </section>
          <section>
            <h2 className={x.h2}>طرق الدفع</h2>
            <ul className={x.list}>
              {methods.map((m) => (
                <li key={m.id} className={x.method}>
                  <label>
                    <input type="radio" name="saffa-method" checked={preferred === m.id} onChange={() => setPreferred(m.id)} />
                    <span>{m.label}</span>
                    {preferred === m.id && <small>الافتراضية</small>}
                  </label>
                  {m.id !== 'wallet' && (
                    <button type="button" className={x.iconBtn} aria-label={`حذف ${m.label}`} onClick={() => setConfirm({ method: m.id })}>
                      <Icon name="trash" size={18} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setSheet({ kind: 'method' })}>إضافة طريقة دفع</button>
          </section>
          <section>
            <h2 className={x.h2}>الجلسات السابقة</h2>
            {history.length === 0 ? (
              <Empty icon="receipt" title="لا توجد جلسات بعد" hint="ستظهر إيصالاتك هنا بعد أول وقوف." />
            ) : (
              <ul className={x.list}>
                {history.map((r) => (
                  <li key={r.id}>
                    <button type="button" className={x.receipt} onClick={() => setSheet({ kind: 'receipt', receipt: r })}>
                      <span className={s.grow}>
                        <b>{lotById(r.lotId)?.name}</b>
                        <small>{gDate(r.date)} ، {minutesLabel(r.minutes)}</small>
                      </span>
                      <span>{money(r.total)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </PhoneStage>
  );
}

/* ───────── map page ───────── */
type Sort = 'near' | 'cheap' | 'free';
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function MapPage({ session, hold, now, mineIn, href, go, onCancelHold }: Nav & { session: Session | null; hold: Hold | null; now: number; mineIn: (lotId: string) => number | null; onCancelHold: () => void }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('near');
  const [shaded, setShaded] = useState(false);
  const free = (l: Lot) => freeOf(l, mineIn(l.id));
  const found = LOTS.filter((l) => (!shaded || l.shaded) && `${l.name} ${l.district} ${l.zone}`.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) =>
    sort === 'near' ? a.meters - b.meters : sort === 'cheap' ? a.rate - b.rate : free(b) - free(a),
  );

  return (
    <div className={x.page}>
      <h1 className={x.title}>مواقف قريبة منك</h1>

      {session && (
        <Link to={href('session')} go={() => go('session')} className={x.strip}>
          <Icon name="clock" />
          <span className={s.grow}>
            <b>جلسة جارية: {lotById(session.lotId)?.name}</b>
            <small>{session.since === null ? 'متوقفة مؤقتاً' : 'العداد يعمل'}</small>
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      {hold && (
        <section className={x.hold}>
          <p>
            <b>حجزك: {lotById(hold.lotId)?.name} — {bayName(hold.bay)}</b>
            <span>ينتهي خلال <span className={s.num}>{clock(hold.until - now)}</span></span>
          </p>
          <div className={x.actions}>
            <Link to={href('session')} go={() => go('session')} className={`${s.btnPrimary} ${x.tall}`}>ابدأ الوقوف</Link>
            <button type="button" className={`${s.btn} ${x.tall}`} onClick={onCancelHold}>إلغاء الحجز</button>
          </div>
        </section>
      )}

      <div className={x.map}>
        <CityMap />
        {LOTS.map((l) => {
          const n = free(l);
          return (
            <Link key={l.id} to={href('lot', l.id)} go={() => go('lot', l.id)} className={`${x.marker} ${n === 0 ? x.markerFull : ''}`} style={{ insetInlineStart: `${l.at[0]}%`, insetBlockStart: `${l.at[1]}%` }}>
              <span aria-hidden="true">P</span>
              <em>{n === 0 ? 'ممتلئ' : n}</em>
              <i className={x.hidden}>{l.name}، {n} موقف متاح</i>
            </Link>
          );
        })}
      </div>

      <label className={s.field}>
        <span>ابحث بالاسم أو الحي أو رمز المنطقة</span>
        <input className={`${s.input} ${x.tall}`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="مثال: العليا" />
      </label>
      <div className={x.filters}>
        <div className={`${s.segmented} ${x.seg}`} role="group" aria-label="ترتيب المواقف">
          {([['near', 'الأقرب'], ['cheap', 'الأرخص'], ['free', 'الأوسع']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>
          ))}
        </div>
        <button type="button" className={x.toggle} aria-pressed={shaded} onClick={() => setShaded((v) => !v)}>
          <Icon name={shaded ? 'check' : 'sun'} size={16} /> مظلل فقط
        </button>
      </div>

      {found.length === 0 ? (
        <Empty icon="search" title="لا توجد مواقف مطابقة" hint="جرّب حياً آخر أو أزل الفلتر." action={<button type="button" className={`${s.btn} ${x.tall}`} onClick={() => { setQuery(''); setShaded(false); }}>مسح البحث</button>} />
      ) : (
        <ul className={x.list}>
          {found.map((l) => {
            const n = free(l);
            return (
              <li key={l.id}>
                <Link to={href('lot', l.id)} go={() => go('lot', l.id)} className={x.lotRow}>
                  <span className={`${x.count} ${n === 0 ? x.countFull : n <= 3 ? x.countLow : ''}`}>
                    <b>{n}</b>
                    <small>{n === 0 ? 'ممتلئ' : 'متاح'}</small>
                  </span>
                  <span className={s.grow}>
                    <b>{l.name}</b>
                    <small>{l.district}، على بعد {l.meters} م{l.shaded ? '، مظلل' : ''}</small>
                  </span>
                  <span className={x.price}>{sar(l.rate)}<small>للساعة</small></span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ───────── lot page ───────── */
function LotPage({ lot, hold, session, href, go, onReserve, onCancelHold }: Nav & { lot: Lot; hold: Hold | null; session: Session | null; onReserve: (lotId: string, bay: number) => void; onCancelHold: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [pending, run] = usePending();
  const mine = session?.lotId === lot.id ? session.bay : hold?.lotId === lot.id ? hold.bay : null;
  const free = freeOf(lot, mine);
  const blocked = session ? 'لديك جلسة وقوف جارية. أنهها قبل حجز موقف جديد.' : hold ? 'لديك حجز قائم. ألغه أو ابدأ الوقوف أولاً.' : '';

  return (
    <div className={x.page}>
      <Link to={href('map')} go={() => go('map')} className={x.back}>
        <Icon name="arrowR" size={18} /> الخريطة
      </Link>
      <h1 className={x.title}>{lot.name}</h1>
      <dl className={x.facts}>
        <div><dt>السعر للساعة قبل الضريبة</dt><dd>{sar(lot.rate)}</dd></div>
        <div><dt>رمز المنطقة</dt><dd><span className={x.zone}>{lot.zone}</span></dd></div>
        <div><dt>المستوى</dt><dd>{lot.level}</dd></div>
        <div><dt>أقصى مدة</dt><dd>{minutesLabel(lot.maxHours * 60)}</dd></div>
      </dl>

      <section>
        <h2 className={x.h2}>{free === 0 ? 'الموقف ممتلئ الآن' : <>المتاح الآن: <span className={s.num}>{free}</span> من <span className={s.num}>{BAYS}</span></>}</h2>
        <div className={x.asphalt}>
          {[0, 8].map((from) => (
            <div key={from} className={x.bays}>
              {Array.from({ length: 8 }, (_, k) => {
                const i = from + k;
                const own = mine === i;
                const busy = !own && lot.taken.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    className={`${x.bay} ${busy ? x.bayBusy : ''} ${own ? x.bayMine : ''}`}
                    disabled={busy || own || blocked !== ''}
                    aria-pressed={picked === i}
                    aria-label={`موقف ${bayName(i)}: ${own ? 'موقفك' : busy ? 'مشغول' : 'متاح'}`}
                    onClick={() => setPicked(i)}
                  >
                    {(busy || own) && <CarTop />}
                    <span>{own ? 'لك' : bayName(i)}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      {blocked ? (
        <div className={x.note}>
          <p>{blocked}</p>
          <div className={x.actions}>
            <Link to={href('session')} go={() => go('session')} className={`${s.btnPrimary} ${x.tall}`}>فتح المؤقت</Link>
            {!session && <button type="button" className={`${s.btn} ${x.tall}`} onClick={onCancelHold}>إلغاء الحجز</button>}
          </div>
        </div>
      ) : free === 0 ? (
        <Link to={href('map')} go={() => go('map')} className={`${s.btnPrimary} ${x.tall}`}>اختر موقفاً آخر</Link>
      ) : (
        <button type="button" className={`${s.btnPrimary} ${x.cta}`} disabled={picked === null || pending} onClick={() => picked !== null && run(() => { onReserve(lot.id, picked); go('session'); })}>
          {pending ? 'جارٍ الحجز…' : picked === null ? 'اختر موقفاً من المخطط' : `احجز ${bayName(picked)} لمدة ${HOLD_MIN} دقيقة`}
        </button>
      )}
    </div>
  );
}

/* ───────── start a session ───────── */
function StartPage({ hold, methods, preferred, balance, plates, onStart }: { hold: Hold | null; methods: Method[]; preferred: string; balance: number; plates: string[]; onStart: (s: Omit<Session, 'acc' | 'since'>) => void }) {
  const held = hold ? lotById(hold.lotId) : undefined;
  const [plate, setPlate] = useState(plates[0] ?? '');
  const [zone, setZone] = useState(held?.zone ?? '');
  const [booked, setBooked] = useState(60);
  const [pay, setPay] = useState(preferred);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const lot = LOTS.find((l) => l.zone === zone.trim().toUpperCase());
  const holding = lot && hold?.lotId === lot.id ? hold.bay : null;
  const bay = lot ? (holding ?? Array.from({ length: BAYS }, (_, i) => i).find((i) => !lot.taken.includes(i))) : undefined;
  const estimate = lot ? costOf(lot, booked) : 0;

  const errors = {
    plate: PLATE.test(plate.trim()) ? '' : 'اكتب ثلاثة أحرف ثم من رقم إلى أربعة، مثل: ح ب ر 4127',
    zone: !lot ? 'رمز المنطقة غير معروف. تجده على صفحة الموقف.' : bay === undefined ? 'هذا الموقف ممتلئ الآن.' : booked > lot.maxHours * 60 ? `أقصى مدة هنا ${minutesLabel(lot.maxHours * 60)}.` : '',
    pay: pay === 'wallet' && balance < estimate ? 'رصيد المحفظة لا يكفي لهذه المدة.' : '',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.plate || errors.zone || errors.pay || !lot || bay === undefined) return;
    run(() => onStart({ lotId: lot.id, bay, plate: plate.trim(), booked, pay }));
  };

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <h1 className={x.title}>ابدأ الوقوف</h1>
      <Dial fraction={booked / 180} over={false} paused={false} small="المدة المختارة" big={clock(booked * 60_000)} />
      <div className={`${s.segmented} ${x.seg} ${x.segWide}`} role="group" aria-label="مدة الوقوف">
        {DURATIONS.map((d) => (
          <button key={d} type="button" aria-pressed={booked === d} onClick={() => setBooked(d)}>{minutesLabel(d)}</button>
        ))}
      </div>

      <label className={s.field}>
        <span>لوحة السيارة</span>
        <input className={`${s.input} ${x.tall}`} value={plate} onChange={(e) => setPlate(e.target.value)} aria-invalid={tried && !!errors.plate} />
        {tried && errors.plate && <em className={x.error}>{errors.plate}</em>}
      </label>
      <div className={x.chips}>
        {plates.map((p) => (
          <button key={p} type="button" className={x.toggle} aria-pressed={plate === p} onClick={() => setPlate(p)}>{p}</button>
        ))}
      </div>

      <label className={s.field}>
        <span>رمز المنطقة</span>
        <select className={`${s.input} ${x.tall}`} value={zone} onChange={(e) => setZone(e.target.value)} aria-invalid={tried && !!errors.zone}>
          <option value="">اختر المنطقة</option>
          {LOTS.map((l) => (
            <option key={l.id} value={l.zone}>{l.zone} — {l.name}</option>
          ))}
        </select>
        {tried && errors.zone && <em className={x.error}>{errors.zone}</em>}
      </label>
      {lot && bay !== undefined && <p className={x.muted}>{holding !== null ? 'موقفك المحجوز' : 'أقرب موقف متاح'}: {bayName(bay)}، {lot.level}</p>}

      <label className={s.field}>
        <span>طريقة الدفع</span>
        <select className={`${s.input} ${x.tall}`} value={pay} onChange={(e) => setPay(e.target.value)}>
          {methods.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
        {tried && errors.pay && <em className={x.error}>{errors.pay}</em>}
      </label>

      <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={pending}>
        {pending ? 'جارٍ البدء…' : lot ? `ابدأ الوقوف، التقدير ${money(estimate)}` : 'ابدأ الوقوف'}
      </button>
    </form>
  );
}

/* ───────── running session ───────── */
function Running({ session, lot, now, methods, onChange, onExtended, onEnd }: { session: Session; lot: Lot; now: number; methods: Method[]; onChange: (s: Session) => void; onExtended: (minutes: number) => void; onEnd: () => void }) {
  const elapsed = elapsedOf(session, now);
  const total = session.booked * 60_000;
  const left = total - elapsed;
  const over = left <= 0;
  const paused = session.since === null;

  const toggle = () => {
    const t = Date.now();
    onChange(paused ? { ...session, since: t } : { ...session, acc: elapsedOf(session, t), since: null });
  };

  return (
    <div className={x.page}>
      <h1 className={x.title}>{over ? 'انتهى وقتك المدفوع' : 'سيارتك واقفة'}</h1>
      <p className={x.muted}>
        {lot.name}، موقف {bayName(session.bay)}، لوحة {session.plate}
      </p>
      <Dial fraction={left / total} over={over} paused={paused} small={over ? 'وقت إضافي' : 'الوقت المتبقي'} big={clock(over ? -left : left)} />
      <p className={x.hidden} role="status">{over ? 'انتهى الوقت المدفوع. مدّد الجلسة أو أنهها.' : ''}</p>

      <dl className={x.cost}>
        <div><dt>التكلفة حتى الآن</dt><dd>{money(costOf(lot, elapsed / 60_000))}</dd></div>
        <div><dt>عند {minutesLabel(session.booked)}</dt><dd>{money(costOf(lot, session.booked))}</dd></div>
      </dl>

      <section>
        <h2 className={x.h2}>تمديد الوقت</h2>
        <div className={x.extend}>
          {[15, 30, 60].map((m) => {
            const tooLong = session.booked + m > lot.maxHours * 60;
            return (
              <button key={m} type="button" className={x.yellow} disabled={tooLong} onClick={() => { onChange({ ...session, booked: session.booked + m }); onExtended(m); }}>
                <span className={s.num}>+{m}</span> دقيقة
              </button>
            );
          })}
        </div>
        {session.booked + 15 > lot.maxHours * 60 && <p className={x.muted}>وصلت إلى أقصى مدة في هذا الموقف.</p>}
      </section>

      <label className={s.field}>
        <span>طريقة الدفع</span>
        <select className={`${s.input} ${x.tall}`} value={session.pay} onChange={(e) => onChange({ ...session, pay: e.target.value })}>
          {methods.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
      </label>

      <div className={x.actions}>
        <button type="button" className={`${s.btn} ${x.tall}`} onClick={toggle}>
          <Icon name={paused ? 'play' : 'pause'} size={18} /> {paused ? 'استئناف العداد' : 'إيقاف العداد مؤقتاً'}
        </button>
        <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => onChange({ ...session, acc: session.acc + 15 * 60_000 })}>محاكاة مرور 15 دقيقة</button>
      </div>
      <button type="button" className={`${s.btnPrimary} ${x.cta}`} onClick={onEnd}>إنهاء الجلسة والدفع</button>
    </div>
  );
}

/* ───────── find my car ───────── */
function CarPage({ spot, onSave, onDelete }: { spot: Spot | null; onSave: (s: Spot) => void; onDelete: () => void }) {
  const [lotId, setLotId] = useState(spot?.lotId ?? '');
  const [bay, setBay] = useState(spot ? String(spot.bay) : '');
  const [note, setNote] = useState(spot?.note ?? '');
  const [tried, setTried] = useState(false);
  const lot = spot ? lotById(spot.lotId) : undefined;
  const dirty = !spot || lotId !== spot.lotId || bay !== String(spot.bay) || note !== spot.note;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!lotId || bay === '') return;
    onSave({ lotId, bay: Number(bay), note: note.trim() });
  };

  return (
    <div className={x.page}>
      <h1 className={x.title}>أين سيارتي؟</h1>
      {spot && lot ? (
        <>
          <section className={x.found}>
            <strong>{bayName(spot.bay)}</strong>
            <p>
              <b>{lot.name}</b>
              <span>{lot.level}، حي {lot.district}</span>
              <span>حوالي {Math.max(1, Math.round(lot.meters / 75))} دقائق مشياً ({lot.meters} م)</span>
            </p>
          </section>
          {spot.note && <p className={x.note}>{spot.note}</p>}
          <div className={x.map} role="img" aria-label={`مسار المشي من موقعك إلى ${lot.name}`}>
            <CityMap walk={lot} />
            <span className={`${x.marker} ${x.markerStatic}`} style={{ insetInlineStart: `${lot.at[0]}%`, insetBlockStart: `${lot.at[1]}%` }}>
              <Icon name="car" size={20} />
            </span>
          </div>
        </>
      ) : (
        <Empty icon="car" title="لم تحفظ مكان سيارتك بعد" hint="يُحفظ تلقائياً عند بدء جلسة، أو أضفه من النموذج أدناه." />
      )}

      <form className={x.form} onSubmit={submit} noValidate>
        <h2 className={x.h2}>{spot ? 'تعديل المكان' : 'حفظ المكان'}</h2>
        <label className={s.field}>
          <span>الموقف</span>
          <select className={`${s.input} ${x.tall}`} value={lotId} onChange={(e) => setLotId(e.target.value)} aria-invalid={tried && !lotId}>
            <option value="">اختر الموقف</option>
            {LOTS.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
          {tried && !lotId && <em className={x.error}>اختر الموقف الذي تركت فيه سيارتك.</em>}
        </label>
        <label className={s.field}>
          <span>رقم الموقف</span>
          <select className={`${s.input} ${x.tall}`} value={bay} onChange={(e) => setBay(e.target.value)} aria-invalid={tried && bay === ''}>
            <option value="">اختر الرقم</option>
            {Array.from({ length: BAYS }, (_, i) => (
              <option key={i} value={i}>{bayName(i)}</option>
            ))}
          </select>
          {tried && bay === '' && <em className={x.error}>اختر رقم الموقف.</em>}
        </label>
        <label className={s.field}>
          <span>ملاحظة</span>
          <textarea className={`${s.input} ${x.area}`} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="مثال: بجانب المصعد، العمود الأصفر" />
        </label>
        <div className={x.actions}>
          <button type="submit" className={`${s.btnPrimary} ${x.tall}`} disabled={!dirty}>حفظ المكان</button>
          {spot && <button type="button" className={`${s.btnDanger} ${x.tall}`} onClick={onDelete}>حذف</button>}
        </div>
      </form>
    </div>
  );
}

/* ───────── payment method form ───────── */
function MethodForm({ onSave }: { onSave: (label: string) => void }) {
  const [name, setName] = useState('');
  const [last, setLast] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const badName = name.trim().length < 2;
  const badLast = !/^\d{4}$/.test(last);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (badName || badLast) return;
    run(() => onSave(`${name.trim()} تنتهي بـ ${last}`));
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <p className={x.muted}>بيانات تجريبية فقط: لا تكتب رقم بطاقة حقيقية.</p>
      <label className={s.field}>
        <span>اسم الطريقة</span>
        <input className={`${s.input} ${x.tall}`} value={name} onChange={(e) => setName(e.target.value)} placeholder="بطاقة العمل" />
        {tried && badName && <em className={x.error}>اكتب اسماً من حرفين على الأقل.</em>}
      </label>
      <label className={s.field}>
        <span>آخر 4 أرقام</span>
        <input className={`${s.input} ${x.tall}`} inputMode="numeric" maxLength={4} value={last} onChange={(e) => setLast(e.target.value)} />
        {tried && badLast && <em className={x.error}>أدخل أربعة أرقام.</em>}
      </label>
      <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={pending}>{pending ? 'جارٍ الإضافة…' : 'إضافة'}</button>
    </form>
  );
}
