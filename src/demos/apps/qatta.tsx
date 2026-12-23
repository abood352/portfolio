import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/reem-kufi/700.css';
import { useState, type CSSProperties, type FormEvent } from 'react';
import x from './qatta.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'group', 'expense', 'add', 'activity'] as const;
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
  color: string;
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

const KINDS: Record<Kind, { label: string; icon: IconName }> = {
  trip: { label: 'رحلة', icon: 'car' },
  flat: { label: 'سكن', icon: 'home' },
  gather: { label: 'استراحة', icon: 'sparkle' },
};
const CATS: Record<Cat, { label: string; icon: IconName }> = {
  food: { label: 'أكل وقهوة', icon: 'bag' },
  stay: { label: 'إقامة', icon: 'bed' },
  road: { label: 'مواصلات', icon: 'fuel' },
  home: { label: 'فواتير البيت', icon: 'bulb' },
  fun: { label: 'ترفيه', icon: 'star' },
};
const MODES: { id: Mode; label: string }[] = [
  { id: 'equal', label: 'بالتساوي' },
  { id: 'exact', label: 'مبالغ محددة' },
  { id: 'percent', label: 'بالنسبة' },
];
const METHODS = ['تحويل بنكي', 'نقداً', 'محفظة رقمية'];
const COLORS = ['#00695c', '#8a3b12', '#3b4a9c', '#7b2d6e', '#2f6b2a', '#9c2f45', '#245a78', '#5d4a1f'];

const WOMEN = ['reem', 'noura', 'lama'];

const equalShares = (amount: number, ids: string[]): Record<string, number> => {
  const base = Math.floor(amount / ids.length);
  const rest = amount - base * ids.length;
  return Object.fromEntries(ids.map((id, i) => [id, base + (i < rest ? 1 : 0)]));
};

function seed(): Data {
  const t = todayIso();
  const names = ['أنت', 'فيصل الحربي', 'ريم القحطاني', 'سلطان العتيبي', 'نورة الدوسري', 'ماجد الشهري', 'لمى الزهراني'];
  const ids = [ME, 'faisal', 'reem', 'sultan', 'noura', 'majed', 'lama'];
  const people = ids.map((id, i) => ({ id, name: names[i], color: COLORS[i], female: WOMEN.includes(id) }));
  const groups: Group[] = [
    { id: 'abha', name: 'طلعة أبها', kind: 'trip', members: [ME, 'faisal', 'sultan', 'majed', 'reem'] },
    { id: 'flat', name: 'شقة الملقا', kind: 'flat', members: [ME, 'faisal', 'sultan'] },
    { id: 'isti', name: 'استراحة الخميس', kind: 'gather', members: [ME, 'noura', 'lama', 'reem'] },
  ];
  let n = 0;
  const ex = (group: string, title: string, cat: Cat, riyals: number, payer: string, ago: number): Expense => {
    const g = groups.find((v) => v.id === group)!;
    n += 1;
    return { id: `x${n}`, group, title, cat, amount: riyals * 100, payer, mode: 'equal', shares: equalShares(riyals * 100, g.members), date: addDays(t, -ago), at: 1000 - ago * 20 + n };
  };
  const expenses = [
    ex('abha', 'شاليه ليلتين', 'stay', 1850, ME, 9),
    ex('abha', 'بنزين الطريق', 'road', 320, 'faisal', 9),
    ex('abha', 'عشاء مندي', 'food', 415, 'sultan', 8),
    ex('abha', 'تلفريك وتذاكر', 'fun', 500, 'majed', 8),
    ex('abha', 'فطور وقهوة', 'food', 185, 'reem', 7),
    ex('flat', 'فاتورة الكهرباء', 'home', 438, 'faisal', 6),
    ex('flat', 'اشتراك الإنترنت', 'home', 345, ME, 4),
    ex('flat', 'مقاضي الأسبوع', 'food', 267, 'sultan', 2),
    ex('isti', 'إيجار الاستراحة', 'stay', 900, 'noura', 3),
    ex('isti', 'ذبيحة وعشاء', 'food', 1240, ME, 3),
    ex('isti', 'حلا ومشروبات', 'food', 156, 'lama', 1),
  ];
  const payments: Payment[] = [{ id: 'p1', group: 'abha', from: 'reem', to: ME, amount: 20000, method: 'تحويل بنكي', date: addDays(t, -5), at: 905 }];
  return { people, groups, expenses, payments };
}

