import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import x from './qasima.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['deals', 'store', 'saved', 'wallet', 'withdraw'] as const;
type Page = (typeof PAGES)[number];

const MIN_WITHDRAW = 50;
const SOON_DAYS = 3;
const MAX_PURCHASE = 5000;
const APP = 'قسيمة';

/* ───────── catalog ───────── */
type Cat = 'fashion' | 'food' | 'tech' | 'travel' | 'home' | 'beauty';

const CATS: { id: Cat | 'all'; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'food', label: 'مطاعم ومقاهي' },
  { id: 'fashion', label: 'أزياء' },
  { id: 'tech', label: 'إلكترونيات' },
  { id: 'home', label: 'منزل' },
  { id: 'beauty', label: 'عطور وعناية' },
  { id: 'travel', label: 'سفر' },
];

interface Store {
  id: string;
  name: string;
  mark: string;
  color: string;
  cat: Cat;
  /** cashback percent */
  rate: number;
  /** cashback cap per purchase, in riyals */
  cap: number;
  about: string;
  reviewDays: number;
}

const STORES: Store[] = [
  { id: 'sidra', name: 'بن السدرة', mark: 'س', color: '#6d3b1f', cat: 'food', rate: 8, cap: 30, reviewDays: 7, about: 'قهوة مختصة وحلا يومي، استلام من الفرع أو توصيل داخل الرياض وجدة.' },
  { id: 'khutwa', name: 'خطوة', mark: 'خ', color: '#1f4e79', cat: 'fashion', rate: 6, cap: 60, reviewDays: 21, about: 'أحذية وحقائب للرجال والنساء والأطفال مع استبدال خلال أسبوعين.' },
  { id: 'najdtech', name: 'تقنية نجد', mark: 'ن', color: '#283044', cat: 'tech', rate: 3, cap: 90, reviewDays: 30, about: 'سماعات وشواحن وملحقات الأجهزة مع ضمان المتجر.' },
  { id: 'waha', name: 'ركن الواحة', mark: 'و', color: '#1d6b52', cat: 'home', rate: 5, cap: 80, reviewDays: 21, about: 'مفارش وأدوات مطبخ وقطع ديكور للبيت.' },
  { id: 'reem', name: 'عطور الريم', mark: 'ر', color: '#8c2f56', cat: 'beauty', rate: 10, cap: 75, reviewDays: 14, about: 'عود وعطور شرقية وزيوت بأحجام تجريبية.' },
  { id: 'rahhal', name: 'رحّال', mark: 'ح', color: '#0f6674', cat: 'travel', rate: 4, cap: 120, reviewDays: 45, about: 'حجوزات فنادق ورحلات داخلية بأسعار معلنة.' },
];

const storeById = new Map(STORES.map((st) => [st.id, st]));

interface Coupon {
  id: string;
  store: string;
  value: string;
  unit: string;
  title: string;
  terms: string;
  code: string;
  /** days from today */
  ends: number;
  yes: number;
  no: number;
}

