import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/readex-pro/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-kufi-arabic/800.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './luhum.module.css';
import { PhoneStage, arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['cut', 'split', 'book', 'orders', 'track'] as const;
type Page = (typeof PAGES)[number];
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

/* ───────── catalog ───────── */
type AnimalId = 'naeimi' | 'harri' | 'sawakni' | 'tais';
type SizeId = 's' | 'm' | 'l';
type CutId = 'neck' | 'shoulder' | 'rack' | 'loin' | 'breast' | 'leg' | 'shank';
type PresetId = 'fridge' | 'mandi' | 'grill';
type Pack = 'bags' | 'trays';

const ANIMALS: { id: AnimalId; name: string; note: string; price: Record<SizeId, number> }[] = [
  { id: 'naeimi', name: 'نعيمي', note: 'بلدي، دهنه وسط', price: { s: 1345, m: 1685, l: 1970 } },
  { id: 'harri', name: 'حري', note: 'دهنه أقل', price: { s: 1190, m: 1445, l: 1715 } },
  { id: 'sawakni', name: 'سواكني', note: 'مستورد، للولائم', price: { s: 885, m: 1095, l: 1335 } },
  { id: 'tais', name: 'تيس', note: 'بلدي، قليل الدهن', price: { s: 845, m: 1030, l: 1275 } },
];

const SIZES: { id: SizeId; label: string; range: string; kg: number; serves: string }[] = [
  { id: 's', label: 'صغير', range: '9 إلى 11', kg: 10.4, serves: '8 أشخاص' },
  { id: 'm', label: 'وسط', range: '13 إلى 15', kg: 13.8, serves: '12 شخصاً' },
  { id: 'l', label: 'كبير', range: '17 إلى 19', kg: 18.2, serves: '16 شخصاً' },
];

const CUTS: { id: CutId; name: string; share: number; styles: string[]; preset: Record<PresetId, number> }[] = [
  { id: 'neck', name: 'الرقبة', share: 0.08, styles: ['مفصلة', 'صحيحة', 'قطع صغيرة'], preset: { fridge: 0, mandi: 1, grill: 0 } },
  { id: 'shoulder', name: 'الكتف', share: 0.2, styles: ['قطع للمرق', 'صحيح', 'أنصاف', 'مفروم'], preset: { fridge: 0, mandi: 2, grill: 3 } },
  { id: 'rack', name: 'الريش', share: 0.11, styles: ['ريش مفردة', 'شريحة كاملة', 'قطع مع العظم'], preset: { fridge: 2, mandi: 1, grill: 0 } },
  { id: 'loin', name: 'الظهر', share: 0.1, styles: ['قطع مع العظم', 'شرائح ستيك', 'صحيح'], preset: { fridge: 0, mandi: 2, grill: 1 } },
  { id: 'breast', name: 'الصدر', share: 0.13, styles: ['قطع صغيرة', 'صحيح للحشي', 'مربعات'], preset: { fridge: 0, mandi: 1, grill: 2 } },
  { id: 'leg', name: 'الفخذ', share: 0.28, styles: ['قطع متوسطة', 'صحيح', 'شرائح', 'مكعبات كباب'], preset: { fridge: 0, mandi: 1, grill: 3 } },
  { id: 'shank', name: 'الموزات', share: 0.1, styles: ['صحيحة', 'مقطعة حلقات', 'مع الفخذ'], preset: { fridge: 1, mandi: 0, grill: 1 } },
];

const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'fridge', label: 'للثلاجة' },
  { id: 'mandi', label: 'للمندي' },
  { id: 'grill', label: 'للشوي' },
];

const stylesOf = (p: PresetId) => Object.fromEntries(CUTS.map((c) => [c.id, c.styles[c.preset[p]]])) as Record<CutId, string>;

const CHARITIES = [
  { id: 'society', name: 'الجمعية الخيرية بالحي، تسليم للمقر' },
  { id: 'driver', name: 'المندوب يوزعها على أسر متعففة' },
];

const OCCASIONS = ['ثلاجة البيت', 'عقيقة', 'وليمة', 'ضيوف', 'مناسبة أخرى'];
const SLOTS = [8 * 60, 11 * 60, 14 * 60, 17 * 60];
const DISTRICTS = ['النرجس', 'الياسمين', 'الملقا', 'الروضة', 'العارض', 'حطين', 'قرطبة'];
const STAGES = [
  { label: 'حُفظ الطلب', note: 'لم يبدأ التجهيز' },
  { label: 'تجهيز الذبيحة', note: 'ذبح وسلخ ووزن' },
  { label: 'التقطيع', note: 'حسب ورقة الجزار' },
  { label: 'التغليف', note: 'كل حصة بملصق' },
  { label: 'في الطريق', note: 'مع المندوب في صندوق مبرد' },
  { label: 'وصل', note: 'تسلمت الحصص' },
];
const LAST = STAGES.length - 1;

/* ───────── state ───────── */
interface Draft {
  animal: AnimalId;
  size: SizeId;
  qty: number;
  styles: Record<CutId, string>;
  organs: boolean;
  head: boolean;
  preset: PresetId;
  pack: Pack;
  packKg: number;
  gift: number;
  charity: number;
  giftName: string;
  giftPhone: string;
  giftAddr: string;
  charityId: string;
  occasion: string;
  day: number;
  slot: number;
}
interface Contact {
  name: string;
  phone: string;
  district: string;
  street: string;
}
interface Order extends Contact {
  no: string;
  draft: Draft;
  date: string;
  stage: number;
  total: number;
  cancelled?: boolean;
  seed?: boolean;
}
interface Shop {
  name: string;
  whatsapp: string;
  delivery: number;
  prices: Record<AnimalId, Record<SizeId, number>>;
}

const SEED_SHOP: Shop = {
  name: 'ملحمة لحوم',
  whatsapp: '',
  delivery: 35,
  prices: Object.fromEntries(ANIMALS.map((a) => [a.id, a.price])) as Shop['prices'],
};
const GIFT_TRIP = 25;

