import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/el-messiri/700.css';
import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import x from './baqa.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['build', 'card', 'send', 'orders', 'dates'] as const;
type Page = (typeof PAGES)[number];

const MIN_STEMS = 5;
const MAX_STEMS = 24;
const DELIVERY = 25;
const VAT = 0.15;
const MSG_MAX = 160;
/* tracking simulation, in seconds */
const STEP_AT = [0, 5, 14, 26];
const STEPS = [
  { title: 'استلمنا طلبك', note: 'وصل الطلب إلى المنسّقة' },
  { title: 'ننسّق الباقة', note: 'نقصّ السيقان ونلفّها ونكتب البطاقة' },
  { title: 'المندوب في الطريق', note: 'الباقة في سيارة مبرّدة' },
  { title: 'وصلت الباقة', note: 'سُلّمت إلى المستلم' },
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
  { id: 'rose', name: 'ورد جوري', price: 14, shades: [{ id: 'red', name: 'أحمر', hex: '#c3173f' }, { id: 'pink', name: 'وردي', hex: '#ee6f9d' }, { id: 'white', name: 'أبيض', hex: '#fbf3ec' }, { id: 'peach', name: 'خوخي', hex: '#f59b73' }] },
  { id: 'tulip', name: 'توليب', price: 12, shades: [{ id: 'purple', name: 'بنفسجي', hex: '#8e4fae' }, { id: 'yellow', name: 'أصفر', hex: '#f4bd27' }, { id: 'pink', name: 'وردي', hex: '#e95b8c' }] },
  { id: 'lily', name: 'زنبق', price: 18, shades: [{ id: 'white', name: 'أبيض', hex: '#fdf6ee' }, { id: 'orange', name: 'برتقالي', hex: '#ee7b2d' }, { id: 'pink', name: 'وردي', hex: '#f191b4' }] },
  { id: 'daisy', name: 'أقحوان', price: 7, shades: [{ id: 'white', name: 'أبيض', hex: '#ffffff' }, { id: 'yellow', name: 'أصفر', hex: '#ffd23c' }, { id: 'lilac', name: 'ليلكي', hex: '#c8a2e0' }] },
  { id: 'lavender', name: 'خزامى', price: 6, shades: [{ id: 'violet', name: 'بنفسجي', hex: '#6f55b8' }, { id: 'blue', name: 'أزرق', hex: '#4c74c4' }] },
  { id: 'leaf', name: 'أوكالبتوس', price: 4, shades: [{ id: 'sage', name: 'أخضر مريمي', hex: '#7fa894' }, { id: 'deep', name: 'أخضر غامق', hex: '#3d7a55' }] },
];
const flowerById = new Map(FLOWERS.map((f) => [f.id, f]));
const shadeOf = (kind: Kind, id: string) => {
  const f = flowerById.get(kind)!;
  return f.shades.find((c) => c.id === id) ?? f.shades[0]!;
};

const WRAPS = [
  { id: 'kraft', name: 'ورق كرافت', price: 10, back: '#c9a077', front: '#ddb88f', ribbon: '#c2185b' },
  { id: 'blush', name: 'ورق وردي', price: 15, back: '#f3a9c2', front: '#f9c9d9', ribbon: '#8d0f42' },
  { id: 'plum', name: 'ورق عنابي', price: 15, back: '#5d1838', front: '#7a2249', ribbon: '#fde4ec' },
];
const wrapById = (id: string) => WRAPS.find((w) => w.id === id) ?? WRAPS[0]!;

const THEMES = [
  { id: 'petal', name: 'بتلات' },
  { id: 'berry', name: 'توتي' },
  { id: 'garden', name: 'حديقة' },
];

const SUGGESTIONS = [
  'كل عام وأنت بخير، وعمرك كله أفراح.',
  'مبارك التخرج، فخورون بك كثيراً.',
  'الحمد لله على السلامة، اشتقنا لضحكتك.',
  'شكراً لأنك دائماً بجانبي.',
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
  { id: 'love', name: 'جوري أحمر', stems: mix(bunch([['rose', 'red', 7], ['leaf', 'sage', 4]])) },
  { id: 'spring', name: 'ربيعية', stems: mix(bunch([['tulip', 'pink', 4], ['tulip', 'yellow', 3], ['daisy', 'white', 4], ['leaf', 'deep', 3]])) },
  { id: 'calm', name: 'هادئة', stems: mix(bunch([['lily', 'white', 3], ['rose', 'white', 3], ['lavender', 'violet', 3], ['leaf', 'sage', 3]])) },
];

