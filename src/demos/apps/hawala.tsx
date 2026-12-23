import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './hawala.module.css';
import { Empty, PhoneStage, Sheet, TabBar, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['send', 'review', 'track', 'people', 'alerts'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── demo data ───────── */
type CountryId = 'eg' | 'in' | 'pk' | 'ph' | 'jo' | 'bd';
type Method = 'bank' | 'cash' | 'wallet';
type Mode = 'send' | 'receive';

interface Country {
  name: string;
  currency: string;
  code: string;
  /** demo units of the local currency for one riyal */
  base: number;
  methods: Method[];
}

const COUNTRIES: Record<CountryId, Country> = {
  eg: { name: 'مصر', currency: 'جنيه مصري', code: 'EGP', base: 13.2, methods: ['bank', 'cash', 'wallet'] },
  in: { name: 'الهند', currency: 'روبية هندية', code: 'INR', base: 22.4, methods: ['bank', 'wallet'] },
  pk: { name: 'باكستان', currency: 'روبية باكستانية', code: 'PKR', base: 74.5, methods: ['bank', 'cash', 'wallet'] },
  ph: { name: 'الفلبين', currency: 'بيزو فلبيني', code: 'PHP', base: 15.3, methods: ['bank', 'cash', 'wallet'] },
  jo: { name: 'الأردن', currency: 'دينار أردني', code: 'JOD', base: 0.189, methods: ['bank', 'cash'] },
  bd: { name: 'بنغلاديش', currency: 'تاكا بنغلاديشية', code: 'BDT', base: 29.1, methods: ['bank', 'cash', 'wallet'] },
};
const COUNTRY_IDS = Object.keys(COUNTRIES) as CountryId[];

const METHODS: Record<Method, { label: string; icon: IconName; fee: number; eta: string; field: string; hint: string; pattern: RegExp; error: string }> = {
  bank: { label: 'حساب بنكي', icon: 'building', fee: 15, eta: 'خلال يوم عمل', field: 'رقم الحساب', hint: 'من 8 إلى 24 رقماً أو حرفاً لاتينياً', pattern: /^[A-Za-z0-9]{8,24}$/, error: 'اكتب رقم حساب من 8 إلى 24 خانة بلا رموز.' },
  cash: { label: 'استلام نقدي', icon: 'money', fee: 22, eta: 'خلال ساعة', field: 'مدينة الاستلام', hint: 'المدينة التي سيستلم منها', pattern: /^.{2,30}$/, error: 'اكتب اسم مدينة الاستلام.' },
  wallet: { label: 'محفظة جوال', icon: 'wallet', fee: 9, eta: 'خلال دقائق', field: 'رقم المحفظة', hint: 'رقم الجوال المرتبط بالمحفظة مع رمز الدولة', pattern: /^\+?\d{9,14}$/, error: 'اكتب رقم جوال من 9 إلى 14 رقماً.' },
};

const VAT = 0.15;
const MIN_SAR = 50;
const MAX_SAR = 20000;
/* deterministic rate movement, one step per «update» */
const DRIFT = [0, 0.004, 0.011, 0.007, -0.003, -0.008, 0.002, 0.016, 0.012, 0.005, -0.005, 0.009, 0.019, 0.001];

const RELATIONS = ['أسرة', 'صديق', 'موظف منزلي', 'عمل'];
const PURPOSES = ['مصروف الأسرة', 'تعليم', 'علاج', 'إيجار', 'هدية'];

interface Person {
  id: string;
  name: string;
  relation: string;
  country: CountryId;
  accounts: Partial<Record<Method, string>>;
}

interface Transfer {
  id: string;
  name: string;
  personId: string;
  country: CountryId;
  method: Method;
  detail: string;
  amount: number;
  fee: number;
  vat: number;
  rate: number;
  receive: number;
  date: string;
  purpose: string;
  stage: number;
  cancelled: boolean;
  paused: boolean;
}

interface Alert {
  id: string;
  country: CountryId;
  target: number;
}

interface Draft {
  country: CountryId;
  method: Method;
  mode: Mode;
  text: string;
}

type Ticks = Partial<Record<CountryId, number>>;

const SEED_PEOPLE: Person[] = [
  { id: 'p1', name: 'منى عبدالرحيم', relation: 'أسرة', country: 'eg', accounts: { bank: '100200300411', wallet: '+201000004512' } },
  { id: 'p2', name: 'راجيش كومار', relation: 'موظف منزلي', country: 'in', accounts: { bank: 'DM0045127790' } },
  { id: 'p3', name: 'سلمى حداد', relation: 'أسرة', country: 'jo', accounts: { cash: 'إربد' } },
  { id: 'p4', name: 'جوان ديلا كروز', relation: 'صديق', country: 'ph', accounts: { wallet: '+639170004421' } },
];

function seedTransfers(): Transfer[] {
  const t = todayIso();
  return [
    { id: 'HW-4821', name: 'منى عبدالرحيم', personId: 'p1', country: 'eg', method: 'bank', detail: '100200300411', amount: 1500, fee: 15, vat: 2.25, rate: 13.2, receive: 19800, date: t, purpose: 'مصروف الأسرة', stage: 1, cancelled: false, paused: false },
    { id: 'HW-4710', name: 'سلمى حداد', personId: 'p3', country: 'jo', method: 'cash', detail: 'إربد', amount: 800, fee: 22, vat: 3.3, rate: 0.189, receive: 151.2, date: addDays(t, -9), purpose: 'علاج', stage: 3, cancelled: false, paused: false },
    { id: 'HW-4533', name: 'راجيش كومار', personId: 'p2', country: 'in', method: 'bank', detail: 'DM0045127790', amount: 2200, fee: 15, vat: 2.25, rate: 22.31, receive: 49082, date: addDays(t, -31), purpose: 'تعليم', stage: 3, cancelled: false, paused: false },
  ];
}

const SEED_ALERTS: Alert[] = [{ id: 'a1', country: 'eg', target: 13.35 }];
const SEED_DRAFT: Draft = { country: 'eg', method: 'bank', mode: 'send', text: '1000' };

/* ───────── helpers ───────── */
const round2 = (n: number) => Math.round(n * 100) / 100;
const rateOf = (c: CountryId, ticks: Ticks) => COUNTRIES[c].base * (1 + DRIFT[(ticks[c] ?? 0) % DRIFT.length]);
const rateDigits = (c: CountryId) => (COUNTRIES[c].base < 1 ? 4 : 2);
const foreign = (n: number, c: CountryId) => `${fmt(n, Number.isInteger(round2(n)) ? 0 : 2)} ${COUNTRIES[c].currency}`;
const latinDigits = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace('٫', '.');

function quote(d: Draft, rate: number) {
  const value = Number(d.text) || 0;
  const amount = round2(d.mode === 'send' ? value : value / rate);
  const receive = round2(d.mode === 'send' ? value * rate : value);
  const fee = METHODS[d.method].fee;
  const vat = round2(fee * VAT);
  const error = !d.text
    ? 'اكتب المبلغ لنحسب لك التكلفة.'
    : amount < MIN_SAR
      ? `أقل حوالة ${sar(MIN_SAR)}.`
      : amount > MAX_SAR
        ? `أعلى حوالة في العملية الواحدة ${sar(MAX_SAR)}.`
        : '';
  return { amount, receive, fee, vat, total: round2(amount + fee + vat), error };
}

function stagesOf(method: Method) {
  return [
    'استلمنا طلبك',
    'قيد المراجعة',
    'أُرسلت إلى الشريك المستلم',
    method === 'cash' ? 'جاهزة للاستلام النقدي' : method === 'wallet' ? 'أُضيفت إلى المحفظة' : 'أُودعت في الحساب',
  ];
}

function statusOf(t: Transfer) {
  if (t.cancelled) return { label: 'ملغاة', icon: 'x' as IconName, cls: x.stBad };
  if (t.stage >= 3) return { label: 'اكتملت', icon: 'check' as IconName, cls: x.stOk };
  return { label: 'في الطريق', icon: 'clock' as IconName, cls: x.stWait };
}

/* ───────── shared pieces ───────── */
function Head({ title, sub, back }: { title: string; sub?: string; back?: { to: string; go: () => void } }) {
  return (
    <header className={x.head}>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          <Icon name="arrowR" />
          <span>رجوع</span>
        </Link>
      )}
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Ledger({ q, country, rate }: { q: { amount: number; fee: number; vat: number; total: number; receive: number }; country: CountryId; rate: number }) {
  return (
    <dl className={x.ledger}>
      <div><dt>المبلغ المحوّل</dt><dd className={s.num}>{sar(q.amount, 2)}</dd></div>
      <div><dt>رسوم الخدمة</dt><dd className={s.num}>{sar(q.fee, 2)}</dd></div>
      <div><dt>ضريبة القيمة المضافة 15% على الرسوم</dt><dd className={s.num}>{sar(q.vat, 2)}</dd></div>
      <div className={x.ledgerTotal}><dt>إجمالي ما تدفعه</dt><dd className={s.num}>{sar(q.total, 2)}</dd></div>
      <div>
        <dt>سعر الصرف التجريبي</dt>
        <dd>
          <span className={s.num}>{fmt(rate, rateDigits(country))}</span> {COUNTRIES[country].currency} للريال
        </dd>
      </div>
      <div className={x.ledgerGet}><dt>يصل المستفيد</dt><dd className={s.num}>{foreign(q.receive, country)}</dd></div>
    </dl>
  );
}

/* ───────── calculator ───────── */
function SendPage({ draft, setDraft, ticks, go, href }: { draft: Draft; setDraft: (d: Draft) => void; ticks: Ticks; go: Go; href: Href }) {
  const [touched, setTouched] = useState(false);
  const [flips, setFlips] = useState(0);
  const c = COUNTRIES[draft.country];
  const rate = rateOf(draft.country, ticks);
  const q = quote(draft, rate);
  const sending = draft.mode === 'send';
  const showError = q.error && (touched || draft.text !== '');
  const other = sending ? q.receive : q.amount;

  const flip = () => {
    const next = sending ? q.receive : q.amount;
    setDraft({ ...draft, mode: sending ? 'receive' : 'send', text: next ? String(next) : '' });
    setFlips((n) => n + 1);
  };

  const pickCountry = (id: CountryId) => {
    const methods = COUNTRIES[id].methods;
    setDraft({ ...draft, country: id, method: methods.includes(draft.method) ? draft.method : methods[0] });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!q.error) go('review');
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className={x.board}>
        <header className={x.brandRow}>
          <h1 className={x.brand}>حوالة</h1>
          <span className={x.demoChip}>أسعار تجريبية</span>
        </header>

        <div className={x.countries} role="group" aria-label="بلد المستفيد">
          {COUNTRY_IDS.map((id) => (
            <button key={id} type="button" className={x.country} aria-pressed={draft.country === id} onClick={() => pickCountry(id)}>
              {draft.country === id && <Icon name="check" size={14} />}
              {COUNTRIES[id].name}
            </button>
          ))}
        </div>

        <div className={x.pair} key={flips}>
          <div className={`${x.slip} ${x.slipTop} ${flips ? x.flipTop : ''}`}>
            <label htmlFor="hw-amount">{sending ? 'أنت ترسل' : 'المستفيد يستلم'}</label>
            <div className={x.slipRow}>
              <input
                id="hw-amount"
                className={x.amount}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                value={draft.text}
                aria-invalid={!!showError}
                aria-describedby="hw-amount-note"
                onChange={(e) => {
                  const v = latinDigits(e.target.value).replace(/,/g, '');
                  if (/^\d{0,10}(\.\d{0,2})?$/.test(v)) setDraft({ ...draft, text: v });
                }}
              />
              <span className={x.code}>
                <b>{sending ? 'SAR' : c.code}</b>
                <small>{sending ? 'ريال سعودي' : c.currency}</small>
              </span>
            </div>
          </div>

          <button type="button" className={x.flip} onClick={flip} aria-label={sending ? 'اقلب الحاسبة: أدخل المبلغ الذي يستلمه المستفيد' : 'اقلب الحاسبة: أدخل المبلغ الذي ترسله'}>
            <Icon name="swap" size={24} />
          </button>

          <div className={`${x.slip} ${x.slipBottom} ${flips ? x.flipBottom : ''}`}>
            <span className={x.slipLabel}>{sending ? 'المستفيد يستلم' : 'أنت ترسل'}</span>
            <div className={x.slipRow}>
              <output className={x.amount} htmlFor="hw-amount">
                {fmt(other, 2)}
              </output>
              <span className={x.code}>
                <b>{sending ? c.code : 'SAR'}</b>
                <small>{sending ? c.currency : 'ريال سعودي'}</small>
              </span>
            </div>
          </div>
        </div>

        <p id="hw-amount-note" className={showError ? x.boardError : x.rateLine} role={showError ? 'alert' : undefined}>
          {showError ? (
            <>
              <Icon name="alert" size={16} /> {q.error}
            </>
          ) : (
            <>
              <span className={s.num}>1</span> ريال = <span className={s.num}>{fmt(rate, rateDigits(draft.country))}</span> {c.currency}
              <Link to={href('alerts', draft.country)} go={() => go('alerts', draft.country)} className={x.rateLink}>
                <Icon name="bell" size={16} /> نبّهني
              </Link>
            </>
          )}
        </p>
      </div>

      <div className={x.body}>
        <h2 className={x.h2}>طريقة التسليم</h2>
        <div className={x.methods}>
          {c.methods.map((m) => (
            <button key={m} type="button" className={x.method} aria-pressed={draft.method === m} onClick={() => setDraft({ ...draft, method: m })}>
              <Icon name={METHODS[m].icon} size={22} />
              <strong>{METHODS[m].label}</strong>
              <small>{METHODS[m].eta}</small>
              <small>
                الرسوم <span className={s.num}>{METHODS[m].fee}</span> ر.س
              </small>
              {draft.method === m && (
                <span className={x.tick}><Icon name="check" size={12} /></span>
              )}
            </button>
          ))}
        </div>

        <h2 className={x.h2}>تفاصيل التكلفة</h2>
        <Ledger q={q} country={draft.country} rate={rate} />
        <p className={x.note}>هذه الأسعار والرسوم للعرض فقط، ولا تتم أي حوالة حقيقية.</p>
        <button type="submit" className={x.cta}>
          متابعة واختيار المستفيد
          <Icon name="arrowL" />
        </button>
      </div>
    </form>
  );
}

/* ───────── review and confirm ───────── */
function ReviewPage(props: {
  draft: Draft;
  ticks: Ticks;
  people: Person[];
  go: Go;
  href: Href;
  onAdd: () => void;
  onConfirm: (t: Transfer, person: Person) => void;
}) {
  const { draft, ticks, people, go, href, onAdd, onConfirm } = props;
  const [picked, setPicked] = useState('');
  const [detail, setDetail] = useState('');
  const [purpose, setPurpose] = useState('');
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const c = COUNTRIES[draft.country];
  const rate = rateOf(draft.country, ticks);
  const q = quote(draft, rate);
  const method = METHODS[draft.method];
  const list = people.filter((p) => p.country === draft.country);
  const person = list.find((p) => p.id === picked) ?? list[0];
  const saved = person?.accounts[draft.method];
  const value = saved ?? detail.trim();
  const back = { to: href('send'), go: () => go('send') };

  if (q.error) {
    return (
      <>
        <Head title="مراجعة الحوالة" back={back} />
        <Empty icon="money" title="المبلغ يحتاج إلى تعديل" hint={q.error} action={<Link to={back.to} go={back.go} className={x.cta}>عدّل المبلغ</Link>} />
      </>
    );
  }

  const errors = {
    person: person ? '' : `أضف مستفيداً في ${c.name} أولاً.`,
    detail: person && !saved && !method.pattern.test(value) ? method.error : '',
    purpose: purpose ? '' : 'اختر غرض الحوالة.',
    agree: agree ? '' : 'أكّد صحة البيانات قبل الإرسال.',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean) || !person) return;
    run(() => {
      const transfer: Transfer = {
        id: `HW-${uid().toUpperCase().slice(0, 5)}`,
        name: person.name,
        personId: person.id,
        country: draft.country,
        method: draft.method,
        detail: value,
        amount: q.amount,
        fee: q.fee,
        vat: q.vat,
        rate,
        receive: q.receive,
        date: todayIso(),
        purpose,
        stage: 0,
        cancelled: false,
        paused: false,
      };
      onConfirm(transfer, { ...person, accounts: { ...person.accounts, [draft.method]: value } });
    }, 900);
  };

  return (
    <form onSubmit={submit} noValidate>
      <Head title="مراجعة الحوالة" sub={`إلى ${c.name} عبر ${method.label}، ${method.eta}`} back={back} />
      <div className={x.body}>
        <fieldset className={x.set}>
          <legend>المستفيد</legend>
          {list.length === 0 ? (
            <Empty icon="users" title={`لا يوجد مستفيدون في ${c.name}`} hint="أضف مستفيداً لتكمل الحوالة." />
          ) : (
            list.map((p) => (
              <label key={p.id} className={x.choice}>
                <input type="radio" name="person" checked={person?.id === p.id} onChange={() => { setPicked(p.id); setDetail(''); }} />
                <span>
                  <strong>{p.name}</strong>
                  <small>{p.relation}</small>
                </span>
              </label>
            ))
          )}
          <button type="button" className={x.ghost} onClick={onAdd}><Icon name="plus" size={18} /> مستفيد جديد</button>
          {tried && errors.person && <p className={x.error} role="alert">{errors.person}</p>}
        </fieldset>

        {person && saved && (
          <div className={x.saved}>
            <Icon name={method.icon} />
            <span>
              <small>{method.field}</small>
              <strong dir="auto">{saved}</strong>
            </span>
          </div>
        )}
        {person && !saved && (
          <label className={s.field}>
            <span>{method.field}</span>
            <input className={s.input} dir="auto" value={detail} placeholder={method.hint} aria-invalid={tried && !!errors.detail} onChange={(e) => setDetail(latinDigits(e.target.value))} />
            {tried && errors.detail && <small className={x.error} role="alert">{errors.detail}</small>}
          </label>
        )}

        <label className={s.field}>
          <span>غرض الحوالة</span>
          <select className={s.input} value={purpose} aria-invalid={tried && !!errors.purpose} onChange={(e) => setPurpose(e.target.value)}>
            <option value="">اختر الغرض</option>
            {PURPOSES.map((p) => (<option key={p}>{p}</option>))}
          </select>
          {tried && errors.purpose && <small className={x.error} role="alert">{errors.purpose}</small>}
        </label>

        <Ledger q={q} country={draft.country} rate={rate} />

        <label className={x.check}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>راجعت الاسم وبيانات التسليم والمبلغ، وأعلم أن هذا نموذج تجريبي.</span>
        </label>
        {tried && errors.agree && <p className={x.error} role="alert">{errors.agree}</p>}

        <button type="submit" className={x.cta} disabled={pending}>{pending ? 'جارٍ إرسال الطلب…' : `أكّد وأرسل ${sar(q.total, 2)}`}</button>
      </div>
    </form>
  );
}

