import '@fontsource/noto-kufi-arabic/400.css';
import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/800.css';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Avatar, Dialog, Link, s, Tag, Toast } from '../ui';
import x from './mishwar.module.css';

/* ───────── البيانات التجريبية ───────── */
interface Pt {
  x: number;
  y: number;
}
interface Spot extends Pt {
  id: string;
  name: string;
  area: string;
}

/* كل المواقع على تقاطعات شبكة الخريطة */
const spots: Spot[] = [
  { id: 'olaya', name: 'شارع العليا العام', area: 'حي العليا', x: 200, y: 290 },
  { id: 'malqa', name: 'شارع وادي هجر', area: 'حي الملقا', x: 40, y: 50 },
  { id: 'sahafa', name: 'المجمع التجاري الشمالي', area: 'حي الصحافة', x: 120, y: 130 },
  { id: 'yasmin', name: 'شارع القادسية', area: 'حي الياسمين', x: 280, y: 50 },
  { id: 'airport', name: 'مطار الرياض، الصالة 5', area: 'طريق المطار', x: 360, y: 50 },
  { id: 'garden', name: 'حديقة الورود', area: 'حي الورود', x: 200, y: 130 },
  { id: 'nakheel', name: 'ممشى النخيل', area: 'حي النخيل', x: 120, y: 210 },
  { id: 'rawdah', name: 'شارع خالد بن الوليد', area: 'حي الروضة', x: 360, y: 210 },
  { id: 'sulaimania', name: 'أبراج الأعمال', area: 'حي السليمانية', x: 280, y: 290 },
  { id: 'hospital', name: 'المجمع الطبي', area: 'حي أم الحمام', x: 40, y: 290 },
  { id: 'station', name: 'محطة القطار', area: 'حي الملز', x: 360, y: 370 },
  { id: 'souq', name: 'سوق الزل', area: 'وسط المدينة', x: 120, y: 450 },
  { id: 'diplomatic', name: 'ساحة الكندي', area: 'الحي الدبلوماسي', x: 40, y: 450 },
];
const spotById = (id: string) => spots.find((p) => p.id === id) ?? spots[0];
const suggested = ['airport', 'station', 'souq', 'sahafa', 'hospital', 'garden'];

const classes = [
  { id: 'eco', name: 'اقتصادي', note: 'سيارة صغيرة، 4 مقاعد', base: 8, perKm: 1.9, eta: 4 },
  { id: 'comfort', name: 'مريح', note: 'سيدان حديثة بمساحة أوسع', base: 12, perKm: 2.6, eta: 6 },
  { id: 'family', name: 'عائلي', note: 'حتى 6 ركاب وحقائب', base: 16, perKm: 3.2, eta: 8 },
  { id: 'premium', name: 'فاخر', note: 'سيارة راقية وسائق مميز', base: 24, perKm: 4.4, eta: 9 },
] as const;
type ClassId = (typeof classes)[number]['id'];
const classById = (id: ClassId) => classes.find((c) => c.id === id) ?? classes[0];

const drivers = [
  { name: 'سلطان العتيبي', car: 'سيدان بيضاء 2025', plate: 'ح ك ل 4821', score: '4.9', mobile: '0551234870' },
  { name: 'ماجد القحطاني', car: 'سيدان رمادية 2024', plate: 'ن ق ر 1936', score: '4.8', mobile: '0509871244' },
  { name: 'فيصل الدوسري', car: 'عائلية سوداء 2025', plate: 'د س ط 7205', score: '4.9', mobile: '0563340918' },
];

type Pay = 'wallet' | 'card' | 'cash';
const payments: { id: Pay; label: string; note: string; icon: IconName }[] = [
  { id: 'wallet', label: 'المحفظة', note: 'يُخصم من رصيدك عند الوصول', icon: 'wallet' },
  { id: 'card', label: 'بطاقة تنتهي بـ 3318', note: 'بطاقة تجريبية', icon: 'card' },
  { id: 'cash', label: 'نقداً', note: 'تدفع للسائق', icon: 'money' },
];
const payLabel = (p: Pay) => payments.find((m) => m.id === p)?.label ?? '';

type Phase = 'searching' | 'coming' | 'arrived' | 'trip' | 'rating';
interface Ride {
  id: string;
  from: string;
  to: string;
  classId: ClassId;
  fare: number;
  pay: Pay;
  driver: number;
  pin: string;
  phase: Phase;
  p: number;
}
interface Trip {
  id: string;
  date: string;
  minutes: number;
  from: string;
  to: string;
  classId: ClassId;
  fare: number;
  pay: Pay;
  driver: number;
  status: 'done' | 'cancelled';
  fee: number;
  rating: number;
  tip: number;
  tags: string[];
}
interface Money {
  id: string;
  title: string;
  amount: number;
  date: string;
}
interface Saved {
  id: string;
  kind: 'home' | 'work' | 'other';
  name: string;
  spot: string;
}

const t0 = todayIso();
const seedTrips: Trip[] = [
  { id: 'msh-4107', date: addDays(t0, -1), minutes: 1095, from: 'sulaimania', to: 'malqa', classId: 'comfort', fare: 41, pay: 'wallet', driver: 0, status: 'done', fee: 0, rating: 5, tip: 5, tags: ['قيادة هادئة'] },
  { id: 'msh-4066', date: addDays(t0, -3), minutes: 455, from: 'malqa', to: 'sulaimania', classId: 'eco', fare: 29, pay: 'wallet', driver: 1, status: 'done', fee: 0, rating: 0, tip: 0, tags: [] },
  { id: 'msh-3981', date: addDays(t0, -6), minutes: 1270, from: 'sahafa', to: 'olaya', classId: 'eco', fare: 22, pay: 'card', driver: 2, status: 'cancelled', fee: 5, rating: 0, tip: 0, tags: [] },
  { id: 'msh-3902', date: addDays(t0, -12), minutes: 340, from: 'malqa', to: 'airport', classId: 'family', fare: 45, pay: 'cash', driver: 2, status: 'done', fee: 0, rating: 4, tip: 0, tags: ['سيارة نظيفة'] },
];
const seedMoney: Money[] = [
  { id: 'm4', title: 'إكرامية السائق', amount: -5, date: addDays(t0, -1) },
  { id: 'm3', title: 'رحلة إلى حي الملقا', amount: -41, date: addDays(t0, -1) },
  { id: 'm2', title: 'رحلة إلى حي السليمانية', amount: -29, date: addDays(t0, -3) },
  { id: 'm0', title: 'رسوم إلغاء رحلة', amount: -5, date: addDays(t0, -6) },
  { id: 'm1', title: 'شحن المحفظة', amount: 200, date: addDays(t0, -9) },
];
const seedSaved: Saved[] = [
  { id: 'home', kind: 'home', name: 'المنزل', spot: 'malqa' },
  { id: 'work', kind: 'work', name: 'العمل', spot: 'sulaimania' },
  { id: 'parents', kind: 'other', name: 'بيت الوالدين', spot: 'rawdah' },
];
const kindIcon: Record<Saved['kind'], IconName> = { home: 'home', work: 'briefcase', other: 'pin' };

