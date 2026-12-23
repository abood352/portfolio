import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import '@fontsource/reem-kufi/700.css';
import { useState, type CSSProperties, type FormEvent, type MouseEvent } from 'react';
import x from './balagh.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['nearby', 'new', 'mine', 'report', 'district'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── categories ───────── */
type CatId = 'road' | 'light' | 'waste' | 'water' | 'park' | 'walk';
interface Category {
  id: CatId;
  label: string;
  hint: string;
  team: string;
  color: string;
  glyph: string;
}
const CATS: Category[] = [
  { id: 'road', label: 'حفر الطرق', hint: 'حفرة أو هبوط في الأسفلت', team: 'فريق صيانة الطرق', color: '#9a4a12', glyph: 'M8 4 5 20M16 4l3 16M12 5v3M12 11v3M12 17v2' },
  { id: 'light', label: 'الإنارة', hint: 'عمود مطفأ أو سلك مكشوف', team: 'فريق الإنارة', color: '#7d5700', glyph: 'M9 17c0-2-3-3.5-3-7a6 6 0 0 1 12 0c0 3.5-3 5-3 7zM9.5 21h5' },
  { id: 'waste', label: 'النظافة', hint: 'حاوية ممتلئة أو مخلفات', team: 'فريق النظافة', color: '#2e6b2f', glyph: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5' },
  { id: 'water', label: 'تسرب المياه', hint: 'تسرب أو تجمع مياه', team: 'فريق المياه', color: '#0b5f93', glyph: 'M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z' },
  { id: 'park', label: 'الحدائق', hint: 'أشجار أو ألعاب تالفة', team: 'فريق الحدائق', color: '#00695c', glyph: 'M12 3 6 12h3l-4 5h14l-4-5h3zM12 17v4' },
  { id: 'walk', label: 'الأرصفة واللوحات', hint: 'بلاط مكسور أو لوحة ساقطة', team: 'فريق الأرصفة', color: '#6b3a82', glyph: 'M5 4h13l2 4-2 4H5zM11 12v9M8 21h6' },
];
const catOf = (id: CatId) => CATS.find((c) => c.id === id) ?? CATS[0];

const STAGES = ['استلمنا البلاغ', 'قيد المعاينة', 'قيد المعالجة', 'تم الحل'] as const;
const LAST = STAGES.length - 1;

/* ───────── fictional map (360 × 260 units) ───────── */
const MAP_W = 360;
const MAP_H = 260;
const ME = { x: 178, y: 140 };
const PLACES = [
  { id: 'mosque', label: 'جوار جامع الحي', x: 92, y: 74 },
  { id: 'school', label: 'أمام المدرسة الابتدائية', x: 262, y: 70 },
  { id: 'park', label: 'مدخل حديقة الغاف', x: 80, y: 196 },
  { id: 'market', label: 'خلف السوق الصغير', x: 270, y: 196 },
  { id: 'circle', label: 'دوار النخلة', x: 180, y: 126 },
];
const streetAt = (px: number, py: number) =>
  Math.abs(py - 126) < 36 ? 'شارع الياسمين' : Math.abs(px - 180) < 45 ? 'طريق السدر' : py < 126 ? (px < 180 ? 'شارع الريحان' : 'شارع النرجس') : px < 180 ? 'شارع الغاف' : 'شارع الخزامى';
/* one map unit is about 2.5 metres */
const distance = (p: { x: number; y: number }) => Math.round((Math.hypot(p.x - ME.x, p.y - ME.y) * 2.5) / 10) * 10;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/* ───────── reports ───────── */
interface Rating {
  stars: number;
  tags: string[];
  note: string;
}
interface Report {
  id: string;
  cat: CatId;
  title: string;
  desc: string;
  x: number;
  y: number;
  mine: boolean;
  stage: number;
  /** ISO date each reached stage happened, index = stage */
  dates: string[];
  supports: number;
  supported: boolean;
  photo: boolean;
  rating?: Rating;
  reopened?: boolean;
}

function seed(): Report[] {
  const t = todayIso();
  const at = (...ago: number[]) => ago.map((n) => addDays(t, -n));
  const base = { mine: false, supported: false, photo: true };
  return [
    { ...base, id: 'BL-3108', cat: 'road', title: 'حفرة عميقة قبل الدوار', desc: 'حفرة في المسار الأيمن تضطر السيارات إلى الانحراف المفاجئ.', x: 138, y: 126, stage: 2, dates: at(6, 5, 2), supports: 23 },
    { ...base, id: 'BL-3121', cat: 'light', title: 'ثلاثة أعمدة إنارة مطفأة', desc: 'الممشى أمام المدرسة مظلم تماما بعد المغرب.', x: 232, y: 80, mine: true, stage: 1, dates: at(3, 1), supports: 9 },
    { ...base, id: 'BL-3130', cat: 'water', title: 'تسرب من غطاء التفتيش', desc: 'مياه تتجمع على الرصيف منذ الصباح وتصل إلى مدخل العمارة.', x: 196, y: 168, stage: 0, dates: at(1), supports: 5 },
    { ...base, id: 'BL-3085', cat: 'waste', title: 'حاوية ممتلئة خلف السوق', desc: 'الأكياس خارج الحاوية وتنتشر مع الهواء.', x: 278, y: 188, mine: true, stage: 3, dates: at(9, 8, 7, 6), supports: 14 },
    { ...base, id: 'BL-3097', cat: 'park', title: 'أرجوحة مكسورة في الحديقة', desc: 'سلسلة الأرجوحة الوسطى مقطوعة والأطفال يلعبون قربها.', x: 72, y: 188, stage: 1, dates: at(4, 2), supports: 17 },
    { ...base, id: 'BL-3115', cat: 'walk', title: 'لوحة اسم الشارع ساقطة', desc: 'اللوحة على الأرض عند التقاطع وتعيق المشاة.', x: 104, y: 56, stage: 2, dates: at(5, 4, 1), supports: 3, photo: false },
    { ...base, id: 'BL-2964', cat: 'walk', title: 'بلاط رصيف مرفوع', desc: 'البلاط المرفوع أمام المنزل يعثر كبار السن.', x: 210, y: 214, mine: true, stage: 3, dates: at(34, 32, 27, 24), supports: 6, rating: { stars: 4, tags: ['جودة العمل'], note: '' } },
  ];
}

interface Draft {
  step: number;
  cat: CatId | '';
  pin: { x: number; y: number } | null;
  title: string;
  desc: string;
  photo: boolean;
}
const BLANK: Draft = { step: 0, cat: '', pin: null, title: '', desc: '', photo: false };

/* ───────── shared pieces ───────── */
function Glyph({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function CatBadge({ cat }: { cat: CatId }) {
  const c = catOf(cat);
  return (
    <span className={x.badge} style={{ '--c': c.color } as CSSProperties}>
      <Glyph d={c.glyph} />
    </span>
  );
}

function PinShape({ cat, done }: { cat: CatId; done?: boolean }) {
  const c = catOf(cat);
  return (
    <span className={`${x.pin} ${done ? x.pinDone : ''}`} style={{ '--c': c.color } as CSSProperties}>
      <span className={x.drop} />
      <span className={x.pinGlyph}>
        <Glyph d={done ? 'M4 12.5 9.5 18 20 6' : c.glyph} size={16} />
      </span>
    </span>
  );
}

const place = (p: { x: number; y: number }): CSSProperties => ({ insetInlineStart: `${(p.x / MAP_W) * 100}%`, insetBlockStart: `${(p.y / MAP_H) * 100}%` });

function Streets() {
  return (
    <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className={x.streets} aria-hidden="true">
      <rect width={MAP_W} height={MAP_H} fill="#e8efe4" />
      {[
        [14, 14, 62, 82], [86, 14, 68, 42], [204, 14, 40, 40], [282, 14, 64, 82], [14, 150, 34, 94],
        [110, 156, 44, 40], [110, 208, 44, 40], [204, 180, 44, 66], [302, 150, 44, 94],
      ].map(([a, b, w, h]) => (
        <rect key={`${a}-${b}`} x={a} y={b} width={w} height={h} rx="7" fill="#d9e0d2" />
      ))}
      <path d="M52 164h50v80H52z" fill="#bcd9a8" />
      <g fill="#5f9453">
        <circle cx="66" cy="182" r="7" />
        <circle cx="88" cy="222" r="9" />
        <circle cx="62" cy="230" r="5" />
      </g>
      <path d="M0 126H360M180 0V260" stroke="#fff" strokeWidth="24" />
      <path d="M0 56H360M0 188h360M98 0v126M258 0v260" stroke="#fff" strokeWidth="11" />
      <path d="M0 126H360M180 0V260" stroke="#ffa000" strokeWidth="1.5" strokeDasharray="8 8" />
      <circle cx="180" cy="126" r="22" fill="#fff" />
      <circle cx="180" cy="126" r="11" fill="#bcd9a8" />
      <g fill="#4d5f52" fontSize="9" fontWeight="700" textAnchor="middle">
        <text x="55" y="118">شارع الياسمين</text>
        <text x="312" y="118">شارع الياسمين</text>
        <text x="180" y="254">طريق السدر</text>
      </g>
    </svg>
  );
}

function ReportMap({ items, label, href, go }: { items: Report[]; label: string; href: Href; go: Go }) {
  return (
    <div className={x.map} role="group" aria-label={label}>
      <Streets />
      <span className={x.me} style={place(ME)} role="img" aria-label="موقعك" />
      {items.map((r) => (
        <span key={r.id} className={x.pinSpot} style={place(r)}>
          <Link to={href('report', r.id)} go={() => go('report', r.id)} className={x.pinLink}>
            <PinShape cat={r.cat} done={r.stage === LAST} />
            <span className={x.srOnly}>{`${catOf(r.cat).label}: ${r.title}، ${STAGES[r.stage]}`}</span>
          </Link>
        </span>
      ))}
    </div>
  );
}

function Stage({ n }: { n: number }) {
  return (
    <span className={`${x.stage} ${n === LAST ? x.stageDone : n === 0 ? x.stageNew : ''}`}>
      <span className={x.dots} aria-hidden="true">
        {STAGES.map((label, i) => (
          <i key={label} className={i <= n ? x.on : ''} />
        ))}
      </span>
      {STAGES[n]}
    </span>
  );
}

function PhotoScene({ cat }: { cat: CatId }) {
  return (
    <div className={`${x.scene} ${x[`scene_${cat}`]}`} role="img" aria-label={`صورة توضيحية مرسومة: ${catOf(cat).label}`}>
      <span />
      <span />
      <span />
    </div>
  );
}

const supportText = (n: number) => (n === 0 ? 'لا مؤيدين بعد' : arCount(n, 'مؤيد واحد', 'مؤيدان', 'مؤيدين', 'مؤيدا'));

function SupportButton({ report, onToggle }: { report: Report; onToggle: (id: string) => void }) {
  return (
    <button type="button" className={`${x.support} ${report.supported ? x.supportOn : ''}`} aria-pressed={report.supported} onClick={() => onToggle(report.id)}>
      <Icon name={report.supported ? 'check' : 'plus'} size={18} />
      <span>{report.supported ? 'أيّدته' : 'وأنا أيضا'}</span>
    </button>
  );
}

/* ───────── nearby ───────── */
function Nearby({ reports, href, go, onToggle }: { reports: Report[]; href: Href; go: Go; onToggle: (id: string) => void }) {
  const [cat, setCat] = useState<CatId | 'all'>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'near' | 'support'>('near');
  const term = q.trim();
  const list = reports
    .filter((r) => r.stage < LAST && (cat === 'all' || r.cat === cat) && (!term || `${r.title} ${r.desc} ${streetAt(r.x, r.y)}`.includes(term)))
    .sort((a, b) => (sort === 'near' ? distance(a) - distance(b) : b.supports - a.supports));
  return (
    <div className={x.page}>
      <header className={x.top}>
        <div>
          <h1>بلاغ</h1>
          <p>بلدية الواحة، حي النخيل</p>
        </div>
        <Link to={href('new')} go={() => go('new')} className={x.cta}>
          <Icon name="plus" size={18} />
          أبلغ الآن
        </Link>
      </header>
      <ReportMap items={list} label="خريطة البلاغات المفتوحة القريبة" href={href} go={go} />
      <div className={x.body}>
        <div className={x.chips} role="group" aria-label="التصنيف">
          <button type="button" className={x.chip} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
            الكل
          </button>
          {CATS.map((c) => (
            <button key={c.id} type="button" className={x.chip} aria-pressed={cat === c.id} onClick={() => setCat(c.id)} style={{ '--c': c.color } as CSSProperties}>
              <span className={x.chipGlyph}>
                <Glyph d={c.glyph} size={16} />
              </span>
              {c.label}
            </button>
          ))}
        </div>
        <label className={x.search}>
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بعنوان أو شارع" aria-label="ابحث في البلاغات القريبة" />
        </label>
        <div className={x.listHead}>
          <h2>{list.length === 0 ? 'لا نتائج' : arCount(list.length, 'بلاغ مفتوح', 'بلاغان مفتوحان', 'بلاغات مفتوحة', 'بلاغا مفتوحا')}</h2>
          <div className={x.seg} role="group" aria-label="ترتيب القائمة">
            <button type="button" aria-pressed={sort === 'near'} onClick={() => setSort('near')}>
              الأقرب
            </button>
            <button type="button" aria-pressed={sort === 'support'} onClick={() => setSort('support')}>
              الأكثر تأييدا
            </button>
          </div>
        </div>
        {list.length === 0 ? (
          <Empty
            icon="search"
            title="لا بلاغات مطابقة"
            hint="غيّر كلمة البحث أو التصنيف."
            action={
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => { setQ(''); setCat('all'); }}>
                مسح البحث
              </button>
            }
          />
        ) : (
          <ul className={x.cards}>
            {list.map((r) => (
              <li key={r.id} className={x.card}>
                <Link to={href('report', r.id)} go={() => go('report', r.id)} className={x.cardMain}>
                  <CatBadge cat={r.cat} />
                  <span className={x.cardText}>
                    <strong>{r.title}</strong>
                    <small>
                      {streetAt(r.x, r.y)}، على بعد <span className={s.num}>{distance(r)}</span> م
                    </small>
                    <Stage n={r.stage} />
                  </span>
                </Link>
                <div className={x.cardFoot}>
                  <span>{supportText(r.supports)}</span>
                  {r.mine ? <span className={x.own}>بلاغك</span> : <SupportButton report={r} onToggle={onToggle} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ───────── new report wizard ───────── */
const STEPS = ['التصنيف', 'الموقع', 'التفاصيل', 'المراجعة'];

interface WizardProps {
  draft: Draft;
  setDraft: (d: Draft) => void;
  reports: Report[];
  onSubmit: (r: Report) => void;
  onToggle: (id: string) => void;
  href: Href;
  go: Go;
}

function Wizard({ draft, setDraft, reports, onSubmit, onToggle, href, go }: WizardProps) {
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const { step, cat, pin } = draft;
  const patch = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const errors = {
    cat: !cat ? 'اختر تصنيف المشكلة.' : '',
    pin: !pin ? 'ضع الدبوس على الخريطة أو اختر معلما قريبا.' : '',
    title: draft.title.trim().length < 6 ? 'اكتب عنوانا من 6 أحرف على الأقل.' : '',
    desc: draft.desc.trim().length < 15 ? 'صف المشكلة في 15 حرفا على الأقل.' : '',
  };
  const blocked = [errors.cat, errors.pin, errors.title || errors.desc, ''][step];
  const twin = pin && cat ? reports.find((r) => r.cat === cat && r.stage < LAST && !r.mine && Math.hypot(r.x - pin.x, r.y - pin.y) < 45) : undefined;

  const move = (px: number, py: number) => patch({ pin: { x: clamp(Math.round(px), 8, MAP_W - 8), y: clamp(Math.round(py), 30, MAP_H - 6) } });
  const tap = (e: MouseEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    /* keyboard activation has no pointer position: drop the pin at the user's location */
    if (e.detail === 0) return move(ME.x, ME.y);
    move(((e.clientX - box.left) / box.width) * MAP_W, ((e.clientY - box.top) / box.height) * MAP_H);
  };
  const nudge = (dx: number, dy: number) => move((pin ?? ME).x + dx, (pin ?? ME).y + dy);

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (blocked) return setTried(true);
    setTried(false);
    if (step < 3) return patch({ step: step + 1 });
    if (!cat || !pin) return;
    run(() => {
      const report: Report = { id: `BL-${uid().toUpperCase().slice(0, 5)}`, cat, title: draft.title.trim(), desc: draft.desc.trim(), x: pin.x, y: pin.y, mine: true, stage: 0, dates: [todayIso()], supports: 0, supported: false, photo: draft.photo };
      onSubmit(report);
    }, 900);
  };

  return (
    <form className={x.page} onSubmit={next} noValidate>
      <header className={x.head}>
        <h1>بلاغ جديد</h1>
        <ol className={x.steps} aria-label="خطوات البلاغ">
          {STEPS.map((label, i) => (
            <li key={label} className={i < step ? x.stepDone : i === step ? x.stepNow : ''} aria-current={i === step ? 'step' : undefined}>
              <span className={s.num}>{i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      </header>
      <div className={x.body}>
        {step === 0 && (
          <fieldset className={x.fieldset}>
            <legend>ما المشكلة؟</legend>
            <div className={x.catGrid}>
              {CATS.map((c) => (
                <label key={c.id} className={`${x.catTile} ${cat === c.id ? x.catOn : ''}`} style={{ '--c': c.color } as CSSProperties}>
                  <input type="radio" name="cat" value={c.id} checked={cat === c.id} onChange={() => patch({ cat: c.id })} />
                  <PinShape cat={c.id} />
                  <strong>{c.label}</strong>
                  <small>{c.hint}</small>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {step === 1 && (
          <>
            <h2 className={x.h2}>أين المشكلة؟</h2>
            <div className={x.map}>
              <Streets />
              <button type="button" className={x.tapLayer} onClick={tap} aria-label="المس الخريطة لوضع الدبوس في موقع المشكلة" />
              <span className={x.me} style={place(ME)} aria-hidden="true" />
              {pin && cat && (
                <span className={`${x.pinSpot} ${x.ghost}`} style={place(pin)}>
                  <span key={`${pin.x}-${pin.y}`} className={x.pinFall}>
                    <PinShape cat={cat} />
                  </span>
                </span>
              )}
            </div>
            <p className={x.where} role="status">
              <Icon name="pin" size={18} />
              {pin ? `${streetAt(pin.x, pin.y)}، على بعد ${distance(pin)} م منك` : 'لم يوضع الدبوس بعد'}
            </p>
            <div className={x.nudge} role="group" aria-label="تحريك الدبوس">
              <button type="button" onClick={() => nudge(0, -12)}>شمال</button>
              <button type="button" onClick={() => nudge(0, 12)}>جنوب</button>
              <button type="button" onClick={() => nudge(12, 0)}>شرق</button>
              <button type="button" onClick={() => nudge(-12, 0)}>غرب</button>
            </div>
            <label className={s.field}>
              <span>أو اختر معلما قريبا</span>
              <select
                className={s.input}
                value={PLACES.find((p) => p.x === pin?.x && p.y === pin?.y)?.id ?? ''}
                onChange={(e) => {
                  const p = PLACES.find((q) => q.id === e.target.value);
                  if (p) move(p.x, p.y);
                }}
              >
                <option value="">اختر معلما</option>
                {PLACES.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </label>
            {twin && (
              <aside className={x.twin}>
                <strong>قد يكون هذا البلاغ مسجلا</strong>
                <p>{`${twin.title}، ${supportText(twin.supports)}`}</p>
                <div className={x.twinActions}>
                  <SupportButton report={twin} onToggle={onToggle} />
                  <Link to={href('report', twin.id)} go={() => go('report', twin.id)} className={x.textLink}>
                    عرض البلاغ
                  </Link>
                </div>
              </aside>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <h2 className={x.h2}>صف ما تراه</h2>
            <label className={s.field}>
              <span>عنوان قصير</span>
              <input className={s.input} value={draft.title} maxLength={50} onChange={(e) => patch({ title: e.target.value })} placeholder="مثال: حفرة أمام العمارة" aria-invalid={tried && !!errors.title} />
              {tried && errors.title && <em className={x.error}>{errors.title}</em>}
            </label>
            <label className={s.field}>
              <span>الوصف</span>
              <textarea className={s.input} rows={4} value={draft.desc} maxLength={240} onChange={(e) => patch({ desc: e.target.value })} placeholder="منذ متى؟ وما أثرها على المارة أو السيارات؟" aria-invalid={tried && !!errors.desc} />
              {tried && errors.desc && <em className={x.error}>{errors.desc}</em>}
              <small className={x.counter}>
                <span className={s.num}>{draft.desc.length}</span> من <span className={s.num}>240</span>
              </small>
            </label>
            {draft.photo && cat ? (
              <figure className={x.photo}>
                <PhotoScene cat={cat} />
                <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => patch({ photo: false })}>
                  إزالة الصورة
                </button>
              </figure>
            ) : (
              <button type="button" className={x.slot} onClick={() => patch({ photo: true })}>
                <Glyph d="M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" size={28} />
                <strong>إرفاق صورة تجريبية</strong>
                <small>اختيارية، تساعد الفريق على التحضير</small>
              </button>
            )}
          </>
        )}

        {step === 3 && cat && pin && (
          <>
            <h2 className={x.h2}>راجع قبل الإرسال</h2>
            <div className={x.ticket}>
              <div className={x.ticketTop}>
                <CatBadge cat={cat} />
                <div>
                  <strong>{draft.title}</strong>
                  <small>{catOf(cat).label}</small>
                </div>
              </div>
              <p>{draft.desc}</p>
              <dl>
                <dt>الموقع</dt>
                <dd>{streetAt(pin.x, pin.y)}</dd>
                <dt>يستلمه</dt>
                <dd>{catOf(cat).team}</dd>
                <dt>الصورة</dt>
                <dd>{draft.photo ? 'مرفقة' : 'بلا صورة'}</dd>
              </dl>
            </div>
          </>
        )}

        {tried && blocked && step < 2 && (
          <p className={x.error} role="alert">{blocked}</p>
        )}
        <div className={x.actions}>
          {step > 0 && (
            <button type="button" className={s.btn} disabled={pending} onClick={() => { setTried(false); patch({ step: step - 1 }); }}>
              السابق
            </button>
          )}
          <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.grow}`} disabled={pending}>
            {step < 3 ? 'التالي' : pending ? 'جار الإرسال...' : 'أرسل البلاغ'}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ───────── my reports ───────── */
function Mine({ reports, href, go }: { reports: Report[]; href: Href; go: Go }) {
  const [filter, setFilter] = useState<'open' | 'done'>('open');
  const mine = reports.filter((r) => r.mine);
  const list = mine.filter((r) => (r.stage === LAST) === (filter === 'done'));
  const unrated = mine.filter((r) => r.stage === LAST && !r.rating);
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>بلاغاتي</h1>
        <div className={x.seg} role="group" aria-label="حالة البلاغات">
          <button type="button" aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>
            جارية <span className={s.num}>{mine.filter((r) => r.stage < LAST).length}</span>
          </button>
          <button type="button" aria-pressed={filter === 'done'} onClick={() => setFilter('done')}>
            محلولة <span className={s.num}>{mine.filter((r) => r.stage === LAST).length}</span>
          </button>
        </div>
      </header>
      <div className={x.body}>
        {unrated[0] && (
          <Link to={href('report', unrated[0].id)} go={() => go('report', unrated[0].id)} className={x.nudgeRate}>
            <Icon name="star" size={22} />
            <span>
              <strong>قيّم الحل</strong>
              <small>{unrated[0].title}</small>
            </span>
            <Icon name="chevL" size={18} />
          </Link>
        )}
        {list.length === 0 ? (
          <Empty
            icon="inbox"
            title={filter === 'open' ? 'لا بلاغات جارية' : 'لا بلاغات محلولة بعد'}
            hint={filter === 'open' ? 'رأيت مشكلة في الحي؟ سجلها في دقيقة.' : 'ستظهر هنا عند إغلاقها.'}
            action={filter === 'open' ? <Link to={href('new')} go={() => go('new')} className={x.cta}>بلاغ جديد</Link> : undefined}
          />
        ) : (
          <ul className={x.cards}>
            {list.map((r) => (
              <li key={r.id} className={x.card}>
                <Link to={href('report', r.id)} go={() => go('report', r.id)} className={x.cardMain}>
                  <CatBadge cat={r.cat} />
                  <span className={x.cardText}>
                    <strong>{r.title}</strong>
                    <small>
                      <span className={s.num}>{r.id}</span>، آخر تحديث {gDate(r.dates[r.stage])}
                    </small>
                    <Stage n={r.stage} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ───────── detail, timeline, rating ───────── */
const TAGS = ['سرعة الاستجابة', 'جودة العمل', 'نظافة الموقع', 'التواصل'];
const STAR_WORDS = ['', 'سيئ', 'دون المتوقع', 'مقبول', 'جيد', 'ممتاز'];

function RateForm({ onSave }: { onSave: (r: Rating) => void }) {
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const noteNeeded = stars > 0 && stars <= 2 && note.trim().length < 8;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!stars || noteNeeded) return setTried(true);
    run(() => onSave({ stars, tags, note: note.trim() }));
  };
  return (
    <form className={x.panel} onSubmit={submit} noValidate>
      <h2 className={x.h2}>كيف كان الحل؟</h2>
      <div className={x.stars} role="group" aria-label="التقييم من 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-pressed={stars === n} aria-label={`${n} من 5: ${STAR_WORDS[n]}`} className={n <= stars ? x.starOn : ''} onClick={() => setStars(n)}>
            <Icon name="star" size={30} />
          </button>
        ))}
      </div>
      <p className={x.starWord}>{stars ? STAR_WORDS[stars] : 'اختر عدد النجوم'}</p>
      {tried && !stars && <em className={x.error}>اختر تقييما أولا.</em>}
      <div className={x.tagRow} role="group" aria-label="ما الذي تقيمه">
        {TAGS.map((t) => (
          <button key={t} type="button" className={x.chip} aria-pressed={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter((v) => v !== t) : [...tags, t])}>
            {t}
          </button>
        ))}
      </div>
      <label className={s.field}>
        <span>{stars > 0 && stars <= 2 ? 'ما الذي لم يعجبك؟' : 'ملاحظة (اختيارية)'}</span>
        <textarea className={s.input} rows={3} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} aria-invalid={tried && noteNeeded} />
        {tried && noteNeeded && <em className={x.error}>اكتب سبب التقييم المنخفض في 8 أحرف على الأقل.</em>}
      </label>
      <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>
        {pending ? 'جار الحفظ...' : 'أرسل التقييم'}
      </button>
    </form>
  );
}

interface DetailProps {
  report: Report;
  onToggle: (id: string) => void;
  onAdvance: (id: string) => void;
  onRate: (id: string, r: Rating) => void;
  onReopen: () => void;
  onWithdraw: () => void;
  href: Href;
  go: Go;
}

function Detail({ report: r, onToggle, onAdvance, onRate, onReopen, onWithdraw, href, go }: DetailProps) {
  const c = catOf(r.cat);
  const back: Page = r.mine ? 'mine' : 'nearby';
  return (
    <div className={x.page}>
      <header className={x.detailHead} style={{ '--c': c.color } as CSSProperties}>
        <Link to={href(back)} go={() => go(back)} className={x.back}>
          <Icon name="arrowR" size={20} />
          {r.mine ? 'بلاغاتي' : 'القريبة'}
        </Link>
        <h1>{r.title}</h1>
        <p>
          {c.label}، {streetAt(r.x, r.y)}، <span className={s.num}>{r.id}</span>
        </p>
      </header>
      <div className={x.body}>
        {r.photo && <PhotoScene cat={r.cat} />}
        <p className={x.desc}>{r.desc}</p>
        <div className={x.cardFoot}>
          <span>{supportText(r.supports)}</span>
          {r.mine ? <span className={x.own}>بلاغك</span> : r.stage < LAST && <SupportButton report={r} onToggle={onToggle} />}
        </div>

        <section className={x.panel}>
          <h2 className={x.h2}>مسار البلاغ</h2>
          {r.reopened && <p className={x.reopened}>أعيد فتح هذا البلاغ لأن المشكلة لم تحل.</p>}
          <ol className={x.timeline}>
            {STAGES.map((label, i) => (
              <li key={label} className={i <= r.stage ? x.reached : ''} aria-current={i === r.stage ? 'step' : undefined}>
                <span className={x.node}>{i <= r.stage && <Icon name="check" size={14} />}</span>
                <strong>{label}</strong>
                <small>{i <= r.stage ? gDate(r.dates[i]) : 'بانتظار'}{i === 2 && i <= r.stage ? `، ${c.team}` : ''}</small>
              </li>
            ))}
          </ol>
          {r.stage < LAST && (
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onAdvance(r.id)}>
              محاكاة التحديث التالي
            </button>
          )}
        </section>

        {r.mine && r.stage === LAST && !r.rating && <RateForm key={r.id} onSave={(rating) => onRate(r.id, rating)} />}
        {r.rating && (
          <section className={x.panel}>
            <h2 className={x.h2}>تقييمك</h2>
            <p className={x.rated} role="img" aria-label={`${r.rating.stars} من 5`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={n <= (r.rating?.stars ?? 0) ? x.starOn : ''}>
                  <Icon name="star" size={22} />
                </span>
              ))}
              <strong>{STAR_WORDS[r.rating.stars]}</strong>
            </p>
            {r.rating.tags.length > 0 && <p>{r.rating.tags.join('، ')}</p>}
            {r.rating.note && <p>{r.rating.note}</p>}
          </section>
        )}
        {r.mine && r.stage === LAST && (
          <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={onReopen}>
            المشكلة لم تحل
          </button>
        )}
        {r.mine && r.stage === 0 && (
          <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={onWithdraw}>
            سحب البلاغ
          </button>
        )}
      </div>
    </div>
  );
}

/* ───────── district ───────── */
interface District {
  id: string;
  name: string;
  solved: number;
  open: number;
  days: number;
  monthly: number[];
  cats: number[];
}
/* fixed figures for earlier months; حي النخيل adds the live reports on top */
const DISTRICTS: District[] = [
  { id: 'nakheel', name: 'حي النخيل', solved: 82, open: 9, days: 4.2, monthly: [9, 14, 11, 17, 15, 16], cats: [26, 19, 17, 11, 8, 10] },
  { id: 'rawabi', name: 'حي الروابي', solved: 64, open: 18, days: 6.1, monthly: [8, 9, 12, 10, 13, 12], cats: [18, 22, 15, 9, 7, 11] },
  { id: 'salam', name: 'حي السلام', solved: 71, open: 12, days: 5.0, monthly: [10, 12, 9, 13, 14, 13], cats: [15, 12, 25, 10, 14, 7] },
];

function DistrictPage({ reports }: { reports: Report[] }) {
  const [id, setId] = useState('nakheel');
  const d = DISTRICTS.find((v) => v.id === id) ?? DISTRICTS[0];
  const live = d.id === 'nakheel' ? reports : [];
  const solved = d.solved + live.filter((r) => r.stage === LAST).length;
  const open = d.open + live.filter((r) => r.stage < LAST).length;
  const rate = Math.round((solved / (solved + open)) * 100);
  const byCat = CATS.map((c, i) => ({ c, n: d.cats[i] + live.filter((r) => r.cat === c.id).length })).sort((a, b) => b.n - a.n);
  const max = byCat[0].n;
  /* step from mid-month so two bars never land in the same month */
  const midMonth = `${todayIso().slice(0, 8)}15`;
  const months = d.monthly.map((n, i) => ({ n, label: gDate(addDays(midMonth, -30 * (5 - i)), { month: 'short' }) }));
  const top = Math.max(...d.monthly);
  const rated = live.filter((r) => r.rating);
  const avg = rated.length ? rated.reduce((a, r) => a + (r.rating?.stars ?? 0), 0) / rated.length : 0;
  const oldest = live.filter((r) => r.stage < LAST).sort((a, b) => a.dates[0].localeCompare(b.dates[0]))[0];
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>حيّي بالأرقام</h1>
        <label className={s.field}>
          <span>الحي</span>
          <select className={s.input} value={id} onChange={(e) => setId(e.target.value)}>
            {DISTRICTS.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </label>
      </header>
      <div className={x.body}>
        <section className={x.hero}>
          <svg viewBox="0 0 120 120" className={x.ring} role="img" aria-label={`نسبة الحل ${rate}%`}>
            <circle cx="60" cy="60" r="50" fill="none" stroke="rgb(255 255 255 / 0.2)" strokeWidth="13" />
            <circle cx="60" cy="60" r="50" fill="none" stroke="#ffa000" strokeWidth="13" strokeLinecap="round" pathLength="100" strokeDasharray={`${rate} 100`} transform="rotate(-90 60 60)" />
            <text x="60" y="68" textAnchor="middle" fill="#fff" fontSize="26" fontWeight="800">{rate}%</text>
          </svg>
          <div>
            <h2>من بلاغات {d.name} أغلقت</h2>
            <p>
              <span className={s.num}>{solved}</span> محلولة و<span className={s.num}>{open}</span> مفتوحة
            </p>
            <p>
              متوسط الحل <span className={s.num}>{d.days.toFixed(1)}</span> أيام
            </p>
          </div>
        </section>
        <section className={x.panel}>
          <h2 className={x.h2}>المشكلات الأكثر تكرارا</h2>
          <ul className={x.bars}>
            {byCat.map(({ c, n }) => (
              <li key={c.id} style={{ '--c': c.color } as CSSProperties}>
                <CatBadge cat={c.id} />
                <span>{c.label}</span>
                <b className={s.num}>{n}</b>
                <i aria-hidden="true">
                  <i style={{ inlineSize: `${(n / max) * 100}%` }} />
                </i>
              </li>
            ))}
          </ul>
        </section>
        <section className={x.panel}>
          <h2 className={x.h2}>المحلول شهريا</h2>
          <div className={x.months} role="img" aria-label={months.map((m) => `${m.label} ${m.n}`).join('، ')}>
            {months.map((m) => (
              <div key={m.label}>
                <b>{m.n}</b>
                <i style={{ blockSize: `${(m.n / top) * 90}px` }} />
                <small>{m.label}</small>
              </div>
            ))}
          </div>
        </section>
        {d.id === 'nakheel' && (
          <section className={x.panel}>
            <h2 className={x.h2}>من بلاغات هذا الجهاز</h2>
            <p>
              متوسط تقييمك للحلول: {rated.length ? <span className={s.num}>{avg.toFixed(1)} / 5</span> : 'لا تقييمات بعد'}
            </p>
            {oldest && <p>{`أقدم بلاغ مفتوح: ${oldest.title}، منذ ${arCount(Math.max(1, daysBetween(oldest.dates[0], todayIso())), 'يوم', 'يومين', 'أيام', 'يوما')}`}</p>}
          </section>
        )}
      </div>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { nearby: 'القريبة', new: 'بلاغ جديد', mine: 'بلاغاتي', report: 'تفاصيل البلاغ', district: 'حيّي' };

export default function Balagh() {
  const { page, param, go, href } = useRoute('balagh', PAGES, PAGES[0]);
  const [reports, setReports] = usePersisted<Report[]>('balagh:reports', seed);
  const [draft, setDraft] = usePersisted<Draft>('balagh:draft', BLANK);
  const [confirm, setConfirm] = useState<{ kind: 'reopen' | 'withdraw'; id: string } | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);
  const [toast, notify] = useToast();
  useTitle(`${TITLES[page]} — بلاغ`);

  const update = (id: string, change: (r: Report) => Report) => setReports((list) => list.map((r) => (r.id === id ? change(r) : r)));
  const toggle = (id: string) => {
    const on = !reports.find((r) => r.id === id)?.supported;
    update(id, (r) => ({ ...r, supported: on, supports: r.supports + (on ? 1 : -1) }));
    notify(on ? 'أضفنا صوتك إلى البلاغ' : 'سحبت تأييدك');
  };
  const advance = (id: string) => {
    const r = reports.find((v) => v.id === id);
    if (!r || r.stage >= LAST) return;
    update(id, (v) => ({ ...v, stage: v.stage + 1, dates: [...v.dates, todayIso()] }));
    notify(`تحديث: ${STAGES[r.stage + 1]}`);
  };
  const rate = (id: string, rating: Rating) => {
    update(id, (r) => ({ ...r, rating }));
    notify('حفظنا تقييمك، شكرا لك');
  };
  const submit = (report: Report) => {
    setReports((list) => [report, ...list]);
    setDraft(BLANK);
    setSentId(report.id);
  };
  const apply = () => {
    if (!confirm) return;
    if (confirm.kind === 'withdraw') {
      go('mine');
      setReports((list) => list.filter((r) => r.id !== confirm.id));
      notify('سحبنا البلاغ');
    } else {
      update(confirm.id, (r) => ({ ...r, stage: 1, dates: [r.dates[0], todayIso()], rating: undefined, reopened: true }));
      notify('أعيد فتح البلاغ للمعاينة');
    }
    setConfirm(null);
  };
  const openSent = () => {
    if (!sentId) return;
    go('report', sentId);
    setSentId(null);
  };

  const current = reports.find((r) => r.id === param);
  const toRate = reports.filter((r) => r.mine && r.stage === LAST && !r.rating).length;
  const tab: Page = page === 'report' ? (current?.mine ? 'mine' : 'nearby') : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}/${page === 'new' ? draft.step : ''}`}
      aside={
        <div className={x.aside}>
          <PinShape cat="park" />
          <strong>بلاغ</strong>
          <p>أشر إلى المشكلة على خريطة حيك، وتابعها حتى تغلق.</p>
          <ul>
            {CATS.map((c) => (
              <li key={c.id}>
                <CatBadge cat={c.id} />
                {c.label}
              </li>
            ))}
          </ul>
          <small>بلدية الواحة جهة خيالية لأغراض العرض.</small>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tab}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'nearby', label: 'القريبة', icon: 'map' },
            { id: 'new', label: 'بلاغ جديد', icon: 'plus' },
            { id: 'mine', label: 'بلاغاتي', icon: 'inbox', count: toRate },
            { id: 'district', label: 'حيّي', icon: 'chart' },
          ]}
        />
      }
      overlay={
        <>
          {sentId && (
            <Sheet title="وصلنا بلاغك" onClose={() => setSentId(null)}>
              <div className={x.sent}>
                <span className={x.sentMark}>
                  <Icon name="check" size={32} />
                </span>
                <p>
                  رقم البلاغ <strong className={s.num}>{sentId}</strong>
                </p>
                <p>تابع مراحله من صفحة بلاغاتي.</p>
                <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={openSent}>
                  تتبع البلاغ
                </button>
              </div>
            </Sheet>
          )}
          {confirm && (
            <Dialog title={confirm.kind === 'withdraw' ? 'سحب البلاغ؟' : 'إعادة فتح البلاغ؟'} onClose={() => setConfirm(null)}>
              <p>{confirm.kind === 'withdraw' ? 'سيحذف البلاغ من قائمتك ولن يصل إلى الفريق.' : 'سيعود البلاغ إلى مرحلة المعاينة ويحذف تقييمك السابق إن وجد.'}</p>
              <div className={x.actions}>
                <button type="button" className={s.btn} onClick={() => setConfirm(null)}>
                  تراجع
                </button>
                <button type="button" className={`${s.btn} ${confirm.kind === 'withdraw' ? s.btnDanger : s.btnPrimary}`} onClick={apply}>
                  {confirm.kind === 'withdraw' ? 'اسحب البلاغ' : 'أعد الفتح'}
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'nearby' && <Nearby reports={reports} href={href} go={go} onToggle={toggle} />}
      {page === 'new' && <Wizard draft={draft} setDraft={setDraft} reports={reports} onSubmit={submit} onToggle={toggle} href={href} go={go} />}
      {page === 'mine' && <Mine reports={reports} href={href} go={go} />}
      {page === 'district' && <DistrictPage reports={reports} />}
      {page === 'report' &&
        (current ? (
          <Detail
            report={current}
            onToggle={toggle}
            onAdvance={advance}
            onRate={rate}
            onReopen={() => setConfirm({ kind: 'reopen', id: current.id })}
            onWithdraw={() => setConfirm({ kind: 'withdraw', id: current.id })}
            href={href}
            go={go}
          />
        ) : (
          <div className={x.page}>
            <header className={x.head}>
              <h1>البلاغ غير موجود</h1>
            </header>
            <Empty icon="search" title="لم نجد هذا البلاغ" hint="ربما سحب أو تغير رقمه." action={<Link to={href('nearby')} go={() => go('nearby')} className={x.cta}>العودة إلى الخريطة</Link>} />
          </div>
        ))}
    </PhoneStage>
  );
}
