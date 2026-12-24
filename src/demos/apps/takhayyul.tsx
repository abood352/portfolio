import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/readex-pro/600.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import x from './takhayyul.module.css';

/* ───────── types and constants ───────── */
const pages = ['studio', 'gallery', 'art', 'credits'] as const;
type PageId = (typeof pages)[number];
type StyleId = 'dunes' | 'ink' | 'geo' | 'space' | 'neon' | 'glass';
type RatioId = 'square' | 'story' | 'wide' | 'a4';
type TextPos = 'top' | 'middle' | 'bottom';
type Ink = 'light' | 'dark';

interface Art {
  id: string;
  prompt: string;
  style: StyleId;
  ratio: RatioId;
  variant: number;
  date: string;
  fav: boolean;
  parent?: string;
  title?: string;
  sub?: string;
  pos?: TextPos;
  ink?: Ink;
}
interface Draft {
  prompt: string;
  style: StyleId;
  ratio: RatioId;
  count: number;
  title: string;
  sub: string;
}
interface Job {
  kind: 'generate' | 'variations';
  progress: number;
  previews: Art[];
  target?: string;
}

const styles: { id: StyleId; label: string; sample: string }[] = [
  { id: 'dunes', label: 'مناظر طبيعية', sample: 'كثبان عند الغروب' },
  { id: 'ink', label: 'حبر مائي', sample: 'بحر هادئ' },
  { id: 'geo', label: 'بلاط هندسي', sample: 'فناء بلاط قديم' },
  { id: 'space', label: 'فضاء', sample: 'كوكب بعيد' },
  { id: 'neon', label: 'خطوط ليلية', sample: 'مدينة في الليل' },
  { id: 'glass', label: 'زجاج معشق', sample: 'حديقة خضراء' },
];
const styleLabel = (id: StyleId) => styles.find((st) => st.id === id)?.label ?? '';

/* w/h is the drawing space; outW/outH is the exported pixel size. */
const ratios: { id: RatioId; label: string; w: number; h: number; outW: number; outH: number }[] = [
  { id: 'square', label: 'منشور', w: 600, h: 600, outW: 1080, outH: 1080 },
  { id: 'story', label: 'ستوري', w: 540, h: 960, outW: 1080, outH: 1920 },
  { id: 'wide', label: 'عرض', w: 960, h: 540, outW: 1920, outH: 1080 },
  { id: 'a4', label: 'A4 طباعة', w: 620, h: 877, outW: 2480, outH: 3508 },
];
const shortRatio: Record<RatioId, string> = { square: '1:1', story: '9:16', wide: '16:9', a4: 'A4' };
const ratioOf = (id: RatioId) => ratios.find((r) => r.id === id) ?? ratios[0];

const ideas = ['قلعة طينية فوق كثبان ذهبية', 'قارب صغير في بحر عند الفجر', 'غابة نخيل تحت المطر', 'مدينة المستقبل في ليلة صافية', 'ورد الطائف على نافذة زرقاء'];

