import '@fontsource/el-messiri/600.css';
import '@fontsource/el-messiri/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useEffect, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from 'react';
import x from './baqa.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast, s } from '../ui';

const PAGES = ['build', 'card', 'send', 'orders', 'dates'] as const;
type Page = (typeof PAGES)[number];

const MIN_STEMS = 5;
const MAX_STEMS = 24;
const DELIVERY = 27;
const MAX_AHEAD = 60;

/* local calendar day: the UTC date is still "yesterday" after midnight in Riyadh */
const todayIso = () => new Date().toLocaleDateString('en-CA');
const VAT = 0.15;
const MSG_MAX = 160;
/* tracking simulation, in seconds */
const STEP_AT = [0, 5, 14, 26];
const STEPS = [
  { title: 'استلمنا الطلب', note: 'الطلب عند المنسّقة' },
  { title: 'قيد التجهيز', note: 'قص السيقان والتغليف وكتابة البطاقة' },
  { title: 'المندوب في الطريق', note: 'الباقة مع المندوب' },
  { title: 'تم التسليم', note: 'استلمها المستلم' },
];

/* ───────── catalog ───────── */
type Kind = 'rose' | 'tulip' | 'daisy' | 'lily' | 'lavender' | 'leaf';
interface Shade {
  id: string;
  name: string;
  hex: string;
}
interface Flower {
  id: Kind;
  name: string;
  price: number;
  shades: Shade[];
}

const FLOWERS: Flower[] = [
  { id: 'rose', name: 'ورد جوري', price: 13.5, shades: [{ id: 'red', name: 'أحمر', hex: '#c3173f' }, { id: 'pink', name: 'وردي', hex: '#ee6f9d' }, { id: 'white', name: 'أبيض', hex: '#fbf3ec' }, { id: 'peach', name: 'خوخي', hex: '#f59b73' }] },
  { id: 'tulip', name: 'توليب', price: 11.75, shades: [{ id: 'purple', name: 'بنفسجي', hex: '#7d5a86' }, { id: 'yellow', name: 'أصفر', hex: '#f4bd27' }, { id: 'pink', name: 'وردي', hex: '#e95b8c' }] },
  { id: 'lily', name: 'زنبق', price: 18.5, shades: [{ id: 'white', name: 'أبيض', hex: '#fdf6ee' }, { id: 'orange', name: 'برتقالي', hex: '#ee7b2d' }, { id: 'pink', name: 'وردي', hex: '#f191b4' }] },
  { id: 'daisy', name: 'أقحوان', price: 6.5, shades: [{ id: 'white', name: 'أبيض', hex: '#ffffff' }, { id: 'yellow', name: 'أصفر', hex: '#ffd23c' }, { id: 'lilac', name: 'ليلكي', hex: '#c8a2e0' }] },
  { id: 'lavender', name: 'خزامى', price: 5.75, shades: [{ id: 'violet', name: 'بنفسجي', hex: '#6b6394' }, { id: 'blue', name: 'أزرق', hex: '#4c74c4' }] },
  { id: 'leaf', name: 'أوكالبتوس', price: 4.25, shades: [{ id: 'sage', name: 'أخضر مريمي', hex: '#7fa894' }, { id: 'deep', name: 'أخضر غامق', hex: '#3d7a55' }] },
];
const flowerById = new Map(FLOWERS.map((f) => [f.id, f]));
const shadeOf = (kind: Kind, id: string) => {
  const f = flowerById.get(kind)!;
  return f.shades.find((c) => c.id === id) ?? f.shades[0]!;
};

const WRAPS = [
  { id: 'kraft', name: 'ورق كرافت', price: 10, back: '#bd9a72', front: '#d3b68f', ribbon: '#3b4951' },
  { id: 'blush', name: 'ورق وردي', price: 15, back: '#d3a49e', front: '#e6c4bd', ribbon: '#7c3f47' },
  { id: 'plum', name: 'ورق عنابي', price: 15, back: '#55262f', front: '#6e3540', ribbon: '#ebe4d5' },
];
const wrapById = (id: string) => WRAPS.find((w) => w.id === id) ?? WRAPS[0]!;

const THEMES = [
  { id: 'petal', name: 'بتلات' },
  { id: 'berry', name: 'توتي' },
  { id: 'garden', name: 'حديقة' },
];

const SUGGESTIONS = [
  'مبروك البيت، لا تنسون العزيمة',
  'ألف مبروك التخرج يا دكتورة، تعبك ما راح',
  'الحمد لله على السلامة، لا عاد تخوفينا',
  'كل سنة وأنتِ طيبة، الكيكة علي',
];

const SLOTS = [
  { id: 'am', label: 'صباحاً', time: '9 إلى 12', start: 9 },
  { id: 'noon', label: 'بعد الظهر', time: '1 إلى 4', start: 13 },
  { id: 'pm', label: 'مساءً', time: '5 إلى 9', start: 17 },
];
const slotById = (id: string) => SLOTS.find((sl) => sl.id === id);
const slotOpen = (date: string, start: number) => date !== todayIso() || new Date().getHours() < start - 1;

const CITIES = ['الرياض', 'جدة', 'الدمام', 'الخبر', 'المدينة المنورة', 'أبها'];

/* ───────── data ───────── */
interface Stem {
  key: string;
  kind: Kind;
  shade: string;
}
interface Draft {
  stems: Stem[];
  wrap: string;
  message: string;
  from: string;
  theme: string;
  noCard: boolean;
  personId: string;
  date: string;
  slot: string;
}
interface Person {
  id: string;
  name: string;
  phone: string;
  city: string;
  address: string;
}
interface Order {
  id: string;
  stems: Stem[];
  wrap: string;
  message: string;
  from: string;
  theme: string;
  person: Person;
  date: string;
  slot: string;
  total: number;
  tick: number;
  paused: boolean;
  cancelled: boolean;
  cancelNote?: string;
}
interface Occasion {
  id: string;
  title: string;
  personId: string;
  date: string;
  notify: number;
  on: boolean;
}

const bunch = (list: [Kind, string, number][]): Stem[] =>
  list.flatMap(([kind, shade, n]) => Array.from({ length: n }, (_, i) => ({ key: `${kind}-${shade}-${i}`, kind, shade })));

/* interleave so that presets look mixed rather than grouped */
const mix = (stems: Stem[]) => stems.map((_, i) => stems[(i * 5) % stems.length]!);

const PRESETS = [
  { id: 'love', name: '11 جوري أحمر', stems: mix(bunch([['rose', 'red', 11], ['leaf', 'sage', 4]])) },
  { id: 'spring', name: 'توليب وأقحوان', stems: mix(bunch([['tulip', 'pink', 4], ['tulip', 'yellow', 3], ['daisy', 'white', 4], ['leaf', 'deep', 3]])) },
  { id: 'calm', name: 'زنبق أبيض', stems: mix(bunch([['lily', 'white', 3], ['rose', 'white', 3], ['lavender', 'violet', 3], ['leaf', 'sage', 3]])) },
];

const emptyDraft = (): Draft => ({ stems: [], wrap: 'kraft', message: '', from: '', theme: 'petal', noCard: false, personId: '', date: '', slot: '' });

