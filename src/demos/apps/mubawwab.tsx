import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import x from './mubawwab.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'ad', 'post', 'chat', 'mine'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── categories ───────── */
type Cat = 'cars' | 'homes' | 'tech' | 'furniture';

interface FieldDef { key: string; label: string; type: 'number' | 'select'; options?: string[]; unit?: string; min?: number; max?: number; }

const CATS: { id: Cat; label: string; hint: string; fields: FieldDef[] }[] = [
  {
    id: 'cars',
    label: 'سيارات',
    hint: 'سيدان، دفع رباعي، دراجات',
    fields: [
      { key: 'year', label: 'سنة الصنع', type: 'number', min: 1990, max: 2027 },
      { key: 'km', label: 'الممشى', type: 'number', unit: 'كم', min: 0, max: 900000 },
      { key: 'gear', label: 'ناقل الحركة', type: 'select', options: ['أوتوماتيك', 'عادي'] },
    ],
  },
  {
    id: 'homes',
    label: 'عقار',
    hint: 'شقق وأدوار للإيجار والبيع',
    fields: [
      { key: 'deal', label: 'نوع العرض', type: 'select', options: ['إيجار سنوي', 'بيع'] },
      { key: 'rooms', label: 'عدد الغرف', type: 'number', min: 1, max: 20 },
      { key: 'area', label: 'المساحة', type: 'number', unit: 'م²', min: 20, max: 5000 },
    ],
  },
  {
    id: 'tech',
    label: 'إلكترونيات',
    hint: 'هواتف وحواسيب وكاميرات',
    fields: [
      { key: 'state', label: 'الحالة', type: 'select', options: ['جديد', 'مستعمل نظيف', 'يحتاج صيانة'] },
      { key: 'warranty', label: 'الضمان المتبقي', type: 'number', unit: 'شهر', min: 0, max: 36 },
    ],
  },
  {
    id: 'furniture',
    label: 'أثاث',
    hint: 'مجالس وغرف نوم ومكاتب',
    fields: [
      { key: 'state', label: 'الحالة', type: 'select', options: ['جديد', 'مستعمل نظيف', 'يحتاج إصلاح'] },
      { key: 'material', label: 'الخامة', type: 'select', options: ['خشب', 'قماش', 'معدن', 'جلد'] },
      { key: 'pieces', label: 'عدد القطع', type: 'number', min: 1, max: 40 },
    ],
  },
];

const catOf = (id: Cat) => CATS.find((c) => c.id === id) ?? CATS[0];
const CITIES = ['الرياض', 'جدة', 'الدمام', 'أبها', 'تبوك', 'بريدة'];
const PLANS = [
  { days: 3, price: 29, label: 'ثلاثة أيام في أعلى الصفحة' },
  { days: 7, price: 59, label: 'أسبوع في أعلى الصفحة' },
  { days: 14, price: 99, label: 'أسبوعان مع إطار مميز' },
];
const SHOTS = ['الواجهة', 'من الجانب', 'عن قرب', 'التفاصيل'];

/* ───────── data ───────── */
interface Ad {
  id: string;
  cat: Cat;
  title: string;
  desc: string;
  price: number;
  negotiable: boolean;
  city: string;
  date: string;
  seller: string;
  mine: boolean;
  sold: boolean;
  views: number;
  promotedUntil?: string;
  photos: number[];
  attrs: Record<string, string>;
}

type OfferState = 'open' | 'accepted' | 'declined';
interface Msg { id: string; from: 'me' | 'them'; text: string; offer?: number; state?: OfferState; at: string; }
interface Thread { adId: string; peer: string; unread: boolean; msgs: Msg[]; }
interface Saved { id: string; cat: Cat | ''; city: string; q: string; since: string; alerts: boolean; }
interface Filters { cat: Cat | ''; city: string; q: string; }
const NO_FILTERS: Filters = { cat: '', city: '', q: '' };

function seedAds(): Ad[] {
  const t = todayIso();
  const ad = (id: string, cat: Cat, title: string, price: number, city: string, ago: number, seller: string, attrs: Record<string, string>, desc: string, extra: Partial<Ad> = {}): Ad => ({
    id, cat, title, price, city, seller, attrs, desc, date: addDays(t, -ago), negotiable: true, mine: seller === 'أنت', sold: false, views: 40 + ((price + ago * 37) % 380), photos: [0, 1, 2], ...extra,
  });
  return [
    ad('sedan-21', 'cars', 'سيدان عائلية فضية بحالة ممتازة', 58000, 'الرياض', 0, 'ماجد العتيبي', { year: '2021', km: '74000', gear: 'أوتوماتيك' }, 'مالك واحد، صيانة دورية منتظمة، الإطارات جديدة. المعاينة بعد صلاة العصر في حي النرجس.', { promotedUntil: addDays(t, 4) }),
    ad('flat-rawdah', 'homes', 'شقة ثلاث غرف قريبة من المدارس', 36000, 'جدة', 1, 'هند الغامدي', { deal: 'إيجار سنوي', rooms: '3', area: '140' }, 'دور ثان مع مصعد وموقف خاص. المطبخ راكب والمكيفات جديدة.'),
    ad('laptop-pro', 'tech', 'حاسوب محمول للتصميم 16 بوصة', 4200, 'الدمام', 1, 'سلطان الدوسري', { state: 'مستعمل نظيف', warranty: '7' }, 'استخدمته سنة في التصميم. البطارية ممتازة، ومعه الشاحن والحقيبة.'),
    ad('majlis', 'furniture', 'مجلس كامل بقماش رمادي', 2800, 'بريدة', 2, 'أم راشد', { state: 'مستعمل نظيف', material: 'قماش', pieces: '9' }, 'تسع قطع مع طاولة وسط. السبب الانتقال لبيت أصغر، والنقل على المشتري.'),
    ad('suv-19', 'cars', 'دفع رباعي أبيض للرحلات البرية', 96000, 'تبوك', 3, 'فهد البلوي', { year: '2019', km: '132000', gear: 'أوتوماتيك' }, 'مجهز بحامل أمتعة وإطارات رملية إضافية. لا يوجد حوادث.'),
    ad('camera-m', 'tech', 'كاميرا احترافية مع عدستين', 3100, 'أبها', 4, 'ريم القحطاني', { state: 'مستعمل نظيف', warranty: '0' }, 'عدد لقطات قليل، مع بطاريتين وحقيبة ظهر.'),
    ad('floor-abha', 'homes', 'دور علوي مع سطح وإطلالة', 620000, 'أبها', 6, 'عبدالله الشهري', { deal: 'بيع', rooms: '5', area: '260' }, 'بناء حديث، خزان مستقل ومدخل خاص.', { negotiable: false }),
    ad('my-desk', 'furniture', 'مكتب خشبي مع كرسي دوار', 650, 'الرياض', 5, 'أنت', { state: 'مستعمل نظيف', material: 'خشب', pieces: '2' }, 'مقاس 140 في 70 سم، فيه درجان بقفل.', { views: 87 }),
    ad('my-phone', 'tech', 'هاتف بذاكرة 256 مع علبته', 1900, 'الرياض', 9, 'أنت', { state: 'مستعمل نظيف', warranty: '3' }, 'الشاشة بلا خدوش، ومعه العلبة والسلك.', { views: 214 }),
  ];
}

