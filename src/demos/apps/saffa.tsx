import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './saffa.module.css';
import { PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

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
  level?: string;
  rate: number;
  meters: number;
  maxHours: number;
  shaded: boolean;
  /** marker position on the map, in percent */
  at: [number, number];
  taken: number[];
}

const LOTS: Lot[] = [
  { id: 'nakheel', name: 'ساحة النخيل', district: 'العليا', zone: 'A12', level: 'الدور الأرضي', rate: 6, meters: 287, maxHours: 4, shaded: true, at: [31, 30], taken: [0, 1, 3, 6, 7, 9, 12, 14] },
  { id: 'nada', name: 'مواقف برج الندى التجاري، مدخل الشارع الخلفي', district: 'العليا', zone: 'B07', level: 'القبو 1', rate: 7.5, meters: 374, maxHours: 6, shaded: true, at: [72, 22], taken: [0, 1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 15] },
  { id: 'waha', name: 'سوق الواحة', district: 'السليمانية', zone: 'C31', level: 'ساحة مكشوفة', rate: 4, meters: 436, maxHours: 3, shaded: false, at: [22, 66], taken: [2, 5, 11] },
  { id: 'rawabi', name: 'حديقة الروابي', district: 'الورود', zone: 'D04', level: 'ساحة مكشوفة', rate: 3.5, meters: 494, maxHours: 5, shaded: false, at: [76, 76], taken: [1, 4, 5, 6, 9, 10, 13] },
  { id: 'salam', name: 'محطة السلام', district: 'المروج', zone: 'E19', rate: 5, meters: 702, maxHours: 8, shaded: true, at: [12, 88], taken: Array.from({ length: BAYS }, (_, i) => i) },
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
  since: number;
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
  /** entry time, minutes from midnight */
  start: number;
  /** payment method name as it was when paid */
  payLabel: string;
}
interface Method {
  id: string;
  label: string;
}
interface Spot {
  /** null for a car park outside the list */
  lotId: string | null;
  bay: number | null;
  place: string;
  floor: string;
  note: string;
  at: number;
  coords: [number, number] | null;
}

const SEED_METHODS: Method[] = [
  { id: 'wallet', label: 'رصيد المحفظة' },
  { id: 'card', label: 'مدى •••• 4821' },
  { id: 'phone', label: 'Apple Pay' },
];
const SEED_PLATES = ['ح ب ر 4127', 'س م ل 903'];

function seedHistory(): Receipt[] {
  const row = (id: string, days: number, lotId: string, bay: number, plate: string, start: number, minutes: number, payLabel: string): Receipt => ({ id, date: addDays(todayIso(), -days), lotId, bay, plate, start, minutes, total: costOf(lotById(lotId) as Lot, minutes), payLabel });
  const card = 'مدى •••• 4821';
  const wallet = 'رصيد المحفظة';
  return [
    row('SF-318642', 2, 'nada', 6, 'ح ب ر 4127', 492, 95, card),
    row('SF-317589', 6, 'waha', 3, 'س م ل 903', 1035, 40, wallet),
    row('SF-315902', 11, 'nakheel', 10, 'ح ب ر 4127', 780, 120, wallet),
    row('SF-314226', 19, 'rawabi', 2, 'ح ب ر 4127', 1102, 35, 'Apple Pay'),
    row('SF-309871', 33, 'nada', 9, 'أ ط ع 58', 545, 205, 'فيزا •••• 0376'),
    row('SF-307048', 47, 'nakheel', 4, 'س م ل 903', 1218, 50, wallet),
  ];
}

const money = (n: number) => sar(n, 2);
/** billed per started quarter hour, VAT included */
const costOf = (lot: Lot, minutes: number) => Math.round(Math.max(1, Math.ceil(minutes / 15)) * (lot.rate / 4) * (1 + VAT) * 100) / 100;
const elapsedOf = (se: Session, now: number) => Math.max(0, now - se.since);
const minuteOfDay = (ms: number) => new Date(ms).getHours() * 60 + new Date(ms).getMinutes();
/** Arabic-Indic digits and repeated spaces are accepted in plates */
const normPlate = (v: string) =>
  v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/\s+/g, ' ')
    .trim();
const netOf = (total: number) => Math.round((total / (1 + VAT)) * 100) / 100;
const inOut = (rc: Receipt) => [timeLabel(rc.start), timeLabel(rc.start + rc.minutes)] as const;
const nextReceiptId = (list: Receipt[]) => `SF-${Math.max(318642, ...list.map((rc) => Number(rc.id.slice(3)))) + 17 + Math.floor(Math.random() * 380)}`;

function receiptText(rc: Receipt) {
  const [from, to] = inOut(rc);
  const net = netOf(rc.total);
  return [
    `إيصال وقوف ${rc.id}`,
    `الموقف: ${lotById(rc.lotId)?.name ?? ''} · ${bayName(rc.bay)}`,
    `اللوحة: ${rc.plate}`,
    `التاريخ: ${gDate(rc.date, { day: 'numeric', month: 'long', year: 'numeric' })}`,
    `الدخول: ${from} · الخروج: ${to}`,
    `قبل الضريبة: ${money(net)}`,
    `ضريبة القيمة المضافة 15%: ${money(rc.total - net)}`,
    `الإجمالي: ${money(rc.total)}`,
  ].join('\n');
}

