import '@fontsource/el-messiri/500.css';
import '@fontsource/el-messiri/700.css';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import { arCount, Empty, gDate, hijri, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { CountUp, Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './amlak.module.css';

/* ───────── النموذج البياني ───────── */
const pages = ['buildings', 'unit', 'contracts', 'rent', 'maintenance'] as const;
type Page = (typeof pages)[number];
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;

interface Building { id: string; name: string; place: string; floors: number; perFloor: number; wall: string; rent: number }
interface Unit { id: string; b: Building; number: number; floor: number; rooms: number; area: number; rent: number }
interface Payment { id: string; due: string; amount: number; paidOn?: string; method?: string; remindedOn?: string }
interface Contract { id: string; unitId: string; tenant: string; phone: string; start: string; months: number; annual: number; every: number; payments: Payment[]; endedOn?: string }
interface Ticket { id: string; unitId: string; category: string; text: string; urgent: boolean; created: string; tech?: string; closedOn?: string; cost?: number }
interface Reading { date: string; elec: number; water: number }
type Status = 'occupied' | 'vacant' | 'late' | 'maint';
type Modal =
  | { kind: 'pay' | 'remind'; contractId: string; paymentId: string }
  | { kind: 'renew' | 'end'; contractId: string }
  | { kind: 'close'; ticketId: string }
  | { kind: 'ticket' };

const buildings: Building[] = [
  { id: 'nakheel', name: 'عمارة النخيل', place: 'حي الملقا، الرياض', floors: 4, perFloor: 4, wall: '#ead3b4', rent: 42000 },
  { id: 'ward', name: 'عمارة الورد', place: 'حي الشاطئ، جدة', floors: 3, perFloor: 3, wall: '#f0dfc6', rent: 36000 },
  { id: 'waha', name: 'عمارة الواحة', place: 'حي الفيصلية، الدمام', floors: 5, perFloor: 3, wall: '#e3c7a6', rent: 30000 },
];
const units: Unit[] = buildings.flatMap((b) =>
  Array.from({ length: b.floors * b.perFloor }, (_, i) => {
    const floor = Math.floor(i / b.perFloor) + 1;
    const pos = (i % b.perFloor) + 1;
    const rooms = 2 + ((pos + floor) % 3);
    return { id: `${b.id}-${floor}0${pos}`, b, number: floor * 100 + pos, floor, rooms, area: 70 + rooms * 22 + pos * 3, rent: b.rent + (rooms - 2) * 6000 };
  }),
);
const unitById = new Map(units.map((u) => [u.id, u]));
const unitName = (u: Unit) => `وحدة ${u.number}، ${u.b.name}`;

const statusInfo: Record<Status, { label: string; tone: Tone }> = {
  occupied: { label: 'مؤجرة', tone: 'ok' },
  vacant: { label: 'شاغرة', tone: 'info' },
  late: { label: 'متأخرة السداد', tone: 'bad' },
  maint: { label: 'تحت الصيانة', tone: 'warn' },
};
const everyLabel: Record<number, string> = { 1: 'شهرياً', 3: 'كل 3 أشهر', 6: 'كل 6 أشهر', 12: 'دفعة سنوية' };
const methods = ['تحويل بنكي', 'بطاقة بنكية', 'نقداً', 'شيك'];
const technicians = ['ماجد العنزي، سباكة', 'سالم الدوسري، كهرباء', 'فهد الشهري، تكييف', 'نايف القحطاني، أعمال عامة'];
const categories = ['سباكة', 'كهرباء', 'تكييف', 'أبواب ونوافذ', 'أخرى'];

/* ───────── التواريخ والحسابات ───────── */
function addMonths(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
const endOf = (c: { start: string; months: number }) => addDays(addMonths(c.start, c.months), -1);
/** The end date to show: a renewed contract stores the day after its term. */
const shownEnd = (c: Contract) => (c.endedOn && c.endedOn !== addDays(endOf(c), 1) ? c.endedOn : endOf(c));
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

function schedule(start: string, months: number, annual: number, every: number): Payment[] {
  const count = Math.max(1, Math.round(months / every));
  const total = Math.round((annual * months) / 12);
  const part = Math.floor(total / count);
  return Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, due: addMonths(start, i * every), amount: i === count - 1 ? total - part * (count - 1) : part }));
}

/** A renewed contract carries `endedOn` = the renewal's start and keeps running until that day. */
const isEnded = (c: Contract) => !!c.endedOn && c.endedOn <= todayIso();
const isUpcoming = (c: Contract) => !isEnded(c) && c.start > todayIso();
/** The contract running today. */
const currentContract = (contracts: Contract[], unitId: string) => contracts.find((c) => c.unitId === unitId && !isEnded(c) && !isUpcoming(c));
/** The running contract, or else one booked to start later: either blocks a new contract. */
const openContract = (contracts: Contract[], unitId: string) => currentContract(contracts, unitId) ?? contracts.find((c) => c.unitId === unitId && !isEnded(c));
const isLate = (p: Payment) => !p.paidOn && p.due < todayIso();

function statusOf(unitId: string, contracts: Contract[], tickets: Ticket[]): Status {
  const current = currentContract(contracts, unitId);
  if (current && contracts.some((c) => c.unitId === unitId && c.tenant === current.tenant && c.payments.some(isLate))) return 'late';
  if (tickets.some((t) => t.unitId === unitId && !t.closedOn)) return 'maint';
  return current ? 'occupied' : 'vacant';
}

/* ───────── البيانات الأولية (نسبية إلى اليوم) ───────── */
const tenants = [
  'عبدالله العتيبي', 'سارة القحطاني', 'محمد الشمري', 'نورة الدوسري', 'خالد الحربي', 'ريم الزهراني', 'فيصل المطيري', 'هند الغامدي',
  'سلطان السبيعي', 'العنود الرشيد', 'تركي البقمي', 'لمى العسيري', 'بندر الخالدي', 'أمل الشهراني', 'ياسر العمري', 'دلال الفهد',
  'مشعل الرويلي', 'غادة اليامي', 'أنس الجهني', 'شهد المالكي', 'وليد الثبيتي', 'منيرة العجمي', 'راكان السهلي', 'جواهر البلوي',
  'عمر الحازمي', 'رهف النفيعي', 'ناصر الصاعدي', 'ابتسام الأحمدي', 'حمد القرني', 'لينا الشريف', 'صالح الزامل',
];
const vacantSeed = new Set(['nakheel-202', 'nakheel-404', 'ward-103', 'ward-302', 'waha-201', 'waha-403', 'waha-503']);
const lateSeed = new Set(['nakheel-103', 'ward-201', 'waha-302']);