function seedThreads(): Thread[] {
  return [
    {
      adId: 'my-desk',
      peer: 'نواف الحربي',
      unread: true,
      msgs: [
        { id: 'n1', from: 'them', text: 'السلام عليكم، المكتب ما زال متوفراً؟', at: addDays(todayIso(), -1) },
        { id: 'n2', from: 'me', text: 'وعليكم السلام، نعم متوفر في حي الياسمين.', at: addDays(todayIso(), -1) },
        { id: 'n3', from: 'them', text: 'أقدر أستلمه الليلة، هذا عرضي.', offer: 550, state: 'open', at: todayIso() },
      ],
    },
  ];
}

const SEED_SAVED: Saved[] = [
  { id: 'sv-cars', cat: 'cars', city: 'الرياض', q: '', since: addDays(todayIso(), -2), alerts: true },
  { id: 'sv-home', cat: 'homes', city: '', q: 'شقة', since: addDays(todayIso(), -3), alerts: false },
];

/* ───────── helpers ───────── */
const matches = (a: Ad, f: Filters) =>
  !a.sold && (!f.cat || a.cat === f.cat) && (!f.city || a.city === f.city) && (!f.q.trim() || `${a.title} ${a.desc}`.includes(f.q.trim()));

const isPromoted = (a: Ad) => !!a.promotedUntil && a.promotedUntil >= todayIso() && !a.sold;

function ago(iso: string) { const d = daysBetween(iso, todayIso()); return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : `قبل ${arCount(d, 'يوم', 'يومين', 'أيام', 'يوماً')}`; }

const attrText = (def: FieldDef, value: string) => (def.unit ? `${fmt(Number(value))} ${def.unit}` : value);

const searchLabel = (f: Filters) =>
  [f.cat ? catOf(f.cat).label : 'كل الأقسام', f.city || 'كل المدن', f.q.trim() && `«${f.q.trim()}»`].filter(Boolean).join('، ');

/** the simulated seller answers an offer from how close it is to the asking price */
function sellerAnswer(ad: Ad, offer: number): { verdict: OfferState; text: string } {
  if (offer >= ad.price * (ad.negotiable ? 0.9 : 1)) return { verdict: 'accepted', text: `تم، موافق على ${sar(offer)}. متى يناسبك الاستلام؟` };
  const counter = ad.negotiable ? Math.round((ad.price * 0.93) / 10) * 10 : ad.price;
  return { verdict: 'declined', text: `ما يناسبني، أقل سعر عندي ${sar(counter)}.` };
}

function replyTo(ad: Ad, text: string) {
  if (/متوفر|موجود/.test(text)) return 'نعم ما زال متوفراً.';
  if (/وين|موقع|معاينة|أشوف/.test(text)) return `المعاينة في ${ad.city}، وأرسل لك الموقع عند الاتفاق.`;
  if (/سعر|آخر|كم/.test(text)) return ad.negotiable ? 'السعر قابل للتفاوض، أرسل عرضك.' : 'السعر نهائي الله يوفقك.';
  return 'أبشر، إذا عندك أي استفسار أنا حاضر.';
}

/* ───────── art ───────── */
function Art({ cat, shot, label }: { cat: Cat; shot: number; label?: string }) {
  return (
    <svg className={`${x.art} ${x[`shot${shot % 4}`]}`} viewBox="0 0 120 80" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <path className={x.ground} d="M0 62h120v18H0z" />
      {cat === 'cars' && (
        <g>
          <path className={x.ink} d="M14 58V46l12-4 14-16h34l17 16 15 4v12z" />
          <path className={x.pop} d="M42 30h14v12H31zM60 30h12l13 12H60z" />
          <circle className={x.ink} cx="34" cy="59" r="9" />
          <circle className={x.ink} cx="88" cy="59" r="9" />
          <circle className={x.paper} cx="34" cy="59" r="3.5" />
          <circle className={x.paper} cx="88" cy="59" r="3.5" />
        </g>
      )}
      {cat === 'homes' && (
        <g>
          <path className={x.ink} d="M26 64V28l34-16 34 16v36z" />
          <path className={x.pop} d="M36 34h12v10H36zM72 34h12v10H72zM36 50h12v8H36z" />
          <path className={x.paper} d="M55 64V46h11v18z" />
          <circle className={x.pop} cx="104" cy="17" r="8" />
        </g>
      )}
      {cat === 'tech' && (
        <g>
          <path className={x.ink} d="M28 16h58v42H28z" />
          <path className={x.pop} d="M33 21h48v32H33z" />
          <path className={x.ink} d="M16 60h82l-5 7H21z" />
          <path className={x.ink} d="M88 34h18v30H88z" />
          <path className={x.paper} d="M91 38h12v20H91z" />
        </g>
      )}
      {cat === 'furniture' && (
        <g>
          <path className={x.ink} d="M22 24h76v24H22z" />
          <path className={x.pop} d="M29 30h29v18H29zM62 30h29v18H62z" />
          <path className={x.ink} d="M12 40h14v22h68V40h14v26H12zM18 66h6v7h-6zM96 66h6v7h-6z" />
          <path className={x.ink} d="M28 50h64v12H28z" />
        </g>
      )}
    </svg>
  );
}

