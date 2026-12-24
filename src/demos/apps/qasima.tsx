import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import x from './qasima.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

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
  cat: Cat;
  /** cashback percent */
  rate: number;
  /** cashback cap per purchase, in riyals */
  cap: number;
  about: string;
  /** days until the store confirms a purchase */
  review: number;
  /** order number prefix */
  prefix: string;
}

const STORES: Store[] = [
  { id: 'sidra', name: 'بن السدرة', cat: 'food', rate: 7.5, cap: 30, about: 'توصيل الرياض وجدة · لا استرداد على بطاقات الهدايا', review: 7, prefix: 'SD' },
  { id: 'khutwa', name: 'خطوة', cat: 'fashion', rate: 6, cap: 60, about: 'استبدال خلال 14 يوماً · لا استرداد على الطلب المرتجع', review: 21, prefix: 'KH' },
  { id: 'najdtech', name: 'تقنية نجد', cat: 'tech', rate: 2.5, cap: 90, about: 'شحن لكل مدن المملكة · لا استرداد على البطاقات الرقمية', review: 30, prefix: 'NJ' },
  { id: 'waha', name: 'ركن الواحة', cat: 'home', rate: 4.5, cap: 80, about: 'توصيل الرياض والدمام · لا استرداد على رسوم التوصيل', review: 21, prefix: 'WH' },
  { id: 'reem', name: 'عطور الريم', cat: 'beauty', rate: 9, cap: 75, about: 'شحن لكل مدن المملكة · لا استرداد على العينات', review: 14, prefix: 'RM' },
  { id: 'rahhal', name: 'رحّال', cat: 'travel', rate: 3.6, cap: 120, about: 'فنادق ورحلات داخلية · لا استرداد على الحجز الملغى', review: 45, prefix: 'RH' },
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
  /** set on codes the visitor added */
  own?: { store: string };
}

/** a code added by the visitor, stored with an absolute expiry date */
interface OwnCode {
  id: string;
  store: string;
  code: string;
  discount: string;
  expires: string;
  note: string;
}

const fromOwn = (o: OwnCode): Coupon => ({
  id: o.id,
  store: '',
  value: o.discount,
  unit: '',
  title: `خصم ${o.discount}`,
  terms: o.note,
  code: o.code,
  ends: daysBetween(todayIso(), o.expires),
  yes: 0,
  no: 0,
  own: { store: o.store },
});

const storeName = (c: Coupon) => c.own?.store ?? storeById.get(c.store)!.name;
const byExpiry = (a: Coupon, b: Coupon) => Number(a.ends < 0) - Number(b.ends < 0) || a.ends - b.ends;

const COUPONS: Coupon[] = [
  { id: 'c1', store: 'sidra', value: '25', unit: '%', title: 'على أول طلب قهوة', terms: 'للطلبات من 40 ر.س فأكثر، مرة لكل رقم جوال.', code: 'SDR25NEW', ends: 2, yes: 217, no: 23 },
  { id: 'c2', store: 'sidra', value: '15', unit: 'ر.س', title: 'على صندوق الحلا', terms: 'على صناديق 12 قطعة فقط.', code: 'HALA15', ends: 12, yes: 88, no: 31 },
  { id: 'c3', store: 'khutwa', value: '30', unit: '%', title: 'على أحذية الأطفال', terms: 'لا يشمل القطع المخفضة.', code: 'KH-KID30', ends: 1, yes: 156, no: 42 },
  { id: 'c4', store: 'khutwa', value: '50', unit: 'ر.س', title: 'عند الشراء من 300 ر.س', terms: '', code: 'STEP50', ends: 20, yes: 97, no: 12 },
  { id: 'c5', store: 'najdtech', value: '10', unit: '%', title: 'على السماعات والشواحن', terms: 'حد أقصى للخصم 80 ر.س.', code: 'NJD10AUD', ends: 9, yes: 308, no: 71 },
  { id: 'c6', store: 'waha', value: '20', unit: '%', title: 'على المفارش', terms: 'للطلبات من 200 ر.س فأكثر.', code: 'WAHA-LN20', ends: 3, yes: 64, no: 8 },
  { id: 'c7', store: 'waha', value: '35', unit: 'ر.س', title: 'على أدوات القهوة العربية', terms: 'للطلبات من 180 ر.س فأكثر.', code: 'DALLA35', ends: -1, yes: 120, no: 54 },
  { id: 'c8', store: 'reem', value: '18', unit: '%', title: 'على العود والدهن', terms: 'لا يجمع مع عروض المجموعات.', code: 'OUD18', ends: 6, yes: 175, no: 23 },
  { id: 'c9', store: 'reem', value: '40', unit: 'ر.س', title: 'على مجموعات الهدايا المغلّفة (عود ودهن ومبخرة) من 250 ر.س', terms: 'للمجموعات المغلّفة فقط.', code: 'RM40GIFT', ends: 0, yes: 4, no: 1 },
  { id: 'c10', store: 'rahhal', value: '12', unit: '%', title: 'على ليالي الفنادق', terms: 'لإقامة ليلتين فأكثر داخل المملكة.', code: 'RAHHAL12', ends: 15, yes: 0, no: 0 },
];

