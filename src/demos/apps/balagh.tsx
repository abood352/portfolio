import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-kufi-arabic/800.css';
import { useEffect, useState, type ChangeEvent, type CSSProperties, type Dispatch, type FormEvent, type MouseEvent, type SetStateAction } from 'react';
import x from './balagh.module.css';
import { PhoneStage, Sheet, arCount, gDate, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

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
  /** completion time in days, counted from the report date */
  sla: number;
  glyph: string;
}
const CATS: Category[] = [
  { id: 'road', label: 'حفر الطرق', hint: 'حفرة أو هبوط في الأسفلت', team: 'فريق صيانة الطرق', sla: 10, glyph: 'M8 4 5 20M16 4l3 16M12 5v3M12 11v3M12 17v2' },
  { id: 'light', label: 'الإنارة', hint: 'عمود مطفأ أو سلك مكشوف', team: 'فريق الإنارة', sla: 5, glyph: 'M9 17c0-2-3-3.5-3-7a6 6 0 0 1 12 0c0 3.5-3 5-3 7zM9.5 21h5' },
  { id: 'waste', label: 'النظافة', hint: 'حاوية ممتلئة أو مخلفات', team: 'فريق النظافة', sla: 2, glyph: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5' },
  { id: 'water', label: 'تسرب المياه', hint: 'تسرب أو تجمع مياه', team: 'فريق المياه', sla: 3, glyph: 'M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z' },
  { id: 'park', label: 'الحدائق', hint: 'أشجار أو ألعاب تالفة', team: 'فريق الحدائق', sla: 7, glyph: 'M12 3 6 12h3l-4 5h14l-4-5h3zM12 17v4' },
  { id: 'walk', label: 'الأرصفة واللوحات', hint: 'بلاط مكسور أو لوحة ساقطة', team: 'فريق الأرصفة', sla: 14, glyph: 'M5 4h13l2 4-2 4H5zM11 12v9M8 21h6' },
];
const catOf = (id: CatId) => CATS.find((c) => c.id === id) ?? CATS[0];

const STAGES = ['مسجل', 'قيد المعاينة', 'مسند للفريق', 'مغلق'] as const;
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

/* map squares: columns 1-6 counted from the right, rows أ-د from the top */
const SQ_W = MAP_W / 6;
const SQ_H = MAP_H / 4;
const ROWS = ['أ', 'ب', 'ج', 'د'];
const squareAt = (px: number, py: number) => `${ROWS[clamp(Math.floor(py / SQ_H), 0, 3)]}${6 - clamp(Math.floor(px / SQ_W), 0, 5)}`;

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
  /** '' none, 'scene' drawn sample, otherwise a JPEG data URL */
  photo: string;
  rating?: Rating;
  reopened?: boolean;
}

function seed(): Report[] {
  const t = todayIso();
  const at = (...ago: number[]) => ago.map((n) => addDays(t, -n));
  const base = { mine: false, supported: false, photo: 'scene' };
  return [
    { ...base, id: 'BLG-26-004817', cat: 'road', title: 'هبوط أسفلت بالمسار الأيمن قبل دوار النخلة بحوالي 30 م', desc: 'السيارات تنحرف للمسار الأيسر لتفادي الهبوط.', x: 138, y: 126, stage: 2, dates: at(6, 5, 2), supports: 41 },
    { ...base, id: 'BLG-26-004853', cat: 'light', title: 'ثلاثة أعمدة إنارة مطفأة', desc: 'الأعمدة 14 و15 و17 مطفأة من ثلاثة أيام، ممشى المدرسة.', x: 232, y: 80, mine: true, stage: 1, dates: at(3, 1), supports: 9 },
    { ...base, id: 'BLG-26-004902', cat: 'water', title: 'تسرب من غطاء التفتيش', desc: 'مياه تتجمع على الرصيف منذ الصباح وتصل إلى مدخل العمارة.', x: 196, y: 168, stage: 0, dates: at(0), supports: 5 },
    { ...base, id: 'BLG-26-004786', cat: 'waste', title: 'حاوية 1100 لتر طافحة خلف السوق', desc: 'الأكياس حول الحاوية من جهة موقف التحميل.', x: 278, y: 188, mine: true, stage: 3, dates: at(9, 9, 8, 7), supports: 14 },
    { ...base, id: 'BLG-26-004831', cat: 'park', title: 'أرجوحة مكسورة في الحديقة', desc: 'سلسلة الأرجوحة الوسطى مقطوعة.', x: 72, y: 188, stage: 1, dates: at(4, 2), supports: 17 },
    { ...base, id: 'BLG-26-004809', cat: 'walk', title: 'لوحة اسم الشارع ساقطة عند تقاطع الريحان مع الممر الجانبي', desc: 'اللوحة على الأرض وقاعدتها مكشوفة.', x: 104, y: 56, stage: 2, dates: at(5, 4, 1), supports: 2, photo: '' },
    { ...base, id: 'BLG-26-004612', cat: 'road', title: 'حفرة بطول متر في طريق السدر', desc: 'حفرة في المسار المتجه جنوبا، تتجمع فيها المياه.', x: 180, y: 222, stage: 1, dates: at(19, 16), supports: 11 },
    { ...base, id: 'BLG-26-004894', cat: 'waste', title: 'أنقاض بناء على الرصيف', desc: '', x: 310, y: 96, stage: 0, dates: at(1), supports: 0, photo: '' },
    { ...base, id: 'BLG-26-004370', cat: 'walk', title: 'بلاط رصيف مرفوع', desc: 'ثلاث بلاطات مرفوعة أمام المنزل.', x: 210, y: 214, mine: true, stage: 3, dates: at(34, 32, 27, 24), supports: 6, rating: { stars: 4, tags: ['جودة العمل'], note: '' } },
  ];
}

