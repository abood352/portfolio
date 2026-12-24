import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/el-messiri/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './mubawwab.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast, s } from '../ui';

const PAGES = ['home', 'ad', 'post', 'chat', 'mine'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── categories ───────── */
type Cat = 'cars' | 'homes' | 'tech' | 'furniture';

interface FieldDef { key: string; label: string; type: 'number' | 'select'; options?: string[]; unit?: string; min?: number; max?: number; }

const CATS: { id: Cat; label: string; fields: FieldDef[] }[] = [
  {
    id: 'cars',
    label: 'سيارات',
    fields: [
      { key: 'year', label: 'سنة الصنع', type: 'number', min: 1990, max: 2027 },
      { key: 'km', label: 'الممشى', type: 'number', unit: 'كم', min: 0, max: 900000 },
      { key: 'gear', label: 'ناقل الحركة', type: 'select', options: ['أوتوماتيك', 'عادي'] },
    ],
  },
  {
    id: 'homes',
    label: 'عقار',
    fields: [
      { key: 'deal', label: 'نوع العرض', type: 'select', options: ['إيجار سنوي', 'بيع'] },
      { key: 'rooms', label: 'عدد الغرف', type: 'number', min: 1, max: 20 },
      { key: 'area', label: 'المساحة', type: 'number', unit: 'م²', min: 20, max: 5000 },
    ],
  },
  {
    id: 'tech',
    label: 'إلكترونيات',
    fields: [
      { key: 'state', label: 'الحالة', type: 'select', options: ['جديد', 'مستعمل نظيف', 'يحتاج صيانة'] },
      { key: 'warranty', label: 'الضمان المتبقي', type: 'number', unit: 'شهر', min: 0, max: 36 },
    ],
  },
  {
    id: 'furniture',
    label: 'أثاث',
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
  { days: 3, price: 29, label: 'ثلاثة أيام' },
  { days: 7, price: 59, label: 'أسبوع' },
  { days: 14, price: 99, label: 'أسبوعان' },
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
  /** photos picked by the owner, as data URLs; the drawing is only a fallback */
  images?: string[];
  phone?: string;
  attrs: Record<string, string>;
}

type OfferState = 'open' | 'accepted' | 'declined';
interface Msg { id: string; from: 'me' | 'them'; text: string; offer?: number; state?: OfferState; counter?: number; at: string; time?: string; }
interface Thread { adId: string; peer: string; unread: boolean; msgs: Msg[]; }
interface Saved { id: string; cat: Cat | ''; city: string; q: string; since: string; max?: string; }
type Sort = 'new' | 'cheap' | 'dear';
interface Filters { cat: Cat | ''; city: string; q: string; max?: string; sort?: Sort; }
const NO_FILTERS: Filters = { cat: '', city: '', q: '' };

function seedAds(): Ad[] {
  const t = todayIso();
  const ad = (id: string, cat: Cat, title: string, price: number, city: string, ago: number, seller: string, attrs: Record<string, string>, desc: string, extra: Partial<Ad> = {}): Ad => ({
    id, cat, title, price, city, seller, attrs, desc, date: addDays(t, -ago), negotiable: true, mine: seller === 'أنت', sold: false, views: 40 + ((price + ago * 37) % 380), photos: [0, 1, 2], ...extra,
  });
  return [
    ad('sedan-21', 'cars', 'كامري 2021 GLE فضي، ماشي 74 ألف', 58500, 'الرياض', 0, 'ماجد العتيبي', { year: '2021', km: '74000', gear: 'أوتوماتيك' }, 'مالك واحد، صيانة الوكالة، كفرات جديدة. فيها خدش في الصدام الخلفي. المعاينة بالنرجس بعد المغرب.', { views: 431, photos: [0, 1, 2, 3], promotedUntil: addDays(t, 4) }),
    ad('flat-rawdah', 'homes', 'للإيجار شقة 3 غرف وصالة بحي الروضة', 36000, 'جدة', 1, 'هند الغامدي', { deal: 'إيجار سنوي', rooms: '3', area: '140' }, 'للإيجار شقة 3 غرف وصالة بحي الروضة، دور ثاني، قريبة من مجمع المدارس. المكيفات راكبة وفيه موقف.', { views: 1206, photos: [0, 2, 3], promotedUntil: t }),
    ad('laptop-pro', 'tech', 'ماك بوك برو 16 M1 Pro رام 16', 4350, 'الدمام', 2, 'سلطان الدوسري', { state: 'مستعمل نظيف', warranty: '0' }, 'للبيع، استعمال تصميم سنة ونص. معه الشاحن الأصلي. السعر حد.', { views: 87, photos: [0, 2], negotiable: false }),
    ad('majlis', 'furniture', 'مجلس 9 قطع قماش رمادي مع طاولة', 2750, 'بريدة', 4, 'أم راشد', { state: 'مستعمل نظيف', material: 'قماش', pieces: '9' }, 'للبيع على السوم. ننتقل لبيت أصغر، والنقل على المشتري.', { views: 156, photos: [0, 2, 3] }),
    ad('suv-19', 'cars', 'لاندكروزر GXR 2019 أبيض', 147500, 'تبوك', 7, 'فهد البلوي', { year: '2019', km: '132480', gear: 'أوتوماتيك' }, 'ماشي 132 ألف، بدون حوادث، معه شبك سطح وكفرات رملية.', { views: 1874, photos: [0, 1] }),
    ad('camera-m', 'tech', 'كاميرا Full Frame مع عدستين', 3100, 'أبها', 11, 'ريم القحطاني', { state: 'مستعمل نظيف', warranty: '0' }, '', { views: 64, photos: [0] }),
    ad('floor-abha', 'homes', 'دور علوي 260 م² مع سطح بحي المنسك', 620000, 'أبها', 26, 'عبدالله الشهري', { deal: 'بيع', rooms: '5', area: '260' }, 'بناء 1444، خزان مستقل ومدخل خاص. الصك جاهز.', { views: 932, negotiable: false, photos: [] }),
    ad('bed-jed', 'furniture', 'غرفة نوم خشب 6 قطع', 1800, 'جدة', 17, 'تركي الزهراني', { state: 'مستعمل نظيف', material: 'خشب', pieces: '6' }, 'انباعت من البيت مباشرة، الدولاب يحتاج فك عند النقل.', { views: 377, photos: [0, 1], sold: true }),
    ad('my-desk', 'furniture', 'مكتب خشب 140 سم مع كرسي دوار', 650, 'الرياض', 5, 'أنت', { state: 'مستعمل نظيف', material: 'خشب', pieces: '2' }, 'مقاس 140 في 70 سم، فيه درجين بقفل.', { views: 87, photos: [0, 2] }),
    ad('my-phone', 'tech', 'آيفون 13 برو 256 أزرق، البطارية 86%', 1900, 'الرياض', 9, 'أنت', { state: 'مستعمل نظيف', warranty: '0' }, 'الشاشة بدون خدوش، معه الكرتون والسلك.', { views: 214, photos: [0] }),
  ];
}

function seedThreads(): Thread[] {
  const today = todayIso();
  const y = addDays(today, -1);
  return [
    {
      adId: 'my-desk',
      peer: 'نواف الحربي',
      unread: true,
      msgs: [
        { id: 'n1', from: 'them', text: 'السلام عليكم، المكتب موجود؟', at: y, time: '21:14' },
        { id: 'n2', from: 'me', text: 'وعليكم السلام، موجود بحي الياسمين.', at: y, time: '21:30' },
        { id: 'n3', from: 'them', text: 'أقدر أمر الليلة، هذا سومي.', offer: 550, state: 'open', at: today, time: '09:05' },
      ],
    },
    {
      adId: 'majlis',
      peer: 'أم راشد',
      unread: false,
      msgs: [
        { id: 'r1', from: 'me', text: 'كم مقاس الكنب الطويل؟', at: y, time: '16:42' },
        { id: 'r2', from: 'them', text: 'ثلاث متر ونص، والباقي مترين.', at: y, time: '18:03' },
      ],
    },
    {
      adId: 'my-phone',
      peer: 'ياسر المطيري',
      unread: false,
      msgs: [
        { id: 'y1', from: 'them', text: '', offer: 1400, state: 'declined', at: addDays(today, -3), time: '13:20' },
        { id: 'y2', from: 'me', text: 'ما يمديني، السعر قليل.', at: addDays(today, -3), time: '13:52' },
      ],
    },
  ];
}

const SEED_SAVED: Saved[] = [
  { id: 'sv-cars', cat: 'cars', city: 'الرياض', q: '', since: addDays(todayIso(), -2) },
  { id: 'sv-home', cat: 'homes', city: '', q: 'شقه', since: addDays(todayIso(), -3) },
];

/* ───────── helpers ───────── */
const norm = (v: string) => v.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();

const matches = (a: Ad, f: Filters) =>
  !a.sold && (!f.cat || a.cat === f.cat) && (!f.city || a.city === f.city) && (!f.max || a.price <= Number(f.max)) && norm(`${a.title} ${a.desc} ${a.city} ${a.seller}`).includes(norm(f.q));

const isPromoted = (a: Ad) => !!a.promotedUntil && a.promotedUntil >= todayIso() && !a.sold;

function ago(iso: string) { const d = daysBetween(iso, todayIso()); return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : `قبل ${arCount(d, 'يوم', 'يومين', 'أيام', 'يوماً')}`; }

const attrText = (def: FieldDef, value: string) => (def.unit ? `${fmt(Number(value))} ${def.unit}` : value);

const searchLabel = (f: Filters) =>
  [f.cat ? catOf(f.cat).label : 'كل الأقسام', f.city || 'كل المدن', f.q.trim() && `«${f.q.trim()}»`, f.max && `حد ${sar(Number(f.max))}`].filter(Boolean).join('، ');

/** the simulated seller answers an offer from how close it is to the asking price */
function sellerAnswer(ad: Ad, offer: number): { verdict: OfferState; text: string; counter?: number } {
  const floor = ad.negotiable ? Math.ceil((ad.price * 0.9) / 10) * 10 : ad.price;
  if (offer >= floor) return { verdict: 'accepted', text: `تم، ${sar(offer)}. متى تقدر تمر؟` };
  return { verdict: 'declined', text: `ما يمديني، آخرها ${sar(floor)}.`, counter: floor };
}

function replyTo(ad: Ad, text: string) {
  if (/متوفر|موجود/.test(text)) return 'إيه موجود.';
  if (/وين|موقع|معاينة|أشوف/.test(text)) return `المعاينة في ${ad.city}، أرسل لك الموقع إذا اتفقنا.`;
  if (/سعر|آخر|كم/.test(text)) return ad.negotiable ? 'على السوم، أرسل سومك.' : 'السعر حد الله يوفقك.';
  return 'تمام، متى تقدر تمر؟';
}

const nowTime = () => new Date().toTimeString().slice(0, 5);
const msgWhen = (m: Msg) => (m.at === todayIso() ? (m.time ?? 'اليوم') : ago(m.at));

const adText = (a: Ad) =>
  [
    `للبيع: ${a.title}`,
    `السعر: ${sar(a.price)}${a.negotiable ? '، على السوم' : '، حد'}`,
    ...catOf(a.cat).fields.filter((f) => a.attrs[f.key]).map((f) => `${f.label}: ${attrText(f, a.attrs[f.key])}`),
    `المدينة: ${a.city}`,
    a.desc,
    a.phone ? `الجوال: ${a.phone}` : '',
  ].filter(Boolean).join('\n');

/** resize a picked photo to 640px so a few of them fit in local storage */
function shrink(file: File) {
  return new Promise<string>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 640 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * k);
      canvas.height = Math.round(img.height * k);
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.65));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable image')); };
    img.src = url;
  });
}