/* ───────── wallet ───────── */
interface Earn {
  id: string;
  store: string;
  ref: string;
  spent: number;
  cashback: number;
  date: string;
  status: 'pending' | 'confirmed' | 'rejected';
  reason?: string;
}

interface Payout {
  id: string;
  ref: string;
  amount: number;
  name: string;
  phone: string;
  date: string;
  status: 'review' | 'paid';
}

const STATUS_LABEL: Record<Earn['status'], string> = { pending: 'معلّق', confirmed: 'مؤكد', rejected: 'مرفوض' };

type Vote = 'yes' | 'no';

function seedEarns(): Earn[] {
  const t = todayIso();
  const row = (id: string, store: string, ref: string, spent: number, cashback: number, status: Earn['status'], ago: number, reason?: string): Earn => ({
    id,
    store,
    ref,
    spent,
    cashback,
    status,
    date: addDays(t, -ago),
    reason,
  });
  return [
    row('e1', 'sidra', 'SD-48213', 63.5, 4.76, 'pending', 2),
    row('e2', 'najdtech', 'NJ-229107', 1284.5, 32.11, 'pending', 9),
    row('e3', 'waha', 'WH-3318', 214.25, 9.64, 'rejected', 15, 'أُرجع الطلب'),
    row('e4', 'sidra', 'SD-46077', 46, 3.45, 'confirmed', 19),
    row('e5', 'reem', 'RM-10964', 389, 35.01, 'confirmed', 24),
    row('e6', 'khutwa', 'KH-771530', 437, 26.22, 'confirmed', 31),
    row('e7', 'rahhal', 'RH-55302', 4120, 120, 'confirmed', 47),
  ];
}

const seedPayouts = (): Payout[] => [
  { id: 'p1', ref: 'SW-284619', amount: 100, name: 'نورة القحطاني', phone: '0551234387', date: addDays(todayIso(), -28), status: 'paid' },
];

const money = (n: number) => sar(n, 2);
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

/** accepts Arabic-Indic and Persian digits and returns Latin ones */
const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

/** reads "1,284.50" or "١٬٢٨٤٫٥٠"; NaN when the text is not an amount */
function parseAmount(v: string) {
  const clean = latin(v).replace(/٫/g, '.').replace(/[,٬،\s]/g, '');
  return /^\d+(\.\d+)?$|^\.\d+$/.test(clean) ? Number(clean) : NaN;
}

const maskPhone = (p: string) => `05•••••${p.slice(-3)}`;

function whatsappText(c: Coupon) {
  const last = gDate(addDays(todayIso(), c.ends), { day: 'numeric', month: 'long', year: 'numeric' });
  return [storeName(c), c.title, `الرمز: ${c.code}`, c.terms, `آخر يوم: ${last}`].filter(Boolean).join('\n');
}

