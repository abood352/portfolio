import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/lalezar/400.css';
import { useState, type FormEvent } from 'react';
import x from './alif.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Tag, Toast, s, type Tone } from '../ui';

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
  chip: string;
  owner: string;
  phone: string;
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
  dog: { label: 'كلب', breeds: ['سلوقي', 'جولدن', 'بودل', 'هجين'] },
  bird: { label: 'طائر', breeds: ['كوكتيل', 'بادجي', 'كناري', 'ببغاء رمادي'] },
};

/* body, patch, detail */
const COATS: Record<Species, [string, string, string][]> = {
  cat: [['#f59a3c', '#fde3bd', '#c2630f'], ['#8d8a99', '#e8e6ee', '#5d5a69'], ['#4a3b38', '#f1e4d6', '#2b201e'], ['#f6efe4', '#e9b98a', '#c98f5c']],
  dog: [['#d99a52', '#f8e3c4', '#8a5424'], ['#6b4a35', '#e6cdb0', '#3f2a1d'], ['#f3ead9', '#c98a4b', '#a86a2e'], ['#4b4a52', '#d8d4cf', '#2d2c33']],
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
  { id: 'check', kind: 'vet', label: 'كشف عام', price: 120, minutes: 30 },
  { id: 'vaccine', kind: 'vet', label: 'جلسة تطعيم', price: 150, minutes: 20 },
  { id: 'teeth', kind: 'vet', label: 'فحص أسنان', price: 180, minutes: 45 },
  { id: 'bath', kind: 'groom', label: 'استحمام وتجفيف', price: 90, minutes: 45 },
  { id: 'trim', kind: 'groom', label: 'قص وتهذيب', price: 130, minutes: 60 },
  { id: 'nails', kind: 'groom', label: 'قص أظافر', price: 40, minutes: 15 },
];
const PLACES: Record<Kind, { name: string; area: string }[]> = {
  vet: [
    { name: 'عيادة الندى البيطرية', area: 'حي الياسمين، الرياض' },
    { name: 'مركز رفيق لرعاية الحيوان', area: 'حي النرجس، الرياض' },
  ],
  groom: [
    { name: 'صالون فرو ولمعة', area: 'حي العقيق، الرياض' },
    { name: 'ركن الريش والمخالب', area: 'حي الملقا، الرياض' },
  ],
};
const SLOTS = [600, 660, 750, 960, 1020, 1080, 1140, 1200];
const VAT = 0.15;

/* ───────── seed ───────── */
const ago = (n: number) => addDays(todayIso(), -n);
const later = (n: number) => addDays(todayIso(), n);
const series = (values: number[]): Weight[] => values.map((kg, i) => ({ date: ago((values.length - 1 - i) * 30 + 4), kg }));