function fitsStorage(images: string[]) {
  try {
    localStorage.setItem('mubawwab:probe', JSON.stringify(images));
    localStorage.removeItem('mubawwab:probe');
    return true;
  } catch {
    return false;
  }
}

const hasPic = (a: Ad) => !!(a.images?.length || a.photos.length);

/** a stable six-digit ad number derived from the id */
const adNo = (id: string) => 400000 + ([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7));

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

/** the owner's photo when there is one, otherwise the drawing */
function Pic({ ad, i = 0, label }: { ad: Ad; i?: number; label?: string }) {
  const src = ad.images?.[i];
  return src ? <img className={`${x.art} ${x.pic}`} src={src} alt={label ? `صورة ${i + 1} من الإعلان` : ''} /> : <Art cat={ad.cat} shot={ad.photos[i] ?? 0} label={label} />;
}

function Share({ ad, onCopy }: { ad: Ad; onCopy: (a: Ad) => void }) {
  return (
    <>
      <button type="button" className={x.tool} onClick={() => onCopy(ad)}>انسخ نص الإعلان</button>
      <a className={x.tool} href={`https://wa.me/?text=${encodeURIComponent(adText(ad))}`} target="_blank" rel="noopener noreferrer">واتساب</a>
    </>
  );
}

/** one classified line; only a paid ad is framed */
function RowBody({ ad, children }: { ad: Ad; children?: ReactNode }) {
  return (
    <>
      {isPromoted(ad) && <span className={x.paidMark}>إعلان مدفوع</span>}
      <span className={x.rowText}>
        <strong>{ad.title}</strong>
        <span className={x.meta}>{ad.city}، {ago(ad.date)}</span>
        <b className={x.price}>{sar(ad.price)}</b>
        {children}
      </span>
      {hasPic(ad) && <span className={x.thumb}><Pic ad={ad} /></span>}
    </>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p className={x.meta}>{hint}</p>}
      {action}
    </div>
  );
}

