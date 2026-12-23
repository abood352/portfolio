import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/reem-kufi/600.css';
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { arCount, Empty, gDate, sar } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './takhayyul.module.css';

/* ───────── types and constants ───────── */
const pages = ['studio', 'gallery', 'art', 'credits'] as const;
type PageId = (typeof pages)[number];
type StyleId = 'dunes' | 'ink' | 'geo' | 'space' | 'neon' | 'glass';
type RatioId = 'square' | 'wide' | 'land' | 'tall';

interface Art {
  id: string;
  prompt: string;
  style: StyleId;
  ratio: RatioId;
  variant: number;
  date: string;
  upscaled: boolean;
  fav: boolean;
  parent?: string;
}
interface Entry {
  id: string;
  label: string;
  amount: number;
  date: string;
}
interface Draft {
  prompt: string;
  style: StyleId;
  ratio: RatioId;
  count: number;
}
interface Job {
  kind: 'generate' | 'variations' | 'upscale';
  progress: number;
  previews: Art[];
  target?: string;
}

const styles: { id: StyleId; label: string; sample: string }[] = [
  { id: 'dunes', label: 'مناظر طبيعية', sample: 'كثبان عند الغروب' },
  { id: 'ink', label: 'حبر مائي', sample: 'بحر هادئ' },
  { id: 'geo', label: 'بلاط هندسي', sample: 'فناء بلاط قديم' },
  { id: 'space', label: 'فضاء', sample: 'كوكب بعيد' },
  { id: 'neon', label: 'خطوط نيون', sample: 'مدينة في الليل' },
  { id: 'glass', label: 'زجاج معشق', sample: 'حديقة خضراء' },
];
const styleLabel = (id: StyleId) => styles.find((st) => st.id === id)?.label ?? '';

const ratios: { id: RatioId; label: string; w: number; h: number }[] = [
  { id: 'square', label: '1:1', w: 600, h: 600 },
  { id: 'land', label: '4:3', w: 800, h: 600 },
  { id: 'tall', label: '3:4', w: 600, h: 800 },
  { id: 'wide', label: '16:9', w: 960, h: 540 },
];
const ratioOf = (id: RatioId) => ratios.find((r) => r.id === id) ?? ratios[0];

const ideas = ['قلعة طينية فوق كثبان ذهبية', 'قارب صغير في بحر عند الفجر', 'غابة نخيل تحت المطر', 'مدينة المستقبل في ليلة صافية', 'ورد الطائف على نافذة زرقاء'];

const UPSCALE_COST = 2;
const VARIATION_COUNT = 3;
const points = (n: number) => arCount(n, 'نقطة واحدة', 'نقطتان', 'نقاط', 'نقطة');
const images = (n: number) => arCount(n, 'صورة واحدة', 'صورتان', 'صور', 'صورة');

/* ───────── seeded art ───────── */
function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed;
  return (min = 0, max = 1) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return min + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (max - min);
  };
}

