import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/800.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './alif.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast, type Tone } from '../ui';

const PAGES = ['home', 'pet', 'care', 'book', 'card'] as const;
type Page = (typeof PAGES)[number];

/* ───────── model ───────── */
type Species = 'cat' | 'dog' | 'bird';
type Kind = 'vet' | 'groom';

interface Weight {
  date: string;
  kg: number;
}
interface Pet {
  id: string;
  name: string;
  species: Species;
  breed: string;
  sex: 'ذكر' | 'أنثى';
  birth: string;
  coat: number;
  chip: string; // 15-digit microchip, ring number for birds, or empty
  city: string;
  note: string;
  weights: Weight[];
}
interface Vaccine {
  id: string;
  petId: string;
  name: string;
  every: number;
  last: string;
  checkup?: boolean; // recurring care item that is booked as a check, not a vaccination
}
interface Owner {
  name: string;
  phone: string;
}
interface Visit {
  id: string;
  petId: string;
  service: string;
  vaccineId?: string;
  place: string;
  date: string;
  time: number;
  price: number;
  note: string;
  done: boolean;
  prevLast?: string;
}
interface Feed {
  id: string;
  petId: string;
  time: number;
  food: string;
  on: boolean;
}

const SPECIES: Record<Species, { label: string; breeds: string[] }> = {
  cat: { label: 'قط', breeds: ['شيرازي', 'سيامي', 'بلدي', 'مين كون'] },
  dog: { label: 'كلب', breeds: ['سلوقي', 'جولدن', 'بودل', 'هجين', 'هجين سلوقي مع جيرمن شيبرد'] },
  bird: { label: 'طائر', breeds: ['كوكتيل', 'بادجي', 'كناري', 'ببغاء رمادي'] },
};

/* body, patch, detail */
const COATS: Record<Species, [string, string, string][]> = {
  cat: [['#f59a3c', '#fde3bd', '#c2630f'], ['#8d8a99', '#e8e6ee', '#5d5a69'], ['#4a3b38', '#f1e4d6', '#2b201e'], ['#d9bd8f', '#f3e7d0', '#a8804c']],
  dog: [['#d99a52', '#f8e3c4', '#8a5424'], ['#6b4a35', '#e6cdb0', '#3f2a1d'], ['#d6c3a0', '#f3ead9', '#8a6a3c'], ['#4b4a52', '#d8d4cf', '#2d2c33']],
  bird: [['#f4c531', '#fff0a8', '#d9621c'], ['#3fae8f', '#d5f3e4', '#1f6e5a'], ['#5b9bd8', '#e3f1ff', '#2f5f99'], ['#a9a6ad', '#f0eef2', '#c4432f']],
};
const COAT_NAMES: Record<Species, string[]> = {
  cat: ['برتقالي', 'رمادي', 'بني داكن', 'كريمي'],
  dog: ['ذهبي', 'بني', 'فاتح', 'رمادي'],
  bird: ['أصفر', 'أخضر', 'أزرق', 'رمادي'],
};

interface Service {
  id: string;
  kind: Kind;
  label: string;
  price: number;
  minutes: number;
}
const SERVICES: Service[] = [
  { id: 'check', kind: 'vet', label: 'كشف عام', price: 138, minutes: 30 },
  { id: 'vaccine', kind: 'vet', label: 'جلسة تطعيم', price: 172.5, minutes: 20 },
  { id: 'teeth', kind: 'vet', label: 'فحص أسنان', price: 207, minutes: 45 },
  { id: 'bath', kind: 'groom', label: 'استحمام وتجفيف', price: 103.5, minutes: 45 },
  { id: 'trim', kind: 'groom', label: 'قص وتهذيب', price: 149.5, minutes: 60 },
  { id: 'nails', kind: 'groom', label: 'قص أظافر', price: 46, minutes: 15 },
];
const PLACES: Record<Kind, { name: string; area: string }[]> = {
  vet: [
    { name: 'عيادة د. سامي الحربي البيطرية', area: 'حي الياسمين، الرياض' },
    { name: 'مستوصف النرجس البيطري', area: 'حي النرجس، الرياض' },
  ],
  groom: [
    { name: 'مغسلة العقيق للحيوانات', area: 'حي العقيق، الرياض' },
    { name: 'محل طيور الملقا', area: 'حي الملقا، الرياض' },
  ],
};
const SLOTS = [600, 660, 750, 960, 1020, 1080, 1140, 1200];
const VAT = 0.15;

/* ───────── seed ───────── */
const ago = (n: number) => addDays(todayIso(), -n);
const later = (n: number) => addDays(todayIso(), n);
const WEIGH_DAYS = [163, 131, 118, 74, 39, 6];
const series = (values: number[]): Weight[] => values.map((kg, i) => ({ date: ago(WEIGH_DAYS[i]), kg }));
const SAMPLE_OWNER: Owner = { name: 'نورة العتيبي', phone: '0551234876' };

function seedPets(): Pet[] {
  const home = { city: 'الرياض' };
  return [
    { id: 'mishmish', name: 'مشمش', species: 'cat', breed: 'شيرازي', sex: 'ذكر', birth: ago(1180), coat: 0, chip: '', note: 'حساسية من الدجاج. يعض وقت قص الأظافر', weights: series([4.1, 4.3, 4.4, 4.6, 4.5, 4.8]), ...home },
    { id: 'rex', name: 'رعد', species: 'dog', breed: 'سلوقي', sex: 'ذكر', birth: ago(760), coat: 2, chip: '682000412378856', note: 'آخر جرعة ديدان: نصف حبة زيادة حسب الوزن', weights: series([19.4, 20.1, 20.8, 21.2, 21.6, 22]), ...home },
    { id: 'zaqzouq', name: 'لولو', species: 'bird', breed: 'كوكتيل', sex: 'أنثى', birth: ago(420), coat: 0, chip: 'SA-23-0417', note: '', weights: series([0.09, 0.091, 0.092, 0.094, 0.093, 0.095]), ...home },
  ];
}
const seedVaccines = (): Vaccine[] => [
  { id: 'v1', petId: 'mishmish', name: 'اللقاح الثلاثي للقطط', every: 365, last: ago(378) },
  { id: 'v2', petId: 'mishmish', name: 'لقاح السعار', every: 365, last: ago(200) },
  { id: 'v3', petId: 'rex', name: 'اللقاح الرباعي للكلاب', every: 365, last: ago(346) },
  { id: 'v4', petId: 'rex', name: 'دواء الديدان', every: 90, last: ago(40), checkup: true },
  { id: 'v5', petId: 'zaqzouq', name: 'كشف دوري', every: 180, last: ago(165), checkup: true },
];
const seedVisits = (): Visit[] => [
  { id: 'b1', petId: 'rex', service: 'bath', place: 'مغسلة العقيق للحيوانات', date: later(3), time: 1020, price: 103.5, note: '', done: false },
  { id: 'b0', petId: 'rex', service: 'check', place: 'عيادة د. سامي الحربي البيطرية', date: ago(40), time: 660, price: 138, note: '', done: true },
];
const seedFeeds = (): Feed[] => [
  { id: 'f1', petId: 'mishmish', time: 420, food: 'طعام جاف، ربع كوب', on: true },
  { id: 'f2', petId: 'mishmish', time: 1140, food: 'طعام رطب، نصف علبة', on: true },
  { id: 'f3', petId: 'rex', time: 450, food: 'طعام جاف، كوبان', on: true },
  { id: 'f4', petId: 'zaqzouq', time: 480, food: 'بذور وخضار مقطعة', on: true },
  { id: 'f5', petId: 'rex', time: 1200, food: 'وجبة المساء، كوب ونصف', on: false },
];