function NotFound({ text, href, go }: { text: string; href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1>الإعلان غير موجود</h1>
      <Blank title={text} action={<Link to={href('home')} go={() => go('home')} className={x.btnPrimary}>العودة إلى الإعلانات</Link>} />
    </div>
  );
}

/* ───────── home ───────── */
function Home({ ads, filters, setFilters, saved, onSave, href, go }: { ads: Ad[]; filters: Filters; setFilters: (f: Filters) => void; saved: boolean; onSave: () => void; href: Href; go: Go }) {
  const list = ads.filter((a) => matches(a, filters)).sort((a, b) =>
    filters.sort === 'cheap' ? a.price - b.price : filters.sort === 'dear' ? b.price - a.price : Number(isPromoted(b)) - Number(isPromoted(a)) || b.date.localeCompare(a.date));
  const active = !!(filters.cat || filters.city || filters.q.trim() || filters.max);
  return (
    <div className={x.page}>
      <header className={x.masthead}>
        <h1>مبوّب</h1>
        <p className={x.meta}>{arCount(ads.filter((a) => !a.sold).length, 'إعلان واحد', 'إعلانان', 'إعلانات', 'إعلاناً')}</p>
      </header>

      <label className={x.search}>
        <Icon name="search" />
        <input type="search" value={filters.q} placeholder="ابحث: كامري، شقة، جدة" aria-label="بحث في الإعلانات" onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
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

      <div className={x.sortRow}>
        <label><span>الترتيب</span>
          <select className={x.input} value={filters.sort ?? 'new'} onChange={(e) => setFilters({ ...filters, sort: e.target.value as Sort })}>
            <option value="new">الأحدث</option>
            <option value="cheap">الأرخص</option>
            <option value="dear">الأغلى</option>
          </select>
        </label>
        <label><span>أعلى سعر (ر.س)</span>
          <input className={x.input} inputMode="numeric" value={filters.max ?? ''} onChange={(e) => setFilters({ ...filters, max: e.target.value.replace(/\D/g, '') })} />
        </label>
        <p className={x.meta} role="status">{list.length ? arCount(list.length, 'إعلان واحد', 'إعلانان', 'إعلانات', 'إعلاناً') : 'ولا إعلان'}</p>
      </div>

      {!ads.length ? (
        <Blank title="ما عندك إعلانات، أضف أول إعلان" action={<Link to={href('post')} go={() => go('post')} className={x.btnPrimary}>أضف إعلان</Link>} />
      ) : list.length ? (
        CATS.map((c) => {
          const rows = list.filter((a) => a.cat === c.id);
          if (!rows.length) return null;
          return (
            <section key={c.id} className={x.group} aria-label={c.label}>
              <div className={x.groupHead}>
                <h2>{c.label}</h2>
                <span className={`${x.meta} ${s.num}`}>{rows.length}</span>
              </div>
              <ul className={x.rows}>
                {rows.map((a) => (
                  <li key={a.id} className={isPromoted(a) ? x.paid : undefined}>
                    <Link to={href('ad', a.id)} go={() => go('ad', a.id)} className={x.row}><RowBody ad={a} /></Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      ) : (
        <Blank
          title="ما فيه إعلانات بهذا البحث"
          hint="غيّر المدينة أو ارفع أعلى سعر."
          action={<button type="button" className={x.btn} onClick={() => setFilters(NO_FILTERS)}>امسح البحث</button>}
        />
      )}
    </div>
  );
}

/* ───────── ad page ───────── */
function AdPage({ ad, agreed, onOffer, onCopy, href, go }: { ad: Ad; agreed?: number; onOffer: () => void; onCopy: (a: Ad) => void; href: Href; go: Go }) {
  const [shot, setShot] = useState(0);
  const count = ad.images?.length || ad.photos.length;
  const current = Math.min(shot, count - 1);
  return (
    <div className={x.page}>
      <Link to={href('home')} go={() => go('home')} className={x.back}><Icon name="arrowR" /> كل الإعلانات</Link>
      {count > 0 && <div className={x.gallery}><Pic ad={ad} i={current} label={`رسم توضيحي: ${SHOTS[ad.photos[current] ?? 0]}`} />{ad.sold && <span className={x.soldStamp}>تم البيع</span>}</div>}
      {count > 1 && (
        <div className={x.thumbs}>
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" aria-pressed={i === current} aria-label={`صورة ${i + 1}`} onClick={() => setShot(i)}><Pic ad={ad} i={i} /></button>
          ))}
        </div>
      )}

      <article className={x.article}>
        <h1>{ad.title}</h1>
        <p className={x.bigPrice}><b>{sar(ad.price)}</b><span>{ad.negotiable ? 'على السوم' : 'حد'}</span></p>
        <p className={x.meta}>{catOf(ad.cat).label}، {ad.city}، نُشر {ago(ad.date)}، <span className={s.num}>{ad.views}</span> مشاهدة</p>
        <dl className={x.specs}>
          {catOf(ad.cat).fields.map(
            (f) =>
              ad.attrs[f.key] !== undefined && <div key={f.key}><dt>{f.label}</dt><dd>{attrText(f, ad.attrs[f.key])}</dd></div>,
          )}
          <div><dt>رقم الإعلان</dt><dd className={s.num}>{adNo(ad.id)}</dd></div>
        </dl>
        {ad.desc && <p>{ad.desc}</p>}
        <p className={x.seller}><span aria-hidden="true">{ad.seller[0]}</span>{ad.mine ? 'هذا إعلانك' : `المعلن: ${ad.seller}`}</p>
      </article>

      <div className={x.actionBar}>
        {ad.mine ? (
          <>
            <Link to={href('post', ad.id)} go={() => go('post', ad.id)} className={x.btnPrimary}>تعديل</Link>
            <Share ad={ad} onCopy={onCopy} />
          </>
        ) : ad.sold ? (
          <p>انباع، ما عاد متاح.</p>
        ) : (
          <>
            <Link to={href('chat', ad.id)} go={() => go('chat', ad.id)} className={x.btn}>راسل المعلن</Link>
            {agreed !== undefined ? <p className={x.agreed}>متفق على {sar(agreed)}</p> : ad.negotiable && <button type="button" className={x.btnPrimary} onClick={onOffer}>قدّم سومك</button>}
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
  images: string[];
  phone: string;
}
const STEPS = ['القسم', 'المواصفات', 'الوصف والسعر', 'الصور'];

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
    if (d.phone && !/^05\d{8}$/.test(d.phone)) e.phone = 'رقم الجوال 10 أرقام ويبدأ بـ 05.';
  }
  return e;
}

function Wizard({ editing, onPublish }: { editing?: Ad; onPublish: (d: Draft) => void }) {
  const [step, setStep] = useState(editing ? 1 : 0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const [d, setD] = useState<Draft>(() =>
    editing
      ? { cat: editing.cat, attrs: editing.attrs, title: editing.title, desc: editing.desc, city: editing.city, price: String(editing.price), negotiable: editing.negotiable, photos: editing.photos, images: editing.images ?? [], phone: editing.phone ?? '' }
      : { cat: '', attrs: {}, title: '', desc: '', city: '', price: '', negotiable: true, photos: [], images: [], phone: '' },
  );
  const patch = (p: Partial<Draft>) => { setD((v) => ({ ...v, ...p })); setErrors({}); };
  const first = editing ? 1 : 0;

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    const picked = Array.from(files).slice(0, 4 - d.images.length);
    try {
      const added = await Promise.all(picked.map(shrink));
      setD((v) => ({ ...v, images: [...v.images, ...added].slice(0, 4) }));
      setErrors(fitsStorage([...d.images, ...added]) ? {} : { photos: 'مساحة التخزين ممتلئة، الصور ما راح تنحفظ بعد إغلاق الصفحة. احذف صورة أو إعلان قديم.' });
    } catch {
      setErrors({ photos: 'تعذر قراءة الصورة، جرّب ملف JPG أو PNG.' });
    }
  }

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
      <p className={x.meta} aria-live="polite">الخطوة {step + 1} من {STEPS.length}: {STEPS[step]}</p>

      <form className={x.form} onSubmit={next} noValidate>
        {step === 0 && (
          <fieldset className={x.catPick}>
            <legend>وش تبي تبيع؟</legend>
            {CATS.map((c) => (
              <label key={c.id}>
                <input type="radio" name="cat" checked={d.cat === c.id} onChange={() => patch({ cat: c.id, attrs: {}, photos: [] })} />
                <span>{c.label}</span>
              </label>
            ))}
            {err('cat')}
          </fieldset>
        )}

        {step === 1 &&
          d.cat &&
          catOf(d.cat).fields.map((f) => (
            <label key={f.key} className={x.field}>
              <span>{f.label}{f.unit && ` (${f.unit})`}</span>
              {f.type === 'select' ? (
                <select className={x.input} value={d.attrs[f.key] ?? ''} aria-invalid={!!errors[f.key]} onChange={(e) => patch({ attrs: { ...d.attrs, [f.key]: e.target.value } })}>
                  <option value="">اختر</option>
                  {f.options?.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <input className={x.input} inputMode="numeric" value={d.attrs[f.key] ?? ''} aria-invalid={!!errors[f.key]} onChange={(e) => patch({ attrs: { ...d.attrs, [f.key]: e.target.value.replace(/\D/g, '') } })} />
              )}
              {err(f.key)}
            </label>
          ))}

        {step === 2 && (
          <>
            <label className={x.field}>
              <span>عنوان الإعلان</span>
              <input className={x.input} value={d.title} maxLength={60} aria-invalid={!!errors.title} onChange={(e) => patch({ title: e.target.value })} />
              {err('title')}
            </label>
            <label className={x.field}>
              <span>الوصف</span>
              <textarea className={x.input} rows={4} value={d.desc} maxLength={400} aria-invalid={!!errors.desc} onChange={(e) => patch({ desc: e.target.value })} />
              {err('desc')}
            </label>
            <label className={x.field}>
              <span>المدينة</span>
              <select className={x.input} value={d.city} aria-invalid={!!errors.city} onChange={(e) => patch({ city: e.target.value })}>
                <option value="">اختر المدينة</option>
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              {err('city')}
            </label>
            <label className={x.field}>
              <span>السعر (ر.س)</span>
              <input className={x.input} inputMode="numeric" value={d.price} aria-invalid={!!errors.price} onChange={(e) => patch({ price: e.target.value.replace(/\D/g, '') })} />
              {err('price')}
            </label>
            <label className={x.check}>
              <input type="checkbox" checked={d.negotiable} onChange={(e) => patch({ negotiable: e.target.checked })} />
              على السوم (قابل للتفاوض)
            </label>
            <label className={x.field}>
              <span>رقم الجوال (اختياري)</span>
              <input className={x.input} type="tel" inputMode="numeric" dir="ltr" maxLength={10} placeholder="05xxxxxxxx" value={d.phone} aria-invalid={!!errors.phone} onChange={(e) => patch({ phone: e.target.value.replace(/\D/g, '') })} />
              {err('phone')}
            </label>
          </>
        )}

        {step === 3 && d.cat && (
          <>
            <label className={x.field}>
              <span>صور الإعلان (حتى 4)</span>
              <input className={x.input} type="file" accept="image/*" multiple disabled={d.images.length >= 4} onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} />
            </label>
            <p className={x.meta}>{d.images.length ? 'الأولى هي الغلاف. اضغط على الصورة لحذفها.' : d.photos.length ? 'الإعلان فيه رسوم توضيحية، وصورك تحل محلها.' : 'بدون صور ينزل الإعلان نصاً فقط. الصور تبقى على هذا الجهاز.'}</p>
            {d.images.length > 0 && (
              <div className={x.slots}>
                {d.images.map((src, i) => (
                  <button key={i} type="button" aria-label={`احذف الصورة ${i + 1}`} onClick={() => patch({ images: d.images.filter((_, n) => n !== i) })}>
                    <img className={`${x.art} ${x.pic}`} src={src} alt="" />
                    <span>{i === 0 ? 'الغلاف' : `صورة ${i + 1}`}</span>
                  </button>
                ))}
              </div>
            )}
            {err('photos')}
            <div className={x.preview}>
              <div className={x.row}><RowBody ad={{ id: 'preview', cat: d.cat, attrs: d.attrs, title: d.title, desc: d.desc, city: d.city, price: Number(d.price), negotiable: d.negotiable, photos: d.photos, images: d.images, date: editing?.date ?? todayIso(), seller: 'أنت', mine: true, sold: editing?.sold ?? false, views: 0 }} /></div>
            </div>
          </>
        )}

        <div className={x.wizardNav}>
          {step > first && <button type="button" className={x.btn} onClick={() => { setStep(step - 1); setErrors({}); }} disabled={pending}>السابق</button>}
          <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'ننشر…' : step < STEPS.length - 1 ? 'التالي' : editing ? 'احفظ' : 'انشر'}</button>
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
        <ul className={`${x.rows} ${x.ownList}`}>
          {threads.map((t) => {
            const ad = ads.find((a) => a.id === t.adId);
            const last = t.msgs[t.msgs.length - 1];
            if (!ad) return null;
            return (
              <li key={t.adId}>
                <Link to={href('chat', t.adId)} go={() => go('chat', t.adId)} className={`${x.row} ${x.threadRow}`}>
                  <span className={x.rowText}>
                    <strong>{t.peer}</strong>
                    <span className={x.line}>{ad.title}</span>
                    <span className={x.line}>{last?.offer ? `سوم ${sar(last.offer)}` : last?.text}{last ? `، ${msgWhen(last)}` : ''}</span>
                  </span>
                  {t.unread && <span className={x.unread} aria-label="رسالة غير مقروءة">1</span>}
                  {hasPic(ad) && <span className={x.thumb}><Pic ad={ad} /></span>}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Blank title="ما فيه محادثات" hint="افتح إعلان وراسل صاحبه." action={<Link to={href('home')} go={() => go('home')} className={x.btnPrimary}>تصفّح الإعلانات</Link>} />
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
  onAccept,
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
  onAccept: (amount: number) => void;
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
  const quick = ad.mine ? ['موجود', 'تقدر تمر اليوم'] : ['موجود؟', 'وين المعاينة؟', 'كم آخر سعر؟'];

  const agreed = thread?.msgs.find((m) => m.offer !== undefined && m.state === 'accepted')?.offer;
  const counter = [...(thread?.msgs ?? [])].reverse().find((m) => m.counter !== undefined)?.counter;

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
      <Link to={href('ad', ad.id)} go={() => go('ad', ad.id)} className={`${x.row} ${x.threadRow} ${x.pinned}`}>
        <span className={x.rowText}><strong>{ad.title}</strong><span className={x.price}>{sar(ad.price)}{ad.sold ? '، انباع' : ''}</span></span>
        {hasPic(ad) && <span className={x.thumb}><Pic ad={ad} /></span>}
        <Icon name="chevL" />
      </Link>

      <div className={x.msgs} role="log" aria-live="polite">
        {!count && <p className={x.meta}>اكتب للمعلن أو أرسل سومك.</p>}
        {thread?.msgs.map((m) => (
          <div key={m.id} className={m.from === 'me' ? x.mine : x.theirs}>
            {m.offer !== undefined && (
              <span className={x.offer}>
                <small>{m.from === 'me' ? 'سومك' : 'سوم المشتري'}</small>
                <b>{sar(m.offer)}</b>
                <small>{m.state === 'accepted' ? 'مقبول' : m.state === 'declined' ? 'مرفوض' : ad.sold ? 'انباع الغرض' : 'بانتظار الرد'}</small>
              </span>
            )}
            {m.text && <p>{m.text}</p>}
            <small className={x.time}>{msgWhen(m)}</small>
            {m.from === 'them' && m.state === 'open' && !ad.sold && (
              <span className={x.decide}>
                <button type="button" className={x.btnPrimary} onClick={() => onDecide(m.id, 'accepted')}>اقبل وعلّمه مباع</button>
                <button type="button" className={x.btn} onClick={() => onDecide(m.id, 'declined')}>ارفض</button>
              </span>
            )}
          </div>
        ))}
        {typing && <p className={x.typing}>{peer} يكتب…</p>}
        {!ad.mine && !ad.sold && agreed === undefined && counter !== undefined && !typing && (
          <button type="button" className={`${x.btnPrimary} ${x.counter}`} onClick={() => onAccept(counter)}>اقبل {sar(counter)}</button>
        )}
        {agreed !== undefined && <p className={x.agreed}>متفق على {sar(agreed)}</p>}
        <div ref={end} />
      </div>

      <div className={x.composer}>
        <div className={x.quick}>
          {!ad.mine && !ad.sold && ad.negotiable && agreed === undefined && <button type="button" className={x.offerBtn} onClick={onOffer} disabled={typing}>قدّم سومك</button>}
          {quick.map((q) => (
            <button key={q} type="button" onClick={() => onSend(q)} disabled={typing}>{q}</button>
          ))}
        </div>
        <form onSubmit={submit}>
          <input className={x.input} value={text} maxLength={200} placeholder="اكتب رسالتك" aria-label="نص الرسالة" onChange={(e) => setText(e.target.value)} />
          <button type="submit" className={x.btnPrimary} aria-label="أرسل" disabled={!text.trim() || typing}><Icon name="send" /></button>
        </form>
      </div>
    </div>
  );
}

function OfferForm({ ad, onSubmit }: { ad: Ad; onSubmit: (value: number) => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      className={x.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(value);
        if (!(n >= ad.price * 0.3)) setError(`اكتب مبلغ من ${sar(Math.ceil(ad.price * 0.3))} وفوق.`);
        else if (n > ad.price) setError('سومك أعلى من السعر المطلوب.');
        else onSubmit(n);
      }}
    >
      <p className={x.meta}>السعر المطلوب {sar(ad.price)}</p>
      <label className={x.field}>
        <span>سومك (ر.س)</span>
        <input className={x.input} inputMode="numeric" value={value} aria-invalid={!!error} onChange={(e) => { setValue(e.target.value.replace(/\D/g, '')); setError(''); }} />
        {error && <em className={x.error} role="alert">{error}</em>}
      </label>
      <button type="submit" className={x.btnPrimary}>أرسل</button>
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
  onRemoveSearch,
  onCopy,
  href,
  go,
}: {
  ads: Ad[];
  saved: Saved[];
  onSold: (a: Ad) => void;
  onPromote: (a: Ad) => void;
  onDelete: (a: Ad) => void;
  onRun: (v: Saved) => void;
  onRemoveSearch: (v: Saved) => void;
  onCopy: (a: Ad) => void;
  href: Href;
  go: Go;
}) {
  const [view, setView] = useState<'ads' | 'saved'>('ads');
  const own = ads.filter((a) => a.mine);
  return (
    <div className={x.page}>
      <h1>صفحتي</h1>
      <p className={x.meta}>بياناتك تبقى على هذا الجهاز.</p>
      <div className={x.switch} role="group" aria-label="العرض">
        <button type="button" aria-pressed={view === 'ads'} onClick={() => setView('ads')}>إعلاناتي (<span className={s.num}>{own.length}</span>)</button>
        <button type="button" aria-pressed={view === 'saved'} onClick={() => setView('saved')}>بحوثي المحفوظة (<span className={s.num}>{saved.length}</span>)</button>
      </div>

      {view === 'ads' &&
        (own.length ? (
          <ul className={`${x.rows} ${x.ownList}`}>
            {own.map((a) => (
              <li key={a.id} className={isPromoted(a) ? x.paid : undefined}>
                <Link to={href('ad', a.id)} go={() => go('ad', a.id)} className={x.row}>
                  <RowBody ad={a}>
                    <span className={`${x.status} ${a.sold ? x.isSold : isPromoted(a) ? x.isPromo : x.isLive}`}>
                      {a.sold ? 'مباع' : isPromoted(a) ? `مروّج حتى ${gDate(a.promotedUntil as string)}` : 'معروض'}، {arCount(a.views, 'مشاهدة واحدة', 'مشاهدتان', 'مشاهدات', 'مشاهدة')}
                    </span>
                  </RowBody>
                </Link>
                <div className={x.ownActions}>
                  <Link to={href('post', a.id)} go={() => go('post', a.id)} className={x.tool}>تعديل</Link>
                  <button type="button" className={x.tool} onClick={() => onSold(a)}>{a.sold ? 'أعد عرضه' : 'تم البيع'}</button>
                  <button type="button" className={x.tool} onClick={() => onPromote(a)} disabled={a.sold || isPromoted(a)}>ترويج</button>
                  <button type="button" className={`${x.tool} ${x.toolDanger}`} onClick={() => onDelete(a)}>حذف</button>
                  <Share ad={a} onCopy={onCopy} />
                </div>
                {(a.sold || isPromoted(a)) && <p className={x.meta}>{a.sold ? 'الترويج للإعلانات المعروضة فقط.' : 'تقدر تروّجه بعد ما تنتهي المدة.'}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <Blank title="ما عندك إعلانات" hint="أضف أول إعلان في أربع خطوات." action={<Link to={href('post')} go={() => go('post')} className={x.btnPrimary}>أضف إعلان</Link>} />
        ))}

      {view === 'saved' &&
        (saved.length ? (
          <ul className={`${x.rows} ${x.ownList}`}>
            {saved.map((v) => {
              const found = ads.filter((a) => !a.mine && matches(a, v));
              const fresh = found.filter((a) => a.date > v.since).length;
              return (
                <li key={v.id}>
                  <div className={x.savedRow}>
                    <strong>{searchLabel(v)}</strong>
                    <p className={x.meta}>{arCount(found.length, 'نتيجة واحدة', 'نتيجتان', 'نتائج', 'نتيجة')}{fresh > 0 && <mark>الجديد: {fresh}</mark>}</p>
                  </div>
                  <div className={x.ownActions}>
                    <button type="button" className={x.tool} onClick={() => onRun(v)}>اعرض</button>
                    <button type="button" className={`${x.tool} ${x.toolDanger}`} onClick={() => onRemoveSearch(v)}>حذف</button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Blank title="ما عندك بحوث محفوظة" hint="اختر قسماً أو مدينة في الرئيسية ثم اضغط «احفظ البحث»." action={<Link to={href('home')} go={() => go('home')} className={x.btn}>إلى الرئيسية</Link>} />
        ))}
    </div>
  );
}

/* ───────── app ───────── */
const TABS: { id: Page; label: string; icon: IconName }[] = [
  { id: 'home', label: 'الإعلانات', icon: 'home' },
  { id: 'post', label: 'أضف إعلان', icon: 'plus' },
  { id: 'chat', label: 'المحادثات', icon: 'message' },
  { id: 'mine', label: 'صفحتي', icon: 'user' },
];
type Overlay = { kind: 'offer' | 'promote' | 'delete'; id: string } | null;

export default function Mubawwab() {
  const { page, param, go, href } = useRoute<Page>('mubawwab', PAGES, 'home');
  const [ads, setAds] = usePersisted<Ad[]>('mubawwab:ads-v2', seedAds);
  const [threads, setThreads] = usePersisted<Thread[]>('mubawwab:threads-v2', seedThreads);
  const [saved, setSaved] = usePersisted<Saved[]>('mubawwab:saved-v2', SEED_SAVED);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [typing, setTyping] = useState<string[]>([]);
  const [toast, showToast] = useToast();
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const live = timers.current;
    return () => live.forEach(clearTimeout);
  }, []);

  const [undo, setUndo] = useState<{ ad: Ad; thread?: Thread } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(timer);
  }, [undo]);

  const ad = ads.find((a) => a.id === param);
  const agreedFor = (id: string) => threads.find((t) => t.adId === id)?.msgs.find((m) => m.offer !== undefined && m.state === 'accepted')?.offer;

  useStartBlank(() => {
    const sampleIds = new Set(seedAds().map((a) => a.id));
    const sampleSearches = new Set(SEED_SAVED.map((v) => v.id));
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setTyping([]);
    setAds((list) => list.filter((a) => !sampleIds.has(a.id)));
    setThreads((list) => list.filter((t) => !sampleIds.has(t.adId)));
    setSaved((list) => list.filter((v) => !sampleSearches.has(v.id)));
    setFilters(NO_FILTERS);
    setUndo(null);
    setOverlay(null);
  });

  function copy(a: Ad) {
    const failed = () => showToast('تعذر النسخ من هذا المتصفح');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(adText(a)).then(() => showToast('انتسخ نص الإعلان'), failed);
  }

  function remove(target: Ad) {
    setUndo({ ad: target, thread: threads.find((t) => t.adId === target.id) });
    setAds((list) => list.filter((a) => a.id !== target.id));
    setThreads((list) => list.filter((t) => t.adId !== target.id));
    setOverlay(null);
  }

  function restore() {
    if (!undo) return;
    const { ad: back, thread } = undo;
    setAds((list) => [back, ...list]);
    if (thread) setThreads((list) => [thread, ...list]);
    setUndo(null);
  }
  const titles: Record<Page, string> = { home: 'الإعلانات', ad: ad?.title ?? 'إعلان', post: param ? 'تعديل الإعلان' : 'إعلان جديد', chat: 'المحادثات', mine: 'صفحتي' };
  useTitle(`${titles[page]} | مبوّب`);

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
      addMsg(target, { id: uid(), from: 'them', text, at: todayIso(), time: nowTime() });
    }, 1400);
    timers.current.add(timer);
  }

  function send(target: Ad, text: string) {
    addMsg(target, { id: uid(), from: 'me', text, at: todayIso(), time: nowTime() });
    answer(target, target.mine ? 'تمام، يعطيك العافية.' : replyTo(target, text));
  }

  function offer(target: Ad, value: number) {
    if (agreedFor(target.id) !== undefined) return;
    if (typing.includes(target.id)) {
      setOverlay(null);
      showToast('انتظر رد المعلن أولاً');
      return go('chat', target.id);
    }
    const id = uid();
    addMsg(target, { id, from: 'me', text: '', offer: value, state: 'open', at: todayIso(), time: nowTime() });
    const res = sellerAnswer(target, value);
    answer(target, res.text, () => setOfferState(target.id, id, res.verdict));
    // the counter travels on a silent message so the chat can offer a one-tap accept
    if (res.counter !== undefined) setThreads((list) => list.map((t) => (t.adId === target.id ? { ...t, msgs: t.msgs.map((m) => (m.id === id ? { ...m, counter: res.counter } : m)) } : t)));
    setOverlay(null);
    go('chat', target.id);
  }

  function publish(d: Draft, editing?: Ad) {
    if (!d.cat) return;
    const data = { cat: d.cat, attrs: d.attrs, title: d.title.trim(), desc: d.desc.trim(), city: d.city, price: Number(d.price), negotiable: d.negotiable, photos: d.photos, images: d.images, phone: d.phone };
    const id = editing?.id ?? `ad-${uid()}`;
    if (editing) patchAd(id, data);
    else setAds((list) => [{ ...data, id, date: todayIso(), seller: 'أنت', mine: true, sold: false, views: 0 }, ...list]);
    if (d.images.length && !fitsStorage(d.images)) showToast('مساحة التخزين ممتلئة، إعلانك ما راح ينحفظ بعد إغلاق الصفحة');
    else showToast(editing ? 'انحفظت التعديلات' : 'انتشر إعلانك');
    go('ad', id);
  }

  const sameSearch = (v: Saved) => v.cat === filters.cat && v.city === filters.city && v.q.trim() === filters.q.trim() && (v.max ?? '') === (filters.max ?? '');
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
            onSave={() => { setSaved((list) => [{ ...filters, id: uid(), since: todayIso() }, ...list]); showToast('انحفظ البحث في صفحتك'); }}
            href={href}
            go={go}
          />
        );
      case 'ad':
        return ad ? <AdPage key={ad.id} ad={ad} agreed={agreedFor(ad.id)} onCopy={copy} onOffer={() => setOverlay({ kind: 'offer', id: ad.id })} href={href} go={go} /> : <NotFound text="يمكن صاحبه حذفه أو تغيّر الرابط." href={href} go={go} />;
      case 'post':
        if (param && !ad?.mine) return <NotFound text="ما تقدر تعدّل هذا الإعلان." href={href} go={go} />;
        return <Wizard key={param || 'new'} editing={param ? ad : undefined} onPublish={(d) => publish(d, param ? ad : undefined)} />;
      case 'chat':
        if (!param || (ad?.mine && !threads.some((t) => t.adId === ad.id))) return <ChatList threads={threads} ads={ads} href={href} go={go} />;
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
              addMsg(ad, { id: uid(), from: 'me', text: v === 'accepted' ? 'قبلت سومك، متى تمر تستلم؟' : 'ما يمديني، السعر قليل.', at: todayIso(), time: nowTime() });
              showToast(v === 'accepted' ? 'قبلت السوم وصار الإعلان مباع' : 'رفضت السوم');
            }}
            onAccept={(amount) => {
              addMsg(ad, { id: uid(), from: 'me', text: 'موافق.', offer: amount, state: 'accepted', at: todayIso(), time: nowTime() });
              answer(ad, 'تمام، متى تقدر تمر؟');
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
            onSold={(a) => { patchAd(a.id, { sold: !a.sold }); showToast(a.sold ? 'رجع الإعلان للعرض' : 'علّمناه مباع، وتقدر ترجعه'); }}
            onPromote={(a) => setOverlay({ kind: 'promote', id: a.id })}
            onDelete={(a) => setOverlay({ kind: 'delete', id: a.id })}
            onRun={(v) => { setFilters({ cat: v.cat, city: v.city, q: v.q, max: v.max }); setSaved((list) => list.map((i) => (i.id === v.id ? { ...i, since: todayIso() } : i))); go('home'); }}
            onRemoveSearch={(v) => { setSaved((list) => list.filter((i) => i.id !== v.id)); showToast('انحذف البحث'); }}
            onCopy={copy}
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
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((item) => (
            <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={tab === item.id}>
              <span className={x.tabIcon}>
                <Icon name={item.icon} size={22} />
                {item.id === 'chat' && unread > 0 && <span className={x.unread}>{unread}</span>}
              </span>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {overlay?.kind === 'offer' && target && <Sheet title="كم سومك" onClose={() => setOverlay(null)}><OfferForm ad={target} onSubmit={(v) => offer(target, v)} /></Sheet>}
          {overlay?.kind === 'promote' && target && (
            <Sheet title="روّج إعلانك" onClose={() => setOverlay(null)}>
              <p className={x.meta}>إعلانك يطلع أول قسمه وحوله إطار «إعلان مدفوع».</p>
              <p className={x.meta}>الأسعار تشمل ضريبة القيمة المضافة 15%. ما ينخصم أي مبلغ.</p>
              <div className={x.plans}>
                {PLANS.map((p) => (
                  <button
                    key={p.days}
                    type="button"
                    onClick={() => { patchAd(target.id, { promotedUntil: addDays(todayIso(), p.days) }); setOverlay(null); showToast('صار إعلانك أول قسمه'); }}
                  >
                    <span>{p.label}</span>
                    <b>{sar(p.price * 1.15, 2)}</b>
                  </button>
                ))}
              </div>
            </Sheet>
          )}
          {overlay?.kind === 'delete' && target && (
            <Sheet title="حذف الإعلان؟" onClose={() => setOverlay(null)}>
              <p>بنحذف «{target.title}» ومحادثاته، وتقدر تتراجع خلال 5 ثواني.</p>
              <div className={x.wizardNav}>
                <button type="button" className={x.btn} onClick={() => setOverlay(null)}>إلغاء</button>
                <button type="button" className={x.btnDanger} onClick={() => remove(target)}>احذف</button>
              </div>
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
              <span>انحذف الإعلان</span>
              <button type="button" onClick={restore}>تراجع</button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {content()}
    </PhoneStage>
  );
}