const emptyDraft = (): Draft => ({ stems: [], wrap: 'kraft', message: '', from: '', theme: 'petal', noCard: false, personId: '', date: '', slot: '' });

const SEED_PEOPLE: Person[] = [
  { id: 'p1', name: 'نورة العتيبي', phone: '0551234870', city: 'الرياض', address: 'حي الياسمين، شارع الندى، فيلا 14' },
  { id: 'p2', name: 'أم فيصل', phone: '0509876213', city: 'الرياض', address: 'حي الملقا، عمارة السدرة، شقة 7' },
  { id: 'p3', name: 'ريم الغامدي', phone: '0563318402', city: 'جدة', address: 'حي الروضة، شارع الكورنيش الفرعي 3' },
];

function seedOrders(): Order[] {
  return [
    { id: 'BQA-1042', stems: PRESETS[1]!.stems, wrap: 'blush', message: 'مبارك البيت الجديد، عساه منزل السعادة.', from: 'سارة', theme: 'garden', person: SEED_PEOPLE[2]!, date: todayIso(), slot: 'pm', total: priceOf(PRESETS[1]!.stems, 'blush').total, tick: 7, paused: false, cancelled: false },
    { id: 'BQA-0987', stems: PRESETS[0]!.stems, wrap: 'kraft', message: 'كل عام وأنت أقرب الناس.', from: 'سارة', theme: 'berry', person: SEED_PEOPLE[1]!, date: addDays(todayIso(), -24), slot: 'am', total: priceOf(PRESETS[0]!.stems, 'kraft').total, tick: 26, paused: false, cancelled: false },
  ];
}