function seedContracts(): Contract[] {
  const today = todayIso();
  return units
    .filter((u) => !vacantSeed.has(u.id))
    .map((u, i) => {
      const age = u.id === 'nakheel-101' ? 330 : 25 + ((i * 37) % 280);
      const start = addDays(today, -age);
      const every = [3, 6, 1][i % 3];
      const payments = schedule(start, 12, u.rent, every);
      const due = payments.filter((p) => p.due < today);
      due.forEach((p, k) => {
        if (lateSeed.has(u.id) && k === due.length - 1) return;
        const paid = addDays(p.due, i % 4);
        p.paidOn = paid > today ? today : paid;
        p.method = methods[i % 3];
      });
      return { id: `C-${1001 + i}`, unitId: u.id, tenant: tenants[i % tenants.length], phone: `05${String(31204567 + i * 2718281).slice(0, 8)}`, start, months: 12, annual: u.rent, every, payments };
    });
}
function seedTickets(): Ticket[] {
  const today = todayIso();
  return [
    { id: 'T-301', unitId: 'nakheel-302', category: 'تكييف', text: 'مكيف غرفة المعيشة لا يبرّد منذ يومين', urgent: true, created: addDays(today, -2) },
    { id: 'T-302', unitId: 'ward-202', category: 'سباكة', text: 'تسريب ماء تحت مغسلة المطبخ', urgent: false, created: addDays(today, -4), tech: technicians[0] },
    { id: 'T-303', unitId: 'waha-503', category: 'أبواب ونوافذ', text: 'استبدال قفل الباب الرئيسي قبل التأجير', urgent: false, created: addDays(today, -6) },
    { id: 'T-298', unitId: 'waha-101', category: 'كهرباء', text: 'تعطل مفتاح الإنارة في المدخل', urgent: false, created: addDays(today, -20), tech: technicians[1], closedOn: addDays(today, -18), cost: 138 },
  ];
}
function readingsFor(unitId: string, extra: Reading[]): Reading[] {
  const n = units.findIndex((u) => u.id === unitId);
  let elec = 4200 + n * 310;
  let water = 180 + n * 14;
  const base = Array.from({ length: 6 }, (_, i) => {
    elec += 260 + ((n * 53 + i * 97) % 240);
    water += 9 + ((n * 7 + i * 5) % 9);
    return { date: addMonths(todayIso(), i - 6), elec, water };
  });
  return [...base, ...extra];
}

/* ───────── قطع مشتركة ───────── */
function DateBoth({ iso }: { iso: string }) {
  return (
    <span className={x.date}>
      <span>{longDate(iso)}</span>
      <small>{hijri(iso)}</small>
    </span>
  );
}

function NotFound({ what, href, go }: { what: string; href: Href; go: Go }) {
  return (
    <>
      <h1 className={x.title}>{what}</h1>
      <Empty
        icon="building"
        title="لم نجد ما تبحث عنه"
        hint="ربما تغيّر الرابط أو أعيدت البيانات."
        action={<Link className={s.btnPrimary} to={href('buildings')} go={() => go('buildings')}>العودة إلى العمائر</Link>}
      />
    </>
  );
}

function PayRow({ c, p, onModal, href, go, showUnit = true }: { c: Contract; p: Payment; onModal: (m: Modal) => void; href: Href; go: Go; showUnit?: boolean }) {
  const u = unitById.get(c.unitId)!;
  const late = isLate(p);
  return (
    <li className={x.payRow}>
      <div className={s.grow}>
        {showUnit ? (
          <>
            <Link className={x.rowTitle} to={href('unit', u.id)} go={() => go('unit', u.id)}>{c.tenant}</Link>
            <small>{unitName(u)}</small>
          </>
        ) : (
          <DateBoth iso={p.due} />
        )}
        {showUnit && <small>الاستحقاق {longDate(p.due)}، {hijri(p.due)}</small>}
        {p.paidOn && <small>دُفعت {longDate(p.paidOn)} ({p.method})</small>}
        {p.remindedOn && !p.paidOn && <small>أُرسل تذكير {longDate(p.remindedOn)}</small>}
      </div>
      <strong className={x.amount}>{sar(p.amount)}</strong>
      <Tag t={p.paidOn ? 'ok' : late ? 'bad' : 'info'}>{p.paidOn ? 'مسددة' : late ? 'متأخرة' : 'قادمة'}</Tag>
      {!p.paidOn && (
        <div className={s.row}>
          {late && (
            <button type="button" className={`${s.btn} ${x.touch}`} onClick={() => onModal({ kind: 'remind', contractId: c.id, paymentId: p.id })}>تذكير</button>
          )}
          <button type="button" className={`${s.btnPrimary} ${x.touch}`} onClick={() => onModal({ kind: 'pay', contractId: c.id, paymentId: p.id })}>تسجيل دفعة</button>
        </div>
      )}
    </li>
  );
}

/* ───────── واجهة العمارة ───────── */
const CW = 74;
const CH = 86;

function Facade({ b, contracts, tickets, filter, focus, href, go }: { b: Building; contracts: Contract[]; tickets: Ticket[]; filter: Status | null; focus: string; href: Href; go: Go }) {
  const w = b.perFloor * CW + 32;
  const h = b.floors * CH + 118;
  const teeth = Math.floor(w / 22);
  const tw = w / teeth;
  const list = units.filter((u) => u.b.id === b.id);
  return (
    <svg className={x.facade} viewBox={`0 0 ${w} ${h}`} style={{ maxWidth: w * 1.15 }} role="group" aria-label={`واجهة ${b.name}`}>
      <defs>
        <pattern id={`${b.id}-late`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="9" height="9" fill="#a6512f" />
          <rect width="3" height="9" fill="#f6d8c4" />
        </pattern>
        <pattern id={`${b.id}-maint`} width="9" height="9" patternUnits="userSpaceOnUse">
          <rect width="9" height="9" fill="#e0a83a" />
          <circle cx="4.5" cy="4.5" r="1.9" fill="#3a2a1f" />
        </pattern>
      </defs>
      {Array.from({ length: teeth }, (_, i) => (
        <path key={i} d={`M${i * tw} 30 L${i * tw + tw / 2} 8 L${(i + 1) * tw} 30Z`} fill="#a6512f" />
      ))}
      <rect y="30" width={w} height={h - 30} fill={b.wall} />
      <rect y="30" width={w} height="8" fill="#a6512f" />
      {Array.from({ length: Math.floor((w - 24) / 20) }, (_, i) => (
        <path key={i} d={`M${16 + i * 20} 54 l5 -9 l5 9Z`} fill="#8a4127" />
      ))}
      {list.map((u) => {
        const st = statusOf(u.id, contracts, tickets);
        const col = (u.number % 100) - 1;
        const left = w - 16 - (col + 1) * CW;
        const top = 62 + (b.floors - u.floor) * CH;
        const fill = st === 'late' ? `url(#${b.id}-late)` : st === 'maint' ? `url(#${b.id}-maint)` : st === 'occupied' ? '#3f5a3c' : '#fffaf3';
        return (
          <a
            key={u.id}
            href={href('unit', u.id)}
            className={`${x.win} ${filter && filter !== st ? x.dim : ''} ${focus === u.id ? x.fresh : ''}`}
            aria-label={`وحدة ${u.number}، ${statusInfo[st].label}`}
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              go('unit', u.id);
            }}
          >
            <rect x={left + 3} y={top} width={CW - 6} height={CH - 4} rx="4" fill="transparent" className={x.hit} />
            <path d={`M${left + 14} ${top + 9} L${left + CW / 2} ${top + 1} L${left + CW - 14} ${top + 9}Z`} fill="#8a4127" />
            <rect x={left + 14} y={top + 11} width="46" height="52" fill={fill} stroke="#6b3a22" strokeWidth="3" strokeDasharray={st === 'vacant' ? '6 4' : undefined} />
            {st === 'occupied' && <path d={`M${left + 37} ${top + 11}v52M${left + 14} ${top + 33}h46`} stroke="#f3e9dc" strokeWidth="2.5" />}
            {st !== 'occupied' && (
              <g>
                <circle cx={left + 37} cy={top + 37} r="11" fill="#fffaf3" stroke="#6b3a22" strokeWidth="1.5" />
                <text x={left + 37} y={top + 42} textAnchor="middle" className={x.glyph}>{st === 'late' ? '!' : st === 'maint' ? '×' : '+'}</text>
              </g>
            )}
            <rect x={left + 11} y={top + 63} width="52" height="4" fill="#6b3a22" />
            <text x={left + CW / 2} y={top + 79} textAnchor="middle" className={x.plate}>{u.number}</text>
          </a>
        );
      })}
      <path d={`M${w / 2 - 22} ${h} v-30 q22 -26 44 0 v30Z`} fill="#3f5a3c" stroke="#6b3a22" strokeWidth="3" />
      <circle cx={w / 2 + 12} cy={h - 17} r="2.5" fill="#f3e9dc" />
    </svg>
  );
}

