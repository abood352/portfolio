import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './hawala.module.css';
import { PhoneStage, Sheet, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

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
  eg: { name: 'مصر', currency: 'جنيه مصري', code: 'EGP', base: 13.17, methods: ['bank', 'cash', 'wallet'] },
  in: { name: 'الهند', currency: 'روبية هندية', code: 'INR', base: 22.36, methods: ['bank', 'wallet'] },
  pk: { name: 'باكستان', currency: 'روبية باكستانية', code: 'PKR', base: 74.18, methods: ['bank', 'cash', 'wallet'] },
  ph: { name: 'الفلبين', currency: 'بيزو فلبيني', code: 'PHP', base: 15.27, methods: ['bank', 'cash', 'wallet'] },
  jo: { name: 'الأردن', currency: 'دينار أردني', code: 'JOD', base: 0.1887, methods: ['bank', 'cash'] },
  bd: { name: 'بنغلاديش', currency: 'تاكا بنغلاديشية', code: 'BDT', base: 28.94, methods: ['bank', 'cash', 'wallet'] },
};
const COUNTRY_IDS = Object.keys(COUNTRIES) as CountryId[];

const METHODS: Record<Method, { label: string; fee: number; eta: string; field: string; hint: string; pattern: RegExp; error: string }> = {
  bank: { label: 'حساب بنكي', fee: 15, eta: 'خلال يوم عمل', field: 'رقم الحساب', hint: 'رقم الحساب أو IBAN، حتى 34 خانة', pattern: /^[A-Za-z0-9]{8,34}$/, error: 'رقم الحساب من 8 إلى 34 خانة، بلا رموز' },
  cash: { label: 'استلام نقدي', fee: 22, eta: 'خلال ساعة', field: 'مدينة الاستلام', hint: 'المدينة التي سيستلم منها', pattern: /^.{2,30}$/, error: 'اكتب مدينة الاستلام، حرفين على الأقل' },
  wallet: { label: 'محفظة جوال', fee: 9, eta: 'خلال دقائق', field: 'رقم المحفظة', hint: 'رقم الجوال المرتبط بالمحفظة مع رمز الدولة', pattern: /^\+?\d{9,14}$/, error: 'رقم الجوال من 9 إلى 14 رقماً مع رمز الدولة' },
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
/* the exchange house rate and fee the user typed, per country and method */
type Own = Partial<Record<`${CountryId}:${Method}`, { rate: string; fee: string }>>;

const SEED_PEOPLE: Person[] = [
  { id: 'b-7k2', name: 'منى عبدالرحيم السيد أحمد', relation: 'أسرة', country: 'eg', accounts: { bank: '0019384756102', wallet: '+201064418372' } },
  { id: 'b-3qd', name: 'Rajesh Kumar Pillai', relation: 'موظف منزلي', country: 'in', accounts: { bank: '50100428837165' } },
  { id: 'b-9fm', name: 'سلمى حداد', relation: 'أسرة', country: 'jo', accounts: { cash: 'إربد' } },
  { id: 'b-x41', name: 'Joan Marie Dela Cruz', relation: 'صديق', country: 'ph', accounts: { wallet: '+639176382514' } },
  { id: 'b-5tn', name: 'أم كريم (خالتي)', relation: 'أسرة', country: 'eg', accounts: {} },
];

function seedTransfers(): Transfer[] {
  const t = todayIso();
  const row = (id: string, personId: string, name: string, country: CountryId, method: Method, detail: string, amount: number, rate: number, ago: number, purpose: string, stage = 3, cancelled = false): Transfer => {
    const { fee } = METHODS[method];
    return { id, personId, name, country, method, detail, amount, fee, vat: round2(fee * VAT), rate, receive: round2(amount * rate), date: addDays(t, -ago), purpose, stage, cancelled };
  };
  return [
    row('HW-260418', 'b-7k2', 'منى عبدالرحيم السيد أحمد', 'eg', 'bank', '0019384756102', 1475, 13.17, 0, 'مصروف الأسرة', 1),
    row('HW-260391', 'b-9fm', 'سلمى حداد', 'jo', 'cash', 'إربد', 830, 0.1887, 6, 'علاج'),
    row('HW-260355', 'b-x41', 'Joan Marie Dela Cruz', 'ph', 'wallet', '+639176382514', 610, 15.27, 13, 'هدية', 1, true),
    row('HW-260207', 'b-3qd', 'Rajesh Kumar Pillai', 'in', 'bank', '50100428837165', 2240, 22.29, 34, 'تعليم'),
    row('HW-260184', 'b-7k2', 'منى عبدالرحيم السيد أحمد', 'eg', 'wallet', '+201064418372', 465.25, 13.09, 41, 'مصروف الأسرة'),
    // beneficiary removed from the list since this transfer
    row('HW-260126', 'b-2wd', 'Abdul Karim Miah', 'bd', 'cash', 'Sylhet', 1164.5, 28.81, 57, 'إيجار'),
    row('HW-260063', 'b-3qd', 'Rajesh Kumar Pillai', 'in', 'bank', '50100428837165', 1985, 22.41, 66, 'مصروف الأسرة'),
  ];
}

const SEED_ALERTS: Alert[] = [{ id: 'r-8hc', country: 'eg', target: 13.35 }];
const SEED_DRAFT: Draft = { country: 'eg', method: 'bank', mode: 'send', text: '1350' };

/* ───────── helpers ───────── */
const round2 = (n: number) => Math.round(n * 100) / 100;
const rateOf = (c: CountryId, ticks: Ticks) => COUNTRIES[c].base * (1 + DRIFT[(ticks[c] ?? 0) % DRIFT.length]);
const rateDigits = (c: CountryId) => (COUNTRIES[c].base < 1 ? 4 : 2);
const foreign = (n: number, c: CountryId) => `${fmt(n, 2)} ${COUNTRIES[c].code}`;
const isLive = (t: Transfer) => !t.cancelled && t.stage < 3;
const clean = (m: Method, v: string) => (m === 'cash' ? v.trim() : v.replace(/\s/g, ''));
const MAX_FEE = 500;

/* guide rate and default fee, unless the user typed valid ones from their exchange house */
function termsOf(country: CountryId, method: Method, ticks: Ticks, own: Own) {
  const mine = own[`${country}:${method}`];
  const { base } = COUNTRIES[country];
  const typedRate = Number(mine?.rate) || 0;
  const typedFee = mine?.fee ? Number(mine.fee) : NaN;
  const rateOk = typedRate >= base * 0.5 && typedRate <= base * 1.5;
  const feeOk = typedFee >= 0 && typedFee <= MAX_FEE;
  return {
    rate: rateOk ? typedRate : rateOf(country, ticks),
    fee: feeOk ? typedFee : METHODS[method].fee,
    ownRate: rateOk,
    rateError: mine?.rate && !rateOk ? `السعر بين ${fmt(base * 0.5, rateDigits(country))} و${fmt(base * 1.5, rateDigits(country))}` : '',
    feeError: mine?.fee && !feeOk ? `أعلى رسوم ${sar(MAX_FEE)}` : '',
  };
}
const latinDigits = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace('٫', '.');

function quote(d: Draft, { rate, fee }: { rate: number; fee: number }) {
  const value = Number(d.text) || 0;
  const amount = round2(d.mode === 'send' ? value : value / rate);
  const receive = round2(d.mode === 'send' ? value * rate : value);
  const vat = round2(fee * VAT);
  const error = !d.text
    ? 'اكتب المبلغ'
    : amount < MIN_SAR
      ? `أقل حوالة ${sar(MIN_SAR)}`
      : amount > MAX_SAR
        ? `أعلى حوالة ${sar(MAX_SAR)}`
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
  if (t.cancelled) return { label: 'ملغاة', cls: x.stBad };
  if (t.stage >= 3) return { label: 'اكتملت', cls: x.stOk };
  return { label: 'في الطريق', cls: x.stWait };
}

/* ───────── shared pieces ───────── */
function Head({ title, sub, back }: { title: string; sub?: string; back?: { to: string; go: () => void } }) {
  return (
    <header className={x.head}>
      <h1>{title}</h1>
      {back && (
        <Link to={back.to} go={back.go} className={x.textLink}>
          رجوع
        </Link>
      )}
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Panel({ title, flush, children }: { title: string; flush?: boolean; children: ReactNode }) {
  return (
    <section className={x.panel}>
      <h2>{title}</h2>
      <div className={flush ? x.flush : x.panelBody}>{children}</div>
    </section>
  );
}

function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Ledger({ q, country, rate, own }: { q: { amount: number; fee: number; vat: number; total: number; receive: number }; country: CountryId; rate: number; own: boolean }) {
  return (
    <table className={x.grid}>
      <tbody>
        <tr><th scope="row">المبلغ</th><td>{sar(q.amount, 2)}</td></tr>
        <tr><th scope="row">الرسوم</th><td>{sar(q.fee, 2)}</td></tr>
        <tr><th scope="row">ضريبة القيمة المضافة 15% على الرسوم</th><td>{sar(q.vat, 2)}</td></tr>
        <tr>
          <th scope="row">سعر الصرف {own ? 'من صرّافك' : 'الاسترشادي'}</th>
          <td><span className={x.num}>{fmt(rate, rateDigits(country))}</span> {COUNTRIES[country].code}</td>
        </tr>
        <tr><th scope="row">المستفيد يستلم</th><td>{foreign(q.receive, country)}</td></tr>
      </tbody>
      <tfoot>
        <tr><th scope="row">الإجمالي</th><td>{sar(q.total, 2)}</td></tr>
      </tfoot>
    </table>
  );
}

/* ───────── calculator ───────── */
function SendPage({ draft, setDraft, ticks, own, setOwn, go, href }: { draft: Draft; setDraft: (d: Draft) => void; ticks: Ticks; own: Own; setOwn: (o: Own) => void; go: Go; href: Href }) {
  const [touched, setTouched] = useState(false);

  const c = COUNTRIES[draft.country];
  const terms = termsOf(draft.country, draft.method, ticks, own);
  const rate = terms.rate;
  const q = quote(draft, terms);
  const key = `${draft.country}:${draft.method}` as const;
  const mine = own[key] ?? { rate: '', fee: '' };
  const setMine = (field: 'rate' | 'fee', value: string) => {
    const v = latinDigits(value);
    if (/^\d{0,4}(\.\d{0,4})?$/.test(v)) setOwn({ ...own, [key]: { ...mine, [field]: v } });
  };
  const sending = draft.mode === 'send';
  const showError = q.error && (touched || draft.text !== '');
  const other = sending ? q.receive : q.amount;

  const flip = () => {
    const next = sending ? q.receive : q.amount;
    setDraft({ ...draft, mode: sending ? 'receive' : 'send', text: next ? String(next) : '' });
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
      <Head title="حوالة جديدة" />
      <div className={x.cols}>
        <div>
          <Panel title="أسعار الصرف للريال الواحد" flush>
            <div className={x.scroll}>
              <table className={`${x.table} ${x.board}`}>
                <thead>
                  <tr><th scope="col">البلد</th><th scope="col">الرمز</th><th scope="col">السعر</th><th scope="col">التغير</th></tr>
                </thead>
                <tbody>
                  {COUNTRY_IDS.map((id) => {
                    const tickNo = ticks[id] ?? 0;
                    const now = rateOf(id, ticks);
                    const diff = tickNo ? now - rateOf(id, { [id]: tickNo - 1 }) : null;
                    return (
                      <tr key={id}>
                        <td>
                          <label className={x.pick}>
                            <input type="radio" name="country" checked={draft.country === id} onChange={() => pickCountry(id)} />
                            {COUNTRIES[id].name}
                          </label>
                        </td>
                        <td dir="ltr" className={x.codeCell}>{COUNTRIES[id].code}</td>
                        <td className={x.rateTd}><span className={x.num}>{fmt(now, rateDigits(id))}</span></td>
                        <td>
                          <span className={x.num}>{diff === null ? '-' : `${diff > 0 ? '+' : ''}${fmt(diff, rateDigits(id))}`}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title="المبلغ">
            <div className={x.pair}>
              <div className={x.amountBox}>
                <label htmlFor="hw-amount">{sending ? 'أنت ترسل' : 'المستفيد يستلم'} <b>{sending ? 'SAR' : c.code}</b></label>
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
              </div>
              <button type="button" className={x.flip} onClick={flip} aria-label={sending ? 'اقلب الحاسبة: أدخل المبلغ الذي يستلمه المستفيد' : 'اقلب الحاسبة: أدخل المبلغ الذي ترسله'}>
                <Icon name="swap" size={20} />
              </button>
              <div className={x.amountBox}>
                <span>{sending ? 'المستفيد يستلم' : 'أنت ترسل'} <b>{sending ? c.code : 'SAR'}</b></span>
                <output className={x.amount} htmlFor="hw-amount">{fmt(other, 2)}</output>
              </div>
            </div>
            <p id="hw-amount-note" className={showError ? x.error : x.rateLine} role={showError ? 'alert' : undefined}>
              {showError ? (
                q.error
              ) : (
                <>
                  <span>1 ريال = <span className={x.num}>{fmt(rate, rateDigits(draft.country))}</span> {c.currency}{terms.ownRate ? ' (سعر صرّافك)' : ''}</span>
                  <Link to={href('alerts', draft.country)} go={() => go('alerts', draft.country)} className={x.textLink}>نبّهني</Link>
                </>
              )}
            </p>
          </Panel>

          <Panel title="طريقة التسليم" flush>
            <table className={x.table}>
              <thead>
                <tr><th scope="col">الطريقة</th><th scope="col">المدة</th><th scope="col">الرسوم ر.س</th></tr>
              </thead>
              <tbody>
                {c.methods.map((m) => (
                  <tr key={m}>
                    <td>
                      <label className={x.pick}>
                        <input type="radio" name="method" checked={draft.method === m} onChange={() => setDraft({ ...draft, method: m })} />
                        {METHODS[m].label}
                      </label>
                    </td>
                    <td>{METHODS[m].eta}</td>
                    <td className={x.num}>{fmt(termsOf(draft.country, m, ticks, own).fee, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel title="سعر صرّافك (اختياري)">
            <div className={x.ownRate}>
              <label className={x.field}>
                <span>{c.code} لكل ريال</span>
                <input className={x.input} inputMode="decimal" autoComplete="off" placeholder={fmt(rateOf(draft.country, ticks), rateDigits(draft.country))} value={mine.rate} aria-invalid={!!terms.rateError} onChange={(e) => setMine('rate', e.target.value)} />
                {terms.rateError && <small className={x.error} role="alert">{terms.rateError}</small>}
              </label>
              <label className={x.field}>
                <span>الرسوم ر.س</span>
                <input className={x.input} inputMode="decimal" autoComplete="off" placeholder={fmt(METHODS[draft.method].fee, 2)} value={mine.fee} aria-invalid={!!terms.feeError} onChange={(e) => setMine('fee', e.target.value)} />
                {terms.feeError && <small className={x.error} role="alert">{terms.feeError}</small>}
              </label>
            </div>
          </Panel>
        </div>

        <div>
          <Panel title="التكلفة" flush>
            <Ledger q={q} country={draft.country} rate={rate} own={terms.ownRate} />
          </Panel>
          <button type="submit" className={`${x.primary} ${x.block}`}>تابع</button>
        </div>
      </div>
    </form>
  );
}

/* ───────── review and confirm ───────── */
function ReviewPage(props: {
  draft: Draft;
  ticks: Ticks;
  own: Own;
  people: Person[];
  picked: string;
  setPicked: (id: string) => void;
  nextId: string;
  go: Go;
  href: Href;
  onAdd: () => void;
  onConfirm: (t: Transfer, person: Person) => void;
}) {
  const { draft, ticks, own, people, picked, setPicked, nextId, go, href, onAdd, onConfirm } = props;
  const [detail, setDetail] = useState('');
  const [purpose, setPurpose] = useState('');
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const c = COUNTRIES[draft.country];
  const terms = termsOf(draft.country, draft.method, ticks, own);
  const rate = terms.rate;
  const q = quote(draft, terms);
  const method = METHODS[draft.method];
  const list = people.filter((p) => p.country === draft.country);
  const person = list.find((p) => p.id === picked) ?? list[0];
  const saved = person?.accounts[draft.method];
  const value = saved ?? clean(draft.method, detail);
  const back = { to: href('send'), go: () => go('send') };

  if (q.error) {
    return (
      <>
        <Head title="مراجعة الحوالة" back={back} />
        <Empty title="المبلغ يحتاج إلى تعديل" hint={q.error} action={<Link to={back.to} go={back.go} className={x.primary}>عدّل المبلغ</Link>} />
      </>
    );
  }

  const errors = {
    person: person ? '' : `أضف مستفيداً في ${c.name}`,
    detail: person && !saved && !method.pattern.test(value) ? method.error : '',
    purpose: purpose ? '' : 'اختر غرض الحوالة',
    agree: agree ? '' : 'أكّد صحة البيانات قبل الإرسال',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean) || !person) return;
    run(() => {
      const transfer: Transfer = {
        id: nextId,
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
      };
      onConfirm(transfer, { ...person, accounts: { ...person.accounts, [draft.method]: value } });
    }, 900);
  };

  return (
    <form onSubmit={submit} noValidate>
      <Head title="مراجعة الحوالة" sub={`إلى ${c.name} عبر ${method.label}، ${method.eta}`} back={back} />
      <div className={x.cols}>
        <div>
          <Panel title="المستفيد">
            {list.length === 0 ? (
              <Empty title={`لا يوجد مستفيدون في ${c.name}`} hint="أضف مستفيداً لتكمل الحوالة" />
            ) : (
              <table className={x.grid}>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <label className={x.pick}>
                          <input type="radio" name="person" checked={person?.id === p.id} onChange={() => { setPicked(p.id); setDetail(''); }} />
                          <strong>{p.name}</strong>
                        </label>
                      </td>
                      <td>{p.relation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <button type="button" className={x.btn} onClick={onAdd}>مستفيد جديد</button>
            {tried && errors.person && <p className={x.error} role="alert">{errors.person}</p>}
          </Panel>

          <Panel title="بيانات التسليم">
            {person && saved && (
              <p className={x.saved}>
                <span>{method.field}</span>
                <strong dir="auto">{saved}</strong>
              </p>
            )}
            {person && !saved && (
              <label className={x.field}>
                <span>{method.field}</span>
                <input className={x.input} dir="auto" value={detail} placeholder={method.hint} aria-invalid={tried && !!errors.detail} onChange={(e) => setDetail(latinDigits(e.target.value))} />
                {tried && errors.detail && <small className={x.error} role="alert">{errors.detail}</small>}
              </label>
            )}
            <label className={x.field}>
              <span>غرض الحوالة</span>
              <select className={x.input} value={purpose} aria-invalid={tried && !!errors.purpose} onChange={(e) => setPurpose(e.target.value)}>
                <option value="">اختر الغرض</option>
                {PURPOSES.map((p) => (<option key={p}>{p}</option>))}
              </select>
              {tried && errors.purpose && <small className={x.error} role="alert">{errors.purpose}</small>}
            </label>
          </Panel>
        </div>

        <div>
          <Panel title="التكلفة" flush>
            <Ledger q={q} country={draft.country} rate={rate} own={terms.ownRate} />
          </Panel>
          <label className={x.check}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>راجعت الاسم وبيانات التسليم والمبلغ</span>
          </label>
          {tried && errors.agree && <p className={x.error} role="alert">{errors.agree}</p>}
          <button type="submit" className={`${x.primary} ${x.block}`} disabled={pending}>{pending ? 'جارٍ الإرسال…' : `أرسل ${sar(q.total, 2)}`}</button>
        </div>
      </div>
    </form>
  );
}

/* ───────── tracking ───────── */
const pickupRef = (t: Transfer) => t.id.replace('HW-', 'CP-');
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

function shareText(t: Transfer) {
  return [
    `رقم المرجع: ${t.id}`,
    `المستفيد: ${t.name}`,
    `المبلغ: ${sar(t.amount, 2)}`,
    `الرسوم والضريبة: ${sar(t.fee + t.vat, 2)}`,
    `سعر الصرف: ${fmt(t.rate, rateDigits(t.country))}`,
    `المستفيد يستلم: ${foreign(t.receive, t.country)}`,
    `التاريخ: ${longDate(t.date)}`,
    ...(t.method === 'cash' && !t.cancelled && t.stage >= 3 ? [`رقم مرجع الاستلام: ${pickupRef(t)}`] : []),
    ...(t.cancelled ? ['الحالة: ملغاة'] : []),
  ].join('\n');
}

function exportCsv(transfers: Transfer[]) {
  const head = ['رقم المرجع', 'التاريخ', 'المستفيد', 'البلد', 'طريقة التسليم', 'المبلغ ر.س', 'الرسوم', 'الضريبة', 'سعر الصرف', 'المستلم', 'العملة', 'غرض الحوالة', 'الحالة'];
  const rows = transfers.map((t) => [t.id, t.date, t.name, COUNTRIES[t.country].name, METHODS[t.method].label, t.amount.toFixed(2), t.fee.toFixed(2), t.vat.toFixed(2), t.rate.toFixed(rateDigits(t.country)), t.receive.toFixed(2), COUNTRIES[t.country].code, t.purpose, statusOf(t).label]);
  // quote every cell and neutralise leading formula characters typed into names
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const csv = [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `hawala-${todayIso()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
function TrackList({ transfers, go, href, onExport }: { transfers: Transfer[]; go: Go; href: Href; onExport: () => void }) {
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all');
  const list = transfers.filter((t) => filter === 'all' || (filter === 'open') === (t.stage < 3 && !t.cancelled));
  const paid = list.filter((t) => !t.cancelled).reduce((a, t) => a + t.amount + t.fee + t.vat, 0);
  return (
    <>
      <Head title="حوالاتي" />
      <div className={x.toolbar}>
        <div className={x.filters} role="group" aria-label="تصفية الحوالات">
          {([['all', 'الكل'], ['open', 'في الطريق'], ['done', 'منتهية']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        <button type="button" className={x.textBtn} onClick={onExport} disabled={transfers.length === 0}>صدّر CSV</button>
      </div>
      <Panel title="سجل الحوالات" flush>
        {list.length === 0 ? (
          <Empty title="لا توجد حوالات هنا" hint="ابدأ حوالة جديدة من صفحة الإرسال" action={<Link to={href('send')} go={() => go('send')} className={x.primary}>حوالة جديدة</Link>} />
        ) : (
          <div className={x.scroll}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">الرقم</th>
                  <th scope="col">المستفيد</th>
                  <th scope="col">المبلغ</th>
                  <th scope="col" className={x.wide}>المستلم</th>
                  <th scope="col" className={x.wide}>التاريخ</th>
                  <th scope="col">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {list.map((t) => {
                  const st = statusOf(t);
                  return (
                    <tr key={t.id}>
                      <td><Link to={href('track', t.id)} go={() => go('track', t.id)} className={x.refLink}>{t.id}</Link></td>
                      <td>{t.name}</td>
                      <td className={x.num}>{fmt(t.amount, 2)}</td>
                      <td className={`${x.wide} ${x.num}`}>{foreign(t.receive, t.country)}</td>
                      <td className={x.wide}>{gDate(t.date)}</td>
                      <td className={st.cls}>{st.label}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className={x.summary}>
          <span>عدد الحوالات: <span className={x.num}>{list.length}</span></span>
          <span>المدفوع بلا الملغاة: {sar(paid, 2)}</span>
        </p>
      </Panel>
    </>
  );
}

function TrackDetail(props: { t: Transfer; go: Go; href: Href; onCopy: () => void; onCancel: () => void; onRepeat: () => void }) {
  const { t, go, href, onCopy, onCancel, onRepeat } = props;
  const steps = stagesOf(t.method);
  const st = statusOf(t);

  return (
    <>
      <Head title={`الحوالة ${t.id}`} sub={`${t.name}، ${COUNTRIES[t.country].name}`} back={{ to: href('track'), go: () => go('track') }} />
      <Panel title="تفاصيل الحوالة" flush>
        <table className={x.grid}>
          <tbody>
            <tr><th scope="row">الحالة</th><td className={st.cls} role="status">{t.cancelled ? 'أُلغيت الحوالة' : st.label}</td></tr>
            <tr><th scope="row">المستفيد يستلم</th><td className={x.big}>{foreign(t.receive, t.country)}</td></tr>
            <tr><th scope="row">الإجمالي مع الرسوم والضريبة</th><td>{sar(t.amount + t.fee + t.vat, 2)}</td></tr>
            <tr><th scope="row">طريقة التسليم</th><td>{METHODS[t.method].label}</td></tr>
            <tr><th scope="row">{METHODS[t.method].field}</th><td dir="auto">{t.detail}</td></tr>
            <tr><th scope="row">غرض الحوالة</th><td>{t.purpose}</td></tr>
            <tr><th scope="row">سعر الصرف</th><td className={x.num}>{fmt(t.rate, rateDigits(t.country))}</td></tr>
            <tr><th scope="row">تاريخ الطلب</th><td>{longDate(t.date)}</td></tr>
            {t.method === 'cash' && !t.cancelled && t.stage >= 3 && (
              <tr><th scope="row">رقم مرجع الاستلام</th><td className={x.num}>{pickupRef(t)}</td></tr>
            )}
          </tbody>
        </table>
      </Panel>

      {!t.cancelled && (
        <Panel title="مراحل الحوالة" flush>
          <table className={x.table}>
            <thead>
              <tr><th scope="col">#</th><th scope="col">المرحلة</th><th scope="col">الوضع</th></tr>
            </thead>
            <tbody>
              {steps.map((label, i) => {
                const done = i <= t.stage;
                const current = i === t.stage + 1;
                return (
                  <tr key={label} aria-current={current ? 'step' : undefined}>
                    <td className={x.num}>{i + 1}</td>
                    <td>{label}</td>
                    <td className={done ? x.stOk : current ? x.stWait : x.muted}>{done ? 'تمت' : current ? 'جارية الآن' : 'لم تبدأ'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      )}

      <div className={x.actions}>
        <button type="button" className={x.primary} onClick={onCopy}>انسخ للواتساب</button>
        <button type="button" className={x.btn} onClick={onRepeat}>أرسل مجدداً</button>
        {!t.cancelled && t.stage < 2 && (
          <button type="button" className={x.dangerLink} onClick={onCancel}>إلغاء الحوالة</button>
        )}
      </div>
    </>
  );
}

/* ───────── beneficiaries ───────── */
function PeoplePage({ people, onAdd, onEdit, onSend, onDelete }: { people: Person[]; onAdd: () => void; onEdit: (p: Person) => void; onSend: (p: Person) => void; onDelete: (p: Person) => void }) {
  const [term, setTerm] = useState('');
  const list = people.filter((p) => `${p.name} ${COUNTRIES[p.country].name} ${p.relation}`.includes(term.trim()));
  return (
    <>
      <Head title="المستفيدون" />
      <div className={x.toolbar}>
        <label className={x.field}>
          <span>ابحث بالاسم أو البلد</span>
          <input className={x.input} type="search" value={term} onChange={(e) => setTerm(e.target.value)} />
        </label>
        <button type="button" className={x.primary} onClick={onAdd}>مستفيد جديد</button>
      </div>
      <Panel title="قائمة المستفيدين" flush>
        {people.length === 0 ? (
          <Empty title="لم تضف أحداً بعد" hint="أضف مستفيداً لترسل إليه" />
        ) : list.length === 0 ? (
          <Empty title="لا نتائج لهذا البحث" action={<button type="button" className={x.btn} onClick={() => setTerm('')}>مسح البحث</button>} />
        ) : (
          <div className={x.scroll}>
            <table className={x.table}>
              <thead>
                <tr><th scope="col">الاسم</th><th scope="col" className={x.wide}>طرق الاستلام</th><th scope="col"><span className={x.srOnly}>إجراءات</span></th></tr>
              </thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <small>{p.relation}، {COUNTRIES[p.country].name}</small>
                      {!Object.keys(p.accounts).length && <small className={x.missing}>ينقصها رقم الاستلام</small>}
                    </td>
                    <td className={x.wide}>{(Object.keys(p.accounts) as Method[]).map((m) => METHODS[m].label).join(' و')}</td>
                    <td className={x.endCell}>
                      <span className={x.rowActions}>
                        <button type="button" className={x.textBtn} onClick={() => onSend(p)} aria-label={`أرسل إلى ${p.name}`}>إرسال</button>
                        <button type="button" className={x.textBtn} onClick={() => onEdit(p)} aria-label={`تعديل ${p.name}`}>تعديل</button>
                        <button type="button" className={x.textBtn} onClick={() => onDelete(p)} aria-label={`حذف ${p.name}`}>حذف</button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

function PersonForm({ country, person, onSave }: { country: CountryId; person?: Person; onSave: (p: Person) => void }) {
  const start = person?.country ?? country;
  const startMethod = COUNTRIES[start].methods.find((m) => person?.accounts[m]) ?? COUNTRIES[start].methods[0];
  const [name, setName] = useState(person?.name ?? '');
  const [relation, setRelation] = useState(person?.relation ?? RELATIONS[0]);
  const [land, setLand] = useState<CountryId>(start);
  const [method, setMethod] = useState<Method>(startMethod);
  const [detail, setDetail] = useState(person?.accounts[startMethod] ?? '');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameError = name.trim().split(/\s+/).length < 2 ? 'اكتب الاسم الأول واسم العائلة كما في الهوية' : '';
  const detailError = METHODS[method].pattern.test(clean(method, detail)) ? '' : METHODS[method].error;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || detailError) return;
    const kept = person?.country === land ? person.accounts : {};
    run(() => onSave({ id: person?.id ?? uid(), name: name.trim(), relation, country: land, accounts: { ...kept, [method]: clean(method, detail) } }), 500);
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>الاسم الكامل</span>
        <input className={x.input} value={name} aria-invalid={tried && !!nameError} onChange={(e) => setName(e.target.value)} />
        {tried && nameError && <small className={x.error} role="alert">{nameError}</small>}
      </label>
      <label className={x.field}>
        <span>صلة القرابة</span>
        <select className={x.input} value={relation} onChange={(e) => setRelation(e.target.value)}>
          {RELATIONS.map((r) => (<option key={r}>{r}</option>))}
        </select>
      </label>
      <label className={x.field}>
        <span>البلد</span>
        <select
          className={x.input}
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
      <label className={x.field}>
        <span>طريقة الاستلام</span>
        <select className={x.input} value={method} onChange={(e) => { setMethod(e.target.value as Method); setDetail(person?.accounts[e.target.value as Method] ?? ''); }}>
          {COUNTRIES[land].methods.map((m) => (<option key={m} value={m}>{METHODS[m].label}</option>))}
        </select>
      </label>
      <label className={x.field}>
        <span>{METHODS[method].field}</span>
        <input className={x.input} dir="auto" value={detail} placeholder={METHODS[method].hint} aria-invalid={tried && !!detailError} onChange={(e) => setDetail(latinDigits(e.target.value))} />
        {tried && detailError && <small className={x.error} role="alert">{detailError}</small>}
      </label>
      <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الحفظ…' : 'احفظ المستفيد'}</button>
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
      aria-label={`حركة السعر الاسترشادي لآخر ${DRIFT.length} تحديثاً، وآخر قيمة ${fmt(points[points.length - 1], rateDigits(country))}`}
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
    if (!target) return setError('اكتب السعر الذي تنتظره');
    if (target <= rate) return setError(`اكتب سعراً أعلى من ${fmt(rate, digits)}`);
    if (target > c.base * 1.25) return setError(`أعلى سعر للتنبيه ${fmt(c.base * 1.25, digits)}`);
    onAdd({ id: uid(), country, target });
    setText('');
    setError('');
  };

  return (
    <>
      <Head title="تنبيه السعر" />
      <Panel title="السعر الآن">
        <label className={x.field}>
          <span>العملة</span>
          <select className={x.input} value={country} onChange={(e) => { setCountry(e.target.value as CountryId); setText(''); setError(''); }}>
            {COUNTRY_IDS.map((id) => (<option key={id} value={id}>{COUNTRIES[id].currency}</option>))}
          </select>
        </label>
        <p className={x.quoteLine}>
          <span>الريال الواحد</span>
          <span className={x.rateCell}>{fmt(rate, digits)}</span>
          <span>{c.code}</span>
          <button type="button" className={x.btn} onClick={() => onTick(country)}>حدّث السعر</button>
        </p>
        <Chart country={country} tick={ticks[country] ?? 0} target={target} />
      </Panel>

      <Panel title="تنبيه جديد">
        <form className={x.alertForm} onSubmit={submit} noValidate>
          <label className={x.field}>
            <span>نبّهني عند سعر</span>
            <input
              className={x.input}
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
          <button type="submit" className={x.primary}>أضف التنبيه</button>
        </form>
        {error && <p className={x.error} role="alert">{error}</p>}
      </Panel>

      <Panel title="تنبيهاتك" flush>
        {alerts.length === 0 ? (
          <Empty title="لا توجد تنبيهات" hint="اكتب سعراً أعلى من الحالي وأضفه" />
        ) : (
          <div className={x.scroll}>
            <table className={x.table}>
              <thead>
                <tr><th scope="col">العملة</th><th scope="col">عند سعر</th><th scope="col">الحالة</th><th scope="col"><span className={x.srOnly}>إجراءات</span></th></tr>
              </thead>
              <tbody>
                {alerts.map((a) => {
                  const hit = rateOf(a.country, ticks) >= a.target;
                  return (
                    <tr key={a.id}>
                      <td>{COUNTRIES[a.country].currency}</td>
                      <td className={x.num}>{fmt(a.target, rateDigits(a.country))}</td>
                      <td className={hit ? x.stOk : x.stWait}>{hit ? 'تحقق السعر' : 'بانتظار السعر'}</td>
                      <td className={x.endCell}>
                        <button type="button" className={x.textBtn} onClick={() => onRemove(a)} aria-label={`حذف تنبيه ${COUNTRIES[a.country].currency}`}>حذف</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { send: 'حوالة جديدة', review: 'مراجعة الحوالة', track: 'حوالاتي', people: 'المستفيدون', alerts: 'تنبيه السعر' };
const NAV: [Page, string][] = [['send', 'أرسل'], ['track', 'حوالاتي'], ['people', 'المستفيدون'], ['alerts', 'التنبيهات']];

export default function Hawala() {
  const { page, param, go, href } = useRoute('hawala', PAGES, PAGES[0]);
  useTitle(`${TITLES[page]} | حوالة`);
  const [people, setPeople] = usePersisted<Person[]>('hawala:v2:people', SEED_PEOPLE);
  const [transfers, setTransfers] = usePersisted<Transfer[]>('hawala:v2:transfers', seedTransfers);
  const [alerts, setAlerts] = usePersisted<Alert[]>('hawala:v2:alerts', SEED_ALERTS);
  const [draft, setDraft] = usePersisted<Draft>('hawala:v2:draft', SEED_DRAFT);
  const [ticks, setTicks] = usePersisted<Ticks>('hawala:v2:ticks', {});
  const [own, setOwn] = usePersisted<Own>('hawala:v2:own', {});
  // the scroll box belongs to PhoneStage; return to the top when the view changes
  const topRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = topRef.current?.closest('[data-demo-scroll]');
    if (box) box.scrollTop = 0;
  }, [page, param]);
  const [toast, show] = useToast();
  const [picked, setPicked] = useState('');
  const [editing, setEditing] = useState<Person | null>(null);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  const [adding, setAdding] = useState(false);
  const [cancelId, setCancelId] = useState('');

  // the banner's blank start drops the seeded records and keeps the visitor's own
  useStartBlank(() => {
    const seeded = new Set([...SEED_PEOPLE, ...seedTransfers(), ...SEED_ALERTS].map((i) => i.id));
    const mine = <T extends { id: string }>(list: T[]) => list.filter((i) => !seeded.has(i.id));
    setPeople(mine);
    setTransfers(mine);
    setAlerts(mine);
    setPicked('');
    setUndo(null);
  });

  const current = transfers.find((t) => t.id === param);
  const patch = (id: string, p: Partial<Transfer>) => setTransfers((all) => all.map((t) => (t.id === id ? { ...t, ...p } : t)));

  // statuses move on from any page, so the list and the tab badge stay current
  useEffect(() => {
    if (!transfers.some(isLive)) return;
    const timer = setTimeout(() => setTransfers((all) => all.map((t) => (isLive(t) ? { ...t, stage: t.stage + 1 } : t))), 20000);
    return () => clearTimeout(timer);
  }, [transfers, setTransfers]);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(timer);
  }, [undo]);

  // removes one item and offers to put it back where it was
  function removeWithUndo<T extends { id: string }>(list: T[], setList: (fn: (all: T[]) => T[]) => void, item: T, text: string) {
    const at = list.findIndex((i) => i.id === item.id);
    setList((all) => all.filter((i) => i.id !== item.id));
    setUndo({ text, restore: () => setList((all) => [...all.slice(0, at), item, ...all.slice(at)]) });
  }

  const nextId = `HW-${Math.max(260418, ...transfers.map((t) => Number(t.id.slice(3)) || 0)) + 7}`;

  const copy = (t: Transfer) => {
    const failed = () => show('تعذّر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(shareText(t)).then(() => show('نُسخ'), failed);
  };

  const startFor = (country: CountryId, method: Method, text = draft.text, mode: Mode = draft.mode) => {
    setDraft({ country, method, text, mode });
    go('send');
  };

  const tick = (country: CountryId, notify: Show) => {
    const next = { ...ticks, [country]: (ticks[country] ?? 0) + 1 };
    setTicks(next);
    const hit = alerts.some((a) => a.country === country && rateOf(country, ticks) < a.target && rateOf(country, next) >= a.target);
    notify(hit ? 'وصل السعر إلى قيمة تنبيهك' : 'حُدّث السعر');
  };

  const alertCountry = COUNTRY_IDS.find((id) => id === param);
  const open = transfers.filter(isLive).length;
  const hits = alerts.filter((a) => rateOf(a.country, ticks) >= a.target).length;

  return (
    <PhoneStage
      className={x.theme}
      overlay={
        <>
          {(adding || editing) && (
            <Sheet title={editing ? 'تعديل المستفيد' : 'مستفيد جديد'} onClose={() => { setAdding(false); setEditing(null); }}>
              <PersonForm
                country={draft.country}
                person={editing ?? undefined}
                onSave={(p) => {
                  setPeople((all) => (editing ? all.map((o) => (o.id === p.id ? p : o)) : [p, ...all]));
                  if (page === 'review') {
                    setPicked(p.id);
                    if (p.country !== draft.country) {
                      const method = COUNTRIES[p.country].methods.find((m) => p.accounts[m]) ?? COUNTRIES[p.country].methods[0];
                      const amount = quote(draft, termsOf(draft.country, draft.method, ticks, own)).amount;
                      setDraft({ country: p.country, method, mode: 'send', text: String(amount) });
                    }
                  }
                  setAdding(false);
                  setEditing(null);
                  show(editing ? 'حُفظ التعديل' : `أُضيف ${p.name}`);
                }}
              />
            </Sheet>
          )}
          {cancelId && (
            <Sheet title="إلغاء الحوالة؟" onClose={() => setCancelId('')}>
              <p>تُسجَّل الحوالة <span className={x.num}>{cancelId}</span> ملغاة في سجلك</p>
              <div className={x.actions}>
                <button type="button" className={x.danger} onClick={() => { patch(cancelId, { cancelled: true }); setCancelId(''); show('أُلغيت الحوالة'); }}>
                  ألغِ الحوالة
                </button>
                <button type="button" className={x.btn} onClick={() => setCancelId('')}>أبقها</button>
              </div>
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button type="button" onClick={() => { undo.restore(); setUndo(null); }}>تراجع</button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <header className={x.top} ref={topRef}>
        <span className={x.brand}>حوالة</span>
      </header>
      <nav className={x.nav} aria-label="أقسام التطبيق">
        {NAV.map(([id, label]) => (
          <Link key={id} to={href(id)} go={() => go(id)} current={(page === 'review' ? 'send' : page) === id} className={x.navLink}>
            {label}
            {id === 'track' && open > 0 && <span className={x.num}> ({open})</span>}
            {id === 'alerts' && hits > 0 && <span className={x.num}> ({hits})</span>}
          </Link>
        ))}
      </nav>
      <main className={x.main}>
      {page === 'send' && <SendPage draft={draft} setDraft={setDraft} ticks={ticks} own={own} setOwn={setOwn} go={go} href={href} />}

      {page === 'review' && (
        <ReviewPage
          draft={draft}
          ticks={ticks}
          own={own}
          people={people}
          picked={picked}
          setPicked={setPicked}
          nextId={nextId}
          go={go}
          href={href}
          onAdd={() => setAdding(true)}
          onConfirm={(t, person) => {
            setTransfers((all) => [t, ...all]);
            setPeople((all) => all.map((p) => (p.id === person.id ? person : p)));
            show('سُجّلت الحوالة');
            go('track', t.id);
          }}
        />
      )}

      {page === 'track' && !param && <TrackList transfers={transfers} go={go} href={href} onExport={() => exportCsv(transfers)} />}
      {page === 'track' && param && current && (
        <TrackDetail
          t={current}
          go={go}
          href={href}
          onCopy={() => copy(current)}
          onCancel={() => setCancelId(current.id)}
          onRepeat={() => {
            setPicked(current.personId);
            startFor(current.country, current.method, String(current.amount), 'send');
          }}
        />
      )}
      {page === 'track' && param && !current && (
        <>
          <Head title="الحوالة غير موجودة" back={{ to: href('track'), go: () => go('track') }} />
          <Empty title="لا توجد حوالة بهذا الرقم" action={<Link to={href('track')} go={() => go('track')} className={x.primary}>كل الحوالات</Link>} />
        </>
      )}

      {page === 'people' && (
        <PeoplePage
          people={people}
          onAdd={() => setAdding(true)}
          onEdit={setEditing}
          onDelete={(p) => removeWithUndo(people, setPeople, p, 'حُذف المستفيد')}
          onSend={(p) => {
            setPicked(p.id);
            const own = COUNTRIES[p.country].methods.find((m) => p.accounts[m]);
            startFor(p.country, own ?? COUNTRIES[p.country].methods[0]);
          }}
        />
      )}

      {page === 'alerts' && param && !alertCountry && (
        <>
          <Head title="عملة غير معروفة" back={{ to: href('alerts'), go: () => go('alerts') }} />
          <Empty title="لا نعرض سعراً لهذه العملة" action={<Link to={href('alerts')} go={() => go('alerts')} className={x.primary}>كل العملات</Link>} />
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
          onRemove={(a) => removeWithUndo(alerts, setAlerts, a, 'حُذف التنبيه')}
        />
      )}
      </main>
      <footer className={x.foot}>الأسعار استرشادية</footer>
    </PhoneStage>
  );
}