/* ───────── math ───────── */
const money = (h: number) => sar(h / 100, h % 100 ? 2 : 0);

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

const personOf = (data: Data, id: string): Person => data.people.find((p) => p.id === id) ?? { id, name: 'عضو', color: COLORS[0] };
const first = (p: Person) => p.name.split(' ')[0];
// data persisted before the gender field existed falls back to the seed ids
const isFemale = (p: Person) => p.female ?? WOMEN.includes(p.id);
const paysVerb = (p: Person) => (isFemale(p) ? 'تدفع' : 'يدفع');
const sentence = (data: Data, t: Transfer) =>
  t.from === ME
    ? `أنت تدفع إلى ${first(personOf(data, t.to))}`
    : t.to === ME
      ? `${first(personOf(data, t.from))} ${paysVerb(personOf(data, t.from))} لك`
      : `${first(personOf(data, t.from))} ${paysVerb(personOf(data, t.from))} إلى ${first(personOf(data, t.to))}`;

const toHalalas = (v: string) => {
  const n = Number(v.trim().replace(',', '.'));
  return v.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

/* ───────── small pieces ───────── */
function Face({ person, size = 36 }: { person: Person; size?: number }) {
  return (
    <span className={x.face} style={{ background: person.color, width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">{person.name.trim()[0]}</span>
  );
}

function Faces({ data, ids }: { data: Data; ids: string[] }) {
  return (
    <span className={x.faces} role="img" aria-label={ids.map((id) => personOf(data, id).name).join('، ')}>
      {ids.map((id) => (
        <Face key={id} person={personOf(data, id)} size={28} />
      ))}
    </span>
  );
}

function Balance({ value }: { value: number }) {
  if (value === 0) return <span className={`${x.bal} ${x.zero}`}>خالص</span>;
  return (
    <span className={`${x.bal} ${value > 0 ? x.plus : x.minus}`}>
      <small>{value > 0 ? 'لك' : 'عليك'}</small>
      <b className={x.money}>{money(Math.abs(value))}</b>
    </span>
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
  useTitle(`غير موجود — قَطّة`);
  return (
    <>
      <TopBar title="غير موجود" back={{ to: nav.href('home'), go: () => nav.go('home') }} backLabel="المجموعات" />
      <Empty icon="search" title={`لم نجد ${what}`} hint="ربما حُذف أو أن الرابط غير صحيح." />
    </>
  );
}

/* ───────── signature: the debt map ───────── */
const VB = 320;
const R = 112;
const NODE = 30;

function DebtMap({ data, group, transfers, focus, onFocus }: { data: Data; group: Group; transfers: Transfer[]; focus: string; onFocus: (id: string) => void }) {
  const count = group.members.length;
  const pos = new Map(
    group.members.map((id, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      return [id, { x: VB / 2 + R * Math.cos(a), y: VB / 2 + R * Math.sin(a) }];
    }),
  );
  const arrows = transfers.map((t) => {
    const a = pos.get(t.from)!;
    const b = pos.get(t.to)!;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    // bend every arrow to one side of its chord, so labels rarely collide
    const cx = mx - ((b.y - a.y) / len) * 34;
    const cy = my + ((b.x - a.x) / len) * 34;
    const trim = (p: { x: number; y: number }, gap: number) => {
      const d = Math.hypot(cx - p.x, cy - p.y);
      return { x: p.x + ((cx - p.x) / d) * gap, y: p.y + ((cy - p.y) / d) * gap };
    };
    const start = trim(a, NODE);
    const end = trim(b, NODE + 2);
    const angle = (Math.atan2(end.y - cy, end.x - cx) * 180) / Math.PI;
    return {
      ...t,
      key: `${t.from}-${t.to}`,
      d: `M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`,
      end,
      angle,
      label: { x: 0.25 * a.x + 0.5 * cx + 0.25 * b.x, y: 0.25 * a.y + 0.5 * cy + 0.25 * b.y },
      dim: focus !== '' && t.from !== focus && t.to !== focus,
    };
  });
  const describe = transfers.length ? transfers.map((t) => `${sentence(data, t)} ${money(t.amount)}`).join('، ') : 'الكل خالص';
  return (
    <div className={x.map}>
      <svg viewBox={`0 0 ${VB} ${VB}`} role="img" aria-label={`خريطة الديون: ${describe}`}>
        <circle cx={VB / 2} cy={VB / 2} r={R} className={x.ring} />
        {arrows.map((a) => (
          <g key={a.key} className={a.dim ? x.dim : x.arrow}>
            <path d={a.d} className={x.track} />
            <path d={a.d} className={x.flow} />
            <path d="M 2 0 L -10 -7 L -10 7 Z" className={x.head} transform={`translate(${a.end.x} ${a.end.y}) rotate(${a.angle})`} />
          </g>
        ))}
        {arrows.map((a) => (
          <g key={a.key} className={a.dim ? x.dim : undefined} transform={`translate(${a.label.x} ${a.label.y})`}>
            <rect x={-28} y={-11} width={56} height={22} rx={11} className={x.pill} />
            <text y={4.5} textAnchor="middle" className={x.pillText}>
              {Math.round(a.amount / 100).toLocaleString('en-US')}
            </text>
          </g>
        ))}
      </svg>
      {group.members.map((id) => {
        const p = pos.get(id)!;
        const person = personOf(data, id);
        return (
          <button
            key={id}
            type="button"
            className={x.node}
            style={{ insetInlineStart: `${(p.x / VB) * 100}%`, top: `${(p.y / VB) * 100}%` }}
            aria-pressed={focus === id}
            aria-label={`إبراز تحويلات ${person.name}`}
            onClick={() => onFocus(focus === id ? '' : id)}
          >
            <Face person={person} size={44} />
            <span>{first(person)}</span>
          </button>
        );
      })}
      {!transfers.length && (
        <div className={x.allClear}>
          <Icon name="check" size={28} />
          <strong>الكل خالص</strong>
        </div>
      )}
    </div>
  );
}

/* ───────── home ───────── */
function Home({ data, nav, onNew }: { data: Data; nav: Nav; onNew: () => void }) {
  const [q, setQ] = useState('');
  useTitle('المجموعات — قَطّة');
  const mine = data.groups.map((g) => ({ g, net: netOf(data, g)[ME] ?? 0 }));
  const owedToMe = mine.reduce((a, m) => a + Math.max(0, m.net), 0);
  const iOwe = mine.reduce((a, m) => a + Math.max(0, -m.net), 0);
  const shown = mine.filter((m) => m.g.name.includes(q.trim()));
  return (
    <>
      <header className={x.hero}>
        <p className={x.brandName}>قَطّة</p>
        <h1>
          {owedToMe - iOwe >= 0 ? 'صافي اللي لك' : 'صافي اللي عليك'}
          <strong className={x.money}>{money(Math.abs(owedToMe - iOwe))}</strong>
        </h1>
        <dl className={x.split}>
          <div>
            <dt>لك عند الربع</dt>
            <dd className={x.money}>{money(owedToMe)}</dd>
          </div>
          <div>
            <dt>عليك لهم</dt>
            <dd className={x.money}>{money(iOwe)}</dd>
          </div>
        </dl>
      </header>
      <section className={x.section} aria-labelledby="q-groups">
        <div className={x.sectionHead}>
          <h2 id="q-groups">مجموعاتك</h2>
          <button type="button" className={x.ghost} onClick={onNew}>
            <Icon name="plus" size={16} />
            مجموعة جديدة
          </button>
        </div>
        {data.groups.length > 0 && (
          <label className={x.search}>
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم المجموعة" aria-label="ابحث في المجموعات" />
          </label>
        )}
        {!data.groups.length && <Empty icon="users" title="ما عندك مجموعات بعد" hint="أنشئ مجموعة لرحلة أو سكن أو استراحة." />}
        {data.groups.length > 0 && !shown.length && (
          <Empty
            icon="search"
            title="لا توجد مجموعة بهذا الاسم"
            action={
              <button type="button" className={x.ghost} onClick={() => setQ('')}>مسح البحث</button>
            }
          />
        )}
        <ul className={x.cards}>
          {shown.map(({ g, net }) => (
            <li key={g.id}>
              <Link to={nav.href('group', g.id)} go={() => nav.go('group', g.id)} className={x.card}>
                <span className={x.kindIcon}>
                  <Icon name={KINDS[g.kind].icon} size={22} />
                </span>
                <span className={x.cardMain}>
                  <strong>{g.name}</strong>
                  <Faces data={data} ids={g.members} />
                </span>
                <Balance value={net} />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/* ───────── group ───────── */
function ExpenseRow({ data, e, nav }: { data: Data; e: Expense; nav: Nav }) {
  return (
    <li>
      <Link to={nav.href('expense', e.id)} go={() => nav.go('expense', e.id)} className={x.row}>
        <span className={x.catIcon}>
          <Icon name={CATS[e.cat].icon} size={20} />
        </span>
        <span className={x.rowMain}>
          <strong>{e.title}</strong>
          <small>
            {e.payer === ME || isFemale(personOf(data, e.payer)) ? 'دفعتها' : 'دفعها'} {e.payer === ME ? 'أنت' : first(personOf(data, e.payer))} في {gDate(e.date)}
          </small>
        </span>
        <b className={x.money}>{money(e.amount)}</b>
      </Link>
    </li>
  );
}

function GroupPage({ data, group, nav, onSettle }: { data: Data; group: Group; nav: Nav; onSettle: (t: Transfer) => void }) {
  const [focus, setFocus] = useState('');
  useTitle(`${group.name} — قَطّة`);
  const net = netOf(data, group);
  const transfers = simplify(net);
  const expenses = data.expenses.filter((e) => e.group === group.id).sort((a, b) => b.at - a.at);
  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const shown = transfers.filter((t) => !focus || t.from === focus || t.to === focus);
  return (
    <>
      <div className={x.board}>
        <TopBar title={group.name} sub={`${KINDS[group.kind].label}، مجموع المصاريف ${money(total)}`} back={{ to: nav.href('home'), go: () => nav.go('home') }} backLabel="المجموعات" />
        <DebtMap data={data} group={group} transfers={transfers} focus={focus} onFocus={setFocus} />
        <p className={x.hint}>السهم يطلع من اللي عليه ويوصل للي له. اضغط على أي اسم لإبراز تحويلاته.</p>
      </div>
      <section className={x.section} aria-labelledby="q-who">
        <div className={x.sectionHead}>
          <h2 id="q-who">مين يدفع لمين</h2>
          {focus && (
            <button type="button" className={x.ghost} onClick={() => setFocus('')}>عرض الكل</button>
          )}
        </div>
        {!transfers.length && <p className={x.note}>ما فيه تحويلات مطلوبة. أضف مصروفاً لتظهر الحسابات.</p>}
        {transfers.length > 0 && !shown.length && <p className={x.note}>هذا العضو خالص، ما له ولا عليه.</p>}
        <ul className={x.list}>
          {shown.map((t) => (
            <li key={`${t.from}-${t.to}`} className={x.transfer}>
              <Face person={personOf(data, t.from)} />
              <span className={x.rowMain}>
                <span>{sentence(data, t)}</span>
                <b className={x.money}>{money(t.amount)}</b>
              </span>
              <button type="button" className={x.settle} onClick={() => onSettle(t)}>تسوية</button>
            </li>
          ))}
        </ul>
      </section>
      <section className={x.section} aria-labelledby="q-bal">
        <h2 id="q-bal">أرصدة الأعضاء</h2>
        <ul className={x.balances}>
          {group.members.map((m) => (
            <li key={m}>
              <Face person={personOf(data, m)} size={32} />
              <span>{personOf(data, m).name}</span>
              <span className={`${x.signed} ${net[m] > 0 ? x.plus : net[m] < 0 ? x.minus : x.zero}`}>
                {net[m] === 0 ? 'خالص' : `${net[m] > 0 ? 'له' : 'عليه'} ${money(Math.abs(net[m]))}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className={x.section} aria-labelledby="q-exp">
        <div className={x.sectionHead}>
          <h2 id="q-exp">المصاريف</h2>
          <Link to={nav.href('add', group.id)} go={() => nav.go('add', group.id)} className={x.cta}>
            <Icon name="plus" size={16} />
            أضف مصروف
          </Link>
        </div>
        {!expenses.length && <Empty icon="receipt" title="ما انضافت مصاريف" hint="أول مصروف تضيفه يظهر هنا ويتحدث الرسم." />}
        <ul className={x.list}>
          {expenses.map((e) => (
            <ExpenseRow key={e.id} data={data} e={e} nav={nav} />
          ))}
        </ul>
      </section>
    </>
  );
}

/* ───────── expense detail ───────── */
function ExpensePage({ data, e, group, nav, onDelete }: { data: Data; e: Expense; group: Group; nav: Nav; onDelete: () => void }) {
  useTitle(`${e.title} — قَطّة`);
  return (
    <>
      <TopBar title={e.title} sub={`${CATS[e.cat].label}، ${gDate(e.date, { day: 'numeric', month: 'long', year: 'numeric' })}`} back={{ to: nav.href('group', group.id), go: () => nav.go('group', group.id) }} backLabel={group.name} />
      <div className={x.receipt}>
        <p>{e.payer === ME || isFemale(personOf(data, e.payer)) ? 'دفعتها' : 'دفعها'} {e.payer === ME ? 'أنت' : personOf(data, e.payer).name}</p>
        <strong className={x.money}>{money(e.amount)}</strong>
        <p>التقسيم {MODES.find((m) => m.id === e.mode)?.label}</p>
        <ul>
          {Object.entries(e.shares).map(([id, v]) => (
            <li key={id}>
              <Face person={personOf(data, id)} size={30} />
              <span>{personOf(data, id).name}</span>
              <span className={x.shareBar}>
                <i style={{ transform: `scaleX(${e.amount ? v / e.amount : 0})` }} />
              </span>
              <b className={x.money}>{money(v)}</b>
            </li>
          ))}
        </ul>
      </div>
      <div className={x.section}>
        <button type="button" className={x.remove} onClick={onDelete}>
          <Icon name="trash" size={18} />
          حذف المصروف
        </button>
      </div>
    </>
  );
}

/* ───────── add expense ───────── */
function AddPage({ data, initial, nav, onSave }: { data: Data; initial: Group; nav: Nav; onSave: (e: Omit<Expense, 'id' | 'at'>) => void }) {
  useTitle('مصروف جديد — قَطّة');
  const [groupId, setGroupId] = useState(initial.id);
  const group = data.groups.find((g) => g.id === groupId) ?? initial;
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState<Cat>('food');
  const [payer, setPayer] = useState(ME);
  const [date, setDate] = useState(todayIso);
  const [mode, setMode] = useState<Mode>('equal');
  const [skipped, setSkipped] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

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
    ? 'اختر عضواً واحداً على الأقل.'
    : mode === 'exact' && validTotal && sum !== total
      ? Number.isNaN(sum)
        ? 'اكتب أرقاماً صحيحة فقط.'
        : sum < total
          ? `باقي ${money(total - sum)} لم يتوزع.`
          : `المبالغ تزيد ${money(sum - total)} عن الإجمالي.`
      : mode === 'percent' && sum !== 10000
        ? Number.isNaN(sum)
          ? 'اكتب أرقاماً صحيحة فقط.'
          : sum < 10000
            ? `باقي ${(10000 - sum) / 100}% حتى تكمل 100%.`
            : `النسب تزيد ${(sum - 10000) / 100}% عن 100%.`
        : '';
  const titleError = !title.trim() ? 'اكتب وصفاً للمصروف.' : '';
  const amountError = !validTotal ? 'اكتب مبلغاً أكبر من صفر.' : '';

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (titleError || amountError || splitError || !date) return;
    run(() => onSave({ group: group.id, title: title.trim(), cat, amount: total, payer, mode, shares, date }));
  };
  const changeGroup = (id: string) => {
    setGroupId(id);
    setPayer(ME);
    setSkipped([]);
    setValues({});
  };

  return (
    <>
      <TopBar title="مصروف جديد" back={{ to: nav.href('group', group.id), go: () => nav.go('group', group.id) }} backLabel={group.name} />
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.amountBox}>
          <span>المبلغ بالريال</span>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" aria-invalid={tried && !!amountError} />
        </label>
        {tried && amountError && <p className={x.error} role="alert">{amountError}</p>}
        <label className={s.field}>
          <span>وصف المصروف</span>
          <input className={s.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: غداء في الطريق" maxLength={40} aria-invalid={tried && !!titleError} />
        </label>
        {tried && titleError && <p className={x.error} role="alert">{titleError}</p>}
        <div className={x.two}>
          <label className={s.field}>
            <span>المجموعة</span>
            <select className={s.input} value={group.id} onChange={(e) => changeGroup(e.target.value)}>
              {data.groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>مين دفع</span>
            <select className={s.input} value={payer} onChange={(e) => setPayer(e.target.value)}>
              {group.members.map((m) => (
                <option key={m} value={m}>{personOf(data, m).name}</option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>التصنيف</span>
            <select className={s.input} value={cat} onChange={(e) => setCat(e.target.value as Cat)}>
              {(Object.keys(CATS) as Cat[]).map((c) => (
                <option key={c} value={c}>{CATS[c].label}</option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>التاريخ</span>
            <span className={x.dateBox}>
              <span className={`${s.input} ${x.dateShow}`} aria-hidden="true">
                {date ? gDate(date, { day: 'numeric', month: 'long', year: 'numeric' }) : 'اختر التاريخ'}
                <Icon name="calendar" size={18} />
              </span>
              <input className={x.dateNative} type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} />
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
          <ul>
            {group.members.map((m) => {
              const person = personOf(data, m);
              const on = !skipped.includes(m);
              return (
                <li key={m} className={on ? undefined : x.off}>
                  <label className={x.who}>
                    <input type="checkbox" checked={on} onChange={() => setSkipped((v) => (on ? [...v, m] : v.filter((i) => i !== m)))} />
                    <Face person={person} size={30} />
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
            {splitError || (validTotal ? `التقسيم مكتمل على ${arCount(who.length, 'شخص واحد', 'شخصين', 'أشخاص', 'شخصاً')}.` : 'اكتب المبلغ لتشوف حصة كل واحد.')}
          </p>
        </fieldset>
        <button type="submit" className={x.save} disabled={pending}>{pending ? 'جارٍ الحفظ…' : 'حفظ المصروف'}</button>
      </form>
    </>
  );
}

/* ───────── activity ───────── */
type Filter = 'all' | 'expense' | 'payment';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'expense', label: 'المصاريف' },
  { id: 'payment', label: 'التسويات' },
];

function Activity({ data, nav, onUndo }: { data: Data; nav: Nav; onUndo: (p: Payment) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  useTitle('النشاط — قَطّة');
  const groupName = (id: string) => data.groups.find((g) => g.id === id)?.name ?? '';
  const items = [
    ...data.expenses.map((e) => ({
      id: e.id,
      type: 'expense' as const,
      at: e.at,
      date: e.date,
      text: `${e.payer === ME ? 'دفعت' : `${first(personOf(data, e.payer))} ${isFemale(personOf(data, e.payer)) ? 'دفعت' : 'دفع'}`} ${e.title}`,
      group: groupName(e.group),
      amount: e.amount,
      who: e.payer,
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
      who: p.from,
      payment: p as Payment | undefined,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  const shown = items.filter((i) => (filter === 'all' || i.type === filter) && `${i.text} ${i.group}`.includes(q.trim()));
  const days = [...new Set(shown.map((i) => i.date))];
  return (
    <>
      <header className={x.topbar}>
        <h1>النشاط</h1>
        <p>كل ما صار في مجموعاتك، الأحدث أولاً.</p>
      </header>
      <div className={x.section}>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في النشاط" aria-label="ابحث في النشاط" />
        </label>
        <div className={x.modes}>
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
          ))}
        </div>
        {!shown.length && (
          <Empty
            icon="activity"
            title={items.length ? 'لا توجد نتائج' : 'ما صار شي بعد'}
            action={
              items.length ? (
                <button type="button" className={x.ghost} onClick={() => { setQ(''); setFilter('all'); }}>مسح البحث والتصفية</button>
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
                .map((i) => (
                  <li key={i.id} className={`${x.feed} ${i.type === 'payment' ? x.feedPay : ''}`}>
                    <Face person={personOf(data, i.who)} />
                    <span className={x.rowMain}>
                      <strong>{i.text}</strong>
                      <small>
                        {i.group}
                        {i.payment ? `، ${i.payment.method}` : ''}
                      </small>
                      <b className={x.money}>{money(i.amount)}</b>
                    </span>
                    {i.payment ? (
                      <button type="button" className={x.ghost} onClick={() => onUndo(i.payment!)}>إلغاء</button>
                    ) : (
                      <Link to={nav.href('expense', i.id)} go={() => nav.go('expense', i.id)} className={x.ghost}>
                        التفاصيل
                      </Link>
                    )}
                  </li>
                ))}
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
  const [pending, run] = usePending();
  const amount = toHalalas(value);
  const error = !(amount > 0) ? 'اكتب مبلغاً أكبر من صفر.' : amount > transfer.amount ? `المبلغ أكبر من المطلوب ${money(transfer.amount)}.` : '';
  return (
    <form
      className={x.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!error) run(() => onPay(amount, method));
      }}
      noValidate
    >
      <div className={x.pair}>
        <Face person={personOf(data, transfer.from)} size={52} />
        <span className={x.beam} aria-hidden="true" />
        <Face person={personOf(data, transfer.to)} size={52} />
      </div>
      <p className={x.center}>{sentence(data, transfer)}</p>
      <label className={s.field}>
        <span>المبلغ المدفوع، ويمكن أن يكون جزءاً منه</span>
        <input className={s.input} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} />
      </label>
      {error && <p className={x.error} role="alert">{error}</p>}
      <label className={s.field}>
        <span>طريقة الدفع</span>
        <select className={s.input} value={method} onChange={(e) => setMethod(e.target.value)}>
          {METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <p className={x.note}>هذا تسجيل للدفعة فقط، ولا ينقل أي مبلغ.</p>
      <button type="submit" className={x.save} disabled={pending || !!error}>{pending ? 'جارٍ التسجيل…' : 'تسجيل التسوية'}</button>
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
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const everyone = [...data.people.filter((p) => p.id !== ME), ...added];
  const addFriend = () => {
    const n = friend.trim();
    if (!n) return setFriendError('اكتب اسم الصديق.');
    if (everyone.some((p) => p.name === n)) return setFriendError('هذا الاسم موجود في القائمة.');
    const person = { id: uid(), name: n, color: COLORS[(data.people.length + added.length) % COLORS.length] };
    setAdded((v) => [...v, person]);
    setPicked((v) => [...v, person.id]);
    setFriend('');
    setFriendError('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!name.trim() || !picked.length || picked.length > 7) return;
    run(() => onCreate(name.trim(), kind, [ME, ...picked], added.filter((p) => picked.includes(p.id))));
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>اسم المجموعة</span>
        <input className={s.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="مثال: كشتة الثمامة" />
      </label>
      {tried && !name.trim() && <p className={x.error} role="alert">اكتب اسماً للمجموعة.</p>}
      <div className={x.modes}>
        {(Object.keys(KINDS) as Kind[]).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{KINDS[k].label}</button>
        ))}
      </div>
      <div className={x.chips}>
        {everyone.map((p) => {
          const on = picked.includes(p.id);
          return (
            <button key={p.id} type="button" aria-pressed={on} style={{ '--chip': p.color } as CSSProperties} onClick={() => setPicked((v) => (on ? v.filter((i) => i !== p.id) : [...v, p.id]))}>
              {on && <Icon name="check" size={14} />}
              {p.name}
            </button>
          );
        })}
      </div>
      <div className={x.inline}>
        <input className={s.input} value={friend} maxLength={30} onChange={(e) => setFriend(e.target.value)} placeholder="اسم صديق جديد" aria-label="اسم صديق جديد" />
        <button type="button" className={x.ghost} onClick={addFriend}>إضافة</button>
      </div>
      {friendError && <p className={x.error} role="alert">{friendError}</p>}
      {tried && !picked.length && <p className={x.error} role="alert">اختر صديقاً واحداً على الأقل.</p>}
      {picked.length > 7 && <p className={x.error} role="alert">الحد الأقصى 7 أصدقاء معك.</p>}
      <button type="submit" className={x.save} disabled={pending}>{pending ? 'جارٍ الإنشاء…' : 'إنشاء المجموعة'}</button>
    </form>
  );
}

/* ───────── app ───────── */
export default function Qatta() {
  const { page, param, go, href } = useRoute('qatta', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [data, setData] = usePersisted<Data>('qatta:data', seed);
  const [toast, say] = useToast();
  const [settle, setSettle] = useState<{ group: string; t: Transfer } | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<{ type: 'expense'; e: Expense } | { type: 'payment'; p: Payment } | null>(null);

  const group = data.groups.find((g) => g.id === param);
  const expense = data.expenses.find((e) => e.id === param);
  const addTarget = param ? group : data.groups[0];

  const pay = (amount: number, method: string) => {
    if (!settle) return;
    const payment: Payment = { id: uid(), group: settle.group, from: settle.t.from, to: settle.t.to, amount, method, date: todayIso(), at: Date.now() };
    setData((d) => ({ ...d, payments: [...d.payments, payment] }));
    setSettle(null);
    say('تم تسجيل التسوية وتحديث الأرصدة');
  };
  const save = (e: Omit<Expense, 'id' | 'at'>) => {
    setData((d) => ({ ...d, expenses: [...d.expenses, { ...e, id: uid(), at: Date.now() }] }));
    say('تم حفظ المصروف');
    go('group', e.group);
  };
  const create = (name: string, kind: Kind, members: string[], added: Person[]) => {
    const id = uid();
    setData((d) => ({ ...d, people: [...d.people, ...added], groups: [{ id, name, kind, members }, ...d.groups] }));
    setCreating(false);
    say('تم إنشاء المجموعة');
    go('group', id);
  };
  const remove = () => {
    if (!confirm) return;
    if (confirm.type === 'expense') {
      const { e } = confirm;
      go('group', e.group);
      setData((d) => ({ ...d, expenses: d.expenses.filter((i) => i.id !== e.id) }));
      say('تم حذف المصروف');
    } else {
      const { p } = confirm;
      setData((d) => ({ ...d, payments: d.payments.filter((i) => i.id !== p.id) }));
      say('تم إلغاء التسوية');
    }
    setConfirm(null);
  };

  let view;
  if (page === 'home') view = <Home data={data} nav={nav} onNew={() => setCreating(true)} />;
  else if (page === 'activity') view = <Activity data={data} nav={nav} onUndo={(p) => setConfirm({ type: 'payment', p })} />;
  else if (page === 'group')
    view = group ? <GroupPage key={group.id} data={data} group={group} nav={nav} onSettle={(t) => setSettle({ group: group.id, t })} /> : <Missing what="المجموعة" nav={nav} />;
  else if (page === 'add') view = addTarget ? <AddPage key={addTarget.id} data={data} initial={addTarget} nav={nav} onSave={save} /> : <Missing what="المجموعة" nav={nav} />;
  else {
    const owner = data.groups.find((g) => g.id === expense?.group);
    view = expense && owner ? <ExpensePage data={data} e={expense} group={owner} nav={nav} onDelete={() => setConfirm({ type: 'expense', e: expense })} /> : <Missing what="المصروف" nav={nav} />;
  }

  const tab: Page = page === 'add' || page === 'activity' ? page : 'home';

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.wordmark}>قَطّة</p>
          <p>قسّم مصاريف الرحلة والسكن والاستراحة، واعرف مين يدفع لمين بأقل عدد من التحويلات.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tab}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'home', label: 'المجموعات', icon: 'users' },
            { id: 'add', label: 'مصروف جديد', icon: 'plus' },
            { id: 'activity', label: 'النشاط', icon: 'activity' },
          ]}
        />
      }
      overlay={
        <>
          {settle && (
            <Sheet title="تسوية" onClose={() => setSettle(null)}>
              <SettleForm data={data} transfer={settle.t} onPay={pay} />
            </Sheet>
          )}
          {creating && (
            <Sheet title="مجموعة جديدة" onClose={() => setCreating(false)}>
              <GroupForm data={data} onCreate={create} />
            </Sheet>
          )}
          {confirm && (
            <Dialog title={confirm.type === 'expense' ? 'حذف المصروف؟' : 'إلغاء التسوية؟'} onClose={() => setConfirm(null)}>
              <p className={x.dialogText}>
                {confirm.type === 'expense' ? `سيُحذف «${confirm.e.title}» وتُعاد حسابات المجموعة.` : `سيرجع مبلغ ${money(confirm.p.amount)} إلى الديون المفتوحة.`}
              </p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={remove}>{confirm.type === 'expense' ? 'نعم، احذف' : 'نعم، ألغِ التسوية'}</button>
                <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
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