const VARIATION_COUNT = 3;
const designs = (n: number) => arCount(n, 'تصميم واحد', 'تصميمان', 'تصاميم', 'تصميمًا');
const positions: { id: TextPos; label: string }[] = [
  { id: 'top', label: 'أعلى' },
  { id: 'middle', label: 'وسط' },
  { id: 'bottom', label: 'أسفل' },
];
const inks: { id: Ink; label: string }[] = [
  { id: 'light', label: 'أبيض' },
  { id: 'dark', label: 'داكن' },
];
/* Web fonts are not available inside a serialized SVG, so the design text uses system fonts. */
const textFont = "'Segoe UI', Tahoma, 'Geeza Pro', 'Noto Naskh Arabic', Arial, sans-serif";
/** Makes hamza, taa marbuta and alef maqsura variants match in search. */
const normalize = (v: string) => v.replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();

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
  { words: ['ليل', 'فضاء', 'كوكب', 'نجوم', 'قمر'], hues: [205, 230] },
  { words: ['ورد', 'زهر', 'ربيع', 'فجر'], hues: [350, 25] },
];
function huesFor(prompt: string, roll: (a?: number, b?: number) => number): [number, number] {
  const mood = moods.find((m) => m.words.some((w) => prompt.includes(w)));
  if (mood) return [mood.hues[0] + roll(-12, 12), mood.hues[1] + roll(-12, 12)];
  const base = roll(0, 360);
  return [base, base + roll(40, 150)];
}
/* The violet band (245 to 330) is shifted back into blues and greens. */
const hsl = (h: number, sat: number, l: number) => {
  const hue = (h + 360) % 360;
  return `hsl(${Math.round(hue > 245 && hue < 330 ? hue - 90 : hue)} ${sat}% ${l}%)`;
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function Shapes({ art, detail, w, h }: { art: Art; detail: number; w: number; h: number }) {
  const r = rng(hash(`${art.prompt}|${art.style}|${art.variant}`));
  const [h1, h2] = huesFor(art.prompt, r);
  const m = Math.min(w, h);
  /* Sky as three flat bands. */
  const sky = (top: string, middle: string, bottom: string) => (
    <>
      <rect width={w} height={h} fill={top} />
      <rect y={h * 0.34} width={w} height={h * 0.66} fill={middle} />
      <rect y={h * 0.6} width={w} height={h * 0.4} fill={bottom} />
    </>
  );
  const dots = (n: number, maxY: number) =>
    range(n).map((i) => <circle key={`d${i}`} cx={r(0, w)} cy={r(0, maxY)} r={r(0.6, 2.4)} fill="#fff" opacity={r(0.25, 0.9)} />);

  switch (art.style) {
    case 'dunes': {
      const layers = 5;
      return (
        <>
          {sky(hsl(h2, 55, 18), hsl(h2, 45, 36), hsl(h1, 85, 68))}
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
          {sky(hsl(h1, 40, 94), hsl(h1, 42, 89), hsl(h2, 45, 82))}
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
          {sky(hsl(h2, 60, 6), hsl(h2, 58, 11), hsl(h1, 55, 20))}
          {dots(110 * detail, h)}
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
          {sky(hsl(h2, 45, 7), hsl(h2, 50, 10), hsl(h1, 60, 14))}
          {range(14 * detail).map((i) => {
            const y = r(0, h);
            const d = `M -20 ${y} C ${w * r(0.2, 0.4)} ${y + r(-h * 0.35, h * 0.35)}, ${w * r(0.6, 0.8)} ${y + r(-h * 0.35, h * 0.35)}, ${w + 20} ${y + r(-90, 90)}`;
            const color = hsl(i % 2 ? h1 : h2, 95, 64);
            return (
              <g key={i} fill="none" stroke={color} strokeLinecap="round">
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
            return <polygon key={i} points={tri.map((p) => p.join(',')).join(' ')} fill={hsl(hue + r(-18, 18), 68, r(24, 68))} stroke="#1D211B" strokeWidth={6 / detail} strokeLinejoin="round" />;
          })}
        </>
      );
    }
  }
}

function wrap(text: string, max: number) {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function Lettering({ art, w, h }: { art: Art; w: number; h: number }) {
  const m = Math.min(w, h);
  const blocks = [
    { text: art.title ?? '', size: m * 0.085, weight: 700 },
    { text: art.sub ?? '', size: m * 0.048, weight: 400 },
  ];
  const lines = blocks.flatMap((b) => wrap(b.text, Math.floor((w * 0.86) / (b.size * 0.52))).map((line) => ({ line, size: b.size, weight: b.weight })));
  if (!lines.length) return null;
  const total = lines.reduce((sum, l) => sum + l.size * 1.45, 0);
  const pos = art.pos ?? 'bottom';
  let y = pos === 'top' ? h * 0.07 : pos === 'middle' ? (h - total) / 2 : h * 0.93 - total;
  const dark = art.ink === 'dark';
  return (
    <g direction="rtl" textAnchor="middle" fontFamily={textFont} fill={dark ? '#1D211B' : '#ffffff'} stroke={dark ? '#ffffff' : '#1D211B'} strokeOpacity="0.6" paintOrder="stroke">
      {lines.map((l, i) => {
        y += l.size * 1.45;
        return (
          <text key={i} x={w / 2} y={y - l.size * 0.4} fontSize={l.size} fontWeight={l.weight} strokeWidth={l.size * 0.14} strokeLinejoin="round">
            {l.line}
          </text>
        );
      })}
    </g>
  );
}

function Artwork({ art, fit = 'slice' }: { art: Art; fit?: 'slice' | 'meet' }) {
  const { w, h } = ratioOf(art.ratio);
  const label = [styleLabel(art.style), art.prompt, art.title, art.sub].filter(Boolean).join('، ');
  return (
    <svg className={x.art} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={`xMidYMid ${fit}`} role="img" aria-label={label}>
      <Shapes art={art} detail={1} w={w} h={h} />
      <Lettering art={art} w={w} h={h} />
    </svg>
  );
}

/* ───────── export ───────── */
function svgSource(node: SVGSVGElement, width: number, height: number) {
  const copy = node.cloneNode(true) as SVGSVGElement;
  copy.removeAttribute('class');
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  return new XMLSerializer().serializeToString(copy);
}
function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function toPng(source: string, width: number, height: number) {
  return new Promise<Blob>((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    const fail = () => {
      URL.revokeObjectURL(url);
      reject(new Error('export failed'));
    };
    img.onerror = fail;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return fail();
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => {
        if (!blob) return fail();
        URL.revokeObjectURL(url);
        resolve(blob);
      }, 'image/png');
    };
    img.src = url;
  });
}

/** Favourite toggle shared by rows and contact sheets. */
function Heart({ art, onFav }: { art: Art; onFav: (id: string) => void }) {
  return (
    <button type="button" className={x.fav} aria-pressed={art.fav} aria-label={`مفضلة: ${art.prompt}، نسخة ${art.variant}`} onClick={() => onFav(art.id)}>
      <Icon name="heart" size={18} />
    </button>
  );
}

function Edge({ art, children }: { art: Art; children?: ReactNode }) {
  return (
    <div className={x.edge}>
      <span>{art.variant}</span>
      <span dir="ltr">{shortRatio[art.ratio]}</span>
      {children}
    </div>
  );
}

/** Contact sheet: one batch printed as a single strip. */
function Sheetrow({ ratio, children }: { ratio: RatioId; children: ReactNode }) {
  return <ul className={`${x.strip} ${ratio === 'wide' ? x.stripWide : ''}`}>{children}</ul>;
}

function Strip({ arts, onFav, href, go }: { arts: Art[]; onFav: (id: string) => void; href: Href; go: Go }) {
  return (
    <Sheetrow ratio={arts[0].ratio}>
      {arts.map((a) => (
        <li key={a.id} className={x.shot}>
          <Link to={href('art', a.id)} go={() => go('art', a.id)} className={`${x.pic} ${a.fav ? x.picked : ''}`}>
            <span style={{ aspectRatio: `${ratioOf(a.ratio).w} / ${ratioOf(a.ratio).h}` }}>
              <Artwork art={a} />
            </span>
          </Link>
          <Edge art={a}>
            <Heart art={a} onFav={onFav} />
          </Edge>
        </li>
      ))}
    </Sheetrow>
  );
}

/** The picture emerges from a mosaic of tiles as progress rises. */
function Assembling({ art, progress }: { art: Art; progress: number }) {
  const { w, h } = ratioOf(art.ratio);
  const order = rng(hash(art.id));
  const tiles = range(64).map(() => order(0, 96));
  return (
    <li className={x.shot}>
      <div className={x.assembling} style={{ aspectRatio: `${w} / ${h}` }}>
        <Artwork art={art} />
        <div className={x.mosaic} aria-hidden="true">
          {tiles.map((at, i) => (
            <i key={i} className={progress > at ? x.gone : ''} />
          ))}
        </div>
      </div>
      <Edge art={art} />
    </li>
  );
}

function Progress({ job, onCancel }: { job: Job; onCancel: () => void }) {
  return (
    <div className={x.progress}>
      <div className={x.spread}>
        <span role="status">جارٍ الرسم</span>
        <span className={x.num}>{Math.round(job.progress)}%</span>
      </div>
      <div className={x.track} role="progressbar" aria-label="تقدم الرسم" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(job.progress)}>
        <i style={{ transform: `scaleX(${job.progress / 100})` }} />
      </div>
      <button type="button" className={x.btn} onClick={onCancel}>
        ألغِ الرسم
      </button>
    </div>
  );
}