function Scissors() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M8.5 8 20 18M8.5 16 20 6" />
    </svg>
  );
}

/** the newspaper clipping: torn bottom edge, slight tilt */
function Clip({ ad, i, href, go }: { ad: Ad; i: number; href: Href; go: Go }) {
  return (
    <li className={x.clipWrap} style={{ '--i': i } as CSSProperties}>
      <Link to={href('ad', ad.id)} go={() => go('ad', ad.id)} className={`${x.clip} ${isPromoted(ad) ? x.featured : ''}`}>
        <span className={x.photo}><Art cat={ad.cat} shot={ad.photos[0] ?? 0} /></span>
        <span className={x.clipBody}>
          {isPromoted(ad) && <span className={x.stamp}><Icon name="star" size={12} /> إعلان مميز</span>}
          <strong>{ad.title}</strong>
          <span className={x.meta}>{ad.city}، {ago(ad.date)}</span>
          <b className={x.price}>{sar(ad.price)}</b>
        </span>
      </Link>
    </li>
  );
}

function NotFound({ text, href, go }: { text: string; href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1>الإعلان غير موجود</h1>
      <Empty
        icon="search"
        title={text}
        action={
          <Link to={href('home')} go={() => go('home')} className={s.btnPrimary}>العودة إلى الإعلانات</Link>
        }
      />
    </div>
  );
}

/* ───────── home ───────── */
function Home({ ads, filters, setFilters, saved, onSave, href, go }: { ads: Ad[]; filters: Filters; setFilters: (f: Filters) => void; saved: boolean; onSave: () => void; href: Href; go: Go }) {
  const list = ads.filter((a) => matches(a, filters)).sort((a, b) => Number(isPromoted(b)) - Number(isPromoted(a)) || b.date.localeCompare(a.date));
  const active = !!(filters.cat || filters.city || filters.q.trim());
  return (
    <div className={x.page}>
      <header className={x.masthead}>
        <h1>مبوّب</h1>
        <p><span>{gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })}</span><span>{arCount(ads.filter((a) => !a.sold).length, 'إعلان واحد', 'إعلانان', 'إعلانات', 'إعلاناً')}</span></p>
      </header>

      <label className={x.search}>
        <Icon name="search" />
        <input type="search" value={filters.q} placeholder="ابحث في العناوين والوصف" aria-label="بحث في الإعلانات" onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
      </label>

      <div className={x.cats} role="group" aria-label="القسم">
        {[{ id: '' as const, label: 'الكل' }, ...CATS].map((c) => (
          <button key={c.id} type="button" aria-pressed={filters.cat === c.id} onClick={() => setFilters({ ...filters, cat: c.id })}>{c.label}</button>
        ))}
      </div>

      <div className={x.cityRow}>
        <label className={x.citySelect}>
          <Icon name="pin" />
          <select value={filters.city} aria-label="المدينة" onChange={(e) => setFilters({ ...filters, city: e.target.value })}>
            <option value="">كل المدن</option>
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {active && <button type="button" className={x.saveBtn} onClick={onSave} disabled={saved}><Icon name={saved ? 'check' : 'bell'} size={16} />{saved ? 'البحث محفوظ' : 'احفظ البحث'}</button>}
      </div>

      {list.length ? (
        <ul className={`${x.clips} ${s.stagger}`}>
          {list.map((a, i) => (
            <Clip key={a.id} ad={a} i={Math.min(i, 6)} href={href} go={go} />
          ))}
        </ul>
      ) : (
        <Empty
          icon="search"
          title="لا توجد قصاصة تطابق بحثك"
          hint="جرّب مدينة أخرى، أو احفظ البحث لتعرف عند نشر إعلان مطابق."
          action={
            <button type="button" className={s.btn} onClick={() => setFilters(NO_FILTERS)}>مسح البحث</button>
          }
        />
      )}
    </div>
  );
}

