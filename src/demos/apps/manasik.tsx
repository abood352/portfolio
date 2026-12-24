import '@fontsource/el-messiri/600.css';
import '@fontsource/el-messiri/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import x from './manasik.module.css';
import { PhoneStage, Sheet, arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['packages', 'book', 'rituals', 'schedule', 'docs'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Show = (text: string, tone?: 'ok' | 'err') => void;

const VAT = 0.15;

/* ───────── campaigns (all fictional) ───────── */
type Kind = 'umrah' | 'hajj';
interface Package {
  id: string;
  name: string;
  operator: string;
  kind: Kind;
  price: number;
  days: number;
  inDays: number;
  distance: number;
  hotel: string;
  transport: string;
  meals: string;
  seats: number;
  terms: string;
}

const PACKAGES: Package[] = [
  { id: 'sakina', name: 'عمرة السكينة', operator: 'حملة رواق الضيافة', kind: 'umrah', price: 2385, days: 5, inDays: 24, distance: 240, hotel: 'فندق أفياء', transport: 'طيران من الرياض وحافلة إلى مكة', meals: 'إفطار وعشاء', seats: 14, terms: 'الأطفال تحت 12 مع مشرفة' },
  { id: 'rawabi', name: 'عمرة الروابي', operator: 'حملة وادي النخيل', kind: 'umrah', price: 1465, days: 4, inDays: 12, distance: 870, hotel: 'أبراج الروابي', transport: 'حافلة مكيفة من الرياض', meals: 'لم تؤكد بعد', seats: 22, terms: 'حافلة ترددية للحرم كل 20 د' },
  { id: 'safa', name: 'عمرة الأسرة', operator: 'مؤسسة مرافئ الرحلة لخدمات الحجاج والمعتمرين بالمنطقة الوسطى', kind: 'umrah', price: 1940, days: 6, inDays: 40, distance: 560, hotel: 'يُحدد قبل المغادرة', transport: 'طيران الرياض–جدة، ثم قطار الحرمين', meals: 'إفطار وعشاء', seats: 0, terms: 'غرف عائلية متصلة. الأطفال تحت 12 مع مشرفة' },
  { id: 'nukhba', name: 'حج النخبة', operator: 'حملة رواق الضيافة', kind: 'hajj', price: 16740, days: 8, inDays: 150, distance: 320, hotel: 'فندق أفياء ومخيم ظلال', transport: 'طيران وقطار المشاعر', meals: 'ثلاث وجبات', seats: 9, terms: 'مخيم منى فئة (ب)، مشرف لكل 25 حاجاً' },
  { id: 'yusr', name: 'حج اليسر', operator: 'حملة وادي النخيل', kind: 'hajj', price: 9875, days: 7, inDays: 150, distance: 1850, hotel: 'سكن العزيزية', transport: 'طيران من الرياض وحافلات بين المشاعر', meals: 'إفطار وغداء', seats: 2, terms: 'مخيم منى فئة (ب)' },
];

const byId = new Map(PACKAGES.map((p) => [p.id, p]));

const hijriParts = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
const hijriPart = (iso: string, type: 'day' | 'month' | 'year') =>
  parseInt(hijriParts.formatToParts(new Date(`${iso}T12:00:00`)).find((part) => part.type === type)?.value ?? '0', 10);

/* Hajj programmes leave on 7 Dhu al-Hijjah */
function nextHajj() {
  const today = todayIso();
  for (let i = 1; i <= 400; i++) {
    const iso = addDays(today, i);
    if (hijriPart(iso, 'month') === 12 && hijriPart(iso, 'day') === 7) return iso;
  }
  return addDays(today, 150);
}
const HAJJ_DEPART = nextHajj();
const departOf = (p: Package) => (p.kind === 'hajj' ? HAJJ_DEPART : addDays(todayIso(), p.inDays));
const meters = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} كم` : `${m} م`);
const travellersText = (n: number) => arCount(n, 'مسافر واحد', 'مسافران', 'مسافرين', 'مسافراً');
const nightsText = (days: number) => arCount(days - 1, 'ليلة واحدة', 'ليلتان', 'ليالٍ', 'ليلة');
const seatsLeft = (p: Package, booking: Booking | null) => Math.max(0, p.seats - (booking?.pkg === p.id ? booking.pilgrims.length : 0));
const roomLabel = (id: Room) => ROOMS.find((r) => r.id === id)?.label ?? '';
const GATHER = { at: 6 * 60, place: 'مقر الحملة، حي الياسمين، الرياض' };

async function copyText(text: string, show: Show) {
  try {
    await navigator.clipboard.writeText(text);
    show('نُسخ النص');
  } catch {
    show('تعذر النسخ من هذا المتصفح', 'err');
  }
}

/* ───────── booking ───────── */
type Room = 'quad' | 'triple' | 'double';
const ROOMS: { id: Room; label: string; extra: number }[] = [
  { id: 'quad', label: 'رباعية', extra: 0 },
  { id: 'triple', label: 'ثلاثية', extra: 265 },
  { id: 'double', label: 'ثنائية', extra: 640 },
];

interface Pilgrim {
  id: string;
  name: string;
  nationalId: string;
  age: string;
  wheelchair: boolean;
}
interface Draft {
  pkg: string;
  step: number;
  pilgrims: Pilgrim[];
  room: Room;
  phone: string;
}
interface Booking {
  no: string;
  pkg: string;
  pilgrims: Pilgrim[];
  room: Room;
  phone: string;
  total: number;
  date: string;
  depart: string;
}
interface Person {
  id: string;
  name: string;
}

const newPilgrim = (): Pilgrim => ({ id: uid(), name: '', nationalId: '', age: '', wheelchair: false });
const freshDraft = (pkg: string): Draft => ({ pkg, step: 0, pilgrims: [newPilgrim()], room: 'quad', phone: '' });

function priceOf(p: Package, count: number, room: Room) {
  const base = (p.price + (ROOMS.find((r) => r.id === room)?.extra ?? 0)) * count;
  return { base, vat: base * VAT, total: base * (1 + VAT) };
}

type Errors = Record<string, string>;
function checkPilgrims(d: Draft): Errors {
  const e: Errors = {};
  const seen = new Set<string>();
  for (const p of d.pilgrims) {
    if (p.name.trim().split(/\s+/).length < 2) e[`${p.id}:name`] = 'اكتب الاسم الأول واسم العائلة.';
    if (!/^[12]\d{9}$/.test(p.nationalId)) e[`${p.id}:nationalId`] = 'رقم الهوية 10 أرقام ويبدأ بـ 1 أو 2.';
    else if (seen.has(p.nationalId)) e[`${p.id}:nationalId`] = 'رقم الهوية مكرر في هذا الحجز.';
    seen.add(p.nationalId);
    const age = Number(p.age);
    if (!p.age || !Number.isInteger(age) || age < 1 || age > 110) e[`${p.id}:age`] = 'أدخل عمراً بين 1 و110.';
  }
  return e;
}

/* ───────── rituals ───────── */
interface Step {
  id: string;
  title: string;
  hint: string;
  when?: string;
  laps?: 'tawaf' | 'saee';
}

const UMRAH: Step[] = [
  { id: 'u-ihram', title: 'الإحرام من الميقات', hint: 'الاغتسال ولبس الإحرام ونية العمرة قبل تجاوز الميقات.' },
  { id: 'u-tawaf', title: 'الطواف حول الكعبة', hint: '7 أشواط، تبدأ وتنتهي عند الحجر الأسود.', laps: 'tawaf' },
  { id: 'u-rakaa', title: 'ركعتا الطواف', hint: 'خلف مقام إبراهيم أو في أي موضع من المسجد.' },
  { id: 'u-saee', title: 'السعي بين الصفا والمروة', hint: '7 أشواط، تبدأ من الصفا وتنتهي بالمروة.', laps: 'saee' },
  { id: 'u-halq', title: 'الحلق أو التقصير', hint: 'به تنتهي العمرة ويحل المعتمر من إحرامه.' },
];

const HAJJ: Step[] = [
  { id: 'h-ihram', title: 'الإحرام بالحج', when: '8 ذو الحجة', hint: 'الإحرام من مكان الإقامة ثم التوجه إلى منى.' },
  { id: 'h-mina', title: 'المبيت في منى', when: '8 ذو الحجة', hint: 'البقاء مع مجموعة الحملة في المخيم.' },
  { id: 'h-arafah', title: 'الوقوف بعرفة', when: '9 ذو الحجة', hint: 'البقاء داخل حدود عرفة حتى غروب الشمس.' },
  { id: 'h-muzdalifah', title: 'المبيت بمزدلفة', when: 'ليلة 10', hint: 'التحرك مع الحافلة بعد الغروب.' },
  { id: 'h-jamra', title: 'رمي جمرة العقبة', when: '10 ذو الحجة', hint: '7 حصيات، في الوقت المحدد لمجموعتك.' },
  { id: 'h-halq', title: 'الهدي ثم الحلق أو التقصير', when: '10 ذو الحجة', hint: 'يتولى مشرف الحملة ترتيبات الهدي.' },
  { id: 'h-tawaf', title: 'طواف الإفاضة', when: '10 ذو الحجة وما بعده', hint: '7 أشواط حول الكعبة.', laps: 'tawaf' },
  { id: 'h-saee', title: 'سعي الحج', when: 'بعد الإفاضة', hint: '7 أشواط بين الصفا والمروة.', laps: 'saee' },
  { id: 'h-tashreeq', title: 'رمي الجمرات أيام التشريق', when: '11 إلى 13', hint: 'الجمرات الثلاث كل يوم مع المبيت بمنى.' },
  { id: 'h-wadaa', title: 'طواف الوداع', when: 'قبل السفر', hint: '7 أشواط، آخر العهد بمكة.', laps: 'tawaf' },
];

const ALL_STEPS = [...UMRAH, ...HAJJ];

/* ───────── documents ───────── */
const DOCS: { id: string; label: string; hint: string }[] = [
  { id: 'id', label: 'الهوية الوطنية أو الإقامة', hint: 'سارية طوال مدة الرحلة' },
  { id: 'permit', label: 'تصريح الأداء', hint: 'يصدر من الجهة المختصة قبل السفر' },
  { id: 'photo', label: 'صورة شخصية حديثة', hint: 'بخلفية بيضاء' },
  { id: 'vaccine', label: 'شهادة التطعيمات', hint: 'حسب ما تطلبه الحملة' },
  { id: 'emergency', label: 'بطاقة رقم الطوارئ', hint: 'تحمل في الجيب طوال الرحلة' },
];

/* ───────── shared bits ───────── */
function Head({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className={x.head}>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action: ReactNode }) {
  return (
    <div className={x.empty}>
      <h2>{title}</h2>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Missing({ text, to, go, label }: { text: string; to: string; go: () => void; label: string }) {
  return (
    <div className={x.body}>
      <Blank title="الصفحة غير موجودة" hint={text} action={<Link to={to} go={go} className={x.btnPrimary}>{label}</Link>} />
    </div>
  );
}

/* one shared 0-2 km scale, so rails line up across entries */
function Ruler({ distance }: { distance: number }) {
  const pos = Math.min(100, (distance / 2000) * 100);
  return (
    <div className={x.ruler} role="img" aria-label={`يبعد السكن ${meters(distance)} عن الحرم`}>
      <span className={x.rulerHaram}>الحرم</span>
      <span className={x.rulerTrack}>
        {[0, 25, 50, 75, 100].map((tick) => (
          <span key={tick} className={x.rulerTick} style={{ insetInlineStart: `${tick}%` }} />
        ))}
        <i style={{ width: `${pos}%` }} />
        <b style={{ insetInlineStart: `${pos}%` }} />
      </span>
      <span className={x.rulerValue}>{meters(distance)}</span>
    </div>
  );
}

/* ───────── packages ───────── */
type Filter = 'all' | Kind;
type Sort = 'price' | 'distance' | 'date';

function Packages({ go, href, show, booking }: { go: Go; href: Href; show: (ids: string[]) => void; booking: Booking | null }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('date');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const q = query.trim();
  const list = PACKAGES.filter((p) => (filter === 'all' || p.kind === filter) && (!q || `${p.name} ${p.operator} ${p.hotel}`.includes(q))).sort(
    (a, b) => (sort === 'price' ? a.price - b.price : sort === 'distance' ? a.distance - b.distance : departOf(a).localeCompare(departOf(b))),
  );
  const toggle = (id: string) => setPicked((v) => (v.includes(id) ? v.filter((i) => i !== id) : v.length < 3 ? [...v, id] : v));

  return (
    <>
      <Head title="الحملات" />
      <div className={x.body}>
        <label className={x.search}>
          <Icon name="search" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الحملة أو الفندق" aria-label="ابحث عن حملة" />
        </label>
        <div className={x.toolbar}>
          <div className={x.tabRow} role="group" aria-label="نوع الرحلة">
            {([['all', 'الكل'], ['umrah', 'عمرة'], ['hajj', 'حج']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
                {label}
              </button>
            ))}
          </div>
          <select className={`${x.input} ${x.sort}`} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="ترتيب الحملات">
            <option value="date">الأقرب موعداً</option>
            <option value="price">الأقل سعراً</option>
            <option value="distance">الأقرب للحرم</option>
          </select>
        </div>

        {list.length === 0 && (
          <Blank
            title="لا توجد حملة مطابقة"
            hint="جرّب اسماً آخر أو أزل التصفية."
            action={
              <button type="button" className={x.btn} onClick={() => { setQuery(''); setFilter('all'); }}>
                مسح البحث
              </button>
            }
          />
        )}

        <ul className={x.list}>
          {list.map((p) => {
            const on = picked.includes(p.id);
            const left = seatsLeft(p, booking);
            return (
              <li key={p.id} className={`${x.pkg} ${on ? x.pkgOn : ''}`}>
                <div className={x.pkgHead}>
                  <div>
                    <h2>{p.name}</h2>
                    <p className={x.muted}>{p.operator}</p>
                  </div>
                  <div className={x.price}>
                    <strong>{sar(p.price)}</strong>
                    <span>للفرد قبل الضريبة</span>
                  </div>
                </div>
                <Ruler distance={p.distance} />
                <dl className={x.facts}>
                  <div><dt>السكن</dt><dd>{p.hotel}</dd></div>
                  <div><dt>النقل</dt><dd>{p.transport}</dd></div>
                  <div><dt>الوجبات</dt><dd>{p.meals}</dd></div>
                  <div><dt>الموعد</dt><dd>{gDate(departOf(p))}، {hijri(departOf(p))}، {nightsText(p.days)}</dd></div>
                </dl>
                <p className={x.muted}>{p.terms}</p>
                <p className={left < 10 ? x.warn : x.muted}>{left === 0 ? 'اكتمل العدد' : `المتاح: ${arCount(left, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعداً')}`}</p>
                <div className={x.spread}>
                  <button type="button" className={x.compareBtn} aria-pressed={on} disabled={!on && picked.length >= 3} onClick={() => toggle(p.id)}>
                    <span className={x.box}>{on && <Icon name="check" size={16} />}</span>
                    {on ? 'ضمن المقارنة' : 'قارن'}
                  </button>
                  {left === 0 ? (
                    <button type="button" className={x.btnPrimary} disabled>احجز</button>
                  ) : (
                    <Link to={href('book', p.id)} go={() => go('book', p.id)} className={x.btnPrimary}>
                      احجز
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {picked.length > 0 && (
          <div className={x.compareBar}>
            <span>{arCount(picked.length, 'حملة واحدة محددة', 'حملتان محددتان', 'حملات محددة', 'حملة محددة')}</span>
            <button type="button" className={`${x.btn} ${x.clear}`} onClick={() => setPicked([])}>إلغاء</button>
            <button type="button" className={x.btnPrimary} disabled={picked.length < 2} onClick={() => show(picked)}>
              {picked.length < 2 ? 'اختر حملة أخرى' : 'قارن'}
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function Compare({ ids }: { ids: string[] }) {
  const items = ids.map((i) => byId.get(i)).filter((p): p is Package => !!p);
  const cheapest = Math.min(...items.map((p) => p.price));
  const closest = Math.min(...items.map((p) => p.distance));
  const rows: { label: string; cell: (p: Package) => string; best?: (p: Package) => boolean; low?: string }[] = [
    { label: 'السعر للفرد', cell: (p) => sar(p.price), best: (p) => p.price === cheapest, low: 'الأقل سعراً' },
    { label: 'البعد عن الحرم', cell: (p) => meters(p.distance), best: (p) => p.distance === closest, low: 'الأقرب' },
    { label: 'المدة', cell: (p) => nightsText(p.days) },
    { label: 'السكن', cell: (p) => p.hotel },
    { label: 'النقل', cell: (p) => p.transport },
    { label: 'الوجبات', cell: (p) => p.meals },
  ];
  return (
    <div className={x.tableWrap}>
      <table className={x.table}>
        <thead>
          <tr>
            <td />
            {items.map((p) => <th key={p.id} scope="col">{p.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {items.map((p) => (
                <td key={p.id} className={r.best?.(p) ? x.best : undefined}>
                  {r.cell(p)}
                  {r.best?.(p) && <small>{r.low}</small>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ───────── booking wizard ───────── */
const STEPS = ['المسافرون', 'الغرفة والتواصل', 'المراجعة'];

function Wizard({ pkg, draft, setDraft, onConfirm }: { pkg: Package; draft: Draft; setDraft: (d: Draft) => void; onConfirm: (d: Draft) => void }) {
  const [errors, setErrors] = useState<Errors>({});
  const [agree, setAgree] = useState(false);
  const [pending, run] = usePending();
  const price = priceOf(pkg, draft.pilgrims.length, draft.room);
  const max = Math.min(6, pkg.seats);

  const edit = (id: string, patch: Partial<Pilgrim>) => setDraft({ ...draft, pilgrims: draft.pilgrims.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  const move = (step: number) => { setErrors({}); setDraft({ ...draft, step }); };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (draft.step === 0) {
      const e = checkPilgrims(draft);
      setErrors(e);
      if (Object.keys(e).length === 0) move(1);
    } else if (draft.step === 1) {
      if (!/^05\d{8}$/.test(draft.phone)) setErrors({ phone: 'رقم الجوال 10 أرقام ويبدأ بـ 05.' });
      else move(2);
    } else if (!agree) {
      setErrors({ agree: 'أكد مطابقة البيانات قبل الحجز.' });
    } else {
      run(() => onConfirm(draft), 900);
    }
  };

  const err = (key: string) => errors[key] && <em className={x.error} role="alert">{errors[key]}</em>;

  return (
    <form className={x.body} onSubmit={submit} noValidate>
      <p className={x.progress} aria-live="polite">{draft.step + 1} من {STEPS.length}: {STEPS[draft.step]}</p>

      {draft.step === 0 && (
        <>
          {draft.pilgrims.map((p, i) => (
            <fieldset key={p.id} className={x.group}>
              <legend>{i === 0 ? 'صاحب الحجز' : `المرافق ${i}`}</legend>
              <label className={x.field}>
                <span>الاسم كما في الهوية</span>
                <input className={x.input} value={p.name} onChange={(e) => edit(p.id, { name: e.target.value })} aria-invalid={!!errors[`${p.id}:name`]} autoComplete="off" />
                {err(`${p.id}:name`)}
              </label>
              <label className={x.field}>
                <span>رقم الهوية أو الإقامة</span>
                <input className={x.input} inputMode="numeric" maxLength={10} value={p.nationalId} onChange={(e) => edit(p.id, { nationalId: e.target.value.replace(/\D/g, '') })} aria-invalid={!!errors[`${p.id}:nationalId`]} />
                {err(`${p.id}:nationalId`)}
              </label>
              <label className={x.field}>
                <span>العمر</span>
                <input className={x.input} inputMode="numeric" maxLength={3} value={p.age} onChange={(e) => edit(p.id, { age: e.target.value.replace(/\D/g, '') })} aria-invalid={!!errors[`${p.id}:age`]} />
                {err(`${p.id}:age`)}
              </label>
              <label className={x.check}>
                <input type="checkbox" checked={p.wheelchair} onChange={(e) => edit(p.id, { wheelchair: e.target.checked })} />
                <span>يحتاج كرسياً متحركاً</span>
              </label>
              {i > 0 && (
                <button type="button" className={x.btnDanger} onClick={() => setDraft({ ...draft, pilgrims: draft.pilgrims.filter((o) => o.id !== p.id) })}>
                  إزالة المرافق
                </button>
              )}
            </fieldset>
          ))}
          <button type="button" className={x.btn} disabled={draft.pilgrims.length >= max} onClick={() => setDraft({ ...draft, pilgrims: [...draft.pilgrims, newPilgrim()] })}>
            {draft.pilgrims.length >= max ? `الحد الأقصى: ${travellersText(max)}` : 'أضف مرافقاً'}
          </button>
        </>
      )}

      {draft.step === 1 && (
        <>
          <fieldset className={x.group}>
            <legend>نوع الغرفة</legend>
            {ROOMS.map((r) => (
              <label key={r.id} className={`${x.room} ${draft.room === r.id ? x.roomOn : ''}`}>
                <input type="radio" name="room" checked={draft.room === r.id} onChange={() => setDraft({ ...draft, room: r.id })} />
                <span>{r.label}</span>
                <small>{r.extra ? `+ ${sar(r.extra)} للفرد` : 'ضمن السعر'}</small>
              </label>
            ))}
          </fieldset>
          <label className={x.field}>
            <span>جوال التواصل</span>
            <input className={x.input} inputMode="tel" maxLength={10} placeholder="05XXXXXXXX" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value.replace(/\D/g, '') })} aria-invalid={!!errors.phone} />
            {err('phone')}
          </label>
        </>
      )}

      {draft.step === 2 && (
        <>
          <section className={x.group}>
            <h2>المسافرون</h2>
            <ul className={x.rows}>
              {draft.pilgrims.map((p) => (
                <li key={p.id} className={x.spread}>
                  <span>{p.name}</span>
                  <span className={x.muted}>{p.wheelchair ? 'مع كرسي متحرك' : `${p.age} سنة`}</span>
                </li>
              ))}
              <li className={x.spread}><span>جوال التواصل</span><span className={x.num} dir="ltr">{draft.phone}</span></li>
            </ul>
          </section>
          <section className={x.group}>
            <h2>الفاتورة</h2>
            <table className={x.invoice}>
              <tbody>
                <tr><th scope="row">{travellersText(draft.pilgrims.length)}، غرفة {roomLabel(draft.room)}</th><td>{sar(price.base, 2)}</td></tr>
                <tr><th scope="row">ضريبة القيمة المضافة 15%</th><td>{sar(price.vat, 2)}</td></tr>
              </tbody>
              <tfoot>
                <tr><th scope="row">الإجمالي</th><td>{sar(price.total, 2)}</td></tr>
              </tfoot>
            </table>
          </section>
          <label className={x.check}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>البيانات مطابقة للهويات. السداد لدى مكتب الحملة.</span>
          </label>
          {err('agree')}
        </>
      )}

      <div className={x.actions}>
        {draft.step > 0 && (
          <button type="button" className={x.btn} onClick={() => move(draft.step - 1)} disabled={pending}>
            السابق
          </button>
        )}
        <button type="submit" className={`${x.btnPrimary} ${x.grow}`} disabled={pending}>
          {pending ? 'جارٍ تأكيد الحجز' : draft.step === 2 ? 'أكد الحجز' : 'التالي'}
        </button>
      </div>
    </form>
  );
}

function BookingCard({ booking, onCancel, go, href, show }: { booking: Booking; onCancel: () => void; go: Go; href: Href; show: Show }) {
  const p = byId.get(booking.pkg)!;
  const names = booking.pilgrims.map((m) => m.name.trim());
  const ticketText = [
    `رقم الحجز: ${booking.no}`,
    `${p.name}، ${p.operator}`,
    `السكن: ${p.hotel}`,
    `المغادرة: ${hijri(booking.depart)} الموافق ${gDate(booking.depart, { day: 'numeric', month: 'long', year: 'numeric' })}`,
    `الأسماء: ${names.join('، ')}`,
    `الغرفة: ${roomLabel(booking.room)}`,
    `الإجمالي: ${sar(booking.total, 2)}`,
    `التجمع: ${timeLabel(GATHER.at)}، ${GATHER.place}`,
    `جوال التواصل: ${booking.phone}`,
  ].join('\n');
  return (
    <div className={x.body}>
      <section className={x.ticket}>
        <p className={x.ticketNo}>رقم الحجز <span className={x.num}>{booking.no}</span></p>
        <h2>{p.name}</h2>
        <p className={x.muted}>{p.operator}</p>
        <Ruler distance={p.distance} />
        <dl className={x.ticketRows}>
          <div><dt>المغادرة</dt><dd>{gDate(booking.depart)}</dd></div>
          <div><dt>بالهجري</dt><dd>{hijri(booking.depart)}</dd></div>
          <div><dt>السكن</dt><dd>{p.hotel}</dd></div>
          <div><dt>الغرفة</dt><dd>{roomLabel(booking.room)}</dd></div>
          <div><dt>التجمع</dt><dd>{timeLabel(GATHER.at)}، {GATHER.place}</dd></div>
          <div><dt>جوال التواصل</dt><dd><span className={x.num} dir="ltr">{booking.phone}</span></dd></div>
          <div><dt>{travellersText(booking.pilgrims.length)}</dt><dd>{names.join('، ')}</dd></div>
          <div className={x.ticketTotal}><dt>الإجمالي شامل الضريبة</dt><dd>{sar(booking.total, 2)}</dd></div>
        </dl>
      </section>
      <button type="button" className={`${x.btnPrimary} ${x.noPrint}`} onClick={() => copyText(ticketText, show)}>نسخ للواتساب</button>
      <button type="button" className={`${x.textBtn} ${x.noPrint}`} onClick={() => window.print()}>طباعة</button>
      <Link to={href('docs')} go={() => go('docs')} className={`${x.btn} ${x.noPrint}`}>جهّز الوثائق</Link>
      <Link to={href('schedule')} go={() => go('schedule')} className={`${x.btn} ${x.noPrint}`}>جدول المجموعة</Link>
      <button type="button" className={`${x.btnDanger} ${x.noPrint}`} onClick={onCancel}>إلغاء الحجز</button>
    </div>
  );
}

/* ───────── lap ring ───────── */
const R = 104;
const point = (deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(120 + R * Math.sin(a)).toFixed(2)} ${(120 - R * Math.cos(a)).toFixed(2)}`;
};
/* seven arcs, drawn counter-clockwise from the top, the direction of tawaf */
const ARCS = Array.from({ length: 7 }, (_, i) => {
  const span = 360 / 7;
  return `M ${point(-(i * span + 4))} A ${R} ${R} 0 0 0 ${point(-((i + 1) * span - 4))}`;
});

function LapRing({ count, kind, title, onTap }: { count: number; kind: 'tawaf' | 'saee'; title: string; onTap: () => void }) {
  const done = count >= 7;
  const next = kind === 'saee' ? (count % 2 === 0 ? 'من الصفا إلى المروة' : 'من المروة إلى الصفا') : 'ينتهي عند الحجر الأسود';
  return (
    <div className={x.ringWrap}>
      <svg viewBox="0 0 240 240" className={x.ring} role="img" aria-label={`${title}: أكملت ${count} من 7 أشواط`}>
        {ARCS.map((d, i) => (
          <path key={d} d={d} className={i < count ? x.arcOn : i === count ? x.arcNext : x.arc} />
        ))}
      </svg>
      <button type="button" className={x.tap} onClick={onTap} disabled={done} aria-label={done ? 'اكتملت الأشواط' : `سجّل الشوط ${count + 1}`}>
        <strong className={x.num}>{count}</strong>
        <span>{done ? 'اكتملت' : 'اضغط بعد كل شوط'}</span>
      </button>
      <p className={x.direction} aria-live="polite">{done ? 'تقبل الله منك' : `الشوط ${count + 1}: ${next}`}</p>
    </div>
  );
}

function Counter({ step, count, onTap, onUndo, onReset }: { step: Step; count: number; onTap: () => void; onUndo: () => void; onReset: () => void }) {
  return (
    <section className={x.counter}>
      <h2>{step.title}</h2>
      <p>{step.hint}</p>
      <LapRing count={count} kind={step.laps!} title={step.title} onTap={onTap} />
      <div className={x.counterActions}>
        <button type="button" className={x.btn} onClick={onUndo} disabled={count === 0}>تراجع عن شوط</button>
        <button type="button" className={x.btn} onClick={onReset} disabled={count === 0}>ابدأ من جديد</button>
      </div>
    </section>
  );
}

function Rituals({ param, go, href, show }: { param: string; go: Go; href: Href; show: Show }) {
  const [kind, setKind] = usePersisted<Kind>('manasik:kind', 'umrah');
  const [done, setDone] = usePersisted<string[]>('manasik:done', []);
  const [laps, setLaps] = usePersisted<Record<string, number>>('manasik:laps', {});
  const [confirm, setConfirm] = useState<'laps' | 'all' | null>(null);
  const current = ALL_STEPS.find((st) => st.id === param && st.laps);

  if (param && !current) return <Missing text="لا يوجد عداد بهذا الاسم." to={href('rituals')} go={() => go('rituals')} label="العودة إلى المناسك" />;

  // a deep-linked counter brings its own list with it
  const shown: Kind = current ? (HAJJ.includes(current) ? 'hajj' : 'umrah') : kind;
  const steps = shown === 'umrah' ? UMRAH : HAJJ;
  const count = steps.filter((st) => done.includes(st.id)).length;
  const nextStep = steps.find((st) => !done.includes(st.id));
  const active = current ?? steps.find((st) => st.laps && !done.includes(st.id)) ?? steps.find((st) => st.laps)!;
  const n = laps[active.id] ?? 0;

  const setLap = (value: number) => {
    setLaps((v) => ({ ...v, [active.id]: value }));
    navigator.vibrate?.(value === 7 ? [60, 50, 60] : 30);
    if (value === 7) {
      setDone((v) => (v.includes(active.id) ? v : [...v, active.id]));
      show(`اكتمل ${active.title}`);
      // keep the finished ring on screen instead of jumping to the next counter
      go('rituals', active.id);
    } else if (n === 7) setDone((v) => v.filter((i) => i !== active.id));
  };
  const toggle = (st: Step) => setDone((v) => (v.includes(st.id) ? v.filter((i) => i !== st.id) : [...v, st.id]));
  const reset = () => {
    if (confirm === 'laps') {
      setLaps((v) => ({ ...v, [active.id]: 0 }));
      setDone((v) => v.filter((i) => i !== active.id));
    } else {
      const ids = steps.map((st) => st.id);
      setDone((v) => v.filter((i) => !ids.includes(i)));
      setLaps((v) => Object.fromEntries(Object.entries(v).filter(([k]) => !ids.includes(k))));
    }
    setConfirm(null);
  };

  return (
    <>
      <Head title="مناسكي" />
      <div className={x.body}>
        <div className={x.tabRow} role="group" aria-label="نوع النسك">
          {([['umrah', 'العمرة'], ['hajj', 'الحج']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={shown === id} onClick={() => { setKind(id); if (param) go('rituals'); }}>{label}</button>
          ))}
        </div>

        <Counter step={active} count={n} onTap={() => setLap(Math.min(7, n + 1))} onUndo={() => setLap(Math.max(0, n - 1))} onReset={() => setConfirm('laps')} />

        <div className={x.spread}>
          <h2 className={x.section}>قائمة الخطوات</h2>
          <span className={x.muted}><span className={x.num}>{count}</span> من <span className={x.num}>{steps.length}</span></span>
        </div>
        <ol className={x.steps}>
          {steps.map((st) => {
            const ok = done.includes(st.id);
            return (
              <li key={st.id} className={`${ok ? x.stepDone : ''} ${st.id === nextStep?.id ? x.stepNext : ''}`}>
                <button type="button" className={x.tick} aria-pressed={ok} aria-label={`${ok ? 'ألغ إتمام' : 'أتممت'} ${st.title}`} onClick={() => toggle(st)}>
                  <span className={x.box}>{ok && <Icon name="check" size={18} />}</span>
                </button>
                <div>
                  <h3>{st.title}</h3>
                  {st.when && <p className={x.when}>{st.when}</p>}
                  <p>{st.hint}</p>
                  {st.laps && (
                    <Link to={href('rituals', st.id)} go={() => go('rituals', st.id)} className={x.openCounter} current={st.id === active.id}>
                      {st.id === active.id ? 'العداد ظاهر أعلى الصفحة' : 'افتح العداد'}
                      <span className={x.num}>{laps[st.id] ?? 0}/7</span>
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" className={x.btn} onClick={() => setConfirm('all')}>تصفير قائمة {shown === 'umrah' ? 'العمرة' : 'الحج'}</button>
        <p className={x.muted}>الأحكام يُرجع فيها إلى مرشد الحملة.</p>
      </div>
      {confirm && (
        <div className={x.dialogHost}>
          <Dialog title={confirm === 'laps' ? 'تصفير العداد؟' : 'تصفير كل الخطوات؟'} onClose={() => setConfirm(null)}>
            <p>{confirm === 'laps' ? `سيعود عداد ${active.title} إلى الصفر.` : 'ستفقد علامات الإتمام وعدد الأشواط.'}</p>
            <div className={x.row}>
              <button type="button" className={x.btnDanger} onClick={reset}>صفّر</button>
              <button type="button" className={x.btn} onClick={() => setConfirm(null)}>إلغاء</button>
            </div>
          </Dialog>
        </div>
      )}
    </>
  );
}

/* ───────── schedule ───────── */
interface Event {
  id: string;
  at: number;
  title: string;
  place: string;
}

function programme(p: Package): { title: string; events: Event[] }[] {
  const flies = p.transport.startsWith('طيران');
  const hajj = p.kind === 'hajj';
  const day = (n: number, title: string, rows: [number, string, string][]) => ({
    title,
    events: rows.map(([at, name, place], i): Event => ({ id: `${p.id}-${n}-${i}`, at, title: name, place })),
  });
  const list = [
    day(0, 'الوصول', [
      [GATHER.at, 'التجمع ومطابقة الأسماء', GATHER.place],
      [7 * 60 + 30, 'الانطلاق', p.transport],
      [flies ? 9 * 60 : 16 * 60, 'الإحرام من قرن المنازل (السيل الكبير)', flies ? 'بمحاذاة الميقات في الطائرة' : 'ميقات السيل الكبير'],
      [flies ? 15 * 60 : 19 * 60, 'تسليم الغرف', p.hotel],
      [flies ? 17 * 60 : 21 * 60, 'لقاء مرشد الحملة', 'قاعة الدور الأول'],
    ]),
  ];
  if (hajj) {
    list.push(
      day(1, 'التروية', [[9 * 60, 'التفويج إلى منى', 'أمام السكن، الحافلة رقم 4'], [12 * 60, 'استلام المخيم', 'مخيم الحملة بمنى']]),
      day(2, 'عرفة', [[7 * 60, 'التفويج إلى عرفة', 'مخيم منى'], [12 * 60, 'الوقوف بعرفة', 'مخيم الحملة بعرفة'], [19 * 60, 'التفويج إلى مزدلفة', 'حسب دور المجموعة']]),
      day(3, 'النحر', [[7 * 60, 'رمي جمرة العقبة', 'منشأة الجمرات'], [11 * 60, 'الحلق أو التقصير', 'مخيم منى'], [16 * 60, 'طواف الإفاضة والسعي', 'المسجد الحرام']]),
    );
    for (let n = 4; n < p.days - 1; n++) {
      list.push(day(n, 'الجمرات', [[13 * 60, 'رمي الجمرات الثلاث', 'منشأة الجمرات، مع مشرف المجموعة'], [21 * 60, 'المبيت', 'مخيم الحملة بمنى']]));
    }
  } else {
    list.push(day(1, 'العمرة', [[8 * 60, 'أداء العمرة مع المرشد', 'المسجد الحرام، التجمع عند مدخل الفندق'], [13 * 60 + 30, 'الغداء', p.hotel]]));
    for (let n = 2; n < p.days - 1; n++) {
      list.push(
        day(n, 'يوم حر', [
          [5 * 60, 'صلاة الفجر', 'المسجد الحرام'],
          [9 * 60, 'جولة المزارات', 'منى وعرفة وجبل النور، التجمع عند الفندق'],
          [20 * 60, 'لقاء المجموعة', 'قاعة الدور الأول'],
        ]),
      );
    }
  }
  list.push(
    day(p.days - 1, 'العودة', [
      ...(hajj ? ([[7 * 60, 'طواف الوداع', 'المسجد الحرام']] as [number, string, string][]) : []),
      [10 * 60, 'تسليم الغرف', p.hotel],
      [12 * 60, 'رحلة العودة', flies ? 'طيران إلى الرياض' : 'حافلة إلى الرياض'],
    ]),
  );
  return list;
}

function downloadIcs(p: Package, depart: string, days: ReturnType<typeof programme>) {
  const stamp = (iso: string, min: number) =>
    `${iso.replace(/-/g, '')}T${String(Math.floor(min / 60)).padStart(2, '0')}${String(min % 60).padStart(2, '0')}00`;
  const esc = (v: string) => v.replace(/[\\;,]/g, '\\$&');
  const now = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const events = days.flatMap((d, i) =>
    d.events.flatMap((e) => [
      'BEGIN:VEVENT',
      `UID:${e.id}-${depart}@manasik`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(addDays(depart, i), e.at)}`,
      'DURATION:PT1H',
      `SUMMARY:${esc(`${p.name}: ${e.title}`)}`,
      `LOCATION:${esc(e.place)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(e.title)}`,
      'TRIGGER:-PT30M',
      'END:VALARM',
      'END:VEVENT',
    ]),
  );
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//manasik//schedule//AR', ...events, 'END:VCALENDAR', ''].join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'manasik.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Schedule({ booking, go, href, show }: { booking: Booking | null; go: Go; href: Href; show: Show }) {
  const [day, setDay] = useState(0);
  const p = booking ? byId.get(booking.pkg) : undefined;

  if (!booking || !p) {
    return (
      <>
        <Head title="جدول المجموعة" />
        <div className={x.body}>
          <Blank title="لا يوجد جدول بعد" hint="يظهر برنامج المجموعة بعد تأكيد الحجز." action={<Link to={href('packages')} go={() => go('packages')} className={x.btnPrimary}>الحملات</Link>} />
        </div>
      </>
    );
  }

  const days = programme(p);
  const current = days[day] ?? days[0];

  return (
    <>
      <Head title="جدول المجموعة" sub={`${p.name}، ${p.operator}`} />
      <div className={x.body}>
        <div className={x.days} role="group" aria-label="أيام البرنامج">
          {days.map((d, i) => (
            <button key={i} type="button" aria-pressed={day === i} onClick={() => setDay(i)}>
              <strong>{d.title}</strong>
              <span>{gDate(addDays(booking.depart, i), { day: 'numeric', month: 'short' })}</span>
            </button>
          ))}
        </div>
        <p className={x.muted}>{hijri(addDays(booking.depart, day))}</p>
        <button type="button" className={x.btn} onClick={() => { downloadIcs(p, booking.depart, days); show('نُزّل ملف التقويم'); }}>
          أضف إلى التقويم
        </button>
        <table className={x.timeline}>
          <thead>
            <tr>
              <th scope="col">الوقت</th>
              <th scope="col">الحدث</th>
              <th scope="col">التنبيه</th>
            </tr>
          </thead>
          <tbody>
            {current.events.map((e) => (
              <tr key={e.id}>
                <td><time>{timeLabel(e.at)}</time></td>
                <td>
                  <strong>{e.title}</strong>
                  <span>{e.place}</span>
                </td>
                <td>{timeLabel(e.at - 30)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={x.muted}>المواعيد قابلة للتعديل من مشرف المجموعة.</p>
      </div>
    </>
  );
}

/* ───────── documents ───────── */
type SetList = (update: (v: string[]) => string[]) => void;

function Documents({ booking, ready, setReady, param, go, href, show }: { booking: Booking | null; ready: string[]; setReady: SetList; param: string; go: Go; href: Href; show: Show }) {
  const [family, setFamily] = usePersisted<Person[]>('manasik:family', []);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState(false);
  const [dropped, setDropped] = useState<{ member: Person; keys: string[] } | null>(null);
  const people: Person[] = booking ? booking.pilgrims : family;
  const person = param ? people.find((p) => p.id === param) : people[0];
  if (param && !person) return <Missing text="هذا الاسم ليس في القائمة." to={href('docs')} go={() => go('docs')} label="العودة إلى الوثائق" />;

  const have = (pid: string) => DOCS.filter((d) => ready.includes(`${pid}:${d.id}`)).length;
  const all = people.reduce((a, p) => a + have(p.id), 0);
  const total = people.length * DOCS.length;
  const toggle = (key: string) => {
    const on = ready.includes(key);
    setReady((v) => (on ? v.filter((i) => i !== key) : [...v, key]));
    if (!on && all + 1 === total) show('اكتملت الوثائق');
  };
  const add = (ev: FormEvent) => {
    ev.preventDefault();
    if (!name.trim()) return setNameError(true);
    const member = { id: uid(), name: name.trim() };
    setFamily((v) => [...v, member]);
    setName('');
    go('docs', member.id);
  };
  const remove = (member: Person) => {
    const pid = member.id;
    setDropped({ member, keys: ready.filter((k) => k.startsWith(`${pid}:`)) });
    setFamily((v) => v.filter((m) => m.id !== pid));
    setReady((v) => v.filter((k) => !k.startsWith(`${pid}:`)));
    go('docs');
  };
  const restore = () => {
    if (!dropped) return;
    setFamily((v) => [...v, dropped.member]);
    setReady((v) => [...v, ...dropped.keys]);
    setDropped(null);
    go('docs', dropped.member.id);
  };
  const missingText = () =>
    [
      'الوثائق الناقصة',
      ...people
        .filter((p) => have(p.id) < DOCS.length)
        .map((p) => `${p.name}: ${DOCS.filter((d) => !ready.includes(`${p.id}:${d.id}`)).map((d) => d.label).join('، ')}`),
    ].join('\n');

  return (
    <>
      <Head title="وثائقي" sub={!total ? undefined : all === total ? 'الوثائق مكتملة' : `الناقص: ${arCount(total - all, 'مستند واحد', 'مستندان', 'مستندات', 'مستنداً')}`} />
      <div className={x.body}>
        {!booking && (
          <form className={x.addName} onSubmit={add} noValidate>
            <label className={x.field}>
              <span>أضف اسماً</span>
              <input className={x.input} value={name} onChange={(e) => { setName(e.target.value); setNameError(false); }} aria-invalid={nameError} autoComplete="off" />
              {nameError && <em className={x.error} role="alert">اكتب الاسم.</em>}
            </label>
            <button type="submit" className={x.btn}>أضف</button>
          </form>
        )}
        {!booking && dropped && (
          <button type="button" className={x.textBtn} onClick={restore}>تراجع عن حذف {dropped.member.name}</button>
        )}
        {!booking && !person && <p className={x.muted}>لا توجد أسماء في القائمة.</p>}
        {person && (
          <>
            <nav className={x.people} aria-label="المسافرون">
              {people.map((p) => (
                <Link key={p.id} to={href('docs', p.id)} go={() => go('docs', p.id)} current={p.id === person.id}>
                  <span>{p.name.split(' ')[0]}</span>
                  <small className={x.num}>{have(p.id)}/{DOCS.length}</small>
                </Link>
              ))}
            </nav>
            <section className={x.group}>
              <h2>وثائق {person.name}</h2>
              <ul className={x.rows}>
                {DOCS.map((d) => {
                  const key = `${person.id}:${d.id}`;
                  const on = ready.includes(key);
                  return (
                    <li key={d.id}>
                      <label className={x.doc}>
                        <input type="checkbox" checked={on} onChange={() => toggle(key)} />
                        <span className={x.docText}>
                          <strong>{d.label}</strong>
                          <small>{d.hint}</small>
                        </span>
                        <span className={on ? x.ok : x.warn}>{on ? 'جاهز' : 'ناقص'}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {!booking && <button type="button" className={x.textBtn} onClick={() => remove(person)}>احذف الاسم</button>}
            </section>
            <button type="button" className={x.btn} disabled={all === total} onClick={() => copyText(missingText(), show)}>انسخ الناقص</button>
          </>
        )}
      </div>
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { packages: 'الحملات', book: 'حجزي', rituals: 'المناسك', schedule: 'الجدول', docs: 'وثائقي' };

export default function Manasik() {
  const { page, param, go, href } = useRoute<Page>('manasik', PAGES, 'packages');
  useTitle(`مناسك | ${page === 'book' ? 'الحجز' : TITLES[page]}`);
  const [toast, show] = useToast();
  const [booking, setBooking] = usePersisted<Booking | null>('manasik:booking-v2', null);
  const [ready, setReady] = usePersisted<string[]>('manasik:docs', []);
  const [removed, setRemoved] = useState<{ booking: Booking; docs: string[] } | null>(null);
  const [draft, setDraft] = usePersisted<Draft | null>('manasik:draft', null);
  const [compare, setCompare] = useState<string[] | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const target = page === 'book' && param ? byId.get(param) : undefined;
  // memoised so the unsaved first pilgrim keeps one id (and its errors) across re-renders
  const blank = useMemo(() => (target ? freshDraft(target.id) : null), [target]);
  const activeDraft = target && draft?.pkg === target.id ? draft : blank;

  const confirmBooking = (d: Draft) => {
    const p = byId.get(d.pkg)!;
    const depart = departOf(p);
    const serial = String(Math.floor(Math.random() * 90000) + 10000);
    setRemoved(null);
    setBooking({ depart, no: `MN-${hijriPart(depart, 'year')}-${serial}`, pkg: d.pkg, pilgrims: d.pilgrims, room: d.room, phone: d.phone, total: priceOf(p, d.pilgrims.length, d.room).total, date: todayIso() });
    setDraft(null);
    show('تم تأكيد الحجز');
    go('book');
  };
  const cancel = () => {
    if (!booking) return;
    const ids = new Set(booking.pilgrims.map((m) => m.id));
    const mine = (k: string) => ids.has(k.split(':')[0]);
    setRemoved({ booking, docs: ready.filter(mine) });
    setReady((v) => v.filter((k) => !mine(k)));
    setBooking(null);
    setCancelling(false);
    show('أُلغي الحجز');
  };
  const restore = () => {
    if (!removed) return;
    setBooking(removed.booking);
    setReady((v) => [...v, ...removed.docs]);
    setRemoved(null);
    show('استُعيد الحجز');
  };

  const renderBook = () => {
    if (param && !target) return <Missing text="لا توجد حملة بهذا الرمز." to={href('packages')} go={() => go('packages')} label="تصفح الحملات" />;
    if (target && activeDraft) {
      return (
        <>
          <Head title={`حجز ${target.name}`} sub={target.operator} />
          {booking ? (
            <div className={x.body}>
              <Blank title="لديك حجز قائم" hint="ألغ الحجز الحالي قبل حجز حملة أخرى." action={<Link to={href('book')} go={() => go('book')} className={x.btnPrimary}>اعرض حجزي</Link>} />
            </div>
          ) : seatsLeft(target, null) === 0 ? (
            <div className={x.body}>
              <Blank title="اكتمل العدد" action={<Link to={href('packages')} go={() => go('packages')} className={x.btnPrimary}>الحملات</Link>} />
            </div>
          ) : (
            <Wizard key={target.id} pkg={target} draft={activeDraft} setDraft={setDraft} onConfirm={confirmBooking} />
          )}
        </>
      );
    }
    const pending = draft ? byId.get(draft.pkg) : undefined;
    return (
      <>
        <Head title="حجزي" />
        {booking ? (
          <BookingCard booking={booking} go={go} href={href} show={show} onCancel={() => setCancelling(true)} />
        ) : (
          <div className={x.body}>
            {removed && (
              <button type="button" className={x.btn} onClick={restore}>تراجع عن الإلغاء</button>
            )}
            <Blank
              title={pending ? `لديك طلب لم يكتمل: ${pending.name}` : 'لا يوجد حجز بعد'}
              hint={pending ? 'البيانات محفوظة.' : 'اختر حملة وأدخل بيانات المسافرين.'}
              action={
                pending ? (
                  <Link to={href('book', pending.id)} go={() => go('book', pending.id)} className={x.btnPrimary}>أكمل الحجز</Link>
                ) : (
                  <Link to={href('packages')} go={() => go('packages')} className={x.btnPrimary}>الحملات</Link>
                )
              }
            />
          </div>
        )}
      </>
    );
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={page}
      tabs={
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {PAGES.map((id) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={page === id}>
              {TITLES[id]}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {compare && (
            <Sheet title="مقارنة الحملات" onClose={() => setCompare(null)}>
              <Compare ids={compare} />
            </Sheet>
          )}
          {cancelling && (
            <Dialog title="إلغاء الحجز؟" onClose={() => setCancelling(false)}>
              <p>سيحذف الحجز وجدوله وقائمة وثائقه.</p>
              <div className={x.row}>
                <button type="button" className={x.btnDanger} onClick={cancel}>ألغ الحجز</button>
                <button type="button" className={x.btn} onClick={() => setCancelling(false)}>احتفظ به</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'packages' && <Packages go={go} href={href} show={setCompare} booking={booking} />}
      {page === 'book' && renderBook()}
      {page === 'rituals' && <Rituals param={param} go={go} href={href} show={show} />}
      {page === 'schedule' && <Schedule booking={booking} go={go} href={href} show={show} />}
      {page === 'docs' && <Documents booking={booking} ready={ready} setReady={setReady} param={param} go={go} href={href} show={show} />}
    </PhoneStage>
  );
}