function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* ───────── seed data ───────── */
type Seed = [id: string, prompt: string, style: StyleId, ratio: RatioId, variant: number, ago: number, fav: boolean, title: string, sub: string, pos: TextPos, ink: Ink, parent?: string];
const cafe = 'خلفية قائمة المشروبات، مقهى سِدرة، بلاط أزرق';
const national = 'تهنئة اليوم الوطني، كثبان وقت المغرب';
const seeds: Seed[] = [
  ['art-2hvn', 'ليل', 'space', 'wide', 1, 2, false, '', '', 'bottom', 'light'],
  ['art-w6kt', 'غلاف حلقة 14', 'neon', 'square', 1, 8, false, 'الحلقة 14', '', 'middle', 'light'],
  ['art-x3pd', national, 'dunes', 'square', 2, 11, false, 'كل عام والوطن بخير', 'اليوم الوطني', 'top', 'light', 'art-q9d2'],
  ['art-b6mz', national, 'dunes', 'square', 3, 11, true, 'كل عام والوطن بخير', 'اليوم الوطني', 'top', 'light', 'art-q9d2'],
  ['art-r8wc', national, 'dunes', 'square', 4, 11, false, 'دام عزك يا وطن', '', 'bottom', 'light', 'art-q9d2'],
  ['art-q9d2', national, 'dunes', 'square', 1, 12, false, 'كل عام والوطن بخير', 'اليوم الوطني', 'top', 'light'],
  ['art-7k3f', cafe, 'geo', 'a4', 1, 19, false, 'قائمة المشروبات', 'مقهى سِدرة', 'top', 'light'],
  ['art-m4xa', cafe, 'geo', 'a4', 2, 19, true, 'قائمة المشروبات', 'مقهى سِدرة', 'top', 'light'],
  ['art-c8rt', cafe, 'geo', 'a4', 3, 19, false, 'قائمة المشروبات', 'مقهى سِدرة', 'middle', 'light'],
  ['art-5jwe', cafe, 'geo', 'a4', 4, 19, false, 'المشروبات الباردة', 'مقهى سِدرة', 'bottom', 'light'],
  ['art-d9pf', 'إعلان افتتاح فرع حي الملقا يوم الخميس بعد صلاة العصر، نخيل', 'dunes', 'story', 1, 17, false, 'افتتاح فرع حي الملقا', 'الخميس بعد صلاة العصر', 'top', 'light'],
  ['art-3vqm', 'ورد الطائف لبطاقة شكر', 'ink', 'square', 2, 26, false, 'شكرًا لكم', '', 'middle', 'dark'],
];
const seededIds = new Set(seeds.map((row) => row[0]));
const seedArt = (): Art[] => {
  const today = todayIso();
  return seeds.map(([id, prompt, style, ratio, variant, ago, fav, title, sub, pos, ink, parent]) => ({ id, prompt, style, ratio, variant, date: addDays(today, -ago), fav, title, sub, pos, ink, parent }));
};