/* ───────── helpers ───────── */
const dueOf = (v: Vaccine) => addDays(v.last, v.every);
function dueState(v: Vaccine): { tone: Tone; label: string; days: number } {
  const days = daysBetween(todayIso(), dueOf(v));
  if (days < 0) return { tone: 'bad', label: `متأخر ${arCount(-days, 'يوماً', 'يومين', 'أيام', 'يوماً')}`, days };
  if (days <= 30) return { tone: 'warn', label: days === 0 ? 'موعده اليوم' : `بعد ${arCount(days, 'يوم', 'يومين', 'أيام', 'يوماً')}`, days };
  return { tone: 'ok', label: 'ساري', days };
}
function ageOf(birth: string) {
  const months = Math.max(0, Math.floor(daysBetween(birth, todayIso()) / 30.44));
  if (months < 12) return months === 0 ? 'أقل من شهر' : arCount(months, 'شهر', 'شهران', 'أشهر', 'شهراً');
  return arCount(Math.floor(months / 12), 'سنة', 'سنتان', 'سنوات', 'سنة');
}
const kgLabel = (kg: number) => (kg < 1 ? `${fmt(kg * 1000)} جم` : `${fmt(kg, 1)} كجم`);
const lastWeight = (p: Pet) => p.weights[p.weights.length - 1].kg;
const serviceOf = (id: string) => SERVICES.find((v) => v.id === id) ?? SERVICES[0];
const money = (n: number) => sar(n, n % 1 ? 2 : 0);
const vatIn = (price: number) => price - price / (1 + VAT);
const chipTitle = (species: Species) => (species === 'bird' ? 'رقم الحلقة' : 'رقم الشريحة');
function chipText(p: Pet) {
  if (!p.chip) return p.species === 'bird' ? 'بدون حلقة' : 'بدون شريحة';
  return p.species === 'bird' ? p.chip : p.chip.replace(/^(\d{3})(\d{3})(\d{5})(\d{4})$/, '$1 $2 $3 $4');
}
const longDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

/* ───────── illustrations ───────── */
function PetArt({ species, coat, label }: { species: Species; coat: number; label?: string }) {
  const [body, patch, deep] = COATS[species][coat] ?? COATS[species][0];
  return (
    <svg viewBox="0 0 120 120" className={x.art} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {species === 'cat' && (
        <>
          <path d="M22 120 V18 L48 36 Q60 32 72 36 L98 18 V120 Z" fill={body} />
          <path d="M60 68 C76 68 86 86 86 120 H34 C34 86 44 68 60 68 Z" fill={patch} />
        </>
      )}
      {species === 'dog' && (
        <>
          <path d="M32 120 V52 C32 30 44 22 60 22 C76 22 88 30 88 52 V120 Z" fill={body} />
          <path d="M34 32 C14 34 10 66 16 88 L32 82 Z M86 32 C106 34 110 66 104 88 L88 82 Z" fill={deep} />
          <path d="M60 58 C74 58 80 80 80 120 H40 C40 80 46 58 60 58 Z" fill={patch} />
        </>
      )}
      {species === 'bird' && (
        <>
          <path d="M28 120 C28 92 34 80 34 62 C34 42 46 30 62 30 C56 18 64 8 80 10 C72 18 76 24 78 34 C86 40 90 50 90 62 C90 84 96 100 96 120 Z" fill={body} />
          <path d="M48 70 C66 70 74 92 74 120 H44 C38 96 40 78 48 70 Z" fill={patch} />
          <path d="M34 56 L14 68 L34 76 Z" fill={deep} />
        </>
      )}
    </svg>
  );
}

function Portrait({ pet, size }: { pet: Pet; size: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`${x.portrait} ${size === 'sm' ? x.portraitSm : size === 'md' ? x.portraitMd : x.portraitLg}`}>
      <PetArt species={pet.species} coat={pet.coat} />
    </span>
  );
}

/* ───────── shared bits ───────── */
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function Head({ title, sub, back, nav }: { title: string; sub?: string; back?: Page; nav: Nav }) {
  return (
    <header className={x.head}>
      {back && (
        <Link to={nav.href(back)} go={() => nav.go(back)} className={x.back}>
          <Icon name="arrowR" />
          <span className={x.srOnly}>رجوع</span>
        </Link>
      )}
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
    </header>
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

function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`${x.status} ${x[tone]}`}>{children}</span>;
}

function Missing({ nav }: { nav: Nav }) {
  return (
    <div className={x.page}>
      <Head title="غير موجود" back="home" nav={nav} />
      <Blank
        title="لم نجد هذا الحيوان"
        hint="تغيّر الرابط أو حُذف الملف."
        action={
          <Link to={nav.href('home')} go={() => nav.go('home')} className={x.btnPrimary}>
            العودة إلى حيواناتي
          </Link>
        }
      />
    </div>
  );
}

function PetPicker({ pets, value, onChange, label }: { pets: Pet[]; value: string; onChange: (id: string) => void; label: string }) {
  return (
    <div className={x.picker} role="group" aria-label={label}>
      {pets.map((p) => (
        <button key={p.id} type="button" className={x.pick} aria-pressed={value === p.id} onClick={() => onChange(p.id)}>
          <Portrait pet={p} size="sm" />
          <span>{p.name}</span>
          {value === p.id && <Icon name="check" size={14} />}
        </button>
      ))}
    </div>
  );
}

function VisitRow({ visit, pet, onDone, onCancel, onUndo }: { visit: Visit; pet: Pet; onDone: () => void; onCancel: () => void; onUndo: () => void }) {
  const early = visit.date > todayIso();
  return (
    <li className={x.visit}>
      <div className={x.visitTop}>
        <div className={x.grow}>
          <h3>
            {serviceOf(visit.service).label} لـ{pet.name}
          </h3>
          <p className={x.when}>
            {gDate(visit.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(visit.time)}
          </p>
          <p>{visit.place}</p>
        </div>
        <p className={x.price}>{money(visit.price)}</p>
      </div>
      <div className={x.visitActions}>
        {visit.done ? (
          <button type="button" className={x.btn} onClick={onUndo}>
            تراجع
          </button>
        ) : (
          <>
            <button type="button" className={x.btn} disabled={early} onClick={onDone}>
              <Icon name="check" size={16} /> تمت الزيارة
            </button>
            <button type="button" className={x.btn} onClick={onCancel}>
              إلغاء الموعد
            </button>
          </>
        )}
      </div>
      {!visit.done && early && <p className={x.hint}>تُسجّل الزيارة يوم الموعد أو بعده</p>}
    </li>
  );
}

/* ───────── weight ───────── */
function WeightChart({ weights, name }: { weights: Weight[]; name: string }) {
  const data = weights.slice(-8);
  const values = data.map((w) => w.kg);
  const min = Math.min(...values) * 0.95;
  const max = Math.max(...values) * 1.03;
  const px = (i: number) => (data.length === 1 ? 160 : 20 + (i * 280) / (data.length - 1));
  const py = (v: number) => 118 - ((v - min) / (max - min || 1)) * 92;
  const line = data.map((w, i) => `${i ? 'L' : 'M'}${px(i)} ${py(w.kg)}`).join(' ');
  const last = data[data.length - 1];
  return (
    <div className={x.chart}>
      <svg viewBox="0 0 320 140" role="img" aria-label={`وزن ${name} عبر الوقت، آخر قياس ${kgLabel(last.kg)}`}>
        {[26, 72, 118].map((y) => (
          <line key={y} x1="12" x2="308" y1={y} y2={y} className={x.gridLine} />
        ))}
        <path d={line} className={x.line} />
        {data.map((w, i) => (
          <circle key={w.date + i} cx={px(i)} cy={py(w.kg)} r={i === data.length - 1 ? 4 : 3} className={x.dot} />
        ))}
      </svg>
      <div className={x.axis}>
        <span>{gDate(data[0].date, { day: 'numeric', month: 'short' })}</span>
        <span>{gDate(last.date, { day: 'numeric', month: 'short' })}</span>
      </div>
    </div>
  );
}

function WeightSheet({ pet, onClose, onSave }: { pet: Pet; onClose: () => void; onSave: (kg: number) => void }) {
  const unitGram = pet.species === 'bird';
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(text);
    const kg = unitGram ? n / 1000 : n;
    const max = unitGram ? 2 : 90;
    if (!text.trim() || !Number.isFinite(n) || n <= 0 || kg > max) {
      setError(unitGram ? 'اكتب وزناً بين 1 و2000 جرام' : 'اكتب وزناً بين 0.1 و90 كيلوجراماً');
      return;
    }
    onSave(kg);
  };
  return (
    <Sheet title={`وزن ${pet.name} اليوم`} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>الوزن بوحدة {unitGram ? 'الجرام' : 'الكيلوجرام'}</span>
          <input className={x.input} inputMode="decimal" dir="ltr" value={text} aria-invalid={!!error} onChange={(e) => setText(e.target.value)} />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={x.btnPrimary}>حفظ</button>
      </form>
    </Sheet>
  );
}