function csvHref(list: Receipt[]) {
  const rows = [
    ['رقم الإيصال', 'التاريخ', 'الموقف', 'اللوحة', 'الدخول', 'الخروج', 'قبل الضريبة', 'الضريبة', 'الإجمالي'],
    ...list.map((rc) => {
      const net = netOf(rc.total);
      return [rc.id, rc.date, lotById(rc.lotId)?.name ?? '', rc.plate, ...inOut(rc), net.toFixed(2), (rc.total - net).toFixed(2), rc.total.toFixed(2)];
    }),
  ];
  return `data:text/csv;charset=utf-8,${encodeURIComponent('\uFEFF' + rows.map((row) => row.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n'))}`;
}

function clock(ms: number) {
  const t = Math.floor(Math.abs(ms) / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`;
}

const hoursLabel = (h: number) => arCount(h, 'ساعة', 'ساعتان', 'ساعات', 'ساعة');
const minutesLabel = (m: number) => (m < 60 ? arCount(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة') : m % 60 === 0 ? hoursLabel(m / 60) : `${hoursLabel(Math.floor(m / 60))} و${m % 60} د`);
const freeLabel = (n: number) => (n === 0 ? 'ممتلئ' : arCount(n, 'موقف واحد متاح', 'موقفان متاحان', 'مواقف متاحة', 'موقفاً متاحاً'));
const spotTitle = (sp: Spot) => lotById(sp.lotId ?? '')?.name ?? sp.place;
const mapsHref = ([lat, lng]: [number, number]) => `https://maps.google.com/?q=${lat},${lng}`;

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

const QUARTER = 15 * 60_000;
const OVER_CELLS = 8;

/** pay-and-display ticket; one ruler cell per booked quarter hour, the billing unit */
function Ticket({ lotName, bay, plate, since, booked, now }: { lotName: string; bay: string; plate: string; since: number; booked: number; now: number | null }) {
  const end = since + booked * 60_000;
  const elapsed = now === null ? 0 : Math.max(0, now - since);
  const left = end - (now ?? since);
  const over = now !== null && left <= 0;
  const cells = Math.ceil(booked / 15);
  const billed = now === null ? 0 : Math.min(cells, Math.max(1, Math.ceil(elapsed / QUARTER)));
  const extra = over ? Math.ceil(-left / QUARTER) : 0;
  return (
    <div className={`${x.ticket} ${over ? x.ticketOver : ''}`}>
      <dl className={x.stub}>
        <div><dt>الموقف</dt><dd>{lotName}</dd></div>
        <div><dt>الخانة</dt><dd>{bay}</dd></div>
        <div><dt>اللوحة</dt><dd>{plate}</dd></div>
      </dl>
      <p className={x.expiry}>{over ? 'انتهى' : 'ينتهي'} {timeLabel(minuteOfDay(end))}</p>
      {now === null ? (
        <p className={x.remain}>المدة: {minutesLabel(booked)}</p>
      ) : (
        <p className={x.remain} role="timer">
          {over ? 'وقت إضافي' : 'الوقت المتبقي'} <span className={x.num}>{clock(over ? -left : left)}</span>
        </p>
      )}
      <div className={x.ruler} aria-hidden="true">
        {Array.from({ length: cells }, (_, i) => (
          <i key={i} className={i < billed ? x.cellOn : x.cell} />
        ))}
        {Array.from({ length: Math.min(extra, OVER_CELLS) }, (_, i) => (
          <i key={`over${i}`} className={x.cellOver} />
        ))}
        {extra > OVER_CELLS && <b className={x.more}>+{extra - OVER_CELLS}</b>}
      </div>
      <p className={x.rulerKey}>
        كل خانة 15 دقيقة.{now !== null && ` المحسوب حتى الآن ${billed + extra} من ${cells}.`}
      </p>
    </div>
  );
}

/* ───────── app ───────── */
const NAV: { id: Page; label: string; icon: 'map' | 'clock' | 'car' | 'wallet' }[] = [
  { id: 'map', label: 'المواقف', icon: 'map' },
  { id: 'session', label: 'المؤقت', icon: 'clock' },
  { id: 'car', label: 'سيارتي', icon: 'car' },
  { id: 'wallet', label: 'الدفع', icon: 'wallet' },
];

type SheetState = { kind: 'receipt'; receipt: Receipt } | { kind: 'topup' } | { kind: 'method' } | null;
type NewSession = Omit<Session, 'since'>;
type Confirm = 'hold' | 'end' | 'spot' | { method: string } | { start: NewSession } | null;

export default function Saffa() {
  const { page, param, go, href } = useRoute<Page>('saffa', PAGES, PAGES[0]);
  const [hold, setHold] = usePersisted<Hold | null>('saffa:hold', null);
  const [session, setSession] = usePersisted<Session | null>('saffa:session2', null);
  const [history, setHistory] = usePersisted<Receipt[]>('saffa:history2', seedHistory);
  const [balance, setBalance] = usePersisted('saffa:balance2', 37.35);
  const [methods, setMethods] = usePersisted('saffa:methods2', SEED_METHODS);
  const [preferred, setPreferred] = usePersisted('saffa:preferred', 'wallet');
  const [plates, setPlates] = usePersisted('saffa:plates', SEED_PLATES);
  const [spot, setSpot] = usePersisted<Spot | null>('saffa:spot2', null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [toast, say] = useToast();
  const [now, setNow] = useState(() => Date.now());

  const ticking = session !== null || (hold !== null && hold.until > now);
  useEffect(() => {
    setNow(Date.now());
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);

  const holdLive = hold !== null && hold.until > now ? hold : null;
  const expired = hold !== null && hold.until <= now ? hold : null;
  const mineIn = (lotId: string) => (session?.lotId === lotId ? session.bay : holdLive?.lotId === lotId ? holdLive.bay : null);
  const lot = page === 'lot' ? lotById(param) : undefined;

  const titles: Record<Page, string> = { map: 'المواقف القريبة', lot: lot?.name ?? 'موقف غير موجود', session: 'المؤقت', car: 'سيارتي', wallet: 'الدفع' };
  useTitle(`${titles[page]} · صفّة`);

  // 1-4 switch sections, / jumps to the lot search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('[role="dialog"]')) return;
      const index = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (index >= 0 && !e.shiftKey) {
        e.preventDefault();
        go(NAV[index].id);
      } else if (e.key === '/' || e.code === 'Slash') {
        e.preventDefault();
        if (page !== 'map') go('map');
        setTimeout(() => document.getElementById('saffa-search')?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, page]);

  const reserve = (lotId: string, bay: number) => {
    setHold({ lotId, bay, until: Date.now() + HOLD_MIN * 60_000 });
    setNow(Date.now());
    say(`حُجز الموقف ${bayName(bay)} لمدة ${HOLD_MIN} د`);
  };

  const begin = (next: NewSession) => {
    const t = Date.now();
    setNow(t);
    setConfirm(null);
    setSession({ ...next, since: t });
    setSpot({ lotId: next.lotId, bay: next.bay, place: '', floor: '', note: '', at: t, coords: null });
    setPlates((list) => (list.includes(next.plate) ? list : [next.plate, ...list].slice(0, 4)));
    setHold(null);
    say('بدأت جلسة الوقوف');
  };
  const start = (next: NewSession) => {
    if (holdLive && holdLive.lotId !== next.lotId) setConfirm({ start: next });
    else begin(next);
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
    const receipt: Receipt = { id: nextReceiptId(history), date: todayIso(), lotId: l.id, bay: session.bay, plate: session.plate, start: minuteOfDay(session.since), minutes, total, payLabel: methodLabel(session.pay) };
    setHistory((h) => [receipt, ...h]);
    setSession(null);
    if (spot?.lotId === l.id) setSpot(null);
    go('wallet');
    setSheet({ kind: 'receipt', receipt });
  };

  const methodLabel = (id: string) => methods.find((m) => m.id === id)?.label ?? 'رصيد المحفظة';

  const copy = (text: string, done: string) => {
    const fail = () => say('تعذّر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => say(done), fail);
  };

  useStartBlank(() => {
    // hold, session and spot start empty, so whatever they hold is the visitor's own
    const seeded = new Set(seedHistory().map((rc) => rc.id));
    setHistory((list) => list.filter((rc) => !seeded.has(rc.id)));
    setPlates((list) => list.filter((p) => !SEED_PLATES.includes(p)));
    setMethods((list) => list.filter((m) => m.id !== 'card'));
    if (preferred === 'card') setPreferred('wallet');
    if (session?.pay === 'card') setSession({ ...session, pay: 'wallet' });
    setBalance(0);
    setSheet(null);
    setConfirm(null);
  });

  const sessionEnd = session ? session.since + session.booked * 60_000 : 0;
  const sessionLine = session ? `${sessionEnd <= now ? 'انتهى' : 'ينتهي'} ${timeLabel(minuteOfDay(sessionEnd))}` : '';
  const month = todayIso().slice(0, 7);
  const monthTotal = history.filter((rc) => rc.date.startsWith(month)).reduce((sum, rc) => sum + rc.total, 0);

  const overlay = (
    <>
      {sheet?.kind === 'receipt' && (
        <Sheet title={`إيصال ${sheet.receipt.id}`} onClose={() => setSheet(null)}>
          <dl className={x.facts}>
            <div><dt>الموقف</dt><dd>{lotById(sheet.receipt.lotId)?.name} · {bayName(sheet.receipt.bay)}</dd></div>
            <div><dt>اللوحة</dt><dd>{sheet.receipt.plate}</dd></div>
            <div><dt>التاريخ</dt><dd>{gDate(sheet.receipt.date)}</dd></div>
            <div><dt>الدخول</dt><dd>{inOut(sheet.receipt)[0]}</dd></div>
            <div><dt>الخروج</dt><dd>{inOut(sheet.receipt)[1]}</dd></div>
            <div><dt>المدة</dt><dd>{minutesLabel(sheet.receipt.minutes)}</dd></div>
            <div><dt>الدفع</dt><dd>{sheet.receipt.payLabel}</dd></div>
            <div><dt>قبل الضريبة</dt><dd>{money(netOf(sheet.receipt.total))}</dd></div>
            <div><dt>ضريبة 15%</dt><dd>{money(sheet.receipt.total - netOf(sheet.receipt.total))}</dd></div>
            <div><dt>الإجمالي</dt><dd>{money(sheet.receipt.total)}</dd></div>
          </dl>
          <button type="button" className={`${x.btn} ${x.tall} ${x.copyReceipt}`} onClick={() => copy(receiptText(sheet.receipt), 'نُسخ الإيصال')}>
            <Icon name="copy" size={18} /> انسخ الإيصال
          </button>
        </Sheet>
      )}
      {sheet?.kind === 'topup' && (
        <Sheet title="شحن المحفظة" onClose={() => setSheet(null)}>
          <p className={x.muted}>يُضاف المبلغ إلى الرصيد دون خصم من أي بطاقة.</p>
          <div className={x.amounts}>
            {[20, 50, 100, 200].map((a) => (
              <button key={a} type="button" className={x.btn} onClick={() => { setBalance((b) => Math.round((b + a) * 100) / 100); setSheet(null); say(`أضيف ${money(a)} إلى المحفظة`); }}>
                {money(a)}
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
        <Sheet title="إلغاء الحجز؟" onClose={() => setConfirm(null)}>
          <p>سيعود الموقف متاحاً لغيرك.</p>
          <div className={x.actions}>
            <button type="button" className={`${x.danger} ${x.tall}`} onClick={() => { setHold(null); setConfirm(null); say('أُلغي الحجز'); }}>إلغاء الحجز</button>
            <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => setConfirm(null)}>الإبقاء عليه</button>
          </div>
        </Sheet>
      )}
      {confirm === 'end' && session && (
        <Sheet title="إنهاء الجلسة؟" onClose={() => setConfirm(null)}>
          <p>يُحسب المبلغ بربع الساعة شاملاً الضريبة ويُخصم من {methodLabel(session.pay)}.</p>
          <div className={x.actions}>
            <button type="button" className={`${x.primary} ${x.tall}`} onClick={end}>أنهِ وادفع</button>
            <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => setConfirm(null)}>متابعة الوقوف</button>
          </div>
        </Sheet>
      )}
      {confirm === 'spot' && (
        <Sheet title="حذف مكان السيارة؟" onClose={() => setConfirm(null)}>
          <p>سيُحذف المكان وملاحظته.</p>
          <div className={x.actions}>
            <button type="button" className={`${x.danger} ${x.tall}`} onClick={() => { setSpot(null); setConfirm(null); say('حُذف مكان السيارة'); }}>حذف</button>
            <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Sheet>
      )}
      {confirm !== null && typeof confirm === 'object' && 'method' in confirm && (
        <Sheet title="حذف طريقة الدفع؟" onClose={() => setConfirm(null)}>
          <p>{methodLabel(confirm.method)}</p>
          <div className={x.actions}>
            <button
              type="button"
              className={`${x.danger} ${x.tall}`}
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
            <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Sheet>
      )}
      {confirm !== null && typeof confirm === 'object' && 'start' in confirm && holdLive && (
        <Sheet title="لديك حجز في موقف آخر" onClose={() => setConfirm(null)}>
          <p>بدء الجلسة يلغي حجزك في {lotById(holdLive.lotId)?.name}.</p>
          <div className={x.actions}>
            <button type="button" className={`${x.primary} ${x.tall}`} onClick={() => begin(confirm.start)}>ألغِ الحجز وابدأ</button>
            <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => setConfirm(null)}>تراجع</button>
          </div>
        </Sheet>
      )}
      <Toast toast={toast} />
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.side}>
          <p className={x.brandName}>صفّة</p>
          <nav aria-label="أقسام التطبيق">
            <ul>
              {NAV.map((n, i) => (
                <li key={n.id}>
                  <Link to={href(n.id)} go={() => go(n.id)} current={(page === 'lot' ? 'map' : page) === n.id} className={x.sideLink}>
                    <span>{n.label}</span>
                    <kbd>{i + 1}</kbd>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {session && (
            <Link to={href('session')} go={() => go('session')} className={x.sideSession}>
              <span>جلسة جارية</span>
              <b>{lotById(session.lotId)?.name}</b>
              <span>{sessionLine}</span>
            </Link>
          )}
          <p className={x.sideHint}>
            <kbd>/</kbd> للبحث عن موقف
          </p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'lot' ? 'map' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={NAV.map((n) => ({ ...n, count: n.id === 'session' && session ? 1 : 0 }))}
        />
      }
      overlay={overlay}
    >
      {page === 'map' && <MapPage session={session} sessionLine={sessionLine} expired={expired} onDismissExpired={() => setHold(null)} hold={holdLive} now={now} mineIn={mineIn} href={href} go={go} onCancelHold={() => setConfirm('hold')} />}

      {page === 'lot' &&
        (lot ? (
          <LotPage key={lot.id} lot={lot} hold={holdLive} session={session} href={href} go={go} onReserve={reserve} onCancelHold={() => setConfirm('hold')} />
        ) : (
          <div className={x.page}>
            <h1 className={x.title}>موقف غير موجود</h1>
            <div className={x.empty}>
              <p>رمز الموقف في الرابط غير صحيح.</p>
              <Link to={href('map')} go={() => go('map')} className={`${x.primary} ${x.tall}`}>العودة للخريطة</Link>
            </div>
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
          <StartPage expired={expired !== null} onRemovePlate={(p) => setPlates((list) => list.filter((it) => it !== p))} hold={holdLive} methods={methods} preferred={preferred} balance={balance} plates={plates} onStart={start} />
        ))}

      {page === 'car' && (
        <CarPage
          key={spot ? spot.at : 'none'}
          spot={spot}
          onSave={(next) => {
            setSpot(next);
            say('حُفظ مكان سيارتك');
          }}
          onDelete={() => setConfirm('spot')}
          onCopy={copy}
        />
      )}

      {page === 'wallet' && (
        <div className={x.page}>
          <h1 className={x.title}>الدفع</h1>
          <section className={x.balance}>
            <p>
              رصيد المحفظة <strong>{money(balance)}</strong>
            </p>
            <button type="button" className={`${x.primary} ${x.tall}`} onClick={() => setSheet({ kind: 'topup' })}>
              <Icon name="plus" size={18} /> اشحن الرصيد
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
            <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => setSheet({ kind: 'method' })}>أضف طريقة دفع</button>
          </section>
          <section>
            <div className={x.historyHead}>
              <h2 className={x.h2}>الجلسات السابقة</h2>
              {history.length > 0 && (
                <a className={x.export} href={csvHref(history)} download="saffa-receipts.csv">تصدير CSV</a>
              )}
            </div>
            {history.length > 0 && <p className={x.monthTotal}>هذا الشهر: {money(monthTotal)} شامل الضريبة</p>}
            {history.length === 0 ? (
              <div className={x.empty}>
                <p>لا توجد جلسات بعد. يظهر الإيصال هنا عند إنهاء أول وقوف.</p>
              </div>
            ) : (
              <ul className={x.list}>
                {history.map((r) => (
                  <li key={r.id}>
                    <button type="button" className={x.receipt} onClick={() => setSheet({ kind: 'receipt', receipt: r })}>
                      <span className={x.grow}>
                        <b>{lotById(r.lotId)?.name}</b>
                        <small>{gDate(r.date)}، {inOut(r)[0]}، {minutesLabel(r.minutes)}</small>
                      </span>
                      <span className={x.price}>{money(r.total)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {history.length > 0 && (
              <p className={x.listFoot}>
                <span>{arCount(history.length, 'جلسة واحدة', 'جلستان', 'جلسات', 'جلسة')}</span>
                <b>{money(history.reduce((sum, rc) => sum + rc.total, 0))}</b>
              </p>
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

function MapPage({ session, sessionLine, expired, onDismissExpired, hold, now, mineIn, href, go, onCancelHold }: Nav & { session: Session | null; sessionLine: string; expired: Hold | null; onDismissExpired: () => void; hold: Hold | null; now: number; mineIn: (lotId: string) => number | null; onCancelHold: () => void }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('near');
  const [shaded, setShaded] = useState(false);
  const free = (l: Lot) => freeOf(l, mineIn(l.id));
  const found = LOTS.filter((l) => (!shaded || l.shaded) && `${l.name} ${l.district} ${l.zone}`.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) =>
    sort === 'near' ? a.meters - b.meters : sort === 'cheap' ? a.rate - b.rate : free(b) - free(a),
  );

  return (
    <div className={`${x.page} ${x.wide}`}>
      <h1 className={x.title}>المواقف القريبة</h1>
      <label className={x.field}>
        <span>ابحث بالاسم أو الحي أو رمز المنطقة</span>
        <input id="saffa-search" type="search" className={`${x.input} ${x.tall}`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="مثال: العليا" />
      </label>
      <div className={x.filters}>
        <div className={`${x.seg}`} role="group" aria-label="ترتيب المواقف">
          {([['near', 'الأقرب'], ['cheap', 'الأرخص'], ['free', 'الأكثر شغوراً']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>
          ))}
        </div>
        <button type="button" className={x.toggle} aria-pressed={shaded} onClick={() => setShaded((v) => !v)}>
          <Icon name={shaded ? 'check' : 'sun'} size={16} /> مظلل فقط
        </button>
      </div>

      {expired && (
        <div className={x.expired} role="status">
          <p>انتهى الحجز: {lotById(expired.lotId)?.name} · {bayName(expired.bay)}</p>
          <button type="button" className={`${x.btn} ${x.tall}`} onClick={onDismissExpired}>إغلاق</button>
        </div>
      )}

      {session && (
        <Link to={href('session')} go={() => go('session')} className={x.strip}>
          <Icon name="clock" />
          <span className={x.grow}>
            <b>جلسة جارية: {lotById(session.lotId)?.name}</b>
            <small>{sessionLine}</small>
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      {hold && (
        <section className={x.hold}>
          <p>
            <b>حجزك: {lotById(hold.lotId)?.name} · {bayName(hold.bay)}</b>
            <span>ينتهي خلال <span className={x.num}>{clock(hold.until - now)}</span></span>
          </p>
          <div className={x.actions}>
            <Link to={href('session')} go={() => go('session')} className={`${x.primary} ${x.tall}`}>ابدأ الوقوف</Link>
            <button type="button" className={`${x.btn} ${x.tall}`} onClick={onCancelHold}>إلغاء الحجز</button>
          </div>
        </section>
      )}

      <div className={x.split}>
        <div>
          {found.length === 0 ? (
            <div className={x.empty}>
              <p>لا يوجد موقف يطابق البحث. جرّب اسم الحي أو أزل فلتر الظل.</p>
              <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => { setQuery(''); setShaded(false); }}>مسح البحث</button>
            </div>
          ) : (
            <>
              <div className={x.tableWrap}>
                <table className={x.table}>
                  <thead>
                    <tr>
                      <th scope="col">الموقف</th>
                      <th scope="col">المسافة</th>
                      <th scope="col">الساعة</th>
                      <th scope="col">المتاح</th>
                    </tr>
                  </thead>
                  <tbody>
                    {found.map((l) => {
                      const n = free(l);
                      return (
                        <tr key={l.id} onClick={(e) => !(e.target as HTMLElement).closest('a') && go('lot', l.id)}>
                          <td>
                            <Link to={href('lot', l.id)} go={() => go('lot', l.id)} className={x.lotLink}>
                              <b>{l.name}</b>
                              <small>{l.district}{l.shaded ? '، مظلل' : ''}</small>
                            </Link>
                          </td>
                          <td className={x.nowrap}>{l.meters} م</td>
                          <td className={x.price}>{money(l.rate)}</td>
                          <td className={`${x.count} ${n === 0 ? x.countFull : n <= 3 ? x.countLow : ''}`}>
                            {n === 0 ? 'ممتلئ' : <span className={x.num}>{n}/{BAYS}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className={x.muted}>السعر للساعة قبل ضريبة القيمة المضافة.</p>
            </>
          )}
        </div>
        <div className={x.map}>
          <CityMap />
          {LOTS.map((l) => {
            const n = free(l);
            return (
              <Link key={l.id} to={href('lot', l.id)} go={() => go('lot', l.id)} className={`${x.marker} ${n === 0 ? x.markerFull : ''}`} style={{ insetInlineStart: `${l.at[0]}%`, insetBlockStart: `${l.at[1]}%` }}>
                <span aria-hidden="true">P</span>
                <em>{n === 0 ? 'ممتلئ' : n}</em>
                <i className={x.hidden}>{l.name}، {freeLabel(n)}</i>
              </Link>
            );
          })}
        </div>
      </div>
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
        <div><dt>السعر للساعة قبل الضريبة</dt><dd>{money(lot.rate)}</dd></div>
        <div><dt>رمز المنطقة</dt><dd><span className={x.zone}>{lot.zone}</span></dd></div>
        {lot.level && <div><dt>المستوى</dt><dd>{lot.level}</dd></div>}
        <div><dt>أقصى مدة</dt><dd>{minutesLabel(lot.maxHours * 60)}</dd></div>
      </dl>

      <section>
        <h2 className={x.h2}>{free === 0 ? 'الموقف ممتلئ الآن' : <>المتاح الآن: <span className={x.num}>{free}</span> من <span className={x.num}>{BAYS}</span></>}</h2>
        <div className={x.plan}>
          {[0, 8].map((from) => (
            <div key={from} className={`${x.bays} ${from ? x.baysLower : ''}`}>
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
            <Link to={href('session')} go={() => go('session')} className={`${x.primary} ${x.tall}`}>فتح المؤقت</Link>
            {!session && <button type="button" className={`${x.btn} ${x.tall}`} onClick={onCancelHold}>إلغاء الحجز</button>}
          </div>
        </div>
      ) : free === 0 ? (
        <Link to={href('map')} go={() => go('map')} className={`${x.primary} ${x.tall}`}>اختر موقفاً آخر</Link>
      ) : (
        <button type="button" className={`${x.primary} ${x.cta}`} disabled={picked === null || pending} onClick={() => picked !== null && run(() => { onReserve(lot.id, picked); go('session'); })}>
          {pending ? 'جارٍ الحجز…' : picked === null ? 'اختر موقفاً من المخطط' : `احجز ${bayName(picked)} لمدة ${HOLD_MIN} د`}
        </button>
      )}
    </div>
  );
}

/* ───────── start a session ───────── */
function StartPage({ expired, onRemovePlate, hold, methods, preferred, balance, plates, onStart }: { expired: boolean; onRemovePlate: (plate: string) => void; hold: Hold | null; methods: Method[]; preferred: string; balance: number; plates: string[]; onStart: (s: NewSession) => void }) {
  const held = hold ? lotById(hold.lotId) : undefined;
  const [plate, setPlate] = useState(plates[0] ?? '');
  const [zone, setZone] = useState(held?.zone ?? '');
  const [booked, setBooked] = useState(60);
  const [pay, setPay] = useState(preferred);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const lot = LOTS.find((l) => l.zone === zone.trim().toUpperCase());
  const holding = lot && hold?.lotId === lot.id ? hold.bay : null;
  const bay = lot ? (holding ?? Array.from({ length: BAYS }, (_, i) => i).find((i) => !lot.taken.includes(i))) : undefined;
  const estimate = lot ? costOf(lot, booked) : 0;

  const errors = {
    plate: PLATE.test(normPlate(plate)) ? '' : 'اكتب ثلاثة أحرف ثم من رقم إلى أربعة، مثل: ح ب ر 4127',
    zone: !lot ? 'رمز المنطقة غير معروف. تجده على صفحة الموقف.' : bay === undefined ? 'هذا الموقف ممتلئ الآن.' : booked > lot.maxHours * 60 ? `أقصى مدة هنا ${minutesLabel(lot.maxHours * 60)}.` : '',
    pay: pay === 'wallet' && balance < estimate ? 'رصيد المحفظة لا يكفي لهذه المدة.' : '',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.plate || errors.zone || errors.pay || !lot || bay === undefined) return;
    run(() => onStart({ lotId: lot.id, bay, plate: normPlate(plate), booked, pay }));
  };

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <h1 className={x.title}>ابدأ الوقوف</h1>
      {expired && <p className={x.note} role="status">انتهى الحجز. اختر المنطقة وابدأ الوقوف، أو احجز من جديد.</p>}
      <Ticket lotName={lot?.name ?? 'لم تُختر المنطقة'} bay={bay === undefined ? '-' : bayName(bay)} plate={normPlate(plate) || '-'} since={now} booked={booked} now={null} />
      <div className={`${x.seg} ${x.segWide}`} role="group" aria-label="مدة الوقوف">
        {DURATIONS.map((d) => (
          <button key={d} type="button" aria-pressed={booked === d} onClick={() => setBooked(d)}>{minutesLabel(d)}</button>
        ))}
      </div>

      <label className={x.field}>
        <span>لوحة السيارة</span>
        <input className={`${x.input} ${x.tall}`} value={plate} onChange={(e) => setPlate(e.target.value)} aria-invalid={tried && !!errors.plate} />
        {tried && errors.plate && <em className={x.error}>{errors.plate}</em>}
      </label>
      <div className={x.chips}>
        {plates.map((p) => (
          <span key={p} className={x.plateChip}>
            <button type="button" className={x.toggle} aria-pressed={plate === p} onClick={() => setPlate(p)}>{p}</button>
            <button type="button" className={x.iconBtn} aria-label={`حذف اللوحة ${p}`} onClick={() => { onRemovePlate(p); if (plate === p) setPlate(''); }}>
              <Icon name="x" size={16} />
            </button>
          </span>
        ))}
      </div>

      <label className={x.field}>
        <span>رمز المنطقة</span>
        <select className={`${x.input} ${x.tall}`} value={zone} onChange={(e) => setZone(e.target.value)} aria-invalid={tried && !!errors.zone}>
          <option value="">اختر المنطقة</option>
          {LOTS.map((l) => (
            <option key={l.id} value={l.zone}>{l.zone} · {l.name}</option>
          ))}
        </select>
        {tried && errors.zone && <em className={x.error}>{errors.zone}</em>}
      </label>
      {lot && bay !== undefined && <p className={x.muted}>{holding !== null ? 'موقفك المحجوز' : 'أقرب موقف متاح'}: {bayName(bay)}{lot.level ? `، ${lot.level}` : ''}</p>}

      <label className={x.field}>
        <span>طريقة الدفع</span>
        <select className={`${x.input} ${x.tall}`} value={pay} onChange={(e) => setPay(e.target.value)}>
          {methods.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
        {tried && errors.pay && <em className={x.error}>{errors.pay}</em>}
      </label>

      <button type="submit" className={`${x.primary} ${x.cta}`} disabled={pending}>
        {pending ? 'جارٍ البدء…' : lot ? `ابدأ الوقوف، ${money(estimate)} شامل الضريبة` : 'ابدأ الوقوف'}
      </button>
    </form>
  );
}

/* ───────── running session ───────── */
function Running({ session, lot, now, methods, onChange, onExtended, onEnd }: { session: Session; lot: Lot; now: number; methods: Method[]; onChange: (s: Session) => void; onExtended: (minutes: number) => void; onEnd: () => void }) {
  const elapsed = elapsedOf(session, now);
  const over = elapsed >= session.booked * 60_000;

  return (
    <div className={x.page}>
      <h1 className={x.title}>{over ? 'انتهى وقتك المدفوع' : 'سيارتك واقفة'}</h1>
      <Ticket lotName={lot.name} bay={bayName(session.bay)} plate={session.plate} since={session.since} booked={session.booked} now={now} />
      <p className={x.hidden} role="status">{over ? 'انتهى الوقت المدفوع. مدّد الجلسة أو أنهها.' : ''}</p>

      <dl className={x.facts}>
        <div><dt>حتى الآن، شامل الضريبة</dt><dd>{money(costOf(lot, elapsed / 60_000))}</dd></div>
        <div><dt>عند {minutesLabel(session.booked)}</dt><dd>{money(costOf(lot, session.booked))}</dd></div>
      </dl>

      <section>
        <h2 className={x.h2}>مدّد الجلسة</h2>
        <div className={x.extend}>
          {[15, 30, 60].map((m) => {
            const tooLong = session.booked + m > lot.maxHours * 60;
            return (
              <button key={m} type="button" className={x.btn} disabled={tooLong} onClick={() => { onChange({ ...session, booked: session.booked + m }); onExtended(m); }}>
                <span className={x.num}>+{m}</span> دقيقة
              </button>
            );
          })}
        </div>
        {session.booked + 15 > lot.maxHours * 60 && <p className={x.muted}>وصلت إلى أقصى مدة في هذا الموقف.</p>}
      </section>

      <label className={x.field}>
        <span>طريقة الدفع</span>
        <select className={`${x.input} ${x.tall}`} value={session.pay} onChange={(e) => onChange({ ...session, pay: e.target.value })}>
          {methods.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
      </label>

      <button type="button" className={`${x.primary} ${x.cta}`} onClick={onEnd}>أنهِ وادفع</button>
    </div>
  );
}

/* ───────── find my car ───────── */
const OTHER = 'other';

function CarPage({ spot, onSave, onDelete, onCopy }: { spot: Spot | null; onSave: (s: Spot) => void; onDelete: () => void; onCopy: (text: string, done: string) => void }) {
  const [lotId, setLotId] = useState(spot ? (spot.lotId ?? OTHER) : '');
  const [bay, setBay] = useState(spot?.bay != null ? String(spot.bay) : '');
  const [place, setPlace] = useState(spot?.place ?? '');
  const [floor, setFloor] = useState(spot?.floor ?? '');
  const [note, setNote] = useState(spot?.note ?? '');
  const [tried, setTried] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const lot = spot ? lotById(spot.lotId ?? '') : undefined;
  const other = lotId === OTHER;
  const where = spot
    ? [spot.bay !== null ? `موقف ${bayName(spot.bay)}` : spot.floor, lot?.level, lot ? `حي ${lot.district}` : ''].filter(Boolean).join('، ')
    : '';
  const elapsed = spot ? Math.max(0, Math.floor((now - spot.at) / 60_000)) : 0;
  const walk = lot ? Math.max(1, Math.round(lot.meters / 75)) : 0;
  const share = spot
    ? [`سيارتي في: ${spotTitle(spot)}`, where, spot.note, `الوقت: ${timeLabel(minuteOfDay(spot.at))}`, spot.coords ? mapsHref(spot.coords) : ''].filter(Boolean).join('\n')
    : '';

  const draft = (coords: [number, number] | null, at: number): Spot => ({
    lotId: other || !lotId ? null : lotId,
    bay: other || !lotId || bay === '' ? null : Number(bay),
    place: other || !lotId ? place.trim() || 'موقعي الحالي' : '',
    floor: other || !lotId ? floor.trim() : '',
    note: note.trim(),
    at,
    coords,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!lotId || (other ? !place.trim() : bay === '')) return;
    // editing the same place keeps its saved time and location
    const same = spot !== null && (spot.lotId ?? OTHER) === lotId && (other ? spot.place === place.trim() : String(spot.bay) === bay);
    onSave(draft(same ? spot.coords : null, same ? spot.at : Date.now()));
  };

  const locate = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('المتصفح لا يدعم تحديد الموقع. اكتب المكان واحفظه.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onSave(draft([Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6))], Date.now()));
      },
      (err) => {
        setLocating(false);
        setGeoError(err.code === err.PERMISSION_DENIED ? 'لم يُسمح بالوصول إلى موقعك. اكتب المكان واحفظه.' : 'تعذّر تحديد موقعك. حاول مرة أخرى أو اكتب المكان.');
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <div className={x.page}>
      <h1 className={x.title}>أين سيارتي؟</h1>
      {spot ? (
        <>
          <section className={x.found}>
            {spot.bay !== null && <strong>{bayName(spot.bay)}</strong>}
            <p>
              <b>{spotTitle(spot)}</b>
              <span>{where}</span>
              {lot && <span>حوالي {arCount(walk, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')} مشياً ({lot.meters} م)</span>}
            </p>
          </section>
          <p className={x.savedAt}>
            حُفظ {timeLabel(minuteOfDay(spot.at))}
            {elapsed > 0 && `، منذ ${minutesLabel(elapsed)}`}
          </p>
          {spot.note && <p className={x.note}>{spot.note}</p>}
          <div className={x.actions}>
            {spot.coords && (
              <a className={`${x.btn} ${x.tall} ${x.mapsLink}`} href={mapsHref(spot.coords)} target="_blank" rel="noreferrer">افتح في الخرائط</a>
            )}
            <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => onCopy(share, 'نُسخ مكان السيارة')}>
              <Icon name="copy" size={18} /> انسخ للواتساب
            </button>
          </div>
          {lot && (
            <div className={x.map} role="img" aria-label={`مسار المشي من موقعك إلى ${lot.name}`}>
              <CityMap walk={lot} />
              <span className={`${x.marker} ${x.markerStatic}`} style={{ insetInlineStart: `${lot.at[0]}%`, insetBlockStart: `${lot.at[1]}%` }}>
                <Icon name="car" size={20} />
              </span>
            </div>
          )}
        </>
      ) : (
        <div className={x.empty}>
          <p>لا يوجد مكان محفوظ. يُحفظ تلقائياً عند بدء جلسة، ويمكنك حفظه من النموذج أدناه.</p>
        </div>
      )}

      <form className={x.form} onSubmit={submit} noValidate>
        <h2 className={x.h2}>{spot ? 'عدّل المكان' : 'احفظ المكان'}</h2>
        <button type="button" className={`${x.btn} ${x.locate}`} onClick={locate} disabled={locating}>
          <Icon name="pin" size={18} /> {locating ? 'جارٍ تحديد الموقع…' : 'احفظ موقعي الحالي'}
        </button>
        {geoError && <p className={x.error} role="alert">{geoError}</p>}
        <label className={x.field}>
          <span>الموقف</span>
          <select className={`${x.input} ${x.tall}`} value={lotId} onChange={(e) => setLotId(e.target.value)} aria-invalid={tried && !lotId}>
            <option value="">اختر الموقف</option>
            {LOTS.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
            <option value={OTHER}>مكان آخر</option>
          </select>
          {tried && !lotId && <em className={x.error}>اختر الموقف الذي تركت فيه سيارتك.</em>}
        </label>
        {other ? (
          <>
            <label className={x.field}>
              <span>اسم المكان</span>
              <input className={`${x.input} ${x.tall}`} value={place} maxLength={60} onChange={(e) => setPlace(e.target.value)} aria-invalid={tried && !place.trim()} placeholder="مثال: مواقف المستشفى" />
              {tried && !place.trim() && <em className={x.error}>اكتب اسم المكان.</em>}
            </label>
            <label className={x.field}>
              <span>الدور أو العمود</span>
              <input className={`${x.input} ${x.tall}`} value={floor} maxLength={40} onChange={(e) => setFloor(e.target.value)} placeholder="مثال: B2، عمود 14" />
            </label>
          </>
        ) : (
          <label className={x.field}>
            <span>رقم الموقف</span>
            <select className={`${x.input} ${x.tall}`} value={bay} onChange={(e) => setBay(e.target.value)} aria-invalid={tried && bay === ''}>
              <option value="">اختر الرقم</option>
              {Array.from({ length: BAYS }, (_, i) => (
                <option key={i} value={i}>{bayName(i)}</option>
              ))}
            </select>
            {tried && bay === '' && <em className={x.error}>اختر رقم الموقف.</em>}
          </label>
        )}
        <label className={x.field}>
          <span>ملاحظة</span>
          <textarea className={`${x.input} ${x.area}`} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="مثال: بجانب المصعد" />
        </label>
        <div className={x.actions}>
          <button type="submit" className={`${x.primary} ${x.tall}`}>احفظ المكان</button>
          {spot && <button type="button" className={`${x.danger} ${x.tall}`} onClick={onDelete}>احذف</button>}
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
  const digits = normPlate(last);
  const badLast = !/^\d{4}$/.test(digits);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (badName || badLast) return;
    run(() => onSave(`${name.trim()} •••• ${digits}`));
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <p className={x.muted}>يكفي اسم الطريقة وآخر 4 أرقام، ولا تكتب رقم البطاقة كاملاً.</p>
      <label className={x.field}>
        <span>اسم الطريقة</span>
        <input className={`${x.input} ${x.tall}`} value={name} onChange={(e) => setName(e.target.value)} placeholder="بطاقة العمل" />
        {tried && badName && <em className={x.error}>اكتب اسماً من حرفين على الأقل.</em>}
      </label>
      <label className={x.field}>
        <span>آخر 4 أرقام</span>
        <input className={`${x.input} ${x.tall}`} inputMode="numeric" maxLength={4} value={last} onChange={(e) => setLast(e.target.value)} />
        {tried && badLast && <em className={x.error}>أدخل أربعة أرقام.</em>}
      </label>
      <button type="submit" className={`${x.primary} ${x.cta}`} disabled={pending}>{pending ? 'جارٍ الإضافة…' : 'أضف'}</button>
    </form>
  );
}
