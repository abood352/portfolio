import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import x from './huruf.module.css';
import { PhoneStage, TabBar, arCount, gDate, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['letters', 'letter', 'match', 'stickers', 'parent'] as const;
type Page = (typeof PAGES)[number];

/* ───────── letters ───────── */
interface Letter {
  id: string;
  ch: string;
  name: string;
  word: string;
  line: string;
  /** false when the letter never joins the one after it */
  joins: boolean;
  shape: number;
  tint: string;
}

const LETTERS: Letter[] = [
  { id: 'alef', ch: 'أ', name: 'ألف', word: 'أرنب', line: 'الأرنب يقفز في الحديقة', joins: false, shape: 0, tint: '#ff7043' },
  { id: 'ba', ch: 'ب', name: 'باء', word: 'بطة', line: 'البطة تسبح في البركة', joins: true, shape: 1, tint: '#4fc3f7' },
  { id: 'ta', ch: 'ت', name: 'تاء', word: 'تفاحة', line: 'أكلت ليان تفاحة حمراء', joins: true, shape: 2, tint: '#ffd54f' },
  { id: 'jeem', ch: 'ج', name: 'جيم', word: 'جمل', line: 'الجمل يمشي على الرمل', joins: true, shape: 3, tint: '#8fd67a' },
  { id: 'seen', ch: 'س', name: 'سين', word: 'سمكة', line: 'السمكة تعيش في الماء', joins: true, shape: 1, tint: '#ff7043' },
  { id: 'sheen', ch: 'ش', name: 'شين', word: 'شمس', line: 'الشمس تضيء الصباح', joins: true, shape: 0, tint: '#4fc3f7' },
  { id: 'fa', ch: 'ف', name: 'فاء', word: 'فراشة', line: 'الفراشة تطير بين الزهور', joins: true, shape: 3, tint: '#ffd54f' },
  { id: 'qaf', ch: 'ق', name: 'قاف', word: 'قمر', line: 'القمر يظهر في الليل', joins: true, shape: 2, tint: '#8fd67a' },
  { id: 'kaf', ch: 'ك', name: 'كاف', word: 'كرة', line: 'لعب سعود بالكرة', joins: true, shape: 0, tint: '#4fc3f7' },
  { id: 'meem', ch: 'م', name: 'ميم', word: 'موزة', line: 'الموزة صفراء وحلوة', joins: true, shape: 2, tint: '#ff7043' },
  { id: 'noon', ch: 'ن', name: 'نون', word: 'نجمة', line: 'النجمة تلمع في السماء', joins: true, shape: 3, tint: '#8fd67a' },
  { id: 'waw', ch: 'و', name: 'واو', word: 'وردة', line: 'الوردة رائحتها طيبة', joins: false, shape: 1, tint: '#ffd54f' },
];

const byId = new Map(LETTERS.map((l) => [l.id, l]));

const formsOf = (l: Letter) => {
  const plain = l.ch;
  return [
    { label: 'وحده', text: plain },
    { label: 'أول الكلمة', text: l.joins ? `${plain}ـ` : plain },
    { label: 'وسطها', text: l.joins ? `ـ${plain}ـ` : `ـ${plain}` },
    { label: 'آخرها', text: `ـ${plain}` },
  ];
};

/* ───────── big shapes: circle, pebble, flower, house ───────── */
const SHAPES = [
  'M50 3a47 47 0 1 1 0 94a47 47 0 1 1 0-94Z',
  'M55 4C82 6 98 27 96 53C94 82 74 97 47 96C20 95 3 79 4 52C5 24 27 2 55 4Z',
  'M50 4C62 4 68 12 71 19C82 16 96 24 93 39C100 44 100 58 92 64C96 78 85 91 70 85C65 98 39 99 32 86C18 92 4 80 9 66C0 59 0 43 9 38C4 24 17 12 30 18C33 9 40 4 50 4Z',
  'M50 4C58 4 90 28 94 38C97 46 94 80 89 88C82 97 18 97 11 88C6 80 3 46 6 38C10 28 42 4 50 4Z',
];

function Blob({ shape, tint, children, label }: { shape: number; tint: string; children: ReactNode; label?: string }) {
  return (
    <span className={x.blob} role={label ? 'img' : undefined} aria-label={label}>
      <svg viewBox="0 0 100 106" aria-hidden="true">
        <path d={SHAPES[shape]} transform="translate(0 6)" fill={tint} />
        <path d={SHAPES[shape]} transform="translate(0 6)" fill="#12324a" opacity="0.28" />
        <path d={SHAPES[shape]} fill={tint} />
        <ellipse cx="30" cy="26" rx="11" ry="6" transform="rotate(-35 30 26)" fill="#fff" opacity="0.45" />
      </svg>
      <span className={x.blobIn}>{children}</span>
    </span>
  );
}

/* ───────── pictures ───────── */
const INK = '#12324a';
const eye = (cx: number, cy: number) => <circle cx={cx} cy={cy} r="3.2" fill={INK} />;

const ART: Record<string, ReactNode> = {
  alef: (
    <>
      <g fill="#fff" stroke="#7b95a8" strokeWidth="2.5">
        <ellipse cx="38" cy="28" rx="9" ry="24" transform="rotate(-12 38 28)" />
        <ellipse cx="62" cy="28" rx="9" ry="24" transform="rotate(12 62 28)" />
      </g>
      <ellipse cx="38" cy="28" rx="4" ry="16" fill="#ffb3b8" transform="rotate(-12 38 28)" />
      <ellipse cx="62" cy="28" rx="4" ry="16" fill="#ffb3b8" transform="rotate(12 62 28)" />
      <circle cx="50" cy="65" r="28" fill="#fff" stroke="#7b95a8" strokeWidth="2.5" />
      {eye(40, 60)}
      {eye(60, 60)}
      <path d="M46 71h8l-4 5Z" fill="#ff7b86" />
      <path d="M50 76q-5 8-11 3M50 76q5 8 11 3" stroke={INK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </>
  ),
  ba: (
    <>
      <ellipse cx="46" cy="66" rx="34" ry="22" fill="#ffd43b" />
      <circle cx="66" cy="38" r="19" fill="#ffd43b" />
      <path d="M82 38q18 1 12 9q-8 5-15 0Z" fill="#ff8a3d" />
      <path d="M32 62q14 18 32 2" stroke="#e9a800" strokeWidth="4" fill="none" strokeLinecap="round" />
      {eye(70, 33)}
      <path d="M6 88q11-8 22 0t22 0t22 0t22 0" stroke="#1788c4" strokeWidth="5" fill="none" strokeLinecap="round" />
    </>
  ),
  ta: (
    <>
      <path d="M50 32C28 18 10 36 14 58C18 80 34 96 50 86C66 96 82 80 86 58C90 36 72 18 50 32Z" fill="#ef4b3c" />
      <path d="M50 32q-2-14 6-22" stroke="#7a4a21" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M55 20q14-14 26-4q-12 12-26 4Z" fill="#4caf50" />
      <ellipse cx="30" cy="48" rx="6" ry="11" fill="#fff" opacity="0.45" transform="rotate(30 30 48)" />
    </>
  ),
  jeem: (
    <>
      <path d="M18 62C20 46 28 46 34 46C40 22 58 22 62 46C68 48 72 44 72 30C72 20 78 16 86 18L96 26L84 30C82 40 84 62 70 68C56 72 30 72 18 62Z" fill="#c98a45" />
      <path d="M26 64v24M40 68v20M58 68v20M68 66v22" stroke="#a86d2e" strokeWidth="7" strokeLinecap="round" />
      <path d="M18 58q-10 4-10 16" stroke="#a86d2e" strokeWidth="4" fill="none" strokeLinecap="round" />
      {eye(83, 22)}
    </>
  ),
  seen: (
    <>
      <path d="M18 50L4 30q-2 20 4 20q-6 2-4 22Z" fill="#ff8a3d" />
      <ellipse cx="52" cy="50" rx="40" ry="27" fill="#ff8a3d" />
      <path d="M40 25q14-16 28 3M42 75q10 14 22 2" fill="#ffb15e" />
      <path d="M52 30q14 20 0 40M36 34q12 16 0 32" stroke="#e0661c" strokeWidth="3" fill="none" />
      <circle cx="74" cy="43" r="7" fill="#fff" />
      {eye(75, 43)}
      <path d="M80 60q6 0 9-5" stroke={INK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </>
  ),
  sheen: (
    <>
      <path d="M50 4v12M50 84v12M4 50h12M84 50h12M17 17l9 9M74 74l9 9M83 17l-9 9M26 74l-9 9" stroke="#ff9d1c" strokeWidth="7" strokeLinecap="round" />
      <circle cx="50" cy="50" r="27" fill="#ffd43b" />
      {eye(41, 46)}
      {eye(59, 46)}
      <path d="M40 58q10 10 20 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  ),
  fa: (
    <>
      <path d="M48 50C30 6 2 14 12 38C16 50 34 52 48 52Z" fill="#8b6be8" />
      <path d="M52 50C70 6 98 14 88 38C84 50 66 52 52 52Z" fill="#8b6be8" />
      <path d="M48 54C24 52 10 68 24 82C36 92 46 72 48 54Z" fill="#ff6fa5" />
      <path d="M52 54C76 52 90 68 76 82C64 92 54 72 52 54Z" fill="#ff6fa5" />
      <circle cx="26" cy="31" r="6" fill="#ffd43b" />
      <circle cx="74" cy="31" r="6" fill="#ffd43b" />
      <rect x="45" y="30" width="10" height="52" rx="5" fill={INK} />
      <path d="M48 32Q42 16 34 14M52 32q6-16 14-18" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  ),
  qaf: (
    <>
      <path d="M64 8C36 6 12 26 12 52C12 78 34 94 58 92C72 91 84 83 90 72C66 80 40 66 40 42C40 26 50 13 64 8Z" fill="#ffd43b" />
      <circle cx="28" cy="46" r="5" fill="#eab308" />
      <circle cx="38" cy="72" r="7" fill="#eab308" />
      <path d="M74 22l4 9l9 4l-9 4l-4 9l-4-9l-9-4l9-4Z" fill="#8b6be8" />
    </>
  ),
  kaf: (
    <>
      <circle cx="50" cy="52" r="40" fill="#fff" />
      <path d="M50 12Q22 52 50 92Q34 52 50 12Z" fill="#ef4b3c" />
      <path d="M50 12Q78 52 50 92Q66 52 50 12Z" fill="#1788c4" />
      <path d="M11 44Q50 62 89 44" stroke="#ff8a3d" strokeWidth="6" fill="none" />
      <circle cx="50" cy="52" r="40" stroke={INK} strokeWidth="3" fill="none" />
    </>
  ),
  meem: (
    <>
      <path d="M76 12C86 50 58 80 12 70C14 90 46 96 68 82C92 66 96 34 86 12Z" fill="#ffd43b" />
      <path d="M76 12h10l-1-8h-8Z" fill="#6b8e23" />
      <path d="M22 76C54 86 80 62 82 30" stroke="#e0a800" strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  ),
  noon: (
    <>
      <path d="M50 6l13 28l31 4l-23 21l6 31L50 75L23 90l6-31L6 38l31-4Z" fill="#ffc21c" stroke="#ffc21c" strokeWidth="6" strokeLinejoin="round" />
      {eye(41, 50)}
      {eye(59, 50)}
      <path d="M42 62q8 8 16 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  ),
  waw: (
    <>
      <path d="M50 54v42" stroke="#3d9b47" strokeWidth="6" strokeLinecap="round" />
      <path d="M50 78q-24 2-28-16q22-4 28 16ZM50 86q22 0 28-16q-22-4-28 16Z" fill="#4caf50" />
      <circle cx="50" cy="36" r="28" fill="#ef4b6c" />
      <path d="M50 36c0-8 12-6 10 3c-2 11-22 11-22-3c0-15 26-20 33-3M32 20q18-12 34 2" stroke="#b91c4a" strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  ),
};

function Picture({ id, label }: { id: string; label?: string }) {
  return (
    <svg className={x.pic} viewBox="0 0 100 100" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>{ART[id]}</svg>
  );
}

const STAR = 'M12 2l3 6.5l7 .8l-5.2 4.8l1.5 7L12 17.5L5.700 21l1.500-7L2 9.3l7-.8Z';

function Stars({ n, big }: { n: number; big?: boolean }) {
  return (
    <span className={`${x.stars} ${big ? x.starsBig : ''}`} role="img" aria-label={`${n} من 3 نجوم`}>
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={i < n ? x.starOn : x.starOff} style={{ animationDelay: `${i * 140}ms` }}><path d={STAR} strokeWidth="2" strokeLinejoin="round" /></svg>
      ))}
    </span>
  );
}

/* ───────── progress ───────── */
interface Entry {
  id: string;
  date: string;
  kind: 'trace' | 'match';
  letter?: string;
  stars: number;
}

function seedLog(): Entry[] {
  const day = (n: number) => addDays(todayIso(), -n);
  return [
    { id: 'e1', date: day(4), kind: 'trace', letter: 'alef', stars: 3 },
    { id: 'e2', date: day(3), kind: 'trace', letter: 'ba', stars: 2 },
    { id: 'e3', date: day(1), kind: 'match', stars: 2 },
    { id: 'e4', date: day(1), kind: 'trace', letter: 'ta', stars: 1 },
  ];
}

const bestOf = (log: Entry[], letter: string) => log.reduce((a, e) => (e.kind === 'trace' && e.letter === letter ? Math.max(a, e.stars) : a), 0);

/** best tracing stars per letter, plus every finished matching round */
const totalStars = (log: Entry[]) => LETTERS.reduce((a, l) => a + bestOf(log, l.id), 0) + log.reduce((a, e) => a + (e.kind === 'match' ? e.stars : 0), 0);

/* ───────── stickers ───────── */
interface Sticker {
  id: string;
  name: string;
  need: number;
  art: string;
}
const STICKERS: Sticker[] = [
  { id: 'sun', name: 'شمس ضاحكة', need: 3, art: 'sheen' },
  { id: 'duck', name: 'بطة صفراء', need: 6, art: 'ba' },
  { id: 'rabbit', name: 'أرنب أبيض', need: 10, art: 'alef' },
  { id: 'butterfly', name: 'فراشة ملونة', need: 14, art: 'fa' },
  { id: 'fish', name: 'سمكة برتقالية', need: 19, art: 'seen' },
  { id: 'rose', name: 'وردة', need: 24, art: 'waw' },
  { id: 'moon', name: 'هلال نعسان', need: 30, art: 'qaf' },
  { id: 'camel', name: 'جمل صغير', need: 36, art: 'jeem' },
  { id: 'star', name: 'نجمة البطل', need: 45, art: 'noon' },
];

/* ───────── seeded shuffle ───────── */
function shuffle<T>(list: T[], seed: number): T[] {
  const out = [...list];
  let n = seed * 9301 + 49297;
  for (let i = out.length - 1; i > 0; i--) {
    n = (n * 9301 + 49297) % 233280;
    const j = Math.floor((n / 233280) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ───────── tracing board ───────── */
const SIZE = 320;
const BRUSH = 26;
interface Pt {
  x: number;
  y: number;
}

function drawGlyph(ctx: CanvasRenderingContext2D, ch: string, outline: boolean) {
  ctx.font = "800 230px 'Baloo Bhaijaan 2', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(ch);
  const y = SIZE / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.fillText(ch, SIZE / 2, y);
  if (outline) ctx.strokeText(ch, SIZE / 2, y);
}

function TraceBoard({ letter, onDone }: { letter: Letter; onDone: (stars: number) => void }) {
  const guide = useRef<HTMLCanvasElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const targets = useRef<{ p: Pt; hit: boolean }[]>([]);
  const last = useRef<Pt | null>(null);
  const stats = useRef({ inside: 0, total: 0 });
  const mask = useRef<Uint8ClampedArray | null>(null);
  const [cover, setCover] = useState(0);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const paint = () => {
      const g = guide.current?.getContext('2d');
      const off = document.createElement('canvas');
      off.width = off.height = SIZE;
      const o = off.getContext('2d', { willReadFrequently: true });
      if (!alive || !g || !o) return;
      g.clearRect(0, 0, SIZE, SIZE);
      g.fillStyle = '#d4eefb';
      g.strokeStyle = '#1788c4';
      g.lineWidth = 2.5;
      g.setLineDash([7, 7]);
      drawGlyph(g, letter.ch, true);
      drawGlyph(o, letter.ch, false);
      const data = o.getImageData(0, 0, SIZE, SIZE).data;
      mask.current = data;
      const points: { p: Pt; hit: boolean }[] = [];
      for (let py = 4; py < SIZE; py += 9) {
        for (let px = 4; px < SIZE; px += 9) {
          if (data[(py * SIZE + px) * 4 + 3] > 128) points.push({ p: { x: px, y: py }, hit: false });
        }
      }
      targets.current = points;
      setReady(true);
    };
    document.fonts.load("800 230px 'Baloo Bhaijaan 2'", letter.ch).then(paint, paint);
    return () => {
      alive = false;
    };
  }, [letter.ch]);

  const point = (e: ReactPointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE };
  };

  const stroke = (from: Pt, to: Pt) => {
    const c = ink.current?.getContext('2d');
    if (!c) return;
    c.strokeStyle = '#ff7043';
    c.lineWidth = BRUSH;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(from.x, from.y);
    c.lineTo(to.x + 0.1, to.y);
    c.stroke();
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 6));
    for (let i = 0; i <= steps; i++) {
      const px = from.x + ((to.x - from.x) * i) / steps;
      const py = from.y + ((to.y - from.y) * i) / steps;
      stats.current.total++;
      const ix = Math.round(px);
      const iy = Math.round(py);
      if (mask.current && ix >= 0 && iy >= 0 && ix < SIZE && iy < SIZE && mask.current[(iy * SIZE + ix) * 4 + 3] > 40) stats.current.inside++;
      for (const t of targets.current) {
        if (!t.hit && Math.hypot(t.p.x - px, t.p.y - py) <= BRUSH * 0.75) t.hit = true;
      }
    }
  };

  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!ready) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    last.current = p;
    stroke(p, p);
    setTouched(true);
    setError(false);
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const p = point(e);
    stroke(last.current, p);
    last.current = p;
  };
  const up = () => {
    if (!last.current) return;
    last.current = null;
    const all = targets.current.length;
    setCover(all ? Math.round((targets.current.filter((t) => t.hit).length / all) * 100) : 0);
  };

  const clear = () => {
    ink.current?.getContext('2d')?.clearRect(0, 0, SIZE, SIZE);
    targets.current.forEach((t) => (t.hit = false));
    stats.current = { inside: 0, total: 0 };
    last.current = null;
    setCover(0);
    setTouched(false);
    setError(false);
  };

  const finish = () => {
    if (!touched) {
      setError(true);
      return;
    }
    const neat = stats.current.total > 0 && stats.current.inside / stats.current.total > 0.55;
    onDone(cover >= 70 && neat ? 3 : cover >= 35 ? 2 : 1);
  };

  return (
    <div className={x.trace}>
      <div className={x.board} aria-busy={!ready}>
        <canvas ref={guide} width={SIZE} height={SIZE} aria-hidden="true" />
        <canvas
          ref={ink}
          width={SIZE}
          height={SIZE}
          className={x.ink}
          role="img"
          aria-label={`لوحة رسم حرف ${letter.name}. ارسم بإصبعك فوق الحرف، أو استخدم زر القول بصوت عال أسفل اللوحة`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
        {!ready && <span className={`${x.boardWait} ${s.skeleton}`}>نجهّز اللوحة</span>}
      </div>
      <div className={x.meter}>
        <span>لوّنت من الحرف</span>
        <div className={x.track} role="progressbar" aria-label="نسبة تغطية الحرف" aria-valuemin={0} aria-valuemax={100} aria-valuenow={cover}>
          <i style={{ transform: `scaleX(${cover / 100})` }} />
        </div>
        <b className={s.num}>{cover}%</b>
      </div>
      {error && (
        <p className={x.error} role="alert">ارسم بإصبعك فوق الحرف أولاً، ثم اضغط «انتهيت».</p>
      )}
      <div className={x.actions}>
        <button type="button" className={`${x.chunk} ${x.coral}`} onClick={finish}><Icon name="check" /> انتهيت</button>
        <button type="button" className={`${x.chunk} ${x.white}`} onClick={clear} disabled={!touched}><Icon name="refresh" /> امسح</button>
      </div>
      <button type="button" className={x.alt} onClick={() => onDone(1)}>لا أستطيع الرسم الآن: قلت اسم الحرف بصوت عال</button>
    </div>
  );
}

