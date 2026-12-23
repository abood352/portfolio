import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useMemo, useState, type FormEvent } from 'react';
import x from './manasik.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, Dialog, Link, Tag, Toast, s } from '../ui';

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
  note: string;
}

const PACKAGES: Package[] = [
  { id: 'sakina', name: 'عمرة السكينة', operator: 'حملة رواق الضيافة', kind: 'umrah', price: 2400, days: 5, inDays: 24, distance: 250, hotel: 'فندق أفياء', transport: 'طيران من الرياض وحافلة إلى مكة', meals: 'إفطار وعشاء', seats: 14, note: 'أقرب سكن في هذه المجموعة، مناسب لكبار السن.' },
  { id: 'rawabi', name: 'عمرة الروابي', operator: 'حملة وادي النخيل', kind: 'umrah', price: 1450, days: 4, inDays: 12, distance: 900, hotel: 'أبراج الروابي', transport: 'حافلة مكيفة من الرياض', meals: 'إفطار', seats: 22, note: 'السعر الأقل، مع حافلة تردد إلى الحرم كل 20 دقيقة.' },
  { id: 'safa', name: 'عمرة الأسرة', operator: 'حملة مرافئ الرحلة', kind: 'umrah', price: 1900, days: 6, inDays: 40, distance: 550, hotel: 'دار المرافئ', transport: 'قطار من جدة وحافلة محلية', meals: 'إفطار وعشاء', seats: 6, note: 'غرف عائلية متصلة ومشرفة للأطفال.' },
  { id: 'nukhba', name: 'حج النخبة', operator: 'حملة رواق الضيافة', kind: 'hajj', price: 16800, days: 8, inDays: 150, distance: 300, hotel: 'فندق أفياء ومخيم ظلال', transport: 'طيران وقطار المشاعر', meals: 'ثلاث وجبات', seats: 9, note: 'مخيم مكيف قريب من الجمرات ومرشد لكل 25 حاجاً.' },
  { id: 'yusr', name: 'حج اليسر', operator: 'حملة وادي النخيل', kind: 'hajj', price: 9800, days: 7, inDays: 150, distance: 1800, hotel: 'سكن العزيزية', transport: 'حافلات بين المشاعر', meals: 'إفطار وغداء', seats: 31, note: 'برنامج اقتصادي منظم بحافلات ثابتة.' },
];