/* ───────── ad page ───────── */
function AdPage({ ad, onOffer, href, go }: { ad: Ad; onOffer: () => void; href: Href; go: Go }) {
  const [shot, setShot] = useState(0);
  const photos = ad.photos.length ? ad.photos : [0];
  const current = photos[Math.min(shot, photos.length - 1)];
  return (
    <div className={x.page}>
      <Link to={href('home')} go={() => go('home')} className={x.back}><Icon name="arrowR" /> كل الإعلانات</Link>
      <div className={x.gallery}><Art cat={ad.cat} shot={current} label={`صورة توضيحية: ${SHOTS[current]}`} />{ad.sold && <span className={x.soldStamp}>تم البيع</span>}</div>
      <div className={x.thumbs}>
        {photos.map((p, i) => (
          <button key={p} type="button" aria-pressed={i === shot} aria-label={SHOTS[p]} onClick={() => setShot(i)}><Art cat={ad.cat} shot={p} /></button>
        ))}
      </div>

      <article className={x.article}>
        <h1>{ad.title}</h1>
        <p className={x.bigPrice}><b>{sar(ad.price)}</b><span>{ad.negotiable ? 'قابل للتفاوض' : 'سعر نهائي'}</span></p>
        <p className={x.meta}>{catOf(ad.cat).label}، {ad.city}، نُشر {ago(ad.date)}، <span className={s.num}>{ad.views}</span> مشاهدة</p>
        <div className={x.cut}><Scissors /></div>
        <dl className={x.specs}>
          {catOf(ad.cat).fields.map(
            (f) =>
              ad.attrs[f.key] !== undefined && <div key={f.key}><dt>{f.label}</dt><dd>{attrText(f, ad.attrs[f.key])}</dd></div>,
          )}
        </dl>
        <p>{ad.desc}</p>
        <p className={x.seller}><span aria-hidden="true">{ad.seller[0]}</span>{ad.mine ? 'هذا إعلانك' : `المعلن: ${ad.seller}`}</p>
      </article>

      <div className={x.actionBar}>
        {ad.mine ? (
          <Link to={href('post', ad.id)} go={() => go('post', ad.id)} className={s.btnPrimary}><Icon name="edit" size={16} /> تعديل الإعلان</Link>
        ) : ad.sold ? (
          <p>انتهى هذا الإعلان بالبيع.</p>
        ) : (
          <>
            <Link to={href('chat', ad.id)} go={() => go('chat', ad.id)} className={s.btn}><Icon name="message" size={16} /> راسل المعلن</Link>
            <button type="button" className={s.btnPrimary} onClick={onOffer}><Icon name="tag" size={16} /> قدّم عرضاً</button>
          </>
        )}
      </div>
    </div>
  );
}

/* ───────── post / edit wizard ───────── */
interface Draft {
  cat: Cat | '';
  attrs: Record<string, string>;
  title: string;
  desc: string;
  city: string;
  price: string;
  negotiable: boolean;
  photos: number[];
}
const STEPS = ['القسم', 'المواصفات', 'النص والسعر', 'الصور'];

function checkStep(step: number, d: Draft): Record<string, string> {
  const e: Record<string, string> = {};
  if (step === 0 && !d.cat) e.cat = 'اختر القسم أولاً.';
  if (step === 1 && d.cat) {
    for (const f of catOf(d.cat).fields) {
      const v = d.attrs[f.key]?.trim() ?? '';
      if (!v) e[f.key] = `${f.label} مطلوب.`;
      else if (f.type === 'number' && !(Number.isInteger(Number(v)) && Number(v) >= (f.min ?? 0) && Number(v) <= (f.max ?? Infinity)))
        e[f.key] = `أدخل رقماً صحيحاً بين ${f.min} و${f.max}.`;
    }
  }
  if (step === 2) {
    if (d.title.trim().length < 8) e.title = 'العنوان قصير، اكتب 8 أحرف على الأقل.';
    if (d.desc.trim().length < 15) e.desc = 'صف الغرض في 15 حرفاً على الأقل.';
    if (!d.city) e.city = 'اختر المدينة.';
    if (!(Number(d.price) > 0 && Number(d.price) <= 20_000_000)) e.price = 'أدخل سعراً أكبر من صفر.';
  }
  if (step === 3 && !d.photos.length) e.photos = 'أضف صورة واحدة على الأقل.';
  return e;
}