function downloadCsv(earns: Earn[]) {
  // leading quote stops spreadsheets from running typed text as a formula
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const rows = [
    ['التاريخ', 'المتجر', 'رقم الطلب', 'المبلغ', 'الاسترداد', 'الحالة'],
    ...earns.map((e) => [e.date, storeById.get(e.store)!.name, e.ref, e.spent.toFixed(2), e.cashback.toFixed(2), STATUS_LABEL[e.status]]),
  ];
  const blob = new Blob([`\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `qasima-cashback-${todayIso()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────── shared pieces ───────── */
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

interface TicketProps {
  coupon: Coupon;
  href: Href;
  go: Go;
  fav: boolean;
  copied: boolean;
  vote?: Vote;
  showStore?: boolean;
  onCopy: (c: Coupon) => void;
  onFav: (c: Coupon) => void;
  onVote: (c: Coupon, v: Vote) => void;
  onShare: (c: Coupon) => void;
  onDelete: (c: Coupon) => void;
}

function Ticket({ coupon, href, go, fav, copied, vote, showStore = true, onCopy, onFav, onVote, onShare, onDelete }: TicketProps) {
  const store = storeById.get(coupon.store);
  const days = coupon.ends;
  const dead = days < 0;
  const yes = coupon.yes + (vote === 'yes' ? 1 : 0);
  const total = yes + coupon.no + (vote === 'no' ? 1 : 0);
  const own = !!coupon.own;
  return (
    <article className={`${x.ticket} ${copied ? x.torn : ''} ${dead ? x.dead : ''}`}>
      <div className={x.stub}>
        <strong className={own ? x.ownValue : x.num}>{coupon.value}</strong>
        <span>{own ? 'رمزك' : coupon.unit === '%' ? 'بالمئة خصم' : 'ر.س خصم'}</span>
        {copied && !dead && <em>نُسخ</em>}
      </div>
      <div className={x.body}>
        <div className={x.ticketHead}>
          <div>
            {showStore && coupon.own && <span className={x.ownStore}>{coupon.own.store}</span>}
            {showStore && store && (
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
        {(coupon.terms || !own) && <p className={x.terms}>{coupon.terms || 'لم يذكر المتجر شروطاً'}</p>}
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
            {dead ? 'غير متاح' : copied ? 'نُسخ، انسخ مجدداً' : 'انسخ'}
          </span>
        </button>
        <div className={x.ticketLinks}>
          <button type="button" className={x.textBtn} onClick={() => onShare(coupon)}>
            انسخ للواتساب
          </button>
          {own && (
            <button type="button" className={x.textBtn} onClick={() => onDelete(coupon)}>
              احذف
            </button>
          )}
        </div>
        <div className={x.vote}>
          {!own && total === 0 && <span>لا تقييمات بعد</span>}
          {!own && total > 0 && (
            <span>
              نجح مع <b className={x.num}>{Math.round((yes / total) * 100)}%</b> من <b className={x.num}>{total}</b>
            </span>
          )}
          {!own && copied && !dead && (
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

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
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
function PurchaseForm({ store, onSave }: { store: Store; onSave: (spent: number, ref: string) => void }) {
  const [value, setValue] = useState('');
  const [ref, setRef] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const num = parseAmount(value);
  const preview = Number.isFinite(num) && num > 0 ? cashbackFor(store, num) : 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return setError('اكتب قيمة الطلب.');
    if (Number.isNaN(num)) return setError('اكتب المبلغ أرقاماً، مثل 214.25');
    if (num < 10) return setError(`أقل قيمة للطلب ${money(10)}.`);
    if (num > MAX_PURCHASE) return setError(`أعلى قيمة للطلب ${money(MAX_PURCHASE)}.`);
    setError('');
    run(() => onSave(round2(num), latin(ref).trim()));
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>رقم الطلب (اختياري)</span>
        <input className={x.input} dir="ltr" value={ref} maxLength={24} placeholder={`${store.prefix}-12345`} onChange={(e) => setRef(e.target.value)} />
      </label>
      <label className={x.field}>
        <span>قيمة الطلب (ر.س)</span>
        <input
          className={x.input}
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
        {error || `استرداد ${money(preview)} · ${store.rate}% حتى ${money(store.cap)} للطلب`}
      </p>
      <button type="submit" className={x.primary} disabled={pending}>
        {pending ? 'جارٍ التسجيل' : 'سجّل'}
      </button>
    </form>
  );
}

/* ───────── own code sheet ───────── */
function CodeForm({ onSave }: { onSave: (c: Omit<OwnCode, 'id'>) => void }) {
  const [f, setF] = useState({ store: '', code: '', discount: '', expires: '', note: '' });
  const [tried, setTried] = useState(false);
  const errors: Partial<Record<keyof typeof f, string>> = {
    store: f.store.trim() ? '' : 'اكتب اسم المتجر.',
    code: f.code.trim() ? '' : 'اكتب الرمز.',
    discount: f.discount.trim() ? '' : 'اكتب قيمة الخصم.',
    expires: !f.expires ? 'اختر آخر يوم.' : f.expires < todayIso() ? 'التاريخ فات.' : '',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    onSave({ store: f.store.trim(), code: f.code.trim(), discount: f.discount.trim(), expires: f.expires, note: f.note.trim() });
  };

  const field = (key: keyof typeof f, label: string, props: InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label className={x.field}>
        <span>{label}</span>
        <input className={x.input} {...props} value={f[key]} autoComplete="off" aria-invalid={tried && !!errors[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
      </label>
      {tried && errors[key] && (
        <p className={x.error} role="alert">
          {errors[key]}
        </p>
      )}
    </div>
  );

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      {field('store', 'المتجر', { maxLength: 40 })}
      {field('code', 'الرمز', { dir: 'ltr', maxLength: 24 })}
      {field('discount', 'الخصم', { placeholder: '20% أو 30 ر.س', maxLength: 12 })}
      {field('expires', 'آخر يوم', { type: 'date', min: todayIso() })}
      {field('note', 'ملاحظة (اختياري)', { maxLength: 120 })}
      <button type="submit" className={x.primary}>
        احفظ الرمز
      </button>
    </form>
  );
}

/* ───────── deals ───────── */
type TicketCommon = Omit<TicketProps, 'coupon' | 'fav' | 'copied' | 'vote' | 'showStore'> & {
  favs: string[];
  copiedIds: string[];
  votes: Record<string, Vote>;
};

function TicketList({ coupons, common, showStore }: { coupons: Coupon[]; common: TicketCommon; showStore?: boolean }) {
  const { favs, copiedIds, votes, ...rest } = common;
  return (
    <ul className={x.tickets}>
      {coupons.map((c) => (
        <li key={c.id}>
          <Ticket
            {...rest}
            coupon={c}
            fav={favs.includes(c.id)}
            copied={copiedIds.includes(c.id)}
            vote={votes[c.id]}
            showStore={showStore}
          />
        </li>
      ))}
    </ul>
  );
}

interface DealsProps {
  common: TicketCommon;
  balance: number;
  own: Coupon[];
  hideSamples: boolean;
  onAdd: () => void;
}

function Deals({ common, balance, own, hideSamples, onAdd }: DealsProps) {
  const { href, go } = common;
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [soonOnly, setSoonOnly] = useState(false);
  const q = query.trim().toLowerCase();

  const matching = [...own, ...(hideSamples ? [] : COUPONS)].filter((c) => {
    if (cat !== 'all' && storeById.get(c.store)?.cat !== cat) return false;
    return !q || `${storeName(c)} ${c.title} ${c.code}`.toLowerCase().includes(q);
  });
  const soon = matching.filter((c) => c.ends >= 0 && c.ends <= SOON_DAYS);
  const list = [...(soonOnly ? soon : matching)].sort(byExpiry);
  const soonCount = soon.length;
  const noCodes = hideSamples && !own.length;
  const reset = () => {
    setQuery('');
    setCat('all');
    setSoonOnly(false);
  };

  return (
    <>
      <header className={x.bar}>
        <h1>قسيمة</h1>
        <Link to={href('wallet')} go={() => go('wallet')} className={x.balance}>
          رصيدك <span className={x.money}>{money(balance)}</span>
        </Link>
      </header>
      <label className={x.search}>
        <Icon name="search" size={18} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن متجر أو عرض" aria-label="ابحث عن متجر أو عرض" />
      </label>

      <section aria-labelledby="qasima-offers">
        <div className={x.sectionHead}>
          <h2 id="qasima-offers" className={x.h2}>
            القسائم
          </h2>
          <button type="button" className={x.textBtn} onClick={onAdd}>
            + رمز
          </button>
        </div>
        <div className={x.chips} role="group" aria-label="التصنيف">
          {CATS.map((c) => (
            <button type="button" key={c.id} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        <button type="button" className={x.soon} aria-pressed={soonOnly} onClick={() => setSoonOnly((v) => !v)}>
          <span>توشك على الانتهاء</span>
          <span className={x.num}>{soonCount}</span>
        </button>
        {list.length ? (
          <TicketList coupons={list} common={common} />
        ) : noCodes ? (
          <Blank
            title="ما عندك رموز. أضف أول رمز"
            action={
              <button type="button" className={x.primary} onClick={onAdd}>
                أضف رمزاً
              </button>
            }
          />
        ) : (
          <Blank
            title="لا قسائم تطابق بحثك"
            hint="جرّب اسم متجر آخر أو أزل التصفية."
            action={
              <button type="button" className={x.button} onClick={reset}>
                مسح البحث والتصفية
              </button>
            }
          />
        )}
      </section>

      <section aria-labelledby="qasima-stores">
        <h2 id="qasima-stores" className={x.h2}>
          المتاجر
        </h2>
        <ul className={x.list}>
          {STORES.map((st) => (
            <li key={st.id}>
              <Link to={href('store', st.id)} go={() => go('store', st.id)} className={x.storeRow}>
                <strong>{st.name}</strong>
                <span>
                  استرداد <b className={x.num}>{st.rate}%</b>
                </span>
              </Link>
            </li>
          ))}
        </ul>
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
        <h1>{store.name}</h1>
        <p>{store.about}</p>
      </header>
      <div className={x.rate}>
        <p>
          استرداد <b className={x.num}>{store.rate}%</b> من قيمة الطلب
        </p>
        <p>
          حتى {money(store.cap)} للطلب، ويتأكد خلال {arCount(store.review, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}
        </p>
      </div>
      <button type="button" className={x.primary} onClick={onBuy}>
        سجّل عملية شراء
      </button>
      <h2 className={x.h2}>قسائم المتجر، {couponWord(liveCount(store.id))}</h2>
      <TicketList coupons={[...couponsOf(store.id)].sort(byExpiry)} common={common} showStore={false} />
    </>
  );
}

/* ───────── saved ───────── */
function Saved({ common, favStores, all }: { common: TicketCommon; favStores: string[]; all: Coupon[] }) {
  const { href, go, favs } = common;
  const coupons = favs.map((id) => all.find((c) => c.id === id)).filter((c): c is Coupon => !!c);
  const stores = STORES.filter((st) => favStores.includes(st.id));
  return (
    <>
      <header className={x.head}>
        <h1>المفضلة</h1>
      </header>
      {!coupons.length && !stores.length ? (
        <Blank
          title="المفضلة فارغة"
          hint="اضغط القلب على قسيمة أو متجر ليظهر هنا."
          action={
            <Link to={href('deals')} go={() => go('deals')} className={x.primary}>
              تصفّح العروض
            </Link>
          }
        />
      ) : (
        <>
          {stores.length > 0 && (
            <ul className={x.list}>
              {stores.map((st) => (
                <li key={st.id}>
                  <Link to={href('store', st.id)} go={() => go('store', st.id)} className={x.storeRow}>
                    <strong>{st.name}</strong>
                    <span>
                      استرداد <b className={x.num}>{st.rate}%</b>، {couponWord(liveCount(st.id))}
                    </span>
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
  onTransfer: (id: string) => void;
  onDelete: (e: Earn) => void;
}

function Wallet({ earns, payouts, balance, pendingSum, href, go, onConfirm, onCancel, onTransfer, onDelete }: WalletProps) {
  const [tab, setTab] = useState<'all' | Earn['status']>('all');
  const list = earns.filter((e) => tab === 'all' || e.status === tab);
  const left = Math.max(0, round2(MIN_WITHDRAW - balance));
  return (
    <>
      <header className={x.head}>
        <h1>المحفظة</h1>
      </header>
      <div className={x.sectionHead}>
        <h2 className={x.h2}>عمليات الاسترداد</h2>
        <button type="button" className={x.textBtn} disabled={!earns.length} onClick={() => downloadCsv(earns)}>
          تصدير CSV
        </button>
      </div>
      <div className={x.filter} role="group" aria-label="الحالة">
        {(['all', 'pending', 'confirmed', 'rejected'] as const).map((id) => (
          <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {id === 'all' ? 'الكل' : STATUS_LABEL[id]}
          </button>
        ))}
      </div>
      <div className={x.receipt}>
        {list.length ? (
          <ul>
            {list.map((e) => (
              <li key={e.id} className={x.line}>
                <div className={x.lineTop}>
                  <strong>{storeById.get(e.store)!.name}</strong>
                  <b className={x.figure} dir="ltr">
                    {e.cashback.toFixed(2)}
                  </b>
                </div>
                <div className={x.lineTop}>
                  <small>
                    {gDate(e.date)}، طلب بقيمة {money(e.spent)}
                  </small>
                  <em className={e.status === 'confirmed' ? x.ok : e.status === 'rejected' ? x.no : x.wait}>{STATUS_LABEL[e.status]}</em>
                </div>
                <small>
                  رقم الطلب <bdi dir="ltr">{e.ref}</bdi>
                  {e.reason && `، ${e.reason}`}
                </small>
                {e.status === 'pending' && (
                  <div className={x.rowBtns}>
                    <button type="button" className={x.textBtn} onClick={() => onConfirm(e.id)}>
                      تحديث الحالة
                    </button>
                    <button type="button" className={x.textBtn} onClick={() => onDelete(e)}>
                      احذف
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Blank
            title="لا طلبات هنا"
            hint={tab === 'confirmed' ? 'يظهر الطلب هنا بعد تأكيد المتجر.' : tab === 'rejected' ? 'تظهر هنا الطلبات التي رفضها المتجر مع السبب.' : 'سجّل عملية شراء من صفحة أي متجر.'}
          />
        )}
        <dl className={x.totals}>
          <div>
            <dt>معلّق</dt>
            <dd className={x.money}>{money(pendingSum)}</dd>
          </div>
          <div className={x.available}>
            <dt>متاح للسحب</dt>
            <dd className={x.money}>{money(balance)}</dd>
          </div>
        </dl>
        <p>{left > 0 ? `بقي ${money(left)} لبلوغ الحد الأدنى ${money(MIN_WITHDRAW)}.` : `رصيدك يكفي للسحب. الحد الأدنى ${money(MIN_WITHDRAW)}.`}</p>
      </div>
      <Link to={href('withdraw')} go={() => go('withdraw')} className={x.primary}>
        اسحب
      </Link>

      <h2 className={x.h2}>طلبات السحب</h2>
      {payouts.length ? (
        <ul className={x.list}>
          {payouts.map((p) => (
            <li key={p.id} className={x.payout}>
              <div className={x.lineTop}>
                <strong className={x.money}>{money(p.amount)}</strong>
                <em className={p.status === 'paid' ? x.ok : x.wait}>{p.status === 'paid' ? 'محوَّل' : 'قيد المراجعة'}</em>
              </div>
              <small>
                إلى {p.name}، <bdi dir="ltr">{maskPhone(p.phone)}</bdi>
              </small>
              <small>
                <bdi dir="ltr">{p.ref}</bdi>، {gDate(p.date)}
              </small>
              {p.status === 'review' && (
                <div className={x.rowBtns}>
                  <button type="button" className={x.textBtn} onClick={() => onTransfer(p.id)}>
                    تحديث الحالة
                  </button>
                  <button type="button" className={x.textBtn} onClick={() => onCancel(p)}>
                    ألغِ الطلب
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Blank title="لا طلبات سحب" hint="تظهر طلباتك هنا بعد إرسالها." />
      )}
    </>
  );
}

/* ───────── withdraw ───────── */
function Withdraw({ balance, href, go, onSubmit, pendingSum }: { balance: number; href: Href; go: Go; onSubmit: (p: Pick<Payout, 'amount' | 'name' | 'phone'>) => void; pendingSum: number }) {
  const [amount, setAmount] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const value = parseAmount(amount);
  const digits = latin(phone).replace(/\s/g, '');

  const errors = {
    amount: !amount.trim()
      ? 'اكتب المبلغ.'
      : Number.isNaN(value)
        ? 'اكتب المبلغ أرقاماً، مثل 60.00'
        : value < MIN_WITHDRAW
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
        <Blank
          title="الرصيد أقل من الحد الأدنى"
          hint={`ينقصك ${money(round2(MIN_WITHDRAW - balance))}.${pendingSum > 0 ? ` عندك ${money(pendingSum)} معلّق.` : ''}`}
          action={
            <Link to={href('wallet')} go={() => go('wallet')} className={x.primary}>
              العودة إلى المحفظة
            </Link>
          }
        />
      ) : (
        <form className={x.form} onSubmit={submit} noValidate>
          <div>
            <label className={x.field}>
              <span>المبلغ (ر.س)</span>
              <input className={x.input} inputMode="decimal" dir="ltr" value={amount} aria-invalid={tried && !!errors.amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
            {tried && errors.amount && (
              <p className={x.error} role="alert">
                {errors.amount}
              </p>
            )}
            <button type="button" className={x.textBtn} onClick={() => setAmount(balance.toFixed(2))}>
              اسحب كامل الرصيد
            </button>
          </div>
          <div>
            <label className={x.field}>
              <span>اسم المستلم</span>
              <input className={x.input} value={name} autoComplete="off" aria-invalid={tried && !!errors.name} onChange={(e) => setName(e.target.value)} />
            </label>
            {tried && errors.name && (
              <p className={x.error} role="alert">
                {errors.name}
              </p>
            )}
          </div>
          <div>
            <label className={x.field}>
              <span>جوال المحفظة المستلمة</span>
              <input className={x.input} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} autoComplete="off" aria-invalid={tried && !!errors.phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            {tried && errors.phone && (
              <p className={x.error} role="alert">
                {errors.phone}
              </p>
            )}
          </div>
          <button type="submit" className={x.primary} disabled={pending}>
            {pending ? 'جارٍ إرسال الطلب' : 'اسحب'}
          </button>
        </form>
      )}
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { deals: 'العروض', store: 'المتجر', saved: 'المفضلة', wallet: 'المحفظة', withdraw: 'طلب سحب' };

const TABS = [
  { id: 'deals', label: 'العروض', icon: 'tag' },
  { id: 'saved', label: 'المفضلة', icon: 'heart' },
  { id: 'wallet', label: 'المحفظة', icon: 'wallet' },
] as const;

export default function Qasima() {
  const { page, param, go, href } = useRoute<Page>('qasima', PAGES, 'deals');
  const [favs, setFavs] = usePersisted<string[]>('qasima:favs', ['c5']);
  const [favStores, setFavStores] = usePersisted<string[]>('qasima:stores', []);
  const [copied, setCopied] = usePersisted<Record<string, string>>('qasima:copied2', {});
  const [ownCodes, setOwnCodes] = usePersisted<OwnCode[]>('qasima:own', []);
  const [hideSamples, setHideSamples] = usePersisted<boolean>('qasima:hide-samples', false);
  const [adding, setAdding] = useState(false);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  const [votes, setVotes] = usePersisted<Record<string, Vote>>('qasima:votes', {});
  const [earns, setEarns] = usePersisted<Earn[]>('qasima:earns2', seedEarns);
  const [payouts, setPayouts] = usePersisted<Payout[]>('qasima:payouts2', seedPayouts);
  const [buying, setBuying] = useState(false);
  const [cancel, setCancel] = useState<Payout | null>(null);
  const [toast, showToast] = useToast();

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(timer);
  }, [undo]);

  const own = ownCodes.map(fromOwn);
  const allCoupons = [...own, ...COUPONS];
  // a ticket is torn only on the day it was copied
  const copiedIds = Object.keys(copied).filter((id) => copied[id] === todayIso());
  const store = storeById.get(param);
  useTitle(`${page === 'store' && store ? store.name : TITLES[page]} | ${APP}`);

  const confirmed = earns.reduce((a, e) => a + (e.status === 'confirmed' ? e.cashback : 0), 0);
  const balance = round2(confirmed - payouts.reduce((a, p) => a + p.amount, 0));
  const pendingSum = round2(earns.reduce((a, e) => a + (e.status === 'pending' ? e.cashback : 0), 0));

  const copy = (c: Coupon) => {
    setCopied((all) => ({ ...all, [c.id]: todayIso() }));
    const failed = () => showToast(`تعذّر النسخ التلقائي، انسخ الرمز ${c.code} يدوياً.`, 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(c.code).then(() => showToast(`نُسخ الرمز ${c.code}`), failed);
  };

  const share = (c: Coupon) => {
    const failed = () => showToast('تعذّر النسخ، انسخ الرمز يدوياً.', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(whatsappText(c)).then(() => showToast('نُسخ النص، الصقه في واتساب'), failed);
  };

  const removeOwn = (c: Coupon) => {
    const item = ownCodes.find((o) => o.id === c.id);
    if (!item) return;
    setOwnCodes((list) => list.filter((o) => o.id !== c.id));
    setUndo({ text: 'حُذف الرمز', restore: () => setOwnCodes((list) => [item, ...list]) });
  };

  const removeEarn = (e: Earn) => {
    setEarns((list) => list.filter((i) => i.id !== e.id));
    setUndo({ text: `حُذف الطلب ${e.ref}`, restore: () => setEarns((list) => [...list, e].sort((a, b) => b.date.localeCompare(a.date))) });
  };

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((i) => i !== id) : [...list, id]);

  // seeded ids are fixed (c1, e1, p1); anything the visitor adds gets a random id
  useStartBlank(() => {
    const listed = new Set(COUPONS.map((c) => c.id));
    const own = <T,>(map: Record<string, T>) => Object.fromEntries(Object.entries(map).filter(([id]) => !listed.has(id)));
    const kept = earns.filter((e) => !/^e\d$/.test(e.id));
    // a payout request stays only while the remaining confirmed cashback still covers it
    let left = kept.reduce((a, e) => a + (e.status === 'confirmed' ? e.cashback : 0), 0);
    setEarns(kept);
    setPayouts(payouts.filter((p) => {
      if (/^p\d$/.test(p.id) || p.amount > left) return false;
      left = round2(left - p.amount);
      return true;
    }));
    setHideSamples(true);
    setFavs((list) => list.filter((id) => !listed.has(id)));
    setCopied(own);
    setVotes(own);
    setUndo(null);
    setCancel(null);
  });

  const common: TicketCommon = {
    href,
    go,
    favs,
    copiedIds,
    votes,
    onCopy: copy,
    onShare: share,
    onDelete: removeOwn,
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

  const buy = (spent: number, ref: string) => {
    if (!store) return;
    const cashback = cashbackFor(store, spent);
    const orderRef = ref || `${store.prefix}-${Math.floor(10000 + Math.random() * 90000)}`;
    setEarns((list) => [{ id: uid(), store: store.id, ref: orderRef, spent, cashback, date: todayIso(), status: 'pending' }, ...list]);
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
      <Blank
        title="المتجر غير موجود"
        hint="ربما تغيّر الرابط."
        action={
          <Link to={href('deals')} go={() => go('deals')} className={x.primary}>
            كل المتاجر
          </Link>
        }
      />
    </>
  );

  const current: Page = page === 'store' ? 'deals' : page === 'withdraw' ? 'wallet' : page;
  const soonSaved = favs.filter((id) => {
    const c = allCoupons.find((i) => i.id === id);
    return c && c.ends >= 0 && c.ends <= SOON_DAYS;
  }).length;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}:${param}`}
      aside={
        <div className={x.aside}>
          <strong>رموز نسختها اليوم</strong>
          {copiedIds.length ? (
            <ul>
              {allCoupons
                .filter((c) => copiedIds.includes(c.id))
                .map((c) => (
                  <li key={c.id}>
                    <span>{storeName(c)}</span>
                    <b className={x.figure} dir="ltr">
                      {c.code}
                    </b>
                  </li>
                ))}
            </ul>
          ) : (
            <p>لم تنسخ رمزاً بعد</p>
          )}
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((tab) => (
            <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} current={current === tab.id} className={x.tab}>
              <Icon name={tab.icon} size={20} />
              <span>{tab.label}</span>
              {tab.id === 'saved' && soonSaved > 0 && <b className={x.num}>{soonSaved}</b>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {buying && page === 'store' && store && (
            <Sheet title={`شراء من ${store.name}`} onClose={() => setBuying(false)}>
              <PurchaseForm store={store} onSave={buy} />
            </Sheet>
          )}
          {adding && page === 'deals' && (
            <Sheet title="رمز جديد" onClose={() => setAdding(false)}>
              <CodeForm
                onSave={(c) => {
                  setOwnCodes((list) => [{ ...c, id: `own-${uid()}` }, ...list]);
                  setAdding(false);
                  showToast('حُفظ الرمز');
                }}
              />
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  undo.restore();
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            </div>
          )}
          {cancel && (
            <Dialog title="إلغاء طلب السحب؟" onClose={() => setCancel(null)}>
              <p className={x.hint}>سيعود مبلغ {money(cancel.amount)} إلى رصيدك المتاح.</p>
              <div className={x.dialogBtns}>
                <button type="button" className={x.button} onClick={() => setCancel(null)}>
                  أبقِ الطلب
                </button>
                <button
                  type="button"
                  className={x.danger}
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
        {page === 'deals' && (
          <Deals
            common={common}
            balance={balance}
            own={own}
            hideSamples={hideSamples}
            onAdd={() => setAdding(true)}
          />
        )}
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
        {page === 'saved' && <Saved common={common} favStores={favStores} all={allCoupons} />}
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
            onTransfer={(id) => {
              setPayouts((list) => list.map((p) => (p.id === id ? { ...p, status: 'paid' } : p)));
              showToast('حُوّل الطلب');
            }}
            onDelete={removeEarn}
          />
        )}
        {page === 'withdraw' && (
          <Withdraw
            pendingSum={pendingSum}
            balance={balance}
            href={href}
            go={go}
            onSubmit={(p) => {
              setPayouts((list) => [{ ...p, id: uid(), ref: `SW-${Math.floor(100000 + Math.random() * 900000)}`, date: todayIso(), status: 'review' }, ...list]);
              showToast('أُرسل طلب السحب');
              go('wallet');
            }}
          />
        )}
      </div>
    </PhoneStage>
  );
}