const COUPONS: Coupon[] = [
  { id: 'c1', store: 'sidra', value: '25', unit: '%', title: 'على أول طلب قهوة', terms: 'للطلبات من 40 ر.س فأكثر، مرة لكل رقم جوال.', code: 'SIDRA25', ends: 2, yes: 214, no: 19 },
  { id: 'c2', store: 'sidra', value: '15', unit: 'ر.س', title: 'على صندوق الحلا', terms: 'على صناديق 12 قطعة فقط.', code: 'HALA15', ends: 12, yes: 88, no: 31 },
  { id: 'c3', store: 'khutwa', value: '30', unit: '%', title: 'على أحذية الأطفال', terms: 'لا يشمل القطع المخفضة مسبقاً.', code: 'KIDS30', ends: 1, yes: 156, no: 42 },
  { id: 'c4', store: 'khutwa', value: '50', unit: 'ر.س', title: 'عند الشراء من 300 ر.س', terms: 'يطبق على كامل السلة.', code: 'STEP50', ends: 20, yes: 97, no: 12 },
  { id: 'c5', store: 'najdtech', value: '10', unit: '%', title: 'على السماعات والشواحن', terms: 'حد أقصى للخصم 80 ر.س.', code: 'NAJD10', ends: 9, yes: 301, no: 66 },
  { id: 'c6', store: 'waha', value: '20', unit: '%', title: 'على المفارش', terms: 'للطلبات من 200 ر.س فأكثر.', code: 'BAYT20', ends: 3, yes: 64, no: 8 },
  { id: 'c7', store: 'waha', value: '35', unit: 'ر.س', title: 'على أدوات القهوة العربية', terms: 'للطلبات من 180 ر.س فأكثر.', code: 'DALLA35', ends: -1, yes: 120, no: 54 },
  { id: 'c8', store: 'reem', value: '18', unit: '%', title: 'على العود والدهن', terms: 'لا يجمع مع عروض المجموعات.', code: 'OUD18', ends: 6, yes: 175, no: 23 },
  { id: 'c9', store: 'reem', value: '40', unit: 'ر.س', title: 'على مجموعات الهدايا', terms: 'للمجموعات من 250 ر.س فأكثر.', code: 'HADIYA40', ends: 0, yes: 43, no: 27 },
  { id: 'c10', store: 'rahhal', value: '12', unit: '%', title: 'على ليالي الفنادق', terms: 'لإقامة ليلتين فأكثر داخل المملكة.', code: 'RAHHAL12', ends: 15, yes: 133, no: 40 },
];

const couponById = new Map(COUPONS.map((c) => [c.id, c]));

/* ───────── wallet ───────── */
interface Earn {
  id: string;
  store: string;
  spent: number;
  cashback: number;
  date: string;
  status: 'pending' | 'confirmed';
}

interface Payout {
  id: string;
  amount: number;
  name: string;
  phone: string;
  date: string;
}

type Vote = 'yes' | 'no';

function seedEarns(): Earn[] {
  const t = todayIso();
  return [
    { id: 'e1', store: 'reem', spent: 420, cashback: 42, date: addDays(t, -26), status: 'confirmed' },
    { id: 'e2', store: 'khutwa', spent: 440, cashback: 26.4, date: addDays(t, -31), status: 'confirmed' },
    { id: 'e3', store: 'sidra', spent: 96, cashback: 7.68, date: addDays(t, -3), status: 'pending' },
    { id: 'e4', store: 'najdtech', spent: 610, cashback: 18.3, date: addDays(t, -8), status: 'pending' },
  ];
}

const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const round2 = (n: number) => Math.round(n * 100) / 100;
const cashbackFor = (st: Store, spent: number) => round2(Math.min(st.cap, (spent * st.rate) / 100));
const couponsOf = (storeId: string) => COUPONS.filter((c) => c.store === storeId);
const liveCount = (storeId: string) => couponsOf(storeId).filter((c) => c.ends >= 0).length;

function endsLabel(days: number) {
  if (days < 0) return 'انتهى';
  if (days === 0) return 'ينتهي اليوم';
  return `ينتهي بعد ${arCount(days, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`;
}

const couponWord = (n: number) => (n === 0 ? 'لا قسائم حالياً' : arCount(n, 'قسيمة واحدة', 'قسيمتان', 'قسائم', 'قسيمة'));

/** accepts Arabic-Indic digits and returns Latin ones */
const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

/* ───────── shared pieces ───────── */
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

interface TicketProps {
  coupon: Coupon;
  href: Href;
  go: Go;
  fav: boolean;
  copied: boolean;
  tearing: boolean;
  vote?: Vote;
  showStore?: boolean;
  onCopy: (c: Coupon) => void;
  onFav: (c: Coupon) => void;
  onVote: (c: Coupon, v: Vote) => void;
}