/* ───────── هندسة الطريق ───────── */
function route(a: Pt, b: Pt): Pt[] {
  const mid = 40 + 80 * Math.round(((a.x + b.x) / 2 - 40) / 80);
  const pts = [a, { x: mid, y: a.y }, { x: mid, y: b.y }, b];
  return pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
}
const span = (a: Pt, b: Pt) => Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
const pathLength = (pts: Pt[]) => pts.slice(1).reduce((sum, p, i) => sum + span(pts[i], p), 0);
const kmOf = (from: string, to: string) => Math.max(1, pathLength(route(spotById(from), spotById(to))) * 0.028);
const fareOf = (classId: ClassId, from: string, to: string) => {
  const c = classById(classId);
  return Math.max(12, Math.round(c.base + c.perKm * kmOf(from, to)));
};
const tripMinutes = (from: string, to: string) => Math.round(kmOf(from, to) * 1.6 + 3);
/** A count with its noun in the right Arabic form; 1 and 2 are words, so they carry no digit. */
const counted = (n: number, one: string, two: string, few: string, many: string) =>
  n === 1 || n === 2 ? arCount(n, one, two, few, many) : <><span className={s.num}>{n}</span> {n % 100 >= 3 && n % 100 <= 10 ? few : many}</>;
const approachStart = (p: Pt): Pt => ({ x: p.x > 200 ? p.x - 160 : p.x + 160, y: p.y > 250 ? p.y - 80 : p.y + 80 });

function pointAt(pts: Pt[], t: number) {
  let left = pathLength(pts) * Math.min(1, Math.max(0, t));
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = span(a, b);
    if (left <= len || i === pts.length - 1) {
      const k = len ? left / len : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    }
    left -= len;
  }
  return { ...pts[0], angle: 0 };
}

const durations: Partial<Record<Phase, number>> = { searching: 3500, coming: 14000, trip: 20000 };
const cancelFee = (r: Ride) => (r.phase === 'arrived' ? 10 : r.phase === 'coming' && r.p >= 0.35 ? 5 : 0);
const hashOf = (v: string) => [...v].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100_003, 7);
const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

/* ───────── الخريطة ───────── */
const gridIndex = Array.from({ length: 17 }, (_, i) => i - 6);
const city = (
  <g aria-hidden="true">
    <rect x={-700} y={-700} width={1800} height={1900} className={x.road} />
    {gridIndex.flatMap((i) =>
      gridIndex.map((j) => {
        const left = 49 + i * 80;
        const top = 59 + j * 80;
        const kind = Math.abs(i * 7 + j * 13 + i * j) % 11;
        const key = `${i}:${j}`;
        if (kind === 0)
          return (
            <g key={key}>
              <rect x={left} y={top} width={62} height={62} rx={10} className={x.park} />
              <circle cx={left + 18} cy={top + 20} r={8} className={x.tree} />
              <circle cx={left + 42} cy={top + 40} r={11} className={x.tree} />
            </g>
          );
        if (kind % 3 === 1)
          return (
            <g key={key} className={x.block}>
              <rect x={left} y={top} width={28} height={62} rx={5} />
              <rect x={left + 34} y={top} width={28} height={28} rx={5} />
              <rect x={left + 34} y={top + 34} width={28} height={28} rx={5} />
            </g>
          );
        return <rect key={key} x={left} y={top} width={62} height={62} rx={7} className={x.block} />;
      }),
    )}
    <path d="M-500 640 C -180 560 -40 420 70 400 S 260 330 330 240 S 500 60 900 -40" className={x.wadi} />
    <path d="M-700 210 H1100 M200 -700 V1200" className={x.avenue} />
  </g>
);

