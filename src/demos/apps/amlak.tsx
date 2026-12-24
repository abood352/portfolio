import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { createContext, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, hijri, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './amlak.module.css';

/* ───────── النموذج البياني ───────── */
const pages = ['buildings', 'unit', 'contracts', 'rent', 'maintenance'] as const;
type Page = (typeof pages)[number];
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;

interface Building { id: string; name: string; place: string; floors: number; perFloor: number; rent: number; step: number; sample?: boolean }
interface Unit { id: string; b: Building; number: number; floor: number; rooms: number; area: number; rent: number }
interface Payment { id: string; due: string; amount: number; paidOn?: string; method?: string; remindedOn?: string; receipt?: number }
interface Contract { id: string; unitId: string; tenant: string; phone: string; start: string; months: number; annual: number; every: number; payments: Payment[]; endedOn?: string; no: string; manual?: boolean }
interface Ticket { id: string; unitId: string; category: string; text: string; urgent: boolean; created: string; tech?: string; closedOn?: string; cost?: number }
interface Reading { date: string; elec: number; water: number }
type Tone = 'ok' | 'bad' | 'info' | 'warn';
type Row = { c: Contract; p: Payment };
type Status = 'occupied' | 'vacant' | 'late' | 'maint';
type Modal =
  | { kind: 'pay' | 'remind'; contractId: string; paymentId: string }
  | { kind: 'renew' | 'end'; contractId: string }
  | { kind: 'close' | 'view'; ticketId: string }
  | { kind: 'ticket' | 'building' };

const seedBuildings: Building[] = [
  { id: 'nakheel', name: 'عمارة السديري', place: 'حي الملقا، الرياض', floors: 4, perFloor: 4, rent: 41500, step: 4250, sample: true },
  { id: 'ward', name: 'عمارة الشاطئ 2', place: 'حي الشاطئ، جدة', floors: 3, perFloor: 3, rent: 38750, step: 3500, sample: true },
  { id: 'waha', name: 'عمارة 18', place: 'حي الفيصلية، الدمام', floors: 5, perFloor: 3, rent: 27600, step: 3250, sample: true },
];
function unitsOf(buildings: Building[]): Unit[] {
  return buildings.flatMap((b) =>
    Array.from({ length: b.floors * b.perFloor }, (_, i) => {
      const floor = Math.floor(i / b.perFloor) + 1;
      const pos = (i % b.perFloor) + 1;
      const rooms = 2 + ((pos + floor) % 3);
      return { id: `${b.id}-${floor}0${pos}`, b, number: floor * 100 + pos, floor, rooms, area: 70 + rooms * 22 + pos * 3, rent: b.rent + (rooms - 2) * b.step };
    }),
  );
}
function indexUnits(buildings: Building[]) {
  const units = unitsOf(buildings);
  return { buildings, units, unitById: new Map(units.map((u) => [u.id, u])) };
}
const Data = createContext(indexUnits(seedBuildings));
const useData = () => useContext(Data);
const unitName = (u: Unit) => `وحدة ${u.number}، ${u.b.name}`;
/** Folds Arabic spelling variants so search matches أ/ا, ة/ه and ى/ي. */
const norm = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const days = (n: number) => arCount(n, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً');
const hijriYear = (iso: string) => new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric' }).format(new Date(`${iso}T00:00:00`)).replace(/\D/g, '');
const serial = (values: string[]) => Math.max(0, ...values.map((v) => Number(v.split(/[/-]/).pop()) || 0)) + 1;
const nextNo = (contracts: Contract[]) => `${hijriYear(todayIso())}/${String(serial(contracts.map((c) => c.no))).padStart(4, '0')}`;

const statusInfo: Record<Status, { label: string; tone: Tone }> = {
  occupied: { label: 'مؤجرة', tone: 'ok' },
  vacant: { label: 'شاغرة', tone: 'info' },
  late: { label: 'متأخرة السداد', tone: 'bad' },
  maint: { label: 'تحت الصيانة', tone: 'warn' },
};
const everyLabel: Record<number, string> = { 1: 'شهرياً', 3: 'كل 3 أشهر', 6: 'كل 6 أشهر', 12: 'دفعة سنوية' };
const methods = ['تحويل بنكي', 'مدى', 'سداد', 'نقداً', 'شيك'];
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
/** Term is over but nobody ended or renewed the contract. */
const isExpired = (c: Contract) => !c.endedOn && endOf(c) < todayIso();
/** The running contract, or else one booked to start later: either blocks a new contract. */
const openContract = (contracts: Contract[], unitId: string) => currentContract(contracts, unitId) ?? contracts.find((c) => c.unitId === unitId && !isEnded(c));
const isLate = (p: Payment) => !p.paidOn && p.due < todayIso();

/** Occupancy, arrears and open tickets are independent facts about a unit. */
function has(unitId: string, st: Status, contracts: Contract[], tickets: Ticket[]) {
  if (st === 'maint') return tickets.some((t) => t.unitId === unitId && !t.closedOn);
  if (st === 'late') return contracts.some((c) => c.unitId === unitId && c.payments.some(isLate));
  return !!currentContract(contracts, unitId) === (st === 'occupied');
}
/** The status that colours a unit's cell in the register. */
const statusOf = (unitId: string, contracts: Contract[], tickets: Ticket[]): Status =>
  (['late', 'maint', 'occupied'] as const).find((st) => has(unitId, st, contracts, tickets)) ?? 'vacant';
const flagsOf = (unitId: string, contracts: Contract[], tickets: Ticket[]) =>
  (Object.keys(statusInfo) as Status[]).filter((st) => has(unitId, st, contracts, tickets));

/* ───────── البيانات الأولية (نسبية إلى اليوم) ───────── */
// One row per occupied unit: tenant, mobile, term in months, months per payment, days since start, payment delay in days, contract serial.
const leases: [string, string, number, number, number, number, number][] = [
  ['عبدالله العتيبي', '0503817264', 12, 3, 331, 2, 137], ['سارة القحطاني', '0554902718', 24, 6, 412, 0, 42],
  ['محمد الشمري', '0567140395', 12, 6, 204, 5, 211], ['نورة الدوسري', '0539265081', 12, 1, 97, 1, 388],
  ['خالد الحربي', '0501746923', 6, 1, 152, 0, 402], ['ريم الزهراني', '0598370146', 12, 3, 58, 9, 455],
  ['عبدالرحمن بن عبدالمحسن آل الشيخ مبارك', '0555018392', 24, 12, 290, 3, 19], ['هند الغامدي', '', 12, 3, 176, 0, 233],
  ['سلطان السبيعي', '0546629017', 6, 3, 121, 12, 419], ['العنود الرشيد', '0532904857', 12, 6, 245, 0, 96],
  ['تركي البقمي', '0580413726', 12, 1, 44, 4, 471], ['مؤسسة ركن الإنجاز للمقاولات', '0509158340', 24, 6, 500, 7, 8],
  ['بندر الخالدي', '0563870214', 12, 3, 312, 0, 158], ['أمل الشهراني', '0591256408', 6, 6, 203, 1, 364],
  ['ياسر العمري', '0537702961', 12, 3, 33, 0, 488], ['دلال الفهد', '0558349170', 12, 6, 137, 2, 301],
  ['مشعل الرويلي', '0504461825', 12, 3, 118, 0, 327], ['غادة اليامي', '0569013578', 24, 3, 367, 6, 64],
  ['أنس الجهني', '0542788039', 6, 1, 81, 0, 442], ['شهد المالكي', '0553126694', 12, 12, 190, 0, 277],
  ['وليد الثبيتي', '0596540283', 12, 3, 266, 11, 182], ['منيرة العجمي', '0505937412', 24, 6, 71, 1, 463],
  ['راكان السهلي', '0534079856', 12, 1, 158, 3, 349], ['جواهر البلوي', '0567825301', 12, 6, 298, 0, 171],
  ['عمر الحازمي', '0548260197', 6, 3, 64, 0, 476], ['رهف النفيعي', '0501392748', 12, 3, 221, 8, 254],
  ['ناصر الصاعدي', '0557684023', 12, 3, 19, 0, 493], ['ابتسام الأحمدي', '0591807365', 12, 1, 73, 0, 431],
  ['حمد القرني', '0533450912', 24, 6, 433, 2, 51], ['لينا الشريف', '0562918470', 12, 3, 104, 0, 397],
  ['صالح الزامل', '0509734186', 6, 6, 27, 0, 484], ['فيصل المطيري', '0546103859', 12, 6, 342, 5, 126],
  ['أبو ريان (الاسم الكامل غير موثق)', '', 12, 3, 86, 1, 409],
];
const vacantSeed = new Set(['nakheel-202', 'nakheel-404', 'ward-103', 'ward-302', 'waha-201', 'waha-403', 'waha-503']);
// unit → how many of its latest due payments are still unpaid
const lateSeed: Record<string, number> = { 'nakheel-103': 1, 'ward-201': 1, 'waha-302': 2 };

function seedContracts(): Contract[] {
  const today = todayIso();
  const seeded: Contract[] = unitsOf(seedBuildings)
    .filter((u) => !vacantSeed.has(u.id))
    .map((u, i) => {
      const [tenant, phone, months, every, age, delay, no] = leases[i % leases.length];
      const late = lateSeed[u.id] ?? 0;
      // the unit with two arrears needs a monthly cycle
      const cycle = late > 1 ? 1 : every;
      const start = addDays(today, -age);
      const payments = schedule(start, months, u.rent, cycle);
      const due = payments.filter((p) => p.due < today);
      due.slice(0, Math.max(0, due.length - late)).forEach((p, k) => {
        const paid = addDays(p.due, (delay + k * 2) % 13);
        p.paidOn = paid > today ? today : paid;
        p.method = methods[(i + (k > 2 ? 1 : 0)) % methods.length];
      });
      return { id: `c${i + 1}`, no: `${hijriYear(start)}/${String(no).padStart(4, '0')}`, unitId: u.id, tenant, phone, start, months, annual: u.rent, every: cycle, payments };
    });
  let receipt = 1043;
  seeded
    .flatMap((c) => c.payments)
    .filter((p) => p.paidOn)
    .sort((a, b) => a.paidOn!.localeCompare(b.paidOn!))
    .forEach((p, i) => { receipt += 1 + ((i * 7) % 4); p.receipt = receipt; });
  return seeded;
}
const nextReceipt = (contracts: Contract[]) => Math.max(1043, ...contracts.flatMap((c) => c.payments.map((p) => p.receipt ?? 0))) + 1;
function seedTickets(): Ticket[] {
  const today = todayIso();
  return [
    { id: 'ص-2417', unitId: 'nakheel-302', category: 'تكييف', text: 'مكيف الصالة يشتغل وما يبرد. المستأجر موجود بعد المغرب', urgent: true, created: addDays(today, -2) },
    { id: 'ص-2409', unitId: 'ward-202', category: 'سباكة', text: 'تهريب تحت مغسلة المطبخ، حاطين سطل', urgent: false, created: addDays(today, -4), tech: technicians[0] },
    { id: 'ص-2398', unitId: 'waha-503', category: 'أبواب ونوافذ', text: 'تغيير قفل الباب قبل التسليم', urgent: false, created: addDays(today, -6) },
    { id: 'ص-2351', unitId: 'waha-101', category: 'كهرباء', text: 'مفتاح نور المدخل محروق، تبدل', urgent: false, created: addDays(today, -20), tech: technicians[1], closedOn: addDays(today, -18), cost: 1284.5 },
  ];
}
function readingsFor(units: Unit[], unit: Unit, extra: Reading[]): Reading[] {
  // only sample buildings come with a meter history
  if (!unit.b.sample) return extra;
  const n = units.findIndex((u) => u.id === unit.id);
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

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Status({ t, children }: { t: Tone; children: ReactNode }) {
  return <span className={`${x.status} ${x[t]}`}>{children}</span>;
}

function NotFound({ what, href, go }: { what: string; href: Href; go: Go }) {
  return (
    <>
      <h1 className={x.title}>{what}</h1>
      <Blank title="لم نجد ما تبحث عنه" hint="ربما تغيّر الرابط أو أعيدت البيانات."
        action={<Link className={x.primary} to={href('buildings')} go={() => go('buildings')}>العودة إلى العمائر</Link>} />
    </>
  );
}

/** Counterfoil of a receipt voucher. */
function Stub({ no, date, method, children }: { no?: number; date: string; method?: string; children?: ReactNode }) {
  return (
    <div className={x.stub}>
      <b>{no ? <>سند <span className={x.num}>{no}</span></> : 'سند'}</b>
      <span>{longDate(date)}</span>
      <span>{method}</span>
      {children}
    </div>
  );
}

function PayRow({ c, p, onModal, href, go, showUnit }: Row & { onModal: (m: Modal) => void; href: Href; go: Go; showUnit: boolean }) {
  const u = useData().unitById.get(c.unitId)!;
  const late = isLate(p);
  const [copied, setCopied] = useState('');
  const receipt = `سند قبض ${p.receipt ?? ''}\nالعقد ${c.no}\nالمستأجر: ${c.tenant}\n${unitName(u)}\nالمبلغ: ${money(p.amount)}\nتاريخ الاستلام: ${p.paidOn ? longDate(p.paidOn) : ''}\nالطريقة: ${p.method}`;
  return (
    <tr>
      <td data-label="الاستحقاق"><DateBoth iso={p.due} /></td>
      {showUnit && (
        <td data-label="المستأجر">
          <Link className={x.rowTitle} to={href('unit', u.id)} go={() => go('unit', u.id)}>{c.tenant}</Link>
          <small>{unitName(u)}</small>
        </td>
      )}
      <td data-label="المبلغ" className={x.money}>{money(p.amount)}</td>
      <td data-label="الحالة">
        <Status t={p.paidOn ? 'ok' : late ? 'bad' : 'info'}>{p.paidOn ? 'مسددة' : late ? `متأخرة ${days(daysBetween(p.due, todayIso()))}` : 'قادمة'}</Status>
        {p.remindedOn && !p.paidOn && <small>ذُكّر {longDate(p.remindedOn)}</small>}
      </td>
      <td className={x.stubCell}>
        {p.paidOn && (
          <Stub no={p.receipt} date={p.paidOn} method={p.method}>
            <button type="button" className={x.textLink} onClick={() => {
              const failed = () => setCopied('تعذر النسخ');
              if (!navigator.clipboard) return failed();
              navigator.clipboard.writeText(receipt).then(() => setCopied('نُسخ السند'), failed);
            }}>
              {copied || 'نسخ السند'}
            </button>
          </Stub>
        )}
      </td>
      <td className={x.actionCell}>
        {!p.paidOn && (
          <div className={x.row}>
            <button type="button" className={x.btn} onClick={() => onModal({ kind: 'pay', contractId: c.id, paymentId: p.id })}>سجّل الدفعة</button>
            {late && <button type="button" className={x.textLink} onClick={() => onModal({ kind: 'remind', contractId: c.id, paymentId: p.id })}>تذكير</button>}
          </div>
        )}
      </td>
    </tr>
  );
}

function PayTable({ rows, label, showUnit = false, foot, onModal, href, go }: { rows: Row[]; label: string; showUnit?: boolean; foot?: [string, number][]; onModal: (m: Modal) => void; href: Href; go: Go }) {
  return (
    <div className={x.tableBox}>
      <table className={x.table} aria-label={label}>
        <thead>
          <tr>
            <th scope="col">الاستحقاق</th>
            {showUnit && <th scope="col">المستأجر والوحدة</th>}
            <th scope="col">المبلغ</th>
            <th scope="col">الحالة</th>
            <th scope="col" className={x.stubCell}>سند القبض</th>
            <th scope="col"><span className={x.srOnly}>إجراء</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ c, p }) => <PayRow key={c.id + p.id} c={c} p={p} onModal={onModal} href={href} go={go} showUnit={showUnit} />)}
        </tbody>
        {foot && (
          <tfoot>
            {foot.map(([l, v]) => (
              <tr key={l}>
                <th scope="row" colSpan={showUnit ? 2 : 1}>{l}</th>
                <td className={x.money}>{sar(v)}</td>
                <td colSpan={3} />
              </tr>
            ))}
          </tfoot>
        )}
      </table>
    </div>
  );
}