/* ───────── tracking ───────── */
function TrackList({ transfers, go, href }: { transfers: Transfer[]; go: Go; href: Href }) {
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all');
  const list = transfers.filter((t) => filter === 'all' || (filter === 'open') === (t.stage < 3 && !t.cancelled));
  return (
    <>
      <Head title="حوالاتي" sub="تابع كل حوالة من الطلب حتى الاستلام" />
      <div className={x.body}>
        <div className={s.segmented} role="group" aria-label="تصفية الحوالات">
          {([['all', 'الكل'], ['open', 'في الطريق'], ['done', 'منتهية']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        {list.length === 0 ? (
          <Empty icon="send" title="لا توجد حوالات هنا" hint="ابدأ حوالة جديدة من الحاسبة." action={<Link to={href('send')} go={() => go('send')} className={x.cta}>افتح الحاسبة</Link>} />
        ) : (
          <ul className={x.list}>
            {list.map((t) => {
              const st = statusOf(t);
              return (
                <li key={t.id}>
                  <Link to={href('track', t.id)} go={() => go('track', t.id)} className={x.row}>
                    <span className={x.rowMain}>
                      <strong>{t.name}</strong>
                      <small>
                        {COUNTRIES[t.country].name}، {gDate(t.date)}
                      </small>
                      <span className={`${x.status} ${st.cls}`}><Icon name={st.icon} size={14} /> {st.label}</span>
                    </span>
                    <span className={x.rowSide}>
                      <b className={s.num}>{sar(t.amount)}</b>
                      <small className={s.num}>{foreign(t.receive, t.country)}</small>
                    </span>
                    <Icon name="chevL" size={18} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function TrackDetail(props: { t: Transfer; go: Go; href: Href; onPatch: (p: Partial<Transfer>) => void; onCancel: () => void; onRepeat: () => void }) {
  const { t, go, href, onPatch, onCancel, onRepeat } = props;
  const live = !t.cancelled && t.stage < 3;
  const steps = stagesOf(t.method);
  const st = statusOf(t);

  useEffect(() => {
    if (!live || t.paused) return;
    const timer = setTimeout(() => onPatch({ stage: t.stage + 1 }), 5000);
    return () => clearTimeout(timer);
  }, [live, t.paused, t.stage, onPatch]);

  return (
    <>
      <Head title={`الحوالة ${t.id}`} sub={`${t.name}، ${COUNTRIES[t.country].name}`} back={{ to: href('track'), go: () => go('track') }} />
      <div className={x.body}>
        <div className={x.receipt}>
          <span className={`${x.status} ${st.cls}`}><Icon name={st.icon} size={14} /> {st.label}</span>
          <p className={`${x.big} ${s.num}`}>{foreign(t.receive, t.country)}</p>
          <p>
            دفعت <span className={s.num}>{sar(t.amount + t.fee + t.vat, 2)}</span> شاملاً الرسوم
          </p>
        </div>

        {t.cancelled ? (
          <p className={x.saved} role="status">
            <Icon name="refresh" /> أُلغيت الحوالة. في هذا النموذج يُعاد المبلغ كاملاً مع الرسوم.
          </p>
        ) : (
          <>
            <ol className={x.steps} aria-label="مراحل الحوالة">
              {steps.map((label, i) => {
                const done = i <= t.stage;
                const current = i === t.stage + 1;
                return (
                  <li key={label} className={done ? x.done : current ? x.current : undefined} aria-current={current ? 'step' : undefined}>
                    <span className={x.dot}>{done ? <Icon name="check" size={14} /> : <span className={s.num}>{i + 1}</span>}</span>
                    <span>
                      <strong>{label}</strong>
                      <small>{done ? 'تمت' : current ? 'جارٍ الآن' : 'بانتظار المرحلة السابقة'}</small>
                    </span>
                  </li>
                );
              })}
            </ol>
            {live && (
              <button type="button" className={x.ghost} onClick={() => onPatch({ paused: !t.paused })}>
                <Icon name={t.paused ? 'play' : 'pause'} size={18} /> {t.paused ? 'استئناف المحاكاة' : 'إيقاف المحاكاة مؤقتاً'}
              </button>
            )}
          </>
        )}

        {t.method === 'cash' && !t.cancelled && t.stage >= 3 && (
          <div className={x.pickup}>
            <small>رمز الاستلام التجريبي، أرسله للمستفيد</small>
            <strong className={s.num}>{t.id.replace('HW-', 'PK-')}</strong>
          </div>
        )}

        <dl className={x.ledger}>
          <div><dt>طريقة التسليم</dt><dd>{METHODS[t.method].label}</dd></div>
          <div><dt>{METHODS[t.method].field}</dt><dd dir="auto">{t.detail}</dd></div>
          <div><dt>الغرض</dt><dd>{t.purpose}</dd></div>
          <div><dt>سعر الصرف وقت الإرسال</dt><dd className={s.num}>{fmt(t.rate, rateDigits(t.country))}</dd></div>
          <div><dt>تاريخ الطلب</dt><dd>{gDate(t.date, { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
        </dl>

        <button type="button" className={x.cta} onClick={onRepeat}><Icon name="refresh" /> أرسل المبلغ نفسه مجدداً</button>
        {!t.cancelled && t.stage < 2 && (
          <button type="button" className={x.dangerLink} onClick={onCancel}>إلغاء الحوالة</button>
        )}
      </div>
    </>
  );
}

/* ───────── beneficiaries ───────── */
function PeoplePage({ people, onAdd, onSend, onDelete }: { people: Person[]; onAdd: () => void; onSend: (p: Person) => void; onDelete: (p: Person) => void }) {
  const [term, setTerm] = useState('');
  const list = people.filter((p) => `${p.name} ${COUNTRIES[p.country].name} ${p.relation}`.includes(term.trim()));
  return (
    <>
      <Head title="المستفيدون" sub="من ترسل إليهم، وكيف يستلمون" />
      <div className={x.body}>
        <label className={s.field}>
          <span>ابحث بالاسم أو البلد</span>
          <input className={s.input} type="search" value={term} onChange={(e) => setTerm(e.target.value)} />
        </label>
        <button type="button" className={x.ghost} onClick={onAdd}><Icon name="plus" size={18} /> مستفيد جديد</button>
        {people.length === 0 ? (
          <Empty icon="users" title="لم تضف أحداً بعد" hint="أضف مستفيداً لترسل إليه بسرعة." />
        ) : list.length === 0 ? (
          <Empty icon="search" title="لا نتائج لهذا البحث" action={<button type="button" className={x.ghost} onClick={() => setTerm('')}>مسح البحث</button>} />
        ) : (
          <ul className={x.list}>
            {list.map((p) => (
              <li key={p.id} className={x.person}>
                <span className={x.stamp} aria-hidden="true">{COUNTRIES[p.country].code}</span>
                <span className={x.rowMain}>
                  <strong>{p.name}</strong>
                  <small>
                    {p.relation}، {COUNTRIES[p.country].name}
                  </small>
                  <small>{(Object.keys(p.accounts) as Method[]).map((m) => METHODS[m].label).join(' و')}</small>
                </span>
                <span className={x.personActions}>
                  <button type="button" className={x.iconBtn} onClick={() => onSend(p)} aria-label={`أرسل إلى ${p.name}`}><Icon name="send" size={20} /></button>
                  <button type="button" className={x.iconBtn} onClick={() => onDelete(p)} aria-label={`احذف ${p.name}`}><Icon name="trash" size={20} /></button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function PersonForm({ country, onSave }: { country: CountryId; onSave: (p: Person) => void }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState(RELATIONS[0]);
  const [land, setLand] = useState<CountryId>(country);
  const [method, setMethod] = useState<Method>(COUNTRIES[country].methods[0]);
  const [detail, setDetail] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameError = name.trim().split(/\s+/).length < 2 ? 'اكتب الاسم الأول واسم العائلة كما في الهوية.' : '';
  const detailError = METHODS[method].pattern.test(detail.trim()) ? '' : METHODS[method].error;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || detailError) return;
    run(() => onSave({ id: uid(), name: name.trim(), relation, country: land, accounts: { [method]: detail.trim() } }), 500);
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>الاسم الكامل</span>
        <input className={s.input} value={name} aria-invalid={tried && !!nameError} onChange={(e) => setName(e.target.value)} />
        {tried && nameError && <small className={x.error} role="alert">{nameError}</small>}
      </label>
      <label className={s.field}>
        <span>صلة القرابة</span>
        <select className={s.input} value={relation} onChange={(e) => setRelation(e.target.value)}>
          {RELATIONS.map((r) => (<option key={r}>{r}</option>))}
        </select>
      </label>
      <label className={s.field}>
        <span>البلد</span>
        <select
          className={s.input}
          value={land}
          onChange={(e) => {
            const id = e.target.value as CountryId;
            setLand(id);
            if (!COUNTRIES[id].methods.includes(method)) setMethod(COUNTRIES[id].methods[0]);
          }}
        >
          {COUNTRY_IDS.map((id) => (<option key={id} value={id}>{COUNTRIES[id].name}</option>))}
        </select>
      </label>
      <label className={s.field}>
        <span>طريقة الاستلام</span>
        <select className={s.input} value={method} onChange={(e) => { setMethod(e.target.value as Method); setDetail(''); }}>
          {COUNTRIES[land].methods.map((m) => (<option key={m} value={m}>{METHODS[m].label}</option>))}
        </select>
      </label>
      <label className={s.field}>
        <span>{METHODS[method].field}</span>
        <input className={s.input} dir="auto" value={detail} placeholder={METHODS[method].hint} aria-invalid={tried && !!detailError} onChange={(e) => setDetail(latinDigits(e.target.value))} />
        {tried && detailError && <small className={x.error} role="alert">{detailError}</small>}
      </label>
      <button type="submit" className={x.cta} disabled={pending}>{pending ? 'جارٍ الحفظ…' : 'احفظ المستفيد'}</button>
    </form>
  );
}

/* ───────── rate alerts ───────── */
function Chart({ country, tick, target }: { country: CountryId; tick: number; target?: number }) {
  const points = Array.from({ length: DRIFT.length }, (_, i) => rateOf(country, { [country]: tick + i + 1 }));
  const all = target ? [...points, target] : points;
  const min = Math.min(...all);
  const span = Math.max(...all) - min || 1;
  const y = (v: number) => 90 - ((v - min) / span) * 76;
  const xy = points.map((v, i) => `${(i / (points.length - 1)) * 300},${y(v)}`).join(' ');
  return (
    <svg
      className={x.chart}
      viewBox="-4 0 308 100"
      role="img"
      aria-label={`حركة السعر التجريبي لآخر ${DRIFT.length} تحديثاً، وآخر قيمة ${fmt(points[points.length - 1], rateDigits(country))}`}
    >
      <polyline points={xy} className={x.line} />
      {target ? <line x1="0" x2="300" y1={y(target)} y2={y(target)} className={x.targetLine} /> : null}
      <circle cx="300" cy={y(points[points.length - 1])} r="4" className={x.pointDot} />
    </svg>
  );
}

function AlertsPage(props: {
  initial: CountryId;
  alerts: Alert[];
  ticks: Ticks;
  onTick: (c: CountryId) => void;
  onAdd: (a: Alert) => void;
  onRemove: (a: Alert) => void;
}) {
  const { initial, alerts, ticks, onTick, onAdd, onRemove } = props;
  const [country, setCountry] = useState<CountryId>(initial);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const c = COUNTRIES[country];
  const rate = rateOf(country, ticks);
  const digits = rateDigits(country);
  const target = Number(text) || undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!target) return setError('اكتب السعر الذي تنتظره.');
    if (target <= rate) return setError('السعر الحالي بلغ هذه القيمة. اكتب قيمة أعلى منه.');
    if (target > c.base * 1.25) return setError('القيمة بعيدة جداً عن السعر الحالي.');
    onAdd({ id: uid(), country, target });
    setText('');
    setError('');
  };

  return (
    <>
      <Head title="تنبيه السعر" sub="نعلمك داخل التطبيق حين يبلغ السعر ما تريد" />
      <div className={x.body}>
        <label className={s.field}>
          <span>العملة</span>
          <select className={s.input} value={country} onChange={(e) => { setCountry(e.target.value as CountryId); setText(''); setError(''); }}>
            {COUNTRY_IDS.map((id) => (<option key={id} value={id}>{COUNTRIES[id].currency}</option>))}
          </select>
        </label>

        <div className={x.receipt}>
          <p>
            السعر التجريبي الحالي للريال الواحد
          </p>
          <p className={x.big}>
            <span className={s.num}>{fmt(rate, digits)}</span> {c.code}
          </p>
          <Chart country={country} tick={ticks[country] ?? 0} target={target} />
          <button type="button" className={x.ghost} onClick={() => onTick(country)}><Icon name="refresh" size={18} /> حاكِ تحديث السعر</button>
        </div>

        <form className={x.alertForm} onSubmit={submit} noValidate>
          <label className={s.field}>
            <span>نبّهني عند سعر</span>
            <input
              className={s.input}
              inputMode="decimal"
              value={text}
              placeholder={fmt(rate * 1.01, digits)}
              aria-invalid={!!error}
              onChange={(e) => {
                const v = latinDigits(e.target.value);
                if (/^\d{0,6}(\.\d{0,4})?$/.test(v)) setText(v);
                setError('');
              }}
            />
          </label>
          <button type="submit" className={x.addAlert}>أضف التنبيه</button>
        </form>
        {error && <p className={x.error} role="alert">{error}</p>}

        <h2 className={x.h2}>تنبيهاتك</h2>
        {alerts.length === 0 ? (
          <Empty icon="bell" title="لا توجد تنبيهات" hint="اكتب سعراً أعلى من الحالي وأضفه." />
        ) : (
          <ul className={x.list}>
            {alerts.map((a) => {
              const hit = rateOf(a.country, ticks) >= a.target;
              return (
                <li key={a.id} className={x.person}>
                  <span className={x.stamp} aria-hidden="true">{COUNTRIES[a.country].code}</span>
                  <span className={x.rowMain}>
                    <strong>
                      عند <span className={s.num}>{fmt(a.target, rateDigits(a.country))}</span> {COUNTRIES[a.country].currency}
                    </strong>
                    <span className={`${x.status} ${hit ? x.stOk : x.stWait}`}><Icon name={hit ? 'check' : 'clock'} size={14} /> {hit ? 'تحقق السعر' : 'بانتظار السعر'}</span>
                  </span>
                  <button type="button" className={x.iconBtn} onClick={() => onRemove(a)} aria-label={`احذف تنبيه ${COUNTRIES[a.country].currency}`}>
                    <Icon name="trash" size={20} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { send: 'الحاسبة', review: 'مراجعة الحوالة', track: 'حوالاتي', people: 'المستفيدون', alerts: 'تنبيه السعر' };

export default function Hawala() {
  const { page, param, go, href } = useRoute('hawala', PAGES, PAGES[0]);
  useTitle(`${TITLES[page]} — حوالة`);
  const [people, setPeople] = usePersisted<Person[]>('hawala:people', SEED_PEOPLE);
  const [transfers, setTransfers] = usePersisted<Transfer[]>('hawala:transfers', seedTransfers);
  const [alerts, setAlerts] = usePersisted<Alert[]>('hawala:alerts', SEED_ALERTS);
  const [draft, setDraft] = usePersisted<Draft>('hawala:draft', SEED_DRAFT);
  const [ticks, setTicks] = usePersisted<Ticks>('hawala:ticks', {});
  const [toast, show] = useToast();
  const [adding, setAdding] = useState(false);
  const [cancelId, setCancelId] = useState('');
  const [removing, setRemoving] = useState<Person | null>(null);

  const current = transfers.find((t) => t.id === param);
  const currentId = current?.id;
  // stable identity so the tracking timer is not restarted by unrelated renders
  const [patch] = useState(() => (id: string, p: Partial<Transfer>) => setTransfers((all) => all.map((t) => (t.id === id ? { ...t, ...p } : t))));
  const [patchers] = useState(() => new Map<string, (p: Partial<Transfer>) => void>());
  const patcher = (id: string) => {
    let fn = patchers.get(id);
    if (!fn) {
      fn = (p) => patch(id, p);
      patchers.set(id, fn);
    }
    return fn;
  };

  const startFor = (country: CountryId, method: Method, text = draft.text, mode: Mode = draft.mode) => {
    setDraft({ country, method, text, mode });
    go('send');
  };

  const tick = (country: CountryId, notify: Show) => {
    const next = { ...ticks, [country]: (ticks[country] ?? 0) + 1 };
    setTicks(next);
    const hit = alerts.some((a) => a.country === country && rateOf(country, ticks) < a.target && rateOf(country, next) >= a.target);
    notify(hit ? 'وصل السعر إلى قيمة تنبيهك' : 'حُدّث السعر التجريبي');
  };

  const alertCountry = COUNTRY_IDS.find((id) => id === param);
  const open = transfers.filter((t) => !t.cancelled && t.stage < 3).length;
  const hits = alerts.filter((a) => rateOf(a.country, ticks) >= a.target).length;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${currentId ?? ''}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideBrand}>حوالة</p>
          <p>احسب ما يصل أهلك قبل أن ترسل: المبلغ والرسوم والضريبة وسعر الصرف في شاشة واحدة.</p>
          <p className={x.asideNote}>نموذج واجهة بأسعار وأسماء تجريبية.</p>
        </div>
      }
      tabs={
        <TabBar
          current={page === 'review' ? 'send' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'send', label: 'أرسل', icon: 'send' },
            { id: 'track', label: 'حوالاتي', icon: 'clock', count: open },
            { id: 'people', label: 'المستفيدون', icon: 'users' },
            { id: 'alerts', label: 'التنبيهات', icon: 'bell', count: hits },
          ]}
        />
      }
      overlay={
        <>
          {adding && (
            <Sheet title="مستفيد جديد" onClose={() => setAdding(false)}>
              <PersonForm
                country={draft.country}
                onSave={(p) => {
                  setPeople((all) => [p, ...all]);
                  setAdding(false);
                  show(`أُضيف ${p.name}`);
                }}
              />
            </Sheet>
          )}
          {cancelId && (
            <Dialog title="إلغاء الحوالة؟" onClose={() => setCancelId('')}>
              <p>سيتوقف إرسال الحوالة <span className={s.num}>{cancelId}</span> ويُعاد المبلغ كاملاً.</p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => { patch(cancelId, { cancelled: true }); setCancelId(''); show('أُلغيت الحوالة'); }}>
                  ألغِ الحوالة
                </button>
                <button type="button" className={s.btn} onClick={() => setCancelId('')}>أبقها</button>
              </div>
            </Dialog>
          )}
          {removing && (
            <Dialog title="حذف المستفيد؟" onClose={() => setRemoving(null)}>
              <p>سيُحذف {removing.name} من قائمتك. تبقى حوالاته السابقة في السجل.</p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => { setPeople((all) => all.filter((p) => p.id !== removing.id)); setRemoving(null); show('حُذف المستفيد'); }}>
                  احذف
                </button>
                <button type="button" className={s.btn} onClick={() => setRemoving(null)}>تراجع</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'send' && <SendPage draft={draft} setDraft={setDraft} ticks={ticks} go={go} href={href} />}

      {page === 'review' && (
        <ReviewPage
          draft={draft}
          ticks={ticks}
          people={people}
          go={go}
          href={href}
          onAdd={() => setAdding(true)}
          onConfirm={(t, person) => {
            setTransfers((all) => [t, ...all]);
            setPeople((all) => all.map((p) => (p.id === person.id ? person : p)));
            show('أُرسل طلب الحوالة');
            go('track', t.id);
          }}
        />
      )}

      {page === 'track' && !param && <TrackList transfers={transfers} go={go} href={href} />}
      {page === 'track' && param && current && (
        <TrackDetail
          t={current}
          go={go}
          href={href}
          onPatch={patcher(current.id)}
          onCancel={() => setCancelId(current.id)}
          onRepeat={() => startFor(current.country, current.method, String(current.amount), 'send')}
        />
      )}
      {page === 'track' && param && !current && (
        <>
          <Head title="الحوالة غير موجودة" back={{ to: href('track'), go: () => go('track') }} />
          <Empty icon="search" title="لا توجد حوالة بهذا الرقم" action={<Link to={href('track')} go={() => go('track')} className={x.cta}>كل الحوالات</Link>} />
        </>
      )}

      {page === 'people' && (
        <PeoplePage
          people={people}
          onAdd={() => setAdding(true)}
          onDelete={setRemoving}
          onSend={(p) => {
            const own = COUNTRIES[p.country].methods.find((m) => p.accounts[m]);
            startFor(p.country, own ?? COUNTRIES[p.country].methods[0]);
          }}
        />
      )}

      {page === 'alerts' && param && !alertCountry && (
        <>
          <Head title="عملة غير معروفة" back={{ to: href('alerts'), go: () => go('alerts') }} />
          <Empty icon="bell" title="لا نعرض سعراً لهذه العملة" action={<Link to={href('alerts')} go={() => go('alerts')} className={x.cta}>كل العملات</Link>} />
        </>
      )}
      {page === 'alerts' && (!param || alertCountry) && (
        <AlertsPage
          key={alertCountry ?? 'default'}
          initial={alertCountry ?? draft.country}
          alerts={alerts}
          ticks={ticks}
          onTick={(c) => tick(c, show)}
          onAdd={(a) => {
            setAlerts((all) => [a, ...all]);
            show('أُضيف التنبيه');
          }}
          onRemove={(a) => {
            setAlerts((all) => all.filter((item) => item.id !== a.id));
            show('حُذف التنبيه');
          }}
        />
      )}
    </PhoneStage>
  );
}