const SEED_DRAFT: Draft = {
  animal: 'naeimi',
  size: 'm',
  qty: 1,
  styles: stylesOf('fridge'),
  organs: true,
  head: false,
  preset: 'fridge',
  pack: 'bags',
  packKg: 1,
  gift: 25,
  charity: 25,
  giftName: '',
  giftPhone: '',
  giftAddr: '',
  charityId: 'society',
  occasion: 'ثلاجة البيت',
  day: 1,
  slot: SLOTS[1],
};

const SEED_CONTACT: Contact = { name: 'فيصل الدوسري', phone: '0554382719', district: 'النرجس', street: 'شارع أنس بن مالك، مبنى 3817، الباب الخلفي' };
const EMPTY_CONTACT: Contact = { name: '', phone: '', district: DISTRICTS[0], street: '' };

const kgOf = (d: Draft) => Math.round(SIZES.find((z) => z.id === d.size)!.kg * d.qty * 10) / 10;
const animalOf = (d: Draft) => ANIMALS.find((a) => a.id === d.animal)!;
const homePct = (d: Draft) => 100 - d.gift - d.charity;

const round1 = (n: number) => Math.round(n * 10) / 10;

function sharesOf(d: Draft) {
  const kg = kgOf(d);
  const gift = round1((kg * d.gift) / 100);
  // home takes the remainder so the three shares always add up to the total
  const charity = homePct(d) === 0 ? round1(kg - gift) : round1((kg * d.charity) / 100);
  return [
    { id: 'home', label: 'البيت', pct: homePct(d), kg: round1(kg - gift - charity) },
    { id: 'gift', label: 'هدية', pct: d.gift, kg: gift },
    { id: 'charity', label: 'صدقة', pct: d.charity, kg: charity },
  ].map((p) => ({ ...p, packs: Math.ceil(p.kg / d.packKg) }));
}

/** Weight per cut; the leg absorbs rounding so the cuts add up to the total. */
function cutKg(d: Draft, id: CutId) {
  const kg = kgOf(d);
  if (id !== 'leg') return round1(kg * CUTS.find((c) => c.id === id)!.share);
  return round1(kg - CUTS.filter((c) => c.id !== 'leg').reduce((a, c) => a + round1(kg * c.share), 0));
}

function billOf(d: Draft, shop: Shop) {
  const meat = shop.prices[d.animal][d.size] * d.qty;
  const packs = sharesOf(d).reduce((a, p) => a + p.packs, 0);
  const packing = Math.round(packs * (d.pack === 'trays' ? 3 : 1.5));
  const delivery = shop.delivery;
  const giftTrip = d.gift > 0 ? GIFT_TRIP : 0;
  const vat = Math.round((meat + packing + delivery + giftTrip) * 0.15 * 100) / 100;
  return { meat, packs, packing, delivery, giftTrip, vat, total: meat + packing + delivery + giftTrip + vat };
}

/** Today in the visitor's own time zone (the UTC date lags behind after midnight). */
function localToday() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

const unitOf = (d: Draft) => (d.pack === 'bags' ? 'كيس' : 'طبق');
const packsLabel = (n: number) => arCount(n, 'عبوة واحدة', 'عبوتان', 'عبوات', 'عبوة');
const extrasOf = (d: Draft) => [d.organs && 'الكبدة والقلب والكلاوي', d.head && 'الرأس والمقادم'].filter(Boolean).join('، ') || 'بدون';
const charityName = (d: Draft) => CHARITIES.find((c) => c.id === d.charityId)?.name ?? '';

function slipText(o: Order) {
  const d = o.draft;
  return [
    `طلب رقم ${o.no}`,
    `النوع: ${animalOf(d).name}`,
    `الحجم: ${SIZES.find((z) => z.id === d.size)!.label}، ${kgOf(d)} كجم`,
    `العدد: ${headsLabel(d.qty)}`,
    '',
    'التقطيع:',
    ...CUTS.map((c) => `- ${c.name}: ${d.styles[c.id]}`),
    `الملحقات: ${extrasOf(d)}`,
    `التغليف: ${d.pack === 'bags' ? 'أكياس مفرغة' : 'أطباق مغلفة'}، ${d.packKg} كجم لكل ${unitOf(d)}`,
    '',
    'الحصص:',
    ...sharesOf(d)
      .filter((p) => p.pct > 0)
      .map((p) => `- ${p.label}: ${p.kg} كجم، ${packsLabel(p.packs)}`),
    ...(d.gift > 0 ? [`مستلم الهدية: ${d.giftName}، ${d.giftPhone}، ${d.giftAddr}`] : []),
    ...(d.charity > 0 ? [`الصدقة: ${charityName(d)}`] : []),
    '',
    `الاسم: ${o.name}`,
    `الجوال: ${o.phone}`,
    `العنوان: حي ${o.district}، ${o.street}`,
    `التاريخ: ${gDate(o.date, { weekday: 'long', day: 'numeric', month: 'long' })}`,
    `الوقت: ${timeLabel(d.slot)}`,
    `الإجمالي: ${money(o.total)}`,
  ].join('\n');
}

const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const giftReady = (d: Draft) => d.gift === 0 || (d.giftName.trim().length >= 2 && /^05\d{8}$/.test(d.giftPhone) && d.giftAddr.trim().length >= 5);
const headsLabel = (n: number) => arCount(n, 'ذبيحة واحدة', 'ذبيحتان', 'ذبائح', 'ذبيحة');