/* ───────── add pet ───────── */
function PetSheet({ pet, onClose, onSave }: { pet?: Pet; onClose: () => void; onSave: (p: Pet) => void }) {
  const [name, setName] = useState(pet?.name ?? '');
  const [species, setSpecies] = useState<Species>(pet?.species ?? 'cat');
  const [coat, setCoat] = useState(pet?.coat ?? 0);
  const [breed, setBreed] = useState(pet?.breed ?? SPECIES.cat.breeds[0]);
  const [sex, setSex] = useState<Pet['sex']>(pet?.sex ?? 'ذكر');
  const [birth, setBirth] = useState(pet?.birth ?? '');
  const [weight, setWeight] = useState('');
  const [chip, setChip] = useState(pet?.chip ?? '');
  const [note, setNote] = useState(pet?.note ?? '');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const kg = species === 'bird' ? Number(weight) / 1000 : Number(weight);
  const chipValue = species === 'bird' ? chip.trim() : chip.replace(/\s/g, '');
  const errors = {
    chip: species !== 'bird' && chipValue && !/^\d{15}$/.test(chipValue) ? 'اكتب رقم الشريحة من 15 خانة أو اتركه فارغاً' : '',
    name: name.trim().length < 2 ? 'اكتب اسماً من حرفين على الأقل' : '',
    birth: !birth || birth > todayIso() ? 'اختر تاريخ ميلاد لا يتجاوز اليوم' : '',
    weight: !pet && !(kg > 0 && kg <= (species === 'bird' ? 2 : 90)) ? (species === 'bird' ? 'اكتب وزناً بين 1 و2000 جرام' : 'اكتب وزناً بين 0.1 و90 كجم') : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.birth || errors.weight || errors.chip) return;
    run(() =>
      onSave({
        id: pet?.id ?? uid(),
        name: name.trim(),
        species,
        breed,
        sex,
        birth,
        coat,
        chip: chipValue,
        city: pet?.city ?? 'الرياض',
        note: note.trim(),
        weights: pet?.weights ?? [{ date: todayIso(), kg }],
      }),
    );
  };
  return (
    <Sheet title={pet ? `تعديل ${pet.name}` : 'إضافة حيوان'} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <div className={x.preview}>
          <PetArt species={species} coat={coat} label={`${SPECIES[species].label} بلون ${COAT_NAMES[species][coat]}`} />
        </div>
        <div className={x.chips} role="group" aria-label="النوع">
          {(Object.keys(SPECIES) as Species[]).map((k) => (
            <button key={k} type="button" aria-pressed={species === k} onClick={() => { if (k === species) return; setSpecies(k); setBreed(SPECIES[k].breeds[0]); setCoat(0); }}>
              {species === k && <Icon name="check" size={14} />} {SPECIES[k].label}
            </button>
          ))}
        </div>
        <div className={x.chips} role="group" aria-label="اللون">
          {COAT_NAMES[species].map((c, i) => (
            <button key={c} type="button" aria-pressed={coat === i} onClick={() => setCoat(i)}>
              <i className={x.swatch} style={{ background: COATS[species][i][0] }} />
              {c}
              {coat === i && <Icon name="check" size={14} />}
            </button>
          ))}
        </div>
        <label className={x.field}>
          <span>الاسم</span>
          <input className={x.input} value={name} maxLength={20} aria-invalid={tried && !!errors.name} onChange={(e) => setName(e.target.value)} />
          {tried && errors.name && <small className={x.error} role="alert">{errors.name}</small>}
        </label>
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>السلالة</span>
            <select className={x.input} value={breed} onChange={(e) => setBreed(e.target.value)}>
              {SPECIES[species].breeds.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label className={x.field}>
            <span>الجنس</span>
            <select className={x.input} value={sex} onChange={(e) => setSex(e.target.value === 'أنثى' ? 'أنثى' : 'ذكر')}>
              <option>ذكر</option>
              <option>أنثى</option>
            </select>
          </label>
          <label className={x.field}>
            <span>تاريخ الميلاد</span>
            <input className={x.input} type="date" max={todayIso()} value={birth} aria-invalid={tried && !!errors.birth} onChange={(e) => setBirth(e.target.value)} />
            {tried && errors.birth && <small className={x.error} role="alert">{errors.birth}</small>}
          </label>
          {!pet && <label className={x.field}>
            <span>الوزن ({species === 'bird' ? 'جرام' : 'كجم'})</span>
            <input className={x.input} inputMode="decimal" dir="ltr" value={weight} aria-invalid={tried && !!errors.weight} onChange={(e) => setWeight(e.target.value)} />
            {tried && errors.weight && <small className={x.error} role="alert">{errors.weight}</small>}
          </label>}
        </div>
        <label className={x.field}>
          <span>{chipTitle(species)} (اختياري)</span>
          <input className={x.input} dir="ltr" inputMode={species === 'bird' ? 'text' : 'numeric'} maxLength={20} value={chip} aria-invalid={tried && !!errors.chip} onChange={(e) => setChip(e.target.value)} />
          {tried && errors.chip && <small className={x.error} role="alert">{errors.chip}</small>}
        </label>
        <label className={x.field}>
          <span>ملاحظات (اختياري)</span>
          <textarea className={x.input} rows={2} maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ'}</button>
      </form>
    </Sheet>
  );
}

/* ───────── owner and records ───────── */
function OwnerSheet({ owner, onClose, onSave }: { owner: Owner; onClose: () => void; onSave: (o: Owner) => void }) {
  const [name, setName] = useState(owner.name);
  const [phone, setPhone] = useState(owner.phone);
  const [tried, setTried] = useState(false);
  const nameError = name.trim().length < 2 ? 'اكتب اسماً من حرفين على الأقل' : '';
  const phoneError = /^05\d{8}$/.test(phone.trim()) ? '' : 'اكتب رقم جوال من 10 أرقام يبدأ بـ05';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!nameError && !phoneError) onSave({ name: name.trim(), phone: phone.trim() });
  };
  return (
    <Sheet title="بيانات المالك" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>الاسم</span>
          <input className={x.input} autoComplete="name" maxLength={40} value={name} aria-invalid={tried && !!nameError} onChange={(e) => setName(e.target.value)} />
          {tried && nameError && <small className={x.error} role="alert">{nameError}</small>}
        </label>
        <label className={x.field}>
          <span>الجوال</span>
          <input className={x.input} type="tel" inputMode="numeric" dir="ltr" maxLength={10} value={phone} aria-invalid={tried && !!phoneError} onChange={(e) => setPhone(e.target.value)} />
          {tried && phoneError && <small className={x.error} role="alert">{phoneError}</small>}
        </label>
        <button type="submit" className={x.btnPrimary}>حفظ</button>
      </form>
    </Sheet>
  );
}