const SEED_PEOPLE: Person[] = [
  { id: 'p1', name: 'نورة العتيبي', phone: '0554183067', city: 'الرياض', address: 'حي الياسمين، ش. أنس بن مالك، فيلا 27، الباب الجانبي' },
  { id: 'p2', name: 'أم فيصل', phone: '', city: 'الرياض', address: 'حي الملقا، عمارة السدرة، شقة 7' },
  { id: 'p3', name: 'ريم عبدالرحمن الغامدي (مكتب الاستقبال، برج الشاشة)', phone: '0563318402', city: 'جدة', address: 'حي الروضة، شارع الكورنيش الفرعي 3' },
  { id: 'p4', name: 'د. هاني باوزير', phone: '0537740915', city: 'الخبر', address: 'حي العليا، شارع الأمير تركي، مبنى 112، الدور 2' },
];

function seedOrders(): Order[] {
  const make = (id: string, stems: Stem[], wrap: string, person: Person, ago: number, slot: string, message: string, from: string, cancelNote?: string): Order => ({
    id, stems, wrap, message, from, theme: 'petal', person, slot,
    date: addDays(todayIso(), -ago),
    total: priceOf(stems, wrap).total,
    tick: ago ? 26 : 7,
    paused: false,
    cancelled: !!cancelNote,
    cancelNote,
  });
  return [
    make('BQ-31874', PRESETS[1]!.stems, 'blush', SEED_PEOPLE[0]!, 0, 'pm', '', ''),
    make('BQ-31406', PRESETS[0]!.stems, 'kraft', SEED_PEOPLE[2]!, 9, 'noon', 'مبروك المكتب الجديد', 'أختك لمى'),
    make('BQ-30952', PRESETS[2]!.stems, 'plum', SEED_PEOPLE[3]!, 24, 'am', 'الحمد لله على السلامة يا دكتور', 'أبو سلطان', 'المستلم مسافر'),
    make('BQ-30117', bunch([['rose', 'pink', 5], ['lavender', 'blue', 4], ['leaf', 'sage', 2]]), 'kraft', SEED_PEOPLE[1]!, 47, 'pm', 'كل سنة وأنتِ طيبة يا خالة', ''),
  ];
}

function seedDates(): Occasion[] {
  const make = (id: string, title: string, personId: string, ahead: number, notify: number, on: boolean): Occasion => ({ id, title, personId, date: addDays(todayIso(), ahead), notify, on });
  return [
    make('o1', 'ميلاد نورة', 'p1', 3, 7, true),
    make('o2', 'زواج أمي وأبوي', '', 23, 3, true),
    make('o3', 'تخرج ريم', 'p3', 68, 7, false),
    make('o4', 'يوم الأم', 'p2', 131, 14, true),
  ];
}

/** occasions repeat every year: the next time this month and day come round */
function nextDate(iso: string) {
  const today = todayIso();
  const year = Number(today.slice(0, 4));
  if (iso >= today) return iso;
  const sameYear = `${year}${iso.slice(4)}`;
  return sameYear >= today ? sameYear : `${year + 1}${iso.slice(4)}`;
}

const untilLabel = (days: number) => (days === 0 ? 'اليوم' : days === 1 ? 'غداً' : `بعد ${arCount(days, 'يوم', 'يومين', 'أيام', 'يوماً')}`);
const stemsLabel = (n: number) => arCount(n, 'ساق واحدة', 'ساقان', 'سيقان', 'ساقاً');

function priceOf(stems: Stem[], wrap: string) {
  const flowers = stems.reduce((a, st) => a + flowerById.get(st.kind)!.price, 0);
  const sub = flowers + wrapById(wrap).price + DELIVERY;
  const vat = Math.round(sub * VAT * 100) / 100; // whole halalas, so slip lines add up
  return { flowers, vat, total: Math.round((sub + vat) * 100) / 100 };
}
const money = (n: number) => sar(n, 2);
/* -1 = scheduled for a later day; only same-day orders move with the clock */
const orderStep = (o: Order) => {
  const today = todayIso();
  if (o.date > today) return -1;
  if (o.date < today) return 3;
  return STEP_AT.reduce((step, at, i) => (o.tick >= at ? i : step), 0);
};
const stepTitle = (o: Order) => (o.cancelled ? 'ملغي' : orderStep(o) < 0 ? 'مجدول' : STEPS[orderStep(o)]!.title);
const phoneLabel = (p: string) => p.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
const phoneOk = (p: string) => /^05\d{8}$/.test(p);

/* "3 جوري أحمر" groups, in the order the shades were first added */
function groups(stems: Stem[]) {
  const map = new Map<string, { kind: Kind; shade: string; n: number; name: string; label: string }>();
  for (const st of stems) {
    const key = `${st.kind}-${st.shade}`;
    const g = map.get(key) ?? { kind: st.kind, shade: st.shade, n: 0, name: '', label: '' };
    g.n += 1;
    g.name = `${flowerById.get(st.kind)!.name.replace('ورد ', '')} ${shadeOf(st.kind, st.shade).name}`;
    g.label = `${g.n} ${g.name}`;
    map.set(key, g);
  }
  return [...map.values()];
}

/* next number after the highest one on file, so ids never collide */
const nextId = (orders: Order[]) => `BQ-${orders.reduce((max, o) => Math.max(max, Number(o.id.replace(/\D/g, '')) || 0), 31874) + 1}`;

/* the message a florist can work from as it is */
function orderText(o: Order) {
  const price = priceOf(o.stems, o.wrap);
  const slot = slotById(o.slot);
  return [
    `طلب باقة ${o.id}`,
    'السيقان:',
    ...groups(o.stems).map((g) => `- ${g.label}`),
    `التغليف: ${wrapById(o.wrap).name}`,
    o.message ? `البطاقة: ${o.message}${o.from ? ` (${o.from})` : ''}` : 'بلا بطاقة',
    `المستلم: ${o.person.name}`,
    `الجوال: ${o.person.phone || 'غير مسجل'}`,
    `العنوان: ${o.person.city}، ${o.person.address}`,
    `التوصيل: ${gDate(o.date, { weekday: 'long', day: 'numeric', month: 'long' })}، ${slot ? `${slot.label} ${slot.time}` : ''}`,
    `الزهور ${money(price.flowers)}، التغليف ${money(wrapById(o.wrap).price)}، التوصيل ${money(DELIVERY)}، الضريبة ${money(price.vat)}`,
    `الإجمالي ${money(o.total)}`,
  ].join('\n');
}