function seedOrders(): Order[] {
  const today = localToday();
  const seed = (no: string, days: number, stage: number, patch: Partial<Draft>): Order => {
    const draft: Draft = { ...SEED_DRAFT, ...patch, styles: stylesOf(patch.preset ?? 'fridge') };
    return { ...SEED_CONTACT, no, date: addDays(today, days), stage, draft, total: billOf(draft, SEED_SHOP).total, seed: true };
  };
  const giftTo = { giftName: 'أم عبدالرحمن بنت سعد القحطاني', giftPhone: '0536940218', giftAddr: 'الياسمين، شارع القادسية، فيلا 112' };
  return [
    seed('LH-3096', 2, 0, { size: 'l', gift: 0, charity: 35, packKg: 2, organs: false, slot: SLOTS[2], day: 2 }),
    seed('LH-3082', 0, 2, { ...giftTo, size: 's', preset: 'mandi', occasion: 'ضيوف', day: 0, slot: SLOTS[3], head: true }),
    { ...seed('LH-3019', -6, LAST, { animal: 'sawakni', qty: 2, preset: 'mandi', occasion: 'وليمة', gift: 0, charity: 15, packKg: 2, pack: 'trays', organs: false, slot: SLOTS[0] }), district: 'الملقا', street: 'استراحة طريق الملك فهد، البوابة 4' },
    seed('LH-2960', -18, LAST, { animal: 'harri', size: 'l', gift: 0, charity: 30, occasion: 'وليمة', preset: 'grill', pack: 'trays', head: true }),
    seed('LH-2814', -47, LAST, { animal: 'tais', size: 's', gift: 0, charity: 60, occasion: 'عقيقة', charityId: 'driver', packKg: 0.5, slot: SLOTS[2] }),
  ];
}

/* ───────── cut map ───────── */
const OUTLINE =
  'M60 92C66 70 90 62 120 64L225 62C245 58 260 40 278 34C292 30 300 36 306 44L336 66C340 74 334 82 324 80L302 78C290 100 282 124 262 146C256 158 252 166 248 170L244 222H228L225 172C200 178 160 178 125 172L112 178L106 222H90L86 176C66 166 52 140 54 116C55 106 57 98 60 92Z';

const REGIONS: Record<CutId, { points: string; tx: number; ty: number }> = {
  leg: { points: '40,40 122,40 122,140 108,178 40,178', tx: 88, ty: 116 },
  loin: { points: '122,40 170,40 170,118 122,118', tx: 146, ty: 94 },
  rack: { points: '170,40 222,40 222,118 170,118', tx: 196, ty: 94 },
  breast: { points: '122,118 222,118 222,178 108,178 122,140', tx: 168, ty: 150 },
  shoulder: { points: '222,40 244,40 244,54 274,130 258,178 222,178', tx: 243, ty: 134 },
  neck: { points: '244,54 278,20 302,82 274,130', tx: 272, ty: 80 },
  shank: { points: '40,178 320,178 320,232 40,232', tx: 167, ty: 208 },
};

function CutMap({ selected, custom, onPick }: { selected: CutId; custom: Set<CutId>; onPick: (c: CutId) => void }) {
  return (
    <svg className={x.map} viewBox="40 20 310 210" role="img" aria-label={`خريطة القطع، المحدد ${CUTS.find((c) => c.id === selected)!.name}`}>
      <defs>
        <clipPath id="luhum-body">
          <path d={OUTLINE} />
        </clipPath>
      </defs>
      <path d="M128 170L124 214H138L146 172ZM206 174L208 214H222L220 174Z" className={x.backLeg} />
      <g clipPath="url(#luhum-body)">
        {CUTS.map((c) => (
          <polygon
            key={c.id}
            points={REGIONS[c.id].points}
            className={c.id === selected ? x.regionOn : x.region}
            onClick={() => onPick(c.id)}
          />
        ))}
        <polygon points="278,20 350,20 350,100 302,82" className={x.headPart} />
      </g>
      <path d={OUTLINE} className={x.outline} />
      <circle cx="308" cy="56" r="3" className={x.eye} />
      <path d="M288 36C274 28 270 40 280 48" className={x.outline} />
      {CUTS.map((c, i) => (
        // the shank label sits between the legs, on white, so it never takes the inverted colour
        <g key={c.id} className={c.id === selected && c.id !== 'shank' ? x.mapLabelOn : x.mapLabel} onClick={() => onPick(c.id)}>
          <text x={REGIONS[c.id].tx} y={REGIONS[c.id].ty - 9} textAnchor="middle" className={x.mapNo}>
            {i + 1}
          </text>
          <text x={REGIONS[c.id].tx} y={REGIONS[c.id].ty + 7} textAnchor="middle">
            {c.name.slice(2)}
          </text>
          {custom.has(c.id) && <circle cx={REGIONS[c.id].tx} cy={REGIONS[c.id].ty + 14} r="2.5" />}
        </g>
      ))}
    </svg>
  );
}

