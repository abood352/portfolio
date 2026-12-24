import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/noto-kufi-arabic/800.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './qatta.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['home', 'group', 'expense', 'add', 'edit', 'activity'] as const;
type Page = (typeof PAGES)[number];
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;
interface Nav {
  href: Href;
  go: Go;
}

const ME = 'me';

/* ───────── model (all amounts are in halalas) ───────── */
interface Person {
  id: string;
  name: string;
  female?: boolean;
}
type Kind = 'trip' | 'flat' | 'gather';
interface Group {
  id: string;
  name: string;
  kind: Kind;
  members: string[];
}
type Mode = 'equal' | 'exact' | 'percent';
type Cat = 'food' | 'stay' | 'road' | 'home' | 'fun';
interface Expense {
  id: string;
  group: string;
  title: string;
  cat: Cat;
  amount: number;
  payer: string;
  mode: Mode;
  shares: Record<string, number>;
  date: string;
  at: number;
}
interface Payment {
  id: string;
  group: string;
  from: string;
  to: string;
  amount: number;
  method: string;
  date: string;
  at: number;
}
interface Data {
  people: Person[];
  groups: Group[];
  expenses: Expense[];
  payments: Payment[];
}
interface Transfer {
  from: string;
  to: string;
  amount: number;
}

const KINDS: Record<Kind, string> = { trip: 'رحلة', flat: 'سكن', gather: 'استراحة' };
const CATS: Record<Cat, string> = { food: 'أكل وقهوة', stay: 'إقامة', road: 'مواصلات', home: 'فواتير البيت', fun: 'ترفيه' };
const MODES: { id: Mode; label: string }[] = [
  { id: 'equal', label: 'بالتساوي' },
  { id: 'exact', label: 'مبالغ محددة' },
  { id: 'percent', label: 'بالنسبة' },
];
const METHODS = ['تحويل بنكي', 'نقداً', 'محفظة رقمية'];
const WOMEN = ['reem', 'noura'];

/** calendar date on the visitor's clock (an ISO/UTC date is still yesterday before 3am in Riyadh) */
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const equalShares = (amount: number, ids: string[]): Record<string, number> => {
  const base = Math.floor(amount / ids.length);
  const rest = amount - base * ids.length;
  return Object.fromEntries(ids.map((id, i) => [id, base + (i < rest ? 1 : 0)]));
};

function seed(): Data {
  const t = localToday();
  const names = ['أنت', 'فيصل الحربي', 'أم ريان', 'سلطان', 'نورة الدوسري', 'أبو تركي', 'عبدالرحمن بن فهد آل مقرن'];
  const ids = [ME, 'faisal', 'reem', 'sultan', 'noura', 'turki', 'abdulrahman'];
  const people = ids.map((id, i) => ({ id, name: names[i], female: WOMEN.includes(id) }));
  const groups: Group[] = [
    { id: 'abha', name: 'طلعة أبها', kind: 'trip', members: [ME, 'faisal', 'sultan', 'turki', 'reem'] },
    { id: 'flat', name: 'شقة الملقا', kind: 'flat', members: [ME, 'faisal', 'sultan'] },
    { id: 'isti', name: 'استراحة الخميس', kind: 'gather', members: [ME, 'noura', 'reem', 'abdulrahman'] },
  ];
  let n = 0;
  // `split` is either exact halalas per member or the list of members left out
  const ex = (group: string, title: string, cat: Cat, halalas: number, payer: string, ago: number, split: Record<string, number> | string[] = [], mode: Mode = 'equal'): Expense => {
    const g = groups.find((v) => v.id === group)!;
    n += 1;
    const shares = Array.isArray(split) ? equalShares(halalas, g.members.filter((m) => !split.includes(m))) : split;
    return { id: `x${n}`, group, title, cat, amount: halalas, payer, mode, shares, date: addDays(t, -ago), at: 1000 - ago * 20 + n };
  };
  const expenses = [
    ex('abha', 'شاليه السودة ليلتين', 'stay', 178450, ME, 12),
    ex('abha', 'بنزين، محطتين', 'road', 28736, 'faisal', 12),
    ex('abha', 'مندي', 'food', 41200, 'sultan', 11, { [ME]: 9500, faisal: 9500, sultan: 8200, turki: 9500, reem: 4500 }, 'exact'),
    ex('abha', 'تذاكر التلفريك ×5', 'fun', 37500, 'turki', 11),
    ex('abha', 'قهوة وتميس', 'food', 9375, 'reem', 10, ['turki']),
    ex('flat', 'كهرباء، حساب 3014', 'home', 43865, 'faisal', 38),
    ex('flat', 'فاتورة نت البيت', 'home', 40250, ME, 15),
    ex('flat', `إيجار ${gDate(addDays(t, 8), { month: 'long' })}`, 'home', 425000, ME, 6, { [ME]: 170000, faisal: 127500, sultan: 127500 }, 'percent'),
    ex('flat', 'مقاضي التموينات', 'food', 26340, 'sultan', 2),
    ex('isti', 'عربون الاستراحة', 'stay', 85000, 'noura', 9),
    ex('isti', 'ذبيحة وطبخ', 'food', 131500, ME, 3),
    ex('isti', 'ثلج وفحم', 'food', 8725, 'abdulrahman', 3),
  ];
  const payments: Payment[] = [
    { id: 'p1', group: 'abha', from: 'reem', to: ME, amount: 16350, method: 'نقداً', date: addDays(t, -7), at: 905 },
    { id: 'p2', group: 'abha', from: 'faisal', to: ME, amount: 30000, method: 'تحويل بنكي', date: addDays(t, -4), at: 930 },
  ];
  return { people, groups, expenses, payments };
}