function Car({ at }: { at: { x: number; y: number; angle: number } }) {
  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${at.angle})`}>
      <circle r={19} className={x.carHalo} />
      <rect x={-13} y={-8} width={26} height={16} rx={5} className={x.carBody} />
      <rect x={1} y={-6} width={6} height={12} rx={2} className={x.carGlass} />
      <rect x={-9} y={-6} width={4} height={12} rx={1.5} className={x.carGlass} />
    </g>
  );
}

function CityMap({ from, to, path, car, label }: { from: Spot; to?: Spot; path?: Pt[]; car?: { x: number; y: number; angle: number }; label: string }) {
  const shown: Pt[] = [from, ...(to ? [to] : []), ...(path ?? [])];
  const xs = shown.map((p) => p.x);
  const ys = shown.map((p) => p.y);
  const w = Math.max(240, Math.max(...xs) - Math.min(...xs) + 100);
  const h = Math.max(220, Math.max(...ys) - Math.min(...ys) + 120);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2 - 10;
  return (
    <svg className={x.map} viewBox={`${cx - w / 2} ${cy - h / 2} ${w} ${h}`} role="img" aria-label={label}>
      {city}
      {path && <polyline points={path.map((p) => `${p.x},${p.y}`).join(' ')} className={x.route} />}
      <g transform={`translate(${from.x} ${from.y})`}>
        <circle r={13} className={x.fromRing} />
        <circle r={6} className={x.fromDot} />
      </g>
      {to && (
        <g transform={`translate(${to.x} ${to.y})`}>
          <path d="M0 0 -10 -16 A12 12 0 1 1 10 -16 Z" className={x.toPin} />
          <circle cy={-22} r={4.5} className={x.toHole} />
        </g>
      )}
      {car && <Car at={car} />}
    </svg>
  );
}

/* ───────── أجزاء مشتركة ───────── */
function Stops({ from, to }: { from: string; to: string }) {
  return (
    <ul className={x.stops}>
      <li>
        <span className={x.hidden}>من </span>
        <b>{spotById(from).name}</b>
        <small>{spotById(from).area}</small>
      </li>
      <li>
        <span className={x.hidden}>إلى </span>
        <b>{spotById(to).name}</b>
        <small>{spotById(to).area}</small>
      </li>
    </ul>
  );
}

const rateTags = ['قيادة هادئة', 'سيارة نظيفة', 'التزام بالموعد', 'تعامل راقٍ'];
const tips = [0, 5, 10, 15];

function RatingForm({ driver, balance, onSubmit }: { driver: string; balance: number; onSubmit: (rating: number, tags: string[], tip: number) => void }) {
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [tip, setTip] = useState(0);
  const [error, setError] = useState(false);
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!stars) return setError(true);
    run(() => onSubmit(stars, tags, tip));
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <div className={x.stars} role="group" aria-label={`تقييم ${driver}`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={n <= stars ? x.starOn : x.star}
            aria-pressed={stars === n}
            aria-label={`${n} من 5`}
            onClick={() => {
              setStars(n);
              setError(false);
            }}
          >
            <Icon name="star" size={30} />
          </button>
        ))}
      </div>
      <p className={x.muted} aria-live="polite">
        {stars ? `تقييمك ${stars} من 5` : 'اختر عدد النجوم'}
      </p>
      {error && (
        <p className={x.error} role="alert">
          اختر تقييماً بالنجوم قبل الإرسال
        </p>
      )}
      <div className={x.chips} role="group" aria-label="ما الذي أعجبك؟">
        {rateTags.map((t) => (
          <button key={t} type="button" className={x.chip} aria-pressed={tags.includes(t)} onClick={() => setTags((all) => (all.includes(t) ? all.filter((v) => v !== t) : [...all, t]))}>
            {t}
          </button>
        ))}
      </div>
      <div>
        <p className={x.label}>إكرامية من المحفظة</p>
        <div className={x.chips} role="group" aria-label="إكرامية من المحفظة">
          {tips.map((t) => (
            <button key={t} type="button" className={x.chip} aria-pressed={tip === t} disabled={t > 0 && t > balance} onClick={() => setTip(t)}>
              {t ? sar(t) : 'بدون'}
            </button>
          ))}
        </div>
      </div>
      <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={pending}>
        {pending ? 'جارٍ الإرسال…' : 'إرسال التقييم'}
      </button>
    </form>
  );
}

function SpotPicker({ title, saved, exclude, onPick, onClose }: { title: string; saved: Saved[]; exclude: string | null; onPick: (spot: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const term = q.trim();
  const found = spots.filter((p) => p.id !== exclude && (!term || `${p.name} ${p.area}`.includes(term)));
  const mine = term ? [] : saved.filter((v) => v.spot !== exclude);
  const ordered = term ? found : [...found].sort((a, b) => Number(suggested.includes(b.id)) - Number(suggested.includes(a.id)));
  return (
    <Sheet title={title} onClose={onClose}>
      <label className={s.field}>
        <span>ابحث عن حي أو معلم</span>
        <input className={`${s.input} ${x.input}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="مثال: المطار" type="search" enterKeyHint="search" />
      </label>
      <ul className={x.list}>
        {mine.map((v) => (
          <li key={v.id}>
            <button type="button" className={x.rowBtn} onClick={() => onPick(v.spot)}>
              <span className={x.badgeIcon}>
                <Icon name={kindIcon[v.kind]} />
              </span>
              <span className={s.grow}>
                <b>{v.name}</b>
                <small>{spotById(v.spot).area}</small>
              </span>
            </button>
          </li>
        ))}
        {ordered.map((p) => (
          <li key={p.id}>
            <button type="button" className={x.rowBtn} onClick={() => onPick(p.id)}>
              <span className={x.badgeIcon}>
                <Icon name="pin" />
              </span>
              <span className={s.grow}>
                <b>{p.name}</b>
                <small>{p.area}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!found.length && (
        <Empty
          icon="search"
          title="لا توجد نتائج"
          hint="جرّب اسم حي آخر"
          action={
            <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setQ('')}>
              مسح البحث
            </button>
          }
        />
      )}
    </Sheet>
  );
}

function PlaceForm({ slot, saved, onSave, onClose }: { slot: Saved['kind']; saved: Saved[]; onSave: (v: Omit<Saved, 'id'>) => void; onClose: () => void }) {
  const current = slot === 'other' ? undefined : saved.find((v) => v.kind === slot);
  const fixed = slot === 'home' ? 'المنزل' : slot === 'work' ? 'العمل' : null;
  const [name, setName] = useState(fixed ?? '');
  const [spot, setSpot] = useState(current?.spot ?? '');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameError = !name.trim() ? 'اكتب اسماً للمكان' : slot === 'other' && saved.some((v) => v.name === name.trim()) ? 'لديك مكان بهذا الاسم' : '';
  const spotError = spot ? '' : 'اختر موقع المكان';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!nameError && !spotError) run(() => onSave({ kind: slot, name: name.trim(), spot }));
  };
  return (
    <Sheet title={fixed ? `عنوان ${fixed}` : 'إضافة مكان'} onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        {!fixed && (
          <label className={s.field}>
            <span>اسم المكان</span>
            <input className={`${s.input} ${x.input}`} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} placeholder="مثال: النادي" />
            {tried && nameError && <em className={x.error}>{nameError}</em>}
          </label>
        )}
        <label className={s.field}>
          <span>الموقع</span>
          <select className={`${s.input} ${x.input}`} value={spot} onChange={(e) => setSpot(e.target.value)} aria-invalid={tried && !!spotError}>
            <option value="">اختر من القائمة</option>
            {spots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.area}، {p.name}
              </option>
            ))}
          </select>
          {tried && spotError && <em className={x.error}>{spotError}</em>}
        </label>
        {spot && (
          <div className={x.miniMap}>
            <CityMap from={spotById(spot)} label={`موقع ${spotById(spot).name} على الخريطة`} />
          </div>
        )}
        <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={pending}>
          {pending ? 'جارٍ الحفظ…' : 'حفظ المكان'}
        </button>
      </form>
    </Sheet>
  );
}