function VaccineSheet({ pet, onClose, onSave }: { pet: Pet; onClose: () => void; onSave: (v: Vaccine) => void }) {
  const [name, setName] = useState('');
  const [every, setEvery] = useState('365');
  const [last, setLast] = useState(todayIso());
  const [tried, setTried] = useState(false);
  const days = Number(every);
  const nameError = name.trim().length < 2 ? 'اكتب اسم التطعيم' : '';
  const everyError = Number.isInteger(days) && days >= 1 && days <= 1825 ? '' : 'اكتب الفاصل بالأيام من 1 إلى 1825';
  const lastError = last && last <= todayIso() ? '' : 'اختر تاريخاً لا يتجاوز اليوم';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!nameError && !everyError && !lastError) onSave({ id: uid(), petId: pet.id, name: name.trim(), every: days, last });
  };
  return (
    <Sheet title={`تطعيم لـ${pet.name}`} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>اسم التطعيم</span>
          <input className={x.input} maxLength={40} value={name} aria-invalid={tried && !!nameError} onChange={(e) => setName(e.target.value)} />
          {tried && nameError && <small className={x.error} role="alert">{nameError}</small>}
        </label>
        <label className={x.field}>
          <span>يتكرر كل (يوم)</span>
          <input className={x.input} inputMode="numeric" dir="ltr" value={every} aria-invalid={tried && !!everyError} onChange={(e) => setEvery(e.target.value)} />
          {tried && everyError && <small className={x.error} role="alert">{everyError}</small>}
        </label>
        <label className={x.field}>
          <span>تاريخ آخر جرعة</span>
          <input className={x.input} type="date" max={todayIso()} value={last} aria-invalid={tried && !!lastError} onChange={(e) => setLast(e.target.value)} />
          {tried && lastError && <small className={x.error} role="alert">{lastError}</small>}
        </label>
        <button type="submit" className={x.btnPrimary}>حفظ</button>
      </form>
    </Sheet>
  );
}

function DoseSheet({ vaccine, onClose, onSave }: { vaccine: Vaccine; onClose: () => void; onSave: (date: string) => void }) {
  const [date, setDate] = useState(todayIso());
  const bad = !date || date > todayIso();
  return (
    <Sheet title={vaccine.name} onClose={onClose}>
      <form className={x.stack} onSubmit={(e) => { e.preventDefault(); if (!bad) onSave(date); }} noValidate>
        <label className={x.field}>
          <span>تاريخ الجرعة</span>
          <input className={x.input} type="date" max={todayIso()} value={date} aria-invalid={bad} onChange={(e) => setDate(e.target.value)} />
          {bad && <small className={x.error} role="alert">اختر تاريخاً لا يتجاوز اليوم</small>}
        </label>
        <button type="submit" className={x.btnPrimary}>حفظ</button>
      </form>
    </Sheet>
  );
}