const navItems: { id: PageId; label: string; icon: IconName }[] = [
  { id: 'studio', label: 'صورة جديدة', icon: 'edit' },
  { id: 'gallery', label: 'تصاميمي', icon: 'grid' },
];

type Href = (p: PageId, param?: string) => string;
type Go = (p: PageId, param?: string) => void;

function ArtRow({ art, href, go, onFav }: { art: Art; href: Href; go: Go; onFav: (id: string) => void }) {
  const { w, h, label } = ratioOf(art.ratio);
  const scale = 56 / Math.max(w, h);
  return (
    <li className={x.item}>
      <Link to={href('art', art.id)} go={() => go('art', art.id)} className={x.itemLink}>
        <span className={x.thumbBox}>
          <span className={`${x.thumb} ${art.fav ? x.picked : ''}`} style={{ width: w * scale, height: h * scale }}>
            <Artwork art={art} />
          </span>
        </span>
        <span className={x.itemText}>
          <strong>{art.prompt}</strong>
          <small>
            {styleLabel(art.style)}، {label}، نسخة {art.variant}
          </small>
        </span>
      </Link>
      <Heart art={art} onFav={onFav} />
    </li>
  );
}

/* ───────── studio ───────── */
function Studio({ draft, setDraft, job, results, recent, onGenerate, onCancel, onFav, href, go }: {
  draft: Draft; setDraft: (d: Draft) => void; job: Job | null;
  results: Art[]; recent: Art[]; onGenerate: () => void; onCancel: () => void;
  onFav: (id: string) => void; href: Href; go: Go;
}) {
  const [error, setError] = useState('');
  const generating = job?.kind === 'generate' ? job : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.prompt.trim().length < 4) {
      setError('اكتب 4 أحرف على الأقل');
      return;
    }
    setError('');
    onGenerate();
  };

  return (
    <div className={x.studio}>
      <form className={x.composer} onSubmit={submit} noValidate>
        <h1>صورة جديدة</h1>
        <label className={x.field}>
          <span>وصف الخلفية</span>
          <textarea
            className={`${x.input} ${x.prompt}`}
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
          {ideas.slice(0, 3).map((idea) => (
            <button key={idea} type="button" onClick={() => { setDraft({ ...draft, prompt: idea }); setError(''); }}>
              {idea}
            </button>
          ))}
        </div>

        <div className={x.textFields}>
          <label className={x.field}>
            <span>العنوان (اختياري)</span>
            <input className={x.input} value={draft.title} maxLength={60} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className={x.field}>
            <span>سطر ثانٍ (سعر أو تاريخ)</span>
            <input className={x.input} value={draft.sub} maxLength={60} onChange={(e) => setDraft({ ...draft, sub: e.target.value })} />
          </label>
        </div>

        <fieldset className={x.group}>
          <legend>الأسلوب</legend>
          <div className={x.styleList}>
            {styles.map((st) => (
              <button key={st.id} type="button" className={x.styleRow} aria-pressed={draft.style === st.id} onClick={() => setDraft({ ...draft, style: st.id })}>
                <span className={x.swatch} aria-hidden="true">
                  <Artwork art={{ id: st.id, prompt: st.sample, style: st.id, ratio: 'square', variant: 3, date: '', fav: false }} />
                </span>
                <span>{st.label}</span>
                {draft.style === st.id && <Icon name="check" size={16} />}
              </button>
            ))}
          </div>
        </fieldset>

        <div className={x.options}>
          <fieldset className={x.group}>
            <legend>المقاس</legend>
            <div className={x.ratios}>
              {ratios.map((ra) => (
                <button key={ra.id} type="button" aria-pressed={draft.ratio === ra.id} onClick={() => setDraft({ ...draft, ratio: ra.id })}>
                  <i style={{ aspectRatio: `${ra.w} / ${ra.h}` }} aria-hidden="true" />
                  <span>{ra.label}</span>
                  <small className={x.px} dir="ltr">
                    {ra.outW}×{ra.outH}
                  </small>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className={x.group}>
            <legend>عدد النسخ</legend>
            <div className={x.seg}>
              {[1, 2, 4].map((n) => (
                <button key={n} type="button" aria-pressed={draft.count === n} onClick={() => setDraft({ ...draft, count: n })}>
                  <span className={x.num}>{n}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <button type="submit" className={`${x.primary} ${x.go}`} disabled={!!job}>
            <Icon name="edit" size={18} />
            {job ? 'جارٍ الرسم' : `ارسم ${draft.count}`}
          </button>
        </div>
      </form>

      <section className={x.results} aria-label="التصاميم">
        {generating ? (
          <>
            <Progress job={generating} onCancel={onCancel} />
            <Sheetrow ratio={generating.previews[0].ratio}>
              {generating.previews.map((a) => (
                <Assembling key={a.id} art={a} progress={generating.progress} />
              ))}
            </Sheetrow>
          </>
        ) : results.length ? (
          <>
            <h2>الرسم الأخير</h2>
            <Strip arts={results} href={href} go={go} onFav={onFav} />
          </>
        ) : recent.length ? (
          <>
            <div className={x.spread}>
              <h2>الأخيرة</h2>
              <Link to={href('gallery')} go={() => go('gallery')} className={x.more}>
                كل التصاميم
                <Icon name="chevL" size={16} />
              </Link>
            </div>
            <ul className={x.list}>
              {recent.map((a) => (
                <ArtRow key={a.id} art={a} href={href} go={go} onFav={onFav} />
              ))}
            </ul>
          </>
        ) : (
          <Empty title="لا توجد تصاميم بعد" hint="اكتب وصف الخلفية ثم ارسم." />
        )}
      </section>
    </div>
  );
}

/* ───────── gallery ───────── */
function Gallery({ arts, onFav, href, go }: { arts: Art[]; onFav: (id: string) => void; href: Href; go: Go }) {
  const [query, setQuery] = useState('');
  const [style, setStyle] = useState<StyleId | 'all'>('all');
  const [favOnly, setFavOnly] = useState(false);
  const [order, setOrder] = useState<'new' | 'old'>('new');
  const shown = arts.filter((a) => normalize(`${a.prompt} ${a.title ?? ''} ${a.sub ?? ''}`).includes(normalize(query)) && (style === 'all' || a.style === style) && (!favOnly || a.fav));
  const days = [...new Set(shown.map((a) => a.date))].sort();
  if (order === 'new') days.reverse();
  const clear = () => {
    setQuery('');
    setStyle('all');
    setFavOnly(false);
  };
  return (
    <>
      <header className={x.head}>
        <h1>تصاميمي</h1>
        <p>{designs(arts.length)}</p>
      </header>
      {arts.length === 0 ? (
        <Empty
          title="لا توجد تصاميم"
          hint="كل ما ترسمه يُحفظ هنا."
          action={
            <Link to={href('studio')} go={() => go('studio')} className={x.primary}>
              ابدأ تصميمًا
            </Link>
          }
        />
      ) : (
        <>
          <div className={x.filters}>
            <label className={x.search}>
              <span className={x.srOnly}>ابحث في التصاميم</span>
              <input className={x.input} type="search" placeholder="ابحث في التصاميم" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label>
              <span className={x.srOnly}>الأسلوب</span>
              <select className={x.input} value={style} onChange={(e) => setStyle(e.target.value as StyleId | 'all')}>
                <option value="all">كل الأساليب</option>
                {styles.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className={x.srOnly}>الترتيب</span>
              <select className={x.input} value={order} onChange={(e) => setOrder(e.target.value as 'new' | 'old')}>
                <option value="new">الأحدث</option>
                <option value="old">الأقدم</option>
              </select>
            </label>
            <button type="button" className={`${x.btn} ${x.toggle}`} aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}>
              <Icon name={favOnly ? 'check' : 'heart'} size={16} />
              المفضلة فقط
            </button>
          </div>
          {shown.length === 0 ? (
            <Empty
              title="لا توجد تصاميم مطابقة"
              action={
                <button type="button" className={x.btn} onClick={clear}>
                  امسح البحث والتصفية
                </button>
              }
            />
          ) : (
            days.map((day) => (
              <section key={day} className={x.day}>
                <h2>{day === todayIso() ? 'اليوم' : gDate(day)}</h2>
                <ul className={x.list}>
                  {shown
                    .filter((a) => a.date === day)
                    .map((a) => (
                      <ArtRow key={a.id} art={a} href={href} go={go} onFav={onFav} />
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
function Detail({ art, family, job, onVary, onCancel, onFav, onEdit, onReuse, onDelete, onError, href, go }: {
  art: Art; family: Art[]; job: Job | null;
  onVary: (art: Art) => void; onCancel: () => void; onFav: (id: string) => void;
  onEdit: (id: string, patch: Partial<Art>) => void; onReuse: (art: Art) => void; onDelete: (art: Art) => void;
  onError: (text: string) => void; href: Href; go: Go;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const { w, h, outW, outH, label } = ratioOf(art.ratio);
  const mine = job && job.target === art.id ? job : null;
  const download = async (kind: 'png' | 'png2' | 'svg') => {
    const node = frame.current?.querySelector('svg');
    if (!node) return;
    const scale = kind === 'png2' ? 2 : 1;
    const name = `takhayyul-${art.date}-${art.variant}${kind === 'png2' ? '-2x' : ''}`;
    const source = svgSource(node, outW * scale, outH * scale);
    if (kind === 'svg') {
      saveBlob(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }), `${name}.svg`);
      return;
    }
    try {
      saveBlob(await toPng(source, outW * scale, outH * scale), `${name}.png`);
    } catch {
      onError('تعذّر تنزيل PNG، نزّل SVG بدلًا منه');
    }
  };
  return (
    <>
      <Link to={href('gallery')} go={() => go('gallery')} className={x.back}>
        <Icon name="arrowR" size={18} />
        تصاميمي
      </Link>
      <div className={x.detail}>
        <div className={x.canvas}>
          <div ref={frame} className={x.frame} style={{ aspectRatio: `${w} / ${h}`, maxWidth: Math.round((w / h) * 680) }}>
            <Artwork art={art} />
          </div>
        </div>
        <div className={x.info}>
          <h1>{art.prompt}</h1>
          <dl className={x.meta}>
            <div><dt>الأسلوب</dt><dd>{styleLabel(art.style)}</dd></div>
            <div>
              <dt>المقاس</dt>
              <dd>
                {label} <span dir="ltr" className={x.num}>{outW}×{outH}</span>
              </dd>
            </div>
            <div><dt>التاريخ</dt><dd>{gDate(art.date, { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
          </dl>
          {mine ? (
            <Progress job={mine} onCancel={onCancel} />
          ) : (
            <button type="button" className={`${x.primary} ${x.wide}`} disabled={!!job} onClick={() => onVary(art)}>
              <Icon name="layers" size={18} />
              ارسم {VARIATION_COUNT} نسخ
            </button>
          )}
          <div className={x.actions}>
            <div className={x.downloads}>
              <Icon name="down" size={18} />
              <span>نزّل</span>
              <button type="button" className={x.textBtn} aria-label="نزّل PNG" onClick={() => download('png')}>
                PNG
              </button>
              <button type="button" className={x.textBtn} aria-label="نزّل PNG بضعف المقاس" onClick={() => download('png2')}>
                2×
              </button>
              <button type="button" className={x.textBtn} aria-label="نزّل ملف SVG" onClick={() => download('svg')}>
                SVG
              </button>
            </div>
            <button type="button" className={x.favAction} aria-pressed={art.fav} onClick={() => onFav(art.id)}>
              <Icon name="heart" size={18} />
              {art.fav ? 'في المفضلة' : 'أضف للمفضلة'}
            </button>
            <button type="button" onClick={() => onReuse(art)}>
              <Icon name="edit" size={18} />
              عدّل الوصف
            </button>
            <button type="button" className={x.danger} onClick={() => onDelete(art)}>
              <Icon name="trash" size={18} />
              احذف التصميم
            </button>
          </div>
          <div className={x.editor}>
            <label className={x.field}>
              <span>العنوان</span>
              <input className={x.input} value={art.title ?? ''} maxLength={60} onChange={(e) => onEdit(art.id, { title: e.target.value })} />
            </label>
            <label className={x.field}>
              <span>سطر ثانٍ</span>
              <input className={x.input} value={art.sub ?? ''} maxLength={60} onChange={(e) => onEdit(art.id, { sub: e.target.value })} />
            </label>
            <fieldset className={x.group}>
              <legend>موضع النص</legend>
              <div className={x.seg}>
                {positions.map((p) => (
                  <button key={p.id} type="button" aria-pressed={(art.pos ?? 'bottom') === p.id} onClick={() => onEdit(art.id, { pos: p.id })}>
                    {p.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className={x.group}>
              <legend>لون النص</legend>
              <div className={x.seg}>
                {inks.map((i) => (
                  <button key={i.id} type="button" aria-pressed={(art.ink ?? 'light') === i.id} onClick={() => onEdit(art.id, { ink: i.id })}>
                    {i.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        </div>
      </div>
      <section className={x.section}>
        <h2>نسخ أخرى</h2>
        {mine ? (
          <Sheetrow ratio={art.ratio}>
            {mine.previews.map((a) => (
              <Assembling key={a.id} art={a} progress={mine.progress} />
            ))}
          </Sheetrow>
        ) : family.length ? (
          <Strip arts={family} href={href} go={go} onFav={onFav} />
        ) : (
          <Empty title="لا توجد نسخ أخرى" hint="النسخ تحتفظ بالوصف والنص وتغيّر التكوين." />
        )}
      </section>
    </>
  );
}

/* ───────── app ───────── */
export default function Takhayyul() {
  const { page, param, go, href } = useRoute('takhayyul', pages, pages[0]);
  const [arts, setArts] = usePersisted<Art[]>('takhayyul:designs2', seedArt);
  const [draft, setDraft] = usePersisted<Draft>('takhayyul:composer', { prompt: '', style: 'dunes', ratio: 'square', count: 4, title: '', sub: '' });
  const [removed, setRemoved] = useState<Art[]>([]);
  const [lastBatch, setLastBatch] = useState<string[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [toast, showToast] = useToast();
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const current = page === 'art' ? arts.find((a) => a.id === param) : undefined;
  /* "credits" is an old address that now opens the composer. */
  const view = page === 'credits' ? 'studio' : page;
  const titles: Record<typeof view, string> = { studio: 'صورة جديدة', gallery: 'تصاميمي', art: current ? current.prompt : 'تصميم غير موجود' };
  useTitle(`${titles[view]} | تخيّل`);
  useEffect(() => {
    if (!removed.length) return;
    const t = setTimeout(() => setRemoved([]), 8000);
    return () => clearTimeout(t);
  }, [removed]);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  useStartBlank(() => {
    stop();
    setJob(null);
    setArts((list) => list.filter((a) => !seededIds.has(a.id)));
    setRemoved([]);
    setLastBatch([]);
  });

  const run = (start: Omit<Job, 'progress'>, done: () => void) => {
    if (timer.current) return;
    let progress = 0;
    setJob({ ...start, progress });
    timer.current = setInterval(() => {
      progress = Math.min(100, progress + 14);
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
    showToast('أُلغي الرسم');
  };

  const makeBatch = (base: Pick<Art, 'prompt' | 'style' | 'ratio' | 'title' | 'sub' | 'pos' | 'ink'>, count: number, parent?: string): Art[] => {
    const start = arts.filter((a) => a.prompt === base.prompt && a.style === base.style).reduce((max, a) => Math.max(max, a.variant), 0);
    const { prompt, style, ratio, title, sub, pos, ink } = base;
    return range(count).map((i) => ({ prompt, style, ratio, title, sub, pos, ink, id: `art-${uid()}`, variant: start + i + 1, date: todayIso(), fav: false, parent }));
  };

  const generate = () => {
    const batch = makeBatch({ prompt: draft.prompt.trim(), style: draft.style, ratio: draft.ratio, title: draft.title.trim(), sub: draft.sub.trim() }, draft.count);
    run({ kind: 'generate', previews: batch }, () => {
      setArts((list) => [...batch, ...list]);
      setLastBatch(batch.map((a) => a.id));
      showToast(`حُفظ ${designs(batch.length)} في تصاميمي`);
    });
  };
  const vary = (art: Art) => {
    const batch = makeBatch(art, VARIATION_COUNT, art.parent ?? art.id);
    run({ kind: 'variations', previews: batch, target: art.id }, () => {
      setArts((list) => [...batch, ...list]);
      showToast('أضيفت النسخ');
    });
  };
  const edit = (id: string, patch: Partial<Art>) => setArts((list) => list.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const fav = (id: string) => setArts((list) => list.map((a) => (a.id === id ? { ...a, fav: !a.fav } : a)));
  const reuse = (art: Art) => {
    setDraft({ ...draft, prompt: art.prompt, style: art.style, ratio: art.ratio, title: art.title ?? '', sub: art.sub ?? '' });
    go('studio');
  };
  const remove = (art: Art) => {
    if (job?.target === art.id) {
      stop();
      setJob(null);
    }
    setArts((list) => list.filter((a) => a.id !== art.id));
    setRemoved((list) => [...list, art]);
    go('gallery');
  };
  const undo = () => {
    setArts((list) => [...removed, ...list].sort((a, b) => b.date.localeCompare(a.date)));
    setRemoved([]);
  };

  const results = lastBatch.map((id) => arts.find((a) => a.id === id)).filter((a): a is Art => !!a);
  const family = current ? arts.filter((a) => a.id !== current.id && (a.id === (current.parent ?? current.id) || a.parent === (current.parent ?? current.id))) : [];

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('studio')} go={() => go('studio')} className={x.brand}>
          تخيّل
        </Link>
        <nav aria-label="أقسام التطبيق" className={x.nav}>
          {navItems.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={view === n.id || (view === 'art' && n.id === 'gallery')} className={x.navLink}>
              <Icon name={n.icon} size={18} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
      </header>

      {job && !(view === 'studio' && job.kind === 'generate') && !(view === 'art' && job.target === current?.id) && (
        <div className={x.banner} role="status">
          <span>
            جارٍ الرسم <span className={x.num}>{Math.round(job.progress)}%</span>
          </span>
          <button type="button" className={x.btn} onClick={cancel}>
            ألغِ الرسم
          </button>
        </div>
      )}

      <main className={x.main}>
        {view === 'studio' && (
          <Studio draft={draft} setDraft={setDraft} job={job} results={results} recent={arts.slice(0, 5)} onGenerate={generate} onCancel={cancel} onFav={fav} href={href} go={go} />
        )}
        {view === 'gallery' && <Gallery arts={arts} onFav={fav} href={href} go={go} />}
        {view === 'art' &&
          (current ? (
            <Detail key={current.id} art={current} family={family} job={job} onEdit={edit} onError={(text) => showToast(text, 'err')} onVary={vary} onCancel={cancel} onFav={fav} onReuse={reuse} onDelete={remove} href={href} go={go} />
          ) : (
            <>
              <h1 className={x.srOnly}>تصميم غير موجود</h1>
              <Empty
                title="هذا التصميم غير موجود"
                hint="ربما حُذف."
                action={
                  <Link to={href('gallery')} go={() => go('gallery')} className={x.primary}>
                    ارجع إلى تصاميمي
                  </Link>
                }
              />
            </>
          ))}
      </main>
      <footer className={x.foot}>الصور ترسمها أشكال مبرمجة داخل متصفحك.</footer>
      {removed.length > 0 && (
        <div className={x.undo} role="status">
          <span>حُذف {designs(removed.length)}</span>
          <button type="button" onClick={undo}>
            تراجع
          </button>
        </div>
      )}
      <div className={x.toasts}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}