function Wizard({ editing, onPublish }: { editing?: Ad; onPublish: (d: Draft) => void }) {
  const [step, setStep] = useState(editing ? 1 : 0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const [d, setD] = useState<Draft>(() =>
    editing
      ? { cat: editing.cat, attrs: editing.attrs, title: editing.title, desc: editing.desc, city: editing.city, price: String(editing.price), negotiable: editing.negotiable, photos: editing.photos }
      : { cat: '', attrs: {}, title: '', desc: '', city: '', price: '', negotiable: true, photos: [] },
  );
  const patch = (p: Partial<Draft>) => { setD((v) => ({ ...v, ...p })); setErrors({}); };
  const first = editing ? 1 : 0;

  function next(e: FormEvent) {
    e.preventDefault();
    const found = checkStep(step, d);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (step < STEPS.length - 1) setStep(step + 1);
    else run(() => onPublish(d), 900);
  }

  const err = (k: string) =>
    errors[k] && <em className={x.error} role="alert">{errors[k]}</em>;

  return (
    <div className={x.page}>
      <h1>{editing ? 'تعديل الإعلان' : 'أضف إعلانك'}</h1>
      <ol className={x.steps}>
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className={i < step ? x.done : ''}><b>{i < step ? <Icon name="check" size={14} /> : i + 1}</b><span>{label}</span></li>
        ))}
      </ol>

      <form className={x.form} onSubmit={next} noValidate>
        {step === 0 && (
          <fieldset className={x.catPick}>
            <legend>ماذا تريد أن تعرض؟</legend>
            {CATS.map((c) => (
              <label key={c.id}>
                <input type="radio" name="cat" checked={d.cat === c.id} onChange={() => patch({ cat: c.id, attrs: {}, photos: [] })} />
                <Art cat={c.id} shot={0} />
                <strong>{c.label}</strong>
                <small>{c.hint}</small>
              </label>
            ))}
            {err('cat')}
          </fieldset>
        )}

        {step === 1 &&
          d.cat &&
          catOf(d.cat).fields.map((f) => (
            <label key={f.key} className={s.field}>
              <span>{f.label}{f.unit && ` (${f.unit})`}</span>
              {f.type === 'select' ? (
                <select className={s.input} value={d.attrs[f.key] ?? ''} aria-invalid={!!errors[f.key]} onChange={(e) => patch({ attrs: { ...d.attrs, [f.key]: e.target.value } })}>
                  <option value="">اختر</option>
                  {f.options?.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <input className={s.input} inputMode="numeric" value={d.attrs[f.key] ?? ''} aria-invalid={!!errors[f.key]} onChange={(e) => patch({ attrs: { ...d.attrs, [f.key]: e.target.value.replace(/\D/g, '') } })} />
              )}
              {err(f.key)}
            </label>
          ))}

        {step === 2 && (
          <>
            <label className={s.field}>
              <span>عنوان الإعلان</span>
              <input className={s.input} value={d.title} maxLength={60} aria-invalid={!!errors.title} onChange={(e) => patch({ title: e.target.value })} />
              {err('title')}
            </label>
            <label className={s.field}>
              <span>الوصف</span>
              <textarea className={s.input} rows={4} value={d.desc} maxLength={400} aria-invalid={!!errors.desc} onChange={(e) => patch({ desc: e.target.value })} />
              {err('desc')}
            </label>
            <label className={s.field}>
              <span>المدينة</span>
              <select className={s.input} value={d.city} aria-invalid={!!errors.city} onChange={(e) => patch({ city: e.target.value })}>
                <option value="">اختر المدينة</option>
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              {err('city')}
            </label>
            <label className={s.field}>
              <span>السعر (ر.س)</span>
              <input className={s.input} inputMode="numeric" value={d.price} aria-invalid={!!errors.price} onChange={(e) => patch({ price: e.target.value.replace(/\D/g, '') })} />
              {err('price')}
            </label>
            <label className={x.check}>
              <input type="checkbox" checked={d.negotiable} onChange={(e) => patch({ negotiable: e.target.checked })} />
              السعر قابل للتفاوض
            </label>
          </>
        )}

        {step === 3 && d.cat && (
          <>
            <p className={x.meta}>اختر اللقطات التي تظهر في إعلانك. الأولى هي صورة الغلاف، والصور هنا رسوم توضيحية.</p>
            <div className={x.slots}>
              {SHOTS.map((label, i) => {
                const at = d.photos.indexOf(i);
                return (
                  <button key={label} type="button" aria-pressed={at >= 0} onClick={() => patch({ photos: at >= 0 ? d.photos.filter((p) => p !== i) : [...d.photos, i] })}>
                    {at >= 0 ? <Art cat={d.cat as Cat} shot={i} /> : <Icon name="camera" size={28} />}
                    <span>{label}{at === 0 ? '، الغلاف' : at > 0 ? '، مضافة' : ''}</span>
                  </button>
                );
              })}
            </div>
            {err('photos')}
            <div className={x.preview}><strong>{d.title}</strong><span className={x.meta}>{catOf(d.cat).label}، {d.city}</span><b className={x.price}>{sar(Number(d.price))}</b></div>
          </>
        )}

        <div className={x.wizardNav}>
          {step > first && <button type="button" className={s.btn} onClick={() => { setStep(step - 1); setErrors({}); }} disabled={pending}><Icon name="chevR" size={16} /> السابق</button>}
          <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ النشر…' : step < STEPS.length - 1 ? 'التالي' : editing ? 'احفظ التعديلات' : 'انشر الإعلان'}</button>
        </div>
      </form>
    </div>
  );
}