function seedDates(): Occasion[] {
  return [
    { id: 'o1', title: 'عيد ميلاد نورة', personId: 'p1', date: addDays(todayIso(), 4), notify: 7, on: true },
    { id: 'o2', title: 'ذكرى زواج الوالدين', personId: 'p2', date: addDays(todayIso(), 19), notify: 3, on: true },
    { id: 'o3', title: 'تخرج ريم', personId: 'p3', date: addDays(todayIso(), 52), notify: 7, on: false },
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
  const vat = sub * VAT;
  return { flowers, vat, total: sub + vat };
}
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const orderStep = (o: Order) => STEP_AT.reduce((step, at, i) => (o.tick >= at ? i : step), 0);

/* ───────── SVG bouquet ───────── */
const around = (n: number) => Array.from({ length: n }, (_, i) => (360 / n) * i);

function Head({ kind, color }: { kind: Kind; color: string }) {
  const edge = 'rgb(74 18 48 / 0.28)';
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

function NeedStems({ go }: { go: Go }) {
  return (
    <Empty
      icon="gift"
      title="الباقة تحتاج زهوراً أولاً"
      hint={`أضف ${MIN_STEMS} سيقان على الأقل ثم أكمل الطلب.`}
      action={
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => go('build')}>
          نسّق باقتك
        </button>
      }
    />
  );
}

/* ───────── builder ───────── */
function Build({ draft, setDraft, upcoming, show, go, href }: Nav & { draft: Draft; setDraft: SetDraft; upcoming?: Occasion & { days: number }; show: Show }) {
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
        <h1>نسّق باقتك</h1>
        <p>أضف الزهور ساقاً ساقاً وشاهدها تكبر.</p>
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
        <div className={x.tagPrice} aria-live="polite">
          <strong>{money(price.total)}</strong>
          <span>{stems.length ? stemsLabel(stems.length) : 'ابدأ بساق'}</span>
          <small>شامل التغليف والتوصيل والضريبة</small>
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
            className={x.chip}
            onClick={() => {
              setDraft((d) => ({ ...d, stems: p.stems.map((st) => ({ ...st, key: uid() })) }));
              show(`وضعنا تنسيق «${p.name}»`);
            }}
          >
            {p.name}
          </button>
        ))}
      </div>

      <ul className={x.flowers}>
        {FLOWERS.map((f) => {
          const shade = shadeOf(f.id, picked[f.id] ?? '');
          const n = stems.filter((st) => st.kind === f.id && st.shade === shade.id).length;
          return (
            <li key={f.id} className={x.flower}>
              <svg className={x.swatchArt} viewBox="-28 -28 56 56" aria-hidden="true">
                <Head kind={f.id} color={shade.hex} />
              </svg>
              <div className={x.flowerName}>
                <h2>{f.name}</h2>
                <p>
                  {sar(f.price)} للساق، لون {shade.name}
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

      <div className={x.foot}>
        {stems.length < MIN_STEMS && <p className={x.hint}>بقي {stemsLabel(MIN_STEMS - stems.length)} للحد الأدنى.</p>}
        <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={stems.length < MIN_STEMS} onClick={() => go('card')}>
          أكمل إلى البطاقة
        </button>
      </div>

      {clearing && (
        <Dialog title="إفراغ الباقة؟" onClose={() => setClearing(false)}>
          <p>ستُزال كل السيقان وعددها {stems.length}.</p>
          <div className={x.actions}>
            <button
              type="button"
              className={`${s.btn} ${s.btnDanger}`}
              onClick={() => {
                setDraft((d) => ({ ...d, stems: [] }));
                setClearing(false);
              }}
            >
              أفرغ الباقة
            </button>
            <button type="button" className={s.btn} onClick={() => setClearing(false)}>
              تراجع
            </button>
          </div>
        </Dialog>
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
      <blockquote>{message || 'تظهر كلماتك هنا كما ستُكتب على البطاقة.'}</blockquote>
      {from && <figcaption>من {from}</figcaption>}
    </figure>
  );
}

function CardPage({ draft, setDraft, recipient, go, href }: Nav & { draft: Draft; setDraft: SetDraft; recipient?: Person }) {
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
        <p>تُكتب بخط اليد وتُعلّق بشريط الباقة.</p>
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
              <label className={s.field}>
                <span>رسالتك</span>
                <textarea
                  className={s.input}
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
                      setDraft((d) => ({ ...d, message: t }));
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <label className={s.field}>
                <span>التوقيع (اختياري)</span>
                <input className={s.input} maxLength={30} value={draft.from} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} />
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
          <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`}>أكمل إلى التوصيل</button></form>)}
    </>);
}

/* ───────── address book ───────── */
function PersonForm({ initial, onSave }: { initial: Person; onSave: (p: Person) => void }) {
  const [p, setP] = useState(initial);
  const [tried, setTried] = useState(false);
  const errors = {
    name: p.name.trim().length < 2 ? 'اكتب اسم المستلم.' : '',
    phone: /^05\d{8}$/.test(p.phone) ? '' : 'رقم الجوال 10 أرقام يبدأ بـ 05.',
    address: p.address.trim().length < 8 ? 'اكتب الحي والشارع ورقم المبنى.' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!Object.values(errors).some(Boolean)) onSave({ ...p, name: p.name.trim(), address: p.address.trim() });
  };
  return (
    <form onSubmit={submit} noValidate className={x.form}>
      <label className={s.field}>
        <span>الاسم</span><input className={s.input} value={p.name} aria-invalid={tried && !!errors.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
        {tried && errors.name && <small className={x.error}>{errors.name}</small>}
      </label><label className={s.field}>
        <span>الجوال</span>
        <input className={s.input} dir="ltr" inputMode="numeric" maxLength={10} value={p.phone} aria-invalid={tried && !!errors.phone} onChange={(e) => setP({ ...p, phone: e.target.value.replace(/\D/g, '') })} />
        {tried && errors.phone && <small className={x.error}>{errors.phone}</small>}
      </label><label className={s.field}>
        <span>المدينة</span><select className={s.input} value={p.city} onChange={(e) => setP({ ...p, city: e.target.value })}>
          {CITIES.map((c) => (<option key={c}>{c}</option>))}</select></label><label className={s.field}>
        <span>العنوان</span>
        <input className={s.input} value={p.address} aria-invalid={tried && !!errors.address} onChange={(e) => setP({ ...p, address: e.target.value })} />
        {tried && errors.address && <small className={x.error}>{errors.address}</small>}
      </label><button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`}>احفظ العنوان</button></form>);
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
}

function SendPage({ draft, setDraft, date, people, onEdit, onRemove, onPlace, go, href }: SendProps) {
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const person = people.find((p) => p.id === draft.personId);
  const slot = slotById(draft.slot);
  const slotOk = !!slot && slotOpen(date, slot.start);
  const cardOk = draft.noCard || !!draft.message.trim();
  const price = priceOf(draft.stems, draft.wrap);

  const place = () => {
    setTried(true);
    if (!person || !slotOk || !cardOk) return;
    run(() => {
      onPlace({
        id: `BQA-${1100 + Math.floor(Math.random() * 8800)}`,
        stems: draft.stems,
        wrap: draft.wrap,
        message: draft.noCard ? '' : draft.message.trim(),
        from: draft.from.trim(),
        theme: draft.theme,
        person,
        date,
        slot: draft.slot,
        total: price.total,
        tick: 0,
        paused: false,
        cancelled: false,
      });
    }, 900);
  };

  return (
    <>
      <header className={x.head1}>
        <h1>إلى من وأين؟</h1><p>اختر المستلم ويوم التوصيل.</p></header><Steps at="send" go={go} href={href} />{draft.stems.length < MIN_STEMS ? (
        <NeedStems go={go} />) : (
        <div className={x.form}>
          <fieldset className={x.group}>
            <legend>دفتر العناوين</legend>{people.length === 0 && <Empty icon="pin" title="لا عناوين محفوظة" hint="أضف أول مستلم لتكمل الطلب." />}
            <ul className={x.people}>
              {people.map((p) => (
                <li key={p.id} className={x.person} data-on={p.id === draft.personId}>
                  <label>
                    <input type="radio" name="baqa-person" checked={p.id === draft.personId} onChange={() => setDraft((d) => ({ ...d, personId: p.id }))} /><span>
                      <b>{p.name}</b><small>{p.city}، {p.address}</small><small dir="ltr" className={x.phone}>{p.phone}</small></span></label><div>
                    <button type="button" className={x.icon} onClick={() => onEdit(p)} aria-label={`عدّل عنوان ${p.name}`}>
                      <Icon name="edit" size={18} /></button><button type="button" className={x.icon} onClick={() => onRemove(p)} aria-label={`احذف عنوان ${p.name}`}>
                      <Icon name="trash" size={18} /></button></div></li>))}
            </ul><button type="button" className={s.btn} onClick={() => onEdit({ id: '', name: '', phone: '', city: CITIES[0]!, address: '' })}>
              <Icon name="plus" size={18} />مستلم جديد
            </button>{tried && !person && <p className={x.error}>اختر المستلم.</p>}
          </fieldset>

          <fieldset className={x.group}>
            <legend>يوم التوصيل</legend><div className={x.days}>
              {Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i)).map((day) => (
                <button key={day} type="button" className={x.day} aria-pressed={day === date} onClick={() => setDraft((d) => ({ ...d, date: day }))}>
                  <small>{gDate(day, { weekday: 'long' })}</small><b className={s.num}>{Number(day.slice(8))}</b></button>))}
            </div><label className={s.field}>
              <span>أو تاريخ لاحق</span>
              <input type="date" className={s.input} min={todayIso()} max={addDays(todayIso(), 60)} value={date} onChange={(e) => e.target.value >= todayIso() && setDraft((d) => ({ ...d, date: e.target.value }))} />
            </label></fieldset>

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

          <dl className={x.bill}>
            <div>
              <dt>الزهور ({stemsLabel(draft.stems.length)})</dt><dd>{money(price.flowers)}</dd></div><div>
              <dt>{wrapById(draft.wrap).name}</dt><dd>{sar(wrapById(draft.wrap).price)}</dd></div><div>
              <dt>التوصيل</dt><dd>{sar(DELIVERY)}</dd></div><div>
              <dt>ضريبة القيمة المضافة 15%</dt><dd>{money(price.vat)}</dd></div><div className={x.total}>
              <dt>الإجمالي، يُدفع عند الاستلام</dt><dd>{money(price.total)}</dd></div></dl>{tried && !cardOk && (
            <p className={x.error} role="alert">
              رسالة البطاقة فارغة.{' '}
              <Link to={href('card')} go={() => go('card')}>اكتبها أو ألغ البطاقة</Link></p>)}
          <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} onClick={place} disabled={pending}>
            {pending ? 'نرسل الطلب' : 'أكّد الطلب'}
          </button></div>)}
    </>);
}