/* ───────── shared bits ───────── */
function Head({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className={x.head}>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function NextBar({ label, total, to, go }: { label: string; total: number; to: string; go: () => void }) {
  return (
    <div className={x.nextBar}>
      <div>
        <small>الإجمالي مع الضريبة</small>
        <strong className={s.num}>{money(total)}</strong>
      </div>
      <Link className={x.primary} to={to} go={go}>
        {label}
        <Icon name="arrowL" size={18} />
      </Link>
    </div>
  );
}

function Blank({ title, action }: { title: string; action: ReactNode }) {
  return (
    <div className={x.blank}>
      <p>{title}</p>
      {action}
    </div>
  );
}

type SetDraft = (patch: Partial<Draft>) => void;

/* ───────── cut page ───────── */
function CutPage({ draft, shop, set, href, go }: { draft: Draft; shop: Shop; set: SetDraft; href: Href; go: Go }) {
  const [sel, setSel] = useState<CutId>('leg');
  const active = PRESETS.find((p) => CUTS.every((c) => draft.styles[c.id] === c.styles[c.preset[p.id]]));
  const base = stylesOf(active?.id ?? draft.preset);
  const custom = new Set(CUTS.filter((c) => !active && draft.styles[c.id] !== base[c.id]).map((c) => c.id));
  const size = SIZES.find((z) => z.id === draft.size)!;

  return (
    <>
      <Head title="ذبيحة جديدة" />

      <section className={x.block} aria-labelledby="lh-animal">
        <h2 id="lh-animal">النوع</h2>
        <div className={x.animals}>
          {ANIMALS.map((a) => (
            <button key={a.id} type="button" className={x.animal} aria-pressed={draft.animal === a.id} onClick={() => set({ animal: a.id })}>
              <strong>{a.name}</strong>
              <small>{a.note}</small>
              <span className={s.num}>{money(shop.prices[a.id][draft.size])}</span>
            </button>
          ))}
        </div>
      </section>

      <section className={x.block} aria-labelledby="lh-size">
        <h2 id="lh-size">وزن اللحم الصافي</h2>
        <div className={x.sizes}>
          {SIZES.map((z) => (
            <button key={z.id} type="button" aria-pressed={draft.size === z.id} onClick={() => set({ size: z.id })}>
              <strong>{z.label}</strong>
              <span>{z.range} كجم</span>
            </button>
          ))}
        </div>
        <div className={x.qtyRow}>
          <p>
            تكفي تقريباً {size.serves} لكل ذبيحة
          </p>
          <div className={x.stepper}>
            <button type="button" aria-label="إنقاص عدد الذبائح" disabled={draft.qty <= 1} onClick={() => set({ qty: draft.qty - 1 })}>
              <Icon name="minus" size={18} />
            </button>
            <strong className={s.num} aria-live="polite" aria-label={headsLabel(draft.qty)}>
              {draft.qty}
            </strong>
            <button type="button" aria-label="زيادة عدد الذبائح" disabled={draft.qty >= 7} onClick={() => set({ qty: draft.qty + 1 })}>
              <Icon name="plus" size={18} />
            </button>
          </div>
        </div>
      </section>

      <section className={x.block} aria-labelledby="lh-map">
        <h2 id="lh-map">خريطة القطع</h2>
        <div className={x.presets}>
          {PRESETS.map((p) => (
            <button key={p.id} type="button" aria-pressed={active?.id === p.id} onClick={() => set({ styles: stylesOf(p.id), preset: p.id })}>
              <strong>{p.label}</strong>
            </button>
          ))}
        </div>
        <CutMap selected={sel} custom={custom} onPick={setSel} />
        <div className={x.cutHead} aria-hidden="true">
          <span>رقم</span>
          <span>القطعة</span>
          <span>كجم</span>
          <span>طريقة القطع</span>
        </div>
        <ol className={x.cuts}>
          {CUTS.map((c, i) => (
            <li key={c.id}>
              <button type="button" className={x.cutRow} aria-expanded={sel === c.id} onClick={() => setSel(c.id)}>
                <span className={s.num}>{i + 1}</span>
                <strong>{c.name}</strong>
                <span className={s.num}>{cutKg(draft, c.id)}</span>
                <span>{draft.styles[c.id]}</span>
              </button>
              {sel === c.id && (
                <div className={x.styles} role="group" aria-label={`طريقة قطع ${c.name}`}>
                  {c.styles.map((st) => (
                    <button key={st} type="button" aria-pressed={draft.styles[c.id] === st} onClick={() => set({ styles: { ...draft.styles, [c.id]: st } })}>
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className={x.block} aria-labelledby="lh-extra">
        <h2 id="lh-extra">الملحقات</h2>
        <label className={x.check}>
          <input type="checkbox" checked={draft.organs} onChange={(e) => set({ organs: e.target.checked })} />
          <span>الكبدة والقلب والكلاوي منظفة</span>
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={draft.head} onChange={(e) => set({ head: e.target.checked })} />
          <span>الرأس والمقادم منظفة</span>
        </label>
      </section>

      <NextBar label="التغليف والحصص" total={billOf(draft, shop).total} to={href('split')} go={() => go('split')} />
    </>
  );
}

/* ───────── split page ───────── */
const SPLITS = [
  { label: 'أثلاث', gift: 33, charity: 33 },
  { label: 'للبيت كاملة', gift: 0, charity: 0 },
  { label: 'نصف صدقة', gift: 0, charity: 50 },
];

function SplitPage({ draft, shop, set, href, go }: { draft: Draft; shop: Shop; set: SetDraft; href: Href; go: Go }) {
  const [touched, setTouched] = useState(false);
  const shares = sharesOf(draft);
  const nameErr = touched && draft.gift > 0 && draft.giftName.trim().length < 2 ? 'اكتب اسم المهدى إليه' : '';
  const phoneErr = touched && draft.gift > 0 && !/^05\d{8}$/.test(draft.giftPhone) ? 'رقم الجوال من 10 أرقام ويبدأ بـ 05' : '';

  const addrErr = touched && draft.gift > 0 && draft.giftAddr.trim().length < 5 ? 'اكتب الحي والشارع' : '';

  const bump = (who: 'gift' | 'charity', by: number) => {
    const other = who === 'gift' ? draft.charity : draft.gift;
    set({ [who]: Math.max(0, Math.min(100 - other, draft[who] + by)) });
  };

  return (
    <>
      <Head title="التغليف والحصص" sub={`${headsLabel(draft.qty)} بوزن ${kgOf(draft)} كجم تقريباً`} />

      <section className={x.block} aria-labelledby="lh-pack">
        <h2 id="lh-pack">طريقة التغليف</h2>
        <div className={x.packs}>
          {(
            [
              { id: 'bags', label: 'أكياس مفرغة', price: 1.5, unit: 'للكيس' },
              { id: 'trays', label: 'أطباق مغلفة', price: 3, unit: 'للطبق' },
            ] as const
          ).map((p) => (
            <button key={p.id} type="button" aria-pressed={draft.pack === p.id} onClick={() => set({ pack: p.id })}>
              <strong>{p.label}</strong>
              <span>
                {money(p.price)} {p.unit}
              </span>
            </button>
          ))}
        </div>
        <div className={x.strip} role="group" aria-label="وزن الكيس أو الطبق">
          {[0.5, 1, 2].map((k) => (
            <button key={k} type="button" aria-pressed={draft.packKg === k} onClick={() => set({ packKg: k })}>
              {k} كجم
            </button>
          ))}
        </div>
      </section>

      <section className={x.block} aria-labelledby="lh-split">
        <h2 id="lh-split">تقسيم الحصص</h2>
        <div className={x.splitPresets}>
          {SPLITS.map((p) => (
            <button key={p.label} type="button" aria-pressed={draft.gift === p.gift && draft.charity === p.charity} onClick={() => set({ gift: p.gift, charity: p.charity })}>
              {p.label}
            </button>
          ))}
        </div>
        <div className={x.scale} role="img" aria-label={shares.map((p) => `${p.label} ${p.kg} كجم`).join('، ')}>
          {shares.map((p) => (p.pct > 0 ? <i key={p.id} data-part={p.id} style={{ flexGrow: p.pct }} /> : null))}
        </div>
        <ul className={x.shares}>
          {shares.map((p) => (
            <li key={p.id}>
              <span className={x.swatch} data-part={p.id} />
              <div>
                <strong>{p.label}</strong>
                <small>
                  <span className={s.num}>{p.kg}</span> كجم{p.packs > 0 && ` في ${packsLabel(p.packs)}`}
                </small>
              </div>
              {p.id === 'home' ? (
                <b className={s.num}>{p.pct}%</b>
              ) : (
                <div className={x.stepper}>
                  <button type="button" aria-label={`إنقاص حصة ${p.label}`} disabled={p.pct <= 0} onClick={() => bump(p.id as 'gift' | 'charity', -5)}>
                    <Icon name="minus" size={18} />
                  </button>
                  <strong className={s.num}>{p.pct}%</strong>
                  <button type="button" aria-label={`زيادة حصة ${p.label}`} disabled={homePct(draft) <= 0} onClick={() => bump(p.id as 'gift' | 'charity', 5)}>
                    <Icon name="plus" size={18} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {draft.gift > 0 && (
        <section className={x.block} aria-labelledby="lh-gift">
          <h2 id="lh-gift">مستلم الهدية</h2>
          <label className={s.field}>
            الاسم
            <input className={s.input} value={draft.giftName} onChange={(e) => set({ giftName: e.target.value })} aria-invalid={!!nameErr} placeholder="مثال: أبو ريان" />
            {nameErr && <em className={x.err}>{nameErr}</em>}
          </label>
          <label className={s.field}>
            جوال المستلم
            <input className={s.input} value={draft.giftPhone} inputMode="numeric" dir="ltr" maxLength={10} onChange={(e) => set({ giftPhone: e.target.value.replace(/\D/g, '') })} aria-invalid={!!phoneErr} placeholder="05XXXXXXXX" />
            {phoneErr && <em className={x.err}>{phoneErr}</em>}
          </label>
          <label className={s.field}>
            الحي والعنوان
            <input className={s.input} value={draft.giftAddr} onChange={(e) => set({ giftAddr: e.target.value })} aria-invalid={!!addrErr} />
            {addrErr && <em className={x.err}>{addrErr}</em>}
          </label>
        </section>
      )}

      {draft.charity > 0 && (
        <section className={x.block} aria-labelledby="lh-charity">
          <h2 id="lh-charity">وجهة الصدقة</h2>
          {CHARITIES.map((c) => (
            <label key={c.id} className={x.check}>
              <input type="radio" name="lh-charity" checked={draft.charityId === c.id} onChange={() => set({ charityId: c.id })} />
              <span>{c.name}</span>
            </label>
          ))}
        </section>
      )}

      {!giftReady(draft) && touched && (
        <p className={x.alert} role="alert">
          أكمل بيانات مستلم الهدية.
        </p>
      )}
      <Link className={x.backLink} to={href('cut')} go={() => go('cut')}>
        <Icon name="arrowR" size={16} />
        تعديل التقطيع
      </Link>
      <div className={x.nextBar}>
        <div>
          <small>الإجمالي مع الضريبة</small>
          <strong className={s.num}>{money(billOf(draft, shop).total)}</strong>
        </div>
        <button type="button" className={x.primary} onClick={() => (giftReady(draft) ? go('book') : setTouched(true))}>
          حدد الموعد
          <Icon name="arrowL" size={18} />
        </button>
      </div>
    </>
  );
}

/* ───────── book page ───────── */
const slotPast = (day: number, slot: number) => day === 0 && slot <= new Date().getHours() * 60 + new Date().getMinutes();
const slotFull = (day: number, slot: number) => (day * 7 + Math.floor(slot / 180)) % 5 === 1;

function BookPage({
  draft,
  shop,
  set,
  contact,
  setContact,
  onPlace,
  href,
  go,
}: {
  draft: Draft;
  shop: Shop;
  set: SetDraft;
  contact: Contact;
  setContact: (c: Contact) => void;
  onPlace: () => void;
  href: Href;
  go: Go;
}) {
  const [touched, setTouched] = useState(false);
  const [pending, run] = usePending();
  const date = addDays(localToday(), draft.day);
  const bill = billOf(draft, shop);
  const errors = {
    name: contact.name.trim().length < 2 ? 'اكتب اسمك' : '',
    phone: /^05\d{8}$/.test(contact.phone) ? '' : 'رقم الجوال من 10 أرقام ويبدأ بـ 05',
    street: contact.street.trim().length < 5 ? 'اكتب الشارع ورقم المبنى' : '',
    slot: slotPast(draft.day, draft.slot) ? 'فات هذا الوقت، اختر وقتاً آخر' : slotFull(draft.day, draft.slot) ? 'هذا الوقت محجوز، اختر وقتاً آخر' : '',
  };
  const valid = !Object.values(errors).some(Boolean);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (valid && giftReady(draft)) run(onPlace, 900);
  };

  return (
    <form onSubmit={submit} noValidate>
      <Head title="الموعد والتوصيل" sub={`${gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}، الموافق ${hijri(date)}`} />

      <section className={x.block} aria-labelledby="lh-occ">
        <h2 id="lh-occ">المناسبة</h2>
        <select className={s.input} aria-labelledby="lh-occ" value={draft.occasion} onChange={(e) => set({ occasion: e.target.value })}>
          {OCCASIONS.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </section>

      <section className={x.block} aria-labelledby="lh-day">
        <h2 id="lh-day">يوم التسليم</h2>
        <div className={x.days}>
          {Array.from({ length: 10 }, (_, i) => {
            const iso = addDays(localToday(), i);
            return (
              <button key={iso} type="button" aria-pressed={draft.day === i} onClick={() => set({ day: i })}>
                <small>{i === 0 ? 'اليوم' : gDate(iso, { weekday: 'long' })}</small>
                <strong className={s.num}>{gDate(iso, { day: 'numeric' })}</strong>
                <small>{gDate(iso, { month: 'short' })}</small>
              </button>
            );
          })}
        </div>
        <div className={x.slots} role="group" aria-label="وقت التسليم">
          {SLOTS.map((t) => {
            const past = slotPast(draft.day, t);
            const full = past || slotFull(draft.day, t);
            return (
              <button key={t} type="button" disabled={full} aria-pressed={draft.slot === t && !full} onClick={() => set({ slot: t })}>
                {timeLabel(t)}
                {full && <small>{past ? 'فات' : 'محجوز'}</small>}
              </button>
            );
          })}
        </div>
        {errors.slot && <em className={x.err}>{errors.slot}</em>}
      </section>

      <section className={x.block} aria-labelledby="lh-addr">
        <h2 id="lh-addr">العنوان في الرياض</h2>
        <label className={s.field}>
          الاسم
          <input className={s.input} value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} aria-invalid={touched && !!errors.name} />
          {touched && errors.name && <em className={x.err}>{errors.name}</em>}
        </label>
        <label className={s.field}>
          الجوال
          <input className={s.input} value={contact.phone} dir="ltr" inputMode="numeric" maxLength={10} onChange={(e) => setContact({ ...contact, phone: e.target.value.replace(/\D/g, '') })} aria-invalid={touched && !!errors.phone} />
          {touched && errors.phone && <em className={x.err}>{errors.phone}</em>}
        </label>
        <label className={s.field}>
          الحي
          <select className={s.input} value={contact.district} onChange={(e) => setContact({ ...contact, district: e.target.value })}>
            {DISTRICTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          الشارع والمبنى
          <input className={s.input} value={contact.street} onChange={(e) => setContact({ ...contact, street: e.target.value })} aria-invalid={touched && !!errors.street} />
          {touched && errors.street && <em className={x.err}>{errors.street}</em>}
        </label>
      </section>

      <section className={x.block} aria-labelledby="lh-bill">
        <h2 id="lh-bill">الفاتورة</h2>
        <div className={x.tableWrap}>
          <table className={x.ruled}>
            <tbody>
              <tr>
                <th scope="row">
                  {animalOf(draft).name} × <span className={s.num}>{draft.qty}</span>
                </th>
                <td className={s.num}>{money(bill.meat)}</td>
              </tr>
              <tr>
                <th scope="row">التغليف، {packsLabel(bill.packs)}</th>
                <td className={s.num}>{money(bill.packing)}</td>
              </tr>
              <tr>
                <th scope="row">التوصيل المبرد</th>
                <td className={s.num}>{money(bill.delivery)}</td>
              </tr>
              {bill.giftTrip > 0 && (
                <tr>
                  <th scope="row">توصيلة الهدية</th>
                  <td className={s.num}>{money(bill.giftTrip)}</td>
                </tr>
              )}
              <tr>
                <th scope="row">ضريبة القيمة المضافة 15%</th>
                <td className={s.num}>{money(bill.vat)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">الإجمالي</th>
                <td className={s.num}>{money(bill.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className={x.hint}>الدفع للمندوب عند الاستلام، ولا دفع داخل التطبيق</p>
      </section>

      {!giftReady(draft) && (
        <p className={x.alert} role="alert">
          بيانات مستلم الهدية ناقصة.{' '}
          <Link to={href('split')} go={() => go('split')}>
            أكملها
          </Link>
        </p>
      )}
      {touched && !valid && (
        <p className={x.alert} role="alert">
          راجع الحقول المشار إليها أعلاه.
        </p>
      )}
      <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending || !giftReady(draft)}>
        {pending ? 'نحفظ الطلب…' : 'احجز'}
      </button>
    </form>
  );
}

/* ───────── orders page ───────── */
function OrdersPage({ orders, href, go }: { orders: Order[]; href: Href; go: Go }) {
  const [filter, setFilter] = useState<'open' | 'done'>('open');
  const list = orders
    .filter((o) => (filter === 'done' ? o.stage === LAST : o.stage < LAST))
    .sort((a, b) => Number(!!a.cancelled) - Number(!!b.cancelled));
  return (
    <>
      <Head title="طلباتي" />
      <div className={x.strip} role="group" aria-label="تصفية الطلبات">
        <button type="button" aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>
          قيد التنفيذ
        </button>
        <button type="button" aria-pressed={filter === 'done'} onClick={() => setFilter('done')}>
          المسلّمة
        </button>
      </div>
      {list.length === 0 ? (
        <Blank
          title={orders.length === 0 ? 'ما عندك طلبات' : filter === 'open' ? 'ما عندك طلبات قيد التنفيذ' : 'ما وصلك طلب بعد'}
          action={
            <Link className={x.primary} to={href('cut')} go={() => go('cut')}>
              احجز ذبيحة
            </Link>
          }
        />
      ) : (
        <ul className={x.orders}>
          {list.map((o) => (
            <li key={o.no}>
              <Link to={href('track', o.no)} go={() => go('track', o.no)} className={x.order}>
                <span dir="ltr" className={x.orderNo}>
                  {o.no}
                </span>
                <strong>
                  {animalOf(o.draft).name}، {o.draft.occasion}
                </strong>
                <span className={x.orderDate}>
                  {gDate(o.date)} الساعة {timeLabel(o.draft.slot)}
                </span>
                <span className={x.status} data-done={o.stage === LAST} data-now={o.stage > 0 && o.stage < LAST} data-cancelled={!!o.cancelled}>
                  {o.cancelled ? 'ملغي' : STAGES[o.stage].label}
                </span>
                <b className={s.num}>{money(o.total)}</b>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ───────── track page ───────── */
function TrackPage({
  order,
  shop,
  advance,
  onCancel,
  onRestore,
  onCopy,
  onReorder,
  href,
  go,
}: {
  order: Order | undefined;
  shop: Shop;
  advance: (no: string) => void;
  onCancel: (no: string) => void;
  onRestore: (no: string) => void;
  onCopy: (text: string) => void;
  onReorder: (o: Order) => void;
  href: Href;
  go: Go;
}) {
  const done = order?.stage === LAST;

  if (!order) {
    return (
      <>
        <Head title="الطلب غير موجود" />
        <Blank
          title="لا يوجد طلب بهذا الرقم"
          action={
            <Link className={x.primary} to={href('orders')} go={() => go('orders')}>
              ارجع لطلباتي
            </Link>
          }
        />
      </>
    );
  }

  const d = order.draft;
  const phone = shop.whatsapp.replace(/^0/, '966');
  const slip = slipText(order);
  return (
    <>
      <Link className={x.backLink} to={href('orders')} go={() => go('orders')}>
        <Icon name="arrowR" size={16} />
        طلباتي
      </Link>
      <Head title={order.cancelled ? 'ملغي' : STAGES[order.stage].label} sub={`${gDate(order.date)} الساعة ${timeLabel(d.slot)}، حي ${order.district}`} />

      {order.cancelled && (
        <button type="button" className={`${x.plain} ${x.wide}`} onClick={() => onRestore(order.no)}>
          تراجع
        </button>
      )}

      <ol className={x.line} aria-label="مراحل الطلب">
        {STAGES.map((st, i) => (
          <li key={st.label} data-state={i < order.stage || done ? 'done' : i === order.stage ? 'now' : 'next'} aria-current={i === order.stage ? 'step' : undefined}>
            <span className={s.num}>{i + 1}</span>
            <div>
              <strong>{st.label}</strong>
              <small>{i === order.stage && !done ? `الآن: ${st.note}` : st.note}</small>
            </div>
          </li>
        ))}
      </ol>

      <section className={x.slip} aria-labelledby="lh-slip">
        <h2 id="lh-slip">ورقة الجزار</h2>
        <p>
          <span dir="ltr">{order.no}</span>، {headsLabel(d.qty)} {animalOf(d).name}، <span className={s.num}>{kgOf(d)}</span> كجم، {d.pack === 'bags' ? 'أكياس مفرغة' : 'أطباق مغلفة'}
        </p>
        <div className={x.tableWrap}>
          <table className={x.ruled}>
            <tbody>
              {CUTS.map((c, i) => (
                <tr key={c.id}>
                  <th scope="row">
                    <span className={s.num}>{i + 1}</span> {c.name}
                  </th>
                  <td>{d.styles[c.id]}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">الملحقات</th>
                <td>{extrasOf(d)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">الإجمالي</th>
                <td className={s.num}>{money(order.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <ul className={x.labels} aria-label="ملصقات الحصص">
          {sharesOf(d)
            .filter((p) => p.pct > 0)
            .map((p) => (
              <li key={p.id}>
                <strong>
                  {p.label}: {p.id === 'gift' ? d.giftName : p.id === 'charity' ? charityName(d) : order.name}
                </strong>
                {p.id === 'gift' && <small>{d.giftAddr}</small>}
                <span>
                  <b className={s.num}>{p.kg}</b> كجم، {packsLabel(p.packs)}
                </span>
                <span dir="ltr">{order.no}</span>
              </li>
            ))}
        </ul>
      </section>

      {!order.cancelled && !done && (
        <button type="button" className={x.statusLink} onClick={() => advance(order.no)}>
          تحديث الحالة
        </button>
      )}

      {!order.cancelled && (
        <>
          <a className={`${x.primary} ${x.wide}`} href={`https://wa.me/${phone}?text=${encodeURIComponent(slip)}`} target="_blank" rel="noopener noreferrer">
            أرسل للملحمة واتساب
          </a>
          <button type="button" className={x.copyLink} onClick={() => onCopy(slip)}>
            نسخ
          </button>
        </>
      )}

      <button type="button" className={`${x.plain} ${x.wide}`} onClick={() => onReorder(order)}>
        <Icon name="refresh" size={18} />
        كرر التقطيع
      </button>
      {order.stage === 0 && !order.cancelled && (
        <button type="button" className={`${x.danger} ${x.wide}`} onClick={() => onCancel(order.no)}>
          ألغ الطلب
        </button>
      )}
    </>
  );
}

/* ───────── shop price list ───────── */
function ShopForm({ shop, onSave }: { shop: Shop; onSave: (next: Shop) => void }) {
  const [name, setName] = useState(shop.name);
  const [whatsapp, setWhatsapp] = useState(shop.whatsapp);
  const [delivery, setDelivery] = useState(String(shop.delivery));
  const [prices, setPrices] = useState(
    () => Object.fromEntries(ANIMALS.flatMap((a) => SIZES.map((z) => [`${a.id}-${z.id}`, String(shop.prices[a.id][z.id])]))) as Record<string, string>,
  );
  const [error, setError] = useState('');
  const digits = (v: string) => v.replace(/\D/g, '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('اكتب اسم الملحمة');
    if (whatsapp && !/^05\d{8}$/.test(whatsapp)) return setError('رقم الواتساب من 10 أرقام ويبدأ بـ 05');
    if (Object.values(prices).some((v) => !Number(v)) || delivery === '') return setError('أكمل الأسعار ورسم التوصيل');
    const next = Object.fromEntries(
      ANIMALS.map((a) => [a.id, Object.fromEntries(SIZES.map((z) => [z.id, Number(prices[`${a.id}-${z.id}`])]))]),
    ) as Shop['prices'];
    onSave({ name: name.trim(), whatsapp, delivery: Number(delivery), prices: next });
  };

  return (
    <form className={x.shopForm} onSubmit={submit} noValidate>
      <label className={s.field}>
        اسم الملحمة
        <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className={s.field}>
        رقم الواتساب
        <input className={s.input} value={whatsapp} dir="ltr" inputMode="numeric" maxLength={10} placeholder="05XXXXXXXX" onChange={(e) => setWhatsapp(digits(e.target.value))} />
      </label>
      {ANIMALS.map((a) => (
        <fieldset key={a.id} className={x.priceRow}>
          <legend>{a.name}، ر.س</legend>
          {SIZES.map((z) => (
            <label key={z.id} className={s.field}>
              {z.label}
              <input className={s.input} value={prices[`${a.id}-${z.id}`]} inputMode="numeric" maxLength={5} onChange={(e) => setPrices({ ...prices, [`${a.id}-${z.id}`]: digits(e.target.value) })} />
            </label>
          ))}
        </fieldset>
      ))}
      <label className={s.field}>
        رسم التوصيل، ر.س
        <input className={s.input} value={delivery} inputMode="numeric" maxLength={3} onChange={(e) => setDelivery(digits(e.target.value))} />
      </label>
      {error && (
        <p className={x.alert} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${x.primary} ${x.wide}`}>
        احفظ الأسعار
      </button>
    </form>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { cut: 'التقطيع', split: 'الحصص', book: 'الموعد', orders: 'طلباتي', track: 'تتبع الطلب' };

const TABS: Page[] = ['cut', 'split', 'book', 'orders'];

export default function Luhum() {
  const { page, param, go, href } = useRoute('luhum', PAGES, PAGES[0]);
  const [draft, setDraft] = usePersisted<Draft>('luhum:draft2', SEED_DRAFT);
  const [contact, setContact] = usePersisted<Contact>('luhum:contact2', SEED_CONTACT);
  const [orders, setOrders] = usePersisted<Order[]>('luhum:orders2', seedOrders);
  const [shop, setShop] = usePersisted<Shop>('luhum:shop', SEED_SHOP);
  const [shopOpen, setShopOpen] = useState(false);
  const [cancelNo, setCancelNo] = useState<string | null>(null);
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} | لحوم`);

  const set: SetDraft = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const patchOrder = (no: string, patch: (o: Order) => Partial<Order>) => setOrders((list) => list.map((o) => (o.no === no ? { ...o, ...patch(o) } : o)));
  const advance = (no: string) => patchOrder(no, (o) => ({ stage: Math.min(LAST, o.stage + 1) }));

  const copy = (text: string) => {
    if (!navigator.clipboard) return show('تعذر النسخ', 'err');
    navigator.clipboard.writeText(text).then(
      () => show('نُسخ الطلب'),
      () => show('تعذر النسخ', 'err'),
    );
  };

  // the visitor's own orders and contact details stay
  useStartBlank(() => {
    setOrders((list) => list.filter((o) => !o.seed));
    setContact((c) => (c.name === SEED_CONTACT.name && c.phone === SEED_CONTACT.phone ? EMPTY_CONTACT : c));
    setCancelNo(null);
  });

  const place = () => {
    const next = orders.reduce((a, o) => Math.max(a, Number(o.no.slice(3))), 3000) + 1;
    const no = `LH-${next}`;
    setOrders((list) => [{ ...contact, no, draft, date: addDays(localToday(), draft.day), stage: 0, total: billOf(draft, shop).total }, ...list]);
    show('حُفظ الطلب');
    go('track', no);
  };

  const reorder = (o: Order) => {
    setDraft({ ...o.draft, day: 1, slot: SLOTS[1] });
    show('رجع تقطيعك السابق');
    go('cut');
  };

  const cancel = () => {
    if (cancelNo) patchOrder(cancelNo, () => ({ cancelled: true }));
    setCancelNo(null);
    show('أُلغي الطلب');
    go('orders');
  };

  const openCount = orders.filter((o) => o.stage < LAST && !o.cancelled).length;
  const tab = page === 'track' ? 'orders' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>لحوم</p>
          <p>ملحمة في الرياض. التوصيل من 8:00 ص إلى 5:00 م.</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={tab === p} className={x.tab}>
              {TITLES[p]}
              {p === 'orders' && openCount > 0 && <span className={s.num}>{openCount}</span>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {cancelNo && (
            <Dialog title="إلغاء الطلب؟" onClose={() => setCancelNo(null)}>
              <p>
                يبقى الطلب <span dir="ltr">{cancelNo}</span> في طلباتك بختم ملغي.
              </p>
              <div className={x.dialogRow}>
                <button type="button" className={x.plain} onClick={() => setCancelNo(null)}>
                  تراجع
                </button>
                <button type="button" className={x.danger} onClick={cancel}>
                  ألغ الطلب
                </button>
              </div>
            </Dialog>
          )}
          {shopOpen && (
            <Dialog title="أسعار الملحمة" onClose={() => setShopOpen(false)}>
              <ShopForm
                shop={shop}
                onSave={(next) => {
                  setShop(next);
                  setShopOpen(false);
                  show('حُفظت الأسعار');
                }}
              />
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <main className={x.page}>
        <div className={x.awning}>
          <span>{shop.name}</span>
          <div>
            <small>الرياض</small>
            <button type="button" className={x.priceLink} onClick={() => setShopOpen(true)}>
              أسعار الملحمة
            </button>
          </div>
        </div>
        {page === 'cut' && <CutPage draft={draft} shop={shop} set={set} href={href} go={go} />}
        {page === 'split' && <SplitPage draft={draft} shop={shop} set={set} href={href} go={go} />}
        {page === 'book' && <BookPage draft={draft} shop={shop} set={set} contact={contact} setContact={setContact} onPlace={place} href={href} go={go} />}
        {page === 'orders' && <OrdersPage orders={orders} href={href} go={go} />}
        {page === 'track' && (
          <TrackPage key={param} order={orders.find((o) => o.no === param)} shop={shop} advance={advance} onCancel={setCancelNo} onRestore={(no) => patchOrder(no, () => ({ cancelled: false }))} onCopy={copy} onReorder={reorder} href={href} go={go} />
        )}
      </main>
    </PhoneStage>
  );
}