/* ───────── chat ───────── */
function ChatList({ threads, ads, href, go }: { threads: Thread[]; ads: Ad[]; href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1>المحادثات</h1>
      {threads.length ? (
        <ul className={x.threads}>
          {threads.map((t) => {
            const ad = ads.find((a) => a.id === t.adId);
            const last = t.msgs[t.msgs.length - 1];
            if (!ad) return null;
            return (
              <li key={t.adId}>
                <Link to={href('chat', t.adId)} go={() => go('chat', t.adId)} className={x.thread}>
                  <span className={x.thumb}><Art cat={ad.cat} shot={ad.photos[0] ?? 0} /></span>
                  <span><strong>{t.peer}</strong><small>{ad.title}</small><small>{last?.offer ? `عرض بقيمة ${sar(last.offer)}` : last?.text}</small></span>
                  {t.unread && <span className={x.unread}>جديد</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty
          icon="message"
          title="لا توجد محادثات بعد"
          hint="افتح إعلاناً وراسل صاحبه."
          action={
            <Link to={href('home')} go={() => go('home')} className={s.btnPrimary}>تصفّح الإعلانات</Link>
          }
        />
      )}
    </div>
  );
}

function ChatRoom({
  ad,
  thread,
  typing,
  onSend,
  onOffer,
  onDecide,
  onRead,
  href,
  go,
}: {
  ad: Ad;
  thread?: Thread;
  typing: boolean;
  onSend: (text: string) => void;
  onOffer: () => void;
  onDecide: (msgId: string, v: OfferState) => void;
  onRead: () => void;
  href: Href;
  go: Go;
}) {
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const count = thread?.msgs.length ?? 0;
  const unread = !!thread?.unread;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [count, typing]);
  useEffect(() => {
    if (unread) onRead();
  }, [unread, onRead]);
  const peer = thread?.peer ?? ad.seller;
  const quick = ad.mine ? ['ما زال متوفراً', 'تعال للمعاينة اليوم'] : ['هل ما زال متوفراً؟', 'وين أقدر أعاين؟', 'كم آخر سعر؟'];

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || typing) return;
    onSend(text.trim());
    setText('');
  }

  return (
    <div className={`${x.page} ${x.room}`}>
      <Link to={href('chat')} go={() => go('chat')} className={x.back}><Icon name="arrowR" /> المحادثات</Link>
      <h1>{peer}</h1>
      <Link to={href('ad', ad.id)} go={() => go('ad', ad.id)} className={x.pinned}>
        <span className={x.thumb}><Art cat={ad.cat} shot={ad.photos[0] ?? 0} /></span>
        <span><strong>{ad.title}</strong><small>{sar(ad.price)}{ad.sold ? '، تم البيع' : ''}</small></span>
        <Icon name="chevL" />
      </Link>

      <div className={x.msgs} role="log" aria-live="polite">
        {!count && <p className={x.meta}>ابدأ المحادثة برسالة أو بعرض سعر.</p>}
        {thread?.msgs.map((m) => (
          <div key={m.id} className={m.from === 'me' ? x.mine : x.theirs}>
            {m.offer !== undefined && (
              <span className={x.offer}>
                <small>{m.from === 'me' ? 'عرضك' : 'عرض المشتري'}</small>
                <b>{sar(m.offer)}</b>
                <small>{m.state === 'accepted' ? 'مقبول' : m.state === 'declined' ? 'مرفوض' : 'بانتظار الرد'}</small>
              </span>
            )}
            {m.text && <p>{m.text}</p>}
            {m.from === 'them' && m.state === 'open' && !ad.sold && (
              <span className={x.decide}>
                <button type="button" className={s.btnPrimary} onClick={() => onDecide(m.id, 'accepted')}>اقبل وعلّم مباعاً</button>
                <button type="button" className={s.btn} onClick={() => onDecide(m.id, 'declined')}>ارفض</button>
              </span>
            )}
          </div>
        ))}
        {typing && <p className={x.typing}>{peer} يكتب…</p>}
        <div ref={end} />
      </div>

      <div className={x.composer}>
        <div className={x.quick}>
          {!ad.mine && !ad.sold && <button type="button" className={x.offerBtn} onClick={onOffer} disabled={typing}><Icon name="tag" size={14} /> قدّم عرضاً</button>}
          {quick.map((q) => (
            <button key={q} type="button" onClick={() => onSend(q)} disabled={typing}>{q}</button>
          ))}
        </div>
        <form onSubmit={submit}>
          <input className={s.input} value={text} maxLength={200} placeholder="اكتب رسالتك" aria-label="نص الرسالة" onChange={(e) => setText(e.target.value)} />
          <button type="submit" className={s.btnPrimary} aria-label="إرسال" disabled={!text.trim() || typing}><Icon name="send" /></button>
        </form>
      </div>
    </div>
  );
}

function OfferForm({ ad, onSubmit }: { ad: Ad; onSubmit: (value: number) => void }) {
  const [value, setValue] = useState(String(Math.round((ad.price * 0.92) / 10) * 10));
  const [error, setError] = useState('');
  return (
    <form
      className={s.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(value);
        if (!(n >= ad.price * 0.3)) setError(`أقل عرض مقبول للإرسال ${sar(Math.ceil(ad.price * 0.3))}.`);
        else if (n > ad.price) setError('عرضك أعلى من السعر المطلوب.');
        else onSubmit(n);
      }}
    >
      <p className={x.meta}>السعر المطلوب {sar(ad.price)}</p>
      <label className={s.field}>
        <span>عرضك (ر.س)</span>
        <input className={s.input} inputMode="numeric" value={value} aria-invalid={!!error} onChange={(e) => { setValue(e.target.value.replace(/\D/g, '')); setError(''); }} />
        {error && <em className={x.error} role="alert">{error}</em>}
      </label>
      <button type="submit" className={s.btnPrimary}>أرسل العرض</button>
    </form>
  );
}

/* ───────── my ads + saved searches ───────── */
function Mine({
  ads,
  saved,
  onSold,
  onPromote,
  onDelete,
  onRun,
  onAlerts,
  onRemoveSearch,
  href,
  go,
}: {
  ads: Ad[];
  saved: Saved[];
  onSold: (a: Ad) => void;
  onPromote: (a: Ad) => void;
  onDelete: (a: Ad) => void;
  onRun: (v: Saved) => void;
  onAlerts: (id: string) => void;
  onRemoveSearch: (v: Saved) => void;
  href: Href;
  go: Go;
}) {
  const [view, setView] = useState<'ads' | 'saved'>('ads');
  const own = ads.filter((a) => a.mine);
  return (
    <div className={x.page}>
      <h1>صفحتي</h1>
      <div className={x.switch} role="group" aria-label="العرض">
        <button type="button" aria-pressed={view === 'ads'} onClick={() => setView('ads')}>إعلاناتي (<span className={s.num}>{own.length}</span>)</button>
        <button type="button" aria-pressed={view === 'saved'} onClick={() => setView('saved')}>بحوثي المحفوظة (<span className={s.num}>{saved.length}</span>)</button>
      </div>

      {view === 'ads' &&
        (own.length ? (
          <ul className={x.ownList}>
            {own.map((a) => (
              <li key={a.id} className={x.own}>
                <Link to={href('ad', a.id)} go={() => go('ad', a.id)} className={x.ownTop}>
                  <span className={x.thumb}><Art cat={a.cat} shot={a.photos[0] ?? 0} /></span>
                  <span>
                    <strong>{a.title}</strong>
                    <small>{sar(a.price)}، <span className={s.num}>{a.views}</span> مشاهدة</small>
                    <small className={a.sold ? x.isSold : isPromoted(a) ? x.isPromo : x.isLive}>{a.sold ? 'مباع' : isPromoted(a) ? `مميز حتى ${gDate(a.promotedUntil as string)}` : 'معروض'}</small>
                  </span>
                </Link>
                <div className={x.ownActions}>
                  <Link to={href('post', a.id)} go={() => go('post', a.id)} className={x.tool}><Icon name="edit" /> تعديل</Link>
                  <button type="button" className={x.tool} onClick={() => onSold(a)}><Icon name={a.sold ? 'refresh' : 'check'} /> {a.sold ? 'أعد عرضه' : 'تم البيع'}</button>
                  <button type="button" className={x.tool} onClick={() => onPromote(a)} disabled={a.sold || isPromoted(a)}><Icon name="zap" /> ترويج</button>
                  <button type="button" className={`${x.tool} ${x.toolDanger}`} onClick={() => onDelete(a)}><Icon name="trash" /> حذف</button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            icon="tag"
            title="ليس لديك إعلانات"
            hint="أضف أول إعلان في أربع خطوات."
            action={
              <Link to={href('post')} go={() => go('post')} className={s.btnPrimary}>أضف إعلاناً</Link>
            }
          />
        ))}

      {view === 'saved' &&
        (saved.length ? (
          <ul className={x.ownList}>
            {saved.map((v) => {
              const found = ads.filter((a) => !a.mine && matches(a, v));
              const fresh = found.filter((a) => a.date > v.since).length;
              return (
                <li key={v.id} className={x.own}>
                  <strong>{searchLabel(v)}</strong>
                  <p className={x.meta}>{arCount(found.length, 'نتيجة واحدة', 'نتيجتان', 'نتائج', 'نتيجة')}{fresh > 0 && <mark>الجديد: {fresh}</mark>}</p>
                  <div className={x.ownActions}>
                    <button type="button" className={x.tool} onClick={() => onRun(v)}><Icon name="search" /> اعرض</button>
                    <button type="button" className={x.tool} aria-pressed={v.alerts} onClick={() => onAlerts(v.id)}><Icon name="bell" /> {v.alerts ? 'التنبيه مفعل' : 'التنبيه متوقف'}</button>
                    <button type="button" className={`${x.tool} ${x.toolDanger}`} onClick={() => onRemoveSearch(v)}><Icon name="trash" /> حذف</button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty
            icon="bell"
            title="لا توجد بحوث محفوظة"
            hint="اختر قسماً أو مدينة في الرئيسية ثم اضغط «احفظ البحث»."
            action={
              <Link to={href('home')} go={() => go('home')} className={s.btn}>إلى الرئيسية</Link>
            }
          />
        ))}
    </div>
  );
}

/* ───────── app ───────── */
type Overlay = { kind: 'offer' | 'promote' | 'delete'; id: string } | null;

export default function Mubawwab() {
  const { page, param, go, href } = useRoute<Page>('mubawwab', PAGES, 'home');
  const [ads, setAds] = usePersisted<Ad[]>('mubawwab:ads', seedAds);
  const [threads, setThreads] = usePersisted<Thread[]>('mubawwab:threads', seedThreads);
  const [saved, setSaved] = usePersisted<Saved[]>('mubawwab:saved', SEED_SAVED);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [typing, setTyping] = useState<string[]>([]);
  const [toast, showToast] = useToast();
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const live = timers.current;
    return () => live.forEach(clearTimeout);
  }, []);

  const ad = ads.find((a) => a.id === param);
  const titles: Record<Page, string> = { home: 'الإعلانات', ad: ad?.title ?? 'إعلان', post: param ? 'تعديل الإعلان' : 'إعلان جديد', chat: 'المحادثات', mine: 'صفحتي' };
  useTitle(`${titles[page]} — مبوّب`);

  const patchAd = (id: string, p: Partial<Ad>) => setAds((list) => list.map((a) => (a.id === id ? { ...a, ...p } : a)));
  const addMsg = (target: Ad, msg: Msg) =>
    setThreads((list) => {
      const t = list.find((v) => v.adId === target.id) ?? { adId: target.id, peer: target.seller, unread: false, msgs: [] };
      return [{ ...t, msgs: [...t.msgs, msg] }, ...list.filter((v) => v.adId !== target.id)];
    });
  const setOfferState = (adId: string, msgId: string, state: OfferState) =>
    setThreads((list) => list.map((t) => (t.adId === adId ? { ...t, msgs: t.msgs.map((m) => (m.id === msgId ? { ...m, state } : m)) } : t)));
  const markRead = (adId: string) => setThreads((list) => list.map((t) => (t.adId === adId ? { ...t, unread: false } : t)));

  /** every pending reply keeps its own timer, so one chat never cancels another's offer verdict */
  function answer(target: Ad, text: string, after?: () => void) {
    setTyping((list) => [...list, target.id]);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setTyping((list) => {
        const at = list.indexOf(target.id);
        return list.filter((_, i) => i !== at);
      });
      after?.();
      addMsg(target, { id: uid(), from: 'them', text, at: todayIso() });
    }, 1400);
    timers.current.add(timer);
  }

  function send(target: Ad, text: string) {
    addMsg(target, { id: uid(), from: 'me', text, at: todayIso() });
    answer(target, target.mine ? 'تمام، شكراً لك.' : replyTo(target, text));
  }

  function offer(target: Ad, value: number) {
    const id = uid();
    addMsg(target, { id, from: 'me', text: '', offer: value, state: 'open', at: todayIso() });
    const res = sellerAnswer(target, value);
    answer(target, res.text, () => setOfferState(target.id, id, res.verdict));
    setOverlay(null);
    go('chat', target.id);
  }

  function publish(d: Draft, editing?: Ad) {
    if (!d.cat) return;
    const data = { cat: d.cat, attrs: d.attrs, title: d.title.trim(), desc: d.desc.trim(), city: d.city, price: Number(d.price), negotiable: d.negotiable, photos: d.photos };
    const id = editing?.id ?? `ad-${uid()}`;
    if (editing) patchAd(id, data);
    else setAds((list) => [{ ...data, id, date: todayIso(), seller: 'أنت', mine: true, sold: false, views: 0 }, ...list]);
    showToast(editing ? 'حُفظت التعديلات' : 'نُشر إعلانك');
    go('ad', id);
  }

  const sameSearch = (v: Saved) => v.cat === filters.cat && v.city === filters.city && v.q.trim() === filters.q.trim();
  const unread = threads.filter((t) => t.unread).length;
  const target = overlay ? ads.find((a) => a.id === overlay.id) : undefined;

  function content() {
    switch (page) {
      case 'home':
        return (
          <Home
            ads={ads}
            filters={filters}
            setFilters={setFilters}
            saved={saved.some(sameSearch)}
            onSave={() => { setSaved((list) => [{ ...filters, id: uid(), since: todayIso(), alerts: true }, ...list]); showToast('حُفظ البحث في صفحتك'); }}
            href={href}
            go={go}
          />
        );
      case 'ad':
        return ad ? <AdPage key={ad.id} ad={ad} onOffer={() => setOverlay({ kind: 'offer', id: ad.id })} href={href} go={go} /> : <NotFound text="ربما حذفه صاحبه أو تغيّر الرابط." href={href} go={go} />;
      case 'post':
        if (param && !ad?.mine) return <NotFound text="لا يمكنك تعديل هذا الإعلان." href={href} go={go} />;
        return <Wizard key={param || 'new'} editing={param ? ad : undefined} onPublish={(d) => publish(d, param ? ad : undefined)} />;
      case 'chat':
        if (!param) return <ChatList threads={threads} ads={ads} href={href} go={go} />;
        if (!ad) return <NotFound text="المحادثة مرتبطة بإعلان غير موجود." href={href} go={go} />;
        return (
          <ChatRoom
            key={ad.id}
            ad={ad}
            thread={threads.find((t) => t.adId === ad.id)}
            typing={typing.includes(ad.id)}
            onSend={(text) => send(ad, text)}
            onOffer={() => setOverlay({ kind: 'offer', id: ad.id })}
            onDecide={(msgId, v) => {
              setOfferState(ad.id, msgId, v);
              if (v === 'accepted') patchAd(ad.id, { sold: true });
              addMsg(ad, { id: uid(), from: 'me', text: v === 'accepted' ? 'قبلت عرضك، نتفق على الاستلام.' : 'أعتذر، العرض لا يناسبني.', at: todayIso() });
              showToast(v === 'accepted' ? 'قُبل العرض وعُلّم الإعلان مباعاً' : 'رُفض العرض');
            }}
            onRead={() => markRead(ad.id)}
            href={href}
            go={go}
          />
        );
      case 'mine':
        return (
          <Mine
            ads={ads}
            saved={saved}
            onSold={(a) => { patchAd(a.id, { sold: !a.sold }); showToast(a.sold ? 'عاد الإعلان للعرض' : 'عُلّم مباعاً، ويمكنك إعادته'); }}
            onPromote={(a) => setOverlay({ kind: 'promote', id: a.id })}
            onDelete={(a) => setOverlay({ kind: 'delete', id: a.id })}
            onRun={(v) => { setFilters({ cat: v.cat, city: v.city, q: v.q }); setSaved((list) => list.map((i) => (i.id === v.id ? { ...i, since: todayIso() } : i))); go('home'); }}
            onAlerts={(id) => setSaved((list) => list.map((i) => (i.id === id ? { ...i, alerts: !i.alerts } : i)))}
            onRemoveSearch={(v) => { setSaved((list) => list.filter((i) => i.id !== v.id)); showToast('حُذف البحث المحفوظ'); }}
            href={href}
            go={go}
          />
        );
    }
  }

  const tab: Page = page === 'ad' ? 'home' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}:${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideName}>مبوّب</p>
          <p>إعلانات مبوبة بروح الجريدة: قص ما يعجبك، وتفاوض مباشرة مع صاحبه.</p>
          <ul>
            {CATS.map((c) => (
              <li key={c.id}>
                <Link
                  to={href('home')}
                  go={() => { setFilters({ ...NO_FILTERS, cat: c.id }); go('home'); }}
                >
                  <span>{c.label}</span>
                  <span className={s.num}>{ads.filter((a) => a.cat === c.id && !a.sold).length}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'home', label: 'الإعلانات', icon: 'home' },
            { id: 'post', label: 'أضف إعلاناً', icon: 'plus' },
            { id: 'chat', label: 'المحادثات', icon: 'message', count: unread },
            { id: 'mine', label: 'صفحتي', icon: 'user' },
          ]}
          current={tab}
          href={(p) => href(p)}
          go={(p) => go(p)}
        />
      }
      overlay={
        <>
          {overlay?.kind === 'offer' && target && <Sheet title="قدّم عرضك" onClose={() => setOverlay(null)}><OfferForm ad={target} onSubmit={(v) => offer(target, v)} /></Sheet>}
          {overlay?.kind === 'promote' && target && (
            <Sheet title="روّج إعلانك" onClose={() => setOverlay(null)}>
              <p className={x.meta}>الأسعار تجريبية وتشمل ضريبة القيمة المضافة 15%. لا يُخصم أي مبلغ.</p>
              <div className={x.plans}>
                {PLANS.map((p) => (
                  <button
                    key={p.days}
                    type="button"
                    onClick={() => { patchAd(target.id, { promotedUntil: addDays(todayIso(), p.days) }); setOverlay(null); showToast('صار إعلانك في أعلى الصفحة'); }}
                  >
                    <span>{p.label}</span>
                    <b>{sar(p.price * 1.15, 2)}</b>
                  </button>
                ))}
              </div>
            </Sheet>
          )}
          {overlay?.kind === 'delete' && target && (
            <Dialog title="حذف الإعلان؟" onClose={() => setOverlay(null)}>
              <p>سيُحذف «{target.title}» ومحادثاته، ولا يمكن استرجاعه.</p>
              <div className={x.wizardNav}>
                <button type="button" className={s.btn} onClick={() => setOverlay(null)}>تراجع</button>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    setAds((list) => list.filter((a) => a.id !== target.id));
                    setThreads((list) => list.filter((t) => t.adId !== target.id));
                    setOverlay(null);
                    showToast('حُذف الإعلان');
                  }}
                >
                  احذف
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {content()}
    </PhoneStage>
  );
}