/* ───────── orders and tracking ───────── */
function OrderList({ orders, go, href }: Nav & { orders: Order[] }) {
  return (
    <>
      <header className={x.head1}>
        <h1>طلباتي</h1><p>تابع باقاتك أو أعد طلب ما أعجبك.</p></header>{orders.length === 0 ? (
        <Empty
          icon="truck"
          title="لا طلبات بعد"
          action={ <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => go('build')}>نسّق أول باقة</button>} />) : (
        <ul className={x.orders}>
          {orders.map((o) => (
            <li key={o.id}>
              <Link to={href('orders', o.id)} go={() => go('orders', o.id)} className={x.order}>
                <Bouquet stems={o.stems} wrap={o.wrap} className={x.thumb} /><span>
                  <b>إلى {o.person.name}</b><small>
                    {gDate(o.date)}، {money(o.total)}
                  </small><em data-state={o.cancelled ? 'off' : orderStep(o) === 3 ? 'done' : 'live'}>{o.cancelled ? 'ملغي' : STEPS[orderStep(o)]!.title}</em>
                </span><Icon name="chevL" size={18} /></Link></li>))}
        </ul>)}
    </>);
}

function Tracking({ order, update, onReorder, show, go, href }: Nav & { order: Order; update: (id: string, patch: (o: Order) => Order) => void; onReorder: (o: Order) => void; show: Show }) {
  const [cancelling, setCancelling] = useState(false);
  const step = orderStep(order);
  const live = !order.cancelled && step < 3;
  const running = live && !order.paused;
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
        </Link><h1>{order.cancelled ? 'طلب ملغي' : STEPS[step]!.title}</h1>
        <p>طلب <span dir="ltr">{order.id}</span> إلى {order.person.name}، {gDate(order.date)} {slotById(order.slot)?.label}</p></header>

      <div className={x.hero}>
        <Bouquet stems={order.stems} wrap={order.wrap} className={x.vaseArt} /></div>

      {!order.cancelled && (
        <>
          <ol className={x.timeline}>
            {STEPS.map((st, i) => (
              <li key={st.title} data-state={i < step || step === 3 ? 'done' : i === step ? 'now' : 'next'} aria-current={i === step ? 'step' : undefined}>
                <i aria-hidden="true">{(i < step || step === 3) && <Icon name="check" size={14} />}</i>
                <span><b>{st.title}</b><small>{i > step ? 'لم تبدأ' : st.note}</small></span></li>))}</ol>{live && (
            <div className={x.sim}>
              <span>تتبّع تجريبي بزمن مسرّع</span><button type="button" className={x.chip} onClick={() => update(id, (o) => ({ ...o, paused: !o.paused }))}>
                <Icon name={order.paused ? 'play' : 'pause'} size={16} />{order.paused ? 'استئناف' : 'إيقاف مؤقت'}
              </button></div>)}
        </>)}

      {order.message && <GreetingCard theme={order.theme} message={order.message} from={order.from} to={order.person.name} />}
      <p className={x.address}><Icon name="pin" size={18} />{order.person.city}، {order.person.address}</p><dl className={x.bill}>
        <div className={x.total}>
          <dt>{stemsLabel(order.stems.length)} مع التغليف والتوصيل</dt><dd>{money(order.total)}</dd></div></dl><div className={x.actions}>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => onReorder(order)}><Icon name="refresh" size={18} />أعد الطلب</button>
        {live && step < 2 && (<button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => setCancelling(true)}>ألغ الطلب</button>)}</div>{cancelling && (
        <Dialog title="إلغاء الطلب؟" onClose={() => setCancelling(false)}>
          <p>لن تُجهّز الباقة ولن يصل المندوب.</p><div className={x.actions}>
            <button
              type="button"
              className={`${s.btn} ${s.btnDanger}`}
              onClick={() => { update(id, (o) => ({ ...o, cancelled: true })); setCancelling(false); show('أُلغي الطلب'); }}
            >نعم، ألغه</button><button type="button" className={s.btn} onClick={() => setCancelling(false)}>أبقِ الطلب</button></div></Dialog>)}
    </>);
}