interface Draft {
  step: number;
  cat: CatId | '';
  pin: { x: number; y: number } | null;
  title: string;
  desc: string;
  photo: string;
}
const BLANK: Draft = { step: 0, cat: '', pin: null, title: '', desc: '', photo: '' };

/* ───────── shared pieces ───────── */
function Glyph({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function PinShape({ cat, done }: { cat: CatId; done?: boolean }) {
  return (
    <span className={`${x.pin} ${done ? x.pinDone : ''}`}>
      <span className={x.pinBox}>
        <Glyph d={done ? 'M4 12.5 9.5 18 20 6' : catOf(cat).glyph} size={15} />
      </span>
    </span>
  );
}

/* street-name plate with the map square beside it */
function Plate({ at }: { at: { x: number; y: number } }) {
  return (
    <span className={x.plate}>
      <span className={x.plateName}>{streetAt(at.x, at.y)}</span>
      <span className={x.plateSq}>
        <span className={x.srOnly}>مربع </span>
        {squareAt(at.x, at.y)}
      </span>
    </span>
  );
}

const place = (p: { x: number; y: number }): CSSProperties => ({ insetInlineStart: `${(p.x / MAP_W) * 100}%`, insetBlockStart: `${(p.y / MAP_H) * 100}%` });

function Streets({ focus }: { focus?: { x: number; y: number } }) {
  const view = focus ? `${clamp(focus.x - 70, 0, MAP_W - 140)} ${clamp(focus.y - 45, 0, MAP_H - 90)} 140 90` : `0 0 ${MAP_W} ${MAP_H}`;
  return (
    <svg viewBox={view} className={x.streets} aria-hidden="true">
      <rect width={MAP_W} height={MAP_H} fill="#d5d9df" />
      <path d="M0 126H360M180 0V260" stroke="#fff" strokeWidth="24" />
      <path d="M0 56H360M0 188h360M98 0v126M258 0v260" stroke="#fff" strokeWidth="11" />
      <path d="M60 0V260M120 0V260M180 0V260M240 0V260M300 0V260M0 65H360M0 130H360M0 195H360" stroke="#4a5260" strokeWidth="0.6" strokeDasharray="2 3" />
      <g fill="#1f242c" fontSize="9" fontWeight="700" textAnchor="middle">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <text key={i} x={i * SQ_W + SQ_W / 2} y="10">{6 - i}</text>
        ))}
        {ROWS.map((row, i) => (
          <text key={row} x="352" y={i * SQ_H + SQ_H / 2 + 3}>{row}</text>
        ))}
        <text x="55" y="129">شارع الياسمين</text>
        <text x="302" y="129">شارع الياسمين</text>
        <text x="180" y="252">طريق السدر</text>
      </g>
      {focus && <rect x={focus.x - 6} y={focus.y - 6} width="12" height="12" fill="#123a6d" stroke="#fff" strokeWidth="2" />}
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
  return <span className={`${x.stage} ${n === LAST ? x.stageDone : n === 0 ? x.stageNew : ''}`}>{STAGES[n]}</span>;
}

const days = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوما');
const age = (r: Report) => {
  const n = daysBetween(r.dates[0], todayIso());
  return n <= 0 ? 'اليوم' : n === 1 ? 'أمس' : `منذ ${arCount(n, 'يوم', 'يومين', 'أيام', 'يوما')}`;
};
const dueDate = (r: Report) => addDays(r.dates[0], catOf(r.cat).sla);
const lateDays = (r: Report) => (r.stage === LAST ? 0 : Math.max(0, daysBetween(dueDate(r), todayIso())));
const dueText = (r: Report) =>
  r.stage === LAST ? `أغلق ${gDate(r.dates[LAST])}` : lateDays(r) ? `متأخر ${arCount(lateDays(r), 'يوما واحدا', 'يومين', 'أيام', 'يوما')}` : `الموعد ${gDate(dueDate(r))}`;

function Due({ report }: { report: Report }) {
  return <span className={`${x.due} ${lateDays(report) ? x.late : ''}`}>{dueText(report)}</span>;
}

/* number, age and due date line of a ticket row */
function RowMeta({ report }: { report: Report }) {
  return (
    <span className={x.rowMeta}>
      <span className={x.rowId} dir="ltr">{report.id}</span>
      <span>{age(report)}</span>
      <Due report={report} />
    </span>
  );
}