/* ───────── math ───────── */
const money = (h: number) => sar(h / 100, 2);
const members = (n: number) => arCount(n, 'عضو واحد', 'عضوين', 'أعضاء', 'عضو');

function netOf(data: Data, group: Group): Record<string, number> {
  const net: Record<string, number> = Object.fromEntries(group.members.map((m) => [m, 0]));
  for (const e of data.expenses) {
    if (e.group !== group.id) continue;
    net[e.payer] += e.amount;
    for (const [m, v] of Object.entries(e.shares)) net[m] -= v;
  }
  for (const p of data.payments) {
    if (p.group !== group.id) continue;
    net[p.from] += p.amount;
    net[p.to] -= p.amount;
  }
  return net;
}

/** greedy settlement: biggest debtor pays biggest creditor until everyone is at zero */
function simplify(net: Record<string, number>): Transfer[] {
  const left = Object.entries(net).map(([id, v]) => ({ id, v }));
  const out: Transfer[] = [];
  for (;;) {
    left.sort((a, b) => a.v - b.v);
    const debtor = left[0];
    const creditor = left[left.length - 1];
    if (!debtor || debtor.v >= 0 || creditor.v <= 0) return out;
    const amount = Math.min(-debtor.v, creditor.v);
    out.push({ from: debtor.id, to: creditor.id, amount });
    debtor.v += amount;
    creditor.v -= amount;
  }
}

const personOf = (data: Data, id: string): Person => data.people.find((p) => p.id === id) ?? { id, name: 'عضو' };
/** first name, keeping the two-word forms (أبو تركي، أم ريان) whole */
const first = (p: Person) => {
  const [a, b] = p.name.split(' ');
  return b && (a === 'أبو' || a === 'أم') ? `${a} ${b}` : a;
};
const initial = (p: Person) => first(p).split(' ').pop()![0];
// data persisted before the gender field existed falls back to the seed ids
const isFemale = (p: Person) => p.female ?? WOMEN.includes(p.id);
const paid = (p: Person) => (p.id !== ME && isFemale(p) ? 'دفعت' : 'دفع');
const paidBy = (p: Person, name: string) => (p.id === ME ? 'دفعت أنت' : `${paid(p)} ${name}`);
/** prefix the preposition «ل», merging it with a leading «ال» */
const toName = (name: string) => (name.startsWith('ال') ? `لل${name.slice(2)}` : `ل${name}`);
const sentence = (data: Data, t: Transfer) =>
  t.from === ME
    ? `عليك ${toName(first(personOf(data, t.to)))}`
    : t.to === ME
      ? `على ${first(personOf(data, t.from))} لك`
      : `على ${first(personOf(data, t.from))} ${toName(first(personOf(data, t.to)))}`;

/** riyals typed by hand (Latin or Arabic digits, optional thousands separators) to halalas */
const toHalalas = (v: string) => {
  let t = v
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, '.')
    .replace(/[٬،]/g, ',');
  t = /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  const n = Number(t);
  return t && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

/* ───────── small pieces ───────── */
function Face({ person }: { person: Person }) {
  return (
    <span className={x.face} aria-hidden="true">
      {initial(person)}
    </span>
  );
}

/** the bill as one bar, cut in proportion to each share; the rows next to it carry names and amounts */
function CutBar({ data, shares, payer, rest = 0 }: { data: Data; shares: Record<string, number>; payer: string; rest?: number }) {
  const cuts = Object.entries(shares).filter(([, v]) => v > 0);
  return (
    <div className={x.cut} aria-hidden="true">
      {cuts.map(([id, v]) => (
        <span key={id} className={id === payer ? x.cutPaid : undefined} style={{ flexGrow: v }}>
          {initial(personOf(data, id))}
        </span>
      ))}
      {(rest > 0 || !cuts.length) && <span className={x.cutRest} style={{ flexGrow: rest || 1 }} />}
    </div>
  );
}

function Balance({ value, mine = true, female = false }: { value: number; mine?: boolean; female?: boolean }) {
  if (value === 0) return <span className={`${x.bal} ${x.zero}`}>خالص</span>;
  return (
    <span className={`${x.bal} ${value > 0 ? x.plus : x.minus}`}>
      <small>{mine ? (value > 0 ? 'لك' : 'عليك') : value > 0 ? (female ? 'لها' : 'له') : female ? 'عليها' : 'عليه'}</small>
      <b className={x.money}>{money(Math.abs(value))}</b>
    </span>
  );
}