/* ───────── booking ───────── */
function Booking({ pets, vaccines, visits, preset, nav, onBook }: { pets: Pet[]; vaccines: Vaccine[]; visits: Visit[]; preset: string; nav: Nav; onBook: (v: Visit) => void }) {
  const presetVaccine = vaccines.find((v) => v.id === preset);
  const [petId, setPetId] = useState(presetVaccine?.petId ?? pets.find((p) => p.id === preset)?.id ?? pets[0]?.id ?? '');
  const [kind, setKind] = useState<Kind>('vet');
  const [service, setService] = useState(presetVaccine && !presetVaccine.checkup ? 'vaccine' : 'check');
  const [vaccineId, setVaccineId] = useState(presetVaccine?.id ?? '');
  const [place, setPlace] = useState(PLACES.vet[0].name);
  const [date, setDate] = useState(later(1));
  const [time, setTime] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [booked, setBooked] = useState<Visit | null>(null);
  const [pending, run] = usePending();

  const pet = pets.find((p) => p.id === petId) ?? pets[0];
  const svc = serviceOf(service);
  const petVaccines = vaccines.filter((v) => v.petId === pet?.id && !v.checkup);
  const vaccine = service === 'vaccine' ? petVaccines.find((v) => v.id === vaccineId) : undefined;
  // A recurring check opened from its record stays linked when booked as a general check.
  const checkupId = service === 'check' && presetVaccine?.checkup && presetVaccine.petId === pet?.id ? presetVaccine.id : undefined;
  // Only the owner's own appointments are known, so only those block a slot.
  const taken = (slot: number) => visits.some((v) => !v.done && v.date === date && v.time === slot);
  const slot = time !== null && !taken(time) ? time : null;
  const vaccineError = service === 'vaccine' && !vaccine;

  const pickKind = (k: Kind) => {
    setKind(k);
    setService(k === 'vet' ? 'check' : 'bath');
    setPlace(PLACES[k][0].name);
    setTime(null);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (slot === null || vaccineError) return;
    const visit: Visit = { id: uid(), petId: pet.id, service, vaccineId: vaccine?.id ?? checkupId, place, date, time: slot, price: svc.price, note: note.trim(), done: false };
    run(() => {
      onBook(visit);
      setBooked(visit);
    }, 900);
  };

  if (!pet) {
    return (
      <div className={x.page}>
        <Head title="حجز موعد" nav={nav} />
        <Blank title="لا حيوانات بعد" hint="أضف حيواناً قبل حجز الموعد." action={<Link to={nav.href('home')} go={() => nav.go('home')} className={x.btnPrimary}>إضافة حيوان</Link>} />
      </div>
    );
  }

  if (booked) {
    return (
      <div className={x.page}>
        <Head title="حُفظ الموعد" nav={nav} />
        <div className={x.ticket} role="status">
          <h2>{serviceOf(booked.service).label} لـ{pet.name}</h2>
          <dl className={x.receipt}>
            <div><dt>المكان</dt><dd>{booked.place}</dd></div>
            <div><dt>اليوم</dt><dd>{gDate(booked.date, { weekday: 'long', day: 'numeric', month: 'long' })}</dd></div>
            <div><dt>الوقت</dt><dd className={x.num}>{timeLabel(booked.time)}</dd></div>
            <div><dt>المبلغ عند الزيارة</dt><dd className={x.num}>{money(booked.price)}</dd></div>
          </dl>
          <p className={x.hint}>الموعد محفوظ على جهازك ولم يُرسل إلى المكان. أكّده باتصال.</p>
        </div>
        <Link to={nav.href('home')} go={() => nav.go('home')} className={x.btnPrimary}>المواعيد القادمة</Link>
        <button type="button" className={x.btn} onClick={() => { setBooked(null); setTime(null); setNote(''); setTried(false); }}>موعد آخر</button>
      </div>
    );
  }

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <Head title="حجز موعد" nav={nav} />
      <PetPicker pets={pets} value={pet.id} label="لمن الموعد" onChange={(id) => { setPetId(id); setVaccineId(''); }} />
      <div className={x.seg} role="group" aria-label="نوع الخدمة">
        <button type="button" aria-pressed={kind === 'vet'} onClick={() => pickKind('vet')}>طبيب بيطري</button>
        <button type="button" aria-pressed={kind === 'groom'} onClick={() => pickKind('groom')}>عناية</button>
      </div>

      <fieldset className={x.fieldset}>
        <legend>الخدمة</legend>
        {SERVICES.filter((v) => v.kind === kind).map((v) => (
          <label key={v.id} className={x.option}>
            <input type="radio" name="service" checked={service === v.id} onChange={() => setService(v.id)} />
            <span className={x.grow}>
              {v.label}
              <small>{v.minutes} دقيقة</small>
            </span>
            <strong className={x.num}>{money(v.price)}</strong>
          </label>
        ))}
      </fieldset>

      {service === 'vaccine' && (
        <label className={x.field}>
          <span>أي تطعيم؟</span>
          <select className={x.input} value={vaccine?.id ?? ''} aria-invalid={tried && vaccineError} onChange={(e) => setVaccineId(e.target.value)}>
            <option value="">{petVaccines.length ? 'اختر التطعيم' : 'لا تطعيمات مسجلة'}</option>
            {petVaccines.map((v) => <option key={v.id} value={v.id}>{v.name} ({dueState(v).label})</option>)}
          </select>
          {tried && vaccineError && <small className={x.error} role="alert">{petVaccines.length ? 'اختر التطعيم المطلوب' : 'أضف تطعيماً من ملف الحيوان أولاً'}</small>}
        </label>
      )}

      <label className={x.field}>
        <span>المكان</span>
        <select className={x.input} value={place} onChange={(e) => setPlace(e.target.value)}>
          {PLACES[kind].map((p) => <option key={p.name} value={p.name}>{p.name}، {p.area}</option>)}
        </select>
      </label>

      <h2 className={x.groupLabel} id="alif-day">اليوم</h2>
      <div className={x.days} role="group" aria-labelledby="alif-day">
        {Array.from({ length: 10 }, (_, i) => later(i + 1)).map((d) => (
          <button key={d} type="button" aria-pressed={date === d} onClick={() => setDate(d)}>
            <small>{gDate(d, { weekday: 'short' })}</small>
            <b>{gDate(d, { day: 'numeric' })}</b>
            <small>{gDate(d, { month: 'short' })}</small>
          </button>
        ))}
      </div>

      <h2 className={x.groupLabel} id="alif-time">الوقت</h2>
      <div className={x.slots} role="group" aria-labelledby="alif-time">
        {SLOTS.map((t) => (
          <button key={t} type="button" disabled={taken(t)} aria-pressed={slot === t} onClick={() => setTime(t)}>
            {timeLabel(t)}
            {taken(t) && <small>لديك موعد</small>}
          </button>
        ))}
      </div>
      {tried && slot === null && <p className={x.error} role="alert">اختر وقتاً متاحاً</p>}

      <label className={x.field}>
        <span>ملاحظة (اختياري)</span>
        <textarea className={x.input} rows={2} maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      <dl className={x.receipt}>
        <div><dt>{svc.label}</dt><dd className={x.num}>{sar(svc.price - vatIn(svc.price), 2)}</dd></div>
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd className={x.num}>{sar(vatIn(svc.price), 2)}</dd></div>
        <div className={x.totalSum}><dt>الإجمالي شامل الضريبة</dt><dd className={x.num}>{money(svc.price)}</dd></div>
      </dl>
      <button type="submit" className={`${x.btnPrimary} ${x.cta}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ الموعد'}</button>
    </form>
  );
}

/* ───────── id card ───────── */
function IdCard({ pet, vaccines, owner, showPhone }: { pet: Pet; vaccines: Vaccine[]; owner: Owner; showPhone: boolean }) {
  const late = vaccines.filter((v) => dueState(v).days < 0).length;
  return (
    <article className={x.idCard} aria-label={`بطاقة تعريف ${pet.name}`}>
      <div className={x.idTop}>
        <h2>{pet.name}</h2>
        <span>أليف</span>
      </div>
      <div className={x.idArt}>
        <PetArt species={pet.species} coat={pet.coat} label={`رسم ${pet.name}`} />
      </div>
      <dl className={x.facts}>
        <div><dt>النوع</dt><dd>{SPECIES[pet.species].label}، {pet.breed}</dd></div>
        <div><dt>الجنس</dt><dd>{pet.sex}</dd></div>
        <div><dt>العمر</dt><dd>{ageOf(pet.birth)}</dd></div>
        <div><dt>الوزن</dt><dd>{kgLabel(lastWeight(pet))}</dd></div>
        <div><dt>التطعيمات</dt><dd>{!vaccines.length ? 'لم تُسجّل' : late ? `متأخرة: ${late}` : 'سارية'}</dd></div>
        <div><dt>المدينة</dt><dd>{pet.city}</dd></div>
        <div className={x.wide}><dt>{chipTitle(pet.species)}</dt><dd><bdi className={x.num}>{chipText(pet)}</bdi></dd></div>
      </dl>
      <p className={x.idOwner}>
        <span>{owner.name ? `إن وجدتني فاتصل بـ${owner.name}` : 'أضف بيانات المالك ليظهر رقم التواصل هنا'}</span>
        {showPhone && owner.phone && <b dir="ltr">{owner.phone}</b>}
      </p>
    </article>
  );
}

/* ───────── app ───────── */
type Confirm = { type: 'visit' | 'feed' | 'pet'; id: string; text: string } | null;

export default function Alif() {
  const { page, param, go, href } = useRoute('alif', PAGES, PAGES[0]);
  const nav: Nav = { href, go };
  const [pets, setPets] = usePersisted<Pet[]>('alif:pets-v2', seedPets);
  const [vaccines, setVaccines] = usePersisted<Vaccine[]>('alif:vaccines-v2', seedVaccines);
  const [visits, setVisits] = usePersisted<Visit[]>('alif:visits-v2', seedVisits);
  const [feeds, setFeeds] = usePersisted<Feed[]>('alif:feeds-v2', seedFeeds);
  const [fed, setFed] = usePersisted<Record<string, string>>('alif:fed-v2', {});
  const [owner, setOwner] = usePersisted<Owner>('alif:owner', SAMPLE_OWNER);
  const [toast, showToast] = useToast();
  const [sheet, setSheet] = useState<'pet' | 'edit' | 'weight' | 'feed' | 'vaccine' | 'owner' | null>(null);
  const [doseId, setDoseId] = useState('');
  const [undo, setUndo] = useState<{ id: string; prev: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [filter, setFilter] = useState<'due' | 'all'>('due');
  const [showPhone, setShowPhone] = useState(true);
  const [feedForm, setFeedForm] = useState({ petId: '', time: '08:00', food: '', error: '' });

  const titles: Record<Page, string> = { home: 'حيواناتي', pet: 'ملف الحيوان', care: 'العناية', book: 'حجز موعد', card: 'بطاقة التعريف' };
  useTitle(`${titles[page]} | أليف`);

  useStartBlank(() => {
    const seeded = new Set(seedPets().map((p) => p.id));
    setPets((l) => l.filter((p) => !seeded.has(p.id)));
    setVaccines((l) => l.filter((v) => !seeded.has(v.petId)));
    setVisits((l) => l.filter((v) => !seeded.has(v.petId)));
    setFeeds((l) => l.filter((f) => !seeded.has(f.petId)));
    setOwner((o) => (o.name === SAMPLE_OWNER.name && o.phone === SAMPLE_OWNER.phone ? { name: '', phone: '' } : o));
    setUndo(null);
    setConfirm(null);
    setDoseId('');
    setSheet(null);
  });

  const petOf = (id: string) => pets.find((p) => p.id === id);
  const upcoming = visits.filter((v) => !v.done).sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time);
  const overdue = vaccines.filter((v) => dueState(v).days < 0).length;
  const activeFeeds = feeds.filter((f) => f.on).sort((a, b) => a.time - b.time);
  const fedCount = activeFeeds.filter((f) => fed[f.id] === todayIso()).length;

  const markVaccine = (v: Vaccine, date: string) => {
    setVaccines((list) => list.map((i) => (i.id === v.id ? { ...i, last: date } : i)));
    setUndo({ id: v.id, prev: v.last });
    setDoseId('');
    showToast(`الجرعة القادمة ${longDate(addDays(date, v.every))}`);
  };
  const undoDose = () => {
    if (!undo) return;
    setVaccines((list) => list.map((i) => (i.id === undo.id ? { ...i, last: undo.prev } : i)));
    setUndo(null);
  };
  const completeVisit = (visit: Visit) => {
    const linked = vaccines.find((v) => v.id === visit.vaccineId);
    setVisits((list) => list.map((v) => (v.id === visit.id ? { ...v, done: true, prevLast: linked?.last } : v)));
    if (linked && visit.date > linked.last) setVaccines((list) => list.map((i) => (i.id === linked.id ? { ...i, last: visit.date } : i)));
    showToast('سُجّلت الزيارة');
  };
  const undoVisit = (visit: Visit) => {
    setVisits((list) => list.map((v) => (v.id === visit.id ? { ...v, done: false } : v)));
    const prev = visit.prevLast;
    if (prev) setVaccines((list) => list.map((i) => (i.id === visit.vaccineId && i.last === visit.date ? { ...i, last: prev } : i)));
  };
  const askCancel = (v: Visit) => setConfirm({ type: 'visit', id: v.id, text: `سيُلغى موعد ${serviceOf(v.service).label} يوم ${gDate(v.date)}.` });
  const doConfirm = () => {
    if (!confirm) return;
    if (confirm.type === 'visit') setVisits((list) => list.filter((v) => v.id !== confirm.id));
    else if (confirm.type === 'feed') setFeeds((list) => list.filter((f) => f.id !== confirm.id));
    else {
      setPets((list) => list.filter((p) => p.id !== confirm.id));
      setVaccines((list) => list.filter((v) => v.petId !== confirm.id));
      setVisits((list) => list.filter((v) => v.petId !== confirm.id));
      setFeeds((list) => list.filter((f) => f.petId !== confirm.id));
      go('home');
    }
    showToast(confirm.type === 'visit' ? 'أُلغي الموعد' : confirm.type === 'feed' ? 'حُذف التذكير' : 'حُذف الملف');
    setConfirm(null);
  };
  const addFeed = (e: FormEvent) => {
    e.preventDefault();
    const [h, m] = feedForm.time.split(':').map(Number);
    if (!pets.length) return;
    if (!feedForm.food.trim() || Number.isNaN(h) || Number.isNaN(m)) {
      setFeedForm((f) => ({ ...f, error: 'اكتب الوجبة واختر الوقت' }));
      return;
    }
    setFeeds((list) => [...list, { id: uid(), petId: petOf(feedForm.petId)?.id ?? pets[0].id, time: h * 60 + m, food: feedForm.food.trim(), on: true }]);
    setFeedForm({ petId: '', time: '08:00', food: '', error: '' });
    setSheet(null);
    showToast('أُضيف تذكير الوجبة');
  };

  const copyText = async (lines: string[], done: string) => {
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast(done);
    } catch {
      showToast('تعذّر النسخ. اسمح بالوصول إلى الحافظة ثم أعد المحاولة', 'err');
    }
  };
  const idLine = (pet: Pet) => (pet.chip ? `${chipTitle(pet.species)}: ${chipText(pet)}` : chipText(pet));
  const copyCard = (pet: Pet) =>
    copyText([`بطاقة أليف: ${pet.name}`, `${SPECIES[pet.species].label}، ${pet.breed}، ${pet.sex}`, `العمر: ${ageOf(pet.birth)}`, idLine(pet), ...(owner.name ? [showPhone ? `المالك: ${owner.name}، ${owner.phone}` : `المالك: ${owner.name}`] : [])], 'نُسخت البطاقة');
  const copyRecord = (pet: Pet) => {
    const last = pet.weights[pet.weights.length - 1];
    const mine = vaccines.filter((v) => v.petId === pet.id);
    return copyText(
      [
        `السجل الصحي: ${pet.name}`,
        `${SPECIES[pet.species].label}، ${pet.breed}، ${pet.sex}`,
        idLine(pet),
        `العمر: ${ageOf(pet.birth)}`,
        `الوزن: ${kgLabel(last.kg)} بتاريخ ${longDate(last.date)}`,
        '',
        'التطعيمات:',
        ...(mine.length ? mine.map((v) => `- ${v.name}: آخر جرعة ${longDate(v.last)}، القادمة ${longDate(dueOf(v))}`) : ['لا سجلات']),
        ...(pet.note ? ['', `ملاحظات: ${pet.note}`] : []),
      ],
      'نُسخ السجل الصحي',
    );
  };

  const feedRow = (f: Feed, manage: boolean) => {
    const pet = petOf(f.petId);
    if (!pet) return null;
    const done = fed[f.id] === todayIso();
    return (
      <li key={f.id} className={`${x.feed} ${done ? x.fed : ''}`}>
        <span className={x.feedTime}>{timeLabel(f.time)}</span>
        <div className={x.grow}>
          <strong>{pet.name}</strong>
          <small>{f.food}</small>
        </div>
        {f.on && (
          <button type="button" className={x.fedBtn} aria-pressed={done} aria-label={`وجبة ${pet.name} ${timeLabel(f.time)}`} onClick={() => setFed((m) => ({ ...m, [f.id]: done ? '' : todayIso() }))}>
            <Icon name={done ? 'check' : 'plus'} size={16} />
            {done ? (pet.sex === 'أنثى' ? 'أُطعمت' : 'أُطعم') : 'تم'}
          </button>
        )}
        {manage && (
          <>
            <button type="button" className={x.iconBtn} aria-label={`${f.on ? 'إيقاف' : 'تشغيل'} تذكير ${pet.name}`} onClick={() => setFeeds((l) => l.map((i) => (i.id === f.id ? { ...i, on: !i.on } : i)))}>
              <Icon name="bell" size={18} />
              <small>{f.on ? 'مفعّل' : 'متوقف'}</small>
            </button>
            <button type="button" className={x.iconBtn} aria-label={`حذف تذكير ${pet.name}`} onClick={() => setConfirm({ type: 'feed', id: f.id, text: `سيُحذف تذكير وجبة ${pet.name} عند ${timeLabel(f.time)}.` })}>
              <Icon name="trash" size={18} />
            </button>
          </>
        )}
      </li>
    );
  };

  const vaccineRow = (v: Vaccine, showPet: boolean) => {
    const pet = petOf(v.petId);
    if (!pet) return null;
    const state = dueState(v);
    const appt = upcoming.find((u) => u.vaccineId === v.id);
    return (
      <li key={v.id} className={x.vaccine}>
        <div className={x.spread}>
          <h3>
            {v.name}
            {showPet && <small>{pet.name}</small>}
          </h3>
          <Status tone={state.tone}>{state.label}</Status>
        </div>
        <dl className={x.boxes}>
          <div className={x.box}>
            <dt>{v.checkup ? 'آخر مرة' : 'آخر جرعة'}</dt>
            <dd><span key={v.last} className={x.stamp}>{gDate(v.last, { day: 'numeric', month: 'short', year: 'numeric' })}</span></dd>
          </div>
          <div className={`${x.box} ${x.dueBox} ${state.days < 0 ? x.late : ''}`}>
            <dt>{v.checkup ? 'الموعد القادم' : 'الجرعة القادمة'}</dt>
            <dd>{gDate(dueOf(v), { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
          </div>
        </dl>
        <div className={x.visitActions}>
          {appt ? (
            <span className={x.booked}><Icon name="calendar" size={16} /> محجوز {gDate(appt.date)}</span>
          ) : (
            <Link to={href('book', v.id)} go={() => go('book', v.id)} className={x.btn}>حجز</Link>
          )}
          <button type="button" className={x.btn} onClick={() => setDoseId(v.id)}>
            سجّل جرعة
          </button>
        </div>
        {undo?.id === v.id && (
          <p className={x.undo} role="status">
            سُجّلت جرعة {longDate(v.last)}
            <button type="button" className={x.btn} onClick={undoDose}>تراجع</button>
          </p>
        )}
      </li>
    );
  };

  const profile = page === 'pet' ? petOf(param) : undefined;
  const cardPet = page === 'card' ? (param ? petOf(param) : pets[0]) : undefined;
  const bookUnknown = page === 'book' && !!param && !petOf(param) && !vaccines.some((v) => v.id === param);

  const past = visits.filter((v) => v.done).sort((a, b) => b.date.localeCompare(a.date));
  const visitRow = (v: Visit) => {
    const pet = petOf(v.petId);
    return pet ? <VisitRow key={v.id} visit={v} pet={pet} onDone={() => completeVisit(v)} onCancel={() => askCancel(v)} onUndo={() => undoVisit(v)} /> : null;
  };
  const addPetButton = (
    <button type="button" className={x.btnPrimary} onClick={() => setSheet('pet')}>
      <Icon name="plus" size={16} /> إضافة حيوان
    </button>
  );
  let body;
  if (page === 'home' && !pets.length) {
    body = (
      <div className={x.page}>
        <Head title="حيواناتي" nav={nav} />
        <Blank title="لا حيوانات بعد" hint="أضف حيوانك لتسجيل تطعيماته ووزنه." action={addPetButton} />
      </div>
    );
  } else if (page === 'home') {
    body = (
      <div className={x.page}>
        <Head title="حيواناتي" sub={overdue ? `تطعيم متأخر: ${overdue}` : undefined} nav={nav} />
        <ul className={x.list}>
          {pets.map((p) => {
            const next = vaccines.filter((v) => v.petId === p.id).sort((a, b) => dueOf(a).localeCompare(dueOf(b)))[0];
            const state = next && dueState(next);
            return (
              <li key={p.id}>
                <Link to={href('pet', p.id)} go={() => go('pet', p.id)} className={x.petRow}>
                  <Portrait pet={p} size="md" />
                  <span className={x.petText}>
                    <span className={x.petName}>{p.name}</span>
                    <span className={x.meta}>{p.breed}، {ageOf(p.birth)}، {kgLabel(lastWeight(p))}</span>
                    {state ? <Status tone={state.tone}>{next.name}: {state.label}</Status> : <span className={x.meta}>لا تطعيمات مسجلة</span>}
                  </span>
                </Link>
              </li>
            );
          })}
          <li>
            <button type="button" className={x.addRow} onClick={() => setSheet('pet')}>
              <Icon name="plus" size={18} /> إضافة حيوان
            </button>
          </li>
        </ul>

        <section className={x.section} aria-labelledby="alif-food">
          <div className={x.spread}>
            <h2 id="alif-food">وجبات اليوم</h2>
            <span className={x.count}>{fedCount} من {activeFeeds.length}</span>
          </div>
          {activeFeeds.length ? <ul className={x.list}>{activeFeeds.map((f) => feedRow(f, false))}</ul> : <Blank title="لا تذكيرات مفعّلة" hint="أضف وجبة من صفحة العناية." />}
        </section>

        <section className={x.section} aria-labelledby="alif-up">
          <h2 id="alif-up">المواعيد القادمة</h2>
          {upcoming.length ? (
            <ul className={x.list}>
              {upcoming.map(visitRow)}
            </ul>
          ) : (
            <Blank title="لا مواعيد قادمة" action={<Link to={href('book')} go={() => go('book')} className={x.btnPrimary}>حجز موعد</Link>} />
          )}
        </section>

        {past.length > 0 && (
          <section className={x.section} aria-labelledby="alif-past">
            <h2 id="alif-past">الزيارات السابقة</h2>
            <ul className={x.list}>{past.map(visitRow)}</ul>
          </section>
        )}
      </div>
    );
  } else if (page === 'pet') {
    if (!profile) body = <Missing nav={nav} />;
    else {
      const mine = vaccines.filter((v) => v.petId === profile.id);
      const w = profile.weights;
      const diff = w.length > 1 ? w[w.length - 1].kg - w[w.length - 2].kg : 0;
      body = (
        <div className={x.page}>
          <Head title={profile.name} back="home" nav={nav} />
          <div className={x.intro}>
            <span className={x.introArt}>
              <PetArt species={profile.species} coat={profile.coat} label={`رسم ${profile.name}`} />
            </span>
            <dl>
              <div><dt>النوع</dt><dd>{SPECIES[profile.species].label}، {profile.breed}</dd></div>
              <div><dt>الجنس</dt><dd>{profile.sex}</dd></div>
              <div><dt>العمر</dt><dd>{ageOf(profile.birth)}</dd></div>
              <div><dt>{chipTitle(profile.species)}</dt><dd><bdi className={x.num}>{chipText(profile)}</bdi></dd></div>
            </dl>
          </div>
          {profile.note && <p className={x.note}>{profile.note}</p>}
          <div className={x.visitActions}>
            <Link to={href('card', profile.id)} go={() => go('card', profile.id)} className={x.btnPrimary}><Icon name="card" size={16} /> بطاقة التعريف</Link>
            <Link to={href('book', profile.id)} go={() => go('book', profile.id)} className={x.btn}><Icon name="calendar" size={16} /> حجز موعد</Link>
          </div>
          <div className={x.visitActions}>
            <button type="button" className={x.btn} onClick={() => void copyRecord(profile)}><Icon name="share" size={16} /> نسخ السجل الصحي</button>
            <button type="button" className={x.btn} onClick={() => setSheet('edit')}>تعديل</button>
            <button type="button" className={x.btn} onClick={() => setConfirm({ type: 'pet', id: profile.id, text: `سيُحذف ملف ${profile.name} مع تطعيماته ومواعيده ووجباته.` })}><Icon name="trash" size={16} /> حذف</button>
          </div>
          <section className={x.section} aria-labelledby="alif-w">
            <div className={x.spread}>
              <h2 id="alif-w">الوزن</h2>
              <button type="button" className={x.btn} onClick={() => setSheet('weight')}>سجّل قياساً</button>
            </div>
            <p className={x.weightNow}>
              <strong>{kgLabel(lastWeight(profile))}</strong>
              {w.length > 1 && <span>{diff === 0 ? 'ثابت منذ القياس السابق' : `${diff > 0 ? 'زاد' : 'نقص'} ${kgLabel(Math.abs(diff))} عن القياس السابق`}</span>}
            </p>
            <WeightChart weights={w} name={profile.name} />
            <ul className={x.readings}>
              {w.slice(-3).reverse().map((r) => (
                <li key={r.date}>
                  <span>{longDate(r.date)}</span>
                  <b className={x.num}>{kgLabel(r.kg)}</b>
                </li>
              ))}
            </ul>
          </section>
          <section className={x.section} aria-labelledby="alif-v">
            <h2 id="alif-v">جدول التطعيمات</h2>
            {mine.length ? <ul className={x.list}>{mine.map((v) => vaccineRow(v, false))}</ul> : <Blank title="لا تطعيمات مسجلة" hint="أضف اسم التطعيم وتاريخ آخر جرعة." />}
            <button type="button" className={x.btn} onClick={() => setSheet('vaccine')}><Icon name="plus" size={16} /> إضافة تطعيم</button>
          </section>
        </div>
      );
    }
  } else if (page === 'care') {
    const list = vaccines.filter((v) => filter === 'all' || dueState(v).days <= 30).sort((a, b) => dueOf(a).localeCompare(dueOf(b)));
    body = (
      <div className={x.page}>
        <Head title="العناية" nav={nav} />
        <section className={x.section} aria-labelledby="alif-due">
          <h2 id="alif-due">التطعيمات</h2>
          <div className={x.seg} role="group" aria-label="عرض التطعيمات">
            <button type="button" aria-pressed={filter === 'due'} onClick={() => setFilter('due')}>المستحقة قريباً</button>
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>الكل</button>
          </div>
          {list.length ? <ul className={x.list}>{list.map((v) => vaccineRow(v, true))}</ul> : <Blank title={filter === 'due' ? 'لا شيء مستحق خلال 30 يوماً' : 'لا تطعيمات مسجلة'} action={filter === 'due' ? <button type="button" className={x.btn} onClick={() => setFilter('all')}>اعرض الجدول كاملاً</button> : undefined} />}
        </section>
        <section className={x.section} aria-labelledby="alif-rem">
          <div className={x.spread}>
            <h2 id="alif-rem">تذكيرات الطعام</h2>
            <button type="button" className={x.btn} disabled={!pets.length} onClick={() => setSheet('feed')}><Icon name="plus" size={16} /> وجبة</button>
          </div>
          {feeds.length ? <ul className={x.list}>{[...feeds].sort((a, b) => a.time - b.time).map((f) => feedRow(f, true))}</ul> : <Blank title="لا تذكيرات بعد" hint="أضف وجبة لتظهر في الصفحة الرئيسية." />}
        </section>
      </div>
    );
  } else if (page === 'book') {
    body = bookUnknown ? <Missing nav={nav} /> : <Booking key={param} pets={pets} vaccines={vaccines} visits={visits} preset={param} nav={nav} onBook={(v) => setVisits((l) => [...l, v])} />;
  } else {
    body = !pets.length ? (
      <div className={x.page}>
        <Head title="بطاقة التعريف" nav={nav} />
        <Blank title="لا حيوانات بعد" action={addPetButton} />
      </div>
    ) : !cardPet ? (
      <Missing nav={nav} />
    ) : (
      <div className={x.page}>
        <Head title="بطاقة التعريف" nav={nav} />
        <PetPicker pets={pets} value={cardPet.id} label="اختر الحيوان" onChange={(id) => go('card', id)} />
        <IdCard key={cardPet.id} pet={cardPet} vaccines={vaccines.filter((v) => v.petId === cardPet.id)} owner={owner} showPhone={showPhone} />
        <label className={x.check}>
          <input type="checkbox" checked={showPhone} onChange={(e) => setShowPhone(e.target.checked)} />
          إظهار رقم الجوال على البطاقة
        </label>
        <button type="button" className={x.btn} onClick={() => setSheet('owner')}>
          تعديل بيانات المالك
        </button>
        <button type="button" className={`${x.btnPrimary} ${x.cta}`} onClick={() => void copyCard(cardPet)}>
          <Icon name="share" size={18} /> نسخ البطاقة
        </button>
      </div>
    );
  }

  const current: Page = page === 'pet' ? 'home' : page;
  const tabItems: { id: Page; label: string; icon: 'heart' | 'bell' | 'calendar' | 'card'; count?: number }[] = [
    { id: 'home', label: 'حيواناتي', icon: 'heart' },
    { id: 'care', label: 'العناية', icon: 'bell', count: overdue },
    { id: 'book', label: 'موعد', icon: 'calendar' },
    { id: 'card', label: 'البطاقة', icon: 'card' },
  ];
  const tabs = (
    <nav className={x.tabs} aria-label="أقسام التطبيق">
      {tabItems.map((item) => (
        <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={current === item.id} className={x.tab}>
          <Icon name={item.icon} size={22} />
          <span>
            {item.label}
            {!!item.count && <b className={x.tabCount}> {item.count}</b>}
          </span>
        </Link>
      ))}
    </nav>
  );

  const overlay = (
    <>
      {sheet === 'pet' && (
        <PetSheet
          onClose={() => setSheet(null)}
          onSave={(p) => {
            setPets((l) => [...l, p]);
            setSheet(null);
            showToast(`أُضيف ${p.name}`);
          }}
        />
      )}
      {sheet === 'edit' && profile && (
        <PetSheet
          pet={profile}
          onClose={() => setSheet(null)}
          onSave={(p) => {
            setPets((l) => l.map((i) => (i.id === p.id ? p : i)));
            setSheet(null);
            showToast('حُفظ الملف');
          }}
        />
      )}
      {sheet === 'vaccine' && profile && (
        <VaccineSheet
          pet={profile}
          onClose={() => setSheet(null)}
          onSave={(v) => {
            setVaccines((l) => [...l, v]);
            setSheet(null);
            showToast(`أُضيف ${v.name}`);
          }}
        />
      )}
      {vaccines.filter((v) => v.id === doseId).map((v) => (
        <DoseSheet key={v.id} vaccine={v} onClose={() => setDoseId('')} onSave={(date) => markVaccine(v, date)} />
      ))}
      {sheet === 'owner' && (
        <OwnerSheet
          owner={owner}
          onClose={() => setSheet(null)}
          onSave={(o) => {
            setOwner(o);
            setSheet(null);
            showToast('حُفظت البيانات');
          }}
        />
      )}
      {sheet === 'weight' && profile && (
        <WeightSheet
          pet={profile}
          onClose={() => setSheet(null)}
          onSave={(kg) => {
            setPets((l) => l.map((p) => (p.id === profile.id ? { ...p, weights: [...p.weights.filter((w) => w.date !== todayIso()), { date: todayIso(), kg }] } : p)));
            setSheet(null);
            showToast('حُفظ القياس');
          }}
        />
      )}
      {sheet === 'feed' && pets.length > 0 && (
        <Sheet title="تذكير وجبة" onClose={() => setSheet(null)}>
          <form className={x.stack} onSubmit={addFeed} noValidate>
            <label className={x.field}>
              <span>لمن</span>
              <select className={x.input} value={petOf(feedForm.petId)?.id ?? pets[0].id} onChange={(e) => setFeedForm((f) => ({ ...f, petId: e.target.value }))}>
                {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className={x.field}>
              <span>الوقت</span>
              <input className={x.input} type="time" value={feedForm.time} onChange={(e) => setFeedForm((f) => ({ ...f, time: e.target.value, error: '' }))} />
            </label>
            <label className={x.field}>
              <span>الوجبة والكمية</span>
              <input className={x.input} maxLength={60} value={feedForm.food} aria-invalid={!!feedForm.error} onChange={(e) => setFeedForm((f) => ({ ...f, food: e.target.value, error: '' }))} />
            </label>
            {feedForm.error && <p className={x.error} role="alert">{feedForm.error}</p>}
            <button type="submit" className={x.btnPrimary}>حفظ</button>
          </form>
        </Sheet>
      )}
      {confirm && (
        <Sheet title={confirm.type === 'visit' ? 'إلغاء الموعد؟' : confirm.type === 'feed' ? 'حذف التذكير؟' : 'حذف الملف؟'} onClose={() => setConfirm(null)}>
          <p>{confirm.text}</p>
          <div className={x.visitActions}>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>تراجع</button>
            <button type="button" className={x.btnDanger} onClick={doConfirm}>{confirm.type === 'visit' ? 'إلغاء الموعد' : 'حذف'}</button>
          </div>
        </Sheet>
      )}
      <div className={x.toastSlot}>
        <Toast toast={toast} />
      </div>
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={tabs}
      overlay={overlay}
    >
      {body}
    </PhoneStage>
  );
}