function Photo({ report }: { report: Report }) {
  if (!report.photo) return null;
  if (report.photo === 'scene') return <p className={x.none}>صورة مرفقة</p>;
  return <img className={x.photoImg} src={report.photo} alt={`صورة البلاغ: ${report.title}`} />;
}

/* resize to 800px on the long side and re-encode as JPEG */
function readPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 800 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * k));
      canvas.height = Math.max(1, Math.round(img.height * k));
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('canvas'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable'));
    };
    img.src = url;
  });
}

/* the shared storage helper swallows quota errors, so probe before keeping the photo */
function fitsStorage(data: string) {
  const key = 'pf-demo:balagh:probe';
  try {
    localStorage.setItem(key, data);
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

const shareText = (r: Report, mapLink: string) =>
  [
    `بلاغ رقم ${r.id}`,
    `التصنيف: ${catOf(r.cat).label}`,
    `العنوان: ${r.title}`,
    r.desc && `الوصف: ${r.desc}`,
    `الشارع: ${streetAt(r.x, r.y)}، مربع ${squareAt(r.x, r.y)}، حي النخيل`,
    `تاريخ البلاغ: ${gDate(r.dates[0])}`,
    `الحالة: ${STAGES[r.stage]}`,
    mapLink && `موقعي: ${mapLink}`,
  ]
    .filter(Boolean)
    .join('\n');

type Notify = (text: string, tone?: 'ok' | 'err') => void;

function Share({ report, notify }: { report: Report; notify: Notify }) {
  const [link, setLink] = useState('');
  const [locating, setLocating] = useState(false);
  const text = shareText(report, link);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      notify('نُسخ نص البلاغ');
    } catch {
      notify('تعذر النسخ. استخدم الإرسال عبر واتساب', 'err');
    }
  };
  const locate = () => {
    const fail = () => {
      setLocating(false);
      notify('تعذر تحديد موقعك. سيُرسل النص دون رابط الموقع', 'err');
    };
    if (!navigator.geolocation) return fail();
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setLink(`https://maps.google.com/?q=${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`);
      },
      fail,
      { timeout: 8000 },
    );
  };
  return (
    <div className={x.share}>
      <a className={x.btn} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
        إرسال عبر واتساب
      </a>
      <button type="button" className={x.btn} onClick={copy}>
        نسخ
      </button>
      {link ? (
        <span className={x.located} role="status">أضيف رابط موقعك</span>
      ) : (
        <button type="button" className={x.textBtn} onClick={locate} disabled={locating}>
          {locating ? 'جار تحديد الموقع' : 'إرفاق موقعي'}
        </button>
      )}
    </div>
  );
}

const supportText = (n: number) => (n === 0 ? 'لا مؤيدين بعد' : arCount(n, 'مؤيد واحد', 'مؤيدان', 'مؤيدين', 'مؤيدا'));

function SupportButton({ report, onToggle }: { report: Report; onToggle: (id: string) => void }) {
  return (
    <button type="button" className={`${x.support} ${report.supported ? x.supportOn : ''}`} aria-pressed={report.supported} onClick={() => onToggle(report.id)}>
      <Icon name={report.supported ? 'check' : 'plus'} size={18} />
      <span>{report.supported ? 'أضفت صوتك' : 'عندي نفس المشكلة'}</span>
    </button>
  );
}