function Nothing({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.nothing}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function TopBar({ title, sub, back, backLabel }: { title: string; sub?: string; back: { to: string; go: () => void }; backLabel: string }) {
  return (
    <header className={x.topbar}>
      <Link to={back.to} go={back.go} className={x.back}>
        <Icon name="arrowR" size={18} />
        <span>{backLabel}</span>
      </Link>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Missing({ what, nav }: { what: string; nav: Nav }) {
  useTitle('غير موجود | قَطّة');
  return (
    <>
      <TopBar title="غير موجود" back={{ to: nav.href('home'), go: () => nav.go('home') }} backLabel="المجموعات" />
      <Nothing title={`ما لقينا ${what}`} hint="انحذف أو الرابط غلط." />
    </>
  );
}

/* ───────── home ───────── */
function Home({ data, nav, onNew }: { data: Data; nav: Nav; onNew: () => void }) {
  const [q, setQ] = useState('');
  useTitle('المجموعات | قَطّة');
  const mine = data.groups.map((g) => ({ g, net: netOf(data, g)[ME] ?? 0 }));
  const owedToMe = mine.reduce((a, m) => a + Math.max(0, m.net), 0);
  const iOwe = mine.reduce((a, m) => a + Math.max(0, -m.net), 0);
  const shown = mine.filter((m) => m.g.name.includes(q.trim()));
  const net = owedToMe - iOwe;
  return (
    <>
      <header className={x.appbar}>
        <h1 className={x.wordmark}>قَطّة</h1>
        <button type="button" className={x.ghost} onClick={onNew}>
          <Icon name="plus" size={16} />
          مجموعة جديدة
        </button>
      </header>
      <section className={x.section} aria-label="مجموعاتك">
        {data.groups.length > 0 && (
          <label className={x.search}>
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر باسم المجموعة" aria-label="ابحث في المجموعات" />
          </label>
        )}
        {!data.groups.length && <NoGroups onNew={onNew} />}
        {data.groups.length > 0 && !shown.length && (
          <Nothing
            title="ما فيه مجموعة بهذا الاسم"
            action={
              <button type="button" className={x.ghost} onClick={() => setQ('')}>امسح البحث</button>
            }
          />
        )}
        {shown.length > 0 && (
          <ul className={x.list}>
            {shown.map(({ g, net }) => (
              <li key={g.id}>
                <Link to={nav.href('group', g.id)} go={() => nav.go('group', g.id)} className={x.row}>
                  <span className={x.rowMain}>
                    <strong>{g.name}</strong>
                    <small>
                      {KINDS[g.kind]}، {members(g.members.length)}
                    </small>
                  </span>
                  <Balance value={net} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {data.groups.length > 0 && (
          <dl className={x.totals}>
            <div>
              <dt>لك</dt>
              <dd className={x.money}>{money(owedToMe)}</dd>
            </div>
            <div>
              <dt>عليك</dt>
              <dd className={x.money}>{money(iOwe)}</dd>
            </div>
            <div className={x.totalNet}>
              <dt>{net < 0 ? 'الصافي عليك' : 'الصافي لك'}</dt>
              <dd className={`${x.money} ${net > 0 ? x.plus : net < 0 ? x.minus : ''}`}>{money(Math.abs(net))}</dd>
            </div>
          </dl>
        )}
      </section>
    </>
  );
}

function NoGroups({ onNew }: { onNew: () => void }) {
  return (
    <Nothing
      title="سوّ مجموعة أول"
      action={
        <button type="button" className={x.ghost} onClick={onNew}>
          <Icon name="plus" size={16} />
          مجموعة جديدة
        </button>
      }
    />
  );
}

/* ───────── group ───────── */
function ExpenseRow({ data, e, nav }: { data: Data; e: Expense; nav: Nav }) {
  return (
    <li>
      <Link to={nav.href('expense', e.id)} go={() => nav.go('expense', e.id)} className={x.row}>
        <span className={x.rowMain}>
          <strong>{e.title}</strong>
          <small>
            {paidBy(personOf(data, e.payer), first(personOf(data, e.payer)))}، {gDate(e.date)}
          </small>
        </span>
        <b className={x.money}>{money(e.amount)}</b>
      </Link>
    </li>
  );
}

function GroupPage({ data, group, nav, onSettle, say, onDelete }: { data: Data; group: Group; nav: Nav; onSettle: (t: Transfer) => void; say: (text: string) => void; onDelete: () => void }) {
  const [copyText, setCopyText] = useState('');
  const [focus, setFocus] = useState('');
  useTitle(`${group.name} | قَطّة`);
  const net = netOf(data, group);
  const transfers = simplify(net);
  const expenses = data.expenses.filter((e) => e.group === group.id).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const shown = transfers.filter((t) => !focus || t.from === focus || t.to === focus);
  const copy = async () => {
    const full = (id: string) => (id === ME && personOf(data, id).name === 'أنت' ? 'أنا' : personOf(data, id).name);
    const text = [
      `قَطّة: ${group.name}`,
      `المجموع: ${money(total)}`,
      gDate(localToday(), { day: 'numeric', month: 'long', year: 'numeric' }),
      '',
      ...transfers.map((t) => `من ${full(t.from)} إلى ${full(t.to)}: ${money(t.amount)}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopyText('');
      say('انتسخ');
    } catch {
      setCopyText(text);
    }
  };
  return (
    <>
      <TopBar title={group.name} sub={`${KINDS[group.kind]}، ${members(group.members.length)}`} back={{ to: nav.href('home'), go: () => nav.go('home') }} backLabel="المجموعات" />
      <section className={x.section} aria-labelledby="q-who">
        <div className={x.sectionHead}>
          <h2 id="q-who">مين يدفع لمين</h2>
          {focus && (
            <button type="button" className={x.ghost} onClick={() => setFocus('')}>اعرض الكل</button>
          )}
          {transfers.length > 0 && (
            <button type="button" className={x.ghost} onClick={copy}>نسخ للواتساب</button>
          )}
        </div>
        {!transfers.length && <p className={x.note}>{expenses.length ? 'الكل خالص.' : 'ما فيه تحويلات. سجّل مصروف عشان يطلع الحساب.'}</p>}
        {transfers.length > 0 && !shown.length && <p className={x.note}>{focus !== ME && isFemale(personOf(data, focus)) ? 'خالصة، ما لها ولا عليها.' : 'خالص، ما له ولا عليه.'}</p>}
        {copyText && (
          <label className={x.copyBox}>
            <span>ما قدرنا ننسخ. حدد النص وانسخه.</span>
            <textarea readOnly rows={7} value={copyText} onFocus={(ev) => ev.currentTarget.select()} />
          </label>
        )}
        {shown.length > 0 && (
          <ul className={x.list}>
            {shown.map((t) => (
              <li key={`${t.from}-${t.to}`} className={x.row}>
                <span className={x.rowMain}>
                  <span className={x.srOnly}>{sentence(data, t)}</span>
                  <strong aria-hidden="true">
                    {first(personOf(data, t.from))} ← {first(personOf(data, t.to))}
                  </strong>
                  <b className={x.money}>{money(t.amount)}</b>
                </span>
                <button type="button" className={x.settle} onClick={() => onSettle(t)}>تسوية</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={x.section} aria-labelledby="q-bal">
        <h2 id="q-bal">أرصدة الأعضاء</h2>
        <ul className={x.list}>
          {group.members.map((m) => (
            <li key={m}>
              <button type="button" className={x.person} aria-pressed={focus === m} onClick={() => setFocus(focus === m ? '' : m)}>
                <Face person={personOf(data, m)} />
                <span className={x.rowMain}>{personOf(data, m).name}</span>
                <Balance value={net[m]} mine={m === ME} female={isFemale(personOf(data, m))} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className={x.section} aria-labelledby="q-exp">
        <div className={x.sectionHead}>
          <h2 id="q-exp">المصاريف</h2>
          <Link to={nav.href('add', group.id)} go={() => nav.go('add', group.id)} className={x.cta}>
            <Icon name="plus" size={16} />
            سجّل مصروف
          </Link>
        </div>
        {!expenses.length && <Nothing title="ما فيه مصاريف" hint="سجّل أول مصروف." />}
        {expenses.length > 0 && (
          <>
            <ul className={x.list}>
              {expenses.map((e) => (
                <ExpenseRow key={e.id} data={data} e={e} nav={nav} />
              ))}
            </ul>
            <p className={x.foot}>
              <span>المجموع</span>
              <b className={x.money}>{money(total)}</b>
            </p>
          </>
        )}
        <button type="button" className={x.remove} onClick={onDelete}>
          <Icon name="trash" size={18} />
          احذف المجموعة
        </button>
      </section>
    </>
  );
}

/* ───────── expense detail ───────── */
function ExpensePage({ data, e, group, nav, onDelete }: { data: Data; e: Expense; group: Group; nav: Nav; onDelete: () => void }) {
  useTitle(`${e.title} | قَطّة`);
  return (
    <>
      <TopBar title={e.title} sub={`${CATS[e.cat]}، ${gDate(e.date, { day: 'numeric', month: 'long', year: 'numeric' })}`} back={{ to: nav.href('group', group.id), go: () => nav.go('group', group.id) }} backLabel={group.name} />
      <div className={x.section}>
        <strong className={`${x.total} ${x.money}`}>{money(e.amount)}</strong>
        <p className={x.note}>
          {paidBy(personOf(data, e.payer), personOf(data, e.payer).name)}، التقسيم {MODES.find((m) => m.id === e.mode)?.label}
        </p>
        <CutBar data={data} shares={e.shares} payer={e.payer} />
        <ul className={x.list}>
          {Object.entries(e.shares).map(([id, v]) => (
            <li key={id} className={x.row}>
              <Face person={personOf(data, id)} />
              <span className={x.rowMain}>{personOf(data, id).name}</span>
              <b className={x.money}>{money(v)}</b>
            </li>
          ))}
        </ul>
      </div>
      <div className={x.section}>
        <Link to={nav.href('edit', e.id)} go={() => nav.go('edit', e.id)} className={x.ghost}>
          تعديل
        </Link>
        <button type="button" className={x.remove} onClick={onDelete}>
          <Icon name="trash" size={18} />
          احذف المصروف
        </button>
      </div>
    </>
  );
}

/* ───────── add expense ───────── */
/** stored halalas back to the percentages that were typed (they always add up to 100) */
function percentValues(e: Expense): Record<string, string> {
  const parts = Object.entries(e.shares).map(([id, v]) => [id, Math.round((v / e.amount) * 10000)] as [string, number]);
  const top = parts.reduce((a, b) => (b[1] > a[1] ? b : a));
  top[1] += 10000 - parts.reduce((a, p) => a + p[1], 0);
  return Object.fromEntries(parts.map(([id, v]) => [id, String(v / 100)]));
}

function AddPage({ data, initial, editing, nav, onSave }: { data: Data; initial: Group; editing?: Expense; nav: Nav; onSave: (e: Omit<Expense, 'id' | 'at'>) => void }) {
  const heading = editing ? 'تعديل المصروف' : 'مصروف جديد';
  useTitle(`${heading} | قَطّة`);
  const [groupId, setGroupId] = useState(initial.id);
  const group = data.groups.find((g) => g.id === groupId) ?? initial;
  const [title, setTitle] = useState(editing?.title ?? '');
  const [amount, setAmount] = useState(editing ? String(editing.amount / 100) : '');
  const [cat, setCat] = useState<Cat>(editing?.cat ?? 'food');
  const [payer, setPayer] = useState(editing?.payer ?? ME);
  const [date, setDate] = useState(editing?.date ?? localToday);
  const [mode, setMode] = useState<Mode>(editing?.mode ?? 'equal');
  const [skipped, setSkipped] = useState<string[]>(() => (editing ? initial.members.filter((m) => !(m in editing.shares)) : []));
  const [values, setValues] = useState<Record<string, string>>(() => {
    if (!editing || editing.mode === 'equal') return {};
    if (editing.mode === 'percent') return percentValues(editing);
    return Object.fromEntries(Object.entries(editing.shares).map(([id, v]) => [id, String(v / 100)]));
  });
  const [tried, setTried] = useState(false);

  const total = toHalalas(amount);
  const validTotal = Number.isFinite(total) && total > 0;
  const who = group.members.filter((m) => !skipped.includes(m));

  const raw = (m: string) => (values[m]?.trim() ? toHalalas(values[m]) : 0);
  const sum = who.reduce((a, m) => a + raw(m), 0); // exact: halalas; percent: hundredths of a percent
  let shares: Record<string, number> = {};
  if (validTotal && who.length) {
    if (mode === 'equal') shares = equalShares(total, who);
    else if (mode === 'exact') shares = Object.fromEntries(who.map((m) => [m, raw(m) || 0]));
    else {
      shares = Object.fromEntries(who.map((m) => [m, Math.floor((total * (raw(m) || 0)) / 10000)]));
      if (sum === 10000) {
        // hand the rounding leftovers to the people who actually have a share
        let rest = total - Object.values(shares).reduce((a, v) => a + v, 0);
        for (const m of who) {
          if (rest > 0 && raw(m) > 0) {
            shares[m] += 1;
            rest -= 1;
          }
        }
      }
    }
  }

  const splitError = !who.length
    ? 'اختر واحد على الأقل.'
    : mode === 'exact' && validTotal && sum !== total
      ? Number.isNaN(sum)
        ? 'اكتب أرقام بس.'
        : sum < total
          ? `باقي ${money(total - sum)} ما توزعت.`
          : `زايد ${money(sum - total)} عن المبلغ.`
      : mode === 'percent' && sum !== 10000
        ? Number.isNaN(sum)
          ? 'اكتب أرقام بس.'
          : sum < 10000
            ? `باقي ${(10000 - sum) / 100}% ما توزعت.`
            : `زايد ${(sum - 10000) / 100}% عن 100%.`
        : '';
  const titleError = !title.trim() ? 'اكتب وش المصروف.' : '';
  const amountError = !validTotal ? 'اكتب مبلغ أكبر من صفر.' : '';

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (titleError || amountError || splitError || !date) return;
    onSave({ group: group.id, title: title.trim(), cat, amount: total, payer, mode, shares, date });
  };
  const changeGroup = (id: string) => {
    setGroupId(id);
    setPayer(ME);
    setSkipped([]);
    setValues({});
  };

  return (
    <>
      <TopBar
        title={heading}
        back={editing ? { to: nav.href('expense', editing.id), go: () => nav.go('expense', editing.id) } : { to: nav.href('group', group.id), go: () => nav.go('group', group.id) }}
        backLabel={editing ? editing.title : group.name}
      />
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.amountBox}>
          <span>المبلغ بالريال</span>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" aria-invalid={tried && !!amountError} />
        </label>
        {tried && amountError && <p className={x.error} role="alert">{amountError}</p>}
        <label className={x.field}>
          <span>وصف المصروف</span>
          <input className={x.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: غداء في الطريق" maxLength={40} aria-invalid={tried && !!titleError} />
        </label>
        {tried && titleError && <p className={x.error} role="alert">{titleError}</p>}
        <div className={x.two}>
          <label className={x.field}>
            <span>المجموعة</span>
            <select className={x.input} value={group.id} onChange={(e) => changeGroup(e.target.value)}>
              {data.groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>مين دفع</span>
            <select className={x.input} value={payer} onChange={(e) => setPayer(e.target.value)}>
              {group.members.map((m) => (
                <option key={m} value={m}>{personOf(data, m).name}</option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>التصنيف</span>
            <select className={x.input} value={cat} onChange={(e) => setCat(e.target.value as Cat)}>
              {(Object.keys(CATS) as Cat[]).map((c) => (
                <option key={c} value={c}>{CATS[c]}</option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>التاريخ</span>
            <span className={x.dateBox}>
              <span className={`${x.input} ${x.dateShow}`} aria-hidden="true">
                {date ? gDate(date, { day: 'numeric', month: 'long', year: 'numeric' }) : 'اختر التاريخ'}
                <Icon name="calendar" size={18} />
              </span>
              <input className={x.dateNative} type="date" value={date} max={localToday()} onChange={(e) => setDate(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} />
            </span>
          </label>
        </div>
        {tried && !date && <p className={x.error} role="alert">اختر تاريخ المصروف.</p>}

        <fieldset className={x.splitter}>
          <legend>طريقة التقسيم</legend>
          <div className={x.modes}>
            {MODES.map((m) => (
              <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => { setMode(m.id); setValues({}); }}>{m.label}</button>
            ))}
          </div>
          <CutBar data={data} shares={shares} payer={payer} rest={validTotal ? total - Object.values(shares).reduce((a, v) => a + v, 0) : 0} />
          <ul>
            {group.members.map((m) => {
              const person = personOf(data, m);
              const on = !skipped.includes(m);
              return (
                <li key={m} className={on ? undefined : x.off}>
                  <label className={x.who}>
                    <input type="checkbox" checked={on} onChange={() => setSkipped((v) => (on ? [...v, m] : v.filter((i) => i !== m)))} />
                    <Face person={person} />
                    <span>{first(person)}</span>
                  </label>
                  {on && mode !== 'equal' && (
                    <input
                      className={x.shareInput}
                      inputMode="decimal"
                      placeholder={mode === 'percent' ? '%' : '0'}
                      value={values[m] ?? ''}
                      onChange={(e) => setValues((v) => ({ ...v, [m]: e.target.value }))}
                      aria-label={`${mode === 'percent' ? 'نسبة' : 'مبلغ'} ${person.name}`}
                    />
                  )}
                  <b className={x.money}>{on ? money(shares[m] ?? 0) : 'غير مشارك'}</b>
                </li>
              );
            })}
          </ul>
          <p className={splitError ? x.splitWarn : x.splitOk} aria-live="polite">
            <Icon name={splitError ? 'alert' : 'check'} size={16} />
            {splitError || (validTotal ? `توزع على ${arCount(who.length, 'شخص واحد', 'شخصين', 'أشخاص', 'شخص')}.` : 'اكتب المبلغ عشان تطلع حصة كل واحد.')}
          </p>
        </fieldset>
        <button type="submit" className={x.save}>{editing ? 'احفظ التعديل' : 'سجّل المصروف'}</button>
      </form>
    </>
  );
}

/* ───────── activity ───────── */
type Filter = 'all' | 'expense' | 'payment';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'expense', label: 'المصاريف' },
  { id: 'payment', label: 'التحويلات' },
];

function Activity({ data, nav, onUndo }: { data: Data; nav: Nav; onUndo: (p: Payment) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  useTitle('النشاط | قَطّة');
  const groupName = (id: string) => data.groups.find((g) => g.id === id)?.name ?? '';
  const items = [
    ...data.expenses.map((e) => ({
      id: e.id,
      type: 'expense' as const,
      at: e.at,
      date: e.date,
      text: `${e.payer === ME ? 'دفعت' : `${first(personOf(data, e.payer))} ${paid(personOf(data, e.payer))}`} ${e.title}`,
      group: groupName(e.group),
      amount: e.amount,
      payment: undefined as Payment | undefined,
    })),
    ...data.payments.map((p) => ({
      id: p.id,
      type: 'payment' as const,
      at: p.at,
      date: p.date,
      text: `تسوية من ${p.from === ME ? 'حسابك' : first(personOf(data, p.from))} إلى ${p.to === ME ? 'حسابك' : first(personOf(data, p.to))}`,
      group: groupName(p.group),
      amount: p.amount,
      payment: p as Payment | undefined,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  const shown = items.filter((i) => (filter === 'all' || i.type === filter) && `${i.text} ${i.group}`.includes(q.trim()));
  const days = [...new Set(shown.map((i) => i.date))];
  return (
    <>
      <header className={x.topbar}>
        <h1>النشاط</h1>
      </header>
      <div className={x.section}>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر في النشاط" aria-label="دوّر في النشاط" />
        </label>
        <div className={x.modes}>
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
          ))}
        </div>
        {!shown.length && (
          <Nothing
            title={items.length ? 'ما فيه نتائج' : 'ما صار شي'}
            action={
              items.length ? (
                <button type="button" className={x.ghost} onClick={() => { setQ(''); setFilter('all'); }}>امسح البحث والتصفية</button>
              ) : undefined
            }
          />
        )}
        {days.map((day) => (
          <div key={day}>
            <h2 className={x.day}>{gDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <ul className={x.list}>
              {shown
                .filter((i) => i.date === day)
                .map((i) => {
                  const body = (
                    <>
                      <span className={x.rowMain}>
                        <strong>{i.text}</strong>
                        <small>
                          {i.group}
                          {i.payment ? `، ${i.payment.method}` : ''}
                        </small>
                      </span>
                      <b className={x.money}>{money(i.amount)}</b>
                    </>
                  );
                  return (
                    <li key={i.id}>
                      {i.payment ? (
                        <div className={x.row}>
                          {body}
                          <button type="button" className={x.ghost} onClick={() => onUndo(i.payment!)}>إلغاء</button>
                        </div>
                      ) : (
                        <Link to={nav.href('expense', i.id)} go={() => nav.go('expense', i.id)} className={x.row}>
                          {body}
                        </Link>
                      )}
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}

/* ───────── sheets ───────── */
function SettleForm({ data, transfer, onPay }: { data: Data; transfer: Transfer; onPay: (amount: number, method: string) => void }) {
  const [value, setValue] = useState(String(transfer.amount / 100));
  const [method, setMethod] = useState(METHODS[0]);
  const amount = toHalalas(value);
  const error = !(amount > 0) ? 'اكتب مبلغ أكبر من صفر.' : amount > transfer.amount ? `زايد ${money(amount - transfer.amount)} عن المطلوب.` : '';
  return (
    <form
      className={x.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!error) onPay(amount, method);
      }}
      noValidate
    >
      <p className={x.center}>{sentence(data, transfer)}</p>
      <label className={x.field}>
        <span>المبلغ، كامل أو جزء منه</span>
        <input className={x.input} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} />
      </label>
      {error && <p className={x.error} role="alert">{error}</p>}
      <label className={x.field}>
        <span>طريقة الدفع</span>
        <select className={x.input} value={method} onChange={(e) => setMethod(e.target.value)}>
          {METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <p className={x.note}>هذا تسجيل بس، ما ينقل فلوس.</p>
      <button type="submit" className={x.save} disabled={!!error}>سجّل التحويل</button>
    </form>
  );
}

function GroupForm({ data, onCreate }: { data: Data; onCreate: (name: string, kind: Kind, members: string[], added: Person[]) => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('trip');
  const [picked, setPicked] = useState<string[]>([]);
  const [added, setAdded] = useState<Person[]>([]);
  const [friend, setFriend] = useState('');
  const [friendError, setFriendError] = useState('');
  const [female, setFemale] = useState(false);
  const [tried, setTried] = useState(false);
  const everyone = [...data.people.filter((p) => p.id !== ME), ...added];
  const newFriend = (n: string): Person => ({ id: uid(), name: n, female });
  // a name still sitting in the input counts as picked
  const typed = friend.trim();
  const known = everyone.find((p) => p.name === typed);
  const count = picked.length + (typed && !(known && picked.includes(known.id)) ? 1 : 0);
  const addFriend = () => {
    const n = friend.trim();
    if (!n) return setFriendError('اكتب الاسم.');
    if (everyone.some((p) => p.name === n)) return setFriendError('الاسم موجود في القائمة.');
    const person = newFriend(n);
    setAdded((v) => [...v, person]);
    setPicked((v) => [...v, person.id]);
    setFriend('');
    setFemale(false);
    setFriendError('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    const extra = typed && !known ? newFriend(typed) : undefined;
    const typedId = known?.id ?? extra?.id;
    const ids = typedId && !picked.includes(typedId) ? [...picked, typedId] : picked;
    if (!name.trim() || !ids.length || ids.length > 7) return;
    onCreate(name.trim(), kind, [ME, ...ids], [...added, ...(extra ? [extra] : [])].filter((p) => ids.includes(p.id)));
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>اسم المجموعة</span>
        <input className={x.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="مثال: كشتة الثمامة" />
      </label>
      {tried && !name.trim() && <p className={x.error} role="alert">اكتب اسم المجموعة.</p>}
      <div className={x.modes}>
        {(Object.keys(KINDS) as Kind[]).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{KINDS[k]}</button>
        ))}
      </div>
      <fieldset className={x.picks}>
        <legend>مين معك</legend>
        {everyone.map((p) => {
          const on = picked.includes(p.id);
          return (
            <label key={p.id} className={x.pick}>
              <input type="checkbox" checked={on} onChange={() => setPicked((v) => (on ? v.filter((i) => i !== p.id) : [...v, p.id]))} />
              <span>{p.name}</span>
            </label>
          );
        })}
      </fieldset>
      <div className={x.inline}>
        <input className={x.input} value={friend} maxLength={30} onChange={(e) => setFriend(e.target.value)} placeholder="اسم خويّك" aria-label="اسم خويّك" />
        <button type="button" className={x.ghost} onClick={addFriend}>أضف</button>
      </div>
      <label className={x.femaleBox}>
        <input type="checkbox" checked={female} onChange={(e) => setFemale(e.target.checked)} />
        الاسم لبنت
      </label>
      {friendError && <p className={x.error} role="alert">{friendError}</p>}
      {tried && !count && <p className={x.error} role="alert">اختر واحد على الأقل غيرك.</p>}
      {count > 7 && <p className={x.error} role="alert">أكثر شي 7 معك.</p>}
      <button type="submit" className={x.save}>سوّ المجموعة</button>
    </form>
  );
}

/* ───────── app ───────── */
const TABS: { id: Page; label: string; icon: IconName }[] = [
  { id: 'home', label: 'المجموعات', icon: 'users' },
  { id: 'add', label: 'مصروف جديد', icon: 'plus' },
  { id: 'activity', label: 'النشاط', icon: 'activity' },
];

export default function Qatta() {
  const { page, param, go, href } = useRoute('qatta', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [data, setData] = usePersisted<Data>('qatta:data:v2', seed);
  const [toast, say] = useToast();
  const [settle, setSettle] = useState<{ group: string; t: Transfer } | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<{ type: 'expense'; e: Expense } | { type: 'payment'; p: Payment } | { type: 'group'; g: Group } | null>(null);

  // removes the seeded records; groups and entries made here stay
  useStartBlank(() => {
    const sample = seed();
    const seededGroups = new Set(sample.groups.map((g) => g.id));
    const seededEntries = new Set([...sample.expenses, ...sample.payments].map((v) => v.id));
    setData((d) => {
      const expenses = d.expenses.filter((e) => !seededEntries.has(e.id));
      const payments = d.payments.filter((p) => !seededEntries.has(p.id));
      const used = new Set([...expenses, ...payments].map((v) => v.group));
      const groups = d.groups.filter((g) => !seededGroups.has(g.id) || used.has(g.id));
      const members = new Set([ME, ...groups.flatMap((g) => g.members)]);
      return { people: d.people.filter((p) => members.has(p.id)), groups, expenses, payments };
    });
    setSettle(null);
    setConfirm(null);
    go('home');
  });

  const group = data.groups.find((g) => g.id === param);
  const expense = data.expenses.find((e) => e.id === param);
  const addTarget = param ? group : data.groups[0];

  const pay = (amount: number, method: string) => {
    if (!settle) return;
    const payment: Payment = { id: uid(), group: settle.group, from: settle.t.from, to: settle.t.to, amount, method, date: localToday(), at: Date.now() };
    setData((d) => ({ ...d, payments: [...d.payments, payment] }));
    setSettle(null);
    say('تسجّل التحويل');
  };
  const save = (e: Omit<Expense, 'id' | 'at'>, id?: string) => {
    setData((d) => ({
      ...d,
      expenses: id ? d.expenses.map((i) => (i.id === id ? { ...e, id, at: i.at } : i)) : [...d.expenses, { ...e, id: uid(), at: Date.now() }],
    }));
    say(id ? 'انحفظ التعديل' : 'تسجّل المصروف');
    if (id) go('expense', id);
    else go('group', e.group);
  };
  const create = (name: string, kind: Kind, members: string[], added: Person[]) => {
    const id = uid();
    setData((d) => ({ ...d, people: [...d.people, ...added], groups: [{ id, name, kind, members }, ...d.groups] }));
    setCreating(false);
    say('انسوت المجموعة');
    go('group', id);
  };
  const remove = () => {
    if (!confirm) return;
    if (confirm.type === 'expense') {
      const { e } = confirm;
      go('group', e.group);
      setData((d) => ({ ...d, expenses: d.expenses.filter((i) => i.id !== e.id) }));
      say('انحذف المصروف');
    } else if (confirm.type === 'group') {
      const { id } = confirm.g;
      go('home');
      setData((d) => ({ ...d, groups: d.groups.filter((i) => i.id !== id), expenses: d.expenses.filter((i) => i.group !== id), payments: d.payments.filter((i) => i.group !== id) }));
      say('انحذفت المجموعة');
    } else {
      const { p } = confirm;
      setData((d) => ({ ...d, payments: d.payments.filter((i) => i.id !== p.id) }));
      say('انلغى التحويل');
    }
    setConfirm(null);
  };

  let view;
  if (page === 'home') view = <Home data={data} nav={nav} onNew={() => setCreating(true)} />;
  else if (page === 'activity') view = <Activity data={data} nav={nav} onUndo={(p) => setConfirm({ type: 'payment', p })} />;
  else if (page === 'group')
    view = group ? <GroupPage key={group.id} data={data} group={group} nav={nav} onSettle={(t) => setSettle({ group: group.id, t })} say={say} onDelete={() => setConfirm({ type: 'group', g: group })} /> : <Missing what="المجموعة" nav={nav} />;
  else if (page === 'add' && !data.groups.length)
    view = (
      <>
        <TopBar title="مصروف جديد" back={{ to: href('home'), go: () => go('home') }} backLabel="المجموعات" />
        <NoGroups onNew={() => setCreating(true)} />
      </>
    );
  else if (page === 'add') view = addTarget ? <AddPage key={addTarget.id} data={data} initial={addTarget} nav={nav} onSave={save} /> : <Missing what="المجموعة" nav={nav} />;
  else if (page === 'edit') {
    const owner = data.groups.find((g) => g.id === expense?.group);
    view = expense && owner ? <AddPage key={`edit-${expense.id}`} data={data} initial={owner} editing={expense} nav={nav} onSave={(e) => save(e, expense.id)} /> : <Missing what="المصروف" nav={nav} />;
  } else {
    const owner = data.groups.find((g) => g.id === expense?.group);
    view = expense && owner ? <ExpensePage data={data} e={expense} group={owner} nav={nav} onDelete={() => setConfirm({ type: 'expense', e: expense })} /> : <Missing what="المصروف" nav={nav} />;
  }

  const tab: Page = page === 'add' || page === 'activity' ? page : 'home';

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((item) => (
            <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={tab === item.id} className={x.tab}>
              <Icon name={item.icon} size={20} />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {settle && (
            <Sheet title="تسجيل تحويل" onClose={() => setSettle(null)}>
              <SettleForm data={data} transfer={settle.t} onPay={pay} />
            </Sheet>
          )}
          {creating && (
            <Sheet title="مجموعة جديدة" onClose={() => setCreating(false)}>
              <GroupForm data={data} onCreate={create} />
            </Sheet>
          )}
          {confirm && (
            <Dialog title={confirm.type === 'expense' ? 'حذف المصروف؟' : confirm.type === 'group' ? 'حذف المجموعة؟' : 'إلغاء التحويل؟'} onClose={() => setConfirm(null)}>
              <p className={x.dialogText}>
                {confirm.type === 'expense'
                  ? `ينحذف «${confirm.e.title}» ويتغير حساب المجموعة.`
                  : confirm.type === 'group'
                    ? `تنحذف «${confirm.g.name}» بكل مصاريفها وتحويلاتها.`
                    : `يرجع ${money(confirm.p.amount)} على صاحبه.`}
              </p>
              <div className={x.actions}>
                <button type="button" className={x.danger} onClick={remove}>{confirm.type === 'payment' ? 'ألغِ التحويل' : 'احذف'}</button>
                <button type="button" className={x.ghost} onClick={() => setConfirm(null)}>تراجع</button>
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