function BuildingsPage({ contracts, tickets, focus, href, go }: { contracts: Contract[]; tickets: Ticket[]; focus: string; href: Href; go: Go }) {
  const [filter, setFilter] = useState<Status | null>(null);
  const counts: Record<Status, number> = { occupied: 0, vacant: 0, late: 0, maint: 0 };
  for (const u of units) counts[statusOf(u.id, contracts, tickets)]++;
  const fresh = unitById.get(focus);
  return (
    <>
      <header className={x.head}>
        <div>
          <h1 className={x.title}>العمائر</h1>
          <p>كل نافذة وحدة. اضغط عليها لترى المستأجر والعقد.</p>
        </div>
        <Link className={`${s.btnPrimary} ${x.touch}`} to={href('contracts', 'new')} go={() => go('contracts', 'new')}>
          <Icon name="plus" size={18} /> عقد جديد
        </Link>
      </header>
      {fresh && (
        <p className={x.notice} role="status">
          {unitName(fresh)}: الحالة الآن «{statusInfo[statusOf(fresh.id, contracts, tickets)].label}»، والنافذة محددة في الواجهة.
        </p>
      )}
      <div className={x.legend} role="group" aria-label="تصفية الوحدات حسب الحالة">
        {(Object.keys(statusInfo) as Status[]).map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(filter === k ? null : k)}>
            <i className={`${x.swatch} ${x[k]}`} aria-hidden="true" />
            {statusInfo[k].label}
            <b className={s.num}>{counts[k]}</b>
          </button>
        ))}
      </div>
      <div className={x.street}>
        {buildings.map((b) => (
          <section key={b.id} className={x.lot}>
            <Facade b={b} contracts={contracts} tickets={tickets} filter={filter} focus={focus} href={href} go={go} />
            <div className={x.sign}>
              <h2>{b.name}</h2>
              <p>{b.place}</p>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

/* ───────── صفحة الوحدة ───────── */
function UnitPage({ unit, contracts, tickets, extra, addReading, onModal, href, go }: {
  unit: Unit; contracts: Contract[]; tickets: Ticket[]; extra: Reading[]; addReading: (r: Reading) => void; onModal: (m: Modal) => void; href: Href; go: Go;
}) {
  const c = openContract(contracts, unit.id);
  const st = statusOf(unit.id, contracts, tickets);
  const own = contracts.filter((k) => k.unitId === unit.id);
  const debts = own.filter((k) => k !== c).flatMap((k) => k.payments.filter((p) => !p.paidOn && (isEnded(k) || isLate(p))).map((p) => ({ k, p })));
  const mine = tickets.filter((t) => t.unitId === unit.id);
  const readings = readingsFor(unit.id, extra);
  const use = readings.slice(1).map((r, i) => ({ date: r.date, v: r.elec - readings[i].elec })).slice(-6);
  const max = Math.max(1, ...use.map((u) => u.v));
  const last = readings[readings.length - 1];
  const [elec, setElec] = useState('');
  const [water, setWater] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = Number(elec);
    const b = Number(water);
    if (!elec || !water || !(a >= last.elec) || !(b >= last.water)) {
      setError(`أدخل قراءتين لا تقلان عن السابقة: الكهرباء ${last.elec} والماء ${last.water}.`);
      return;
    }
    setError('');
    run(() => {
      addReading({ date: todayIso(), elec: a, water: b });
      setElec('');
      setWater('');
    });
  };

  return (
    <>
      <header className={x.head}>
        <div>
          <Link className={x.back} to={href('buildings')} go={() => go('buildings')}>
            <Icon name="arrowR" size={16} /> العمائر
          </Link>
          <h1 className={x.title}>{unitName(unit)}</h1>
          <p>{unit.b.place}، الدور {unit.floor}، {arCount(unit.rooms, 'غرفة واحدة', 'غرفتان', 'غرف', 'غرفة')}، {unit.area} م²</p>
        </div>
        <Tag t={statusInfo[st].tone}>{statusInfo[st].label}</Tag>
      </header>

      <div className={x.columns}>
        <section className={x.panel}>
          <h2>المستأجر والعقد</h2>
          {c ? (
            <>
              <dl className={x.facts}>
                <div><dt>المستأجر</dt><dd>{c.tenant}</dd></div>
                <div><dt>الجوال</dt><dd className={s.num}>{c.phone}</dd></div>
                <div><dt>بداية العقد</dt><dd><DateBoth iso={c.start} /></dd></div>
                <div><dt>نهاية العقد</dt><dd><DateBoth iso={endOf(c)} /></dd></div>
                <div><dt>الإيجار السنوي</dt><dd>{sar(c.annual)}</dd></div>
                <div><dt>طريقة السداد</dt><dd>{everyLabel[c.every]}</dd></div>
              </dl>
              {c.endedOn && <p className={x.hint}>جُدد العقد، ويبدأ العقد الجديد {longDate(c.endedOn)}.</p>}
              <Link className={`${s.btn} ${x.touch}`} to={href('contracts')} go={() => go('contracts')}>تجديد أو إنهاء العقد</Link>
            </>
          ) : (
            <Empty icon="door" title="الوحدة بلا عقد" hint={`الإيجار المقترح ${sar(unit.rent)} سنوياً.`}
              action={<Link className={`${s.btnPrimary} ${x.touch}`} to={href('contracts', unit.id)} go={() => go('contracts', unit.id)}>إنشاء عقد لهذه الوحدة</Link>} />
          )}
        </section>

        <section className={x.panel}>
          <h2>جدول الدفعات</h2>
          {c || debts.length ? (
            <ul className={x.list}>
              {debts.map(({ k, p }) => <PayRow key={k.id + p.id} c={k} p={p} onModal={onModal} href={href} go={go} />)}
              {c?.payments.map((p) => <PayRow key={p.id} c={c} p={p} onModal={onModal} href={href} go={go} showUnit={false} />)}
            </ul>
          ) : (
            <p className={x.hint}>يتولد الجدول تلقائياً عند إنشاء العقد.</p>
          )}
        </section>

        <section className={x.panel}>
          <h2>العدادات</h2>
          <p className={x.hint}>
            آخر قراءة {longDate(last.date)}: الكهرباء <span className={s.num}>{last.elec}</span> ك.و.س، الماء <span className={s.num}>{last.water}</span> م³
          </p>
          <svg className={x.chart} viewBox="0 0 300 130" role="img" aria-label={`استهلاك الكهرباء لآخر 6 قراءات: ${use.map((u) => u.v).join('، ')} كيلو واط ساعة`}>
            {use.map((u, i) => {
              const bar = (u.v / max) * 82;
              return (
                <g key={i}>
                  <rect x={i * 50 + 12} y={104 - bar} width="26" height={bar} rx="3" fill={i === use.length - 1 ? '#a6512f' : '#3f5a3c'} />
                  <text x={i * 50 + 25} y={98 - bar} textAnchor="middle">{u.v}</text>
                  <text x={i * 50 + 25} y="122" textAnchor="middle">{gDate(u.date, { day: 'numeric', month: 'numeric' })}</text>
                </g>
              );
            })}
          </svg>
          <form className={s.stack} onSubmit={submit} noValidate>
            <div className={s.formGrid}>
              <label className={s.field}><span>قراءة الكهرباء</span><input className={s.input} inputMode="numeric" value={elec} onChange={(e) => setElec(e.target.value.replace(/\D/g, ''))} /></label>
              <label className={s.field}><span>قراءة الماء</span><input className={s.input} inputMode="numeric" value={water} onChange={(e) => setWater(e.target.value.replace(/\D/g, ''))} /></label>
              <button className={`${s.btn} ${x.touch}`} disabled={pending}>{pending ? 'جارٍ الحفظ…' : 'حفظ القراءة'}</button>
            </div>
            {error && <p className={x.error} role="alert">{error}</p>}
          </form>
        </section>

        <section className={x.panel}>
          <h2>طلبات الصيانة</h2>
          {mine.length ? (
            <ul className={x.list}>
              {mine.map((t) => (
                <li key={t.id} className={x.payRow}>
                  <div className={s.grow}><strong>{t.category}</strong><small>{t.text}</small></div>
                  <Tag t={t.closedOn ? 'ok' : 'warn'}>{t.closedOn ? 'مغلق' : t.tech ? 'قيد التنفيذ' : 'جديد'}</Tag>
                </li>
              ))}
            </ul>
          ) : (
            <p className={x.hint}>لا توجد طلبات لهذه الوحدة.</p>
          )}
          <Link className={`${s.btn} ${x.touch}`} to={href('maintenance', unit.id)} go={() => go('maintenance', unit.id)}>طلب صيانة</Link>
        </section>
      </div>
    </>
  );
}

/* ───────── معالج العقد الجديد ───────── */
function Wizard({ preset, contracts, onCreate, href, go }: { preset: string; contracts: Contract[]; onCreate: (c: Contract) => void; href: Href; go: Go }) {
  const free = units.filter((u) => !openContract(contracts, u.id));
  const initial = free.find((u) => u.id === preset);
  const [step, setStep] = useState(0);
  const [unitId, setUnitId] = useState(initial?.id ?? '');
  const [tenant, setTenant] = useState('');
  const [phone, setPhone] = useState('');
  const [start, setStart] = useState(todayIso());
  const [months, setMonths] = useState(12);
  const [every, setEvery] = useState(3);
  const [annual, setAnnual] = useState(initial ? String(initial.rent) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const unit = unitById.get(unitId);
  const rows = step === 2 ? schedule(start, months, Number(annual), every) : [];

  const next = (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (step === 0) {
      if (!unit) found.unit = 'اختر وحدة شاغرة.';
      if (tenant.trim().split(/\s+/).length < 2) found.tenant = 'اكتب اسم المستأجر الأول والأخير.';
      if (!/^05\d{8}$/.test(phone)) found.phone = 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام.';
    }
    if (step === 1) {
      if (!start) found.start = 'حدد تاريخ البداية.';
      if (!(Number(annual) >= 5000)) found.annual = 'أدخل إيجاراً سنوياً لا يقل عن 5,000.';
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    if (step < 2) {
      setStep(step + 1);
      return;
    }
    run(() => onCreate({ id: `C-${uid()}`, unitId, tenant: tenant.trim(), phone, start, months, annual: Number(annual), every, payments: schedule(start, months, Number(annual), every) }));
  };
  const err = (k: string) => errors[k] && <em className={x.error} role="alert">{errors[k]}</em>;

  return (
    <>
      <header className={x.head}>
        <div>
          <Link className={x.back} to={href('contracts')} go={() => go('contracts')}><Icon name="arrowR" size={16} /> العقود</Link>
          <h1 className={x.title}>عقد إيجار جديد</h1>
          <p>ثلاث خطوات، ثم يتولد جدول الدفعات.</p>
        </div>
      </header>
      <ol className={x.steps}>
        {['الوحدة والمستأجر', 'المدة والمبلغ', 'جدول الدفعات'].map((l, i) => (
          <li key={l} aria-current={i === step ? 'step' : undefined} className={i < step ? x.done : ''}><b>{i + 1}</b> {l}</li>
        ))}
      </ol>
      {!free.length ? (
        <Empty icon="building" title="لا توجد وحدات شاغرة" hint="أنهِ عقداً أولاً لتصبح وحدته متاحة." />
      ) : (
        <form className={`${x.panel} ${x.wizard}`} onSubmit={next} noValidate>
          {step === 0 && (
            <div className={s.formGrid}>
              <label className={s.field}>
                <span>الوحدة الشاغرة</span>
                <select className={s.input} value={unitId} onChange={(e) => { setUnitId(e.target.value); setAnnual(String(unitById.get(e.target.value)?.rent ?? '')); }}>
                  <option value="">اختر وحدة</option>
                  {free.map((u) => <option key={u.id} value={u.id}>{unitName(u)}</option>)}
                </select>
                {err('unit')}
              </label>
              <label className={s.field}><span>اسم المستأجر</span><input className={s.input} value={tenant} onChange={(e) => setTenant(e.target.value)} />{err('tenant')}</label>
              <label className={s.field}><span>رقم الجوال</span><input className={s.input} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />{err('phone')}</label>
            </div>
          )}
          {step === 1 && (
            <div className={s.formGrid}>
              <label className={s.field}>
                <span>تاريخ البداية</span>
                <input className={s.input} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
                {start && <small className={x.hint}>الموافق {hijri(start)}</small>}
                {err('start')}
              </label>
              <label className={s.field}>
                <span>مدة العقد</span>
                <select className={s.input} value={months} onChange={(e) => { const m = Number(e.target.value); setMonths(m); setEvery((v) => Math.min(v, m)); }}>
                  <option value={6}>6 أشهر</option><option value={12}>سنة</option><option value={24}>سنتان</option>
                </select>
              </label>
              <label className={s.field}>
                <span>دورة السداد</span>
                <select className={s.input} value={every} onChange={(e) => setEvery(Number(e.target.value))}>
                  {[1, 3, 6, 12].filter((n) => n <= months).map((n) => <option key={n} value={n}>{everyLabel[n]}</option>)}
                </select>
              </label>
              <label className={s.field}><span>الإيجار السنوي (ر.س)</span><input className={s.input} inputMode="numeric" value={annual} onChange={(e) => setAnnual(e.target.value.replace(/\D/g, ''))} />{err('annual')}</label>
            </div>
          )}
          {step === 2 && unit && (
            <>
              <p>{tenant.trim()}، {unitName(unit)}، من {longDate(start)} إلى {longDate(endOf({ start, months }))}.</p>
              <ol className={x.schedule}>
                {rows.map((p) => (
                  <li key={p.id}><DateBoth iso={p.due} /><strong>{sar(p.amount)}</strong></li>
                ))}
              </ol>
              <p className={x.total}>إجمالي العقد <strong>{sar(rows.reduce((a, p) => a + p.amount, 0))}</strong></p>
            </>
          )}
          <div className={s.row}>
            {step > 0 && <button type="button" className={`${s.btn} ${x.touch}`} onClick={() => setStep(step - 1)} disabled={pending}>السابق</button>}
            <button className={`${s.btnPrimary} ${x.touch}`} disabled={pending}>{step < 2 ? 'التالي' : pending ? 'جارٍ إنشاء العقد…' : 'إنشاء العقد'}</button>
          </div>
        </form>
      )}
    </>
  );
}

/* ───────── قائمة العقود ───────── */
function ContractsPage({ contracts, onModal, href, go }: { contracts: Contract[]; onModal: (m: Modal) => void; href: Href; go: Go }) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'active' | 'soon' | 'ended'>('active');
  const today = todayIso();
  const inView = contracts.filter((c) => (view === 'ended' ? isEnded(c) : !isEnded(c) && (view === 'active' || daysBetween(today, endOf(c)) <= 90)));
  const q = query.trim();
  const list = inView
    .filter((c) => !q || `${c.tenant} ${unitName(unitById.get(c.unitId)!)} ${c.id}`.includes(q))
    .sort((a, b) => endOf(a).localeCompare(endOf(b)));
  return (
    <>
      <header className={x.head}>
        <div><h1 className={x.title}>العقود</h1><p>مرتبة حسب أقرب تاريخ انتهاء.</p></div>
        <Link className={`${s.btnPrimary} ${x.touch}`} to={href('contracts', 'new')} go={() => go('contracts', 'new')}><Icon name="plus" size={18} /> عقد جديد</Link>
      </header>
      <div className={x.filters}>
        <div className={s.segmented} role="group" aria-label="حالة العقود">
          {([['active', 'سارية'], ['soon', 'تنتهي خلال 90 يوماً'], ['ended', 'منتهية']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>
          ))}
        </div>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input className={s.input} aria-label="ابحث بالمستأجر أو الوحدة" placeholder="ابحث بالمستأجر أو الوحدة" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      {!list.length ? (
        q ? (
          <Empty icon="search" title="لا نتائج لهذا البحث" action={<button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
        ) : (
          <Empty icon="doc" title="لا توجد عقود في هذا التصنيف" />
        )
      ) : (
        <ul className={x.contracts}>
          {list.map((c) => {
            const u = unitById.get(c.unitId)!;
            const left = daysBetween(today, endOf(c));
            const span = Math.max(1, daysBetween(c.start, endOf(c)));
            const passed = Math.max(0, Math.min(100, (daysBetween(c.start, isEnded(c) ? c.endedOn! : today) / span) * 100));
            const paid = c.payments.filter((p) => p.paidOn).length;
            const ended = isEnded(c);
            const upcoming = isUpcoming(c);
            const renewed = !ended && !!c.endedOn;
            return (
              <li key={c.id}>
                <div className={s.spread}>
                  <div className={s.grow}>
                    <Link className={x.rowTitle} to={href('unit', u.id)} go={() => go('unit', u.id)}>{c.tenant}</Link>
                    <small>{unitName(u)}</small>
                  </div>
                  <Tag t={ended || upcoming ? 'info' : renewed ? 'ok' : left < 0 ? 'bad' : left <= 90 ? 'warn' : 'ok'}>
                    {ended ? 'منتهٍ' : upcoming ? 'لم يبدأ' : renewed ? 'مُجدد' : left < 0 ? 'انتهت مدته' : left <= 90 ? `باقي ${arCount(left, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}` : 'ساري'}
                  </Tag>
                </div>
                <div className={x.term} aria-hidden="true"><i style={{ inlineSize: `${passed}%` }} /></div>
                <div className={x.termEnds}><DateBoth iso={c.start} /><DateBoth iso={shownEnd(c)} /></div>
                <p className={x.hint}>{sar(c.annual)} سنوياً، {everyLabel[c.every]}، المسدد {paid} من {c.payments.length}</p>
                {!ended && (
                  <div className={s.row}>
                    {!renewed && <button type="button" className={`${s.btn} ${x.touch}`} disabled={left > 90} onClick={() => onModal({ kind: 'renew', contractId: c.id })}>تجديد</button>}
                    <button type="button" className={`${s.btnDanger} ${x.touch}`} onClick={() => onModal({ kind: 'end', contractId: c.id })}>إنهاء العقد</button>
                    {!renewed && left > 90 && <small className={x.hint}>يتاح التجديد قبل 90 يوماً من النهاية.</small>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── التحصيل ───────── */
const weekdays = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const hijriDay = (iso: string) => new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric' }).format(new Date(`${iso}T00:00:00`));

function RentPage({ contracts, onModal, href, go }: { contracts: Contract[]; onModal: (m: Modal) => void; href: Href; go: Go }) {
  const today = todayIso();
  const [month, setMonth] = useState(`${today.slice(0, 7)}-01`);
  const [day, setDay] = useState('');
  const [show, setShow] = useState<'all' | 'open' | 'paid'>('all');
  const [query, setQuery] = useState('');
  const all = contracts.flatMap((c) => c.payments.map((p) => ({ c, p })));
  const inMonth = all.filter(({ p }) => p.due.slice(0, 7) === month.slice(0, 7)).sort((a, b) => a.p.due.localeCompare(b.p.due));
  const overdue = all.filter(({ p }) => isLate(p)).sort((a, b) => a.p.due.localeCompare(b.p.due));
  const sum = (rows: typeof all) => rows.reduce((a, r) => a + r.p.amount, 0);
  const expected = sum(inMonth);
  const collected = sum(inMonth.filter((r) => r.p.paidOn));
  const q = query.trim();
  const list = inMonth.filter(
    ({ c, p }) => (!day || p.due === day) && (show === 'all' || (show === 'paid') === !!p.paidOn) && (!q || `${c.tenant} ${unitName(unitById.get(c.unitId)!)}`.includes(q)),
  );
  const first = new Date(`${month}T00:00:00Z`).getUTCDay();
  const length = daysBetween(month, addMonths(month, 1));
  const move = (n: number) => { setMonth(addMonths(month, n)); setDay(''); };

  return (
    <>
      <header className={x.head}>
        <div><h1 className={x.title}>التحصيل</h1><p>مواعيد الدفعات بالتقويمين الميلادي والهجري.</p></div>
      </header>
      <div className={x.meter}>
        <p>المحصّل من استحقاقات الشهر <strong><CountUp value={collected} format={(n) => sar(Math.round(n))} /></strong> من أصل {sar(expected)}</p>
        <div className={x.term} role="img" aria-label={`نسبة التحصيل ${expected ? Math.round((collected / expected) * 100) : 0} بالمئة`}>
          <i style={{ inlineSize: `${expected ? (collected / expected) * 100 : 0}%` }} />
        </div>
        <p className={x.overdueSum}>المتأخرات كلها <strong>{sar(sum(overdue))}</strong></p>
      </div>

      <div className={x.rent}>
        <section className={x.panel}>
          <div className={s.spread}>
            <button type="button" className={x.iconBtn} aria-label="الشهر السابق" onClick={() => move(-1)}><Icon name="chevR" /></button>
            <h2>{gDate(month, { month: 'long', year: 'numeric' })}<small>{hijri(month)} في أول الشهر</small></h2>
            <button type="button" className={x.iconBtn} aria-label="الشهر التالي" onClick={() => move(1)}><Icon name="chevL" /></button>
          </div>
          <div className={x.cal}>
            {weekdays.map((w) => <span key={w} className={x.weekday}>{w}</span>)}
            {Array.from({ length: first }, (_, i) => <span key={`e${i}`} />)}
            {Array.from({ length }, (_, i) => {
              const iso = addDays(month, i);
              const due = inMonth.filter((r) => r.p.due === iso);
              const open = due.some((r) => !r.p.paidOn);
              const kind = !due.length ? '' : due.some((r) => isLate(r.p)) ? x.dayLate : open ? x.dayOpen : x.dayPaid;
              return (
                <button
                  key={iso}
                  type="button"
                  className={`${x.day} ${kind} ${iso === today ? x.isToday : ''}`}
                  aria-pressed={day === iso}
                  aria-label={`${longDate(iso)}، ${arCount(due.length, 'دفعة واحدة', 'دفعتان', 'دفعات', 'دفعة')}${due.some((r) => isLate(r.p)) ? '، فيها متأخرة' : ''}`}
                  onClick={() => setDay(day === iso ? '' : iso)}
                >
                  <b>{i + 1}</b>
                  <small>{hijriDay(iso)}</small>
                  {!!due.length && <em>{open ? due.length : '✓'}</em>}
                </button>
              );
            })}
          </div>
        </section>

        <section className={x.panel}>
          <h2>{day ? `دفعات ${longDate(day)}` : 'دفعات الشهر'}</h2>
          <div className={x.filters}>
            <div className={s.segmented} role="group" aria-label="تصفية الدفعات">
              {([['all', 'الكل'], ['open', 'غير مسددة'], ['paid', 'مسددة']] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
              ))}
            </div>
            <label className={x.search}>
              <Icon name="search" size={18} />
              <input className={s.input} aria-label="ابحث بالمستأجر" placeholder="ابحث بالمستأجر" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>
          {list.length ? (
            <ul className={x.list}>{list.map(({ c, p }) => <PayRow key={c.id + p.id} c={c} p={p} onModal={onModal} href={href} go={go} />)}</ul>
          ) : (
            <Empty
              icon="calendar"
              title={q || day || show !== 'all' ? 'لا دفعات تطابق التصفية' : 'لا دفعات مستحقة في هذا الشهر'}
              action={q || day || show !== 'all' ? <button type="button" className={s.btn} onClick={() => { setQuery(''); setDay(''); setShow('all'); }}>مسح التصفية</button> : undefined}
            />
          )}
        </section>
      </div>

      <section className={x.panel}>
        <h2>المتأخرات</h2>
        {overdue.length ? (
          <ul className={x.list}>{overdue.map(({ c, p }) => <PayRow key={c.id + p.id} c={c} p={p} onModal={onModal} href={href} go={go} />)}</ul>
        ) : (
          <Empty icon="check" title="لا توجد دفعات متأخرة" />
        )}
      </section>
    </>
  );
}

/* ───────── الصيانة ───────── */
function MaintenancePage({ tickets, assign, onModal, href, go }: { tickets: Ticket[]; assign: (id: string, tech: string) => void; onModal: (m: Modal) => void; href: Href; go: Go }) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const columns: { key: string; label: string; icon: IconName; items: Ticket[] }[] = [
    { key: 'new', label: 'بانتظار فني', icon: 'bell', items: tickets.filter((t) => !t.closedOn && !t.tech) },
    { key: 'work', label: 'قيد التنفيذ', icon: 'wrench', items: tickets.filter((t) => !t.closedOn && t.tech) },
    { key: 'done', label: 'مغلقة', icon: 'check', items: tickets.filter((t) => t.closedOn) },
  ];
  return (
    <>
      <header className={x.head}>
        <div><h1 className={x.title}>الصيانة</h1><p>أسند كل طلب إلى فني، ثم أغلقه بتكلفته.</p></div>
        <button type="button" className={`${s.btnPrimary} ${x.touch}`} onClick={() => onModal({ kind: 'ticket' })}><Icon name="plus" size={18} /> طلب جديد</button>
      </header>
      <div className={x.board}>
        {columns.map((col) => (
          <section key={col.key} className={x.column}>
            <h2><Icon name={col.icon} size={18} /> {col.label} <span className={s.num}>{col.items.length}</span></h2>
            {!col.items.length && <p className={x.hint}>لا توجد طلبات هنا.</p>}
            {col.items.map((t) => {
              const u = unitById.get(t.unitId)!;
              return (
                <article key={t.id} className={x.ticket}>
                  <div className={s.spread}>
                    <h3>{t.category}</h3>
                    {t.urgent && !t.closedOn && <Tag t="bad">عاجل</Tag>}
                  </div>
                  <p>{t.text}</p>
                  <Link className={x.back} to={href('unit', u.id)} go={() => go('unit', u.id)}>{unitName(u)}</Link>
                  <small className={x.hint}>فُتح {longDate(t.created)}</small>
                  {col.key === 'new' && (
                    <div className={s.row}>
                      <select className={`${s.input} ${s.grow}`} aria-label={`الفني للطلب ${t.category} في ${unitName(u)}`} value={picked[t.id] ?? ''} onChange={(e) => setPicked({ ...picked, [t.id]: e.target.value })}>
                        <option value="">اختر فنياً</option>
                        {technicians.map((n) => <option key={n}>{n}</option>)}
                      </select>
                      <button type="button" className={`${s.btn} ${x.touch}`} disabled={!picked[t.id]} onClick={() => assign(t.id, picked[t.id])}>إسناد</button>
                    </div>
                  )}
                  {col.key === 'work' && (
                    <>
                      <small>الفني: {t.tech}</small>
                      <button type="button" className={`${s.btnPrimary} ${x.touch}`} onClick={() => onModal({ kind: 'close', ticketId: t.id })}>إغلاق الطلب</button>
                    </>
                  )}
                  {t.closedOn && (
                    <small>أُغلق {longDate(t.closedOn)}، التكلفة {sar(t.cost ?? 0)} منها ضريبة 15% بقيمة {sar(((t.cost ?? 0) * 15) / 115, 2)}</small>
                  )}
                </article>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}

/* ───────── النوافذ الحوارية ───────── */
function Actions({ label, pending, onClose, danger }: { label: string; pending: boolean; onClose: () => void; danger?: boolean }) {
  return (
    <div className={s.row}>
      <button className={`${danger ? s.btnDanger : s.btnPrimary} ${x.touch}`} disabled={pending}>{pending ? 'جارٍ التنفيذ…' : label}</button>
      <button type="button" className={`${s.btn} ${x.touch}`} onClick={onClose}>تراجع</button>
    </div>
  );
}

function PayDialog({ c, p, onClose, onPay }: { c: Contract; p: Payment; onClose: () => void; onPay: (date: string, method: string) => void }) {
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState(methods[0]);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  return (
    <Dialog title="تسجيل دفعة" onClose={onClose}>
      <form className={s.stack} noValidate onSubmit={(e) => {
        e.preventDefault();
        if (!date || date > todayIso()) { setError('حدد تاريخ استلام لا يتجاوز اليوم.'); return; }
        setError('');
        run(() => onPay(date, method));
      }}>
        <p>{c.tenant}، {unitName(unitById.get(c.unitId)!)}: <strong>{sar(p.amount)}</strong> مستحقة {longDate(p.due)}.</p>
        <label className={s.field}><span>تاريخ الاستلام</span><input className={s.input} type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className={s.field}><span>طريقة الدفع</span><select className={s.input} value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m}>{m}</option>)}</select></label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <Actions label="تأكيد الاستلام" pending={pending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function RemindDialog({ c, p, onClose, onSent }: { c: Contract; p: Payment; onClose: () => void; onSent: () => void }) {
  const [formal, setFormal] = useState(false);
  const [copied, setCopied] = useState('');
  const [pending, run] = usePending();
  const u = unitById.get(c.unitId)!;
  const when = `${longDate(p.due)} (${hijri(p.due)})`;
  const text = formal
    ? `المكرم ${c.tenant}، نفيدكم بأن دفعة الإيجار البالغة ${sar(p.amount)} عن ${unitName(u)} استحقت بتاريخ ${when} ولم تُسدد حتى الآن. نأمل السداد خلال 5 أيام. إدارة الأملاك.`
    : `مرحباً ${c.tenant.split(' ')[0]}، نذكّرك بلطف بدفعة إيجار ${unitName(u)} وقدرها ${sar(p.amount)}، وكان موعدها ${when}. إن كنت سددتها فتجاهل الرسالة. شكراً لك.`;
  return (
    <Dialog title="معاينة رسالة التذكير" onClose={onClose}>
      <form className={s.stack} onSubmit={(e) => { e.preventDefault(); run(onSent); }}>
        <div className={s.segmented} role="group" aria-label="صيغة الرسالة">
          <button type="button" aria-pressed={!formal} onClick={() => setFormal(false)}>ودية</button>
          <button type="button" aria-pressed={formal} onClick={() => setFormal(true)}>رسمية</button>
        </div>
        <p className={x.hint}>إلى <span className={s.num}>{c.phone}</span></p>
        <p className={x.bubble}>{text}</p>
        <p className={x.hint}>نموذج تجريبي: لا تُرسل أي رسالة فعلياً.</p>
        <button type="button" className={`${s.btn} ${x.touch}`} onClick={() => {
          navigator.clipboard?.writeText(text).then(() => setCopied('نُسخت الرسالة.'), () => setCopied('تعذر النسخ، حدد النص وانسخه يدوياً.'));
        }}>
          <Icon name="copy" size={16} /> نسخ النص
        </button>
        {copied && <p className={x.hint} role="status">{copied}</p>}
        <Actions label="تسجيلها كمرسلة" pending={pending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function RenewDialog({ c, onClose, onRenew }: { c: Contract; onClose: () => void; onRenew: (next: Contract) => void }) {
  const [annual, setAnnual] = useState(String(c.annual));
  const [months, setMonths] = useState(12);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const start = addDays(endOf(c), 1);
  const every = Math.min(c.every, months);
  return (
    <Dialog title={`تجديد عقد ${c.tenant}`} onClose={onClose}>
      <form className={s.stack} noValidate onSubmit={(e) => {
        e.preventDefault();
        if (!(Number(annual) >= 5000)) { setError('أدخل إيجاراً سنوياً لا يقل عن 5,000.'); return; }
        setError('');
        run(() => onRenew({ ...c, id: `C-${uid()}`, start, months, annual: Number(annual), every, payments: schedule(start, months, Number(annual), every) }));
      }}>
        <p>يبدأ العقد الجديد {longDate(start)} وينتهي {longDate(endOf({ start, months }))}.</p>
        <label className={s.field}><span>مدة التجديد</span><select className={s.input} value={months} onChange={(e) => setMonths(Number(e.target.value))}><option value={6}>6 أشهر</option><option value={12}>سنة</option><option value={24}>سنتان</option></select></label>
        <label className={s.field}><span>الإيجار السنوي (ر.س)</span><input className={s.input} inputMode="numeric" value={annual} onChange={(e) => setAnnual(e.target.value.replace(/\D/g, ''))} /></label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <Actions label="تجديد العقد" pending={pending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function EndDialog({ c, onClose, onEnd }: { c: Contract; onClose: () => void; onEnd: () => void }) {
  const [pending, run] = usePending();
  const overdue = c.payments.filter(isLate).reduce((a, p) => a + p.amount, 0);
  return (
    <Dialog title="إنهاء العقد" onClose={onClose}>
      <form className={s.stack} onSubmit={(e) => { e.preventDefault(); run(onEnd); }}>
        <p>{isUpcoming(c) ? `سيُلغى عقد ${c.tenant} الذي لم يبدأ بعد، وتُلغى دفعاته غير المسددة.` : `سينتهي عقد ${c.tenant} اليوم وتُلغى الدفعات القادمة.${c.endedOn ? ' وسيُلغى عقد التجديد أيضاً.' : ''}`} {overdue > 0 ? `تبقى المتأخرات ${sar(overdue)} مطلوبة.` : ''} لا يمكن التراجع بعد التأكيد.</p>
        <Actions label="إنهاء العقد" pending={pending} onClose={onClose} danger />
      </form>
    </Dialog>
  );
}

function TicketDialog({ preset, onClose, onAdd }: { preset: string; onClose: () => void; onAdd: (t: Ticket) => void }) {
  const [unitId, setUnitId] = useState(preset);
  const [category, setCategory] = useState(categories[0]);
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [errors, setErrors] = useState<{ unit?: string; text?: string }>({});
  const [pending, run] = usePending();
  return (
    <Dialog title="طلب صيانة جديد" onClose={onClose}>
      <form className={s.stack} noValidate onSubmit={(e) => {
        e.preventDefault();
        const found = { unit: unitId ? undefined : 'اختر الوحدة.', text: text.trim().length >= 8 ? undefined : 'صف المشكلة بثمانية أحرف على الأقل.' };
        setErrors(found);
        if (found.unit || found.text) return;
        run(() => onAdd({ id: `T-${uid()}`, unitId, category, text: text.trim(), urgent, created: todayIso() }));
      }}>
        <label className={s.field}>
          <span>الوحدة</span>
          <select className={s.input} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">اختر وحدة</option>
            {units.map((u) => <option key={u.id} value={u.id}>{unitName(u)}</option>)}
          </select>
          {errors.unit && <em className={x.error} role="alert">{errors.unit}</em>}
        </label>
        <label className={s.field}><span>النوع</span><select className={s.input} value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className={s.field}>
          <span>وصف المشكلة</span>
          <textarea className={s.input} value={text} onChange={(e) => setText(e.target.value)} />
          {errors.text && <em className={x.error} role="alert">{errors.text}</em>}
        </label>
        <label className={x.check}><input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} /> طلب عاجل</label>
        <Actions label="فتح الطلب" pending={pending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function CloseDialog({ onClose, onDone }: { onClose: () => void; onDone: (cost: number) => void }) {
  const [cost, setCost] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  return (
    <Dialog title="إغلاق طلب الصيانة" onClose={onClose}>
      <form className={s.stack} noValidate onSubmit={(e) => {
        e.preventDefault();
        if (!cost) { setError('أدخل التكلفة، أو 0 إن كانت دون مقابل.'); return; }
        run(() => onDone(Number(cost)));
      }}>
        <label className={s.field}><span>التكلفة شاملة الضريبة (ر.س)</span><input className={s.input} inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value.replace(/\D/g, ''))} /></label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <Actions label="إغلاق الطلب" pending={pending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

/* ───────── التطبيق ───────── */
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'buildings', label: 'العمائر', icon: 'building' },
  { id: 'contracts', label: 'العقود', icon: 'doc' },
  { id: 'rent', label: 'التحصيل', icon: 'money' },
  { id: 'maintenance', label: 'الصيانة', icon: 'wrench' },
];
const titles: Record<Page, string> = { buildings: 'العمائر', unit: 'الوحدة', contracts: 'العقود', rent: 'التحصيل', maintenance: 'الصيانة' };

export default function Amlak() {
  const { page, param, go, href } = useRoute('amlak', pages, pages[0]);
  const [contracts, setContracts] = usePersisted<Contract[]>('amlak:contracts', seedContracts);
  const [tickets, setTickets] = usePersisted<Ticket[]>('amlak:tickets', seedTickets);
  const [readings, setReadings] = usePersisted<Record<string, Reading[]>>('amlak:readings', {});
  const [modal, setModal] = useState<Modal | null>(null);
  const [toast, say] = useToast();
  const unit = unitById.get(param);
  useTitle(`${page === 'unit' && unit ? unitName(unit) : titles[page]} — أملاك`);

  const close = () => setModal(null);
  const patchPayment = (contractId: string, paymentId: string, patch: Partial<Payment>) =>
    setContracts((all) => all.map((c) => (c.id === contractId ? { ...c, payments: c.payments.map((p) => (p.id === paymentId ? { ...p, ...patch } : p)) } : c)));
  const done = (message: string) => { close(); say(message); };

  const target = modal && 'contractId' in modal ? contracts.find((c) => c.id === modal.contractId) : undefined;
  const payment = target && modal && 'paymentId' in modal ? target.payments.find((p) => p.id === modal.paymentId) : undefined;
  const ticketPreset = page === 'maintenance' && unit ? unit.id : '';
  const ticketOpen = modal?.kind === 'ticket' || !!ticketPreset;
  const closeTicket = () => { close(); if (ticketPreset) go('maintenance'); };

  let body: ReactNode;
  if (page === 'buildings') {
    body = param && !unit ? <NotFound what="عمارة غير معروفة" href={href} go={go} /> : <BuildingsPage contracts={contracts} tickets={tickets} focus={param} href={href} go={go} />;
  } else if (page === 'unit') {
    body = unit ? (
      <UnitPage key={unit.id} unit={unit} contracts={contracts} tickets={tickets} extra={readings[unit.id] ?? []} onModal={setModal} href={href} go={go}
        addReading={(r) => { setReadings((all) => ({ ...all, [unit.id]: [...(all[unit.id] ?? []), r] })); say('حُفظت القراءة'); }} />
    ) : (
      <NotFound what="وحدة غير معروفة" href={href} go={go} />
    );
  } else if (page === 'contracts') {
    if (!param) body = <ContractsPage contracts={contracts} onModal={setModal} href={href} go={go} />;
    else if (param !== 'new' && !unit) body = <NotFound what="عقد غير معروف" href={href} go={go} />;
    else if (unit && openContract(contracts, unit.id)) {
      body = (
        <>
          <h1 className={x.title}>الوحدة مؤجرة بالفعل</h1>
          <Empty icon="doc" title={unitName(unit)} hint="أنهِ العقد الحالي قبل إنشاء عقد جديد."
            action={<Link className={s.btnPrimary} to={href('contracts')} go={() => go('contracts')}>عرض العقود</Link>} />
        </>
      );
    } else {
      body = (
        <Wizard key={param} preset={param} contracts={contracts} href={href} go={go}
          onCreate={(c) => { setContracts((all) => [...all, c]); say('أُنشئ العقد وجدول دفعاته'); go('buildings', c.unitId); }} />
      );
    }
  } else if (page === 'rent') {
    body = <RentPage contracts={contracts} onModal={setModal} href={href} go={go} />;
  } else {
    body = param && !unit ? (
      <NotFound what="وحدة غير معروفة" href={href} go={go} />
    ) : (
      <MaintenancePage tickets={tickets} onModal={setModal} href={href} go={go}
        assign={(id, tech) => { setTickets((all) => all.map((t) => (t.id === id ? { ...t, tech } : t))); say('أُسند الطلب إلى الفني'); }} />
    );
  }

  return (
    <div className={x.theme}>
      <header className={x.bar}>
        <Link className={x.brand} to={href('buildings')} go={() => go('buildings')}>
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
            <path d="M2 11 6 4l4 7 5-7 5 7 4-7 4 7v17H2z" fill="#f3e9dc" />
            <path d="M12 28v-8q3-4 6 0v8z" fill="#a6512f" />
          </svg>
          أملاك
        </Link>
        <nav className={x.nav} aria-label="أقسام النظام">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (page === 'unit' && n.id === 'buildings')}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <p className={x.today}><span>{longDate(todayIso())}</span><small>{hijri(todayIso())}</small></p>
      </header>
      <main key={page} className={x.main}>{body}</main>

      {modal?.kind === 'pay' && target && payment && (
        <PayDialog c={target} p={payment} onClose={close} onPay={(date, method) => { patchPayment(target.id, payment.id, { paidOn: date, method }); done(`سُجلت دفعة ${sar(payment.amount)}`); }} />
      )}
      {modal?.kind === 'remind' && target && payment && (
        <RemindDialog c={target} p={payment} onClose={close} onSent={() => { patchPayment(target.id, payment.id, { remindedOn: todayIso() }); done('سُجل التذكير'); }} />
      )}
      {modal?.kind === 'renew' && target && (
        <RenewDialog c={target} onClose={close} onRenew={(next) => { setContracts((all) => [...all.map((c) => (c.id === target.id ? { ...c, endedOn: next.start } : c)), next]); done('جُدد العقد'); }} />
      )}
      {modal?.kind === 'end' && target && (
        <EndDialog c={target} onClose={close} onEnd={() => {
          const today = todayIso();
          const cancelling = isUpcoming(target);
          const end = (c: Contract): Contract => ({ ...c, endedOn: today, payments: c.payments.filter((p) => p.paidOn || p.due <= today) });
          setContracts((all) => all.map((c) => {
            if (c.id === target.id) return end(c);
            if (c.unitId !== target.unitId || isEnded(c)) return c;
            // cancelling a renewal reopens the running contract; ending the running one drops its renewal
            if (cancelling) return { ...c, endedOn: undefined };
            return isUpcoming(c) ? end(c) : c;
          }));
          done(cancelling ? 'أُلغي العقد الذي لم يبدأ' : 'أُنهي العقد وأصبحت الوحدة شاغرة');
        }} />
      )}
      {modal?.kind === 'close' && (
        <CloseDialog onClose={close} onDone={(cost) => { setTickets((all) => all.map((t) => (t.id === modal.ticketId ? { ...t, cost, closedOn: todayIso() } : t))); done('أُغلق الطلب'); }} />
      )}
      {ticketOpen && (
        <TicketDialog key={ticketPreset} preset={ticketPreset} onClose={closeTicket} onAdd={(t) => { setTickets((all) => [t, ...all]); closeTicket(); say('فُتح طلب الصيانة'); }} />
      )}
      <Toast toast={toast} />
    </div>
  );
}