/* ───────── سجل العمارة ───────── */
const firstName = (tenant: string) => {
  const parts = tenant.split(' ');
  return parts.slice(0, parts[0] === 'مؤسسة' || parts[0] === 'أبو' ? 2 : 1).join(' ');
};
const cellWord: Record<Status, string> = { occupied: 'مؤجرة', vacant: 'شاغرة', late: 'متأخرة', maint: 'صيانة' };

function Register({ b, contracts, tickets, filter, focus, href, go }: { b: Building; contracts: Contract[]; tickets: Ticket[]; filter: Status | null; focus: string; href: Href; go: Go }) {
  const list = useData().units.filter((u) => u.b.id === b.id);
  const rented = list.filter((u) => currentContract(contracts, u.id)).length;
  return (
    <section className={x.building}>
      <header>
        <h2>{b.name}</h2>
        <span>{b.place}</span>
        <span className={x.occupancy}>{rented} من {list.length} مؤجرة</span>
      </header>
      <table className={x.register} aria-label={`وحدات ${b.name}`}>
        <tbody>
          {Array.from({ length: b.floors }, (_, i) => b.floors - i).map((floor) => (
            <tr key={floor}>
              <th scope="row">الدور {floor}</th>
              {list.filter((u) => u.floor === floor).map((u) => {
                const st = statusOf(u.id, contracts, tickets);
                const flags = flagsOf(u.id, contracts, tickets);
                const tenant = currentContract(contracts, u.id)?.tenant;
                const owed = contracts.filter((c) => c.unitId === u.id).flatMap((c) => c.payments.filter(isLate)).reduce((a, p) => a + p.amount, 0);
                return (
                  <td key={u.id} className={`${x[st]} ${filter && !has(u.id, filter, contracts, tickets) ? x.dim : ''} ${focus === u.id ? x.focused : ''}`}>
                    <Link to={href('unit', u.id)} go={() => go('unit', u.id)}>
                      <b className={x.num}>{u.number}</b>
                      <span>{tenant ? firstName(tenant) : '\u00a0'}</span>
                      <em>{(flags.length > 1 ? flags.filter((f) => f !== 'occupied') : flags).map((f) => cellWord[f]).join('، ')}</em>
                      {owed > 0 && <strong className={x.money}>{money(owed)}</strong>}
                    </Link>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function BuildingsPage({ contracts, tickets, focus, onModal, href, go }: { contracts: Contract[]; tickets: Ticket[]; focus: string; onModal: (m: Modal) => void; href: Href; go: Go }) {
  const { buildings, units, unitById } = useData();
  const [filter, setFilter] = useState<Status | null>(null);
  const count = (st: Status) => units.filter((u) => has(u.id, st, contracts, tickets)).length;
  const fresh = unitById.get(focus);
  const addBuilding = (
    <button type="button" className={x.btn} onClick={() => onModal({ kind: 'building' })}>إضافة عمارة</button>
  );
  if (!buildings.length) {
    return (
      <>
        <h1 className={x.title}>العمائر</h1>
        <Blank title="لا توجد عمائر. أضف أول عمارة" action={addBuilding} />
      </>
    );
  }
  return (
    <>
      <header className={x.head}>
        <h1 className={x.title}>العمائر</h1>
        <div className={x.row}>
          {addBuilding}
          <Link className={x.primary} to={href('contracts', 'new')} go={() => go('contracts', 'new')}>
            <Icon name="plus" size={18} /> عقد جديد
          </Link>
        </div>
      </header>
      {fresh && (
        <p className={x.notice} role="status">
          {unitName(fresh)}: {flagsOf(fresh.id, contracts, tickets).map((f) => statusInfo[f].label).join('، ')}
        </p>
      )}
      <div className={x.legend} role="group" aria-label="تصفية الوحدات حسب الحالة">
        {(Object.keys(statusInfo) as Status[]).map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(filter === k ? null : k)}>
            {statusInfo[k].label} <b className={x.num}>{count(k)}</b>
          </button>
        ))}
      </div>
      {buildings.map((b) => <Register key={b.id} b={b} contracts={contracts} tickets={tickets} filter={filter} focus={focus} href={href} go={go} />)}
    </>
  );
}

/* ───────── صفحة الوحدة ───────── */
function UnitPage({ unit, contracts, tickets, extra, addReading, onModal, href, go }: {
  unit: Unit; contracts: Contract[]; tickets: Ticket[]; extra: Reading[]; addReading: (r: Reading) => void; onModal: (m: Modal) => void; href: Href; go: Go;
}) {
  const { units } = useData();
  const c = openContract(contracts, unit.id);
  const flags = flagsOf(unit.id, contracts, tickets);
  const own = contracts.filter((k) => k.unitId === unit.id);
  const debts = own.filter((k) => k !== c).flatMap((k) => k.payments.filter((p) => !p.paidOn && (isEnded(k) || isLate(p))).map((p) => ({ c: k, p })));
  const mine = tickets.filter((t) => t.unitId === unit.id);
  const readings = readingsFor(units, unit, extra);
  const history = readings.map((r, i) => ({ ...r, usedElec: i ? r.elec - readings[i - 1].elec : null, usedWater: i ? r.water - readings[i - 1].water : null })).slice(-6).reverse();
  const last = readings[readings.length - 1] as Reading | undefined;
  const [elec, setElec] = useState('');
  const [water, setWater] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = Number(elec);
    const b = Number(water);
    if (!elec || !water || !(a >= (last?.elec ?? 0)) || !(b >= (last?.water ?? 0))) {
      setError(last ? `أدخل قراءتين لا تقلان عن السابقة: الكهرباء ${last.elec} والماء ${last.water}.` : 'أدخل قراءتي الكهرباء والماء.');
      return;
    }
    setError('');
    run(() => {
      addReading({ date: todayIso(), elec: a, water: b });
      setElec('');
      setWater('');
    });
  };

  const rows: Row[] = [...debts, ...(c?.payments.map((p) => ({ c, p })) ?? [])];

  return (
    <>
      <header className={x.head}>
        <div>
          <Link className={x.back} to={href('buildings')} go={() => go('buildings')}>
            <Icon name="arrowR" size={16} /> العمائر
          </Link>
          <h1 className={x.title}>{unitName(unit)}</h1>
        </div>
        <div className={x.row}>{flags.map((f) => <Status key={f} t={statusInfo[f].tone}>{statusInfo[f].label}</Status>)}</div>
      </header>

      <dl className={x.facts}>
        <div><dt>الموقع</dt><dd>{unit.b.place}، الدور {unit.floor}</dd></div>
        <div><dt>المساحة</dt><dd>{arCount(unit.rooms, 'غرفة واحدة', 'غرفتان', 'غرف', 'غرفة')}، {unit.area} م²</dd></div>
        {c ? (
          <>
            <div><dt>المستأجر</dt><dd>{c.tenant}</dd></div>
            <div><dt>الجوال</dt><dd className={x.num}>{c.phone || 'غير مسجل'}</dd></div>
            <div><dt>رقم العقد</dt><dd className={x.num}>{c.no}</dd></div>
            <div><dt>بداية العقد</dt><dd><DateBoth iso={c.start} /></dd></div>
            <div><dt>نهاية العقد</dt><dd><DateBoth iso={endOf(c)} /></dd></div>
            <div><dt>الإيجار السنوي</dt><dd className={x.money}>{sar(c.annual)}</dd></div>
            <div><dt>طريقة السداد</dt><dd>{everyLabel[c.every]}</dd></div>
          </>
        ) : (
          <div><dt>الإيجار المقترح</dt><dd className={x.money}>{sar(unit.rent)}</dd></div>
        )}
      </dl>
      {c?.endedOn && <p className={x.hint}>جُدد العقد، ويبدأ العقد الجديد {longDate(c.endedOn)}.</p>}
      <div className={x.row}>
        {c ? (
          <>
            {!c.endedOn && daysBetween(todayIso(), endOf(c)) <= 90 && (
              <button type="button" className={x.btn} onClick={() => onModal({ kind: 'renew', contractId: c.id })}>جدّد العقد</button>
            )}
            <button type="button" className={x.dangerBtn} onClick={() => onModal({ kind: 'end', contractId: c.id })}>أنهِ العقد</button>
          </>
        ) : (
          <Link className={x.primary} to={href('contracts', unit.id)} go={() => go('contracts', unit.id)}>إنشاء عقد لهذه الوحدة</Link>
        )}
      </div>

      <section className={x.section}>
        <h2>جدول الدفعات</h2>
        {rows.length ? <PayTable rows={rows} label="دفعات الوحدة" showUnit={debts.length > 0} onModal={onModal} href={href} go={go} /> : <p className={x.hint}>لا توجد دفعات قبل إنشاء العقد.</p>}
      </section>

      <section className={x.section}>
        <h2>العدادات</h2>
        {history.length ? (
          <div className={x.scroll}>
            <table className={x.plain}>
              <thead>
                <tr><th scope="col">التاريخ</th><th scope="col">الكهرباء</th><th scope="col">استهلاك ك.و.س</th><th scope="col">الماء</th><th scope="col">استهلاك م³</th></tr>
              </thead>
              <tbody>
                {history.map((r, i) => (
                  <tr key={r.date + i}>
                    <td>{gDate(r.date, { day: 'numeric', month: 'numeric', year: 'numeric' })}</td>
                    <td className={x.money}>{r.elec}</td>
                    <td className={x.money}>{r.usedElec}</td>
                    <td className={x.money}>{r.water}</td>
                    <td className={x.money}>{r.usedWater}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={x.hint}>لا توجد قراءات بعد.</p>
        )}
        <form className={x.stack} onSubmit={submit} noValidate>
          <div className={x.formGrid}>
            <label className={x.field}><span>قراءة الكهرباء</span><input className={x.input} inputMode="numeric" value={elec} onChange={(e) => setElec(e.target.value.replace(/\D/g, ''))} /></label>
            <label className={x.field}><span>قراءة الماء</span><input className={x.input} inputMode="numeric" value={water} onChange={(e) => setWater(e.target.value.replace(/\D/g, ''))} /></label>
            <button className={x.btn} disabled={pending}>{pending ? 'جارٍ الحفظ…' : 'حفظ القراءة'}</button>
          </div>
          {error && <p className={x.error} role="alert">{error}</p>}
        </form>
      </section>

      <section className={x.section}>
        <h2>سجل الصيانة</h2>
        {mine.length ? (
          <ul className={x.history}>
            {[...mine].sort((a, b) => b.created.localeCompare(a.created)).map((t) => (
              <li key={t.id}>
                <span>{longDate(t.created)}</span>
                <div>
                  <button type="button" className={x.textLink} onClick={() => onModal({ kind: 'view', ticketId: t.id })}>{t.category}، <span className={x.num}>{t.id}</span></button>
                  <p>{t.text}</p>
                </div>
                <Status t={t.closedOn ? 'ok' : 'warn'}>{t.closedOn ? 'مغلق' : t.tech ? 'قيد التنفيذ' : 'جديد'}</Status>
              </li>
            ))}
          </ul>
        ) : (
          <p className={x.hint}>لا توجد طلبات لهذه الوحدة.</p>
        )}
        <div className={x.row}><Link className={x.btn} to={href('maintenance', unit.id)} go={() => go('maintenance', unit.id)}>طلب صيانة</Link></div>
      </section>
    </>
  );
}

/* ───────── معالج العقد الجديد ───────── */
function Wizard({ preset, contracts, onCreate, href, go }: { preset: string; contracts: Contract[]; onCreate: (c: Contract) => void; href: Href; go: Go }) {
  const { units, unitById } = useData();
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
    run(() => onCreate({ id: uid(), no: nextNo(contracts), manual: true, unitId, tenant: tenant.trim(), phone, start, months, annual: Number(annual), every, payments: schedule(start, months, Number(annual), every) }));
  };
  const err = (k: string) => errors[k] && <em className={x.error} role="alert">{errors[k]}</em>;

  return (
    <>
      <header className={x.head}>
        <div>
          <Link className={x.back} to={href('contracts')} go={() => go('contracts')}><Icon name="arrowR" size={16} /> العقود</Link>
          <h1 className={x.title}>عقد إيجار جديد</h1>
        </div>
      </header>
      <ol className={x.steps}>
        {['الوحدة والمستأجر', 'المدة والمبلغ', 'جدول الدفعات'].map((l, i) => (
          <li key={l} aria-current={i === step ? 'step' : undefined}>{i + 1}. {l}</li>
        ))}
      </ol>
      {!free.length ? (
        <Blank title="لا توجد وحدات شاغرة" hint={units.length ? 'أنهِ عقداً لتصبح وحدته متاحة.' : 'أضف عمارة أولاً.'} />
      ) : (
        <form className={x.wizard} onSubmit={next} noValidate>
          {step === 0 && (
            <div className={x.formGrid}>
              <label className={x.field}>
                <span>الوحدة الشاغرة</span>
                <select className={x.input} value={unitId} onChange={(e) => { setUnitId(e.target.value); setAnnual(String(unitById.get(e.target.value)?.rent ?? '')); }}>
                  <option value="">اختر وحدة</option>
                  {free.map((u) => <option key={u.id} value={u.id}>{unitName(u)}</option>)}
                </select>
                {err('unit')}
              </label>
              <label className={x.field}><span>اسم المستأجر</span><input className={x.input} value={tenant} onChange={(e) => setTenant(e.target.value)} />{err('tenant')}</label>
              <label className={x.field}><span>رقم الجوال</span><input className={x.input} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />{err('phone')}</label>
            </div>
          )}
          {step === 1 && (
            <div className={x.formGrid}>
              <label className={x.field}>
                <span>تاريخ البداية</span>
                <input className={x.input} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
                {start && <small className={x.hint}>الموافق {hijri(start)}</small>}
                {err('start')}
              </label>
              <label className={x.field}>
                <span>مدة العقد</span>
                <select className={x.input} value={months} onChange={(e) => { const m = Number(e.target.value); setMonths(m); setEvery((v) => Math.min(v, m)); }}>
                  <option value={6}>6 أشهر</option><option value={12}>سنة</option><option value={24}>سنتان</option>
                </select>
              </label>
              <label className={x.field}>
                <span>دورة السداد</span>
                <select className={x.input} value={every} onChange={(e) => setEvery(Number(e.target.value))}>
                  {[1, 3, 6, 12].filter((n) => n <= months).map((n) => <option key={n} value={n}>{everyLabel[n]}</option>)}
                </select>
              </label>
              <label className={x.field}><span>الإيجار السنوي (ر.س)</span><input className={x.input} inputMode="numeric" value={annual} onChange={(e) => setAnnual(e.target.value.replace(/\D/g, ''))} />{err('annual')}</label>
            </div>
          )}
          {step === 2 && unit && (
            <>
              <p>{tenant.trim()}، {unitName(unit)}، من {longDate(start)} إلى {longDate(endOf({ start, months }))}.</p>
              <div className={x.scroll}>
                <table className={x.plain}>
                  <thead><tr><th scope="col">الاستحقاق</th><th scope="col">المبلغ</th></tr></thead>
                  <tbody>
                    {rows.map((p) => <tr key={p.id}><td><DateBoth iso={p.due} /></td><td className={x.money}>{money(p.amount)}</td></tr>)}
                  </tbody>
                  <tfoot><tr><th scope="row">إجمالي العقد</th><td className={x.money}>{sar(rows.reduce((a, p) => a + p.amount, 0))}</td></tr></tfoot>
                </table>
              </div>
            </>
          )}
          <div className={x.row}>
            {step > 0 && <button type="button" className={x.btn} onClick={() => setStep(step - 1)} disabled={pending}>السابق</button>}
            <button className={x.primary} disabled={pending}>{step < 2 ? 'التالي' : pending ? 'جارٍ إنشاء العقد…' : 'إنشاء العقد'}</button>
          </div>
        </form>
      )}
    </>
  );
}

/* ───────── قائمة العقود ───────── */
function ContractsPage({ contracts, onModal, href, go }: { contracts: Contract[]; onModal: (m: Modal) => void; href: Href; go: Go }) {
  const [query, setQuery] = useState('');
  const { unitById } = useData();
  const [view, setView] = useState<'active' | 'soon' | 'expired' | 'ended'>('active');
  const today = todayIso();
  const inView = contracts.filter((c) => {
    if (view === 'ended') return isEnded(c);
    if (isEnded(c)) return false;
    if (view === 'expired') return isExpired(c);
    return !isExpired(c) && (view === 'active' || daysBetween(today, endOf(c)) <= 90);
  });
  const q = norm(query);
  const list = inView
    .filter((c) => !q || norm(`${c.tenant} ${unitName(unitById.get(c.unitId)!)} ${c.no}`).includes(q))
    .sort((a, b) => endOf(a).localeCompare(endOf(b)));
  return (
    <>
      <header className={x.head}>
        <h1 className={x.title}>العقود</h1>
        <Link className={x.primary} to={href('contracts', 'new')} go={() => go('contracts', 'new')}><Icon name="plus" size={18} /> عقد جديد</Link>
      </header>
      <div className={x.filters}>
        <div className={x.legend} role="group" aria-label="حالة العقود">
          {([['active', 'سارية'], ['soon', 'تنتهي خلال 90 يوماً'], ['expired', 'منتهية المدة'], ['ended', 'منتهية']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>
          ))}
        </div>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input className={x.input} aria-label="ابحث بالمستأجر أو الوحدة" placeholder="ابحث بالمستأجر أو الوحدة" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      {!list.length ? (
        q ? (
          <Blank title="لا نتائج لهذا البحث" action={<button type="button" className={x.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
        ) : (
          <Blank title="لا توجد عقود في هذا التصنيف" />
        )
      ) : (
        <div className={x.tableBox}>
          <table className={x.table} aria-label="العقود">
            <thead>
              <tr>
                {['رقم العقد', 'المستأجر', 'الوحدة', 'البداية', 'النهاية', 'الإيجار', 'المسدد', 'الحالة'].map((h) => <th key={h} scope="col">{h}</th>)}
                <th scope="col"><span className={x.srOnly}>إجراء</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const u = unitById.get(c.unitId)!;
                const left = daysBetween(today, endOf(c));
                const paid = c.payments.filter((p) => p.paidOn).length;
                const ended = isEnded(c);
                const upcoming = isUpcoming(c);
                const renewed = !ended && !!c.endedOn;
                return (
                  <tr key={c.id}>
                    <td data-label="رقم العقد" className={x.money}>{c.no}</td>
                    <td data-label="المستأجر">
                      <Link className={x.rowTitle} to={href('unit', u.id)} go={() => go('unit', u.id)}>{c.tenant}</Link>
                      <small className={x.num}>{c.phone || 'غير مسجل'}</small>
                    </td>
                    <td data-label="الوحدة">{unitName(u)}</td>
                    <td data-label="البداية"><DateBoth iso={c.start} /></td>
                    <td data-label="النهاية"><DateBoth iso={shownEnd(c)} /></td>
                    <td data-label="الإيجار"><span className={x.money}>{money(c.annual)}</span><small>{everyLabel[c.every]}</small></td>
                    <td data-label="المسدد">{paid} من {c.payments.length}</td>
                    <td data-label="الحالة">
                      <Status t={ended || upcoming ? 'info' : renewed ? 'ok' : left < 0 ? 'bad' : left <= 90 ? 'warn' : 'ok'}>
                        {ended ? 'منتهٍ' : upcoming ? 'لم يبدأ' : renewed ? 'مُجدد' : left < 0 ? 'منتهية المدة' : left === 0 ? 'ينتهي اليوم' : left <= 90 ? `باقي ${arCount(left, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}` : 'ساري'}
                      </Status>
                    </td>
                    <td className={x.actionCell}>
                      {!ended && (
                        <div className={x.row}>
                          {!renewed && left <= 90 && <button type="button" className={x.textLink} onClick={() => onModal({ kind: 'renew', contractId: c.id })}>جدّد العقد</button>}
                          <button type="button" className={x.dangerLink} onClick={() => onModal({ kind: 'end', contractId: c.id })}>أنهِ العقد</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── التحصيل ───────── */
const weekdays = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const hijriDay = (iso: string) => new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric' }).format(new Date(`${iso}T00:00:00`));

function RentPage({ contracts, onModal, href, go }: { contracts: Contract[]; onModal: (m: Modal) => void; href: Href; go: Go }) {
  const { unitById } = useData();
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
  const q = norm(query);
  const list = inMonth.filter(
    ({ c, p }) => (!day || p.due === day) && (show === 'all' || (show === 'paid') === !!p.paidOn) && (!q || norm(`${c.tenant} ${unitName(unitById.get(c.unitId)!)} ${c.no}`).includes(q)),
  );
  // visible month plus every arrear; the BOM lets Excel read the Arabic
  const exportCsv = () => {
    const rows = [...overdue.filter((r) => r.p.due.slice(0, 7) !== month.slice(0, 7)), ...inMonth];
    const cell = (v: string | number) => `"${String(v).replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`;
    const lines = [
      ['العقد', 'المستأجر', 'الجوال', 'الوحدة', 'الاستحقاق', 'المبلغ', 'الحالة', 'تاريخ السداد'],
      ...rows.map(({ c, p }) => [c.no, c.tenant, c.phone, unitName(unitById.get(c.unitId)!), p.due, p.amount, p.paidOn ? 'مسددة' : isLate(p) ? 'متأخرة' : 'قادمة', p.paidOn ?? '']),
    ];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `rent-${month.slice(0, 7)}.csv`;
    a.click();
    // revoking in the same tick can cancel the download
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const first = new Date(`${month}T00:00:00Z`).getUTCDay();
  const length = daysBetween(month, addMonths(month, 1));
  const move = (n: number) => { setMonth(addMonths(month, n)); setDay(''); };

  const filtered = q || day || show !== 'all';

  return (
    <>
      <header className={x.head}>
        <h1 className={x.title}>التحصيل</h1>
        <div className={x.month}>
          <button type="button" className={x.iconBtn} aria-label="الشهر السابق" onClick={() => move(-1)}><Icon name="chevR" /></button>
          <h2>{gDate(month, { month: 'long', year: 'numeric' })}</h2>
          <button type="button" className={x.iconBtn} aria-label="الشهر التالي" onClick={() => move(1)}><Icon name="chevL" /></button>
        </div>
        {all.length > 0 && <button type="button" className={x.textLink} onClick={exportCsv}>تصدير CSV</button>}
      </header>

      <div className={x.rent}>
        <section className={x.section}>
          <h2>{day ? `دفعات ${longDate(day)}` : 'دفعات الشهر'}</h2>
          <div className={x.filters}>
            <div className={x.legend} role="group" aria-label="تصفية الدفعات">
              {([['all', 'الكل'], ['open', 'غير مسددة'], ['paid', 'مسددة']] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
              ))}
            </div>
            <label className={x.search}>
              <Icon name="search" size={18} />
              <input className={x.input} aria-label="ابحث بالمستأجر" placeholder="ابحث بالمستأجر" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>
          {list.length ? (
            <PayTable rows={list} label="دفعات الشهر" showUnit onModal={onModal} href={href} go={go}
              foot={filtered ? undefined : [['المستحق', expected], ['المحصّل', collected], ['المتبقي', expected - collected]]} />
          ) : (
            <Blank
              title={filtered ? 'لا دفعات تطابق التصفية' : 'لا دفعات مستحقة في هذا الشهر'}
              action={filtered ? <button type="button" className={x.btn} onClick={() => { setQuery(''); setDay(''); setShow('all'); }}>مسح التصفية</button> : undefined}
            />
          )}
        </section>

        <aside className={x.calendar} aria-label="تقويم الاستحقاقات">
          <p className={x.hint}>أول الشهر {hijri(month)}</p>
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
        </aside>
      </div>

      <section className={x.section}>
        <h2>المتأخرات</h2>
        {overdue.length ? (
          <PayTable rows={overdue} label="الدفعات المتأخرة" showUnit onModal={onModal} href={href} go={go} foot={[['مجموع المتأخرات', sum(overdue)]]} />
        ) : (
          <Blank title="لا توجد دفعات متأخرة" />
        )}
      </section>
    </>
  );
}

/* ───────── الصيانة ───────── */
const closedCost = (cost = 0) => (cost ? `التكلفة ${sar(cost, 2)} منها ضريبة 15% بقيمة ${sar((cost * 15) / 115, 2)}` : 'دون تكلفة');
function MaintenancePage({ tickets, assign, onModal, href, go }: { tickets: Ticket[]; assign: (id: string, tech: string) => void; onModal: (m: Modal) => void; href: Href; go: Go }) {
  const { unitById } = useData();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const groups: { key: string; label: string; items: Ticket[] }[] = [
    { key: 'new', label: 'بانتظار فني', items: tickets.filter((t) => !t.closedOn && !t.tech) },
    { key: 'work', label: 'قيد التنفيذ', items: tickets.filter((t) => !t.closedOn && t.tech) },
    { key: 'done', label: 'مغلقة', items: tickets.filter((t) => t.closedOn) },
  ];
  return (
    <>
      <header className={x.head}>
        <h1 className={x.title}>الصيانة</h1>
        <button type="button" className={x.primary} onClick={() => onModal({ kind: 'ticket' })}><Icon name="plus" size={18} /> طلب جديد</button>
      </header>
      {groups.map((g) => (
        <section key={g.key} className={x.section}>
          <h2>{g.label} <span className={x.num}>{g.items.length}</span></h2>
          {!g.items.length && <p className={x.hint}>لا توجد طلبات هنا.</p>}
          {g.items.length > 0 && (
            <ul className={x.tickets}>
              {g.items.map((t) => {
                const u = unitById.get(t.unitId)!;
                return (
                  <li key={t.id}>
                    <div>
                      <h3>{t.category} <small className={x.num}>{t.id}</small></h3>
                      {t.urgent && !t.closedOn && <Status t="bad">عاجل</Status>}
                    </div>
                    <div>
                      <p>{t.text}</p>
                      <Link className={x.back} to={href('unit', u.id)} go={() => go('unit', u.id)}>{unitName(u)}</Link>
                    </div>
                    <small>فُتح {longDate(t.created)}</small>
                    <div>
                      {g.key === 'new' && (
                        <div className={x.row}>
                          <select className={x.input} aria-label={`الفني للطلب ${t.category} في ${unitName(u)}`} value={picked[t.id] ?? ''} onChange={(e) => setPicked({ ...picked, [t.id]: e.target.value })}>
                            <option value="">اختر فنياً</option>
                            {technicians.map((n) => <option key={n}>{n}</option>)}
                          </select>
                          <button type="button" className={x.btn} disabled={!picked[t.id]} onClick={() => assign(t.id, picked[t.id])}>أسند</button>
                        </div>
                      )}
                      {g.key === 'work' && (
                        <div className={x.row}>
                          <span>{t.tech}</span>
                          <button type="button" className={x.btn} onClick={() => onModal({ kind: 'close', ticketId: t.id })}>أغلق الطلب</button>
                        </div>
                      )}
                      {t.closedOn && <small>أُغلق {longDate(t.closedOn)}، {closedCost(t.cost)}</small>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

/* ───────── النوافذ الحوارية ───────── */
function Actions({ label, pending, onClose, danger, quiet }: { label: string; pending: boolean; onClose: () => void; danger?: boolean; quiet?: boolean }) {
  return (
    <div className={x.row}>
      <button className={danger ? x.dangerBtn : quiet ? x.btn : x.primary} disabled={pending}>{pending ? 'جارٍ التنفيذ…' : label}</button>
      <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
    </div>
  );
}

function PayDialog({ c, p, no, onClose, onPay }: { c: Contract; p: Payment; no: number; onClose: () => void; onPay: (date: string, method: string) => void }) {
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState(methods[0]);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const { unitById } = useData();
  return (
    <Dialog title="تسجيل دفعة" onClose={onClose}>
      <form className={x.stack} noValidate onSubmit={(e) => {
        e.preventDefault();
        if (!date || date > todayIso()) { setError('حدد تاريخ استلام لا يتجاوز اليوم.'); return; }
        setError('');
        run(() => onPay(date, method));
      }}>
        <p>{c.tenant}، {unitName(unitById.get(c.unitId)!)}: <strong>{money(p.amount)}</strong> استحقاق {longDate(p.due)}.</p>
        <label className={x.field}><span>تاريخ الاستلام</span><input className={x.input} type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className={x.field}><span>طريقة الدفع</span><select className={x.input} value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m}>{m}</option>)}</select></label>
        <div className={x.preview}><Stub no={no} date={date || todayIso()} method={method} /></div>
        {error && <p className={x.error} role="alert">{error}</p>}
        <Actions label="سجّل الدفعة" pending={pending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function RemindDialog({ c, p, onClose, onSent }: { c: Contract; p: Payment; onClose: () => void; onSent: () => void }) {
  const [formal, setFormal] = useState(false);
  const [copied, setCopied] = useState('');
  const [pending, run] = usePending();
  const u = useData().unitById.get(c.unitId)!;
  const when = `${longDate(p.due)} (${hijri(p.due)})`;
  // drop the file note kept beside a partly documented name
  const name = c.tenant.replace(/\s*\(.*\)$/, '');
  const text = formal
    ? `المكرم ${name}، نفيدكم بأن دفعة الإيجار البالغة ${money(p.amount)} عن ${unitName(u)} (عقد ${c.no}) استحقت بتاريخ ${when} ولم تُسدد. نأمل السداد خلال 5 أيام. إدارة الأملاك.`
    : `السلام عليكم ${name}، تذكير بدفعة إيجار ${unitName(u)} وقدرها ${money(p.amount)}، استحقاقها ${when}، عقد ${c.no}. إن كان السداد قد تم فنرجو إرسال الإيصال.`;
  // sample contracts never carry a number into the link; the sender picks the chat
  const wa = `https://wa.me/${c.manual ? `966${c.phone.slice(1)}` : ''}?text=${encodeURIComponent(text)}`;
  return (
    <Dialog title="معاينة رسالة التذكير" onClose={onClose}>
      <form className={x.stack} onSubmit={(e) => { e.preventDefault(); run(onSent); }}>
        <div className={x.segmented} role="group" aria-label="صيغة الرسالة">
          <button type="button" aria-pressed={!formal} onClick={() => setFormal(false)}>ودية</button>
          <button type="button" aria-pressed={formal} onClick={() => setFormal(true)}>رسمية</button>
        </div>
        <p className={x.hint}>إلى <span className={x.num}>{c.phone || 'غير مسجل'}</span></p>
        <p className={x.bubble}>{text}</p>
        {c.phone ? (
          <a className={x.primary} href={wa} target="_blank" rel="noreferrer">فتح في واتساب</a>
        ) : (
          <>
            <button type="button" className={x.primary} disabled>فتح في واتساب</button>
            <p className={x.hint}>لا يوجد جوال مسجل لهذا المستأجر.</p>
          </>
        )}
        <button type="button" className={x.btn} onClick={() => {
          const failed = () => setCopied('تعذر النسخ، حدد النص وانسخه يدوياً.');
          if (!navigator.clipboard) return failed();
          navigator.clipboard.writeText(text).then(() => setCopied('نُسخت الرسالة.'), failed);
        }}>
          <Icon name="copy" size={16} /> نسخ النص
        </button>
        {copied && <p className={x.hint} role="status">{copied}</p>}
        <Actions label="سجّلها مرسلة" quiet pending={pending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function RenewDialog({ c, no, onClose, onRenew }: { c: Contract; no: string; onClose: () => void; onRenew: (next: Contract) => void }) {
  const [annual, setAnnual] = useState(String(c.annual));
  const [months, setMonths] = useState(12);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const start = addDays(endOf(c), 1);
  const every = Math.min(c.every, months);
  return (
    <Dialog title={`تجديد عقد ${c.tenant}`} onClose={onClose}>
      <form className={x.stack} noValidate onSubmit={(e) => {
        e.preventDefault();
        if (!(Number(annual) >= 5000)) { setError('أدخل إيجاراً سنوياً لا يقل عن 5,000.'); return; }
        setError('');
        run(() => onRenew({ ...c, id: uid(), no, start, months, annual: Number(annual), every, payments: schedule(start, months, Number(annual), every) }));
      }}>
        <p>يبدأ العقد الجديد {longDate(start)} وينتهي {longDate(endOf({ start, months }))}.</p>
        <label className={x.field}><span>مدة التجديد</span><select className={x.input} value={months} onChange={(e) => setMonths(Number(e.target.value))}><option value={6}>6 أشهر</option><option value={12}>سنة</option><option value={24}>سنتان</option></select></label>
        <label className={x.field}><span>الإيجار السنوي (ر.س)</span><input className={x.input} inputMode="numeric" value={annual} onChange={(e) => setAnnual(e.target.value.replace(/\D/g, ''))} /></label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <Actions label="جدّد العقد" pending={pending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function EndDialog({ c, onClose, onEnd }: { c: Contract; onClose: () => void; onEnd: () => void }) {
  const [pending, run] = usePending();
  const overdue = c.payments.filter(isLate).reduce((a, p) => a + p.amount, 0);
  return (
    <Dialog title="إنهاء العقد" onClose={onClose}>
      <form className={x.stack} onSubmit={(e) => { e.preventDefault(); run(onEnd); }}>
        <p>{isUpcoming(c) ? `سيُلغى عقد ${c.tenant} الذي لم يبدأ بعد، وتُلغى دفعاته غير المسددة.` : `سينتهي عقد ${c.tenant} اليوم وتُلغى الدفعات القادمة.${c.endedOn ? ' وسيُلغى عقد التجديد أيضاً.' : ''}`} {overdue > 0 ? `تبقى المتأخرات ${money(overdue)} مطلوبة.` : ''}</p>
        <Actions label="أنهِ العقد" pending={pending} onClose={onClose} danger />
      </form>
    </Dialog>
  );
}

function TicketDialog({ preset, no, onClose, onAdd }: { preset: string; no: string; onClose: () => void; onAdd: (t: Ticket) => void }) {
  const { units } = useData();
  const [unitId, setUnitId] = useState(preset);
  const [category, setCategory] = useState(categories[0]);
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [errors, setErrors] = useState<{ unit?: string; text?: string }>({});
  const [pending, run] = usePending();
  return (
    <Dialog title="طلب صيانة جديد" onClose={onClose}>
      <form className={x.stack} noValidate onSubmit={(e) => {
        e.preventDefault();
        const found = { unit: unitId ? undefined : 'اختر الوحدة.', text: text.trim().length >= 8 ? undefined : 'صف المشكلة بثمانية أحرف على الأقل.' };
        setErrors(found);
        if (found.unit || found.text) return;
        run(() => onAdd({ id: no, unitId, category, text: text.trim(), urgent, created: todayIso() }));
      }}>
        <label className={x.field}>
          <span>الوحدة</span>
          <select className={x.input} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">اختر وحدة</option>
            {units.map((u) => <option key={u.id} value={u.id}>{unitName(u)}</option>)}
          </select>
          {errors.unit && <em className={x.error} role="alert">{errors.unit}</em>}
        </label>
        <label className={x.field}><span>النوع</span><select className={x.input} value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className={x.field}>
          <span>وصف المشكلة</span>
          <textarea className={x.input} value={text} onChange={(e) => setText(e.target.value)} />
          {errors.text && <em className={x.error} role="alert">{errors.text}</em>}
        </label>
        <label className={x.check}><input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} /> طلب عاجل</label>
        <Actions label="افتح الطلب" pending={pending} onClose={onClose} />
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
      <form className={x.stack} noValidate onSubmit={(e) => {
        e.preventDefault();
        if (!cost || !Number.isFinite(Number(cost))) { setError('أدخل التكلفة، أو 0 إن كانت دون مقابل.'); return; }
        run(() => onDone(Number(cost)));
      }}>
        <label className={x.field}><span>التكلفة شاملة الضريبة (ر.س)</span><input className={x.input} inputMode="decimal" dir="ltr" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ''))} /></label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <Actions label="أغلق الطلب" pending={pending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

function TicketView({ t, assign, onCloseTicket, onClose }: { t: Ticket; assign: (tech: string) => void; onCloseTicket: () => void; onClose: () => void }) {
  const u = useData().unitById.get(t.unitId)!;
  return (
    <Dialog title={`طلب ${t.id}`} onClose={onClose}>
      <div className={x.stack}>
        <p>{t.category}، {unitName(u)}{t.urgent ? '، عاجل' : ''}</p>
        <p>{t.text}</p>
        <p className={x.hint}>فُتح {longDate(t.created)}{t.tech ? `، الفني: ${t.tech}` : ''}</p>
        {t.closedOn ? (
          <p className={x.hint}>أُغلق {longDate(t.closedOn)}، {closedCost(t.cost)}</p>
        ) : (
          <label className={x.field}>
            <span>الفني</span>
            <select className={x.input} value={t.tech ?? ''} onChange={(e) => e.target.value && assign(e.target.value)}>
              <option value="">اختر فنياً</option>
              {technicians.map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        )}
        <div className={x.row}>
          {!t.closedOn && <button type="button" className={x.primary} onClick={onCloseTicket}>أغلق الطلب</button>}
          <button type="button" className={x.btn} onClick={onClose}>رجوع</button>
        </div>
      </div>
    </Dialog>
  );
}

function BuildingDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (b: Building) => void }) {
  const [form, setForm] = useState({ name: '', place: '', floors: '', perFloor: '', rent: '' });
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const field = (key: keyof typeof form, label: string, numeric?: boolean) => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} inputMode={numeric ? 'numeric' : undefined} value={form[key]} onChange={(e) => setForm({ ...form, [key]: numeric ? e.target.value.replace(/\D/g, '') : e.target.value })} />
    </label>
  );
  return (
    <Dialog title="إضافة عمارة" onClose={onClose}>
      <form className={x.stack} noValidate onSubmit={(e) => {
        e.preventDefault();
        const name = form.name.trim();
        const place = form.place.trim();
        const floors = Number(form.floors);
        const perFloor = Number(form.perFloor);
        const rent = Number(form.rent);
        if (!name || !place) return setError('اكتب اسم العمارة والحي.');
        if (!(floors >= 1 && floors <= 12 && perFloor >= 1 && perFloor <= 6)) return setError('الأدوار من 1 إلى 12، ووحدات الدور من 1 إلى 6.');
        if (!(rent >= 5000)) return setError('أدخل إيجاراً سنوياً لا يقل عن 5,000.');
        setError('');
        run(() => onAdd({ id: `b${uid()}`, name, place, floors, perFloor, rent, step: 0 }));
      }}>
        {field('name', 'اسم العمارة')}
        {field('place', 'الحي والمدينة')}
        {field('floors', 'عدد الأدوار', true)}
        {field('perFloor', 'وحدات كل دور', true)}
        {field('rent', 'الإيجار السنوي للوحدة (ر.س)', true)}
        {error && <p className={x.error} role="alert">{error}</p>}
        <Actions label="أضف العمارة" pending={pending} onClose={onClose} />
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
  const [buildings, setBuildings] = usePersisted<Building[]>('amlak:v2:buildings', seedBuildings);
  const [contracts, setContracts] = usePersisted<Contract[]>('amlak:v2:contracts', seedContracts);
  const [tickets, setTickets] = usePersisted<Ticket[]>('amlak:v2:tickets', seedTickets);
  const [readings, setReadings] = usePersisted<Record<string, Reading[]>>('amlak:v2:readings', {});
  const data = useMemo(() => indexUnits(buildings), [buildings]);
  const { unitById } = data;
  const [undo, setUndo] = useState<{ text: string; back: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  const [modal, setModal] = useState<Modal | null>(null);
  const [toast, say] = useToast();
  const unit = unitById.get(param);
  useTitle(`${page === 'unit' && unit ? unitName(unit) : titles[page]} | أملاك`);

  const close = () => setModal(null);
  const patchPayment = (contractId: string, paymentId: string, patch: Partial<Payment>) =>
    setContracts((all) => all.map((c) => (c.id === contractId ? { ...c, payments: c.payments.map((p) => (p.id === paymentId ? { ...p, ...patch } : p)) } : c)));
  // the pending undo restores a whole snapshot, so any other change has to drop it
  const done = (message: string) => { close(); setUndo(null); say(message); };
  const undoable = (text: string, back: () => void) => { close(); setUndo({ text, back }); };
  const assign = (id: string, tech: string) => {
    const before = tickets;
    setTickets((all) => all.map((t) => (t.id === id ? { ...t, tech } : t)));
    setUndo({ text: 'أُسند الطلب إلى الفني', back: () => setTickets(before) });
  };
  const viewed = modal?.kind === 'view' ? tickets.find((t) => t.id === modal.ticketId) : undefined;
  useStartBlank(() => {
    const seeded = new Set(unitsOf(buildings.filter((b) => b.sample)).map((u) => u.id));
    setBuildings((all) => all.filter((b) => !b.sample));
    setContracts((all) => all.filter((c) => !seeded.has(c.unitId)));
    setTickets((all) => all.filter((t) => !seeded.has(t.unitId)));
    setReadings((all) => Object.fromEntries(Object.entries(all).filter(([id]) => !seeded.has(id))));
    setUndo(null);
    close();
    go('buildings');
  });

  const target = modal && 'contractId' in modal ? contracts.find((c) => c.id === modal.contractId) : undefined;
  const payment = target && modal && 'paymentId' in modal ? target.payments.find((p) => p.id === modal.paymentId) : undefined;
  const ticketPreset = page === 'maintenance' && unit ? unit.id : '';
  const ticketOpen = modal?.kind === 'ticket' || !!ticketPreset;
  const closeTicket = () => { close(); if (ticketPreset) go('maintenance'); };

  let body: ReactNode;
  if (page === 'buildings') {
    body = param && !unit ? <NotFound what="عمارة غير معروفة" href={href} go={go} /> : <BuildingsPage contracts={contracts} tickets={tickets} focus={param} onModal={setModal} href={href} go={go} />;
  } else if (page === 'unit') {
    body = unit ? (
      <UnitPage key={unit.id} unit={unit} contracts={contracts} tickets={tickets} extra={readings[unit.id] ?? []} onModal={setModal} href={href} go={go}
        addReading={(r) => { setUndo(null); setReadings((all) => ({ ...all, [unit.id]: [...(all[unit.id] ?? []), r] })); say('حُفظت القراءة'); }} />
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
          <Blank title={unitName(unit)} hint="أنهِ العقد الحالي قبل إنشاء عقد جديد."
            action={<Link className={x.primary} to={href('contracts')} go={() => go('contracts')}>عرض العقود</Link>} />
        </>
      );
    } else {
      body = (
        <Wizard key={param} preset={param} contracts={contracts} href={href} go={go}
          onCreate={(c) => { setUndo(null); setContracts((all) => [...all, c]); say('أُنشئ العقد وجدول دفعاته'); go('buildings', c.unitId); }} />
      );
    }
  } else if (page === 'rent') {
    body = <RentPage contracts={contracts} onModal={setModal} href={href} go={go} />;
  } else {
    body = param && !unit ? (
      <NotFound what="وحدة غير معروفة" href={href} go={go} />
    ) : (
      <MaintenancePage tickets={tickets} onModal={setModal} href={href} go={go}
        assign={assign} />
    );
  }

  return (
    <Data.Provider value={data}>
    <div className={x.theme}>
      <header className={x.bar}>
        <Link className={x.brand} to={href('buildings')} go={() => go('buildings')}>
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
        <PayDialog c={target} p={payment} no={nextReceipt(contracts)} onClose={close} onPay={(date, method) => { const before = contracts; patchPayment(target.id, payment.id, { paidOn: date, method, receipt: nextReceipt(contracts) }); undoable(`سُجلت دفعة ${money(payment.amount)}`, () => setContracts(before)); }} />
      )}
      {modal?.kind === 'remind' && target && payment && (
        <RemindDialog c={target} p={payment} onClose={close} onSent={() => { patchPayment(target.id, payment.id, { remindedOn: todayIso() }); done('سُجل التذكير'); }} />
      )}
      {modal?.kind === 'renew' && target && (
        <RenewDialog c={target} no={nextNo(contracts)} onClose={close} onRenew={(next) => { setContracts((all) => [...all.map((c) => (c.id === target.id ? { ...c, endedOn: next.start } : c)), next]); done('جُدد العقد'); }} />
      )}
      {modal?.kind === 'end' && target && (
        <EndDialog c={target} onClose={close} onEnd={() => {
          const today = todayIso();
          const before = contracts;
          const cancelling = isUpcoming(target);
          const end = (c: Contract): Contract => ({ ...c, endedOn: today, payments: c.payments.filter((p) => p.paidOn || p.due <= today) });
          setContracts((all) => all.map((c) => {
            if (c.id === target.id) return end(c);
            if (c.unitId !== target.unitId || isEnded(c)) return c;
            // cancelling a renewal reopens the running contract; ending the running one drops its renewal
            if (cancelling) return { ...c, endedOn: undefined };
            return isUpcoming(c) ? end(c) : c;
          }));
          undoable(cancelling ? 'أُلغي العقد الذي لم يبدأ' : 'أُنهي العقد وأصبحت الوحدة شاغرة', () => setContracts(before));
        }} />
      )}
      {modal?.kind === 'close' && (
        <CloseDialog onClose={close} onDone={(cost) => { const before = tickets; setTickets((all) => all.map((t) => (t.id === modal.ticketId ? { ...t, cost, closedOn: todayIso() } : t))); undoable('أُغلق الطلب', () => setTickets(before)); }} />
      )}
      {viewed && (
        <TicketView t={viewed} onClose={close} assign={(tech) => assign(viewed.id, tech)} onCloseTicket={() => setModal({ kind: 'close', ticketId: viewed.id })} />
      )}
      {modal?.kind === 'building' && (
        <BuildingDialog onClose={close} onAdd={(b) => { setBuildings((all) => [...all, b]); done('أُضيفت العمارة'); }} />
      )}
      {ticketOpen && (
        <TicketDialog key={ticketPreset} preset={ticketPreset} no={`ص-${serial(tickets.map((t) => t.id))}`} onClose={closeTicket} onAdd={(t) => { setUndo(null); setTickets((all) => [t, ...all]); closeTicket(); say('فُتح طلب الصيانة'); }} />
      )}
      {undo && (
        <div className={x.undo} role="status">
          <span>{undo.text}</span>
          <button type="button" onClick={() => { undo.back(); setUndo(null); }}>تراجع</button>
        </div>
      )}
      <div className={x.toast}><Toast toast={toast} /></div>
    </div>
    </Data.Provider>
  );
}