/* ───────── shared page props ───────── */
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}
type Add = (e: Omit<Entry, 'id' | 'date'>) => void;

/** Star total with Arabic agreement; 1 and 2 are words without a digit. */
function StarCount({ n, num: Num = 'span' }: { n: number; num?: 'span' | 'b' }) {
  const text = arCount(n, 'نجمة واحدة', 'نجمتان', 'نجوم', 'نجمة');
  if (n === 1 || n === 2) return <span>{text}</span>;
  return <><Num className={s.num}>{n}</Num> <span>{text.slice(String(n).length + 1)}</span></>;
}

function Score({ total, nav }: { total: number; nav: Nav }) {
  return (
    <Link to={nav.href('stickers')} go={() => nav.go('stickers')} className={x.score}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
      <StarCount n={total} num="b" />
    </Link>
  );
}

/* ───────── home ───────── */
function Letters({ log, child, nav }: { log: Entry[]; child: string; nav: Nav }) {
  const next = LETTERS.find((l) => bestOf(log, l.id) === 0) ?? LETTERS.find((l) => bestOf(log, l.id) < 3);
  const done = LETTERS.filter((l) => bestOf(log, l.id) > 0).length;
  return (
    <div className={x.page}>
      <header className={x.head}>
        <div><h1>أهلاً {child}</h1><p>عرفت <span className={s.num}>{done}</span> من <span className={s.num}>{LETTERS.length}</span> حرفاً</p></div>
        <Score total={totalStars(log)} nav={nav} />
      </header>

      {next ? (
        <Link to={nav.href('letter', next.id)} go={() => nav.go('letter', next.id)} className={x.today}>
          <Blob shape={next.shape} tint="#fff"><span className={x.todayCh}>{next.ch}</span></Blob>
          <span className={x.todayText}><b>هيا نرسم حرف ال{next.name}</b><span>{next.word}</span></span>
          <Picture id={next.id} />
        </Link>
      ) : (
        <p className={x.cheer}>أتقنت كل الحروف بثلاث نجوم. جرّب لعبة المطابقة.</p>
      )}

      <h2 className={x.h2}>كل الحروف</h2>
      <ul className={x.grid}>
        {LETTERS.map((l) => (
          <li key={l.id}>
            <Link to={nav.href('letter', l.id)} go={() => nav.go('letter', l.id)} className={x.tile}>
              <Blob shape={l.shape} tint={l.tint}><span className={x.tileCh}>{l.ch}</span></Blob>
              <span className={x.tileName}>{l.name}</span>
              <Stars n={bestOf(log, l.id)} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ───────── one letter: card then tracing ───────── */
function LetterPage({ letter, log, add, nav }: { letter: Letter; log: Entry[]; add: Add; nav: Nav }) {
  const [mode, setMode] = useState<'card' | 'trace'>('card');
  const [result, setResult] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const index = LETTERS.indexOf(letter);
  const next = LETTERS[(index + 1) % LETTERS.length];

  const done = (stars: number) => {
    setResult(stars);
    add({ kind: 'trace', letter: letter.id, stars });
  };
  const again = () => {
    setResult(null);
    setRound((r) => r + 1);
  };

  return (
    <div className={x.page}>
      <header className={x.head}>
        <Link to={nav.href('letters')} go={() => nav.go('letters')} className={x.back}><Icon name="arrowR" /> <span>الحروف</span></Link>
        <h1>حرف ال{letter.name}</h1>
        <Stars n={bestOf(log, letter.id)} />
      </header>

      <div className={x.modes} role="group" aria-label="طريقة التعلم">
        <button type="button" aria-pressed={mode === 'card'} onClick={() => setMode('card')}>أتعرّف</button>
        <button
          type="button"
          aria-pressed={mode === 'trace'}
          onClick={() => {
            setMode('trace');
            setResult(null);
          }}
        >
          أرسم
        </button>
      </div>

      {mode === 'card' && (
        <>
          <div className={x.hero}><Blob shape={letter.shape} tint={letter.tint} label={`حرف ${letter.name}`}><span className={x.heroCh}>{letter.ch}</span></Blob></div>
          <div className={x.wordCard}><Picture id={letter.id} label={`رسمة ${letter.word}`} /><div><strong>{letter.word}</strong><p>{letter.line}</p></div></div>
          <h2 className={x.h2}>شكله في الكلمة</h2>
          <dl className={x.forms}>{formsOf(letter).map((f) => (<div key={f.label}><dt>{f.label}</dt><dd>{f.text}</dd></div>))}</dl>
          <button type="button" className={`${x.chunk} ${x.coral} ${x.wide}`} onClick={() => setMode('trace')}><Icon name="edit" /> أرسم الحرف</button>
        </>
      )}

      {mode === 'trace' && result === null && <TraceBoard key={`${letter.id}-${round}`} letter={letter} onDone={done} />}

      {mode === 'trace' && result !== null && (
        <div className={x.result} role="status">
          <Stars n={result} big />
          <strong>{result === 3 ? 'رسمة رائعة' : result === 2 ? 'أحسنت' : 'بداية جميلة'}</strong>
          <p>{result === 3 ? `أتقنت حرف ال${letter.name}.` : 'لوّن الحرف كله لتجمع ثلاث نجوم.'}</p>
          <Picture id={letter.id} />
          <Link to={nav.href('letter', next.id)} go={() => nav.go('letter', next.id)} className={`${x.chunk} ${x.coral} ${x.wide}`}>الحرف التالي: {next.name} <Icon name="arrowL" /></Link>
          <button type="button" className={`${x.chunk} ${x.white} ${x.wide}`} onClick={again}><Icon name="refresh" /> أرسمه مرة أخرى</button>
        </div>
      )}
    </div>
  );
}

/* ───────── matching game ───────── */
function Match({ log, add, nav }: { log: Entry[]; add: Add; nav: Nav }) {
  const [round, setRound] = useState(() => log.filter((e) => e.kind === 'match').length + 1);
  const [pick, setPick] = useState<string | null>(null);
  const [solved, setSolved] = useState<string[]>([]);
  const [misses, setMisses] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [say, setSay] = useState('اختر حرفاً ثم اختر رسمته');

  const set = shuffle(LETTERS, round).slice(0, 4);
  const pictures = shuffle(set, round + 57);
  const won = solved.length === set.length;
  const stars = misses === 0 ? 3 : misses <= 2 ? 2 : 1;

  const choosePicture = (l: Letter) => {
    if (!pick) {
      setSay('اختر حرفاً أولاً');
      return;
    }
    if (pick === l.id) {
      const nextSolved = [...solved, l.id];
      setSolved(nextSolved);
      setPick(null);
      setWrong(null);
      setSay(`صحيح. ${l.word} تبدأ بحرف ال${l.name}`);
      if (nextSolved.length === set.length) add({ kind: 'match', stars });
    } else {
      setMisses((m) => m + 1);
      setWrong(l.id);
      setSay(`هذه رسمة ${l.word}. جرّب رسمة أخرى`);
    }
  };

  const restart = () => {
    setRound((r) => r + 1);
    setSolved([]);
    setPick(null);
    setWrong(null);
    setMisses(0);
    setSay('اختر حرفاً ثم اختر رسمته');
  };

  return (
    <div className={x.page}>
      <header className={x.head}><div><h1>لعبة المطابقة</h1><p>الجولة <span className={s.num}>{round}</span></p></div><Score total={totalStars(log)} nav={nav} /></header>
      <p className={x.say} role="status">{say}</p>
      {won ? (
        <div className={x.result}>
          <Stars n={stars} big />
          <strong>طابقت كل الحروف</strong>
          <p>{misses === 0 ? 'دون أي خطأ.' : <>حاولت من جديد <span className={s.num}>{misses}</span> مرة حتى وصلت.</>}</p>
          <button type="button" className={`${x.chunk} ${x.coral} ${x.wide}`} onClick={restart}><Icon name="play" /> جولة جديدة</button>
        </div>
      ) : (
        <div className={x.match}>
          <ul aria-label="الحروف">
            {set.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  className={`${x.card} ${solved.includes(l.id) ? x.solved : ''}`}
                  aria-pressed={pick === l.id}
                  aria-label={`حرف ${l.name}${solved.includes(l.id) ? '، تمت مطابقته' : ''}`}
                  disabled={solved.includes(l.id)}
                  onClick={() => {
                    setPick(l.id);
                    setWrong(null);
                    setSay(`أين الرسمة التي تبدأ بحرف ال${l.name}؟`);
                  }}
                >
                  <Blob shape={l.shape} tint={l.tint}><span className={x.tileCh}>{l.ch}</span></Blob>
                  {solved.includes(l.id) && <Icon name="check" className={x.tick} />}
                </button>
              </li>
            ))}
          </ul>
          <ul aria-label="الرسومات">
            {pictures.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  className={`${x.card} ${solved.includes(l.id) ? x.solved : ''} ${wrong === l.id ? x.wrong : ''}`}
                  aria-label={`رسمة ${l.word}${solved.includes(l.id) ? '، تمت مطابقتها' : ''}`}
                  disabled={solved.includes(l.id)}
                  onClick={() => choosePicture(l)}
                >
                  <Picture id={l.id} />
                  <span>{l.word}</span>
                  {solved.includes(l.id) && <Icon name="check" className={x.tick} />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ───────── stickers ───────── */
const SPOTS = 6;

function Stickers({ total, scene, setScene, nav }: { total: number; scene: string[]; setScene: (v: string[]) => void; nav: Nav }) {
  const open = STICKERS.filter((st) => total >= st.need);
  const upcoming = STICKERS.find((st) => total < st.need);
  const placed = scene.filter((id) => open.some((st) => st.id === id));
  const toggle = (id: string) => setScene(placed.includes(id) ? placed.filter((p) => p !== id) : [...placed, id].slice(-SPOTS));

  return (
    <div className={x.page}>
      <header className={x.head}><div><h1>ملصقاتي</h1><p>جمعت <StarCount n={total} /></p></div></header>

      <div className={x.scene} role="group" aria-label="لوحتي">
        {placed.length === 0 && <p>لوحتك فارغة. المس ملصقاً مفتوحاً لتلصقه هنا.</p>}
        {placed.map((id) => {
          const st = STICKERS.find((v) => v.id === id);
          return st ? (
            <button key={id} type="button" className={x.stuck} onClick={() => toggle(id)} aria-label={`انزع ملصق ${st.name} من اللوحة`}><Picture id={st.art} /></button>
          ) : null;
        })}
      </div>

      {upcoming && (
        <p className={x.nextSticker}>بقي <span className={s.num}>{upcoming.need - total}</span> من النجوم لتفتح «{upcoming.name}»</p>
      )}
      {open.length === 0 && (
        <Link to={nav.href('letters')} go={() => nav.go('letters')} className={`${x.chunk} ${x.coral} ${x.wide}`}>ارسم حرفاً لتفتح أول ملصق</Link>
      )}

      <ul className={x.album}>
        {STICKERS.map((st) => {
          const locked = total < st.need;
          return (
            <li key={st.id}>
              <button type="button" disabled={locked} aria-pressed={placed.includes(st.id)} onClick={() => toggle(st.id)} className={x.sticker}>
                <span className={locked ? x.hidden : x.peel}><Picture id={st.art} /></span>
                <span>{st.name}</span>
                <small>{locked ? (<><Icon name="lock" size={14} /> عند <span className={s.num}>{st.need}</span></>) : placed.includes(st.id) ? ( 'على اللوحة' ) : ( 'ألصقه' )}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────── parents ───────── */
const gateOf = (n: number) => ({ a: 6 + ((n * 3) % 4), b: 7 + ((n * 5) % 3) });

function Gate({ onPass, nav }: { onPass: () => void; nav: Nav }) {
  const [tries, setTries] = useState(() => new Date().getDate());
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const { a, b } = gateOf(tries);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d+$/.test(value.trim())) {
      setError('اكتب الناتج بالأرقام.');
      return;
    }
    if (Number(value) !== a * b) {
      setError('الناتج غير صحيح. هذا سؤال جديد.');
      setTries((t) => t + 1);
      setValue('');
      return;
    }
    setError('');
    run(onPass, 450);
  };

  return (
    <div className={x.page}>
      <header className={x.head}><div><h1>ركن الوالدين</h1><p>هذا الركن للكبار. أجب لتدخل.</p></div></header>
      <form className={x.gate} onSubmit={submit} noValidate>
        <label htmlFor="huruf-gate">كم ناتج <bdi dir="ltr" className={s.num}>{a} × {b}</bdi> ؟</label>
        <input
          id="huruf-gate"
          className={s.input}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? 'huruf-gate-err' : undefined}
        />
        {error && (
          <p id="huruf-gate-err" className={x.error} role="alert">{error}</p>
        )}
        <button type="submit" className={`${x.chunk} ${x.coral} ${x.wide}`} disabled={pending || !value.trim()}><Icon name="lock" /> {pending ? 'نفتح الركن' : 'ادخل'}</button>
        <Link to={nav.href('letters')} go={() => nav.go('letters')} className={x.alt}>أنا طفل، أعدني إلى الحروف</Link>
      </form>
    </div>
  );
}

function Parent({ log, child, rename, askReset }: { log: Entry[]; child: string; rename: (n: string) => void; askReset: () => void }) {
  const [name, setName] = useState(child);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(todayIso(), i - 6);
    return { date, n: log.filter((e) => e.date === date).length };
  });
  const top = Math.max(3, ...week.map((d) => d.n));
  const needs = LETTERS.filter((l) => {
    const b = bestOf(log, l.id);
    return b > 0 && b < 3;
  });
  const recent = [...log].reverse().slice(0, 6);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (v.length < 2 || v.length > 14) {
      setError('الاسم من حرفين إلى 14 حرفاً.');
      return;
    }
    setError('');
    run(() => rename(v), 500);
  };

  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1>تقدّم {child}</h1>
          <p><span className={s.num}>{LETTERS.filter((l) => bestOf(log, l.id) === 3).length}</span> أتقنها،{' '}<span className={s.num}>{needs.length}</span> تحتاج تمريناً</p>
        </div>
      </header>

      <section className={x.panel}>
        <h2>نشاط آخر سبعة أيام</h2>
        <div className={x.week} role="img" aria-label={week.map((d) => `${gDate(d.date, { weekday: 'long' })}: ${d.n}`).join('، ')}>
          {week.map((d) => (
            <div key={d.date}><b className={s.num}>{d.n}</b><i style={{ height: `${(d.n / top) * 72 + 6}px` }} /><span>{gDate(d.date, { weekday: 'narrow' })}</span></div>
          ))}
        </div>
      </section>

      <section className={x.panel}>
        <h2>الحروف</h2>
        <ul className={x.rows}>
          {LETTERS.map((l) => (
            <li key={l.id}>
              <span className={x.dot} style={{ background: l.tint }}>{l.ch}</span>
              <span>{l.name}</span>
              {bestOf(log, l.id) ? <Stars n={bestOf(log, l.id)} /> : <small>لم يبدأ</small>}
            </li>
          ))}
        </ul>
      </section>

      <section className={x.panel}>
        <h2>آخر الأنشطة</h2>
        {recent.length === 0 ? (
          <p className={s.empty}>لا أنشطة بعد. تظهر هنا بعد أول رسمة أو جولة.</p>
        ) : (
          <ul className={x.rows}>
            {recent.map((e) => (
              <li key={e.id}><span>{e.kind === 'match' ? 'جولة مطابقة' : `رسم حرف ال${byId.get(e.letter ?? '')?.name ?? ''}`}</span><small>{gDate(e.date)}</small><Stars n={e.stars} /></li>
            ))}
          </ul>
        )}
      </section>

      <form className={x.panel} onSubmit={submit} noValidate>
        <label htmlFor="huruf-name">اسم الطفل</label>
        <input id="huruf-name" className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} />
        {error && (
          <p className={x.error} role="alert">{error}</p>
        )}
        <button type="submit" className={`${x.chunk} ${x.coral} ${x.wide}`} disabled={pending || name.trim() === child}>{pending ? 'نحفظ' : 'احفظ الاسم'}</button>
        <button type="button" className={`${x.chunk} ${x.white} ${x.wide}`} onClick={askReset} disabled={log.length === 0}><Icon name="trash" /> ابدأ التعلم من جديد</button>
      </form>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { letters: 'الحروف', letter: 'الحرف', match: 'المطابقة', stickers: 'الملصقات', parent: 'ركن الوالدين' };

export default function Huruf() {
  const { page, param, go, href } = useRoute<Page>('huruf', PAGES, PAGES[0]);
  const [log, setLog] = usePersisted<Entry[]>('huruf:log', seedLog);
  const [child, setChild] = usePersisted('huruf:child', 'ليان');
  const [scene, setScene] = usePersisted<string[]>('huruf:scene', ['sun']);
  const [unlocked, setUnlocked] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [toast, showToast] = useToast();
  const nav: Nav = { href, go };
  const letter = byId.get(param);
  useTitle(`${page === 'letter' && letter ? `حرف ال${letter.name}` : TITLES[page]} — حروف`);

  // the parent area locks again as soon as the child leaves it
  useEffect(() => {
    if (page !== 'parent') setUnlocked(false);
  }, [page]);

  const add: Add = (e) => {
    const next = [...log, { ...e, id: uid(), date: todayIso() }];
    const before = totalStars(log);
    const after = totalStars(next);
    setLog(next);
    const fresh = STICKERS.filter((st) => st.need > before && st.need <= after).pop();
    if (fresh) showToast(`ملصق جديد: ${fresh.name}`);
  };

  const reset = () => {
    setLog([]);
    setScene([]);
    setConfirm(false);
    showToast('بدأنا من جديد');
  };

  let body: ReactNode;
  if (page === 'letter') {
    body = letter ? (
      <LetterPage key={letter.id} letter={letter} log={log} add={add} nav={nav} />
    ) : (
      <div className={x.page}>
        <div className={x.result}>
          <h1>لم نجد هذا الحرف</h1>
          <p>ربما تغيّر الرابط.</p>
          <Link to={href('letters')} go={() => go('letters')} className={`${x.chunk} ${x.coral} ${x.wide}`}>عد إلى الحروف</Link>
        </div>
      </div>
    );
  } else if (page === 'match') body = <Match log={log} add={add} nav={nav} />;
  else if (page === 'stickers') body = <Stickers total={totalStars(log)} scene={scene} setScene={setScene} nav={nav} />;
  else if (page === 'parent')
    body = unlocked ? (
      <Parent log={log} child={child} rename={(n) => { setChild(n); showToast('حُفظ الاسم'); }} askReset={() => setConfirm(true)} />
    ) : (
      <Gate onPass={() => setUnlocked(true)} nav={nav} />
    );
  else body = <Letters log={log} child={child} nav={nav} />;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <Blob shape={2} tint="#ff7043"><span className={x.asideCh}>ح</span></Blob>
          <h2>حروف</h2>
          <p>يتعرّف الطفل على الحرف، يرسمه بإصبعه، يطابقه مع رسمته، ويجمع النجوم والملصقات.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'letters', label: 'الحروف', icon: 'grid' },
            { id: 'match', label: 'ألعب', icon: 'layers' },
            { id: 'stickers', label: 'ملصقاتي', icon: 'star' },
            { id: 'parent', label: 'للوالدين', icon: 'lock' },
          ]}
          current={page === 'letter' ? 'letters' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
        />
      }
      overlay={
        <>
          {confirm && (
            <Dialog title="تبدأ من جديد؟" onClose={() => setConfirm(false)}>
              <p>ستُمسح النجوم والملصقات وسجل الأنشطة. لا يمكن التراجع.</p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={reset}>امسح التقدم</button>
                <button type="button" className={s.btn} onClick={() => setConfirm(false)}>إلغاء</button>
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