function Ticket({ coupon, href, go, fav, copied, tearing, vote, showStore = true, onCopy, onFav, onVote }: TicketProps) {
  const store = storeById.get(coupon.store)!;
  const days = coupon.ends;
  const dead = days < 0;
  const yes = coupon.yes + (vote === 'yes' ? 1 : 0);
  const total = yes + coupon.no + (vote === 'no' ? 1 : 0);
  return (
    <article className={`${x.ticket} ${copied ? x.torn : ''} ${tearing ? x.tearing : ''} ${dead ? x.dead : ''}`}>
      <div className={x.stub}>
        <strong className={s.num}>{coupon.value}</strong>
        <span>{coupon.unit === '%' ? 'بالمئة خصم' : 'ر.س خصم'}</span>
      </div>
      <div className={x.body}>
        <div className={x.ticketHead}>
          <div>
            {showStore && (
              <Link to={href('store', store.id)} go={() => go('store', store.id)} className={x.storeLink}>
                {store.name}
              </Link>
            )}
            <h3>{coupon.title}</h3>
          </div>
          <button
            type="button"
            className={`${x.iconBtn} ${fav ? x.iconOn : ''}`}
            aria-pressed={fav}
            aria-label={`${fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}: ${coupon.title}`}
            onClick={() => onFav(coupon)}
          >
            <Icon name="heart" size={20} />
          </button>
        </div>
        <p className={x.terms}>{coupon.terms}</p>
        <p className={`${x.ends} ${days <= SOON_DAYS ? x.endsSoon : ''}`}>
          <Icon name="clock" size={14} />
          <span>
            {endsLabel(days)}
            {!dead && <span>، آخر يوم {gDate(addDays(todayIso(), days))}</span>}
          </span>
        </p>
        <button type="button" className={x.copyBtn} disabled={dead} onClick={() => onCopy(coupon)}>
          <span className={x.code} dir="ltr">
            {coupon.code}
          </span>
          <span className={x.copyLabel}>
            <Icon name={copied ? 'check' : 'copy'} size={16} />
            {dead ? 'غير متاح' : copied ? 'نُسخ، انسخ مجدداً' : 'انسخ الرمز'}
          </span>
        </button>
        <div className={x.vote}>
          <span>
            نجح مع <b className={s.num}>{Math.round((yes / total) * 100)}%</b> من <b className={s.num}>{total}</b>
          </span>
          {copied && !dead && (
            <div className={x.voteBtns} role="group" aria-label="هل نجح الرمز معك؟">
              <button type="button" aria-pressed={vote === 'yes'} onClick={() => onVote(coupon, 'yes')}>
                <Icon name="thumb" size={15} />
                نجح
              </button>
              <button type="button" aria-pressed={vote === 'no'} onClick={() => onVote(coupon, 'no')}>
                <Icon name="x" size={15} />
                لم ينجح
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function Mark({ store, size = 'md' }: { store: Store; size?: 'md' | 'lg' }) {
  return (
    <span className={`${x.mark} ${size === 'lg' ? x.markLg : ''}`} style={{ background: store.color }} aria-hidden="true">
      {store.mark}
    </span>
  );
}

function BackLink({ to, go, label }: { to: string; go: () => void; label: string }) {
  return (
    <Link to={to} go={go} className={x.back}>
      <Icon name="arrowR" size={18} />
      {label}
    </Link>
  );
}

/* ───────── purchase sheet ───────── */
function PurchaseForm({ store, onSave }: { store: Store; onSave: (spent: number) => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const num = Number(latin(value).trim());
  const preview = Number.isFinite(num) && num > 0 ? cashbackFor(store, num) : 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return setError('اكتب قيمة الشراء.');
    if (!Number.isFinite(num) || num < 10) return setError('أقل قيمة شراء هي 10 ر.س.');
    if (num > MAX_PURCHASE) return setError(`أعلى قيمة في التجربة ${money(MAX_PURCHASE)}.`);
    setError('');
    run(() => onSave(round2(num)));
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <p className={x.hint}>هذه تجربة محلية: لا يوجد متجر حقيقي ولا عملية دفع. سيضاف الاسترداد إلى محفظتك كمعلّق.</p>
      <label className={s.field}>
        <span>قيمة الشراء (ر.س)</span>
        <input
          className={s.input}
          inputMode="decimal"
          dir="ltr"
          value={value}
          aria-invalid={!!error}
          aria-describedby="qasima-spent-msg"
          onChange={(e) => {
            setValue(e.target.value);
            setError('');
          }}
        />
      </label>
      <p id="qasima-spent-msg" className={error ? x.error : x.hint} role={error ? 'alert' : undefined}>
        {error || `الاسترداد المتوقع ${money(preview)} (${store.rate}% وحده الأعلى ${money(store.cap)}).`}
      </p>
      <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>
        {pending ? 'جارٍ التسجيل' : 'سجّل الشراء'}
      </button>
    </form>
  );
}

/* ───────── deals ───────── */
type TicketCommon = Omit<TicketProps, 'coupon' | 'fav' | 'copied' | 'tearing' | 'vote' | 'showStore'> & {
  favs: string[];
  copiedIds: string[];
  tearingId: string;
  votes: Record<string, Vote>;
};

function TicketList({ coupons, common, showStore }: { coupons: Coupon[]; common: TicketCommon; showStore?: boolean }) {
  const { favs, copiedIds, tearingId, votes, ...rest } = common;
  return (
    <ul className={x.tickets}>
      {coupons.map((c) => (
        <li key={c.id}>
          <Ticket
            {...rest}
            coupon={c}
            fav={favs.includes(c.id)}
            copied={copiedIds.includes(c.id)}
            tearing={tearingId === c.id}
            vote={votes[c.id]}
            showStore={showStore}
          />
        </li>
      ))}
    </ul>
  );
}

function Deals({ common, balance }: { common: TicketCommon; balance: number }) {
  const { href, go } = common;
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [soonOnly, setSoonOnly] = useState(false);
  const q = query.trim().toLowerCase();

  const list = COUPONS.filter((c) => {
    const st = storeById.get(c.store)!;
    if (cat !== 'all' && st.cat !== cat) return false;
    if (soonOnly && (c.ends < 0 || c.ends > SOON_DAYS)) return false;
    return !q || `${st.name} ${c.title} ${c.code}`.toLowerCase().includes(q);
  }).sort((a, b) => Number(a.ends < 0) - Number(b.ends < 0) || a.ends - b.ends);

  const soonCount = COUPONS.filter((c) => c.ends >= 0 && c.ends <= SOON_DAYS).length;
  const reset = () => {
    setQuery('');
    setCat('all');
    setSoonOnly(false);
  };

  return (
    <>
      <header className={x.hero}>
        <div className={x.heroRow}>
          <h1>قسيمة</h1>
          <Link to={href('wallet')} go={() => go('wallet')} className={x.pill}>
            <Icon name="wallet" size={16} />
            <span className={x.money}>{money(balance)}</span>
          </Link>
        </div>
        <p>اقطع القسيمة، انسخ رمزها، واسترد جزءاً مما دفعت.</p>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن متجر أو عرض" aria-label="ابحث عن متجر أو عرض" />
        </label>
      </header>

      <section aria-labelledby="qasima-stores">
        <h2 id="qasima-stores" className={x.h2}>
          المتاجر
        </h2>
        <ul className={x.stores}>
          {STORES.map((st) => (
            <li key={st.id}>
              <Link to={href('store', st.id)} go={() => go('store', st.id)} className={x.storeCard}>
                <Mark store={st} />
                <strong>{st.name}</strong>
                <span>
                  استرداد <b className={s.num}>{st.rate}%</b>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="qasima-offers">
        <h2 id="qasima-offers" className={x.h2}>
          القسائم
        </h2>
        <div className={x.chips} role="group" aria-label="التصنيف">
          <button type="button" className={x.chipWarn} aria-pressed={soonOnly} onClick={() => setSoonOnly((v) => !v)}>
            <Icon name="clock" size={15} />
            <span>توشك على الانتهاء (<span className={s.num}>{soonCount}</span>)</span>
          </button>
          {CATS.map((c) => (
            <button type="button" key={c.id} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        {list.length ? (
          <TicketList coupons={list} common={common} />
        ) : (
          <Empty
            icon="search"
            title="لا قسائم تطابق بحثك"
            hint="جرّب اسم متجر آخر أو أزل التصفية."
            action={
              <button type="button" className={s.btn} onClick={reset}>
                مسح البحث والتصفية
              </button>
            }
          />
        )}
      </section>
    </>
  );
}

/* ───────── store ───────── */
function StorePage({
  store,
  common,
  favStore,
  onFavStore,
  onBuy,
}: {
  store: Store;
  common: TicketCommon;
  favStore: boolean;
  onFavStore: () => void;
  onBuy: () => void;
}) {
  const { href, go } = common;
  return (
    <>
      <div className={x.topBar}>
        <BackLink to={href('deals')} go={() => go('deals')} label="العروض" />
        <button type="button" className={`${x.iconBtn} ${favStore ? x.iconOn : ''}`} aria-pressed={favStore} aria-label="متجر مفضل" onClick={onFavStore}>
          <Icon name="heart" size={20} />
        </button>
      </div>
      <header className={x.storeHead}>
        <Mark store={store} size="lg" />
        <h1>{store.name}</h1>
        <p>{store.about}</p>
      </header>
      <div className={x.rate}>
        <strong className={s.num}>{store.rate}%</strong>
        <div>
          <b>استرداد نقدي على الشراء</b>
          <span>
            حتى {money(store.cap)} للعملية، ويتأكد خلال {arCount(store.reviewDays, 'يوم', 'يومين', 'أيام', 'يوماً')} تقريباً.
          </span>
        </div>
      </div>
      <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} onClick={onBuy}>
        <Icon name="bag" size={18} />
        محاكاة شراء من المتجر
      </button>
      <h2 className={x.h2}>قسائم المتجر، {couponWord(liveCount(store.id))}</h2>
      <TicketList coupons={couponsOf(store.id)} common={common} showStore={false} />
    </>
  );
}

/* ───────── saved ───────── */
function Saved({ common, favStores }: { common: TicketCommon; favStores: string[] }) {
  const { href, go, favs } = common;
  const coupons = favs.map((id) => couponById.get(id)).filter((c): c is Coupon => !!c);
  const stores = STORES.filter((st) => favStores.includes(st.id));
  return (
    <>
      <header className={x.head}>
        <h1>المفضلة</h1>
      </header>
      {!coupons.length && !stores.length ? (
        <Empty
          icon="heart"
          title="لم تحفظ شيئاً بعد"
          hint="اضغط القلب على قسيمة أو متجر ليظهر هنا."
          action={
            <Link to={href('deals')} go={() => go('deals')} className={`${s.btn} ${s.btnPrimary}`}>
              تصفّح العروض
            </Link>
          }
        />
      ) : (
        <>
          {stores.length > 0 && (
            <ul className={x.rows}>
              {stores.map((st) => (
                <li key={st.id}>
                  <Link to={href('store', st.id)} go={() => go('store', st.id)} className={x.row}>
                    <Mark store={st} />
                    <span>
                      <strong>{st.name}</strong>
                      <small>
                        استرداد {st.rate}%، {couponWord(liveCount(st.id))}
                      </small>
                    </span>
                    <Icon name="chevL" size={18} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {coupons.length > 0 && <TicketList coupons={coupons} common={common} />}
        </>
      )}
    </>
  );
}

/* ───────── wallet ───────── */
interface WalletProps {
  earns: Earn[];
  payouts: Payout[];
  balance: number;
  pendingSum: number;
  href: Href;
  go: Go;
  onConfirm: (id: string) => void;
  onCancel: (p: Payout) => void;
}

function Wallet({ earns, payouts, balance, pendingSum, href, go, onConfirm, onCancel }: WalletProps) {
  const [tab, setTab] = useState<'all' | Earn['status']>('all');
  const list = earns.filter((e) => tab === 'all' || e.status === tab);
  const left = Math.max(0, round2(MIN_WITHDRAW - balance));
  return (
    <>
      <header className={x.head}>
        <h1>محفظة الاسترداد</h1>
      </header>
      <div className={x.purse}>
        <span>متاح للسحب</span>
        <strong className={x.money}>{money(balance)}</strong>
        <div className={x.meter} role="progressbar" aria-label="التقدم نحو الحد الأدنى للسحب" aria-valuemin={0} aria-valuemax={MIN_WITHDRAW} aria-valuenow={Math.min(MIN_WITHDRAW, balance)}>
          <i style={{ transform: `scaleX(${Math.min(1, balance / MIN_WITHDRAW)})` }} />
        </div>
        <p>{left > 0 ? `بقي ${money(left)} لبلوغ الحد الأدنى ${money(MIN_WITHDRAW)}.` : `بلغت الحد الأدنى للسحب ${money(MIN_WITHDRAW)}.`}</p>
        <p>
          معلّق بانتظار تأكيد المتاجر: <b className={x.money}>{money(pendingSum)}</b>
        </p>
        <Link to={href('withdraw')} go={() => go('withdraw')} className={x.purseBtn}>
          طلب سحب
        </Link>
      </div>

      <h2 className={x.h2}>عمليات الاسترداد</h2>
      <div className={s.segmented} role="group" aria-label="الحالة">
        {(['all', 'pending', 'confirmed'] as const).map((id) => (
          <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {id === 'all' ? 'الكل' : id === 'pending' ? 'معلّق' : 'مؤكد'}
          </button>
        ))}
      </div>
      {list.length ? (
        <ul className={x.rows}>
          {list.map((e) => {
            const st = storeById.get(e.store)!;
            return (
              <li key={e.id} className={x.earn}>
                <Mark store={st} />
                <span>
                  <strong>{st.name}</strong>
                  <small>
                    شراء بقيمة {money(e.spent)} في {gDate(e.date)}
                  </small>
                </span>
                <span className={x.amount}>
                  <b className={x.money}>{money(e.cashback)}</b>
                  <em className={e.status === 'confirmed' ? x.ok : x.wait}>
                    <Icon name={e.status === 'confirmed' ? 'check' : 'clock'} size={13} />
                    {e.status === 'confirmed' ? 'مؤكد' : 'معلّق'}
                  </em>
                </span>
                {e.status === 'pending' && (
                  <button type="button" className={x.simulate} onClick={() => onConfirm(e.id)}>
                    محاكاة تأكيد المتجر
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty icon="receipt" title="لا عمليات في هذه الحالة" hint="سجّل شراءً من صفحة أي متجر ليظهر هنا." />
      )}

      <h2 className={x.h2}>طلبات السحب</h2>
      {payouts.length ? (
        <ul className={x.rows}>
          {payouts.map((p) => (
            <li key={p.id} className={x.earn}>
              <span className={x.payIcon} aria-hidden="true">
                <Icon name="send" size={20} />
              </span>
              <span>
                <strong className={x.money}>{money(p.amount)}</strong>
                <small>
                  إلى {p.name}، {gDate(p.date)}
                </small>
              </span>
              <span className={x.amount}>
                <em className={x.wait}>
                  <Icon name="clock" size={13} />
                  قيد المراجعة
                </em>
              </span>
              <button type="button" className={x.simulate} onClick={() => onCancel(p)}>
                إلغاء الطلب
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="send" title="لا طلبات سحب" hint="تظهر طلباتك هنا بعد إرسالها." />
      )}
    </>
  );
}

/* ───────── withdraw ───────── */
function Withdraw({ balance, href, go, onSubmit }: { balance: number; href: Href; go: Go; onSubmit: (p: Omit<Payout, 'id' | 'date'>) => void }) {
  const [amount, setAmount] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const value = Number(latin(amount).trim());
  const digits = latin(phone).replace(/\s/g, '');

  const errors = {
    amount: !amount.trim()
      ? 'اكتب المبلغ.'
      : !Number.isFinite(value) || value < MIN_WITHDRAW
        ? `الحد الأدنى للسحب ${money(MIN_WITHDRAW)}.`
        : value > balance
          ? `المبلغ أكبر من رصيدك المتاح ${money(balance)}.`
          : '',
    name: name.trim().length < 3 ? 'اكتب اسم المستلم كاملاً.' : '',
    phone: /^05\d{8}$/.test(digits) ? '' : 'رقم الجوال 10 خانات ويبدأ بـ 05.',
  };
  const low = balance < MIN_WITHDRAW;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.amount || errors.name || errors.phone) return;
    run(() => onSubmit({ amount: round2(value), name: name.trim(), phone: digits }), 900);
  };

  return (
    <>
      <div className={x.topBar}>
        <BackLink to={href('wallet')} go={() => go('wallet')} label="المحفظة" />
      </div>
      <header className={x.head}>
        <h1>طلب سحب</h1>
        <p>
          رصيدك المتاح <b className={x.money}>{money(balance)}</b>، والحد الأدنى {money(MIN_WITHDRAW)}.
        </p>
      </header>
      {low ? (
        <Empty
          icon="lock"
          title="الرصيد أقل من الحد الأدنى"
          hint={`تحتاج ${money(round2(MIN_WITHDRAW - balance))} إضافية. تأكيد العمليات المعلّقة يزيد رصيدك.`}
          action={
            <Link to={href('wallet')} go={() => go('wallet')} className={`${s.btn} ${s.btnPrimary}`}>
              العودة إلى المحفظة
            </Link>
          }
        />
      ) : (
        <form className={x.form} onSubmit={submit} noValidate>
          <label className={s.field}>
            <span>المبلغ (ر.س)</span>
            <input className={s.input} inputMode="decimal" dir="ltr" value={amount} aria-invalid={tried && !!errors.amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          {tried && errors.amount && (
            <p className={x.error} role="alert">
              {errors.amount}
            </p>
          )}
          <button type="button" className={x.simulate} onClick={() => setAmount(String(balance))}>
            اسحب كامل الرصيد
          </button>
          <label className={s.field}>
            <span>اسم المستلم</span>
            <input className={s.input} value={name} autoComplete="off" aria-invalid={tried && !!errors.name} onChange={(e) => setName(e.target.value)} />
          </label>
          {tried && errors.name && (
            <p className={x.error} role="alert">
              {errors.name}
            </p>
          )}
          <label className={s.field}>
            <span>جوال المحفظة المستلمة</span>
            <input className={s.input} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} autoComplete="off" aria-invalid={tried && !!errors.phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {tried && errors.phone && (
            <p className={x.error} role="alert">
              {errors.phone}
            </p>
          )}
          <p className={x.hint}>نموذج تجريبي: لا يُرسل أي مبلغ، وتبقى البيانات في متصفحك فقط.</p>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>
            {pending ? 'جارٍ إرسال الطلب' : 'أرسل طلب السحب'}
          </button>
        </form>
      )}
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { deals: 'العروض', store: 'المتجر', saved: 'المفضلة', wallet: 'المحفظة', withdraw: 'طلب سحب' };

export default function Qasima() {
  const { page, param, go, href } = useRoute<Page>('qasima', PAGES, 'deals');
  const [favs, setFavs] = usePersisted<string[]>('qasima:favs', ['c5']);
  const [favStores, setFavStores] = usePersisted<string[]>('qasima:stores', []);
  const [copiedIds, setCopied] = usePersisted<string[]>('qasima:copied', []);
  const [votes, setVotes] = usePersisted<Record<string, Vote>>('qasima:votes', {});
  const [earns, setEarns] = usePersisted<Earn[]>('qasima:earns', seedEarns);
  const [payouts, setPayouts] = usePersisted<Payout[]>('qasima:payouts', []);
  const [tearingId, setTearing] = useState('');
  const [buying, setBuying] = useState(false);
  const [cancel, setCancel] = useState<Payout | null>(null);
  const [toast, showToast] = useToast();
  const tearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (tearTimer.current) clearTimeout(tearTimer.current);
    },
    [],
  );

  const store = storeById.get(param);
  useTitle(`${page === 'store' && store ? store.name : TITLES[page]} — ${APP}`);

  const confirmed = earns.reduce((a, e) => a + (e.status === 'confirmed' ? e.cashback : 0), 0);
  const balance = round2(confirmed - payouts.reduce((a, p) => a + p.amount, 0));
  const pendingSum = round2(earns.reduce((a, e) => a + (e.status === 'pending' ? e.cashback : 0), 0));

  const copy = (c: Coupon) => {
    setCopied((list) => (list.includes(c.id) ? list : [...list, c.id]));
    setTearing(c.id);
    if (tearTimer.current) clearTimeout(tearTimer.current);
    tearTimer.current = setTimeout(() => setTearing(''), 500);
    const failed = () => showToast(`تعذّر النسخ التلقائي، انسخ الرمز ${c.code} يدوياً.`, 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(c.code).then(() => showToast(`نُسخ الرمز ${c.code}`), failed);
  };

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((i) => i !== id) : [...list, id]);

  const common: TicketCommon = {
    href,
    go,
    favs,
    copiedIds,
    tearingId,
    votes,
    onCopy: copy,
    onFav: (c) => {
      showToast(favs.includes(c.id) ? 'أزيلت من المفضلة' : 'حُفظت في المفضلة');
      setFavs((list) => toggle(list, c.id));
    },
    onVote: (c, v) => {
      setVotes((all) => {
        const next = { ...all };
        if (next[c.id] === v) delete next[c.id];
        else next[c.id] = v;
        return next;
      });
    },
  };

  const buy = (spent: number) => {
    if (!store) return;
    const cashback = cashbackFor(store, spent);
    setEarns((list) => [{ id: uid(), store: store.id, spent, cashback, date: todayIso(), status: 'pending' }, ...list]);
    setBuying(false);
    showToast(`أضيف ${money(cashback)} كاسترداد معلّق`);
    go('wallet');
  };

  const notFound = (
    <>
      <div className={x.topBar}>
        <BackLink to={href('deals')} go={() => go('deals')} label="العروض" />
      </div>
      <h1 className={x.srOnly}>المتجر غير موجود</h1>
      <Empty
        icon="alert"
        title="المتجر غير موجود"
        hint="ربما تغيّر الرابط."
        action={
          <Link to={href('deals')} go={() => go('deals')} className={`${s.btn} ${s.btnPrimary}`}>
            كل المتاجر
          </Link>
        }
      />
    </>
  );

  const current: Page = page === 'store' ? 'deals' : page === 'withdraw' ? 'wallet' : page;
  const soonSaved = favs.filter((id) => {
    const c = couponById.get(id);
    return c && c.ends >= 0 && c.ends <= SOON_DAYS;
  }).length;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}:${param}`}
      aside={
        <div className={x.aside}>
          <strong>قسيمة</strong>
          <p>قسائم خصم تُقطع بلمسة، ومحفظة استرداد تعرف المعلّق من المؤكد.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'deals', label: 'العروض', icon: 'tag' },
            { id: 'saved', label: 'المفضلة', icon: 'heart', count: soonSaved },
            { id: 'wallet', label: 'المحفظة', icon: 'wallet' },
          ]}
          current={current}
          href={href}
          go={go}
        />
      }
      overlay={
        <>
          {buying && page === 'store' && store && (
            <Sheet title={`شراء من ${store.name}`} onClose={() => setBuying(false)}>
              <PurchaseForm store={store} onSave={buy} />
            </Sheet>
          )}
          {cancel && (
            <Dialog title="إلغاء طلب السحب؟" onClose={() => setCancel(null)}>
              <p className={x.hint}>سيعود مبلغ {money(cancel.amount)} إلى رصيدك المتاح.</p>
              <div className={x.dialogBtns}>
                <button type="button" className={s.btn} onClick={() => setCancel(null)}>
                  أبقِ الطلب
                </button>
                <button
                  type="button"
                  className={`${s.btn} ${s.btnDanger}`}
                  onClick={() => {
                    setPayouts((list) => list.filter((p) => p.id !== cancel.id));
                    setCancel(null);
                    showToast('أُلغي الطلب وعاد المبلغ إلى رصيدك');
                  }}
                >
                  ألغِ الطلب
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <div className={x.page}>
        {page === 'deals' && <Deals common={common} balance={balance} />}
        {page === 'store' &&
          (store ? (
            <StorePage
              store={store}
              common={common}
              favStore={favStores.includes(store.id)}
              onFavStore={() => setFavStores((list) => toggle(list, store.id))}
              onBuy={() => setBuying(true)}
            />
          ) : (
            notFound
          ))}
        {page === 'saved' && <Saved common={common} favStores={favStores} />}
        {page === 'wallet' && (
          <Wallet
            earns={earns}
            payouts={payouts}
            balance={balance}
            pendingSum={pendingSum}
            href={href}
            go={go}
            onConfirm={(id) => {
              setEarns((list) => list.map((e) => (e.id === id ? { ...e, status: 'confirmed' } : e)));
              showToast('تأكدت العملية وأضيفت إلى رصيدك');
            }}
            onCancel={setCancel}
          />
        )}
        {page === 'withdraw' && (
          <Withdraw
            balance={balance}
            href={href}
            go={go}
            onSubmit={(p) => {
              setPayouts((list) => [{ ...p, id: uid(), date: todayIso() }, ...list]);
              showToast('أُرسل طلب السحب');
              go('wallet');
            }}
          />
        )}
      </div>
    </PhoneStage>
  );
}
