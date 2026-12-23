import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '@fontsource/reem-kufi/700.css';
import { useState, type FormEvent } from 'react';
import { arCount, Empty, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import m from './maarid.module.css';

/* ───────── البيانات ───────── */
const pages = ['browse', 'car', 'compare', 'sell', 'mine'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

const bodies = { sedan: 'سيدان', suv: 'دفع رباعي', hatch: 'هاتشباك', pickup: 'بيك أب' } as const;
type Body = keyof typeof bodies;

type Zone =
  | 'front' | 'engine' | 'glass' | 'roof' | 'cabin' | 'trunk' | 'rear'
  | 'doorR' | 'doorL' | 'tireFR' | 'tireFL' | 'tireRR' | 'tireRL';
type Level = 'ok' | 'note' | 'fault';
type Group = 'engine' | 'body' | 'cabin' | 'tires' | 'electric';

const zones: Record<Zone, { label: string; group: Group; x: number; y: number; ok: string }> = {
  front: { label: 'الصدام الأمامي', group: 'body', x: 50, y: 6, ok: 'لا خدوش ولا إعادة دهان.' },
  engine: { label: 'المحرك وناقل الحركة', group: 'engine', x: 50, y: 19, ok: 'لا تسريب، وصوت المحرك منتظم.' },
  glass: { label: 'الزجاج والأنوار', group: 'electric', x: 50, y: 32, ok: 'الزجاج سليم وكل الأنوار تعمل.' },
  roof: { label: 'السقف والهيكل', group: 'body', x: 50, y: 45, ok: 'سماكة الدهان ضمن الطبيعي.' },
  cabin: { label: 'المقصورة والمكيف', group: 'cabin', x: 50, y: 59, ok: 'المقاعد نظيفة والمكيف يبرّد جيداً.' },
  trunk: { label: 'البطارية والكهرباء', group: 'electric', x: 50, y: 80, ok: 'البطارية وشاحنها بحالة جيدة.' },
  rear: { label: 'الصدام الخلفي', group: 'body', x: 50, y: 93, ok: 'لا آثار صدمات.' },
  doorR: { label: 'أبواب الجانب الأيمن', group: 'body', x: 84, y: 49, ok: 'الأبواب مستقيمة ودهانها أصلي.' },
  doorL: { label: 'أبواب الجانب الأيسر', group: 'body', x: 16, y: 49, ok: 'الأبواب مستقيمة ودهانها أصلي.' },
  tireFR: { label: 'الإطار الأمامي الأيمن', group: 'tires', x: 84, y: 22, ok: 'عمق النقشة جيد.' },
  tireFL: { label: 'الإطار الأمامي الأيسر', group: 'tires', x: 16, y: 22, ok: 'عمق النقشة جيد.' },
  tireRR: { label: 'الإطار الخلفي الأيمن', group: 'tires', x: 84, y: 76, ok: 'عمق النقشة جيد.' },
  tireRL: { label: 'الإطار الخلفي الأيسر', group: 'tires', x: 16, y: 76, ok: 'عمق النقشة جيد.' },
};
const zoneIds = Object.keys(zones) as Zone[];
const groups: Record<Group, string> = { engine: 'المحرك', body: 'الهيكل والدهان', cabin: 'المقصورة', tires: 'الإطارات', electric: 'الكهرباء' };
const groupIds = Object.keys(groups) as Group[];
const levels: Record<Level, { label: string; mark: string }> = {
  ok: { label: 'سليم', mark: '✓' },
  note: { label: 'ملاحظة', mark: '!' },
  fault: { label: 'يحتاج إصلاح', mark: '×' },
};

interface Finding {
  zone: Zone;
  level: Exclude<Level, 'ok'>;
  text: string;
}
interface Car {
  id: string;
  name: string;
  year: number;
  body: Body;
  price: number;
  km: number;
  city: string;
  paint: string;
  paintName: string;
  gear: string;
  engine: string;
  owners: number;
  inspected: boolean;
  findings: Finding[];
}

const f = (zone: Zone, level: Exclude<Level, 'ok'>, text: string): Finding => ({ zone, level, text });
const car = (
  id: string, name: string, year: number, body: Body, price: number, km: number, city: string,
  paint: string, paintName: string, engine: string, owners: number, findings: Finding[],
): Car => ({ id, name, year, body, price, km, city, paint, paintName, gear: 'أوتوماتيك', engine, owners, inspected: true, findings });

const stock: Car[] = [
  car('rimal-s5', 'رمال S5', 2022, 'sedan', 68500, 41200, 'الرياض', '#b91c3c', 'أحمر', '2.0 لتر', 1, [f('doorR', 'note', 'خدش سطحي طوله 8 سم في الباب الخلفي.')]),
  car('sarab-x7', 'سراب X7', 2021, 'suv', 112000, 66300, 'جدة', '#1e3a5f', 'كحلي', '3.5 لتر', 2, [f('front', 'note', 'الصدام الأمامي مدهون من جديد.'), f('tireFL', 'note', 'النقشة عند نصف العمر.'), f('tireFR', 'note', 'النقشة عند نصف العمر.')]),
  car('nada-gx', 'ندى GX', 2023, 'hatch', 49900, 18800, 'الدمام', '#e5e7eb', 'أبيض لؤلؤي', '1.6 لتر', 1, []),
  car('wadi-t', 'وادي T', 2019, 'pickup', 58000, 154000, 'بريدة', '#8a6d3b', 'ذهبي رملي', '2.7 لتر', 3, [f('engine', 'fault', 'تسريب زيت خفيف من غطاء المحرك.'), f('rear', 'fault', 'اعوجاج في الصدام الخلفي.'), f('cabin', 'note', 'تآكل في مقعد السائق.'), f('tireRL', 'note', 'النقشة قاربت على الانتهاء.')]),
  car('rimal-s3', 'رمال S3', 2020, 'sedan', 41500, 98700, 'المدينة المنورة', '#475569', 'رمادي', '1.6 لتر', 2, [f('glass', 'note', 'نقرة صغيرة في الزجاج الأمامي.'), f('trunk', 'fault', 'البطارية ضعيفة وتحتاج تبديلاً.')]),
  car('sarab-x3', 'سراب X3', 2022, 'suv', 79000, 37500, 'الرياض', '#f1f5f9', 'أبيض', '2.5 لتر', 1, [f('doorL', 'note', 'طعجة صغيرة بحجم العملة.')]),
  car('shihab-r', 'شهاب R', 2024, 'sedan', 96000, 9400, 'الخبر', '#111827', 'أسود', '2.0 لتر تيربو', 1, []),
  car('nada-mini', 'ندى ميني', 2018, 'hatch', 27500, 121000, 'أبها', '#2563eb', 'أزرق', '1.2 لتر', 3, [f('roof', 'note', 'بهتان في دهان السقف.'), f('cabin', 'fault', 'المكيف يبرّد بضعف.'), f('tireRR', 'fault', 'إطار متشقق يجب تبديله.')]),
  car('wadi-4x', 'وادي 4X', 2023, 'pickup', 104500, 28900, 'تبوك', '#166534', 'أخضر داكن', '4.0 لتر', 1, [f('front', 'note', 'خدوش حصى خفيفة.')]),
];

interface Drive {
  id: string;
  car: string;
  name: string;
  phone: string;
  date: string;
  slot: number;
}

/* ───────── الحسابات ───────── */
const groupScore = (c: Car, g: Group) =>
  Math.max(40, 100 - c.findings.filter((x) => zones[x.zone].group === g).reduce((sum, x) => sum + (x.level === 'fault' ? 24 : 7), 0));
const score = (c: Car) => Math.round(groupIds.reduce((sum, g) => sum + groupScore(c, g), 0) / groupIds.length);
const grade = (n: number) => (n >= 97 ? 'ممتازة' : n >= 92 ? 'جيدة جداً' : n >= 85 ? 'جيدة' : 'مقبولة');
const monthly = (amount: number, rate: number, months: number) => {
  const r = rate / 100 / 12;
  return r === 0 ? amount / months : (amount * r) / (1 - Math.pow(1 + r, -months));
};
const phoneOk = (v: string) => /^05\d{8}$/.test(v.replace(/\s/g, ''));

/* ───────── الرسوم ───────── */
const shapes: Record<Body, { body: string; glass: string }> = {
  sedan: { body: 'M8 62V50q2-9 18-11l30-3 24-18q6-4 14-4h38q9 0 16 6l20 17 24 4q12 3 12 14v7z', glass: 'M64 36 84 22q4-3 10-3h18v17zM118 19h14q7 0 12 4l16 13h-42z' },
  suv: { body: 'M10 62V40q1-8 12-9l30-3 20-16q4-4 12-4h82q9 0 13 8l11 22q12 3 12 12v12z', glass: 'M60 29 77 15q3-2 8-2h30v16zM122 13h44q5 0 8 5l6 11h-58z' },
  hatch: { body: 'M20 62V48q3-9 18-11l20-3 26-20q5-4 14-4h52q10 0 16 8l18 24q6 4 6 12v8z', glass: 'M66 34 89 17q4-3 9-3h20v20zM125 14h24q7 0 11 6l11 14h-46z' },
  pickup: { body: 'M8 62V46q2-8 16-9l26-3 20-19q4-4 11-4h38q8 0 9 9l2 18h70q6 0 6 6v18z', glass: 'M59 34 74 19q3-3 8-3h15v18zM103 16h16q5 0 6 6l1 12h-23z' },
};

function CarArt({ body, paint, label }: { body: Body; paint: string; label?: string }) {
  const shape = shapes[body];
  return (
    <svg className={m.art} viewBox="0 0 220 84" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <ellipse cx="110" cy="74" rx="104" ry="5" fill="#0f172a" opacity=".12" />
      <path d={shape.body} fill={paint} stroke="#0f172a" strokeWidth="1.5" strokeLinejoin="round" />
      <path d={shape.glass} fill="#c7d6ea" stroke="#0f172a" strokeWidth="1" />
      {[52, 170].map((x) => (
        <g key={x}>
          <circle cx={x} cy="62" r="15" fill="#0f172a" stroke="#fff" strokeWidth="2" />
          <circle cx={x} cy="62" r="6.5" fill="#cbd5e1" />
        </g>
      ))}
    </svg>
  );
}

function Mark({ level }: { level: Level }) {
  return (
    <i className={`${m.mark} ${m[level]}`} aria-hidden="true">
      <b>{levels[level].mark}</b>
    </i>
  );
}

/* ───────── بطاقة الفحص ───────── */
function Scorecard({ car: c }: { car: Car }) {
  const [zone, setZone] = useState<Zone>(c.findings[0]?.zone ?? 'engine');
  const find = (z: Zone) => c.findings.find((x) => x.zone === z);
  const levelOf = (z: Zone): Level => find(z)?.level ?? 'ok';
  const total = score(c);
  const count = (l: Level) => zoneIds.filter((z) => levelOf(z) === l).length;
  const current = find(zone);

  return (
    <section className={m.inspect} aria-label="تقرير الفحص">
      <header className={m.inspectHead}>
        <div>
          <h2>بطاقة الفحص</h2>
          <p>{fmt(zoneIds.length)} نقطة على السيارة. المس أي نقطة لقراءة ملاحظة الفاحص.</p>
        </div>
        <div className={m.total}>
          <strong className={s.num}>{total}</strong>
          <span>من 100 · {grade(total)}</span>
        </div>
      </header>
      <div className={m.inspectBody}>
        <div className={m.diagram}>
          <svg viewBox="0 0 280 520" aria-hidden="true">
            {[[34, 80], [218, 80], [34, 362], [218, 362]].map(([x, y]) => (
              <rect key={`${x}-${y}`} x={x} y={y} width="28" height="70" rx="9" fill="#020617" />
            ))}
            <path d="M140 8c48 0 86 12 90 55l6 100v220l-8 95c-6 30-44 34-88 34s-82-4-88-34l-8-95V163l6-100C54 20 92 8 140 8z" className={m.shell} />
            <path d="M74 150q66-28 132 0l-12 52H86zM86 355h108l10 45q-64 22-128 0zM68 190l14 22v132l-14 30zM212 190l-14 22v132l14 30z" className={m.pane} />
          </svg>
          {zoneIds.map((z) => (
            <button
              key={z}
              type="button"
              className={m.point}
              style={{ left: `${zones[z].x}%`, top: `${zones[z].y}%` }}
              aria-pressed={zone === z}
              aria-label={`${zones[z].label}: ${levels[levelOf(z)].label}`}
              onClick={() => setZone(z)}
            >
              <Mark level={levelOf(z)} />
            </button>
          ))}
        </div>
        <div className={s.stack}>
          <div className={m.noteBox} aria-live="polite">
            <div className={s.row}>
              <Mark level={levelOf(zone)} />
              <h3>{zones[zone].label}</h3>
              <span className={m.levelText}>{levels[levelOf(zone)].label}</span>
            </div>
            <p>{current?.text ?? zones[zone].ok}</p>
          </div>
          <ul className={m.legend}>
            {(Object.keys(levels) as Level[]).map((l) => (
              <li key={l}>
                <Mark level={l} /> {levels[l].label} <span className={s.num}>{count(l)}</span>
              </li>
            ))}
          </ul>
          <ul className={m.grades}>
            {groupIds.map((g) => (
              <li key={g}>
                <span>{groups[g]}</span>
                <div className={m.gauge} aria-hidden="true">
                  <i style={{ transform: `scaleX(${groupScore(c, g) / 100})` }} />
                </div>
                <strong className={s.num}>{groupScore(c, g)}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ───────── حاسبة التمويل ───────── */
function Finance({ price }: { price: number }) {
  const [down, setDown] = useState(20);
  const [months, setMonths] = useState(48);
  const [rate, setRate] = useState(4.5);
  const loan = price * (1 - down / 100);
  const pay = monthly(loan, rate, months);
  return (
    <section className={m.panel} aria-label="حاسبة التمويل">
      <h2>حاسبة التمويل</h2>
      <label className={m.range}>
        <span>
          الدفعة الأولى <b>{down}% · {sar(Math.round((price * down) / 100))}</b>
        </span>
        <input type="range" min={0} max={60} step={5} value={down} onChange={(e) => setDown(Number(e.target.value))} />
      </label>
      <div className={m.chips} role="group" aria-label="مدة التمويل بالأشهر">
        {[12, 24, 36, 48, 60].map((n) => (
          <button key={n} type="button" aria-pressed={months === n} onClick={() => setMonths(n)}>
            {n} شهراً
          </button>
        ))}
      </div>
      <label className={m.range}>
        <span>
          هامش الربح السنوي المفترض <b className={s.num}>{rate.toFixed(1)}%</b>
        </span>
        <input type="range" min={2} max={9} step={0.5} value={rate} onChange={(e) => setRate(Number(e.target.value))} />
      </label>
      <div className={m.pay}>
        <span>القسط الشهري التقريبي</span>
        <strong>{sar(Math.round(pay))}</strong>
        <small>
          إجمالي ما تدفعه {sar(Math.round(pay * months + price - loan))}. تقدير للتوضيح وليس عرض تمويل.
        </small>
      </div>
    </section>
  );
}

/* ───────── حجز تجربة القيادة ───────── */
const slots = [600, 720, 960, 1080, 1200];

function Booking({ car: c, taken, onClose, onSave }: { car: Car; taken: Drive[]; onClose: () => void; onSave: (d: Drive) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState(addDays(todayIso(), 1));
  const [slot, setSlot] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const busy = (t: number) => taken.some((d) => d.car === c.id && d.date === date && d.slot === t);
  const errors = {
    name: name.trim().length < 3 ? 'اكتب اسمك (3 أحرف على الأقل).' : '',
    phone: phoneOk(phone) ? '' : 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام.',
    date: date > todayIso() && date <= addDays(todayIso(), 30) ? '' : 'اختر يوماً خلال الثلاثين يوماً القادمة.',
    slot: slot === null || busy(slot) ? 'اختر وقتاً متاحاً.' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean) || slot === null) return;
    run(() => onSave({ id: uid(), car: c.id, name: name.trim(), phone: phone.replace(/\s/g, ''), date, slot }));
  };
  return (
    <Dialog title={`تجربة قيادة ${c.name}`} onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}>
          الاسم
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} autoComplete="off" />
          {tried && errors.name && <span className={m.error}>{errors.name}</span>}
        </label>
        <label className={s.field}>
          رقم الجوال
          <input className={s.input} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !!errors.phone} autoComplete="off" />
          {tried && errors.phone && <span className={m.error}>{errors.phone}</span>}
        </label>
        <label className={s.field}>
          اليوم
          <input className={s.input} type="date" min={addDays(todayIso(), 1)} max={addDays(todayIso(), 30)} value={date} onChange={(e) => setDate(e.target.value)} />
          {tried && errors.date && <span className={m.error}>{errors.date}</span>}
        </label>
        <div className={m.chips} role="group" aria-label="الوقت">
          {slots.map((t) => (
            <button key={t} type="button" disabled={busy(t)} aria-pressed={slot === t} onClick={() => setSlot(t)}>
              {timeLabel(t)}{busy(t) && ' (محجوز)'}
            </button>
          ))}
        </div>
        {tried && errors.slot && <span className={m.error}>{errors.slot}</span>}
        <button type="submit" className={s.btnPrimary} disabled={pending}>
          {pending ? 'يجري الحجز…' : 'احجز الموعد'}
        </button>
      </form>
    </Dialog>
  );
}

/* ───────── بطاقة سيارة ───────── */
interface PickProps {
  compare: string[];
  saved: string[];
  toggleCompare: (id: string) => void;
  toggleSaved: (id: string) => void;
}

function CarCard({ car: c, href, go, compare, saved, toggleCompare, toggleSaved }: PickProps & { car: Car; href: Href; go: Go }) {
  return (
    <li className={m.card}>
      <div className={m.cardArt}>
        <CarArt body={c.body} paint={c.paint} />
        {c.inspected ? (
          <span className={m.stamp} aria-label={`درجة الفحص ${score(c)} من 100`} role="img">
            <b className={s.num}>{score(c)}</b>
            <small>الفحص</small>
          </span>
        ) : (
          <span className={m.pendingTag}>بانتظار الفحص</span>
        )}
      </div>
      <Link to={href('car', c.id)} go={() => go('car', c.id)} className={m.cardTitle}>
        {c.name} <span className={s.num}>{c.year}</span>
      </Link>
      <p className={m.meta}>
        <span className={s.num}>{fmt(c.km)}</span> كم، {c.city}، {bodies[c.body]}
      </p>
      <strong className={m.price}>{sar(c.price)}</strong>
      <div className={m.cardActions}>
        <button type="button" className={m.toggle} aria-pressed={compare.includes(c.id)} onClick={() => toggleCompare(c.id)}>
          <Icon name={compare.includes(c.id) ? 'check' : 'plus'} size={16} />
          {compare.includes(c.id) ? 'في المقارنة' : 'قارن'}
        </button>
        <button type="button" className={m.toggle} aria-pressed={saved.includes(c.id)} onClick={() => toggleSaved(c.id)}>
          <Icon name="heart" size={16} />
          {saved.includes(c.id) ? 'محفوظة' : 'احفظ'}
        </button>
      </div>
    </li>
  );
}

/* ───────── التصفح ───────── */
function Browse({ cars, href, go, ...pick }: PickProps & { cars: Car[]; href: Href; go: Go }) {
  const [q, setQ] = useState('');
  const [body, setBody] = useState<Body | 'all'>('all');
  const [city, setCity] = useState('all');
  const [max, setMax] = useState(150000);
  const [sort, setSort] = useState('score');
  const list = cars
    .filter((c) => (body === 'all' || c.body === body) && (city === 'all' || c.city === city) && c.price <= max)
    .filter((c) => `${c.name} ${c.year} ${c.paintName}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (sort === 'price' ? a.price - b.price : sort === 'km' ? a.km - b.km : (b.inspected ? score(b) : 0) - (a.inspected ? score(a) : 0)));
  const reset = () => {
    setQ('');
    setBody('all');
    setCity('all');
    setMax(150000);
  };
  return (
    <>
      <section className={m.hero}>
        <h1>اعرف حال السيارة قبل أن تراها</h1>
        <p>كل سيارة مفحوصة تأتي ببطاقة درجات ومواضع ملاحظاتها على رسمها.</p>
        <label className={m.search}>
          <Icon name="search" />
          <span className={m.hidden}>ابحث بالطراز أو السنة أو اللون</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث: رمال، 2022، أبيض" />
        </label>
      </section>
      <div className={m.filters}>
        <div className={m.chips} role="group" aria-label="نوع الهيكل">
          {(['all', ...Object.keys(bodies)] as (Body | 'all')[]).map((b) => (
            <button key={b} type="button" aria-pressed={body === b} onClick={() => setBody(b)}>
              {b === 'all' ? 'الكل' : bodies[b]}
            </button>
          ))}
        </div>
        <label className={s.field}>
          المدينة
          <select className={s.input} value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="all">كل المدن</option>
            {[...new Set(cars.map((c) => c.city))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className={m.range}>
          <span>أعلى سعر <b>{sar(max)}</b></span>
          <input type="range" min={20000} max={150000} step={5000} value={max} onChange={(e) => setMax(Number(e.target.value))} />
        </label>
        <label className={s.field}>
          الترتيب
          <select className={s.input} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="score">الأعلى في الفحص</option>
            <option value="price">الأقل سعراً</option>
            <option value="km">الأقل ممشى</option>
          </select>
        </label>
      </div>
      <p className={m.count} role="status">
        {list.length ? arCount(list.length, 'سيارة واحدة', 'سيارتان', 'سيارات', 'سيارة') : 'لا نتائج'}
      </p>
      {list.length ? (
        <ul className={m.grid}>
          {list.map((c) => (
            <CarCard key={c.id} car={c} href={href} go={go} {...pick} />
          ))}
        </ul>
      ) : (
        <Empty
          icon="search"
          title="لا سيارة تطابق بحثك"
          hint="وسّع السعر أو امسح الكلمات."
          action={<button type="button" className={s.btnPrimary} onClick={reset}>امسح البحث والمرشحات</button>}
        />
      )}
    </>
  );
}

/* ───────── صفحة السيارة ───────── */
function CarPage({ car: c, href, go, drives, onBook, compare, saved, toggleCompare, toggleSaved }: PickProps & { car: Car; href: Href; go: Go; drives: Drive[]; onBook: () => void }) {
  const mine = drives.filter((d) => d.car === c.id);
  return (
    <div className={m.page}>
      <Link to={href('browse')} go={() => go('browse')} className={m.back}>
        <Icon name="arrowR" size={16} /> كل السيارات
      </Link>
      <div className={m.carHead}>
        <div className={m.showroom}>
          <CarArt body={c.body} paint={c.paint} label={`رسم ${c.name} بلون ${c.paintName}`} />
        </div>
        <div className={s.stack}>
          <h1>{c.name} <span className={s.num}>{c.year}</span></h1>
          <strong className={m.bigPrice}>{sar(c.price)}</strong>
          <small className={m.meta}>شامل ضريبة القيمة المضافة 15% بمبلغ {sar(Math.round(c.price - c.price / 1.15))}</small>
          <dl className={m.specs}>
            <div><dt>الممشى</dt><dd><span className={s.num}>{fmt(c.km)}</span> كم</dd></div>
            <div><dt>المحرك</dt><dd>{c.engine}</dd></div>
            <div><dt>الناقل</dt><dd>{c.gear}</dd></div>
            <div><dt>اللون</dt><dd>{c.paintName}</dd></div>
            <div><dt>المدينة</dt><dd>{c.city}</dd></div>
            <div><dt>الملاك السابقون</dt><dd><span className={s.num}>{c.owners}</span></dd></div>
          </dl>
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} onClick={onBook}>احجز تجربة قيادة</button>
            <button type="button" className={m.toggle} aria-pressed={compare.includes(c.id)} onClick={() => toggleCompare(c.id)}>
              {compare.includes(c.id) ? 'في المقارنة' : 'أضف للمقارنة'}
            </button>
            <button type="button" className={m.toggle} aria-pressed={saved.includes(c.id)} onClick={() => toggleSaved(c.id)}>
              {saved.includes(c.id) ? 'محفوظة' : 'احفظ'}
            </button>
          </div>
          {mine.length > 0 && (
            <p className={m.booked}>
              <Icon name="check" size={16} />
              <span>موعدك: {gDate(mine[0].date)} الساعة {timeLabel(mine[0].slot)}.</span>
              <Link to={href('mine')} go={() => go('mine')}>إدارة المواعيد</Link>
            </p>
          )}
        </div>
      </div>
      {c.inspected ? (
        <Scorecard car={c} />
      ) : (
        <Empty icon="shield" title="لم تُفحص بعد" hint="إعلان من بائع فرد. اطلب الفحص قبل الشراء." />
      )}
      <Finance price={c.price} />
    </div>
  );
}

/* ───────── المقارنة ───────── */
function Compare({ cars, ids, href, go, remove, add }: { cars: Car[]; ids: string[]; href: Href; go: Go; remove: (id: string) => void; add: (id: string) => void }) {
  const picked = ids.map((id) => cars.find((c) => c.id === id)).filter((c): c is Car => !!c);
  const low = Math.min(...picked.map((c) => c.price));
  const lowKm = Math.min(...picked.map((c) => c.km));
  const inspected = picked.filter((c) => c.inspected);
  const top = Math.max(...inspected.map(score));
  const best = (on: boolean) => (on && picked.length > 1 ? <em className={m.best}>الأفضل</em> : null);
  return (
    <div className={m.page}>
      <h1>قارن حتى ثلاث سيارات</h1>
      {picked.length < 3 && (
        <label className={`${s.field} ${m.adder}`}>
          أضف سيارة
          <select className={s.input} value="" onChange={(e) => e.target.value && add(e.target.value)}>
            <option value="">اختر من المعرض</option>
            {cars.filter((c) => !ids.includes(c.id)).map((c) => (
              <option key={c.id} value={c.id}>{c.name} {c.year}</option>
            ))}
          </select>
        </label>
      )}
      {picked.length === 0 ? (
        <Empty icon="swap" title="المقارنة فارغة" hint="اختر من القائمة أو من صفحة السيارات." action={<Link to={href('browse')} go={() => go('browse')} className={s.btnPrimary}>تصفح السيارات</Link>} />
      ) : (
        <div className={m.scroller} tabIndex={0} role="region" aria-label="جدول المقارنة">
          <table className={m.table}>
            <thead>
              <tr>
                <th scope="col"><span className={m.hidden}>البند</span></th>
                {picked.map((c) => (
                  <th scope="col" key={c.id}>
                    <CarArt body={c.body} paint={c.paint} />
                    <Link to={href('car', c.id)} go={() => go('car', c.id)}>{c.name} {c.year}</Link>
                    <button type="button" className={m.toggle} onClick={() => remove(c.id)} aria-label={`أزل ${c.name} من المقارنة`}>
                      <Icon name="x" size={14} /> إزالة
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row">السعر</th>{picked.map((c) => <td key={c.id}>{sar(c.price)} {best(c.price === low)}</td>)}</tr>
              <tr><th scope="row">قسط 48 شهراً</th>{picked.map((c) => <td key={c.id}>{sar(Math.round(monthly(c.price * 0.8, 4.5, 48)))}</td>)}</tr>
              <tr><th scope="row">الممشى</th>{picked.map((c) => <td key={c.id}><span className={s.num}>{fmt(c.km)}</span> كم {best(c.km === lowKm)}</td>)}</tr>
              <tr><th scope="row">درجة الفحص</th>{picked.map((c) => <td key={c.id}>{c.inspected ? <><span className={s.num}>{score(c)}</span> {best(score(c) === top)}</> : 'لم تُفحص'}</td>)}</tr>
              {groupIds.map((g) => (
                <tr key={g}><th scope="row">{groups[g]}</th>{picked.map((c) => <td key={c.id} className={s.num}>{c.inspected ? groupScore(c, g) : '—'}</td>)}</tr>
              ))}
              <tr><th scope="row">المحرك</th>{picked.map((c) => <td key={c.id}>{c.engine}</td>)}</tr>
              <tr><th scope="row">المدينة</th>{picked.map((c) => <td key={c.id}>{c.city}</td>)}</tr>
            </tbody>
          </table>
          <p className={m.meta}>القسط بدفعة أولى 20% وهامش مفترض 4.5%.</p>
        </div>
      )}
    </div>
  );
}

/* ───────── معالج بيع السيارة ───────── */
const basePrice: Record<Body, number> = { sedan: 82000, suv: 118000, hatch: 58000, pickup: 105000 };
const conditions = [
  { id: 'great', label: 'ممتازة', hint: 'لا حوادث ولا أعطال', k: 1.05 },
  { id: 'good', label: 'جيدة', hint: 'خدوش بسيطة وصيانة منتظمة', k: 0.96 },
  { id: 'fair', label: 'تحتاج عناية', hint: 'أعطال أو دهان متعدد', k: 0.83 },
] as const;
const paints = [['أبيض', '#f1f5f9'], ['أسود', '#111827'], ['رمادي', '#64748b'], ['أحمر', '#b91c3c'], ['أزرق', '#2563eb']] as const;
const cities = ['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها', 'تبوك'];
const steps = ['السيارة', 'الاستخدام', 'التقدير'];

function Sell({ publish }: { publish: (c: Car) => void }) {
  const thisYear = new Date().getFullYear();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [body, setBody] = useState<Body>('sedan');
  const [year, setYear] = useState(thisYear - 4);
  const [km, setKm] = useState('');
  const [city, setCity] = useState(cities[0]);
  const [paint, setPaint] = useState(0);
  const [cond, setCond] = useState<(typeof conditions)[number]['id']>('good');
  const [asking, setAsking] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const kmValue = Number(km);
  const k = conditions.find((c) => c.id === cond)!.k;
  const estimate = Math.round((basePrice[body] * Math.pow(0.91, thisYear - year) * Math.max(0.65, 1 - kmValue / 600000) * k) / 500) * 500;
  const nameError = name.trim().length < 2 ? 'اكتب اسم الطراز.' : '';
  const kmError = km === '' || !Number.isFinite(kmValue) || kmValue < 0 || kmValue > 600000 ? 'أدخل الممشى بين 0 و 600,000 كم.' : '';
  const price = asking === '' ? estimate : Number(asking);
  const priceError = !(price >= 5000 && price <= 500000) ? 'السعر بين 5,000 و 500,000 ر.س.' : '';

  const next = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if ((step === 0 && nameError) || (step === 1 && kmError)) return;
    if (step < 2) {
      setTried(false);
      setStep(step + 1);
      return;
    }
    if (priceError) return;
    run(() =>
      publish({
        id: `mine-${uid()}`, name: name.trim(), year, body, price, km: kmValue, city,
        paint: paints[paint][1], paintName: paints[paint][0], gear: 'أوتوماتيك', engine: 'غير محدد', owners: 1, inspected: false, findings: [],
      }),
    );
  };

  return (
    <div className={`${m.page} ${m.narrow}`}>
      <h1>كم تساوي سيارتك؟</h1>
      <ol className={m.steps}>
        {steps.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className={i < step ? m.done : undefined}>
            <b className={s.num}>{i + 1}</b> {label}
          </li>
        ))}
      </ol>
      <form className={m.panel} onSubmit={next} noValidate>
        {step === 0 && (
          <>
            <label className={s.field}>
              اسم الطراز
              <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: رمال S5" aria-invalid={tried && !!nameError} />
              {tried && nameError && <span className={m.error}>{nameError}</span>}
            </label>
            <div className={m.bodyPick} role="group" aria-label="نوع الهيكل">
              {(Object.keys(bodies) as Body[]).map((b) => (
                <button key={b} type="button" aria-pressed={body === b} onClick={() => setBody(b)}>
                  <CarArt body={b} paint="#cbd5e1" />
                  {bodies[b]}
                </button>
              ))}
            </div>
            <label className={s.field}>
              سنة الصنع
              <select className={s.input} value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {Array.from({ length: 15 }, (_, i) => thisYear - i).map((y) => <option key={y}>{y}</option>)}
              </select>
            </label>
          </>
        )}
        {step === 1 && (
          <>
            <label className={s.field}>
              الممشى بالكيلومتر
              <input className={s.input} inputMode="numeric" dir="ltr" value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!kmError} />
              {tried && kmError && <span className={m.error}>{kmError}</span>}
            </label>
            <label className={s.field}>
              المدينة
              <select className={s.input} value={city} onChange={(e) => setCity(e.target.value)}>
                {cities.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className={s.field}>
              اللون
              <select className={s.input} value={paint} onChange={(e) => setPaint(Number(e.target.value))}>
                {paints.map(([label], i) => <option key={label} value={i}>{label}</option>)}
              </select>
            </label>
            <div className={m.conds} role="group" aria-label="حالة السيارة">
              {conditions.map((c) => (
                <button key={c.id} type="button" aria-pressed={cond === c.id} onClick={() => setCond(c.id)}>
                  <b>{c.label}</b>
                  <small>{c.hint}</small>
                </button>
              ))}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <CarArt body={body} paint={paints[paint][1]} label={`${name} ${year}`} />
            <div className={m.pay}>
              <span>النطاق المتوقع لسعر {name.trim()} {year}</span>
              <strong>{sar(Math.round((estimate * 0.93) / 500) * 500)} إلى {sar(Math.round((estimate * 1.07) / 500) * 500)}</strong>
              <small>تقدير تقريبي من السنة والممشى والحالة، وليس تقييماً معتمداً.</small>
            </div>
            <label className={s.field}>
              سعرك المطلوب
              <input className={s.input} inputMode="numeric" dir="ltr" value={asking} placeholder={String(estimate)} onChange={(e) => setAsking(e.target.value.replace(/\D/g, ''))} aria-invalid={!!asking && !!priceError} />
              {priceError && (asking || tried) && <span className={m.error}>{priceError}</span>}
            </label>
          </>
        )}
        <div className={s.spread}>
          <button type="button" className={s.btn} disabled={step === 0 || pending} onClick={() => setStep(step - 1)}>السابق</button>
          <button type="submit" className={s.btnPrimary} disabled={pending}>
            {step < 2 ? 'التالي' : pending ? 'يجري النشر…' : 'انشر الإعلان'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ───────── سياراتي ───────── */
function Mine({ cars, drives, listings, href, go, cancel, unlist, ...pick }: PickProps & {
  cars: Car[]; drives: Drive[]; listings: Car[]; href: Href; go: Go; cancel: (d: Drive) => void; unlist: (c: Car) => void;
}) {
  const savedCars = cars.filter((c) => pick.saved.includes(c.id));
  return (
    <div className={m.page}>
      <h1>مساحتي</h1>
      <section className={m.panel}>
        <h2>مواعيد تجربة القيادة</h2>
        {drives.length === 0 && <Empty icon="calendar" title="لا مواعيد بعد" hint="افتح صفحة سيارة واحجز وقتاً." />}
        <ul className={m.rows}>
          {drives.map((d) => {
            const c = cars.find((x) => x.id === d.car);
            return (
              <li key={d.id}>
                <div className={s.grow}>
                  {c ? <Link to={href('car', c.id)} go={() => go('car', c.id)}>{c.name} {c.year}</Link> : <b>إعلان محذوف</b>}
                  <p className={m.meta}>{gDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(d.slot)}، باسم {d.name}</p>
                </div>
                <button type="button" className={s.btn} onClick={() => cancel(d)}>ألغِ الموعد</button>
              </li>
            );
          })}
        </ul>
      </section>
      <section className={m.panel}>
        <h2>إعلاناتي</h2>
        {listings.length === 0 && (
          <Empty icon="tag" title="لم تنشر إعلاناً" action={<Link to={href('sell')} go={() => go('sell')} className={s.btnPrimary}>قدّر سيارتك</Link>} />
        )}
        <ul className={m.rows}>
          {listings.map((c) => (
            <li key={c.id}>
              <div className={s.grow}>
                <Link to={href('car', c.id)} go={() => go('car', c.id)}>{c.name} {c.year}</Link>
                <p className={m.meta}>{sar(c.price)}، بانتظار الفحص</p>
              </div>
              <button type="button" className={s.btnDanger} onClick={() => unlist(c)}>احذف الإعلان</button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>السيارات المحفوظة</h2>
        {savedCars.length ? (
          <ul className={m.grid}>
            {savedCars.map((c) => <CarCard key={c.id} car={c} href={href} go={go} {...pick} />)}
          </ul>
        ) : (
          <Empty icon="heart" title="لا سيارات محفوظة" hint="اضغط «احفظ» على أي سيارة." />
        )}
      </section>
    </div>
  );
}

/* ───────── التطبيق ───────── */
const nav: { id: Page; label: string }[] = [
  { id: 'browse', label: 'السيارات' },
  { id: 'compare', label: 'المقارنة' },
  { id: 'sell', label: 'بع سيارتك' },
  { id: 'mine', label: 'مساحتي' },
];

export default function Maarid() {
  const { page, param, go, href } = useRoute('maarid', pages, pages[0]);
  const [compare, setCompare] = usePersisted<string[]>('maarid:compare', []);
  const [saved, setSaved] = usePersisted<string[]>('maarid:saved', []);
  const [drives, setDrives] = usePersisted<Drive[]>('maarid:drives', []);
  const [listings, setListings] = usePersisted<Car[]>('maarid:listings', []);
  const [booking, setBooking] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Car | null>(null);
  const [toast, show] = useToast();
  const cars = [...listings, ...stock];
  const current = page === 'car' ? cars.find((c) => c.id === param) : undefined;
  const bookingCar = cars.find((c) => c.id === booking);

  const title = current ? current.name : page === 'car' ? 'سيارة غير موجودة' : nav.find((n) => n.id === page)!.label;
  useTitle(`${title} — معرض`);

  const addCompare = (id: string) => {
    if (compare.length >= 3) return show('المقارنة تتسع لثلاث سيارات. أزل واحدة أولاً.', 'err');
    setCompare([...compare, id]);
  };
  const pick: PickProps = {
    compare,
    saved,
    toggleCompare: (id) => (compare.includes(id) ? setCompare(compare.filter((x) => x !== id)) : addCompare(id)),
    toggleSaved: (id) => setSaved(saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id]),
  };

  return (
    <div className={m.theme}>
      <header className={m.top}>
        <Link to={href('browse')} go={() => go('browse')} className={m.logo}>
          <Icon name="car" size={24} /> معرض
        </Link>
        <nav aria-label="أقسام الموقع">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              {n.label}
              {n.id === 'compare' && compare.length > 0 && <b className={s.num}>{compare.length}</b>}
            </Link>
          ))}
        </nav>
      </header>
      <main className={m.main}>
        {page === 'browse' && <Browse cars={cars} href={href} go={go} {...pick} />}
        {page === 'car' &&
          (current ? (
            <CarPage key={current.id} car={current} href={href} go={go} drives={drives} onBook={() => setBooking(current.id)} {...pick} />
          ) : (
            <>
              <h1 className={m.hidden}>سيارة غير موجودة</h1>
              <Empty icon="car" title="هذه السيارة غير موجودة" hint="ربما حُذف الإعلان." action={<Link to={href('browse')} go={() => go('browse')} className={s.btnPrimary}>عد إلى السيارات</Link>} />
            </>
          ))}
        {page === 'compare' && <Compare cars={cars} ids={compare} href={href} go={go} add={addCompare} remove={pick.toggleCompare} />}
        {page === 'sell' && (
          <Sell
            publish={(c) => {
              setListings([c, ...listings]);
              show('نُشر إعلانك');
              go('car', c.id);
            }}
          />
        )}
        {page === 'mine' && (
          <Mine
            cars={cars} drives={drives} listings={listings} href={href} go={go} {...pick}
            cancel={(d) => {
              setDrives(drives.filter((x) => x.id !== d.id));
              show('أُلغي الموعد');
            }}
            unlist={setRemoving}
          />
        )}
      </main>
      {bookingCar && (
        <Booking
          car={bookingCar}
          taken={drives}
          onClose={() => setBooking(null)}
          onSave={(d) => {
            setDrives([...drives, d]);
            setBooking(null);
            show('حُجز موعد تجربة القيادة');
          }}
        />
      )}
      {removing && (
        <Dialog title="حذف الإعلان" onClose={() => setRemoving(null)}>
          <p>سيُحذف إعلان {removing.name} ومواعيده. لا يمكن التراجع.</p>
          <div className={s.row}>
            <button type="button" className={s.btn} onClick={() => setRemoving(null)}>أبقه</button>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                setListings(listings.filter((c) => c.id !== removing.id));
                setDrives(drives.filter((d) => d.car !== removing.id));
                setCompare(compare.filter((x) => x !== removing.id));
                setSaved(saved.filter((x) => x !== removing.id));
                setRemoving(null);
                show('حُذف الإعلان');
              }}
            >
              احذف الإعلان
            </button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