/* yearly all-day event with an alarm `notify` days earlier */
function saveIcs(o: Occasion, date: string, who?: string) {
  const esc = (t: string) => t.replace(/([\\;,])/g, '\\$1');
  const title = esc(who ? `${o.title} · ${who}` : o.title);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//baqa//occasions//AR', 'BEGIN:VEVENT',
    `UID:${o.id}@baqa`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART;VALUE=DATE:${date.replace(/-/g, '')}`,
    'RRULE:FREQ=YEARLY', `SUMMARY:${title}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, `TRIGGER:-P${o.notify}D`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `baqa-${o.id}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────── SVG bouquet ───────── */
const around = (n: number) => Array.from({ length: n }, (_, i) => (360 / n) * i);

function Head({ kind, color }: { kind: Kind; color: string }) {
  const edge = 'rgb(35 42 46 / 0.28)';
  switch (kind) {
    case 'rose':
      return (
        <g stroke={edge} strokeWidth="1">
          {around(5).map((a) => (
            <circle key={a} cx="0" cy="-10" r="11" fill={color} transform={`rotate(${a})`} />
          ))}
          <circle r="11" fill={color} />
          <path d="M-7 1c0-8 12-10 14-2s-9 11-11 4 7-9 7-3" fill="none" strokeWidth="1.6" />
        </g>
      );
    case 'tulip':
      return (
        <g fill={color} stroke={edge} strokeWidth="1">
          <path d="M-14-14Q-16 14 0 16Q16 14 14-14L7-5L0-19L-7-5Z" />
          <path d="M0-19Q-10-4 0 16Q10-4 0-19Z" />
        </g>
      );
    case 'daisy':
      return (
        <g stroke={edge} strokeWidth="0.8">
          {around(11).map((a) => (
            <ellipse key={a} cx="0" cy="-11" rx="4" ry="9" fill={color} transform={`rotate(${a})`} />
          ))}
          <circle r="6" fill="#e99a12" />
        </g>
      );
    case 'lily':
      return (
        <g stroke={edge} strokeWidth="1">
          {around(6).map((a) => (
            <path key={a} d="M0 0C-10-6-8-17 0-23C8-17 10-6 0 0Z" fill={color} transform={`rotate(${a + 15})`} />
          ))}
          {around(3).map((a) => (
            <path key={a} d="M0 0L0-9" stroke="#8a5a12" strokeWidth="1.4" transform={`rotate(${a + 45})`} />
          ))}
          <circle r="3" fill="#e0a526" />
        </g>
      );
    case 'lavender':
      return (
        <g fill={color}>
          <path d="M0 18L0-24" stroke="#4f7d52" strokeWidth="2" />
          {[-24, -16, -8, 0, 8].map((y, i) => (
            <g key={y}>
              <ellipse cx={-4 - i * 0.4} cy={y + 3} rx="4" ry="5.5" transform={`rotate(-28 ${-4} ${y + 3})`} />
              <ellipse cx={4 + i * 0.4} cy={y} rx="4" ry="5.5" transform={`rotate(28 4 ${y})`} />
            </g>
          ))}
        </g>
      );
    case 'leaf':
      return (
        <g fill={color} stroke={edge} strokeWidth="0.8">
          <path d="M0 18Q3 0 0-22" fill="none" stroke="#4f7d52" strokeWidth="2" />
          <circle cx="-9" cy="6" r="9" />
          <circle cx="9" cy="-2" r="8.5" />
          <circle cx="-7" cy="-11" r="7.5" />
          <circle cx="3" cy="-21" r="6" />
        </g>
      );
  }
}

/** head positions follow a golden-angle dome, so the bouquet grows outward as stems are added */
function spot(i: number) {
  const r = Math.sqrt(i + 0.15) * 20;
  const a = (i * 137.5 * Math.PI) / 180;
  return { x: 160 + Math.cos(a) * r * 1.15, y: 124 + Math.sin(a) * r * 0.82 };
}

function describe(stems: Stem[]) {
  if (!stems.length) return 'باقة فارغة';
  const counts = FLOWERS.map((f) => ({ f, n: stems.filter((st) => st.kind === f.id).length })).filter((c) => c.n);
  return `باقة من ${counts.map((c) => `${c.n} ${c.f.name}`).join('، ')}`;
}

function Bouquet({ stems, wrap, className }: { stems: Stem[]; wrap: string; className?: string }) {
  const paper = wrapById(wrap);
  const placed = stems.map((st, i) => ({ st, i, ...spot(i) }));
  const front = [...placed].sort((a, b) => a.y - b.y);
  return (
    <svg className={className} viewBox="0 0 320 340" role="img" aria-label={describe(stems)}>
      {stems.length === 0 ? (
        <g className={x.ghost}>
          <path d="M78 150Q160 100 242 150L172 316Q160 326 148 316Z" />
          <circle cx="160" cy="92" r="24" />
          <circle cx="112" cy="116" r="17" />
          <circle cx="208" cy="116" r="17" />
        </g>
      ) : (
        <>
          <path d="M52 134L112 178L160 140L208 178L268 134L176 312L144 312Z" fill={paper.back} />
          {placed.map((p) => (
            <path key={p.st.key} d={`M${160 + (p.i % 5) * 4 - 8} 326Q160 250 ${p.x} ${p.y + 10}`} fill="none" stroke="#4f7d52" strokeWidth="3" />
          ))}
          {front.map((p) => (
            <g key={p.st.key} className={x.head} style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
              <g className={x.bloom}>
                <Head kind={p.st.kind} color={shadeOf(p.st.kind, p.st.shade).hex} />
              </g>
            </g>
          ))}
          <path d="M70 184Q120 236 190 228L176 308Q160 318 144 308Z" fill={paper.front} />
          <path d="M250 184Q214 232 132 240L144 308Q160 318 176 308Z" fill={paper.front} stroke={paper.back} strokeWidth="2" />
          <g fill={paper.ribbon}>
            <path d="M160 268C130 244 118 262 126 274S152 278 160 268ZM160 268C190 244 202 262 194 274S168 278 160 268Z" />
            <path d="M156 270L138 312L148 308L154 316L164 272ZM164 270L182 310L172 308L168 316L156 272Z" />
            <rect x="152" y="261" width="16" height="15" rx="6" />
          </g>
        </>
      )}
    </svg>
  );
}

/* ───────── shared pieces ───────── */
type SetDraft = Dispatch<SetStateAction<Draft>>;
type Show = (text: string, tone?: 'ok' | 'err') => void;
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
interface Nav {
  go: Go;
  href: Href;
}

type Undo = (text: string, restore: () => void) => void;

function Share({ order, show }: { order: Order; show: Show }) {
  const text = orderText(order);
  return (
    <div className={x.share}>
      <a className={`${x.btn} ${x.shareLink}`} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
        أرسل الطلب بواتساب
      </a>
      <button
        type="button"
        className={x.btn}
        onClick={() => {
          const failed = () => show('تعذّر النسخ من هذا المتصفح', 'err');
          if (!navigator.clipboard) return failed();
          navigator.clipboard.writeText(text).then(() => show('نُسخ نص الطلب'), failed);
        }}
      >
        انسخ
      </button>
    </div>
  );
}

function Steps({ at, go, href }: Nav & { at: Page }) {
  const list: { id: Page; label: string }[] = [
    { id: 'build', label: 'الزهور' },
    { id: 'card', label: 'البطاقة' },
    { id: 'send', label: 'التوصيل' },
  ];
  return (
    <nav aria-label="خطوات الطلب">
      <ol className={x.steps}>
        {list.map((st, i) => (
          <li key={st.id}>
            <Link to={href(st.id)} go={() => go(st.id)} current={at === st.id} className={x.step}>
              <b className={s.num}>{i + 1}</b>
              <span>{st.label}</span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* bench ticket: priced lines while ordering, quantities and the stored total afterwards */
function Slip({ stems, wrap, total, order, priced, totalLabel = 'الإجمالي' }: { stems: Stem[]; wrap: string; total: number; order?: Order; priced?: boolean; totalLabel?: string }) {
  const paper = wrapById(wrap);
  const slot = order && slotById(order.slot);
  const line = (label: string, amount?: number) => (
    <li key={label}>
      <span>{label}</span>
      {priced && amount !== undefined && (
        <>
          <i aria-hidden="true" />
          <span className={s.num}>{amount.toFixed(2)}</span>
        </>
      )}
    </li>
  );
  return (
    <section className={x.slip} aria-label="ورقة الطلب">
      {order && (
        <dl className={x.slipHead}>
          <div>
            <dt>رقم الطلب</dt>
            <dd className={s.num}>{order.id}</dd>
          </div>
          <div>
            <dt>المستلم</dt>
            <dd>{order.person.name}</dd>
          </div>
          <div>
            <dt>الموعد</dt>
            <dd>
              {gDate(order.date)}
              {slot ? `، ${slot.label} ${slot.time}` : ''}
            </dd>
          </div>
        </dl>
      )}
      <ul className={x.slipLines}>
        {groups(stems).map((g) => line(`${g.n} × ${g.name}`, g.n * flowerById.get(g.kind)!.price))}
        {line(paper.name, paper.price)}
        {priced && line('التوصيل', DELIVERY)}
        {priced && line('ضريبة القيمة المضافة 15%', priceOf(stems, wrap).vat)}
      </ul>
      <p className={x.slipTotal}>
        <span>{totalLabel}</span>
        <strong>{money(total)}</strong>
      </p>
    </section>
  );
}

function NeedStems({ go }: { go: Go }) {
  return (
    <Blank
      title="الباقة تحتاج زهوراً أولاً"
      hint={`أقل باقة ${MIN_STEMS} سيقان.`}
      action={
        <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => go('build')}>
          اختر الزهور
        </button>
      }
    />
  );
}

/* ───────── builder ───────── */
function Build({ draft, setDraft, upcoming, show, undo, go, href }: Nav & { draft: Draft; setDraft: SetDraft; upcoming?: Occasion & { days: number }; show: Show; undo: Undo }) {
  const [picked, setPicked] = useState<Partial<Record<Kind, string>>>({});
  const [clearing, setClearing] = useState(false);
  const { stems, wrap } = draft;
  const price = priceOf(stems, wrap);
  const full = stems.length >= MAX_STEMS;

  const add = (kind: Kind, shade: string) => {
    if (full) return show(`أقصى حجم للباقة ${MAX_STEMS} ساقاً`, 'err');
    setDraft((d) => ({ ...d, stems: [...d.stems, { key: uid(), kind, shade }] }));
  };
  const remove = (kind: Kind, shade: string) =>
    setDraft((d) => {
      const at = d.stems.map((st) => st.kind === kind && st.shade === shade).lastIndexOf(true);
      return at < 0 ? d : { ...d, stems: d.stems.filter((_, i) => i !== at) };
    });

  return (
    <>
      <header className={x.head1}>
        <h1>الباقة</h1>
      </header>
      <Steps at="build" go={go} href={href} />

      {upcoming && (
        <Link to={href('dates')} go={() => go('dates')} className={x.remind}>
          <Icon name="bell" />
          <span>
            {upcoming.title} {untilLabel(upcoming.days)}
          </span>
          <Icon name="chevL" size={18} />
        </Link>
      )}

      <section className={x.vase} aria-label="معاينة الباقة">
        <Bouquet stems={stems} wrap={wrap} className={x.vaseArt} />
        <div className={x.strip} aria-live="polite">
          <span>{stems.length ? stemsLabel(stems.length) : 'ابدأ بساق'}</span>
          <span>
            <strong>{money(price.total)}</strong>
            <small>شامل التغليف والتوصيل والضريبة</small>
          </span>
        </div>
        {stems.length > 0 && (
          <button type="button" className={x.clear} onClick={() => setClearing(true)} aria-label="إفراغ الباقة">
            <Icon name="trash" size={18} />
          </button>
        )}
      </section>

      <div className={x.presets}>
        <span>أو ابدأ من تنسيق جاهز</span>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={x.textLink}
            onClick={() => {
              const before = stems;
              setDraft((d) => ({ ...d, stems: p.stems.map((st) => ({ ...st, key: uid() })) }));
              if (before.length) undo(`تم اختيار «${p.name}»`, () => setDraft((d) => ({ ...d, stems: before })));
              else show(`تم اختيار «${p.name}»`);
            }}
          >
            {p.name}
          </button>
        ))}
      </div>

      {stems.length > 0 && (
        <ul className={x.mix} aria-label="محتوى الباقة">
          {groups(stems).map((g) => (
            <li key={g.label}>
              <button
                type="button"
                className={x.chip}
                aria-label={`أزل ${g.label}`}
                onClick={() => {
                  const before = stems;
                  setDraft((d) => ({ ...d, stems: d.stems.filter((st) => st.kind !== g.kind || st.shade !== g.shade) }));
                  undo(`أُزيل ${g.label}`, () => setDraft((d) => ({ ...d, stems: before })));
                }}
              >
                {g.label}
                <Icon name="x" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ul className={x.flowers}>
        {FLOWERS.map((f) => {
          const shade = shadeOf(f.id, picked[f.id] ?? '');
          const n = stems.filter((st) => st.kind === f.id && st.shade === shade.id).length;
          return (
            <li key={f.id} className={x.flower}>
              <div className={x.flowerName}>
                <h2>{f.name}</h2>
                <p>
                  {money(f.price)} للساق، لون {shade.name}
                </p>
              </div>
              <div className={x.shades} role="group" aria-label={`لون ${f.name}`}>
                {f.shades.map((c) => (
                  <button key={c.id} type="button" className={x.shade} aria-pressed={c.id === shade.id} aria-label={c.name} onClick={() => setPicked((p) => ({ ...p, [f.id]: c.id }))}>
                    <i style={{ background: c.hex }}>{c.id === shade.id && <Icon name="check" size={14} />}</i>
                  </button>
                ))}
              </div>
              <div className={x.counter}>
                <button type="button" onClick={() => remove(f.id, shade.id)} disabled={!n} aria-label={`أنقص ساق ${f.name} ${shade.name}`}>
                  <Icon name="minus" size={18} />
                </button>
                <output className={s.num}>{n}</output>
                <button type="button" onClick={() => add(f.id, shade.id)} disabled={full} aria-label={`أضف ساق ${f.name} ${shade.name}`}>
                  <Icon name="plus" size={18} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <fieldset className={x.group}>
        <legend>التغليف</legend>
        <div className={x.wraps}>
          {WRAPS.map((w) => (
            <button key={w.id} type="button" className={x.option} aria-pressed={wrap === w.id} onClick={() => setDraft((d) => ({ ...d, wrap: w.id }))}>
              <i className={x.paper} style={{ background: w.front, borderColor: w.back }} />
              <span>{w.name}</span>
              <small>{sar(w.price)}</small>
            </button>
          ))}
        </div>
      </fieldset>

      {stems.length > 0 && <Slip stems={stems} wrap={wrap} total={price.total} priced />}

      <div className={x.foot}>
        {stems.length < MIN_STEMS && <p className={x.hint}>بقي {stemsLabel(MIN_STEMS - stems.length)} للحد الأدنى.</p>}
        <button type="button" className={`${x.btn} ${x.primary} ${x.wide}`} disabled={stems.length < MIN_STEMS} onClick={() => go('card')}>
          التالي: البطاقة
        </button>
      </div>

      {clearing && (
        <Sheet title="إفراغ الباقة؟" onClose={() => setClearing(false)}>
          <p>تُزال كل السيقان وعددها {stems.length}.</p>
          <div className={x.actions}>
            <button
              type="button"
              className={`${x.btn} ${x.danger}`}
              onClick={() => {
                setDraft((d) => ({ ...d, stems: [] }));
                setClearing(false);
              }}
            >
              أفرغ
            </button>
            <button type="button" className={x.btn} onClick={() => setClearing(false)}>
              رجوع
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

/* ───────── greeting card ───────── */
function GreetingCard({ theme, message, from, to }: { theme: string; message: string; from: string; to?: string }) {
  return (
    <figure className={`${x.card} ${x[`card_${theme}`]}`}>
      <span className={x.hole} aria-hidden="true" />
      {to && <b>إلى {to}</b>}
      <blockquote>{message || 'نص البطاقة'}</blockquote>
      {from && <figcaption>من {from}</figcaption>}
    </figure>
  );
}

function CardPage({ draft, setDraft, recipient, undo, go, href }: Nav & { draft: Draft; setDraft: SetDraft; recipient?: Person; undo: Undo }) {
  const [error, setError] = useState('');
  const next = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.noCard && !draft.message.trim()) return setError('اكتب رسالة البطاقة أو اختر الإرسال بلا بطاقة.');
    go('send');
  };
  return (
    <>
      <header className={x.head1}>
        <h1>بطاقة الإهداء</h1>
      </header>
      <Steps at="card" go={go} href={href} />
      {draft.stems.length < MIN_STEMS ? (
        <NeedStems go={go} />
      ) : (
        <form onSubmit={next} noValidate className={x.form}>
          {!draft.noCard && (
            <>
              <div className={x.cardStage}>
                <Bouquet stems={draft.stems} wrap={draft.wrap} className={x.cardArt} />
                <GreetingCard theme={draft.theme} message={draft.message} from={draft.from} to={recipient?.name} />
              </div>
              <div className={x.themes} role="group" aria-label="شكل البطاقة">
                {THEMES.map((t) => (
                  <button key={t.id} type="button" className={x.chip} aria-pressed={draft.theme === t.id} onClick={() => setDraft((d) => ({ ...d, theme: t.id }))}>
                    {draft.theme === t.id && <Icon name="check" size={15} />}
                    {t.name}
                  </button>
                ))}
              </div>
              <label className={x.field}>
                <span>رسالتك</span>
                <textarea
                  className={x.input}
                  rows={3}
                  maxLength={MSG_MAX}
                  value={draft.message}
                  aria-invalid={!!error}
                  onChange={(e) => {
                    setError('');
                    setDraft((d) => ({ ...d, message: e.target.value }));
                  }}
                />
                <small className={x.counterText}>
                  <span className={s.num}>{draft.message.length}</span> من <span className={s.num}>{MSG_MAX}</span> حرفاً
                </small>
              </label>
              <div className={x.suggest} aria-label="عبارات مقترحة" role="group">
                {SUGGESTIONS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setError('');
                      const before = draft.message;
                      setDraft((d) => ({ ...d, message: t }));
                      if (before.trim() && before !== t) undo('استُبدل نص البطاقة', () => setDraft((d) => ({ ...d, message: before })));
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <label className={x.field}>
                <span>التوقيع (اختياري)</span>
                <input className={x.input} maxLength={30} value={draft.from} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} />
              </label>
            </>
          )}
          <label className={x.check}>
            <input
              type="checkbox"
              checked={draft.noCard}
              onChange={(e) => {
                setError('');
                setDraft((d) => ({ ...d, noCard: e.target.checked }));
              }}
            />
            أرسل الباقة بلا بطاقة
          </label>{error && (
            <p className={x.error} role="alert">{error}</p>)}
          <button type="submit" className={`${x.btn} ${x.primary} ${x.wide}`}>التالي: التوصيل</button></form>)}
    </>);
}

/* ───────── address book ───────── */
function PersonForm({ initial, onSave }: { initial: Person; onSave: (p: Person) => void }) {
  const [p, setP] = useState(initial);
  const [tried, setTried] = useState(false);
  const errors = {
    name: p.name.trim().length < 2 ? 'اكتب اسم المستلم.' : '',
    phone: phoneOk(p.phone) ? '' : 'رقم الجوال 10 أرقام يبدأ بـ 05.',
    address: p.address.trim().length < 8 ? 'اكتب الحي والشارع ورقم المبنى.' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!Object.values(errors).some(Boolean)) onSave({ ...p, name: p.name.trim(), address: p.address.trim() });
  };
  return (
    <form onSubmit={submit} noValidate className={x.form}>
      <label className={x.field}>
        <span>الاسم</span><input className={x.input} value={p.name} aria-invalid={tried && !!errors.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
        {tried && errors.name && <small className={x.error}>{errors.name}</small>}
      </label><label className={x.field}>
        <span>الجوال</span>
        <input className={x.input} dir="ltr" inputMode="numeric" maxLength={10} value={p.phone} aria-invalid={tried && !!errors.phone} onChange={(e) => setP({ ...p, phone: e.target.value.replace(/\D/g, '') })} />
        {tried && errors.phone && <small className={x.error}>{errors.phone}</small>}
      </label><label className={x.field}>
        <span>المدينة</span><select className={x.input} value={p.city} onChange={(e) => setP({ ...p, city: e.target.value })}>
          {CITIES.map((c) => (<option key={c}>{c}</option>))}</select></label><label className={x.field}>
        <span>العنوان</span>
        <input className={x.input} value={p.address} aria-invalid={tried && !!errors.address} onChange={(e) => setP({ ...p, address: e.target.value })} />
        {tried && errors.address && <small className={x.error}>{errors.address}</small>}
      </label><button type="submit" className={`${x.btn} ${x.primary} ${x.wide}`}>احفظ</button></form>);
}

/* ───────── delivery ───────── */
interface SendProps extends Nav {
  draft: Draft;
  setDraft: SetDraft;
  date: string;
  people: Person[];
  onEdit: (p: Person) => void;
  onRemove: (p: Person) => void;
  onPlace: (o: Order) => void;
  orderId: string;
  show: Show;
}

function SendPage({ draft, setDraft, date, people, onEdit, onRemove, onPlace, orderId, show, go, href }: SendProps) {
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const person = people.find((p) => p.id === draft.personId);
  const slot = slotById(draft.slot);
  const slotOk = !!slot && slotOpen(date, slot.start);
  const cardOk = draft.noCard || !!draft.message.trim();
  const price = priceOf(draft.stems, draft.wrap);

  const ready = !!person && phoneOk(person.phone) && slotOk && cardOk;
  const build = (to: Person): Order => ({
        id: orderId,
        stems: draft.stems,
        wrap: draft.wrap,
        message: draft.noCard ? '' : draft.message.trim(),
        from: draft.from.trim(),
        theme: draft.theme,
        person: to,
        date,
        slot: draft.slot,
        total: price.total,
        tick: 0,
        paused: false,
        cancelled: false,
  });
  const place = () => {
    setTried(true);
    if (!person || !ready) return;
    run(() => onPlace(build(person)), 900);
  };

  return (
    <>
      <header className={x.head1}>
        <h1>التوصيل</h1></header><Steps at="send" go={go} href={href} />{draft.stems.length < MIN_STEMS ? (
        <NeedStems go={go} />) : (
        <div className={x.form}>
          <fieldset className={x.group}>
            <legend>دفتر العناوين</legend>{people.length === 0 && <Blank title="لا عناوين محفوظة" hint="أضف أول مستلم لتكمل الطلب." />}
            <ul className={x.people}>
              {people.map((p) => (
                <li key={p.id} className={x.person} data-on={p.id === draft.personId}>
                  <label>
                    <input type="radio" name="baqa-person" checked={p.id === draft.personId} onChange={() => setDraft((d) => ({ ...d, personId: p.id }))} /><span>
                      <b>{p.name}</b><small>{p.city}، {p.address}</small>{p.phone ? <small dir="ltr" className={x.phone}>{phoneLabel(p.phone)}</small> : <em className={x.missing}>ينقصه الجوال</em>}</span></label><div>
                    <button type="button" className={x.icon} onClick={() => onEdit(p)} aria-label={`عدّل عنوان ${p.name}`}>
                      <Icon name="edit" size={18} /></button><button type="button" className={x.icon} onClick={() => onRemove(p)} aria-label={`احذف عنوان ${p.name}`}>
                      <Icon name="trash" size={18} /></button></div></li>))}
            </ul><button type="button" className={x.btn} onClick={() => onEdit({ id: '', name: '', phone: '', city: CITIES[0]!, address: '' })}>
              <Icon name="plus" size={18} />مستلم جديد
            </button>{tried && !person && <p className={x.error} role="alert">اختر المستلم.</p>}{person && !phoneOk(person.phone) && <p className={x.error} role="alert">أضف جوال المستلم قبل التأكيد. المندوب يتصل قبل الوصول.</p>}
          </fieldset>

          <fieldset className={x.group}>
            <legend>يوم التوصيل</legend><div className={x.days}>
              {Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i)).map((day) => (
                <button key={day} type="button" className={x.day} aria-pressed={day === date} onClick={() => setDraft((d) => ({ ...d, date: day }))}>
                  <small>{gDate(day, { weekday: 'long' })}</small><b className={s.num}>{Number(day.slice(8))}</b></button>))}
            </div><label className={x.field}>
              <span>أو تاريخ لاحق</span>
              <input type="date" className={x.input} min={todayIso()} max={addDays(todayIso(), MAX_AHEAD)} value={date} onChange={(e) => e.target.value >= todayIso() && e.target.value <= addDays(todayIso(), MAX_AHEAD) && setDraft((d) => ({ ...d, date: e.target.value }))} />
            <small className={x.note}>الحجز حتى {gDate(addDays(todayIso(), MAX_AHEAD))}. آخر حجز لفترة المساء 4:00 م.</small></label></fieldset>

          <fieldset className={x.group}>
            <legend>الفترة يوم {gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</legend><div className={x.slots}>
              {SLOTS.map((sl) => {
                const open = slotOpen(date, sl.start);
                return (
                  <button key={sl.id} type="button" className={x.option} disabled={!open} aria-pressed={open && draft.slot === sl.id} onClick={() => setDraft((d) => ({ ...d, slot: sl.id }))}>
                    <span>{sl.label}</span><small>{open ? sl.time : 'انتهى الحجز'}</small></button>);
              })}
            </div>{tried && !slotOk && <p className={x.error}>اختر فترة متاحة.</p>}
          </fieldset>

          <Slip stems={draft.stems} wrap={draft.wrap} total={price.total} priced totalLabel="الإجمالي، يُدفع عند الاستلام" />{tried && !cardOk && (
            <p className={x.error} role="alert">
              رسالة البطاقة فارغة.{' '}
              <Link to={href('card')} go={() => go('card')}>اكتبها أو ألغ البطاقة</Link></p>)}
          <button type="button" className={`${x.btn} ${x.primary} ${x.wide}`} onClick={place} disabled={pending}>
            {pending ? 'جارٍ الإرسال' : 'أكّد'}
          </button>{ready && person && <Share order={build(person)} show={show} />}</div>)}
    </>);
}

/* ───────── orders and tracking ───────── */
function OrderList({ orders, onAddPerson, go, href }: Nav & { orders: Order[]; onAddPerson: () => void }) {
  return (
    <>
      <header className={x.head1}>
        <h1>طلباتي</h1></header>{orders.length === 0 ? (
        <Blank
          title="لا طلبات بعد"
          action={<div className={x.actions}><button type="button" className={`${x.btn} ${x.primary}`} onClick={() => go('build')}>جهّز أول باقة</button><button type="button" className={x.btn} onClick={onAddPerson}>أضف مستلم</button></div>} />) : (
        <ul className={x.orders}>
          {orders.map((o) => (
            <li key={o.id}>
              <Link to={href('orders', o.id)} go={() => go('orders', o.id)} className={x.order}>
                <Bouquet stems={o.stems} wrap={o.wrap} className={x.thumb} /><span>
                  <b>إلى {o.person.name}</b><small>
                    {gDate(o.date)}، {money(o.total)}
                  </small><em data-state={o.cancelled ? 'off' : orderStep(o) === 3 ? 'done' : 'live'}>{stepTitle(o)}</em>
                </span><Icon name="chevL" size={18} /></Link></li>))}
        </ul>)}
    </>);
}

function Tracking({ order, update, onReorder, show, go, href }: Nav & { order: Order; update: (id: string, patch: (o: Order) => Order) => void; onReorder: (o: Order) => void; show: Show }) {
  const [cancelling, setCancelling] = useState(false);
  const step = orderStep(order);
  const live = !order.cancelled && step < 3;
  const running = live && step >= 0 && !order.paused;
  const { id } = order;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => update(id, (o) => ({ ...o, tick: o.tick + 1 })), 1000);
    return () => clearInterval(t);
  }, [running, id, update]);

  return (
    <>
      <header className={x.head1}>
        <Link to={href('orders')} go={() => go('orders')} className={x.back}>
          <Icon name="arrowR" size={18} />طلباتي
        </Link><h1>{order.cancelled ? 'طلب ملغي' : stepTitle(order)}</h1>
        {order.cancelled && order.cancelNote && <p>السبب: {order.cancelNote}</p>}
        </header>

      <div className={x.hero}>
        <Bouquet stems={order.stems} wrap={order.wrap} className={x.heroArt} />
        <Slip stems={order.stems} wrap={order.wrap} total={order.total} order={order} />
      </div>

      {!order.cancelled && (
        <>
          <ol className={x.timeline}>
            {STEPS.map((st, i) => (
              <li key={st.title} data-state={i < step || step === 3 ? 'done' : i === step ? 'now' : 'next'} aria-current={i === step ? 'step' : undefined}>
                <i aria-hidden="true">{(i < step || step === 3) && <Icon name="check" size={14} />}</i>
                <span><b>{st.title}</b><small>{i > step ? 'لم تبدأ' : st.note}</small></span></li>))}</ol>{live && step >= 0 && (
            <div className={x.sim}>
              <span>التحديث المباشر</span><button type="button" className={x.chip} onClick={() => update(id, (o) => ({ ...o, paused: !o.paused }))}>
                <Icon name={order.paused ? 'play' : 'pause'} size={16} />{order.paused ? 'استأنف' : 'أوقف'}
              </button></div>)}
        </>)}

      {order.message && <GreetingCard theme={order.theme} message={order.message} from={order.from} to={order.person.name} />}
      <p className={x.address}><Icon name="pin" size={18} />{order.person.city}، {order.person.address}</p>{!order.cancelled && <Share order={order} show={show} />}<div className={x.actions}>
        <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => onReorder(order)}><Icon name="refresh" size={18} />أعد الطلب</button>
        {live && step < 2 && (<button type="button" className={`${x.btn} ${x.danger}`} onClick={() => setCancelling(true)}>ألغ الطلب</button>)}</div>{cancelling && (
        <Sheet title="إلغاء الطلب؟" onClose={() => setCancelling(false)}>
          <p>يُلغى التجهيز والتوصيل.</p><div className={x.actions}>
            <button
              type="button"
              className={`${x.btn} ${x.danger}`}
              onClick={() => { update(id, (o) => ({ ...o, cancelled: true })); setCancelling(false); show('أُلغي الطلب'); }}
            >ألغ الطلب</button><button type="button" className={x.btn} onClick={() => setCancelling(false)}>رجوع</button></div></Sheet>)}
    </>);
}

/* ───────── occasions ───────── */
function OccasionForm({ initial, people, onSave }: { initial?: Occasion; people: Person[]; onSave: (o: Occasion) => void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [personId, setPersonId] = useState(initial?.personId ?? people[0]?.id ?? '');
  const [date, setDate] = useState(initial?.date ?? '');
  const [notify, setNotify] = useState(initial?.notify ?? 7);
  const [tried, setTried] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (title.trim() && date) onSave({ id: initial?.id ?? uid(), title: title.trim(), personId, date, notify, on: initial?.on ?? true });
  };
  return (
    <form onSubmit={submit} noValidate className={x.form}>
      <label className={x.field}>
        <span>المناسبة</span>
        <input className={x.input} placeholder="مثل: ميلاد خالد" value={title} aria-invalid={tried && !title.trim()} onChange={(e) => setTitle(e.target.value)} />
        {tried && !title.trim() && <small className={x.error}>اكتب اسم المناسبة.</small>}
      </label><label className={x.field}>
        <span>لمن</span><select className={x.input} value={personId} onChange={(e) => setPersonId(e.target.value)}>
          {people.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}<option value="">دون عنوان محفوظ</option></select></label><label className={x.field}>
        <span>التاريخ</span><input type="date" className={x.input} value={date} aria-invalid={tried && !date} onChange={(e) => setDate(e.target.value)} />
        {tried && !date && <small className={x.error}>حدّد التاريخ.</small>}
      </label><label className={x.field}>
        <span>ذكّرني قبلها بـ</span><select className={x.input} value={notify} onChange={(e) => setNotify(Number(e.target.value))}>
          <option value={1}>يوم</option><option value={3}>3 أيام</option><option value={7}>أسبوع</option>
          <option value={14}>أسبوعين</option></select></label><button type="submit" className={`${x.btn} ${x.primary} ${x.wide}`}>احفظ</button></form>);
}

function Dates({ list, people, onAdd, onToggle, onRemove, onPrepare, onEdit }: { onEdit: (o: Occasion) => void; list: (Occasion & { days: number; next: string })[]; people: Person[]; onAdd: () => void; onToggle: (id: string) => void; onRemove: (o: Occasion) => void; onPrepare: (o: Occasion & { next: string }) => void }) {
  return (
    <>
      <header className={x.head1}>
        <h1>المناسبات</h1>
      </header><button type="button" className={`${x.btn} ${x.wide}`} onClick={onAdd}><Icon name="plus" size={18} />مناسبة جديدة</button>{list.length === 0 ? (
        <Blank title="لا مناسبات محفوظة" action={<button type="button" className={`${x.btn} ${x.primary}`} onClick={onAdd}>أضف مناسبة</button>} />) : (
        <ul className={x.dates}>
          {list.map((o) => (
            <li key={o.id} className={x.date}>
              <div className={x.leafDate}>
                <b className={s.num}>{Number(o.next.slice(8))}</b><small>{gDate(o.next, { month: 'long' })}</small></div><div className={x.dateBody}>
                <h2>{o.title}</h2><p>
                  {untilLabel(o.days)}
                  {people.find((p) => p.id === o.personId) ? `، ${people.find((p) => p.id === o.personId)!.name}` : ''}
                </p></div><div className={x.dateActions}>
                <button type="button" className={x.chip} aria-pressed={o.on} onClick={() => onToggle(o.id)}>
                  <Icon name="bell" size={16} />{o.on ? `تذكير قبل ${arCount(o.notify, 'يوم', 'يومين', 'أيام', 'يوماً')}` : 'التذكير متوقف'}
                </button><button type="button" className={x.chip} onClick={() => onPrepare(o)}>
                  جهّز باقة
                </button><button type="button" className={x.chip} onClick={() => saveIcs(o, o.next, people.find((p) => p.id === o.personId)?.name)}>
                  <Icon name="calendar" size={16} />أضف للتقويم
                </button><button type="button" className={x.icon} onClick={() => {
                  const { next, days, ...plain } = o;
                  void next; void days;
                  onEdit(plain);
                }} aria-label={`عدّل ${o.title}`}><Icon name="edit" size={18} />
                </button><button type="button" className={x.icon} onClick={() => onRemove(o)} aria-label={`احذف ${o.title}`}>
                  <Icon name="trash" size={18} /></button></div></li>))}
        </ul>)}
    </>);
}

/* ───────── app ───────── */
type Panel = { type: 'person'; person: Person } | { type: 'occasion'; occasion?: Occasion } | { type: 'delPerson'; person: Person } | { type: 'delDate'; occasion: Occasion } | null;

const TITLES: Record<Page, string> = { build: 'الباقة', card: 'بطاقة الإهداء', send: 'التوصيل', orders: 'طلباتي', dates: 'المناسبات' };

export default function Baqa() {
  const { page, param, go, href } = useRoute('baqa', PAGES, PAGES[0]);
  const [draft, setDraft] = usePersisted<Draft>('baqa:draft', emptyDraft);
  const [people, setPeople] = usePersisted<Person[]>('baqa:people2', SEED_PEOPLE);
  const [orders, setOrders] = usePersisted<Order[]>('baqa:orders2', seedOrders);
  const [dates, setDates] = usePersisted<Occasion[]>('baqa:dates2', seedDates);
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, show] = useToast();
  const [undoing, setUndoing] = useState<{ text: string; restore: () => void } | null>(null);
  const undo: Undo = (text, restore) => setUndoing({ text, restore });
  useEffect(() => {
    if (!undoing) return;
    const t = setTimeout(() => setUndoing(null), 6000);
    return () => clearTimeout(t);
  }, [undoing]);
  useTitle(`${TITLES[page]} · باقة`);

  const today = todayIso();
  const date = draft.date >= today && draft.date <= addDays(today, MAX_AHEAD) ? draft.date : addDays(today, 1);
  const sorted = dates.map((o) => ({ ...o, next: nextDate(o.date), days: daysBetween(today, nextDate(o.date)) })).sort((a, b) => a.days - b.days);
  const upcoming = sorted.find((o) => o.on && o.days <= o.notify);
  const nav = { go, href };
  const order = orders.find((o) => o.id === param);
  const close = () => setPanel(null);

  // stable across renders so the tracking timer is not restarted every second
  const [update] = useState(() => (id: string, patch: (o: Order) => Order) => setOrders((list) => list.map((o) => (o.id === id ? patch(o) : o))));

  // remove the seeded records only; visitor entries and the current bouquet stay
  useStartBlank(() => {
    const seedPerson = (id: string) => SEED_PEOPLE.some((p) => p.id === id);
    const seedOrderIds = seedOrders().map((o) => o.id);
    const seedDateIds = seedDates().map((o) => o.id);
    setPeople((list) => list.filter((p) => !seedPerson(p.id)));
    setOrders((list) => list.filter((o) => !seedOrderIds.includes(o.id)));
    setDates((list) => list.filter((o) => !seedDateIds.includes(o.id)).map((o) => (seedPerson(o.personId) ? { ...o, personId: '' } : o)));
    setDraft((d) => (seedPerson(d.personId) ? { ...d, personId: '' } : d));
    setPanel(null);
    setUndoing(null);
  });

  const savePerson = (p: Person) => {
    const saved = p.id ? p : { ...p, id: uid() };
    setPeople((list) => (p.id ? list.map((q) => (q.id === p.id ? saved : q)) : [...list, saved]));
    setDraft((d) => ({ ...d, personId: saved.id }));
    close();
    show('حُفظ العنوان');
  };

  const tabs: { id: Page; label: string; icon: 'gift' | 'truck' | 'calendar'; count?: number }[] = [
    { id: 'build', label: 'الباقة', icon: 'gift', count: draft.stems.length },
    { id: 'orders', label: 'طلباتي', icon: 'truck' },
    { id: 'dates', label: 'المناسبات', icon: 'calendar', count: sorted.filter((o) => o.on && o.days <= o.notify).length },
  ];

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p>باقة</p>
          <ul>
            <li>ثلاث فترات توصيل يومياً</li>
            <li>الحد الأدنى {MIN_STEMS} سيقان</li>
            <li>الدفع عند الاستلام</li>
          </ul>
        </div>} tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {tabs.map((tab) => (
            <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} current={tab.id === (page === 'card' || page === 'send' ? 'build' : page)} className={x.tab}>
              <Icon name={tab.icon} size={20} />
              <span>{tab.label}</span>
              {!!tab.count && <b className={s.num}>{tab.count}</b>}
            </Link>
          ))}
        </nav>}
      overlay={
        <>
          {panel?.type === 'person' && (
            <Sheet title={panel.person.id ? 'تعديل العنوان' : 'مستلم جديد'} onClose={close}>
              <PersonForm initial={panel.person} onSave={savePerson} /></Sheet>)}
          {panel?.type === 'occasion' && (
            <Sheet title={panel.occasion ? 'تعديل المناسبة' : 'مناسبة جديدة'} onClose={close}>
              <OccasionForm initial={panel.occasion} people={people} onSave={(o) => { setDates((list) => (list.some((q) => q.id === o.id) ? list.map((q) => (q.id === o.id ? o : q)) : [...list, o])); close(); show('حُفظت المناسبة'); }} /></Sheet>)}
          {(panel?.type === 'delPerson' || panel?.type === 'delDate') && (
            <Sheet title={panel.type === 'delPerson' ? 'حذف العنوان؟' : 'حذف المناسبة؟'} onClose={close}>
              <p>{panel.type === 'delPerson' ? `يُحذف عنوان ${panel.person.name} وتبقى مناسباته بلا مستلم.` : `تُحذف «${panel.occasion.title}» وتذكيرها.`}</p>
              <div className={x.actions}>
                <button
                  type="button"
                  className={`${x.btn} ${x.danger}`}
                  onClick={() => {
                    const beforePeople = people;
                    const beforeDates = dates;
                    if (panel.type === 'delPerson') {
                      setPeople((list) => list.filter((p) => p.id !== panel.person.id));
                      setDates((list) => list.map((o) => (o.personId === panel.person.id ? { ...o, personId: '' } : o)));
                    } else setDates((list) => list.filter((o) => o.id !== panel.occasion.id));
                    close();
                    undo('تم الحذف', () => { setPeople(beforePeople); setDates(beforeDates); });
                  }}
                >احذف</button><button type="button" className={x.btn} onClick={close}>رجوع</button></div></Sheet>)}
          {undoing && (
            <div className={x.undo} role="status">
              <span>{undoing.text}</span>
              <button type="button" onClick={() => { undoing.restore(); setUndoing(null); }}>تراجع</button>
            </div>)}
          <Toast toast={toast} /></>}
    >
      <div className={x.page}>
        {page === 'build' && <Build draft={draft} setDraft={setDraft} upcoming={upcoming} show={show} undo={undo} {...nav} />}
        {page === 'card' && <CardPage draft={draft} setDraft={setDraft} recipient={people.find((p) => p.id === draft.personId)} undo={undo} {...nav} />}
        {page === 'send' && (
          <SendPage
            draft={draft}
            setDraft={setDraft}
            date={date}
            people={people}
            onEdit={(person) => setPanel({ type: 'person', person })}
            onRemove={(person) => setPanel({ type: 'delPerson', person })}
            onPlace={(o) => { setOrders((list) => [o, ...list]); setDraft(emptyDraft()); show('تم تأكيد الطلب'); go('orders', o.id); }}
            orderId={nextId(orders)}
            show={show}
            {...nav}
          />)}
        {page === 'orders' && !param && <OrderList orders={orders} onAddPerson={() => { go('send'); setPanel({ type: 'person', person: { id: '', name: '', phone: '', city: CITIES[0]!, address: '' } }); }} {...nav} />}
        {page === 'orders' && param && order && (
          <Tracking
            key={order.id}
            order={order}
            update={update}
            show={show}
            onReorder={(o) => {
              const before = draft;
              setDraft({ ...emptyDraft(), stems: o.stems, wrap: o.wrap, message: o.message, from: o.from, theme: o.theme, personId: o.person.id });
              if (before.stems.length || before.message) undo('حلّت باقة الطلب محل المسودة', () => setDraft(before));
              else show('نُقلت الباقة');
              go('build');
            }}
            {...nav}
          />)}
        {page === 'orders' && param && !order && (
          <Blank
            title="لا يوجد طلب بهذا الرقم"
            action={ <button type="button" className={x.btn} onClick={() => go('orders')}>طلباتي</button>} />)}
        {page === 'dates' && (
          <Dates
            list={sorted}
            people={people}
            onAdd={() => setPanel({ type: 'occasion' })}
            onToggle={(id) => setDates((list) => list.map((o) => (o.id === id ? { ...o, on: !o.on } : o)))}
            onRemove={(occasion) => setPanel({ type: 'delDate', occasion })}
            onEdit={(occasion) => setPanel({ type: 'occasion', occasion })}
            onPrepare={(o) => {
              const late = o.next > addDays(today, MAX_AHEAD);
              setDraft((d) => ({ ...d, personId: o.personId, date: late ? '' : o.next }));
              show(late ? `الحجز متاح قبل الموعد بـ ${MAX_AHEAD} يوماً. اختر اليوم لاحقاً` : `يوم التوصيل ${gDate(o.next)}`);
              go('build');
            }}
          />)}
      </div></PhoneStage>);
}