/* ───────── nearby ───────── */
function Nearby({ reports, href, go, onToggle }: { reports: Report[]; href: Href; go: Go; onToggle: (id: string) => void }) {
  const [cat, setCat] = useState<CatId | 'all'>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'near' | 'support'>('near');
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const term = q.trim();
  const list = reports
    .filter((r) => (r.stage === LAST) === (status === 'closed') && (cat === 'all' || r.cat === cat) && (!term || `${r.title} ${r.desc} ${streetAt(r.x, r.y)}`.includes(term)))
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
          بلاغ جديد
        </Link>
      </header>
      <ReportMap items={list} label={status === 'open' ? 'خريطة البلاغات المفتوحة القريبة' : 'خريطة البلاغات المغلقة القريبة'} href={href} go={go} />
      <div className={x.body}>
        <div className={x.filters}>
          <select className={x.input} value={cat} onChange={(e) => setCat(e.target.value as CatId | 'all')} aria-label="التصنيف">
            <option value="all">كل التصنيفات</option>
            {CATS.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
          <label className={x.search}>
            <input className={x.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="عنوان أو شارع" aria-label="ابحث في البلاغات القريبة" />
          </label>
        </div>
        <div className={x.seg} role="group" aria-label="حالة البلاغ">
          <button type="button" aria-pressed={status === 'open'} onClick={() => setStatus('open')}>
            المفتوحة
          </button>
          <button type="button" aria-pressed={status === 'closed'} onClick={() => setStatus('closed')}>
            المغلقة
          </button>
        </div>
        <div className={x.listHead}>
          <h2>{list.length === 0 ? 'لا نتائج' : status === 'open' ? arCount(list.length, 'بلاغ مفتوح', 'بلاغان مفتوحان', 'بلاغات مفتوحة', 'بلاغا مفتوحا') : arCount(list.length, 'بلاغ مغلق', 'بلاغان مغلقان', 'بلاغات مغلقة', 'بلاغا مغلقا')}</h2>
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
          <div className={x.empty}>
            {term || cat !== 'all' ? (
              <>
                <strong>لا بلاغات مطابقة</strong>
                <p>غيّر كلمة البحث أو التصنيف.</p>
                <button type="button" className={x.btn} onClick={() => { setQ(''); setCat('all'); }}>
                  مسح البحث
                </button>
              </>
            ) : (
              <strong>{status === 'open' ? 'لا بلاغات مفتوحة في الحي' : 'لا بلاغات مغلقة في الحي'}</strong>
            )}
          </div>
        ) : (
          <ul className={x.cards}>
            {list.map((r) => (
              <li key={r.id} className={x.row}>
                <Link to={href('report', r.id)} go={() => go('report', r.id)} className={x.cardMain}>
                  <strong>{r.title}</strong>
                  <Plate at={r} />
                  <span className={x.rowMeta}>
                    <Stage n={r.stage} />
                    <span>
                      على بعد <span className={x.num}>{distance(r)}</span> م
                    </span>
                    <span>{supportText(r.supports)}</span>
                  </span>
                  <RowMeta report={r} />
                </Link>
                {(r.mine || r.stage < LAST) && (
                  <div className={x.rowEnd}>{r.mine ? <span className={x.own}>بلاغك</span> : <SupportButton report={r} onToggle={onToggle} />}</div>
                )}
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
  setDraft: Dispatch<SetStateAction<Draft>>;
  onDiscard: () => void;
  reports: Report[];
  onSubmit: (r: Report) => void;
  onToggle: (id: string) => void;
  href: Href;
  go: Go;
}

function Wizard({ draft, setDraft, onDiscard, reports, onSubmit, onToggle, href, go }: WizardProps) {
  const [photoError, setPhotoError] = useState('');
  const [reading, setReading] = useState(false);
  const addPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    setReading(true);
    try {
      const data = await readPhoto(file);
      if (fitsStorage(data)) setDraft((d) => ({ ...d, photo: data }));
      else setPhotoError('مساحة التخزين ممتلئة. امسح بلاغات قديمة ثم أعد إضافة الصورة.');
    } catch {
      setPhotoError('تعذر قراءة الملف. اختر صورة بصيغة JPG أو PNG.');
    }
    setReading(false);
  };
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const { step, cat, pin } = draft;
  const patch = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const errors = {
    cat: !cat ? 'اختر تصنيف المشكلة.' : '',
    pin: !pin ? 'حدد الموقع على الخريطة أو اختر معلما قريبا.' : '',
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
      const last = Math.max(4902, ...reports.map((r) => Number(r.id.split('-')[2]) || 0));
      const report: Report = { id: `BLG-26-${String(last + 1).padStart(6, '0')}`, cat, title: draft.title.trim(), desc: draft.desc.trim(), x: pin.x, y: pin.y, mine: true, stage: 0, dates: [todayIso()], supports: 0, supported: false, photo: draft.photo };
      onSubmit(report);
    }, 900);
  };

  return (
    <form className={x.page} onSubmit={next} noValidate>
      <header className={x.head}>
        <h1>بلاغ جديد</h1>
        <p className={x.stepLine} aria-live="polite">{`الخطوة ${step + 1} من ${STEPS.length}: ${STEPS[step]}`}</p>
      </header>
      <div className={x.body}>
        {step === 0 && (
          <fieldset className={x.fieldset}>
            <legend className={x.srOnly}>تصنيف المشكلة</legend>
            <div className={x.choices}>
              {CATS.map((c) => (
                <label key={c.id} className={`${x.choice} ${cat === c.id ? x.choiceOn : ''}`}>
                  <input type="radio" name="cat" value={c.id} checked={cat === c.id} onChange={() => patch({ cat: c.id })} />
                  <span>
                    <strong>{c.label}</strong>
                    <small>{c.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {step === 1 && (
          <>
            <div className={x.map}>
              <Streets />
              <button type="button" className={x.tapLayer} onClick={tap} aria-label="المس الخريطة لوضع الدبوس في موقع المشكلة" />
              <span className={x.me} style={place(ME)} aria-hidden="true" />
              {pin && cat && (
                <span className={`${x.pinSpot} ${x.ghost}`} style={place(pin)}>
                  <span>
                    <PinShape cat={cat} />
                  </span>
                </span>
              )}
            </div>
            <p className={x.where} role="status">
              {pin ? (
                <>
                  <Plate at={pin} />
                  <span>على بعد {distance(pin)} م منك</span>
                </>
              ) : (
                'لم يحدد الموقع'
              )}
            </p>
            <div className={x.nudge} role="group" aria-label="تحريك الدبوس">
              <button type="button" onClick={() => nudge(0, -12)}>شمال</button>
              <button type="button" onClick={() => nudge(0, 12)}>جنوب</button>
              <button type="button" onClick={() => nudge(12, 0)}>شرق</button>
              <button type="button" onClick={() => nudge(-12, 0)}>غرب</button>
            </div>
            <label className={x.field}>
              <span>أو اختر معلما قريبا</span>
              <select
                className={x.input}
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
            <label className={x.field}>
              <span>عنوان قصير</span>
              <input className={x.input} value={draft.title} maxLength={50} onChange={(e) => patch({ title: e.target.value })} placeholder="مثال: حفرة أمام العمارة" aria-invalid={tried && !!errors.title} />
              {tried && errors.title && <em className={x.error}>{errors.title}</em>}
            </label>
            <label className={x.field}>
              <span>الوصف</span>
              <textarea className={x.input} rows={4} value={draft.desc} maxLength={240} onChange={(e) => patch({ desc: e.target.value })} placeholder="منذ متى، وما أثرها على المارة أو السيارات" aria-invalid={tried && !!errors.desc} />
              {tried && errors.desc && <em className={x.error}>{errors.desc}</em>}
              <small className={x.counter}>
                <span className={x.num}>{draft.desc.length}</span> من <span className={x.num}>240</span>
              </small>
            </label>
            {draft.photo ? (
              <figure className={x.photo}>
                <img className={x.photoImg} src={draft.photo} alt="الصورة المضافة إلى البلاغ" />
                <button type="button" className={x.btn} onClick={() => patch({ photo: '' })}>
                  إزالة الصورة
                </button>
              </figure>
            ) : (
              <label className={x.slot}>
                <input type="file" accept="image/*" capture="environment" className={x.srOnly} onChange={addPhoto} />
                <Glyph d="M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" size={22} />
                <strong>{reading ? 'جار تجهيز الصورة' : 'إضافة صورة'}</strong>
                <small>اختيارية</small>
              </label>
            )}
            {photoError && <p className={x.error} role="alert">{photoError}</p>}
          </>
        )}

        {step === 3 && cat && pin && (
          <>
            <div className={x.ticket}>
              <h2>{draft.title}</h2>
              <Plate at={pin} />
              <p>{draft.desc}</p>
              <dl className={x.facts}>
                <dt>التصنيف</dt>
                <dd>{catOf(cat).label}</dd>
                <dt>الإسناد</dt>
                <dd>{catOf(cat).team}</dd>
                <dt>مدة الإنجاز</dt>
                <dd>{days(catOf(cat).sla)}</dd>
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
            <button type="button" className={x.btn} disabled={pending} onClick={() => { setTried(false); patch({ step: step - 1 }); }}>
              السابق
            </button>
          )}
          <button type="submit" className={`${x.primary} ${x.grow}`} disabled={pending}>
            {step < 3 ? 'التالي' : pending ? 'جار الإرسال' : 'إرسال البلاغ'}
          </button>
        </div>
        {(cat || pin || draft.title || draft.desc || draft.photo) && (
          <button type="button" className={x.textBtn} disabled={pending} onClick={() => { setTried(false); onDiscard(); }}>
            إلغاء البلاغ
          </button>
        )}
      </div>
    </form>
  );
}

/* ───────── my reports ───────── */
function Mine({ reports, href, go, onExport }: { reports: Report[]; href: Href; go: Go; onExport: () => void }) {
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
            جارية <span className={x.num}>{mine.filter((r) => r.stage < LAST).length}</span>
          </button>
          <button type="button" aria-pressed={filter === 'done'} onClick={() => setFilter('done')}>
            مغلقة <span className={x.num}>{mine.filter((r) => r.stage === LAST).length}</span>
          </button>
        </div>
      </header>
      <div className={x.body}>
        {unrated[0] && (
          <Link to={href('report', unrated[0].id)} go={() => go('report', unrated[0].id)} className={x.nudgeRate}>
            <span>{unrated[0].title}</span>
            <strong>تقييم الإنجاز</strong>
          </Link>
        )}
        {list.length === 0 ? (
          <div className={x.empty}>
            <strong>{filter === 'open' ? 'لا بلاغات جارية' : 'لا بلاغات مغلقة'}</strong>
            <p>{filter === 'open' ? 'لا توجد بلاغات جارية باسمك.' : 'تظهر هنا بعد الإغلاق.'}</p>
            {filter === 'open' && <Link to={href('new')} go={() => go('new')} className={x.cta}>بلاغ جديد</Link>}
          </div>
        ) : (
          <ul className={x.cards}>
            {list.map((r) => (
              <li key={r.id} className={x.row}>
                <Link to={href('report', r.id)} go={() => go('report', r.id)} className={x.cardMain}>
                  <strong>{r.title}</strong>
                  <Plate at={r} />
                  <span className={x.rowMeta}>
                    <Stage n={r.stage} />
                    <span>آخر تحديث {gDate(r.dates[r.stage])}</span>
                  </span>
                  <RowMeta report={r} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className={x.tools}>
          {mine.length > 0 && (
            <button type="button" className={x.textBtn} onClick={onExport}>
              تصدير CSV
            </button>
          )}
        </div>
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
    <form className={x.section} onSubmit={submit} noValidate>
      <h2>تقييم الإنجاز</h2>
      <div className={x.stars} role="group" aria-label="التقييم من 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-pressed={stars === n} aria-label={`${n} من 5: ${STAR_WORDS[n]}`} className={n <= stars ? x.starOn : ''} onClick={() => setStars(n)}>
            <Icon name="star" size={30} />
          </button>
        ))}
      </div>
      <p className={x.starWord}>{stars ? STAR_WORDS[stars] : 'اختر عدد النجوم'}</p>
      {tried && !stars && <em className={x.error}>اختر تقييما أولا.</em>}
      <div className={x.tagRow} role="group" aria-label="جوانب التقييم">
        {TAGS.map((t) => (
          <button key={t} type="button" className={x.toggle} aria-pressed={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter((v) => v !== t) : [...tags, t])}>
            {t}
          </button>
        ))}
      </div>
      <label className={x.field}>
        <span>{stars > 0 && stars <= 2 ? 'سبب التقييم المنخفض' : 'ملاحظة (اختيارية)'}</span>
        <textarea className={x.input} rows={3} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} aria-invalid={tried && noteNeeded} />
        {tried && noteNeeded && <em className={x.error}>اكتب سبب التقييم المنخفض في 8 أحرف على الأقل.</em>}
      </label>
      <button type="submit" className={x.primary} disabled={pending}>
        {pending ? 'جار الحفظ' : 'إرسال التقييم'}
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
  notify: Notify;
  href: Href;
  go: Go;
}

function Detail({ report: r, onToggle, onAdvance, onRate, onReopen, onWithdraw, notify, href, go }: DetailProps) {
  const c = catOf(r.cat);
  const back: Page = r.mine ? 'mine' : 'nearby';
  return (
    <div className={x.page}>
      <header className={x.detailHead}>
        <Link to={href(back)} go={() => go(back)} className={x.back}>
          <Icon name="arrowR" size={20} />
          {r.mine ? 'بلاغاتي' : 'القريبة'}
        </Link>
        <Plate at={r} />
        <h1>{r.title}</h1>
        <p>
          {c.label}، <span className={x.num} dir="ltr">{r.id}</span>
        </p>
      </header>
      <div className={x.body}>
        <div className={x.crop} role="img" aria-label={`موقع البلاغ: ${streetAt(r.x, r.y)}، مربع ${squareAt(r.x, r.y)}`}>
          <Streets focus={r} />
        </div>
        <Photo report={r} />
        {r.desc ? <p className={x.desc}>{r.desc}</p> : <p className={x.none}>لم يضف صاحب البلاغ وصفا.</p>}
        <dl className={x.facts}>
          <dt>تاريخ البلاغ</dt>
          <dd>{gDate(r.dates[0])}، {age(r)}</dd>
          <dt>مدة الإنجاز</dt>
          <dd>{days(c.sla)}</dd>
          <dt>الموعد</dt>
          <dd><Due report={r} /></dd>
        </dl>
        <Share key={r.id} report={r} notify={notify} />
        <div className={x.spread}>
          <span>{supportText(r.supports)}</span>
          {r.mine ? <span className={x.own}>بلاغك</span> : r.stage < LAST && <SupportButton report={r} onToggle={onToggle} />}
        </div>

        <section className={x.section}>
          <h2>مسار البلاغ</h2>
          {r.reopened && <p className={x.reopened}>أعيد فتح البلاغ: المشكلة قائمة.</p>}
          <div className={x.scrollX}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">المرحلة</th>
                  <th scope="col">التاريخ</th>
                  <th scope="col">الجهة</th>
                </tr>
              </thead>
              <tbody>
                {STAGES.map((label, i) => (
                  <tr key={label} className={i === r.stage ? x.now : i > r.stage ? x.pending : ''} aria-current={i === r.stage ? 'step' : undefined}>
                    <th scope="row">{label}</th>
                    <td>{i <= r.stage ? gDate(r.dates[i]) : 'بانتظار'}</td>
                    <td>{i > r.stage ? '' : i === 0 ? 'مركز البلاغات' : i === 1 ? 'مراقب الحي' : c.team}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.stage < LAST && (
            <button type="button" className={x.textBtn} onClick={() => onAdvance(r.id)}>
              انقل إلى المرحلة التالية
            </button>
          )}
        </section>

        {r.mine && r.stage === LAST && !r.rating && <RateForm key={r.id} onSave={(rating) => onRate(r.id, rating)} />}
        {r.rating && (
          <section className={x.section}>
            <h2>تقييمك</h2>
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
          <button type="button" className={x.danger} onClick={onReopen}>
            المشكلة قائمة، إعادة فتح
          </button>
        )}
        {r.mine && r.stage === 0 && (
          <button type="button" className={x.danger} onClick={onWithdraw}>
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
  { id: 'salam', name: 'حي السلام', solved: 71, open: 12, days: 5.3, monthly: [10, 12, 9, 13, 14, 13], cats: [15, 12, 25, 10, 14, 7] },
];

function DistrictPage({ reports }: { reports: Report[] }) {
  const [id, setId] = useState('nakheel');
  const d = DISTRICTS.find((v) => v.id === id) ?? DISTRICTS[0];
  const live = d.id === 'nakheel' ? reports : [];
  const solved = d.solved + live.filter((r) => r.stage === LAST).length;
  const open = d.open + live.filter((r) => r.stage < LAST).length;
  const closed = live.filter((r) => r.stage === LAST);
  const avgDays = (d.days * d.solved + closed.reduce((a, r) => a + daysBetween(r.dates[0], r.dates[LAST]), 0)) / solved;
  const byCat = CATS.map((c, i) => ({ c, n: d.cats[i] + live.filter((r) => r.cat === c.id).length })).sort((a, b) => b.n - a.n);
  /* step from mid-month so two bars never land in the same month */
  const midMonth = `${todayIso().slice(0, 8)}15`;
  const months = d.monthly.map((base, i) => {
    const day = addDays(midMonth, -30 * (5 - i));
    const n = base + closed.filter((r) => r.dates[LAST].slice(0, 7) === day.slice(0, 7)).length;
    return { n, label: gDate(day, { month: 'short' }) };
  });
  const rated = live.filter((r) => r.rating);
  const avg = rated.length ? rated.reduce((a, r) => a + (r.rating?.stars ?? 0), 0) / rated.length : 0;
  const oldest = live.filter((r) => r.stage < LAST).sort((a, b) => a.dates[0].localeCompare(b.dates[0]))[0];
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>أداء الحي</h1>
        <select className={x.input} style={{ inlineSize: 'auto' }} value={id} onChange={(e) => setId(e.target.value)} aria-label="الحي">
          {DISTRICTS.map((v) => (
            <option key={v.id} value={v.id}>{v.name}</option>
          ))}
        </select>
      </header>
      <div className={x.body}>
        <p className={x.desc}>
          البلاغات المغلقة في {d.name}: <span className={x.num}>{solved}</span>، والمفتوحة: <span className={x.num}>{open}</span>. متوسط مدة الإنجاز بالأيام: <span className={x.num}>{avgDays.toFixed(1)}</span>
        </p>
        <section className={x.section}>
          <h2>البلاغات حسب التصنيف</h2>
          <div className={x.scrollX}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">التصنيف</th>
                  <th scope="col">العدد</th>
                </tr>
              </thead>
              <tbody>
                {byCat.map(({ c, n }) => (
                  <tr key={c.id}>
                    <th scope="row">{c.label}</th>
                    <td>{n}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">المجموع</th>
                  <td>{byCat.reduce((a, b) => a + b.n, 0)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
        <section className={x.section}>
          <h2>المغلق شهريا</h2>
          <div className={x.scrollX}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">الشهر</th>
                  <th scope="col">المغلق</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.label}>
                    <th scope="row">{m.label}</th>
                    <td>{m.n}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">المجموع</th>
                  <td>{months.reduce((a, m) => a + m.n, 0)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
        {d.id === 'nakheel' && (
          <section className={x.section}>
            <h2>من بلاغات هذا الجهاز</h2>
            <p>
              متوسط تقييمك للإنجاز: {rated.length ? <span className={x.num} dir="ltr">{avg.toFixed(1)} / 5</span> : 'لا تقييمات بعد'}
            </p>
            {oldest && <p>{`أقدم بلاغ مفتوح: ${oldest.title}، ${age(oldest)}`}</p>}
          </section>
        )}
      </div>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { nearby: 'القريبة', new: 'بلاغ جديد', mine: 'بلاغاتي', report: 'تفاصيل البلاغ', district: 'أداء الحي' };

export default function Balagh() {
  const { page, param, go, href } = useRoute('balagh', PAGES, PAGES[0]);
  const [reports, setReports] = usePersisted<Report[]>('balagh:reports:v2', seed);
  const [draft, setDraft] = usePersisted<Draft>('balagh:draft-2', BLANK);
  const [confirm, setConfirm] = useState<{ kind: 'reopen' | 'withdraw'; id: string } | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);
  const [toast, notify] = useToast();
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  useTitle(`${TITLES[page]} | بلاغ`);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 10000);
    return () => clearTimeout(t);
  }, [undo]);

  // seeded reports are numbered up to 004902; reports the visitor filed come after
  useStartBlank(() => {
    setReports((list) => list.filter((r) => Number(r.id.split('-')[2]) > 4902));
    setSentId(null);
    setConfirm(null);
    setUndo(null);
  });

  const update = (id: string, change: (r: Report) => Report) => setReports((list) => list.map((r) => (r.id === id ? change(r) : r)));
  const toggle = (id: string) => {
    const on = !reports.find((r) => r.id === id)?.supported;
    update(id, (r) => ({ ...r, supported: on, supports: r.supports + (on ? 1 : -1) }));
    notify(on ? 'أضيف صوتك إلى البلاغ' : 'سُحب صوتك');
  };
  const advance = (id: string) => {
    const r = reports.find((v) => v.id === id);
    if (!r || r.stage >= LAST) return;
    update(id, (v) => ({ ...v, stage: v.stage + 1, dates: [...v.dates, todayIso()], reopened: v.stage + 1 === LAST ? false : v.reopened }));
    notify(`الحالة: ${STAGES[r.stage + 1]}`);
  };
  const rate = (id: string, rating: Rating) => {
    update(id, (r) => ({ ...r, rating }));
    notify('حُفظ التقييم');
  };
  const submit = (report: Report) => {
    setReports((list) => [report, ...list]);
    setDraft(BLANK);
    setSentId(report.id);
  };
  const discard = () => {
    const kept = draft;
    setDraft(BLANK);
    go('nearby');
    setUndo({ text: 'أُلغي البلاغ', run: () => { setDraft(kept); go('new'); } });
  };
  const exportCsv = () => {
    /* prefix formula characters so spreadsheets treat the cell as text */
    const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const rows = [
      ['رقم البلاغ', 'التصنيف', 'العنوان', 'الوصف', 'الشارع', 'الحالة', 'تاريخ البلاغ', 'الموعد'],
      ...reports.filter((r) => r.mine).map((r) => [r.id, catOf(r.cat).label, r.title, r.desc, streetAt(r.x, r.y), STAGES[r.stage], r.dates[0], dueDate(r)]),
    ];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'balagh-reports.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const apply = () => {
    if (!confirm) return;
    if (confirm.kind === 'withdraw') {
      const gone = reports.find((r) => r.id === confirm.id);
      go('mine');
      setReports((list) => list.filter((r) => r.id !== confirm.id));
      if (gone) setUndo({ text: 'سُحب البلاغ', run: () => setReports((list) => (list.some((r) => r.id === gone.id) ? list : [gone, ...list])) });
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
  const sent = reports.find((r) => r.id === sentId);
  const toRate = reports.filter((r) => r.mine && r.stage === LAST && !r.rating).length;
  const tab: Page = page === 'report' ? (current?.mine ? 'mine' : 'nearby') : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}/${page === 'new' ? draft.step : ''}`}
      aside={
        <div className={x.aside}>
          <strong>بلاغ</strong>
          <p>طوارئ المياه والكهرباء: اتصل 940</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {(
            [
              ['nearby', 'القريبة'],
              ['new', 'بلاغ جديد'],
              ['mine', 'بلاغاتي'],
              ['district', 'أداء الحي'],
            ] as const
          ).map(([id, label]) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={tab === id}>
              <span>{id === 'mine' && toRate ? `${label} (${toRate})` : label}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {sent && (
            <Sheet title="سُجل البلاغ" onClose={() => setSentId(null)}>
              <div className={x.sent}>
                <p>
                  رقم البلاغ <strong className={x.num} dir="ltr">{sent.id}</strong>
                </p>
                <Plate at={sent} />
                <p>
                  الإسناد: {catOf(sent.cat).team}. الموعد {gDate(dueDate(sent))}.
                </p>
                <Share report={sent} notify={notify} />
                <button type="button" className={x.primary} onClick={openSent}>
                  متابعة البلاغ
                </button>
              </div>
            </Sheet>
          )}
          {confirm && (
            <Sheet title={confirm.kind === 'withdraw' ? 'سحب البلاغ؟' : 'إعادة فتح البلاغ؟'} onClose={() => setConfirm(null)}>
              <p>{confirm.kind === 'withdraw' ? 'يحذف البلاغ من قائمتك ولا يصل إلى الفريق.' : 'يعود البلاغ إلى مرحلة المعاينة ويحذف التقييم السابق.'}</p>
              <div className={x.actions}>
                <button type="button" className={x.btn} onClick={() => setConfirm(null)}>
                  إلغاء
                </button>
                <button type="button" className={confirm.kind === 'withdraw' ? x.danger : x.primary} onClick={apply}>
                  {confirm.kind === 'withdraw' ? 'سحب البلاغ' : 'إعادة الفتح'}
                </button>
              </div>
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button type="button" onClick={() => { undo.run(); setUndo(null); }}>
                تراجع
              </button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'nearby' && <Nearby reports={reports} href={href} go={go} onToggle={toggle} />}
      {page === 'new' && <Wizard draft={draft} setDraft={setDraft} onDiscard={discard} reports={reports} onSubmit={submit} onToggle={toggle} href={href} go={go} />}
      {page === 'mine' && <Mine reports={reports} href={href} go={go} onExport={exportCsv} />}
      {page === 'district' && <DistrictPage reports={reports} />}
      {page === 'report' &&
        (current ? (
          <Detail
            report={current}
            onToggle={toggle}
            onAdvance={advance}
            onRate={rate}
            notify={notify}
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
            <div className={x.body}>
              <p>لا يوجد بلاغ بهذا الرقم. تحقق من الرقم أو افتح الخريطة.</p>
              <Link to={href('nearby')} go={() => go('nearby')} className={x.cta}>العودة إلى الخريطة</Link>
            </div>
          </div>
        ))}
    </PhoneStage>
  );
}