function seedPets(): Pet[] {
  const owner = { owner: 'نورة العتيبي', phone: '0551234876', city: 'الرياض' };
  return [
    { id: 'mishmish', name: 'مشمش', species: 'cat', breed: 'شيرازي', sex: 'ذكر', birth: ago(1180), coat: 0, chip: 'AL-4821-07', note: 'يخاف من صوت المجفف. يحب النوم قرب النافذة.', weights: series([4.1, 4.3, 4.4, 4.6, 4.5, 4.8]), ...owner },
    { id: 'rex', name: 'ريان', species: 'dog', breed: 'سلوقي', sex: 'ذكر', birth: ago(760), coat: 2, chip: 'AL-7305-12', note: 'ودود مع الأطفال. يحتاج إلى مشي صباحي.', weights: series([19.4, 20.1, 20.8, 21.2, 21.6, 22]), ...owner },
    { id: 'zaqzouq', name: 'زقزوق', species: 'bird', breed: 'كوكتيل', sex: 'أنثى', birth: ago(420), coat: 0, chip: 'AL-1189-33', note: 'تقلد صفير الباب. قفصها بعيد عن المكيف.', weights: series([0.09, 0.091, 0.094, 0.093, 0.095]), ...owner },
  ];
}
const seedVaccines = (): Vaccine[] => [
  { id: 'v1', petId: 'mishmish', name: 'اللقاح الثلاثي للقطط', every: 365, last: ago(378) },
  { id: 'v2', petId: 'mishmish', name: 'لقاح السعار', every: 365, last: ago(200) },
  { id: 'v3', petId: 'rex', name: 'اللقاح الرباعي للكلاب', every: 365, last: ago(346) },
  { id: 'v4', petId: 'rex', name: 'جرعة طارد الديدان', every: 90, last: ago(40) },
  { id: 'v5', petId: 'zaqzouq', name: 'الفحص الدوري للطيور', every: 180, last: ago(165) },
];
const seedVisits = (): Visit[] => [
  { id: 'b1', petId: 'rex', service: 'bath', place: 'صالون فرو ولمعة', date: later(3), time: 1020, price: 90, note: '', done: false },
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
  return { tone: 'ok', label: 'محدّث', days };
}
function ageOf(birth: string) {
  const months = Math.max(0, Math.floor(daysBetween(birth, todayIso()) / 30.44));
  if (months < 12) return months === 0 ? 'أقل من شهر' : arCount(months, 'شهر', 'شهران', 'أشهر', 'شهراً');
  return arCount(Math.floor(months / 12), 'سنة', 'سنتان', 'سنوات', 'سنة');
}
const kgLabel = (kg: number) => (kg < 1 ? `${fmt(kg * 1000)} جم` : `${fmt(kg, 1)} كجم`);
const lastWeight = (p: Pet) => p.weights[p.weights.length - 1].kg;
const serviceOf = (id: string) => SERVICES.find((v) => v.id === id) ?? SERVICES[0];
const hash = (text: string) => [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

/* ───────── illustrations ───────── */
function PetArt({ species, coat, label }: { species: Species; coat: number; label?: string }) {
  const [body, patch, deep] = COATS[species][coat] ?? COATS[species][0];
  const ink = '#2a1a10';
  return (
    <svg viewBox="0 0 120 120" className={x.art} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {species === 'cat' && (
        <>
          <path d="M24 62 L22 18 L52 38 Z M96 62 L98 18 L68 38 Z" fill={body} stroke={body} strokeWidth="6" strokeLinejoin="round" />
          <path d="M29 42 L28 27 L43 37 Z M91 42 L92 27 L77 37 Z" fill="#f4a3a0" />
          <ellipse cx="60" cy="68" rx="40" ry="35" fill={body} />
          <path d="M60 34 v13 M49 36 l3 11 M71 36 l-3 11" stroke={deep} strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="60" cy="83" rx="21" ry="15" fill={patch} />
          <ellipse cx="44" cy="65" rx="5.5" ry="7" fill={ink} />
          <ellipse cx="76" cy="65" rx="5.5" ry="7" fill={ink} />
          <circle cx="46" cy="62" r="2" fill="#fff" />
          <circle cx="78" cy="62" r="2" fill="#fff" />
          <path d="M55 76 h10 l-5 5 z" fill="#d9605f" />
          <path d="M60 81 q-3 7 -9 4 M60 81 q3 7 9 4" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
          <path d="M36 79 L12 75 M36 85 L14 90 M84 79 L108 75 M84 85 L106 90" stroke={deep} strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {species === 'dog' && (
        <>
          <ellipse cx="60" cy="64" rx="36" ry="39" fill={body} />
          <path d="M31 36 C8 36 6 82 20 90 C32 94 36 70 40 48 Z" fill={deep} />
          <path d="M89 36 C112 36 114 82 100 90 C88 94 84 70 80 48 Z" fill={deep} />
          <ellipse cx="75" cy="55" rx="14" ry="15" fill={patch} />
          <ellipse cx="60" cy="83" rx="25" ry="20" fill={patch} />
          <circle cx="45" cy="57" r="5.5" fill={ink} />
          <circle cx="75" cy="57" r="5.5" fill={ink} />
          <circle cx="47" cy="55" r="1.8" fill="#fff" />
          <circle cx="77" cy="55" r="1.8" fill="#fff" />
          <path d="M51 73 q9 -6 18 0 q-2 9 -9 9 q-7 0 -9 -9 z" fill={ink} />
          <path d="M53 91 q7 13 14 0 z" fill="#ee7b81" />
          <path d="M60 82 v7 M48 89 q12 7 24 0" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {species === 'bird' && (
        <>
          <path d="M62 30 C54 14 62 6 74 8 C68 14 70 18 72 24 C76 14 86 12 94 18 C84 20 80 26 78 34 Z" fill={body} />
          <path d="M42 96 L30 116 L52 108 L56 118 L66 98 Z" fill={deep} />
          <ellipse cx="60" cy="67" rx="34" ry="39" fill={body} />
          <ellipse cx="60" cy="83" rx="22" ry="22" fill={patch} />
          <path d="M84 62 C104 70 100 98 78 100 C86 88 82 74 74 70 Z" fill={deep} />
          <circle cx="47" cy="53" r="6" fill={ink} />
          <circle cx="49" cy="51" r="2" fill="#fff" />
          <circle cx="73" cy="53" r="6" fill={ink} />
          <circle cx="75" cy="51" r="2" fill="#fff" />
          <path d="M52 61 Q60 56 68 61 Q65 74 60 76 Q55 74 52 61 Z" fill="#ef6c00" />
          <circle cx="38" cy="66" r="5" fill="#e8663c" opacity="0.75" />
          <circle cx="82" cy="66" r="5" fill="#e8663c" opacity="0.75" />
          <path d="M50 105 v9 M70 105 v9 M45 114 h10 M65 114 h10" stroke="#a4520f" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

function Portrait({ pet, size }: { pet: Pet; size: 'sm' | 'lg' }) {
  return (
    <span className={`${x.portrait} ${x[pet.species]} ${size === 'sm' ? x.portraitSm : x.portraitLg}`}>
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

function Missing({ nav }: { nav: Nav }) {
  return (
    <div className={x.page}>
      <Head title="غير موجود" back="home" nav={nav} />
      <Empty
        icon="search"
        title="لم نجد هذا الحيوان"
        hint="ربما تغيّر الرابط أو أُعيدت البيانات."
        action={
          <Link to={nav.href('home')} go={() => nav.go('home')} className={s.btnPrimary}>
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

function VisitRow({ visit, pet, onDone, onCancel }: { visit: Visit; pet: Pet; onDone: () => void; onCancel: () => void }) {
  return (
    <li className={x.visit}>
      <div className={x.visitTop}>
        <Portrait pet={pet} size="sm" />
        <div className={s.grow}>
          <h3>
            {serviceOf(visit.service).label} لـ{pet.name}
          </h3>
          <p>{visit.place}</p>
          <p className={x.when}>
            {gDate(visit.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(visit.time)}
          </p>
        </div>
      </div>
      <div className={x.visitActions}>
        <button type="button" className={s.btn} onClick={onDone}>
          <Icon name="check" size={16} /> تمت الزيارة
        </button>
        <button type="button" className={s.btn} onClick={onCancel}>
          إلغاء الحجز
        </button>
      </div>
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
        <path d={`${line} L${px(data.length - 1)} 128 L${px(0)} 128 Z`} className={x.area} />
        <path d={line} className={x.line} />
        {data.map((w, i) => (
          <circle key={w.date + i} cx={px(i)} cy={py(w.kg)} r={i === data.length - 1 ? 6 : 4} className={x.dot} />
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
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>الوزن بوحدة {unitGram ? 'الجرام' : 'الكيلوجرام'}</span>
          <input className={s.input} inputMode="decimal" dir="ltr" value={text} aria-invalid={!!error} onChange={(e) => setText(e.target.value)} />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={s.btnPrimary}>حفظ القياس</button>
      </form>
    </Sheet>
  );
}

/* ───────── add pet ───────── */
function AddPetSheet({ onClose, onSave }: { onClose: () => void; onSave: (p: Pet) => void }) {
  const [name, setName] = useState('');
  const [species, setSpecies] = useState<Species>('cat');
  const [coat, setCoat] = useState(0);
  const [breed, setBreed] = useState(SPECIES.cat.breeds[0]);
  const [sex, setSex] = useState<Pet['sex']>('ذكر');
  const [birth, setBirth] = useState('');
  const [weight, setWeight] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const kg = species === 'bird' ? Number(weight) / 1000 : Number(weight);
  const errors = {
    name: name.trim().length < 2 ? 'اكتب اسماً من حرفين على الأقل' : '',
    birth: !birth || birth > todayIso() ? 'اختر تاريخ ميلاد لا يتجاوز اليوم' : '',
    weight: !(kg > 0 && kg <= (species === 'bird' ? 2 : 90)) ? 'اكتب وزناً صحيحاً' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.birth || errors.weight) return;
    run(() =>
      onSave({
        id: uid(),
        name: name.trim(),
        species,
        breed,
        sex,
        birth,
        coat,
        chip: `AL-${1000 + (hash(name + birth) % 9000)}-${10 + (hash(birth) % 89)}`,
        owner: 'نورة العتيبي',
        phone: '0551234876',
        city: 'الرياض',
        note: '',
        weights: [{ date: todayIso(), kg }],
      }),
    );
  };
  return (
    <Sheet title="حيوان أليف جديد" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <div className={`${x.preview} ${x[species]}`}>
          <PetArt species={species} coat={coat} label={`${SPECIES[species].label} بلون ${COAT_NAMES[species][coat]}`} />
        </div>
        <div className={x.chips} role="group" aria-label="النوع">
          {(Object.keys(SPECIES) as Species[]).map((k) => (
            <button key={k} type="button" aria-pressed={species === k} onClick={() => { setSpecies(k); setBreed(SPECIES[k].breeds[0]); setCoat(0); }}>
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
        <label className={s.field}>
          <span>الاسم</span>
          <input className={s.input} value={name} maxLength={20} aria-invalid={tried && !!errors.name} onChange={(e) => setName(e.target.value)} />
          {tried && errors.name && <small className={x.error} role="alert">{errors.name}</small>}
        </label>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>السلالة</span>
            <select className={s.input} value={breed} onChange={(e) => setBreed(e.target.value)}>
              {SPECIES[species].breeds.map((b) => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label className={s.field}>
            <span>الجنس</span>
            <select className={s.input} value={sex} onChange={(e) => setSex(e.target.value === 'أنثى' ? 'أنثى' : 'ذكر')}>
              <option>ذكر</option>
              <option>أنثى</option>
            </select>
          </label>
          <label className={s.field}>
            <span>تاريخ الميلاد</span>
            <input className={s.input} type="date" max={todayIso()} value={birth} aria-invalid={tried && !!errors.birth} onChange={(e) => setBirth(e.target.value)} />
            {tried && errors.birth && <small className={x.error} role="alert">{errors.birth}</small>}
          </label>
          <label className={s.field}>
            <span>الوزن ({species === 'bird' ? 'جرام' : 'كجم'})</span>
            <input className={s.input} inputMode="decimal" dir="ltr" value={weight} aria-invalid={tried && !!errors.weight} onChange={(e) => setWeight(e.target.value)} />
            {tried && errors.weight && <small className={x.error} role="alert">{errors.weight}</small>}
          </label>
        </div>
        <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'إضافة إلى العائلة'}</button>
      </form>
    </Sheet>
  );
}

/* ───────── booking ───────── */
function Booking({ pets, vaccines, visits, preset, nav, onBook }: { pets: Pet[]; vaccines: Vaccine[]; visits: Visit[]; preset: string; nav: Nav; onBook: (v: Visit) => void }) {
  const presetVaccine = vaccines.find((v) => v.id === preset);
  const [petId, setPetId] = useState(presetVaccine?.petId ?? pets.find((p) => p.id === preset)?.id ?? pets[0].id);
  const [kind, setKind] = useState<Kind>('vet');
  const [service, setService] = useState(presetVaccine ? 'vaccine' : 'check');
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
  const petVaccines = vaccines.filter((v) => v.petId === pet.id);
  const vaccine = service === 'vaccine' ? petVaccines.find((v) => v.id === vaccineId) : undefined;
  const taken = (slot: number) =>
    (hash(place + date) + slot / 30) % 4 === 0 || visits.some((v) => !v.done && v.date === date && v.time === slot && (v.place === place || v.petId === pet.id));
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
    const visit: Visit = { id: uid(), petId: pet.id, service, vaccineId: vaccine?.id, place, date, time: slot, price: svc.price, note: note.trim(), done: false };
    run(() => {
      onBook(visit);
      setBooked(visit);
    }, 900);
  };

  if (booked) {
    return (
      <div className={x.page}>
        <Head title="تم الحجز" nav={nav} />
        <div className={x.ticket} role="status">
          <Portrait pet={pet} size="lg" />
          <h2>{serviceOf(booked.service).label} لـ{pet.name}</h2>
          <p>{booked.place}</p>
          <p className={x.ticketWhen}>
            {gDate(booked.date, { weekday: 'long', day: 'numeric', month: 'long' })}
            <br />
            {timeLabel(booked.time)}
          </p>
          <p>المبلغ عند الزيارة: <strong>{sar(booked.price * (1 + VAT), 2)}</strong></p>
        </div>
        <Link to={nav.href('home')} go={() => nav.go('home')} className={s.btnPrimary}>عرض المواعيد القادمة</Link>
        <button type="button" className={s.btn} onClick={() => { setBooked(null); setTime(null); setNote(''); setTried(false); }}>حجز موعد آخر</button>
      </div>
    );
  }

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <Head title="احجز موعداً" sub="عيادة بيطرية أو عناية وتنظيف" nav={nav} />
      <PetPicker pets={pets} value={pet.id} label="لمن الموعد" onChange={(id) => { setPetId(id); setVaccineId(''); }} />
      <div className={`${s.segmented} ${x.seg}`} role="group" aria-label="نوع الخدمة">
        <button type="button" aria-pressed={kind === 'vet'} onClick={() => pickKind('vet')}>طبيب بيطري</button>
        <button type="button" aria-pressed={kind === 'groom'} onClick={() => pickKind('groom')}>تنظيف وقص</button>
      </div>

      <fieldset className={x.fieldset}>
        <legend>الخدمة</legend>
        {SERVICES.filter((v) => v.kind === kind).map((v) => (
          <label key={v.id} className={x.option}>
            <input type="radio" name="service" checked={service === v.id} onChange={() => setService(v.id)} />
            <span className={s.grow}>
              {v.label}
              <small>{v.minutes} دقيقة</small>
            </span>
            <strong>{sar(v.price)}</strong>
          </label>
        ))}
      </fieldset>

      {service === 'vaccine' && (
        <label className={s.field}>
          <span>أي تطعيم؟</span>
          <select className={s.input} value={vaccine?.id ?? ''} aria-invalid={tried && vaccineError} onChange={(e) => setVaccineId(e.target.value)}>
            <option value="">{petVaccines.length ? 'اختر التطعيم' : 'لا يوجد جدول لهذا الحيوان'}</option>
            {petVaccines.map((v) => <option key={v.id} value={v.id}>{v.name} ({dueState(v).label})</option>)}
          </select>
          {tried && vaccineError && <small className={x.error} role="alert">{petVaccines.length ? 'اختر التطعيم المطلوب' : 'أضف تطعيماً من صفحة العناية أولاً'}</small>}
        </label>
      )}

      <label className={s.field}>
        <span>المكان</span>
        <select className={s.input} value={place} onChange={(e) => setPlace(e.target.value)}>
          {PLACES[kind].map((p) => <option key={p.name} value={p.name}>{p.name}، {p.area}</option>)}
        </select>
      </label>

      <div className={x.days} role="group" aria-label="اليوم">
        {Array.from({ length: 10 }, (_, i) => later(i + 1)).map((d) => (
          <button key={d} type="button" aria-pressed={date === d} onClick={() => setDate(d)}>
            <small>{gDate(d, { weekday: 'short' })}</small>
            <b>{gDate(d, { day: 'numeric' })}</b>
            <small>{gDate(d, { month: 'short' })}</small>
          </button>
        ))}
      </div>

      <div className={x.slots} role="group" aria-label="الوقت">
        {SLOTS.map((t) => (
          <button key={t} type="button" disabled={taken(t)} aria-pressed={slot === t} onClick={() => setTime(t)}>
            {timeLabel(t)}
            {taken(t) && <small>محجوز</small>}
          </button>
        ))}
      </div>
      {tried && slot === null && <p className={x.error} role="alert">اختر وقتاً متاحاً</p>}

      <label className={s.field}>
        <span>ملاحظة للفريق (اختياري)</span>
        <textarea className={s.input} rows={2} maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      <dl className={x.total}>
        <div><dt>{svc.label}</dt><dd>{sar(svc.price, 2)}</dd></div>
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(svc.price * VAT, 2)}</dd></div>
        <div className={x.totalSum}><dt>الإجمالي</dt><dd>{sar(svc.price * (1 + VAT), 2)}</dd></div>
      </dl>
      <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={pending}>{pending ? 'جارٍ تأكيد الموعد' : 'تأكيد الحجز'}</button>
    </form>
  );
}

/* ───────── id card ───────── */
function IdCard({ pet, vaccines, showPhone }: { pet: Pet; vaccines: Vaccine[]; showPhone: boolean }) {
  const late = vaccines.filter((v) => dueState(v).days < 0).length;
  return (
    <article className={`${x.idCard} ${x[pet.species]}`} aria-label={`بطاقة تعريف ${pet.name}`}>
      <div className={x.idTop}>
        <span className={x.idBrand}>أليف</span>
        <span className={x.idChip}>{pet.chip}</span>
      </div>
      <div className={x.idArt}>
        <PetArt species={pet.species} coat={pet.coat} label={`رسم ${pet.name}`} />
      </div>
      <div className={x.idBody}>
        <h2>{pet.name}</h2>
        <dl className={x.facts}>
          <div><dt>النوع</dt><dd>{SPECIES[pet.species].label}، {pet.breed}</dd></div>
          <div><dt>الجنس</dt><dd>{pet.sex}</dd></div>
          <div><dt>العمر</dt><dd>{ageOf(pet.birth)}</dd></div>
          <div><dt>الوزن</dt><dd>{kgLabel(lastWeight(pet))}</dd></div>
          <div><dt>التطعيمات</dt><dd>{!vaccines.length ? 'لم تُسجّل' : late ? `${late} متأخر` : 'محدّثة'}</dd></div>
          <div><dt>المدينة</dt><dd>{pet.city}</dd></div>
        </dl>
        <p className={x.idOwner}>
          إن وجدتني فاتصل بـ{pet.owner}
          <b dir="ltr">{showPhone ? pet.phone : `${pet.phone.slice(0, 3)} •••• ${pet.phone.slice(-3)}`}</b>
        </p>
      </div>
    </article>
  );
}

/* ───────── app ───────── */
type Confirm = { type: 'visit' | 'feed'; id: string; text: string } | null;

export default function Alif() {
  const { page, param, go, href } = useRoute('alif', PAGES, PAGES[0]);
  const nav: Nav = { href, go };
  const [pets, setPets] = usePersisted<Pet[]>('alif:pets', seedPets);
  const [vaccines, setVaccines] = usePersisted<Vaccine[]>('alif:vaccines', seedVaccines);
  const [visits, setVisits] = usePersisted<Visit[]>('alif:visits', seedVisits);
  const [feeds, setFeeds] = usePersisted<Feed[]>('alif:feeds', seedFeeds);
  const [fed, setFed] = usePersisted<Record<string, string>>('alif:fed', {});
  const [toast, showToast] = useToast();
  const [sheet, setSheet] = useState<'pet' | 'weight' | 'feed' | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [filter, setFilter] = useState<'due' | 'all'>('due');
  const [showPhone, setShowPhone] = useState(false);
  const [feedForm, setFeedForm] = useState({ petId: '', time: '08:00', food: '', error: '' });

  const titles: Record<Page, string> = { home: 'حيواناتي', pet: 'ملف الحيوان', care: 'العناية', book: 'حجز موعد', card: 'بطاقة التعريف' };
  useTitle(`${titles[page]} — أليف`);

  const petOf = (id: string) => pets.find((p) => p.id === id);
  const upcoming = visits.filter((v) => !v.done).sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time);
  const overdue = vaccines.filter((v) => dueState(v).days < 0).length;
  const activeFeeds = feeds.filter((f) => f.on).sort((a, b) => a.time - b.time);
  const fedCount = activeFeeds.filter((f) => fed[f.id] === todayIso()).length;

  const markVaccine = (v: Vaccine) => {
    setVaccines((list) => list.map((i) => (i.id === v.id ? { ...i, last: todayIso() } : i)));
    showToast(`سُجّل ${v.name}، الموعد القادم ${gDate(addDays(todayIso(), v.every), { day: 'numeric', month: 'long', year: 'numeric' })}`);
  };
  const completeVisit = (visit: Visit) => {
    setVisits((list) => list.map((v) => (v.id === visit.id ? { ...v, done: true } : v)));
    if (visit.vaccineId) setVaccines((list) => list.map((i) => (i.id === visit.vaccineId ? { ...i, last: todayIso() } : i)));
    showToast(visit.vaccineId ? 'سُجّلت الزيارة وحُدّث جدول التطعيم' : 'سُجّلت الزيارة');
  };
  const askCancel = (v: Visit) => setConfirm({ type: 'visit', id: v.id, text: `سيُلغى موعد ${serviceOf(v.service).label} يوم ${gDate(v.date)} ويعود الوقت متاحاً.` });
  const doConfirm = () => {
    if (!confirm) return;
    if (confirm.type === 'visit') setVisits((list) => list.filter((v) => v.id !== confirm.id));
    else setFeeds((list) => list.filter((f) => f.id !== confirm.id));
    showToast(confirm.type === 'visit' ? 'أُلغي الحجز' : 'حُذف التذكير');
    setConfirm(null);
  };
  const addFeed = (e: FormEvent) => {
    e.preventDefault();
    const [h, m] = feedForm.time.split(':').map(Number);
    if (!feedForm.food.trim() || Number.isNaN(h) || Number.isNaN(m)) {
      setFeedForm((f) => ({ ...f, error: 'اكتب الوجبة واختر الوقت' }));
      return;
    }
    setFeeds((list) => [...list, { id: uid(), petId: feedForm.petId || pets[0].id, time: h * 60 + m, food: feedForm.food.trim(), on: true }]);
    setFeedForm({ petId: '', time: '08:00', food: '', error: '' });
    setSheet(null);
    showToast('أُضيف تذكير الوجبة');
  };

  const copyCard = async (pet: Pet) => {
    const text = [`بطاقة أليف: ${pet.name}`, `${SPECIES[pet.species].label}، ${pet.breed}، ${pet.sex}`, `العمر: ${ageOf(pet.birth)}`, `رقم التعريف: ${pet.chip}`, `المالك: ${pet.owner}${showPhone ? `، ${pet.phone}` : ''}`].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('نُسخت بيانات البطاقة، ألصقها في أي محادثة');
    } catch {
      showToast('تعذّر النسخ. اسمح بالوصول إلى الحافظة ثم أعد المحاولة', 'err');
    }
  };

  const feedRow = (f: Feed, manage: boolean) => {
    const pet = petOf(f.petId);
    if (!pet) return null;
    const done = fed[f.id] === todayIso();
    return (
      <li key={f.id} className={`${x.feed} ${done ? x.fed : ''}`}>
        <span className={x.feedTime}>{timeLabel(f.time)}</span>
        <div className={s.grow}>
          <strong>{pet.name}</strong>
          <small>{f.food}</small>
        </div>
        {f.on && (
          <button type="button" className={x.fedBtn} aria-pressed={done} aria-label={`وجبة ${pet.name} ${timeLabel(f.time)}`} onClick={() => setFed((m) => ({ ...m, [f.id]: done ? '' : todayIso() }))}>
            <Icon name={done ? 'check' : 'plus'} size={16} />
            {done ? 'أُطعم' : 'أطعمته'}
          </button>
        )}
        {manage && (
          <>
            <button type="button" className={x.iconBtn} aria-pressed={f.on} aria-label={`${f.on ? 'إيقاف' : 'تشغيل'} تذكير ${pet.name}`} onClick={() => setFeeds((l) => l.map((i) => (i.id === f.id ? { ...i, on: !i.on } : i)))}>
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
        <div className={s.spread}>
          <div>
            <h3>{v.name}</h3>
            <p>
              {showPet && `${pet.name}، `}الموعد {gDate(dueOf(v), { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <Tag t={state.tone}>{state.label}</Tag>
        </div>
        <div className={x.visitActions}>
          {appt ? (
            <span className={x.booked}><Icon name="calendar" size={16} /> محجوز {gDate(appt.date)}</span>
          ) : (
            <Link to={href('book', v.id)} go={() => go('book', v.id)} className={s.btn}>احجز له</Link>
          )}
          <button type="button" className={s.btn} disabled={v.last === todayIso()} onClick={() => markVaccine(v)}>
            {v.last === todayIso() ? 'سُجّل اليوم' : 'أخذ الجرعة اليوم'}
          </button>
        </div>
      </li>
    );
  };

  const profile = page === 'pet' ? petOf(param) : undefined;
  const cardPet = page === 'card' ? (param ? petOf(param) : pets[0]) : undefined;
  const bookUnknown = page === 'book' && !!param && !petOf(param) && !vaccines.some((v) => v.id === param);

  let body;
  if (page === 'home') {
    body = (
      <div className={x.page}>
        <Head title="أهلاً نورة" sub={overdue ? `${arCount(overdue, 'تطعيم واحد', 'تطعيمان', 'تطعيمات', 'تطعيماً')} ${overdue > 2 ? 'متأخرة' : 'بانتظارك'}` : 'كل التطعيمات في موعدها'} nav={nav} />
        <ul className={x.cards}>
          {pets.map((p) => {
            const next = vaccines.filter((v) => v.petId === p.id).sort((a, b) => dueOf(a).localeCompare(dueOf(b)))[0];
            const state = next && dueState(next);
            return (
              <li key={p.id}>
                <Link to={href('pet', p.id)} go={() => go('pet', p.id)} className={`${x.petCard} ${x[p.species]}`}>
                  <span className={x.scene}>
                    <PetArt species={p.species} coat={p.coat} />
                  </span>
                  <span className={x.plate}>
                    <span className={x.petName}>{p.name}</span>
                    <span>{p.breed}، {ageOf(p.birth)}، {kgLabel(lastWeight(p))}</span>
                    <span className={x.plateStatus}>
                      {state ? <Tag t={state.tone}>{next.name}: {state.label}</Tag> : <Tag t="info">لا تطعيمات مسجلة</Tag>}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <button type="button" className={x.addCard} onClick={() => setSheet('pet')}>
          <Icon name="plus" /> أضف حيواناً أليفاً
        </button>

        <section className={x.section} aria-labelledby="alif-up">
          <h2 id="alif-up">المواعيد القادمة</h2>
          {upcoming.length ? (
            <ul className={x.list}>
              {upcoming.map((v) => {
                const pet = petOf(v.petId);
                return pet ? <VisitRow key={v.id} visit={v} pet={pet} onDone={() => completeVisit(v)} onCancel={() => askCancel(v)} /> : null;
              })}
            </ul>
          ) : (
            <Empty icon="calendar" title="لا مواعيد قادمة" hint="احجز كشفاً أو جلسة تنظيف." action={<Link to={href('book')} go={() => go('book')} className={s.btnPrimary}>احجز موعداً</Link>} />
          )}
        </section>

        <section className={x.section} aria-labelledby="alif-food">
          <div className={s.spread}>
            <h2 id="alif-food">وجبات اليوم</h2>
            <span className={x.count}>{fedCount} من {activeFeeds.length}</span>
          </div>
          {activeFeeds.length ? <ul className={x.list}>{activeFeeds.map((f) => feedRow(f, false))}</ul> : <Empty icon="bell" title="لا تذكيرات مفعّلة" hint="أضف وجبة من صفحة العناية." />}
        </section>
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
          <Head title={profile.name} sub={`${SPECIES[profile.species].label} ${profile.breed}، ${profile.sex}، ${ageOf(profile.birth)}`} back="home" nav={nav} />
          <div className={`${x.hero} ${x[profile.species]}`}>
            <PetArt species={profile.species} coat={profile.coat} label={`رسم ${profile.name}`} />
          </div>
          {profile.note && <p className={x.note}>{profile.note}</p>}
          <div className={x.visitActions}>
            <Link to={href('card', profile.id)} go={() => go('card', profile.id)} className={s.btnPrimary}><Icon name="card" size={16} /> بطاقة التعريف</Link>
            <Link to={href('book', profile.id)} go={() => go('book', profile.id)} className={s.btn}><Icon name="calendar" size={16} /> احجز موعداً</Link>
          </div>
          <section className={x.section} aria-labelledby="alif-w">
            <div className={s.spread}>
              <h2 id="alif-w">الوزن</h2>
              <button type="button" className={s.btn} onClick={() => setSheet('weight')}>سجّل قياساً</button>
            </div>
            <p className={x.weightNow}>
              <strong>{kgLabel(lastWeight(profile))}</strong>
              {w.length > 1 && <span>{diff === 0 ? 'ثابت منذ القياس السابق' : `${diff > 0 ? 'زاد' : 'نقص'} ${kgLabel(Math.abs(diff))} عن القياس السابق`}</span>}
            </p>
            <WeightChart weights={w} name={profile.name} />
          </section>
          <section className={x.section} aria-labelledby="alif-v">
            <h2 id="alif-v">جدول التطعيمات</h2>
            {mine.length ? <ul className={x.list}>{mine.map((v) => vaccineRow(v, false))}</ul> : <Empty icon="shield" title="لا تطعيمات مسجلة" hint="يُنشأ الجدول بعد أول زيارة للعيادة." />}
          </section>
        </div>
      );
    }
  } else if (page === 'care') {
    const list = vaccines.filter((v) => filter === 'all' || dueState(v).days <= 30).sort((a, b) => dueOf(a).localeCompare(dueOf(b)));
    body = (
      <div className={x.page}>
        <Head title="العناية" sub="التطعيمات وتذكيرات الطعام" nav={nav} />
        <section className={x.section} aria-labelledby="alif-due">
          <h2 id="alif-due">التطعيمات</h2>
          <div className={`${s.segmented} ${x.seg}`} role="group" aria-label="عرض التطعيمات">
            <button type="button" aria-pressed={filter === 'due'} onClick={() => setFilter('due')}>المستحقة قريباً</button>
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>الكل</button>
          </div>
          {list.length ? <ul className={x.list}>{list.map((v) => vaccineRow(v, true))}</ul> : <Empty icon="check" title="لا شيء مستحق خلال 30 يوماً" action={filter === 'due' ? <button type="button" className={s.btn} onClick={() => setFilter('all')}>اعرض الجدول كاملاً</button> : undefined} />}
        </section>
        <section className={x.section} aria-labelledby="alif-rem">
          <div className={s.spread}>
            <h2 id="alif-rem">تذكيرات الطعام</h2>
            <button type="button" className={s.btn} onClick={() => setSheet('feed')}><Icon name="plus" size={16} /> وجبة</button>
          </div>
          {feeds.length ? <ul className={x.list}>{[...feeds].sort((a, b) => a.time - b.time).map((f) => feedRow(f, true))}</ul> : <Empty icon="bell" title="لا تذكيرات بعد" hint="أضف أول وجبة لتظهر في صفحتك الرئيسية." />}
        </section>
      </div>
    );
  } else if (page === 'book') {
    body = bookUnknown ? <Missing nav={nav} /> : <Booking key={param} pets={pets} vaccines={vaccines} visits={visits} preset={param} nav={nav} onBook={(v) => setVisits((l) => [...l, v])} />;
  } else {
    body = !cardPet ? (
      <Missing nav={nav} />
    ) : (
      <div className={x.page}>
        <Head title="بطاقة التعريف" sub="انسخها وشاركها مع الجيران أو العيادة" nav={nav} />
        <PetPicker pets={pets} value={cardPet.id} label="اختر الحيوان" onChange={(id) => go('card', id)} />
        <IdCard key={cardPet.id} pet={cardPet} vaccines={vaccines.filter((v) => v.petId === cardPet.id)} showPhone={showPhone} />
        <button type="button" className={x.addCard} aria-pressed={showPhone} onClick={() => setShowPhone((v) => !v)}>
          <Icon name="eye" /> {showPhone ? 'رقم الجوال ظاهر، اضغط لإخفائه' : 'رقم الجوال مخفي، اضغط لإظهاره'}
        </button>
        <button type="button" className={`${s.btnPrimary} ${x.cta}`} onClick={() => void copyCard(cardPet)}>
          <Icon name="share" size={18} /> نسخ البطاقة للمشاركة
        </button>
      </div>
    );
  }

  const tabs = (
    <TabBar<Page>
      current={page === 'pet' ? 'home' : page}
      href={(p) => href(p)}
      go={(p) => go(p)}
      items={[
        { id: 'home', label: 'حيواناتي', icon: 'heart' },
        { id: 'care', label: 'العناية', icon: 'bell', count: overdue },
        { id: 'book', label: 'احجز', icon: 'calendar' },
        { id: 'card', label: 'البطاقة', icon: 'card' },
      ]}
    />
  );

  const overlay = (
    <>
      {sheet === 'pet' && (
        <AddPetSheet
          onClose={() => setSheet(null)}
          onSave={(p) => {
            setPets((l) => [...l, p]);
            setSheet(null);
            showToast(`أهلاً ${p.name} في العائلة`);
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
      {sheet === 'feed' && (
        <Sheet title="تذكير وجبة" onClose={() => setSheet(null)}>
          <form className={s.stack} onSubmit={addFeed} noValidate>
            <label className={s.field}>
              <span>لمن</span>
              <select className={s.input} value={feedForm.petId || pets[0].id} onChange={(e) => setFeedForm((f) => ({ ...f, petId: e.target.value }))}>
                {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className={s.field}>
              <span>الوقت</span>
              <input className={s.input} type="time" value={feedForm.time} onChange={(e) => setFeedForm((f) => ({ ...f, time: e.target.value, error: '' }))} />
            </label>
            <label className={s.field}>
              <span>الوجبة والكمية</span>
              <input className={s.input} maxLength={60} value={feedForm.food} aria-invalid={!!feedForm.error} onChange={(e) => setFeedForm((f) => ({ ...f, food: e.target.value, error: '' }))} />
            </label>
            {feedForm.error && <p className={x.error} role="alert">{feedForm.error}</p>}
            <button type="submit" className={s.btnPrimary}>إضافة التذكير</button>
          </form>
        </Sheet>
      )}
      {confirm && (
        <Dialog title={confirm.type === 'visit' ? 'إلغاء الحجز؟' : 'حذف التذكير؟'} onClose={() => setConfirm(null)}>
          <p>{confirm.text}</p>
          <div className={x.visitActions}>
            <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
            <button type="button" className={s.btnDanger} onClick={doConfirm}>{confirm.type === 'visit' ? 'ألغِ الحجز' : 'احذف التذكير'}</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={tabs}
      overlay={overlay}
      aside={
        <div className={x.aside}>
          <div className={x.asideArt}>
            <PetArt species="cat" coat={0} />
            <PetArt species="dog" coat={0} />
            <PetArt species="bird" coat={1} />
          </div>
          <p className={x.asideName}>أليف</p>
          <p>ملف واحد لكل رفيق: تطعيماته ووزنه ووجباته ومواعيده.</p>
        </div>
      }
    >
      {body}
    </PhoneStage>
  );
}