/* ───────── occasions ───────── */
function OccasionForm({ people, onSave }: { people: Person[]; onSave: (o: Occasion) => void }) {
  const [title, setTitle] = useState('');
  const [personId, setPersonId] = useState(people[0]?.id ?? '');
  const [date, setDate] = useState('');
  const [notify, setNotify] = useState(7);
  const [tried, setTried] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (title.trim() && date) onSave({ id: uid(), title: title.trim(), personId, date, notify, on: true });
  };
  return (
    <form onSubmit={submit} noValidate className={x.form}>
      <label className={s.field}>
        <span>المناسبة</span>
        <input className={s.input} placeholder="مثل: عيد ميلاد خالد" value={title} aria-invalid={tried && !title.trim()} onChange={(e) => setTitle(e.target.value)} />
        {tried && !title.trim() && <small className={x.error}>اكتب اسم المناسبة.</small>}
      </label><label className={s.field}>
        <span>لمن</span><select className={s.input} value={personId} onChange={(e) => setPersonId(e.target.value)}>
          {people.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}<option value="">دون عنوان محفوظ</option></select></label><label className={s.field}>
        <span>التاريخ</span><input type="date" className={s.input} value={date} aria-invalid={tried && !date} onChange={(e) => setDate(e.target.value)} />
        {tried && !date && <small className={x.error}>حدّد التاريخ.</small>}
      </label><label className={s.field}>
        <span>ذكّرني قبلها بـ</span><select className={s.input} value={notify} onChange={(e) => setNotify(Number(e.target.value))}>
          <option value={1}>يوم</option><option value={3}>3 أيام</option><option value={7}>أسبوع</option>
          <option value={14}>أسبوعين</option></select></label><button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`}>احفظ المناسبة</button></form>);
}

function Dates({ list, people, onAdd, onToggle, onRemove, onPrepare }: { list: (Occasion & { days: number; next: string })[]; people: Person[]; onAdd: () => void; onToggle: (id: string) => void; onRemove: (o: Occasion) => void; onPrepare: (o: Occasion & { next: string }) => void }) {
  return (
    <>
      <header className={x.head1}>
        <h1>المناسبات</h1><p>نذكّرك قبل الموعد بوقت يكفي للباقة.</p>
      </header><button type="button" className={`${s.btn} ${x.wide}`} onClick={onAdd}><Icon name="plus" size={18} />مناسبة جديدة</button>{list.length === 0 ? (
        <Empty icon="calendar" title="لا مناسبات محفوظة" hint="أضف تاريخاً لا تريد أن يفوتك." />) : (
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
                </button><button type="button" className={x.icon} onClick={() => onRemove(o)} aria-label={`احذف ${o.title}`}>
                  <Icon name="trash" size={18} /></button></div></li>))}
        </ul>)}
    </>);
}

/* ───────── app ───────── */
type Panel = { type: 'person'; person: Person } | { type: 'occasion' } | { type: 'delPerson'; person: Person } | { type: 'delDate'; occasion: Occasion } | null;

const TITLES: Record<Page, string> = { build: 'نسّق باقتك', card: 'بطاقة الإهداء', send: 'التوصيل', orders: 'طلباتي', dates: 'المناسبات' };

export default function Baqa() {
  const { page, param, go, href } = useRoute('baqa', PAGES, PAGES[0]);
  const [draft, setDraft] = usePersisted<Draft>('baqa:draft', emptyDraft);
  const [people, setPeople] = usePersisted<Person[]>('baqa:people', SEED_PEOPLE);
  const [orders, setOrders] = usePersisted<Order[]>('baqa:orders', seedOrders);
  const [dates, setDates] = usePersisted<Occasion[]>('baqa:dates', seedDates);
  const [panel, setPanel] = useState<Panel>(null);
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} — باقة`);

  const today = todayIso();
  const date = draft.date >= today ? draft.date : addDays(today, 1);
  const sorted = dates.map((o) => ({ ...o, next: nextDate(o.date), days: daysBetween(today, nextDate(o.date)) })).sort((a, b) => a.days - b.days);
  const upcoming = sorted.find((o) => o.on && o.days <= o.notify);
  const nav = { go, href };
  const order = orders.find((o) => o.id === param);
  const close = () => setPanel(null);

  // stable across renders so the tracking timer is not restarted every second
  const [update] = useState(() => (id: string, patch: (o: Order) => Order) => setOrders((list) => list.map((o) => (o.id === id ? patch(o) : o))));

  const savePerson = (p: Person) => {
    const saved = p.id ? p : { ...p, id: uid() };
    setPeople((list) => (p.id ? list.map((q) => (q.id === p.id ? saved : q)) : [...list, saved]));
    setDraft((d) => ({ ...d, personId: saved.id }));
    close();
    show('حُفظ العنوان');
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}><p>باقة</p><span>ورد وهدايا، تنسّقها بنفسك ساقاً ساقاً وتصل مع بطاقة بكلماتك.</span></div>} tabs={
        <TabBar
          items={[
            { id: 'build' as Page, label: 'الباقة', icon: 'gift', count: draft.stems.length },
            { id: 'orders' as Page, label: 'طلباتي', icon: 'truck' },
            { id: 'dates' as Page, label: 'المناسبات', icon: 'calendar', count: sorted.filter((o) => o.on && o.days <= o.notify).length },
          ]}
          current={page === 'card' || page === 'send' ? 'build' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
        />}
      overlay={
        <>
          {panel?.type === 'person' && (
            <Sheet title={panel.person.id ? 'تعديل العنوان' : 'مستلم جديد'} onClose={close}>
              <PersonForm initial={panel.person} onSave={savePerson} /></Sheet>)}
          {panel?.type === 'occasion' && (
            <Sheet title="مناسبة جديدة" onClose={close}>
              <OccasionForm people={people} onSave={(o) => { setDates((list) => [...list, o]); close(); show('حُفظت المناسبة'); }} /></Sheet>)}
          {(panel?.type === 'delPerson' || panel?.type === 'delDate') && (
            <Dialog title={panel.type === 'delPerson' ? 'حذف العنوان؟' : 'حذف المناسبة؟'} onClose={close}>
              <p>{panel.type === 'delPerson' ? `سيُحذف عنوان ${panel.person.name} من دفترك.` : `ستُحذف «${panel.occasion.title}» وتذكيرها.`}</p>
              <div className={x.actions}>
                <button
                  type="button"
                  className={`${s.btn} ${s.btnDanger}`}
                  onClick={() => {
                    if (panel.type === 'delPerson') setPeople((list) => list.filter((p) => p.id !== panel.person.id));
                    else setDates((list) => list.filter((o) => o.id !== panel.occasion.id));
                    close();
                    show('تم الحذف');
                  }}
                >احذف</button><button type="button" className={s.btn} onClick={close}>تراجع</button></div></Dialog>)}
          <Toast toast={toast} /></>}
    >
      <div className={x.page}>
        {page === 'build' && <Build draft={draft} setDraft={setDraft} upcoming={upcoming} show={show} {...nav} />}
        {page === 'card' && <CardPage draft={draft} setDraft={setDraft} recipient={people.find((p) => p.id === draft.personId)} {...nav} />}
        {page === 'send' && (
          <SendPage
            draft={draft}
            setDraft={setDraft}
            date={date}
            people={people}
            onEdit={(person) => setPanel({ type: 'person', person })}
            onRemove={(person) => setPanel({ type: 'delPerson', person })}
            onPlace={(o) => { setOrders((list) => [o, ...list]); setDraft(emptyDraft()); show('تم تأكيد الطلب'); go('orders', o.id); }}
            {...nav}
          />)}
        {page === 'orders' && !param && <OrderList orders={orders} {...nav} />}
        {page === 'orders' && param && order && (
          <Tracking
            key={order.id}
            order={order}
            update={update}
            show={show}
            onReorder={(o) => {
              setDraft({ ...emptyDraft(), stems: o.stems, wrap: o.wrap, message: o.message, from: o.from, theme: o.theme, personId: o.person.id });
              show('نقلنا الباقة إلى المنسّق');
              go('build');
            }}
            {...nav}
          />)}
        {page === 'orders' && param && !order && (
          <Empty
            icon="search"
            title="لا يوجد طلب بهذا الرقم"
            action={ <button type="button" className={s.btn} onClick={() => go('orders')}>عد إلى طلباتي</button>} />)}
        {page === 'dates' && (
          <Dates
            list={sorted}
            people={people}
            onAdd={() => setPanel({ type: 'occasion' })}
            onToggle={(id) => setDates((list) => list.map((o) => (o.id === id ? { ...o, on: !o.on } : o)))}
            onRemove={(occasion) => setPanel({ type: 'delDate', occasion })}
            onPrepare={(o) => { setDraft((d) => ({ ...d, personId: o.personId, date: o.next })); show(`ستصل الباقة يوم ${gDate(o.next)}`); go('build'); }}
          />)}
      </div></PhoneStage>);
}