function ShareSheet({ ride, onClose }: { ride: Ride; onClose: () => void }) {
  const [sent, setSent] = useState<string[]>([]);
  const [copied, setCopied] = useState('');
  const d = drivers[ride.driver];
  const text = `رحلتي في مشوار إلى ${spotById(ride.to).area}. السائق ${d.name}، ${d.car}، اللوحة ${d.plate}. رقم الرحلة ${ride.id.toUpperCase()}`;
  const copy = () => {
    const done = () => setCopied('نُسخت تفاصيل الرحلة');
    const fail = () => setCopied('تعذر النسخ، حدّد النص وانسخه يدوياً');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(done, fail);
  };
  return (
    <Sheet title="مشاركة الرحلة" onClose={onClose}>
      <p className={x.shareText}>{text}</p>
      <ul className={x.list}>
        {['أم عبدالله', 'نورة السبيعي', 'خالد الشهري'].map((n) => (
          <li key={n} className={x.line}>
            <Avatar name={n} />
            <b className={s.grow}>{n}</b>
            <button type="button" className={`${s.btn} ${x.tap}`} disabled={sent.includes(n)} onClick={() => setSent((all) => [...all, n])}>
              {sent.includes(n) ? 'أُرسلت' : 'إرسال'}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={`${s.btn} ${x.cta}`} onClick={copy}>
        <Icon name="copy" />
        نسخ التفاصيل
      </button>
      <p className={x.muted} role="status">
        {copied || 'الإرسال محاكاة داخل النموذج ولا تصل أي رسالة.'}
      </p>
    </Sheet>
  );
}

function Screen({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className={x.screen}>
      <header className={x.head}>
        <h1>{title}</h1>
        {sub && <p className={x.muted}>{sub}</p>}
      </header>
      {children}
    </div>
  );
}

const pages = ['home', 'ride', 'trips', 'places', 'wallet'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { home: 'الخريطة', ride: 'رحلتك', trips: 'رحلاتي', places: 'أماكني', wallet: 'المحفظة' };
type Overlay = null | { k: 'pick'; end: 'from' | 'to' } | { k: 'place'; slot: Saved['kind'] } | { k: 'delete'; place: Saved } | { k: 'cancel' } | { k: 'share' };

export default function Mishwar() {
  const { page, param, go, href } = useRoute('mishwar', pages, 'home');
  const [draft, setDraft] = usePersisted<{ from: string; to: string }>('mishwar:draft', { from: 'olaya', to: '' });
  const [ride, setRide] = usePersisted<Ride | null>('mishwar:ride', null);
  const [trips, setTrips] = usePersisted<Trip[]>('mishwar:trips', seedTrips);
  const [money, setMoney] = usePersisted<Money[]>('mishwar:money', seedMoney);
  const [saved, setSaved] = usePersisted<Saved[]>('mishwar:saved', seedSaved);
  const [pay, setPay] = usePersisted<Pay>('mishwar:pay', 'wallet');
  const [classId, setClassId] = useState<ClassId>('eco');
  const [filter, setFilter] = useState<'all' | Trip['status']>('all');
  const [amount, setAmount] = useState('100');
  const [amountError, setAmountError] = useState('');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [paused, setPaused] = useState(false);
  const [requesting, runRequest] = usePending();
  const [topping, runTopup] = usePending();
  const [toast, show] = useToast();
  useTitle(`${pageTitle[page]} — مشوار`);

  const balance = money.reduce((a, m) => a + m.amount, 0);
  const phase = ride?.phase;
  const canCancel = phase === 'searching' || phase === 'coming' || phase === 'arrived';
  const close = () => setOverlay(null);

  /* المحاكاة: تتوقف أثناء نافذة الإلغاء كي تبقى الرسوم المعروضة هي المطبقة */
  const running = !!phase && !!durations[phase] && !paused && overlay?.k !== 'cancel';
  useEffect(() => {
    if (!running) return;
    const tick = matchMedia('(prefers-reduced-motion: reduce)').matches ? 2000 : 100;
    const timer = setInterval(() => {
      setRide((r) => {
        const total = r && durations[r.phase];
        return r && total ? { ...r, p: Math.min(1, r.p + tick / total) } : r;
      });
    }, tick);
    return () => clearInterval(timer);
  }, [running, setRide]);

  /* انتقالات الحالة. معرفات السجلات ثابتة فلا يتكرر الخصم */
  useEffect(() => {
    if (!ride || ride.p < 1) return;
    if (ride.phase === 'searching') setRide({ ...ride, phase: 'coming', p: 0 });
    else if (ride.phase === 'coming') setRide({ ...ride, phase: 'arrived', p: 0 });
    else if (ride.phase === 'trip') {
      const { id, from, to, classId: cls, fare, driver } = ride;
      const trip: Trip = { id, date: todayIso(), minutes: nowMinutes(), from, to, classId: cls, fare, pay: ride.pay, driver, status: 'done', fee: 0, rating: 0, tip: 0, tags: [] };
      setTrips((all) => (all.some((v) => v.id === id) ? all : [trip, ...all]));
      if (ride.pay === 'wallet') {
        const entry = { id: `pay-${id}`, title: `رحلة إلى ${spotById(to).area}`, amount: -fare, date: todayIso() };
        setMoney((all) => (all.some((v) => v.id === entry.id) ? all : [entry, ...all]));
      }
      setRide({ ...ride, phase: 'rating', p: 0 });
    }
  }, [ride, setRide, setTrips, setMoney]);

  const pickSpot = (end: 'from' | 'to', spot: string) => {
    setDraft((d) => (end === 'from' ? { from: spot, to: d.to === spot ? '' : d.to } : { ...d, to: spot }));
    close();
    if (end === 'to') go('ride');
  };
  const quickTo = (spot: string) => {
    setDraft((d) => ({ from: d.from !== spot ? d.from : spot === 'olaya' ? 'malqa' : 'olaya', to: spot }));
    go('ride');
  };

  const request = () => {
    if (!draft.to) return;
    runRequest(() => {
      const id = `msh-${uid()}`;
      const h = hashOf(id);
      setPaused(false);
      setRide({ id, from: draft.from, to: draft.to, classId, fare: fareOf(classId, draft.from, draft.to), pay, driver: h % drivers.length, pin: String(1000 + (h % 9000)), phase: 'searching', p: 0 });
    }, 500);
  };

  const cancel = () => {
    if (!ride) return;
    const fee = cancelFee(ride);
    if (ride.phase !== 'searching') {
      const { id, from, to, classId: cls, fare, driver } = ride;
      setTrips((all) => [{ id, date: todayIso(), minutes: nowMinutes(), from, to, classId: cls, fare, pay: ride.pay, driver, status: 'cancelled', fee, rating: 0, tip: 0, tags: [] }, ...all]);
    }
    if (fee) setMoney((all) => [{ id: `fee-${ride.id}`, title: 'رسوم إلغاء رحلة', amount: -fee, date: todayIso() }, ...all]);
    setRide(null);
    close();
    go('home');
    show(fee ? `أُلغيت الرحلة وخُصم ${sar(fee)} من المحفظة` : 'أُلغيت الرحلة دون رسوم');
  };

  const rate = (id: string, rating: number, tags: string[], tip: number) => {
    setTrips((all) => all.map((v) => (v.id === id ? { ...v, rating, tags, tip } : v)));
    if (tip) setMoney((all) => [{ id: `tip-${id}`, title: 'إكرامية السائق', amount: -tip, date: todayIso() }, ...all]);
    show('شكراً، وصل تقييمك');
  };
  const finish = () => {
    if (!ride) return;
    setRide(null);
    setDraft({ from: ride.to, to: '' });
    go('trips', ride.id);
  };

  const topup = (e: FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 10 || value > 500) return setAmountError('أدخل مبلغاً صحيحاً بين 10 و500 ريال');
    setAmountError('');
    runTopup(() => {
      setMoney((all) => [{ id: uid(), title: 'شحن المحفظة', amount: value, date: todayIso() }, ...all]);
      show(`أُضيف ${sar(value)} إلى رصيدك`);
    }, 900);
  };

  const savePlace = (v: Omit<Saved, 'id'>) => {
    setSaved((all) => (v.kind === 'other' ? [...all, { ...v, id: uid() }] : [...all.filter((o) => o.kind !== v.kind), { ...v, id: v.kind }]));
    close();
    show(`حُفظ ${v.name}`);
  };

  /* ───── خريطة الرحلة الحالية ───── */
  const pickup = spotById(ride?.from ?? draft.from);
  const dest = ride?.to || draft.to ? spotById(ride?.to ?? draft.to) : undefined;
  const approach = useMemo(() => route(approachStart(pickup), pickup), [pickup]);
  const main = dest ? route(pickup, dest) : undefined;
  const mapPath = phase === 'coming' || phase === 'arrived' ? approach : phase === 'searching' ? undefined : main;
  const carT = phase === 'arrived' || phase === 'rating' ? 1 : (ride?.p ?? 0);
  const car = mapPath && ride ? pointAt(mapPath, carT) : undefined;

  const driver = ride ? drivers[ride.driver] : drivers[0];
  const minutesLeft = !ride ? 0 : ride.phase === 'coming' ? Math.max(1, Math.ceil((1 - ride.p) * classById(ride.classId).eta)) : Math.max(1, Math.ceil((1 - ride.p) * tripMinutes(ride.from, ride.to)));
  const statusText: Record<Phase, string> = {
    searching: 'نبحث عن أقرب سائق',
    coming: 'السائق في الطريق إليك',
    arrived: 'وصل السائق إلى نقطة الانطلاق',
    trip: `في الطريق إلى ${dest?.area ?? ''}`,
    rating: 'وصلت إلى وجهتك',
  };
  const short = pay === 'wallet' && !!draft.to && balance < fareOf(classId, draft.from, draft.to);

  const pauseButton = (
    <button type="button" className={x.floating} aria-pressed={paused} onClick={() => setPaused((v) => !v)}>
      <Icon name={paused ? 'play' : 'pause'} size={16} />
      {paused ? 'استئناف المحاكاة' : 'إيقاف مؤقت'}
    </button>
  );

  /* ───── الصفحات ───── */
  let body: ReactNode;

  if (page === 'home') {
    const quick = saved.filter((v) => v.kind !== 'other').sort((a) => (a.kind === 'home' ? -1 : 1));
    body = (
      <div className={x.mapScreen}>
        <div className={x.mapWrap}>
          <CityMap from={pickup} label={`خريطة المدينة، موقعك في ${pickup.area}`} />
          <span className={x.brandPill}>مشوار</span>
          <Link to={href('wallet')} go={() => go('wallet')} className={x.balancePill}>
            <Icon name="wallet" size={16} />
            <span>{sar(balance)}</span>
          </Link>
        </div>
        <section className={x.panel}>
          <h1>إلى أين؟</h1>
          {ride ? (
            <>
              <p className={x.muted}>{statusText[ride.phase]}</p>
              <Link to={href('ride')} go={() => go('ride')} className={`${s.btnPrimary} ${x.cta}`}>
                متابعة رحلتك الجارية
              </Link>
            </>
          ) : (
            <>
              <button type="button" className={x.field} onClick={() => setOverlay({ k: 'pick', end: 'from' })}>
                <span className={x.dotFrom} />
                <span className={s.grow}>
                  <small>الانطلاق من</small>
                  <b>{pickup.name}</b>
                </span>
                <Icon name="chevL" />
              </button>
              <button type="button" className={`${x.field} ${x.fieldTo}`} onClick={() => setOverlay({ k: 'pick', end: 'to' })}>
                <span className={x.dotTo} />
                <span className={s.grow}>
                  <small>الوجهة</small>
                  <b>{draft.to ? spotById(draft.to).name : 'اختر وجهتك'}</b>
                </span>
                <Icon name="search" />
              </button>
              <div className={x.chips}>
                {quick.map((v) => (
                  <button key={v.id} type="button" className={x.chip} onClick={() => quickTo(v.spot)}>
                    <Icon name={kindIcon[v.kind]} size={16} />
                    {v.name}
                  </button>
                ))}
                {draft.to && (
                  <Link to={href('ride')} go={() => go('ride')} className={x.chip}>
                    عرض الأسعار
                  </Link>
                )}
              </div>
              <h2 className={x.label}>وجهات مقترحة</h2>
              <ul className={x.list}>
                {suggested
                  .filter((id) => id !== draft.from)
                  .slice(0, 3)
                  .map((id) => (
                    <li key={id}>
                      <button type="button" className={x.rowBtn} onClick={() => quickTo(id)}>
                        <span className={x.badgeIcon}>
                          <Icon name="clock" />
                        </span>
                        <span className={s.grow}>
                          <b>{spotById(id).name}</b>
                          <small>{spotById(id).area}</small>
                        </span>
                        <span className={x.muted}>{sar(fareOf('eco', draft.from, id))}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </section>
      </div>
    );
  } else if (page === 'ride' && !ride && !draft.to) {
    body = (
      <Screen title="رحلتك">
        <Empty
          icon="car"
          title="لا توجد رحلة جارية"
          hint="اختر وجهتك من الخريطة لتظهر الأسعار"
          action={
            <Link to={href('home')} go={() => go('home')} className={`${s.btnPrimary} ${x.cta}`}>
              اختيار وجهة
            </Link>
          }
        />
      </Screen>
    );
  } else if (page === 'ride') {
    body = (
      <div className={x.mapScreen}>
        <div className={x.mapWrap}>
          <CityMap from={pickup} to={phase === 'searching' ? undefined : dest} path={mapPath} car={car} label={ride ? statusText[ride.phase] : `الطريق من ${pickup.area} إلى ${dest?.area}`} />
          <Link to={href('home')} go={() => go('home')} className={x.back}>
            <Icon name="arrowR" />
            <span className={x.hidden}>العودة إلى الخريطة</span>
          </Link>
          {ride && durations[ride.phase] && pauseButton}
          {ride?.phase === 'searching' && <span className={x.radar} aria-hidden="true" />}
        </div>
        <section className={x.panel}>
          {!ride ? (
            <>
              <h1>اختر فئة الرحلة</h1>
              <Stops from={draft.from} to={draft.to} />
              <p className={x.muted}>
                <span className={s.num}>{kmOf(draft.from, draft.to).toFixed(1)}</span> كم، حوالي {counted(tripMinutes(draft.from, draft.to), 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')}
              </p>
              <div className={x.classList} role="group" aria-label="فئة الرحلة">
                {classes.map((c) => (
                  <button key={c.id} type="button" className={x.classRow} aria-pressed={classId === c.id} onClick={() => setClassId(c.id)}>
                    <span className={x.badgeIcon}>
                      <Icon name={c.id === 'family' ? 'users' : c.id === 'premium' ? 'award' : 'car'} size={22} />
                    </span>
                    <span className={s.grow}>
                      <b>{c.name}</b>
                      <small>
                        {c.note}، يصل خلال {counted(c.eta, 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')}
                      </small>
                    </span>
                    <strong>{sar(fareOf(c.id, draft.from, draft.to))}</strong>
                    {classId === c.id && <Icon name="check" />}
                  </button>
                ))}
              </div>
              <label className={s.field}>
                <span>طريقة الدفع</span>
                <select className={`${s.input} ${x.input}`} value={pay} onChange={(e) => setPay(e.target.value as Pay)}>
                  {payments.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id === 'wallet' ? `${m.label} (الرصيد ${sar(balance)})` : m.label}
                    </option>
                  ))}
                </select>
              </label>
              {short && (
                <p className={x.error} role="alert">
                  رصيد المحفظة لا يكفي. اشحنها أو اختر طريقة دفع أخرى.{' '}
                  <Link to={href('wallet')} go={() => go('wallet')} className={x.textLink}>
                    شحن المحفظة
                  </Link>
                </p>
              )}
              <button type="button" className={`${s.btnPrimary} ${x.cta}`} disabled={short || requesting} onClick={request}>
                {requesting ? 'جارٍ إرسال الطلب…' : `اطلب ${classById(classId).name}، ${sar(fareOf(classId, draft.from, draft.to))}`}
              </button>
              <p className={x.fine}>السعر يشمل ضريبة القيمة المضافة 15%</p>
            </>
          ) : (
            <>
              <div className={x.status}>
                <h1 aria-live="polite">{statusText[ride.phase]}</h1>
                {(ride.phase === 'coming' || ride.phase === 'trip') && (
                  <p className={x.eta}>
                    {minutesLeft !== 2 && <strong className={s.num}>{minutesLeft}</strong>}
                    <span>{minutesLeft % 100 >= 3 && minutesLeft % 100 <= 10 ? 'دقائق' : minutesLeft === 2 ? 'دقيقتان' : 'دقيقة'}</span>
                  </p>
                )}
              </div>
              {ride.phase !== 'rating' && ride.phase !== 'arrived' && (
                <div className={x.progress} role="progressbar" aria-label="تقدم الرحلة" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ride.p * 100)}>
                  <i style={{ transform: `scaleX(${ride.p})` }} />
                </div>
              )}
              {ride.phase === 'searching' && <p className={x.muted}>نرسل طلبك إلى السائقين القريبين من {pickup.area}.</p>}
              {ride.phase === 'trip' && (
                <p className={x.muted}>
                  بقي <span className={s.num}>{(kmOf(ride.from, ride.to) * (1 - ride.p)).toFixed(1)}</span> كم
                </p>
              )}
              {ride.phase !== 'searching' && (
                <div className={x.driver}>
                  <Avatar name={driver.name} />
                  <span className={s.grow}>
                    <b>{driver.name}</b>
                    <small>
                      {driver.car}، تقييم <span className={s.num}>{driver.score}</span>
                    </small>
                  </span>
                  <span className={x.plate}>{driver.plate}</span>
                </div>
              )}
              {(ride.phase === 'coming' || ride.phase === 'arrived') && (
                <div className={x.pin}>
                  <span>
                    <b>رمز الرحلة</b>
                    <small>أعطه للسائق عند الركوب</small>
                  </span>
                  <span className={x.digits} aria-label={`رمز الرحلة ${ride.pin.split('').join(' ')}`}>
                    {ride.pin.split('').map((d, i) => (
                      <i key={i}>{d}</i>
                    ))}
                  </span>
                </div>
              )}
              {ride.phase === 'arrived' && (
                <button type="button" className={`${s.btnPrimary} ${x.cta}`} onClick={() => setRide({ ...ride, phase: 'trip', p: 0 })}>
                  ركبت السيارة، ابدأ الرحلة
                </button>
              )}
              {ride.phase !== 'searching' && ride.phase !== 'rating' && (
                <div className={x.actions}>
                  <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setOverlay({ k: 'share' })}>
                    <Icon name="share" />
                    مشاركة الرحلة
                  </button>
                  <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => show(`محاكاة اتصال بالرقم ${driver.mobile}`)}>
                    <Icon name="phone" />
                    اتصال
                  </button>
                </div>
              )}
              {canCancel && (
                <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={() => setOverlay({ k: 'cancel' })}>
                  إلغاء الرحلة
                </button>
              )}
              {ride.phase === 'rating' && (
                <>
                  <p className={x.fare}>
                    <strong>{sar(ride.fare)}</strong>
                    <span>{ride.pay === 'cash' ? 'ادفع للسائق نقداً' : `دُفع عبر ${payLabel(ride.pay)}`}</span>
                  </p>
                  <h2 className={x.label}>كيف كانت رحلتك مع {driver.name}؟</h2>
                  <RatingForm
                    driver={driver.name}
                    balance={balance}
                    onSubmit={(r, tags, tip) => {
                      rate(ride.id, r, tags, tip);
                      finish();
                    }}
                  />
                  <button type="button" className={`${s.btn} ${x.tap}`} onClick={finish}>
                    تخطي التقييم
                  </button>
                </>
              )}
            </>
          )}
        </section>
      </div>
    );
  } else if (page === 'trips' && param) {
    const trip = trips.find((v) => v.id === param);
    if (!trip) {
      body = (
        <Screen title="الإيصال">
          <Empty
            icon="receipt"
            title="لم نجد هذه الرحلة"
            hint="ربما أُعيدت بيانات النموذج"
            action={
              <Link to={href('trips')} go={() => go('trips')} className={`${s.btn} ${x.tap}`}>
                العودة إلى رحلاتي
              </Link>
            }
          />
        </Screen>
      );
    } else {
      const d = drivers[trip.driver];
      const done = trip.status === 'done';
      const base = Math.min(classById(trip.classId).base, trip.fare);
      const total = done ? trip.fare + trip.tip : trip.fee;
      const lines: [string, number][] = done
        ? [
            ['أجرة البداية', base],
            ['المسافة والوقت', trip.fare - base],
            ...(trip.tip ? ([['إكرامية', trip.tip]] as [string, number][]) : []),
          ]
        : [['رسوم الإلغاء', trip.fee]];
      body = (
        <Screen title="إيصال الرحلة" sub={`${gDate(trip.date, { weekday: 'long', day: 'numeric', month: 'long' })}، ${timeLabel(trip.minutes)}`}>
          <Link to={href('trips')} go={() => go('trips')} className={x.textLink}>
            <Icon name="arrowR" size={16} />
            كل الرحلات
          </Link>
          <div className={x.miniMap}>
            <CityMap from={spotById(trip.from)} to={spotById(trip.to)} path={route(spotById(trip.from), spotById(trip.to))} label={`مسار الرحلة من ${spotById(trip.from).area} إلى ${spotById(trip.to).area}`} />
          </div>
          <Stops from={trip.from} to={trip.to} />
          <dl className={x.receipt}>
            {lines.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{sar(v)}</dd>
              </div>
            ))}
            <div className={x.total}>
              <dt>الإجمالي</dt>
              <dd>{sar(total)}</dd>
            </div>
            <div className={x.fine}>
              <dt>منها ضريبة القيمة المضافة 15%</dt>
              <dd>{sar(((done ? trip.fare : trip.fee) * 15) / 115, 2)}</dd>
            </div>
            <div>
              <dt>الدفع</dt>
              <dd>{!done ? (trip.fee ? 'المحفظة' : 'لا يوجد') : payLabel(trip.pay)}</dd>
            </div>
            <div>
              <dt>الفئة</dt>
              <dd>{classById(trip.classId).name}</dd>
            </div>
            <div>
              <dt>رقم الرحلة</dt>
              <dd className={s.num}>{trip.id.toUpperCase()}</dd>
            </div>
          </dl>
          <div className={x.driver}>
            <Avatar name={d.name} />
            <span className={s.grow}>
              <b>{d.name}</b>
              <small>{d.car}</small>
            </span>
            <span className={x.plate}>{d.plate}</span>
          </div>
          {done && trip.rating > 0 && (
            <p className={x.muted}>
              قيّمت الرحلة <span className={s.num}>{trip.rating}</span> من 5{trip.tags.length ? `: ${trip.tags.join('، ')}` : ''}
            </p>
          )}
          {done && !trip.rating && (
            <section>
              <h2 className={x.label}>قيّم هذه الرحلة</h2>
              <RatingForm
                driver={d.name}
                balance={balance}
                onSubmit={(r, tags, tip) => {
                  rate(trip.id, r, tags, tip);
                  if (ride?.id !== trip.id) return;
                  setRide(null);
                  setDraft({ from: trip.to, to: '' });
                }}
              />
            </section>
          )}
          <button type="button" className={`${s.btn} ${x.cta}`} disabled={!!ride} onClick={() => quickTo(trip.to)}>
            <Icon name="refresh" />
            {ride ? 'أنهِ رحلتك الحالية أولاً' : 'اطلب إلى الوجهة نفسها'}
          </button>
        </Screen>
      );
    }
  } else if (page === 'trips') {
    const list = trips.filter((v) => filter === 'all' || v.status === filter);
    body = (
      <Screen title="رحلاتي" sub={`الرحلات المكتملة: ${trips.filter((v) => v.status === 'done').length}`}>
        <div className={`${s.segmented} ${x.segments}`} role="group" aria-label="تصفية الرحلات">
          {(
            [
              ['all', 'الكل'],
              ['done', 'مكتملة'],
              ['cancelled', 'ملغاة'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        {!list.length && <Empty icon="receipt" title="لا توجد رحلات هنا" hint="رحلاتك تظهر بعد إنهائها أو إلغائها" />}
        <ul className={x.cards}>
          {list.map((v) => (
            <li key={v.id}>
              <Link to={href('trips', v.id)} go={() => go('trips', v.id)} className={x.tripCard}>
                <span className={s.spread}>
                  <b>{spotById(v.to).name}</b>
                  <strong>{sar(v.status === 'done' ? v.fare + v.tip : v.fee)}</strong>
                </span>
                <small>
                  من {spotById(v.from).area}، {gDate(v.date)}، {timeLabel(v.minutes)}
                </small>
                <span className={s.row}>
                  <Tag t={v.status === 'done' ? 'ok' : 'bad'}>{v.status === 'done' ? 'مكتملة' : 'ملغاة'}</Tag>
                  {v.status === 'done' && !v.rating && <Tag t="warn">بانتظار تقييمك</Tag>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Screen>
    );
  } else if (page === 'places') {
    const others = saved.filter((v) => v.kind === 'other');
    body = (
      <Screen title="أماكني" sub="عناوين تختارها بضغطة واحدة">
        <ul className={x.cards}>
          {(['home', 'work'] as const).map((kind) => {
            const v = saved.find((o) => o.kind === kind);
            const label = kind === 'home' ? 'المنزل' : 'العمل';
            return (
              <li key={kind} className={x.placeCard}>
                <span className={x.badgeIcon}>
                  <Icon name={kindIcon[kind]} />
                </span>
                <span className={s.grow}>
                  <b>{label}</b>
                  <small>{v ? `${spotById(v.spot).area}، ${spotById(v.spot).name}` : 'لم يُحدد بعد'}</small>
                </span>
                {v && (
                  <button type="button" className={x.iconBtn} disabled={!!ride} onClick={() => quickTo(v.spot)} aria-label={`اطلب رحلة إلى ${label}`}>
                    <Icon name="car" />
                  </button>
                )}
                <button type="button" className={x.iconBtn} onClick={() => setOverlay({ k: 'place', slot: kind })} aria-label={v ? `تعديل عنوان ${label}` : `تحديد عنوان ${label}`}>
                  <Icon name={v ? 'edit' : 'plus'} />
                </button>
              </li>
            );
          })}
        </ul>
        <h2 className={x.label}>أماكن أخرى</h2>
        {!others.length && <Empty icon="pin" title="لا توجد أماكن إضافية" hint="احفظ النادي أو بيت صديق لتصل إليه أسرع" />}
        <ul className={x.cards}>
          {others.map((v) => (
            <li key={v.id} className={x.placeCard}>
              <span className={x.badgeIcon}>
                <Icon name="pin" />
              </span>
              <span className={s.grow}>
                <b>{v.name}</b>
                <small>
                  {spotById(v.spot).area}، {spotById(v.spot).name}
                </small>
              </span>
              <button type="button" className={x.iconBtn} disabled={!!ride} onClick={() => quickTo(v.spot)} aria-label={`اطلب رحلة إلى ${v.name}`}>
                <Icon name="car" />
              </button>
              <button type="button" className={x.iconBtn} onClick={() => setOverlay({ k: 'delete', place: v })} aria-label={`حذف ${v.name}`}>
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={`${s.btnPrimary} ${x.cta}`} onClick={() => setOverlay({ k: 'place', slot: 'other' })}>
          <Icon name="plus" />
          إضافة مكان
        </button>
      </Screen>
    );
  } else {
    body = (
      <Screen title="المحفظة">
        <div className={x.balance}>
          <span>رصيدك الحالي</span>
          <strong>{sar(balance)}</strong>
          {balance < 0 && <small>عليك مبلغ مستحق، اشحن المحفظة لتسديده</small>}
        </div>
        <form className={s.stack} onSubmit={topup} noValidate>
          <h2 className={x.label}>شحن الرصيد</h2>
          <div className={x.chips} role="group" aria-label="مبالغ جاهزة">
            {[50, 100, 200].map((n) => (
              <button
                key={n}
                type="button"
                className={x.chip}
                aria-pressed={amount === String(n)}
                onClick={() => {
                  setAmount(String(n));
                  setAmountError('');
                }}
              >
                {sar(n)}
              </button>
            ))}
          </div>
          <label className={s.field}>
            <span>المبلغ بالريال</span>
            <input className={`${s.input} ${x.input}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.trim())} aria-invalid={!!amountError} />
            {amountError && (
              <em className={x.error} role="alert">
                {amountError}
              </em>
            )}
          </label>
          <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={topping}>
            {topping ? 'جارٍ الشحن…' : 'شحن المحفظة'}
          </button>
          <p className={x.fine}>عملية تجريبية، لا يُسحب أي مبلغ حقيقي.</p>
        </form>
        <h2 className={x.label}>طريقة الدفع الافتراضية</h2>
        <div className={x.classList} role="group" aria-label="طريقة الدفع الافتراضية">
          {payments.map((m) => (
            <button key={m.id} type="button" className={x.classRow} aria-pressed={pay === m.id} onClick={() => setPay(m.id)}>
              <span className={x.badgeIcon}>
                <Icon name={m.icon} />
              </span>
              <span className={s.grow}>
                <b>{m.label}</b>
                <small>{m.note}</small>
              </span>
              {pay === m.id && <Icon name="check" />}
            </button>
          ))}
        </div>
        <h2 className={x.label}>سجل العمليات</h2>
        {!money.length && <Empty icon="wallet" title="لا توجد عمليات بعد" />}
        <ul className={x.list}>
          {money.map((m) => (
            <li key={m.id} className={x.line}>
              <span className={x.badgeIcon}>
                <Icon name={m.amount > 0 ? 'plus' : 'minus'} />
              </span>
              <span className={s.grow}>
                <b>{m.title}</b>
                <small>{gDate(m.date)}</small>
              </span>
              <strong className={m.amount > 0 ? x.plus : undefined}>
                {m.amount > 0 ? 'إضافة ' : 'خصم '}
                {sar(Math.abs(m.amount))}
              </strong>
            </li>
          ))}
        </ul>
      </Screen>
    );
  }

  const tab: Page = page === 'ride' ? 'home' : page;
  const fee = ride ? cancelFee(ride) : 0;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.wordmark}>مشوار</p>
          <p className={x.tagline}>حدد وجهتك، اعرف السعر قبل أن تطلب، وتابع سيارتك على الخريطة حتى تصل.</p>
          <svg viewBox="0 0 320 70" className={x.asideRoad} aria-hidden="true">
            <path d="M304 14 H200 Q188 14 188 26 V44 Q188 56 176 56 H18" />
            <circle cx={304} cy={14} r={8} />
            <rect x={10} y={48} width={16} height={16} rx={4} />
          </svg>
          <p className={x.muted}>{ride ? `رحلتك الآن: ${statusText[ride.phase]}` : 'جرّب: اطلب رحلة، تابعها حتى الوصول، ثم قيّم السائق وافتح الإيصال.'}</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'home', label: 'الخريطة', icon: 'map', count: ride ? 1 : 0 },
            { id: 'trips', label: 'رحلاتي', icon: 'receipt' },
            { id: 'places', label: 'أماكني', icon: 'pin' },
            { id: 'wallet', label: 'المحفظة', icon: 'wallet' },
          ]}
          current={tab}
          href={(id) => href(id)}
          go={(id) => go(id)}
        />
      }
      overlay={
        <>
          {overlay?.k === 'pick' && (
            <SpotPicker title={overlay.end === 'to' ? 'اختر الوجهة' : 'اختر نقطة الانطلاق'} saved={saved} exclude={overlay.end === 'to' ? draft.from : null} onPick={(spot) => pickSpot(overlay.end, spot)} onClose={close} />
          )}
          {overlay?.k === 'place' && <PlaceForm slot={overlay.slot} saved={saved} onSave={savePlace} onClose={close} />}
          {overlay?.k === 'share' && ride && <ShareSheet ride={ride} onClose={close} />}
          {overlay?.k === 'cancel' && ride && canCancel && (
            <Dialog title="إلغاء الرحلة؟" onClose={close}>
              <p>{fee ? 'تحرك السائق نحوك، لذلك تُطبق رسوم إلغاء تُخصم من المحفظة.' : 'يمكنك الإلغاء الآن دون أي رسوم.'}</p>
              <p className={x.fare}>
                <span>رسوم الإلغاء</span>
                <strong>{sar(fee)}</strong>
              </p>
              <div className={x.actions}>
                <button type="button" className={`${s.btn} ${x.tap}`} onClick={close}>
                  أكمل الرحلة
                </button>
                <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={cancel}>
                  تأكيد الإلغاء
                </button>
              </div>
            </Dialog>
          )}
          {overlay?.k === 'delete' && (
            <Dialog title={`حذف ${overlay.place.name}؟`} onClose={close}>
              <p>سيُزال من أماكنك المحفوظة.</p>
              <div className={x.actions}>
                <button type="button" className={`${s.btn} ${x.tap}`} onClick={close}>
                  تراجع
                </button>
                <button
                  type="button"
                  className={`${s.btnDanger} ${x.tap}`}
                  onClick={() => {
                    setSaved((all) => all.filter((v) => v.id !== overlay.place.id));
                    close();
                    show('حُذف المكان');
                  }}
                >
                  حذف
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