const byId = new Map(PACKAGES.map((p) => [p.id, p]));
const departOf = (p: Package) => addDays(todayIso(), p.inDays);
const meters = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} كم` : `${m} م`);
const travellersText = (n: number) => arCount(n, 'معتمر واحد', 'شخصان', 'أشخاص', 'شخصاً');

/* ───────── booking ───────── */
type Room = 'quad' | 'triple' | 'double';
const ROOMS: { id: Room; label: string; extra: number }[] = [
  { id: 'quad', label: 'رباعية', extra: 0 },
  { id: 'triple', label: 'ثلاثية', extra: 250 },
  { id: 'double', label: 'ثنائية', extra: 600 },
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

function Missing({ text, to, go, label }: { text: string; to: string; go: () => void; label: string }) {
  return (
    <div className={x.body}>
      <Empty icon="search" title="الصفحة غير موجودة" hint={text} action={<Link to={to} go={go} className={s.btnPrimary}>{label}</Link>} />
    </div>
  );
}

function Ruler({ distance }: { distance: number }) {
  const pos = Math.min(100, (distance / 2000) * 100);
  return (
    <div className={x.ruler} role="img" aria-label={`يبعد السكن ${meters(distance)} عن الحرم`}>
      <span className={x.rulerHaram}>الحرم</span>
      <span className={x.rulerTrack}>
        <i style={{ width: `${pos}%` }} />
        <b style={{ insetInlineStart: `${pos}%` }} />
      </span>
      <span className={`${x.rulerValue} ${s.num}`}>{meters(distance)}</span>
    </div>
  );
}

/* ───────── packages ───────── */
type Filter = 'all' | Kind;
type Sort = 'price' | 'distance' | 'date';

function Packages({ go, href, show }: { go: Go; href: Href; show: (ids: string[]) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('date');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const q = query.trim();
  const list = PACKAGES.filter((p) => (filter === 'all' || p.kind === filter) && (!q || `${p.name} ${p.operator} ${p.hotel}`.includes(q))).sort(
    (a, b) => (sort === 'price' ? a.price - b.price : sort === 'distance' ? a.distance - b.distance : a.inDays - b.inDays),
  );
  const toggle = (id: string) => setPicked((v) => (v.includes(id) ? v.filter((i) => i !== id) : v.length < 3 ? [...v, id] : v));

  return (
    <>
      <Head title="اختر حملتك" sub="قارن بين قرب السكن والنقل والوجبات قبل الحجز" />
      <div className={x.body}>
        <label className={x.search}>
          <Icon name="search" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الحملة أو الفندق" aria-label="ابحث عن حملة" />
        </label>
        <div className={s.spread}>
          <div className={s.segmented} role="group" aria-label="نوع الرحلة">
            {([['all', 'الكل'], ['umrah', 'عمرة'], ['hajj', 'حج']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
                {label}
              </button>
            ))}
          </div>
          <select className={`${s.input} ${x.sort}`} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="ترتيب الحملات">
            <option value="date">الأقرب موعداً</option>
            <option value="price">الأقل سعراً</option>
            <option value="distance">الأقرب للحرم</option>
          </select>
        </div>

        {list.length === 0 && (
          <Empty
            icon="search"
            title="لا توجد حملة مطابقة"
            hint="جرّب اسماً آخر أو أزل التصفية."
            action={
              <button type="button" className={s.btn} onClick={() => { setQuery(''); setFilter('all'); }}>
                مسح البحث
              </button>
            }
          />
        )}

        <ul className={`${x.list} ${s.enter}`}>
          {list.map((p) => {
            const on = picked.includes(p.id);
            return (
              <li key={p.id} className={`${x.pkg} ${on ? x.pkgOn : ''}`}>
                <div className={s.spread}>
                  <div>
                    <h2>{p.name}</h2>
                    <p className={x.muted}>{p.operator}</p>
                  </div>
                  <div className={x.price}>
                    <strong className={s.num}>{sar(p.price)}</strong>
                    <span>للفرد قبل الضريبة</span>
                  </div>
                </div>
                <Ruler distance={p.distance} />
                <dl className={x.facts}>
                  <div><dt><Icon name="bed" size={16} /><span className={x.sr}>السكن</span></dt><dd>{p.hotel}</dd></div>
                  <div><dt><Icon name="truck" size={16} /><span className={x.sr}>النقل</span></dt><dd>{p.transport}</dd></div>
                  <div><dt><Icon name="gift" size={16} /><span className={x.sr}>الوجبات</span></dt><dd>{p.meals}</dd></div>
                  <div><dt><Icon name="calendar" size={16} /><span className={x.sr}>الموعد</span></dt><dd>{gDate(departOf(p))}، {arCount(p.days, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}</dd></div>
                </dl>
                <p className={x.note}>{p.note}</p>
                <div className={s.spread}>
                  <button type="button" className={x.compareBtn} aria-pressed={on} disabled={!on && picked.length >= 3} onClick={() => toggle(p.id)}>
                    <Icon name={on ? 'check' : 'plus'} size={16} />
                    {on ? 'ضمن المقارنة' : 'قارن'}
                  </button>
                  <Tag t={p.seats < 10 ? 'warn' : 'ok'}>{arCount(p.seats, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعداً')} متاحة</Tag>
                  <Link to={href('book', p.id)} go={() => go('book', p.id)} className={s.btnPrimary}>
                    احجز
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>

        {picked.length > 0 && (
          <div className={x.compareBar}>
            <span>{arCount(picked.length, 'حملة واحدة محددة', 'حملتان محددتان', 'حملات محددة', 'حملة محددة')}</span>
            <button type="button" className={`${s.btn} ${x.clear}`} onClick={() => setPicked([])}>إلغاء</button>
            <button type="button" className={s.btnPrimary} disabled={picked.length < 2} onClick={() => show(picked)}>
              {picked.length < 2 ? 'اختر حملة أخرى' : 'اعرض المقارنة'}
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
  const rows: { label: string; cell: (p: Package) => string; best?: (p: Package) => boolean }[] = [
    { label: 'السعر للفرد', cell: (p) => sar(p.price), best: (p) => p.price === cheapest },
    { label: 'البعد عن الحرم', cell: (p) => meters(p.distance), best: (p) => p.distance === closest },
    { label: 'المدة', cell: (p) => `${p.days} أيام` },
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
                  {r.best?.(p) && <small>الأفضل هنا</small>}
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
      setErrors({ agree: 'وافق على المراجعة قبل تأكيد الحجز.' });
    } else {
      run(() => onConfirm(draft), 900);
    }
  };

  const err = (key: string) => errors[key] && <em className={x.error} role="alert">{errors[key]}</em>;

  return (
    <form className={x.body} onSubmit={submit} noValidate>
      <ol className={x.progress} aria-label="خطوات الحجز">
        {STEPS.map((label, i) => (
          <li key={label} className={i <= draft.step ? x.progressOn : undefined} aria-current={i === draft.step ? 'step' : undefined}>
            <b className={s.num}>{i < draft.step ? <Icon name="check" size={14} /> : i + 1}</b>
            <span>{label}</span>
          </li>
        ))}
      </ol>

      {draft.step === 0 && (
        <>
          {draft.pilgrims.map((p, i) => (
            <fieldset key={p.id} className={x.card}>
              <legend>{i === 0 ? 'صاحب الحجز' : `المرافق ${i}`}</legend>
              <label className={s.field}>
                <span>الاسم كما في الهوية</span>
                <input className={s.input} value={p.name} onChange={(e) => edit(p.id, { name: e.target.value })} aria-invalid={!!errors[`${p.id}:name`]} autoComplete="off" />
                {err(`${p.id}:name`)}
              </label>
              <label className={s.field}>
                <span>رقم الهوية أو الإقامة</span>
                <input className={s.input} inputMode="numeric" maxLength={10} value={p.nationalId} onChange={(e) => edit(p.id, { nationalId: e.target.value.replace(/\D/g, '') })} aria-invalid={!!errors[`${p.id}:nationalId`]} />
                {err(`${p.id}:nationalId`)}
              </label>
              <label className={s.field}>
                <span>العمر</span>
                <input className={s.input} inputMode="numeric" maxLength={3} value={p.age} onChange={(e) => edit(p.id, { age: e.target.value.replace(/\D/g, '') })} aria-invalid={!!errors[`${p.id}:age`]} />
                {err(`${p.id}:age`)}
              </label>
              <label className={x.check}>
                <input type="checkbox" checked={p.wheelchair} onChange={(e) => edit(p.id, { wheelchair: e.target.checked })} />
                <span>يحتاج كرسياً متحركاً</span>
              </label>
              {i > 0 && (
                <button type="button" className={s.btnDanger} onClick={() => setDraft({ ...draft, pilgrims: draft.pilgrims.filter((o) => o.id !== p.id) })}>
                  <Icon name="trash" size={16} />
                  إزالة المرافق
                </button>
              )}
            </fieldset>
          ))}
          <button type="button" className={s.btn} disabled={draft.pilgrims.length >= max} onClick={() => setDraft({ ...draft, pilgrims: [...draft.pilgrims, newPilgrim()] })}>
            <Icon name="plus" size={16} />
            {draft.pilgrims.length >= max ? `الحد الأقصى ${max} أشخاص` : 'أضف مرافقاً'}
          </button>
        </>
      )}

      {draft.step === 1 && (
        <>
          <fieldset className={x.card}>
            <legend>نوع الغرفة</legend>
            {ROOMS.map((r) => (
              <label key={r.id} className={`${x.room} ${draft.room === r.id ? x.roomOn : ''}`}>
                <input type="radio" name="room" checked={draft.room === r.id} onChange={() => setDraft({ ...draft, room: r.id })} />
                <span>{r.label}</span>
                <small>{r.extra ? `+ ${sar(r.extra)} للفرد` : 'ضمن السعر'}</small>
              </label>
            ))}
          </fieldset>
          <label className={s.field}>
            <span>جوال التواصل</span>
            <input className={s.input} inputMode="tel" maxLength={10} placeholder="05XXXXXXXX" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value.replace(/\D/g, '') })} aria-invalid={!!errors.phone} />
            {err('phone')}
          </label>
        </>
      )}

      {draft.step === 2 && (
        <>
          <section className={x.card}>
            <h2>المسافرون</h2>
            <ul className={x.plain}>
              {draft.pilgrims.map((p) => (
                <li key={p.id} className={s.spread}>
                  <span>{p.name}</span>
                  <span className={x.muted}>{p.wheelchair ? 'مع كرسي متحرك' : `${p.age} سنة`}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className={x.card}>
            <h2>الفاتورة</h2>
            <div className={s.spread}><span>{travellersText(draft.pilgrims.length)}، غرفة {ROOMS.find((r) => r.id === draft.room)?.label}</span><span>{sar(price.base)}</span></div>
            <div className={s.spread}><span>ضريبة القيمة المضافة 15%</span><span>{sar(price.vat)}</span></div>
            <div className={`${s.spread} ${x.total}`}><span>الإجمالي</span><strong>{sar(price.total)}</strong></div>
          </section>
          <label className={x.check}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>راجعت البيانات. هذا نموذج تجريبي ولا يتم أي دفع.</span>
          </label>
          {err('agree')}
        </>
      )}

      <div className={x.actions}>
        {draft.step > 0 && (
          <button type="button" className={s.btn} onClick={() => move(draft.step - 1)} disabled={pending}>
            <Icon name="arrowR" size={16} />
            السابق
          </button>
        )}
        <button type="submit" className={`${s.btnPrimary} ${s.grow}`} disabled={pending}>
          {pending ? 'جارٍ تأكيد الحجز' : draft.step === 2 ? 'أكد الحجز' : 'التالي'}
        </button>
      </div>
    </form>
  );
}

function BookingCard({ booking, onCancel, go, href }: { booking: Booking; onCancel: () => void; go: Go; href: Href }) {
  const p = byId.get(booking.pkg)!;
  return (
    <div className={x.body}>
      <section className={x.ticket}>
        <p className={x.ticketNo}>رقم الحجز <span className={s.num}>{booking.no}</span></p>
        <h2>{p.name}</h2>
        <p>{p.operator}</p>
        <div className={x.tear} />
        <dl className={x.ticketGrid}>
          <div><dt>المغادرة</dt><dd>{gDate(departOf(p))}</dd></div>
          <div><dt>بالهجري</dt><dd>{hijri(departOf(p))}</dd></div>
          <div><dt>المسافرون</dt><dd>{travellersText(booking.pilgrims.length)}</dd></div>
          <div><dt>الإجمالي شامل الضريبة</dt><dd>{sar(booking.total)}</dd></div>
        </dl>
      </section>
      <Link to={href('docs')} go={() => go('docs')} className={s.btnPrimary}>جهّز الوثائق</Link>
      <Link to={href('schedule')} go={() => go('schedule')} className={s.btn}>اعرض جدول المجموعة</Link>
      <button type="button" className={s.btnDanger} onClick={onCancel}>إلغاء الحجز</button>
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
    <div className={`${x.ringWrap} ${done ? x.ringDone : ''}`}>
      <svg viewBox="0 0 240 240" className={x.ring} role="img" aria-label={`${title}: أكملت ${count} من 7 أشواط`}>
        {ARCS.map((d, i) => (
          <path key={d} d={d} className={i < count ? x.arcOn : i === count ? x.arcNext : x.arc} />
        ))}
      </svg>
      <button type="button" className={x.tap} onClick={onTap} disabled={done} aria-label={done ? 'اكتملت الأشواط' : `سجّل الشوط ${count + 1}`}>
        <strong key={count} className={s.num}>{count}</strong>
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
        <button type="button" className={s.btn} onClick={onUndo} disabled={count === 0}><Icon name="arrowR" size={16} />تراجع عن شوط</button>
        <button type="button" className={s.btn} onClick={onReset} disabled={count === 0}><Icon name="refresh" size={16} />ابدأ من جديد</button>
      </div>
    </section>
  );
}

function Rituals({ param, go, href, show }: { param: string; go: Go; href: Href; show: Show }) {
  const [kind, setKind] = usePersisted<Kind>('manasik:kind', 'umrah');
  const [done, setDone] = usePersisted<string[]>('manasik:done', ['u-ihram']);
  const [laps, setLaps] = usePersisted<Record<string, number>>('manasik:laps', {});
  const [confirm, setConfirm] = useState<'laps' | 'all' | null>(null);
  const current = ALL_STEPS.find((st) => st.id === param && st.laps);

  if (param && !current) return <Missing text="لا يوجد عداد بهذا الاسم." to={href('rituals')} go={() => go('rituals')} label="العودة إلى المناسك" />;

  const steps = kind === 'umrah' ? UMRAH : HAJJ;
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
      <Head title="مناسكي" sub="خطوة بخطوة، مع عداد للأشواط" />
      <div className={x.body}>
        <div className={s.segmented} role="group" aria-label="نوع النسك">
          {([['umrah', 'العمرة'], ['hajj', 'الحج']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => { setKind(id); if (param) go('rituals'); }}>{label}</button>
          ))}
        </div>

        <Counter step={active} count={n} onTap={() => setLap(Math.min(7, n + 1))} onUndo={() => setLap(Math.max(0, n - 1))} onReset={() => setConfirm('laps')} />

        <div>
          <div className={s.spread}>
            <h2 className={x.section}>قائمة الخطوات</h2>
            <span className={x.muted}><span className={s.num}>{count}</span> من <span className={s.num}>{steps.length}</span></span>
          </div>
          <Bar value={(count / steps.length) * 100} />
        </div>
        <ol className={x.steps}>
          {steps.map((st) => {
            const ok = done.includes(st.id);
            return (
              <li key={st.id} className={`${ok ? x.stepDone : ''} ${st.id === nextStep?.id ? x.stepNext : ''}`}>
                <button type="button" className={x.tick} aria-pressed={ok} aria-label={`${ok ? 'ألغ إتمام' : 'أتممت'} ${st.title}`} onClick={() => toggle(st)}>
                  {ok && <Icon name="check" size={18} />}
                </button>
                <div>
                  <h3>{st.title}</h3>
                  {st.when && <p className={x.when}>{st.when}</p>}
                  <p>{st.hint}</p>
                  {st.id === nextStep?.id && <Tag t="info">خطوتك التالية</Tag>}
                  {st.laps && (
                    <Link to={href('rituals', st.id)} go={() => go('rituals', st.id)} className={x.openCounter} current={st.id === active.id}>
                      {st.id === active.id ? 'العداد ظاهر أعلى الصفحة' : 'افتح العداد'}
                      <span className={s.num}>{laps[st.id] ?? 0}/7</span>
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" className={s.btn} onClick={() => setConfirm('all')}>تصفير قائمة {kind === 'umrah' ? 'العمرة' : 'الحج'}</button>
        <p className={x.muted}>القائمة للتنظيم فقط، ارجع إلى مرشد حملتك في الأحكام.</p>
      </div>
      {confirm && (
        <div className={x.dialogHost}>
          <Dialog title={confirm === 'laps' ? 'تصفير العداد؟' : 'تصفير كل الخطوات؟'} onClose={() => setConfirm(null)}>
            <p>{confirm === 'laps' ? `سيعود عداد ${active.title} إلى الصفر.` : 'ستفقد علامات الإتمام وعدد الأشواط.'}</p>
            <div className={s.row}>
              <button type="button" className={s.btnDanger} onClick={reset}>صفّر</button>
              <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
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
  icon: IconName;
}

function programme(p: Package): { title: string; events: Event[] }[] {
  const ev = (id: string, at: number, title: string, place: string, icon: IconName): Event => ({ id: `${p.id}-${id}`, at, title, place, icon });
  const first = [
    ev('gather', 6 * 60, 'التجمع والتأكد من الأسماء', 'مقر الحملة، حي الياسمين', 'users'),
    ev('leave', 7 * 60 + 30, 'الانطلاق', p.transport, 'truck'),
    ev('hotel', 15 * 60, 'تسليم الغرف', p.hotel, 'bed'),
    ev('brief', 17 * 60, 'لقاء المرشد', 'قاعة الدور الأول', 'message'),
  ];
  const second =
    p.kind === 'umrah'
      ? [
          ev('umrah', 8 * 60, 'أداء العمرة مع المرشد', 'المسجد الحرام، نقطة التجمع عند مدخل الفندق', 'compass'),
          ev('lunch', 13 * 60 + 30, 'استراحة الغداء', p.hotel, 'gift'),
          ev('free', 16 * 60, 'وقت حر', 'داخل المنطقة المركزية', 'clock'),
        ]
      : [
          ev('mina', 9 * 60, 'التوجه إلى منى', 'أمام السكن، الحافلة رقم 4', 'truck'),
          ev('camp', 12 * 60, 'استلام المخيم', 'مخيم الحملة بمنى', 'home'),
          ev('arafah', 20 * 60, 'تعليمات يوم عرفة', 'خيمة المرشد', 'message'),
        ];
  const last = [
    ev('checkout', 9 * 60, 'تسليم الغرف', p.hotel, 'bed'),
    ev('back', 11 * 60, 'رحلة العودة', p.transport, 'truck'),
  ];
  return [
    { title: 'يوم الوصول', events: first },
    { title: p.kind === 'umrah' ? 'يوم العمرة' : 'يوم التروية', events: second },
    { title: 'يوم العودة', events: last },
  ];
}

function Schedule({ booking, go, href, show }: { booking: Booking | null; go: Go; href: Href; show: Show }) {
  const [day, setDay] = useState(0);
  const [alerts, setAlerts] = usePersisted<string[]>('manasik:alerts', []);
  const p = booking ? byId.get(booking.pkg) : undefined;

  if (!p) {
    return (
      <>
        <Head title="جدول المجموعة" />
        <div className={x.body}>
          <Empty icon="calendar" title="لا يوجد جدول بعد" hint="يظهر برنامج مجموعتك بعد تأكيد الحجز." action={<Link to={href('packages')} go={() => go('packages')} className={s.btnPrimary}>تصفح الحملات</Link>} />
        </div>
      </>
    );
  }

  const days = programme(p);
  const offsets = [0, 1, p.days - 1];
  const toggle = (e: Event) => {
    const on = alerts.includes(e.id);
    setAlerts((v) => (on ? v.filter((i) => i !== e.id) : [...v, e.id]));
    show(on ? 'أُلغي التذكير' : 'سنذكّرك قبل الموعد بنصف ساعة (محاكاة)');
  };

  return (
    <>
      <Head title="جدول المجموعة" sub={`${p.name}، مع ${p.operator}`} />
      <div className={x.body}>
        <div className={x.days} role="group" aria-label="أيام البرنامج">
          {days.map((d, i) => (
            <button key={d.title} type="button" aria-pressed={day === i} onClick={() => setDay(i)}>
              <strong>{d.title}</strong>
              <span>{gDate(addDays(departOf(p), offsets[i]), { day: 'numeric', month: 'short' })}</span>
            </button>
          ))}
        </div>
        <ol key={day} className={`${x.timeline} ${s.enter}`}>
          {days[day].events.map((e) => {
            const on = alerts.includes(e.id);
            return (
              <li key={e.id}>
                <time>{timeLabel(e.at)}</time>
                <span className={x.node}><Icon name={e.icon} size={16} /></span>
                <div>
                  <h2>{e.title}</h2>
                  <p><Icon name="pin" size={14} />{e.place}</p>
                </div>
                <button type="button" className={x.bell} aria-pressed={on} aria-label={`تذكير: ${e.title}`} onClick={() => toggle(e)}>
                  <Icon name={on ? 'check' : 'bell'} size={18} />
                </button>
              </li>
            );
          })}
        </ol>
        <p className={x.muted}>المواعيد قابلة للتعديل من مشرف المجموعة.</p>
      </div>
    </>
  );
}

/* ───────── documents ───────── */
function Documents({ booking, param, go, href, show }: { booking: Booking | null; param: string; go: Go; href: Href; show: Show }) {
  const [ready, setReady] = usePersisted<string[]>('manasik:docs', []);

  if (!booking) {
    return (
      <>
        <Head title="وثائقي" />
        <div className={x.body}>
          <Empty icon="doc" title="لا توجد قائمة وثائق" hint="نجهز قائمة لكل مسافر بعد تأكيد الحجز." action={<Link to={href('packages')} go={() => go('packages')} className={s.btnPrimary}>تصفح الحملات</Link>} />
        </div>
      </>
    );
  }
  const person = param ? booking.pilgrims.find((p) => p.id === param) : booking.pilgrims[0];
  if (!person) return <Missing text="هذا المسافر ليس ضمن حجزك." to={href('docs')} go={() => go('docs')} label="العودة إلى الوثائق" />;

  const have = (pid: string) => DOCS.filter((d) => ready.includes(`${pid}:${d.id}`)).length;
  const all = booking.pilgrims.reduce((a, p) => a + have(p.id), 0);
  const total = booking.pilgrims.length * DOCS.length;
  const toggle = (key: string) => {
    const on = ready.includes(key);
    setReady((v) => (on ? v.filter((i) => i !== key) : [...v, key]));
    if (!on && all + 1 === total) show('اكتملت وثائق جميع المسافرين');
  };

  return (
    <>
      <Head title="وثائقي" sub={all === total ? 'كل شيء جاهز للسفر' : `بقي ${arCount(total - all, 'مستند واحد', 'مستندان', 'مستندات', 'مستنداً')}`} />
      <div className={x.body}>
        <Bar value={(all / total) * 100} />
        <nav className={x.people} aria-label="المسافرون">
          {booking.pilgrims.map((p) => (
            <Link key={p.id} to={href('docs', p.id)} go={() => go('docs', p.id)} current={p.id === person.id}>
              <span>{p.name.split(' ')[0]}</span>
              <small className={s.num}>{have(p.id)}/{DOCS.length}</small>
            </Link>
          ))}
        </nav>
        <section className={x.card}>
          <h2>وثائق {person.name}</h2>
          <ul className={x.plain}>
            {DOCS.map((d) => {
              const key = `${person.id}:${d.id}`;
              const on = ready.includes(key);
              return (
                <li key={d.id}>
                  <label className={x.doc}>
                    <input type="checkbox" checked={on} onChange={() => toggle(key)} />
                    <span>
                      <strong>{d.label}</strong>
                      <small>{d.hint}</small>
                    </span>
                    <Tag t={on ? 'ok' : 'warn'}>{on ? 'جاهز' : 'ناقص'}</Tag>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { packages: 'الحملات', book: 'حجزي', rituals: 'المناسك', schedule: 'الجدول', docs: 'وثائقي' };

export default function Manasik() {
  const { page, param, go, href } = useRoute<Page>('manasik', PAGES, 'packages');
  useTitle(`${TITLES[page]} — مناسك`);
  const [toast, show] = useToast();
  const [booking, setBooking] = usePersisted<Booking | null>('manasik:booking', null);
  const [draft, setDraft] = usePersisted<Draft | null>('manasik:draft', null);
  const [compare, setCompare] = useState<string[] | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const target = page === 'book' && param ? byId.get(param) : undefined;
  // memoised so the unsaved first pilgrim keeps one id (and its errors) across re-renders
  const blank = useMemo(() => (target ? freshDraft(target.id) : null), [target]);
  const activeDraft = target && draft?.pkg === target.id ? draft : blank;

  const confirmBooking = (d: Draft) => {
    const p = byId.get(d.pkg)!;
    setBooking({ no: `MN-${uid().slice(0, 5).toUpperCase()}`, pkg: d.pkg, pilgrims: d.pilgrims, room: d.room, phone: d.phone, total: priceOf(p, d.pilgrims.length, d.room).total, date: todayIso() });
    setDraft(null);
    show('تم تأكيد الحجز');
    go('book');
  };
  const cancel = () => {
    setBooking(null);
    setCancelling(false);
    show('أُلغي الحجز');
  };

  const renderBook = () => {
    if (param && !target) return <Missing text="لا توجد حملة بهذا الرمز." to={href('packages')} go={() => go('packages')} label="تصفح الحملات" />;
    if (target && activeDraft) {
      return (
        <>
          <Head title={`حجز ${target.name}`} sub={target.operator} />
          {booking ? (
            <div className={x.body}>
              <Empty icon="calendar" title="لديك حجز قائم" hint="ألغ الحجز الحالي قبل حجز حملة أخرى." action={<Link to={href('book')} go={() => go('book')} className={s.btnPrimary}>اعرض حجزي</Link>} />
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
          <BookingCard booking={booking} go={go} href={href} onCancel={() => setCancelling(true)} />
        ) : (
          <div className={x.body}>
            <Empty
              icon="users"
              title={pending ? `لديك طلب لم يكتمل: ${pending.name}` : 'لا يوجد حجز بعد'}
              hint={pending ? 'بياناتك محفوظة، أكمل من حيث توقفت.' : 'اختر حملة وأدخل بيانات المسافرين.'}
              action={
                pending ? (
                  <Link to={href('book', pending.id)} go={() => go('book', pending.id)} className={s.btnPrimary}>أكمل الحجز</Link>
                ) : (
                  <Link to={href('packages')} go={() => go('packages')} className={s.btnPrimary}>تصفح الحملات</Link>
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
        <TabBar
          current={page}
          href={(id) => href(id)}
          go={(id) => go(id)}
          items={[
            { id: 'packages', label: TITLES.packages, icon: 'grid' },
            { id: 'book', label: TITLES.book, icon: 'users' },
            { id: 'rituals', label: TITLES.rituals, icon: 'compass' },
            { id: 'schedule', label: TITLES.schedule, icon: 'calendar' },
            { id: 'docs', label: TITLES.docs, icon: 'doc' },
          ]}
        />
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
              <p>سيحذف الحجز وجدوله وقائمة وثائقه من هذا النموذج.</p>
              <div className={s.row}>
                <button type="button" className={s.btnDanger} onClick={cancel}>ألغ الحجز</button>
                <button type="button" className={s.btn} onClick={() => setCancelling(false)}>احتفظ به</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'packages' && <Packages go={go} href={href} show={setCompare} />}
      {page === 'book' && renderBook()}
      {page === 'rituals' && <Rituals param={param} go={go} href={href} show={show} />}
      {page === 'schedule' && <Schedule booking={booking} go={go} href={href} show={show} />}
      {page === 'docs' && <Documents booking={booking} param={param} go={go} href={href} show={show} />}
    </PhoneStage>
  );
}