const moods: { words: string[]; hues: [number, number] }[] = [
  { words: ['بحر', 'ماء', 'مطر', 'قارب', 'موج', 'أزرق', 'زرقاء'], hues: [195, 225] },
  { words: ['صحراء', 'كثبان', 'رمل', 'غروب', 'ذهب', 'طين'], hues: [28, 345] },
  { words: ['غابة', 'نخيل', 'حديقة', 'شجر', 'أخضر', 'خضراء'], hues: [145, 85] },
  { words: ['ليل', 'فضاء', 'كوكب', 'نجوم', 'قمر'], hues: [255, 290] },
  { words: ['ورد', 'زهر', 'ربيع', 'فجر'], hues: [330, 20] },
];
function huesFor(prompt: string, roll: (a?: number, b?: number) => number): [number, number] {
  const mood = moods.find((m) => m.words.some((w) => prompt.includes(w)));
  if (mood) return [mood.hues[0] + roll(-12, 12), mood.hues[1] + roll(-12, 12)];
  const base = roll(0, 360);
  return [base, base + roll(40, 150)];
}
const hsl = (h: number, sat: number, l: number) => `hsl(${Math.round((h + 360) % 360)} ${sat}% ${l}%)`;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function Shapes({ art, detail, w, h, grad }: { art: Art; detail: number; w: number; h: number; grad: string }) {
  const r = rng(hash(`${art.prompt}|${art.style}|${art.variant}`));
  const [h1, h2] = huesFor(art.prompt, r);
  const m = Math.min(w, h);
  const sky = (top: string, bottom: string) => (
    <>
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#${grad})`} />
    </>
  );
  const dots = (n: number, maxY: number) =>
    range(n).map((i) => <circle key={`d${i}`} cx={r(0, w)} cy={r(0, maxY)} r={r(0.6, 2.4)} fill="#fff" opacity={r(0.25, 0.9)} />);

  switch (art.style) {
    case 'dunes': {
      const layers = 5;
      return (
        <>
          {sky(hsl(h2, 55, 18), hsl(h1, 85, 68))}
          {dots(30 * detail, h * 0.4)}
          <circle cx={r(w * 0.2, w * 0.8)} cy={r(h * 0.25, h * 0.5)} r={r(m * 0.09, m * 0.17)} fill={hsl(h1 + 18, 95, 82)} />
          {range(layers).map((i) => {
            const base = h * (0.52 + i * 0.1);
            const step = w / 3;
            let d = `M0 ${base + r(-40, 40)}`;
            for (let k = 0; k < 3; k++) d += ` Q ${step * (k + 0.5)} ${base + r(-h * 0.14, h * 0.07)} ${step * (k + 1)} ${base + r(-30, 30)}`;
            return <path key={i} d={`${d} V ${h} H 0 Z`} fill={hsl(h1 - i * 6, 62 - i * 5, 50 - i * 9)} />;
          })}
        </>
      );
    }
    case 'ink':
      return (
        <>
          {sky(hsl(h1, 40, 94), hsl(h2, 45, 82))}
          {range(11 * detail).map((i) => {
            const cx = r(0, w);
            const cy = r(0, h);
            const rad = r(m * 0.07, m * 0.3) / (detail > 1 ? 1.25 : 1);
            const n = 8;
            const pts = range(n).map((k) => {
              const a = (k / n) * Math.PI * 2;
              const d = rad * r(0.65, 1.35);
              return [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
            });
            const mid = (a: number[], b: number[]) => `${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}`;
            const d = pts.map((p, k) => `Q ${p[0]} ${p[1]} ${mid(p, pts[(k + 1) % n])}`).join(' ');
            return <path key={i} d={`M ${mid(pts[n - 1], pts[0])} ${d} Z`} fill={hsl(i % 3 === 0 ? h2 : h1 + r(-20, 20), 70, r(28, 62))} opacity={r(0.25, 0.6)} />;
          })}
        </>
      );
    case 'geo': {
      const cell = m / (4 * detail);
      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      const colors = [hsl(h1, 65, 52), hsl(h2, 60, 42), hsl(h1 + 30, 80, 72), hsl(h2 - 20, 45, 20)];
      return (
        <>
          <rect width={w} height={h} fill={colors[3]} />
          {range(cols * rows).map((i) => {
            const px = (i % cols) * cell;
            const py = Math.floor(i / cols) * cell;
            const kind = Math.floor(r(0, 4));
            const c = colors[Math.floor(r(0, 3))];
            const half = cell / 2;
            if (kind === 0) return <path key={i} d={`M${px} ${py}h${cell}a${cell} ${cell} 0 0 1 ${-cell} ${cell}z`} fill={c} />;
            if (kind === 1) return <path key={i} d={`M${px + half} ${py}L${px + cell} ${py + half}L${px + half} ${py + cell}L${px} ${py + half}z`} fill={c} />;
            if (kind === 2) return <circle key={i} cx={px + half} cy={py + half} r={half * 0.72} fill={c} />;
            return <path key={i} d={`M${px} ${py + cell}L${px + cell} ${py}V${py + cell}z`} fill={c} />;
          })}
        </>
      );
    }
    case 'space': {
      const cx = r(w * 0.3, w * 0.7);
      const cy = r(h * 0.35, h * 0.65);
      const pr = r(m * 0.18, m * 0.28);
      const tilt = r(-25, 25);
      return (
        <>
          {sky(hsl(h2, 60, 6), hsl(h1, 55, 20))}
          {dots(110 * detail, h)}
          <circle cx={cx} cy={cy} r={pr * 1.5} fill={hsl(h1, 80, 60)} opacity="0.14" />
          <circle cx={cx} cy={cy} r={pr} fill={hsl(h1, 65, 55)} />
          {range(4 * detail).map((i) => (
            <circle key={i} cx={cx + r(-pr, pr) * 0.6} cy={cy + r(-pr, pr) * 0.6} r={r(pr * 0.04, pr * 0.2)} fill={hsl(h2, 55, 40)} opacity="0.55" />
          ))}
          <ellipse cx={cx} cy={cy} rx={pr * 1.75} ry={pr * 0.42} fill="none" stroke={hsl(h2 + 30, 85, 75)} strokeWidth={m * 0.012} transform={`rotate(${tilt} ${cx} ${cy})`} />
          <circle cx={r(0, w)} cy={r(0, h * 0.3)} r={r(m * 0.03, m * 0.06)} fill={hsl(h2, 30, 82)} />
        </>
      );
    }
    case 'neon':
      return (
        <>
          {sky(hsl(h2, 45, 7), hsl(h1, 60, 14))}
          {range(14 * detail).map((i) => {
            const y = r(0, h);
            const d = `M -20 ${y} C ${w * r(0.2, 0.4)} ${y + r(-h * 0.35, h * 0.35)}, ${w * r(0.6, 0.8)} ${y + r(-h * 0.35, h * 0.35)}, ${w + 20} ${y + r(-90, 90)}`;
            const color = hsl(i % 2 ? h1 : h2, 95, 64);
            return (
              <g key={i} fill="none" stroke={color} strokeLinecap="round">
                <path d={d} strokeWidth={14 / detail} opacity="0.14" />
                <path d={d} strokeWidth={r(1.2, 4) / detail} opacity={r(0.6, 1)} />
              </g>
            );
          })}
        </>
      );
    case 'glass': {
      const cols = 5 * detail;
      const rows = Math.round((cols * h) / w);
      const grid = range(rows + 1).map((j) =>
        range(cols + 1).map((i) => {
          const edgeX = i === 0 || i === cols;
          const edgeY = j === 0 || j === rows;
          return [(i / cols) * w + (edgeX ? 0 : r(-0.33, 0.33) * (w / cols)), (j / rows) * h + (edgeY ? 0 : r(-0.33, 0.33) * (h / rows))];
        }),
      );
      return (
        <>
          {range(cols * rows * 2).map((i) => {
            const cell = Math.floor(i / 2);
            const cx = cell % cols;
            const cy = Math.floor(cell / cols);
            const a = grid[cy][cx];
            const b = grid[cy][cx + 1];
            const c = grid[cy + 1][cx + 1];
            const d = grid[cy + 1][cx];
            const tri = i % 2 ? [a, c, d] : [a, b, c];
            const hue = r() > 0.6 ? h2 : h1;
            return <polygon key={i} points={tri.map((p) => p.join(',')).join(' ')} fill={hsl(hue + r(-18, 18), 68, r(24, 68))} stroke="#0a0a0f" strokeWidth={6 / detail} strokeLinejoin="round" />;
          })}
        </>
      );
    }
  }
}

function Artwork({ art, fit = 'slice', sharp }: { art: Art; fit?: 'slice' | 'meet'; sharp?: boolean }) {
  const grad = `tk${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { w, h } = ratioOf(art.ratio);
  const detail = (sharp ?? art.upscaled) ? 2 : 1;
  return (
    <svg className={x.art} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={`xMidYMid ${fit}`} role="img" aria-label={`${styleLabel(art.style)}: ${art.prompt}`}>
      <Shapes art={art} detail={detail} w={w} h={h} grad={grad} />
    </svg>
  );
}

/** Signature: the picture emerges from a mosaic of tiles as progress rises. */
function Assembling({ art, progress }: { art: Art; progress: number }) {
  const { w, h } = ratioOf(art.ratio);
  const order = rng(hash(art.id));
  const tiles = range(64).map(() => order(0, 96));
  return (
    <div className={x.assembling} style={{ aspectRatio: `${w} / ${h}` }}>
      <Artwork art={art} />
      <div className={x.mosaic} aria-hidden="true">
        {tiles.map((at, i) => (
          <i key={i} className={progress > at ? x.gone : ''} />
        ))}
      </div>
    </div>
  );
}

function Progress({ job, onCancel }: { job: Job; onCancel: () => void }) {
  const stage = job.progress < 30 ? 'قراءة الوصف' : job.progress < 70 ? 'رصف البلاط' : 'اللمسات الأخيرة';
  return (
    <div className={x.progress}>
      <div className={s.spread}>
        <span role="status">{stage}</span>
        <span className={s.num}>{Math.round(job.progress)}%</span>
      </div>
      <div className={x.track} role="progressbar" aria-label="تقدم المحاكاة" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(job.progress)}>
        <i style={{ transform: `scaleX(${job.progress / 100})` }} />
      </div>
      <button type="button" className={`${s.btn} ${s.sm}`} onClick={onCancel}>
        إلغاء دون خصم
      </button>
    </div>
  );
}

/* ───────── seed data ───────── */
const seedArt = (): Art[] => {
  const today = todayIso();
  const make = (n: number, prompt: string, style: StyleId, ratio: RatioId, ago: number, fav = false): Art => ({
    id: `art-${n}`,
    prompt,
    style,
    ratio,
    variant: n,
    date: addDays(today, -ago),
    upscaled: false,
    fav,
  });
  return [
    make(1, 'قلعة طينية فوق كثبان ذهبية', 'dunes', 'land', 1, true),
    make(2, 'كوكب بعيد تحيط به حلقة', 'space', 'square', 1),
    make(3, 'بحر هادئ عند الفجر', 'ink', 'tall', 2),
    make(4, 'فناء بلاط قديم', 'geo', 'square', 4, true),
    make(5, 'مدينة المستقبل في الليل', 'neon', 'wide', 6),
    make(6, 'حديقة خضراء خلف نافذة', 'glass', 'tall', 9),
  ];
};
const seedLedger = (): Entry[] => {
  const today = todayIso();
  return [
    { id: 'l3', label: 'توليد 6 صور', amount: -6, date: addDays(today, -1) },
    { id: 'l2', label: 'باقة تجريبية', amount: 20, date: addDays(today, -9) },
    { id: 'l1', label: 'رصيد الترحيب', amount: 10, date: addDays(today, -12) },
  ];
};

const packs = [
  { id: 'small', name: 'رشّة ألوان', credits: 50, price: 19 },
  { id: 'mid', name: 'لوحة كاملة', credits: 150, price: 49 },
  { id: 'big', name: 'معرض', credits: 500, price: 129 },
];

const navItems: { id: PageId; label: string; icon: IconName }[] = [
  { id: 'studio', label: 'المرسم', icon: 'sparkle' },
  { id: 'gallery', label: 'أعمالي', icon: 'grid' },
  { id: 'credits', label: 'الرصيد', icon: 'wallet' },
];

type Href = (p: PageId, param?: string) => string;
type Go = (p: PageId, param?: string) => void;

function ArtCard({ art, href, go, onFav }: { art: Art; href: Href; go: Go; onFav: (id: string) => void }) {
  return (
    <li className={x.tile}>
      <Link to={href('art', art.id)} go={() => go('art', art.id)} className={x.tileLink}>
        <Artwork art={art} />
        <span className={x.caption}>
          <strong>{art.prompt}</strong>
          <small>
            {styleLabel(art.style)}
            {art.upscaled ? '، مكبّرة' : ''}
          </small>
        </span>
      </Link>
      <button type="button" className={x.fav} aria-pressed={art.fav} aria-label={`مفضلة: ${art.prompt}`} onClick={() => onFav(art.id)}>
        <Icon name="heart" size={18} />
      </button>
    </li>
  );
}

/* ───────── studio ───────── */
function Studio({ draft, setDraft, balance, job, results, recent, onGenerate, onCancel, onFav, href, go }: {
  draft: Draft; setDraft: (d: Draft) => void; balance: number; job: Job | null;
  results: Art[]; recent: Art[]; onGenerate: () => void; onCancel: () => void;
  onFav: (id: string) => void; href: Href; go: Go;
}) {
  const [error, setError] = useState('');
  const short = balance < draft.count;
  const generating = job?.kind === 'generate' ? job : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.prompt.trim().length < 4) {
      setError('اكتب وصفاً من أربعة أحرف على الأقل.');
      return;
    }
    setError('');
    onGenerate();
  };

  return (
    <>
      <section className={x.hero}>
        <h1>صِف المشهد، وشاهده يتشكّل بلاطةً بلاطة</h1>
        <p className={x.notice}>
          <Icon name="alert" size={16} />
          هذه محاكاة: لا يوجد نموذج ذكاء اصطناعي. تُرسم الأشكال في متصفحك من حروف وصفك.
        </p>
      </section>

      <form className={x.composer} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>وصف الصورة</span>
          <textarea
            className={`${s.input} ${x.prompt}`}
            value={draft.prompt}
            maxLength={160}
            rows={3}
            placeholder="مثال: قارب صغير في بحر عند الفجر"
            aria-invalid={!!error}
            aria-describedby={error ? 'tk-prompt-error' : undefined}
            onChange={(e) => {
              setDraft({ ...draft, prompt: e.target.value });
              setError('');
            }}
          />
        </label>
        {error && (
          <p id="tk-prompt-error" className={x.error} role="alert">
            {error}
          </p>
        )}
        <div className={x.ideas} aria-label="أفكار جاهزة" role="group">
          {ideas.map((idea) => (
            <button key={idea} type="button" onClick={() => { setDraft({ ...draft, prompt: idea }); setError(''); }}>
              {idea}
            </button>
          ))}
        </div>

        <fieldset className={x.group}>
          <legend>الأسلوب</legend>
          <div className={x.styleGrid}>
            {styles.map((st) => (
              <button key={st.id} type="button" className={x.styleChip} aria-pressed={draft.style === st.id} onClick={() => setDraft({ ...draft, style: st.id })}>
                <span className={x.swatch} aria-hidden="true">
                  <Artwork art={{ id: st.id, prompt: st.sample, style: st.id, ratio: 'square', variant: 3, date: '', upscaled: false, fav: false }} />
                </span>
                <span>{st.label}</span>
                {draft.style === st.id && <Icon name="check" size={16} />}
              </button>
            ))}
          </div>
        </fieldset>

        <div className={x.options}>
          <fieldset className={x.group}>
            <legend>الأبعاد</legend>
            <div className={x.ratios}>
              {ratios.map((ra) => (
                <button key={ra.id} type="button" aria-pressed={draft.ratio === ra.id} onClick={() => setDraft({ ...draft, ratio: ra.id })}>
                  <i style={{ aspectRatio: `${ra.w} / ${ra.h}` }} aria-hidden="true" />
                  <span className={s.num}>{ra.label}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className={x.group}>
            <legend>عدد الصور</legend>
            <div className={s.segmented}>
              {[1, 2, 4].map((n) => (
                <button key={n} type="button" aria-pressed={draft.count === n} onClick={() => setDraft({ ...draft, count: n })}>
                  <span className={s.num}>{n}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <button type="submit" className={`${s.btnPrimary} ${x.go}`} disabled={!!job || short}>
            <Icon name="sparkle" size={18} />
            {job ? 'جارٍ التنفيذ' : `ولّد مقابل ${points(draft.count)}`}
          </button>
        </div>
        {short && (
          <p className={x.error} role="alert">
            رصيدك لا يكفي.{' '}
            <Link to={href('credits')} go={() => go('credits')}>
              أضف رصيداً
            </Link>
          </p>
        )}
      </form>

      <section className={x.section} aria-label="نتيجة التوليد">
        {generating ? (
          <>
            <h2>يتشكّل الآن</h2>
            <Progress job={generating} onCancel={onCancel} />
            <div className={x.results}>
              {generating.previews.map((a) => (
                <Assembling key={a.id} art={a} progress={generating.progress} />
              ))}
            </div>
          </>
        ) : results.length ? (
          <>
            <h2>آخر دفعة</h2>
            <ul className={x.gallery}>
              {results.map((a) => (
                <ArtCard key={a.id} art={a} href={href} go={go} onFav={onFav} />
              ))}
            </ul>
          </>
        ) : recent.length ? (
          <>
            <div className={s.spread}>
              <h2>من مرسمك</h2>
              <Link to={href('gallery')} go={() => go('gallery')} className={x.more}>
                كل الأعمال
                <Icon name="chevL" size={16} />
              </Link>
            </div>
            <ul className={x.gallery}>
              {recent.map((a) => (
                <ArtCard key={a.id} art={a} href={href} go={go} onFav={onFav} />
              ))}
            </ul>
          </>
        ) : (
          <Empty icon="image" title="لم ترسم شيئاً بعد" hint="اكتب وصفاً أو اختر فكرة جاهزة ثم اضغط ولّد." />
        )}
      </section>
    </>
  );
}

/* ───────── gallery ───────── */
function Gallery({ arts, onFav, href, go }: { arts: Art[]; onFav: (id: string) => void; href: Href; go: Go }) {
  const [query, setQuery] = useState('');
  const [style, setStyle] = useState<StyleId | 'all'>('all');
  const [favOnly, setFavOnly] = useState(false);
  const shown = arts.filter((a) => a.prompt.includes(query.trim()) && (style === 'all' || a.style === style) && (!favOnly || a.fav));
  const days = [...new Set(shown.map((a) => a.date))].sort().reverse();
  const clear = () => {
    setQuery('');
    setStyle('all');
    setFavOnly(false);
  };
  return (
    <>
      <header className={x.head}>
        <h1>أعمالي</h1>
        <p>{images(arts.length)} في سجلك على هذا المتصفح</p>
      </header>
      {arts.length === 0 ? (
        <Empty
          icon="image"
          title="المعرض فارغ"
          hint="كل ما تولّده يظهر هنا."
          action={
            <Link to={href('studio')} go={() => go('studio')} className={s.btnPrimary}>
              افتح المرسم
            </Link>
          }
        />
      ) : (
        <>
          <div className={x.filters}>
            <label className={s.field}>
              <span>ابحث في الأوصاف</span>
              <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label className={s.field}>
              <span>الأسلوب</span>
              <select className={s.input} value={style} onChange={(e) => setStyle(e.target.value as StyleId | 'all')}>
                <option value="all">كل الأساليب</option>
                {styles.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={`${s.btn} ${x.toggle}`} aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}>
              <Icon name={favOnly ? 'check' : 'heart'} size={16} />
              المفضلة فقط
            </button>
          </div>
          {shown.length === 0 ? (
            <Empty
              icon="search"
              title="لا توجد أعمال مطابقة"
              action={
                <button type="button" className={s.btn} onClick={clear}>
                  امسح البحث والتصفية
                </button>
              }
            />
          ) : (
            days.map((day) => (
              <section key={day} className={x.section}>
                <h2>{day === todayIso() ? 'اليوم' : gDate(day)}</h2>
                <ul className={x.gallery}>
                  {shown
                    .filter((a) => a.date === day)
                    .map((a) => (
                      <ArtCard key={a.id} art={a} href={href} go={go} onFav={onFav} />
                    ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </>
  );
}

/* ───────── artwork detail ───────── */
function Compare({ art }: { art: Art }) {
  const [split, setSplit] = useState(50);
  const { w, h } = ratioOf(art.ratio);
  return (
    <div className={x.compare}>
      <div className={x.compareBox} style={{ aspectRatio: `${w} / ${h}` }}>
        <Artwork art={art} sharp />
        <div className={x.before} style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
          <Artwork art={art} sharp={false} />
        </div>
        <span className={x.divider} style={{ insetInlineStart: `${split}%` }} aria-hidden="true" />
      </div>
      <label className={x.slider}>
        <span>قارن: الأصلية يساراً والمكبّرة يميناً</span>
        <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} />
      </label>
    </div>
  );
}

function Detail({ art, family, balance, job, onUpscale, onVary, onCancel, onFav, onReuse, onDelete, href, go }: {
  art: Art; family: Art[]; balance: number; job: Job | null;
  onUpscale: (art: Art) => void; onVary: (art: Art) => void; onCancel: () => void; onFav: (id: string) => void;
  onReuse: (art: Art) => void; onDelete: (id: string) => void; href: Href; go: Go;
}) {
  const [confirm, setConfirm] = useState(false);
  const { w, h } = ratioOf(art.ratio);
  const scale = art.upscaled ? 4 : 2;
  const mine = job && job.target === art.id ? job : null;
  return (
    <>
      <Link to={href('gallery')} go={() => go('gallery')} className={x.back}>
        <Icon name="arrowR" size={18} />
        أعمالي
      </Link>
      <div className={x.detail}>
        <div className={x.canvas}>
          {mine?.kind === 'upscale' ? (
            <Assembling art={mine.previews[0]} progress={mine.progress} />
          ) : art.upscaled ? (
            <Compare art={art} />
          ) : (
            <div className={x.frame} style={{ aspectRatio: `${w} / ${h}` }}>
              <Artwork art={art} />
            </div>
          )}
        </div>
        <div className={x.side}>
          <h1>{art.prompt}</h1>
          <dl className={x.meta}>
            <div><dt>الأسلوب</dt><dd>{styleLabel(art.style)}</dd></div>
            <div>
              <dt>الدقة المحاكاة</dt>
              <dd className={s.num}>
                {w * scale} × {h * scale}
              </dd>
            </div>
            <div><dt>التاريخ</dt><dd>{gDate(art.date, { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
          </dl>
          {mine ? (
            <Progress job={mine} onCancel={onCancel} />
          ) : (
            <div className={x.actions}>
              <button type="button" className={s.btnPrimary} disabled={!!job || balance < VARIATION_COUNT} onClick={() => onVary(art)}>
                <Icon name="layers" size={18} />
                {VARIATION_COUNT} تنويعات مقابل {points(VARIATION_COUNT)}
              </button>
              <button type="button" className={s.btn} disabled={!!job || art.upscaled || balance < UPSCALE_COST} onClick={() => onUpscale(art)}>
                <Icon name={art.upscaled ? 'check' : 'zap'} size={18} />
                {art.upscaled ? 'كُبّرت الدقة' : `كبّر الدقة مقابل ${points(UPSCALE_COST)}`}
              </button>
              <button type="button" className={`${s.btn} ${x.favAction}`} aria-pressed={art.fav} onClick={() => onFav(art.id)}>
                <Icon name="heart" size={18} />
                {art.fav ? 'في المفضلة' : 'أضف للمفضلة'}
              </button>
              <button type="button" className={s.btn} onClick={() => onReuse(art)}>
                <Icon name="edit" size={18} />
                عدّل الوصف
              </button>
              <button type="button" className={s.btnDanger} onClick={() => setConfirm(true)}>
                <Icon name="trash" size={18} />
                احذف
              </button>
            </div>
          )}
          {balance < VARIATION_COUNT && (
            <p className={x.error}>
              الرصيد منخفض.{' '}
              <Link to={href('credits')} go={() => go('credits')}>
                أضف رصيداً
              </Link>
            </p>
          )}
          <p className={x.hint}>التنويعات والتكبير محاكاة بصرية ترسمها الصفحة نفسها.</p>
        </div>
      </div>
      <section className={x.section}>
        <h2>من العائلة نفسها</h2>
        {mine?.kind === 'variations' ? (
          <div className={x.results}>
            {mine.previews.map((a) => (
              <Assembling key={a.id} art={a} progress={mine.progress} />
            ))}
          </div>
        ) : family.length ? (
          <ul className={x.gallery}>
            {family.map((a) => (
              <ArtCard key={a.id} art={a} href={href} go={go} onFav={onFav} />
            ))}
          </ul>
        ) : (
          <Empty icon="layers" title="لا توجد تنويعات بعد" hint="التنويعات تحتفظ بالوصف والأسلوب وتغيّر التكوين." />
        )}
      </section>
      {confirm && (
        <Dialog title="حذف هذه الصورة؟" onClose={() => setConfirm(false)}>
          <p>ستُزال من سجلك ولا تُسترد نقاطها.</p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={() => onDelete(art.id)}>
              احذف الصورة
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>
              أبقها
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── credits ───────── */
function Credits({ balance, ledger, claimed, onClaim, onBuy }: { balance: number; ledger: Entry[]; claimed: boolean; onClaim: () => void; onBuy: (name: string, credits: number) => void }) {
  const [picked, setPicked] = useState<(typeof packs)[number] | null>(null);
  return (
    <>
      <header className={x.head}>
        <h1>الرصيد</h1>
        <p>نقاط وهمية للتجربة، لا توجد أي عملية دفع.</p>
      </header>
      <div className={x.wallet}>
        <div>
          <strong className={s.num}>{balance}</strong>
          <span>نقطة متاحة</span>
        </div>
        <div className={x.tileBank} role="img" aria-label={`${points(balance)} متاحة`}>
          {range(Math.min(balance, 60)).map((i) => (
            <i key={i} style={{ '--h': 255 + (i % 7) * 9 } as CSSProperties} />
          ))}
          {balance > 60 && <span className={s.num}>+{balance - 60}</span>}
        </div>
        <button type="button" className={s.btn} disabled={claimed} onClick={onClaim}>
          <Icon name={claimed ? 'check' : 'gift'} size={18} />
          {claimed ? 'استلمت هدية اليوم' : 'استلم 5 نقاط اليوم'}
        </button>
      </div>
      <section className={x.section}>
        <h2>باقات تجريبية</h2>
        <ul className={x.packs}>
          {packs.map((p) => (
            <li key={p.id}>
              <h3>{p.name}</h3>
              <p>{points(p.credits)}</p>
              <strong>{sar(p.price)}</strong>
              <button type="button" className={s.btn} onClick={() => setPicked(p)}>
                أضف الباقة
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className={x.section}>
        <h2>سجل النقاط</h2>
        {ledger.length === 0 ? (
          <Empty icon="receipt" title="لا توجد حركات" />
        ) : (
          <ul className={x.ledger}>
            {ledger.map((e) => (
              <li key={e.id}>
                <span>
                  {e.label}
                  <small>{gDate(e.date)}</small>
                </span>
                <b className={e.amount > 0 ? x.plus : x.minus}>
                  {e.amount > 0 ? 'إضافة ' : 'خصم '}
                  <span className={s.num}>{Math.abs(e.amount)}</span>
                </b>
              </li>
            ))}
          </ul>
        )}
      </section>
      {picked && (
        <Dialog title={`إضافة باقة ${picked.name}`} onClose={() => setPicked(null)}>
          <p>
            {points(picked.credits)} بسعر {sar(picked.price)} شامل ضريبة القيمة المضافة 15%. هذا شراء وهمي ولن تُطلب بيانات دفع.
          </p>
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} onClick={() => { onBuy(picked.name, picked.credits); setPicked(null); }}>
              أضف النقاط
            </button>
            <button type="button" className={s.btn} onClick={() => setPicked(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── app ───────── */
export default function Takhayyul() {
  const { page, param, go, href } = useRoute('takhayyul', pages, pages[0]);
  const [arts, setArts] = usePersisted<Art[]>('takhayyul:arts', seedArt);
  const [ledger, setLedger] = usePersisted<Entry[]>('takhayyul:ledger', seedLedger);
  const [draft, setDraft] = usePersisted<Draft>('takhayyul:draft', { prompt: '', style: 'dunes', ratio: 'square', count: 2 });
  const [claimedOn, setClaimedOn] = usePersisted<string>('takhayyul:claimed', '');
  const [lastBatch, setLastBatch] = useState<string[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [toast, showToast] = useToast();
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const balance = ledger.reduce((sum, e) => sum + e.amount, 0);
  const current = page === 'art' ? arts.find((a) => a.id === param) : undefined;
  const titles: Record<PageId, string> = { studio: 'المرسم', gallery: 'أعمالي', art: current ? current.prompt : 'صورة غير موجودة', credits: 'الرصيد' };
  useTitle(`${titles[page]} — تخيّل`);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const charge = (label: string, amount: number) => setLedger((l) => [{ id: uid(), label, amount, date: todayIso() }, ...l]);

  const run = (start: Omit<Job, 'progress'>, step: number, done: () => void) => {
    if (timer.current) return;
    let progress = 0;
    setJob({ ...start, progress });
    timer.current = setInterval(() => {
      progress = Math.min(100, progress + step);
      if (progress < 100) {
        setJob({ ...start, progress });
        return;
      }
      stop();
      setJob(null);
      done();
    }, 90);
  };
  const cancel = () => {
    stop();
    setJob(null);
    showToast('أُلغيت العملية ولم تُخصم أي نقطة');
  };

  const makeBatch = (base: Pick<Art, 'prompt' | 'style' | 'ratio'>, count: number, parent?: string): Art[] => {
    const start = arts.filter((a) => a.prompt === base.prompt && a.style === base.style).reduce((max, a) => Math.max(max, a.variant), 0);
    return range(count).map((i) => ({ ...base, id: `art-${uid()}`, variant: start + i + 1, date: todayIso(), upscaled: false, fav: false, parent }));
  };

  const generate = () => {
    if (balance < draft.count) return;
    const batch = makeBatch({ prompt: draft.prompt.trim(), style: draft.style, ratio: draft.ratio }, draft.count);
    run({ kind: 'generate', previews: batch }, 3, () => {
      setArts((list) => [...batch, ...list]);
      setLastBatch(batch.map((a) => a.id));
      charge(`توليد ${images(batch.length)}`, -batch.length);
      showToast(`أصبحت ${images(batch.length)} في أعمالي`);
    });
  };
  const vary = (art: Art) => {
    if (balance < VARIATION_COUNT) return;
    const batch = makeBatch(art, VARIATION_COUNT, art.parent ?? art.id);
    run({ kind: 'variations', previews: batch, target: art.id }, 3, () => {
      setArts((list) => [...batch, ...list]);
      charge(`تنويعات: ${art.prompt}`, -VARIATION_COUNT);
      showToast('أضيفت التنويعات');
    });
  };
  const upscale = (art: Art) => {
    if (balance < UPSCALE_COST) return;
    run({ kind: 'upscale', previews: [{ ...art, upscaled: true }], target: art.id }, 4, () => {
      setArts((list) => list.map((a) => (a.id === art.id ? { ...a, upscaled: true } : a)));
      charge(`تكبير الدقة: ${art.prompt}`, -UPSCALE_COST);
      showToast('كُبّرت الدقة، حرّك الشريط للمقارنة');
    });
  };
  const fav = (id: string) => setArts((list) => list.map((a) => (a.id === id ? { ...a, fav: !a.fav } : a)));
  const reuse = (art: Art) => {
    setDraft({ ...draft, prompt: art.prompt, style: art.style, ratio: art.ratio });
    go('studio');
  };
  const remove = (id: string) => {
    if (job?.target === id) {
      stop();
      setJob(null);
    }
    setArts((list) => list.filter((a) => a.id !== id));
    go('gallery');
    showToast('حُذفت الصورة');
  };

  const results = lastBatch.map((id) => arts.find((a) => a.id === id)).filter((a): a is Art => !!a);
  const family = current ? arts.filter((a) => a.id !== current.id && (a.id === (current.parent ?? current.id) || a.parent === (current.parent ?? current.id))) : [];

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('studio')} go={() => go('studio')} className={x.brand}>
          <span className={x.mark} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          تخيّل
        </Link>
        <nav aria-label="أقسام التطبيق" className={x.nav}>
          {navItems.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (page === 'art' && n.id === 'gallery')} className={x.navLink}>
              <Icon name={n.icon} size={18} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <Link to={href('credits')} go={() => go('credits')} className={x.balance}>
          <Icon name="zap" size={16} />
          {points(balance)}
        </Link>
      </header>

      {job && page !== 'studio' && job.target !== current?.id && (
        <div className={x.banner} role="status">
          <span>
            عملية قيد التنفيذ <span className={s.num}>{Math.round(job.progress)}%</span>
          </span>
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={cancel}>
            إلغاء
          </button>
        </div>
      )}

      <main className={x.main}>
        {page === 'studio' && (
          <Studio draft={draft} setDraft={setDraft} balance={balance} job={job} results={results} recent={arts.slice(0, 4)} onGenerate={generate} onCancel={cancel} onFav={fav} href={href} go={go} />
        )}
        {page === 'gallery' && <Gallery arts={arts} onFav={fav} href={href} go={go} />}
        {page === 'art' &&
          (current ? (
            <Detail key={current.id} art={current} family={family} balance={balance} job={job} onUpscale={upscale} onVary={vary} onCancel={cancel} onFav={fav} onReuse={reuse} onDelete={remove} href={href} go={go} />
          ) : (
            <>
              <h1 className={x.srOnly}>صورة غير موجودة</h1>
              <Empty
                icon="search"
                title="هذه الصورة غير موجودة"
                hint="ربما حُذفت من سجلك."
                action={
                  <Link to={href('gallery')} go={() => go('gallery')} className={s.btnPrimary}>
                    ارجع إلى أعمالي
                  </Link>
                }
              />
            </>
          ))}
        {page === 'credits' && (
          <Credits
            balance={balance}
            ledger={ledger}
            claimed={claimedOn === todayIso()}
            onClaim={() => {
              setClaimedOn(todayIso());
              charge('هدية يومية', 5);
              showToast('أضيفت 5 نقاط');
            }}
            onBuy={(name, credits) => {
              charge(`باقة ${name}`, credits);
              showToast(`أضيفت ${points(credits)}`);
            }}
          />
        )}
      </main>
      <footer className={x.foot}>تخيّل نموذج واجهة فقط. الصور أشكال مولّدة في المتصفح وليست ناتج ذكاء اصطناعي.</footer>
      <Toast toast={toast} />
    </div>
  );
}
