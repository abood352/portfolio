import '@fontsource/noto-kufi-arabic/400.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-kufi-arabic/800.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import x from './huruf.module.css';
import { PhoneStage, arCount, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast, s } from '../ui';

const PAGES = ['letters', 'letter', 'match', 'stickers', 'parent'] as const;
type Page = (typeof PAGES)[number];

/** Native modal: the browser keeps focus inside, closes on Escape and restores focus. */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const previous = document.activeElement as HTMLElement | null;
    el.showModal();
    el.querySelector<HTMLElement>('input, button')?.focus();
    return () => {
      el.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={x.modal}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

/* ───────── letters ───────── */
interface Letter {
  id: string;
  ch: string;
  name: string;
  word: string;
  line: string;
  /** false when the letter never joins the one after it */
  joins: boolean;
}

const LETTERS: Letter[] = [
  { id: 'alef', ch: 'أ', name: 'ألف', word: 'أرنب', line: 'الأرنب يقفز في الحديقة', joins: false },
  { id: 'ba', ch: 'ب', name: 'باء', word: 'بطة', line: 'البطة تسبح في البركة', joins: true },
  { id: 'ta', ch: 'ت', name: 'تاء', word: 'تفاحة', line: 'تفاحة حمراء في السلة', joins: true },
  { id: 'jeem', ch: 'ج', name: 'جيم', word: 'جمل', line: 'الجمل يمشي على الرمل', joins: true },
  { id: 'seen', ch: 'س', name: 'سين', word: 'سمكة', line: 'السمكة تعيش في الماء', joins: true },
  { id: 'sheen', ch: 'ش', name: 'شين', word: 'شمس', line: 'الشمس تضيء الصباح', joins: true },
  { id: 'fa', ch: 'ف', name: 'فاء', word: 'فراشة', line: 'الفراشة تطير بين الزهور', joins: true },
  { id: 'qaf', ch: 'ق', name: 'قاف', word: 'قمر', line: 'القمر يظهر في الليل', joins: true },
  { id: 'kaf', ch: 'ك', name: 'كاف', word: 'كرة', line: 'الكرة تحت الكرسي', joins: true },
  { id: 'meem', ch: 'م', name: 'ميم', word: 'موزة', line: 'الموزة صفراء وحلوة', joins: true },
  { id: 'noon', ch: 'ن', name: 'نون', word: 'نجمة', line: 'النجمة تلمع في السماء', joins: true },
  { id: 'waw', ch: 'و', name: 'واو', word: 'وردة', line: 'الوردة رائحتها طيبة', joins: false },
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

/* ───────── copybook line ───────── */
/** A glyph standing on a ruled school line: descenders drop below it, the rest sit on top. */
function Ruled({ text, size, label }: { text: string; size: 'tile' | 'hero' | 'form'; label?: string }) {
  return (
    <svg className={`${x.ruled} ${x[size]}`} viewBox="0 0 100 80" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <line className={x.mid} x1="-600" x2="700" y1="24" y2="24" />
      <line className={x.base} x1="-600" x2="700" y1="54" y2="54" />
      <text x="50" y="54" textAnchor="middle">{text}</text>
    </svg>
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
    </>
  ),
  fa: (
    <>
      <path d="M48 50C30 6 2 14 12 38C16 50 34 52 48 52Z" fill="#d9772b" />
      <path d="M52 50C70 6 98 14 88 38C84 50 66 52 52 52Z" fill="#d9772b" />
      <path d="M48 54C24 52 10 68 24 82C36 92 46 72 48 54Z" fill="#f2c14e" />
      <path d="M52 54C76 52 90 68 76 82C64 92 54 72 52 54Z" fill="#f2c14e" />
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
      <path d="M74 22l4 9l9 4l-9 4l-4 9l-4-9l-9-4l9-4Z" fill="#d9772b" />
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
        <svg key={i} viewBox="0 0 24 24" className={i < n ? x.starOn : x.starOff}><path d={STAR} strokeWidth="2" strokeLinejoin="round" /></svg>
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
  // [days ago, letter id or 'match', stars]
  const rows: [number, string, number][] = [
    [19, 'alef', 2],
    [19, 'match', 2],
    [17, 'ba', 1],
    [16, 'alef', 3],
    [14, 'ba', 1],
    [13, 'seen', 2],
    [13, 'match', 2],
    [10, 'ba', 2],
    [9, 'meem', 1],
    [7, 'match', 3],
    [5, 'alef', 3],
    [4, 'seen', 2],
    [2, 'ba', 2],
    [1, 'match', 2],
  ];
  return rows.map(([ago, what, stars], i): Entry => {
    const base = { id: `e${i + 1}`, date: addDays(todayIso(), -ago), stars };
    return what === 'match' ? { ...base, kind: 'match' } : { ...base, kind: 'trace', letter: what };
  });
}

const bestOf = (log: Entry[], letter: string) => log.reduce((a, e) => (e.kind === 'trace' && e.letter === letter ? Math.max(a, e.stars) : a), 0);

/** best tracing stars per letter, plus the best matching round of each day */
function totalStars(log: Entry[]) {
  const days = new Map<string, number>();
  for (const e of log) if (e.kind === 'match') days.set(e.date, Math.max(days.get(e.date) ?? 0, e.stars));
  return [...days.values()].reduce((a, n) => a + n, LETTERS.reduce((a, l) => a + bestOf(log, l.id), 0));
}

/* ───────── speech ───────── */
const NO_VOICE = 'لا يوجد صوت عربي على هذا الجهاز';

/** Reads the parts with an Arabic voice; false when the device has none. */
function speak(...parts: string[]) {
  if (!('speechSynthesis' in window)) return false;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('ar'));
  if (!voice) return false;
  window.speechSynthesis.cancel();
  for (const part of parts) {
    const u = new SpeechSynthesisUtterance(part);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.85;
    window.speechSynthesis.speak(u);
  }
  return true;
}

/* ───────── stickers ───────── */
interface Sticker {
  id: string;
  name: string;
  need: number;
  art: string;
}
const STICKERS: Sticker[] = [
  { id: 'sun', name: 'شمس', need: 3, art: 'sheen' },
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
const BASE = 205;
const GLYPH_FONT = "700 220px 'Noto Naskh Arabic'";
interface Pt {
  x: number;
  y: number;
}

function drawGlyph(ctx: CanvasRenderingContext2D, ch: string, outline: boolean) {
  ctx.font = `${GLYPH_FONT}, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(ch);
  // the baseline never moves; only a glyph that would be clipped shrinks
  const fit = Math.min(1, (BASE - 8) / m.actualBoundingBoxAscent, (SIZE - BASE - 8) / Math.max(1, m.actualBoundingBoxDescent), (SIZE - 16) / m.width);
  if (fit < 1) ctx.font = `700 ${Math.floor(220 * fit)}px 'Noto Naskh Arabic', serif`;
  ctx.fillText(ch, SIZE / 2, BASE);
  if (outline) ctx.strokeText(ch, SIZE / 2, BASE);
}

function drawRules(ctx: CanvasRenderingContext2D) {
  const line = (y: number, color: string, width: number, dash: number[]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(SIZE, y);
    ctx.stroke();
  };
  line(95, '#c9c9c9', 2, [8, 6]);
  line(BASE, '#b5451f', 3, []);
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
  const [error, setError] = useState('');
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
      drawRules(g);
      g.fillStyle = '#ececec';
      g.strokeStyle = '#111111';
      g.lineWidth = 2;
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
    document.fonts.load(GLYPH_FONT, letter.ch).then(paint, paint);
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
    c.strokeStyle = '#b5451f';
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
    setError('');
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
    setError('');
  };

  const finish = () => {
    if (!touched) {
      setError('ارسم بإصبعك فوق الحرف، ثم اضغط «انتهيت».');
      return;
    }
    if (cover < 10) {
      setError('أكمل التلوين، ثم اضغط «انتهيت».');
      return;
    }
    const neat = stats.current.total > 0 && stats.current.inside / stats.current.total > 0.45;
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
        {!ready && <span className={x.boardWait}>نجهّز اللوحة</span>}
      </div>
      <div className={x.meter}>
        <span>لوّنت من الحرف</span>
        <div className={x.track} role="progressbar" aria-label="نسبة تغطية الحرف" aria-valuemin={0} aria-valuemax={100} aria-valuenow={cover}>
          <i style={{ transform: `scaleX(${cover / 100})` }} />
        </div>
        <b className={s.num}>{cover}%</b>
      </div>
      {error && (
        <p className={x.error} role="alert">{error}</p>
      )}
      <div className={x.actions}>
        <button type="button" className={`${x.chunk} ${x.primary}`} onClick={finish}><Icon name="check" /> انتهيت</button>
        <button type="button" className={`${x.chunk} ${x.plain}`} onClick={clear} disabled={!touched}><Icon name="refresh" /> امسح</button>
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
        <h1>أهلاً {child}</h1>
        <Score total={totalStars(log)} nav={nav} />
      </header>

      {next ? (
        <Link to={nav.href('letter', next.id)} go={() => nav.go('letter', next.id)} className={x.today}>
          <Ruled text={next.ch} size="tile" />
          <span className={x.todayText}><b>{log.length === 0 ? 'ابدأ بحرف' : 'ارسم حرف'} ال{next.name}</b><span className={x.naskh}>{next.word}</span></span>
          <Picture id={next.id} />
        </Link>
      ) : (
        <p className={x.cheer}>كل الحروف بثلاث نجوم. العب المطابقة.</p>
      )}

      <div className={x.titleRow}>
        <h2 className={x.h2}><span className={s.num}>{LETTERS.length}</span> حرفاً</h2>
        <p>تدرّب على <span className={s.num}>{done}</span> من <span className={s.num}>{LETTERS.length}</span></p>
      </div>
      <ul className={x.chart}>
        {LETTERS.map((l) => (
          <li key={l.id}>
            <Link to={nav.href('letter', l.id)} go={() => nav.go('letter', l.id)} className={x.cell}>
              <Ruled text={l.ch} size="tile" />
              <span className={x.cellName}>{l.name}</span>
              <Stars n={bestOf(log, l.id)} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ───────── one letter: card then tracing ───────── */
function LetterPage({ letter, log, add, nav, listen }: { letter: Letter; log: Entry[]; add: Add; nav: Nav; listen: (l: Letter) => void }) {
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
        <button type="button" aria-pressed={mode === 'card'} onClick={() => setMode('card')}>تعرّف</button>
        <button
          type="button"
          aria-pressed={mode === 'trace'}
          onClick={() => {
            setMode('trace');
            setResult(null);
          }}
        >
          ارسم
        </button>
      </div>

      {mode === 'card' && (
        <>
          <div className={x.plate}>
            <Ruled text={letter.ch} size="hero" label={`حرف ${letter.name}`} />
            <div className={x.wordCard}><Picture id={letter.id} label={`رسمة ${letter.word}`} /><div><strong>{letter.word}</strong><p>{letter.line}</p><button type="button" className={`${x.chunk} ${x.plain} ${x.listen}`} onClick={() => listen(letter)}><Icon name="play" /> استمع</button></div></div>
          </div>
          <h2 className={x.h2}>شكله في الكلمة</h2>
          <dl className={x.forms}>{formsOf(letter).map((f) => (<div key={f.label}><dt>{f.label}</dt><dd><Ruled text={f.text} size="form" label={f.text} /></dd></div>))}</dl>
          <button type="button" className={`${x.chunk} ${x.primary} ${x.wide}`} onClick={() => setMode('trace')}><Icon name="edit" /> ارسم الحرف</button>
        </>
      )}

      {mode === 'trace' && result === null && <TraceBoard key={`${letter.id}-${round}`} letter={letter} onDone={done} />}

      {mode === 'trace' && result !== null && (
        <div className={x.result} role="status">
          <Stars n={result} big />
          <strong>{result === 3 ? 'ثلاث نجوم' : result === 2 ? 'لوّنت أغلبه' : 'أكمل التلوين'}</strong>
          <p>حرف ال{letter.name}</p>
          <Picture id={letter.id} />
          <Link to={nav.href('letter', next.id)} go={() => nav.go('letter', next.id)} className={`${x.chunk} ${x.primary} ${x.wide}`}>الحرف التالي: {next.name} <Icon name="arrowL" /></Link>
          <button type="button" className={`${x.chunk} ${x.plain} ${x.wide}`} onClick={again}><Icon name="refresh" /> ارسمه مرة أخرى</button>
        </div>
      )}
    </div>
  );
}

/* ───────── matching game ───────── */
interface Game {
  round: number;
  pick: string | null;
  solved: string[];
  misses: number;
  wrong: string | null;
  say: string;
}
const newGame = (round: number): Game => ({ round, pick: null, solved: [], misses: 0, wrong: null, say: 'اختر حرفاً، ثم اختر رسمته' });

function Match({ log, add, nav, game, setGame, listen }: { log: Entry[]; add: Add; nav: Nav; game: Game; setGame: (g: Game) => void; listen: (l: Letter) => void }) {
  const { round, pick, solved, misses, wrong, say } = game;

  const set = shuffle(LETTERS, round).slice(0, 4);
  const pictures = shuffle(set, round + 57);
  const won = solved.length === set.length;
  const stars = misses === 0 ? 3 : misses <= 2 ? 2 : 1;

  const choosePicture = (l: Letter) => {
    if (!pick) {
      setGame({ ...game, say: 'اختر حرفاً أولاً' });
      return;
    }
    if (pick === l.id) {
      const nextSolved = [...solved, l.id];
      setGame({ ...game, solved: nextSolved, pick: null, wrong: null, say: `صحيح. ${l.word} تبدأ بحرف ال${l.name}` });
      listen(l);
      if (nextSolved.length === set.length) add({ kind: 'match', stars });
    } else {
      setGame({ ...game, misses: misses + 1, wrong: l.id, say: `هذه رسمة ${l.word}. جرّب رسمة أخرى` });
    }
  };

  const restart = () => setGame(newGame(round + 1));

  return (
    <div className={x.page}>
      <header className={x.head}><div className={x.titleRow}><h1>المطابقة</h1><p>الجولة <span className={s.num}>{round}</span></p></div><Score total={totalStars(log)} nav={nav} /></header>
      <p className={x.say} role="status">{say}</p>
      {won ? (
        <div className={x.result}>
          <Stars n={stars} big />
          <strong>طابقت كل الحروف</strong>
          <p>{misses === 0 ? 'من أول محاولة.' : `حاولت من جديد ${arCount(misses, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}.`}</p>
          <button type="button" className={`${x.chunk} ${x.primary} ${x.wide}`} onClick={restart}><Icon name="play" /> جولة جديدة</button>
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
                    setGame({ ...game, pick: l.id, wrong: null, say: `أين الرسمة التي تبدأ بحرف ال${l.name}؟` });
                  }}
                >
                  <Ruled text={l.ch} size="tile" />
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

function Stickers({ total, scene, setScene, nav, full }: { total: number; scene: string[]; setScene: (v: string[]) => void; nav: Nav; full: () => void }) {
  const open = STICKERS.filter((st) => total >= st.need);
  const upcoming = STICKERS.find((st) => total < st.need);
  const placed = scene.filter((id) => open.some((st) => st.id === id));
  const toggle = (id: string) => {
    if (placed.includes(id)) setScene(placed.filter((p) => p !== id));
    else if (placed.length >= SPOTS) full();
    else setScene([...placed, id]);
  };

  return (
    <div className={x.page}>
      <header className={x.head}><h1>ملصقاتي</h1><p>رصيدك: <StarCount n={total} /></p></header>

      <div className={x.scene} role="group" aria-label="لوحتي">
        {Array.from({ length: SPOTS }, (_, i) => {
          const st = STICKERS.find((v) => v.id === placed[i]);
          return st ? (
            <button key={st.id} type="button" className={x.stuck} onClick={() => toggle(st.id)} aria-label={`انزع ملصق ${st.name} من اللوحة`}><Picture id={st.art} /></button>
          ) : (
            <span key={i} className={x.slot} aria-hidden="true">{i + 1}</span>
          );
        })}
      </div>
      {placed.length === 0 && <p>لوحتك فارغة. المس ملصقاً مفتوحاً لتلصقه هنا.</p>}

      <p className={x.spots}>اللوحة <bdi dir="ltr" className={s.num}>{placed.length}/{SPOTS}</bdi></p>

      {upcoming && (
        <p className={x.nextSticker}>بقي <span className={s.num}>{upcoming.need - total}</span> من النجوم لتفتح «{upcoming.name}»</p>
      )}
      {open.length === 0 && (
        <Link to={nav.href('letters')} go={() => nav.go('letters')} className={`${x.chunk} ${x.primary} ${x.wide}`}>ارسم حرفاً لتفتح أول ملصق</Link>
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
      setError('جرّب هذا السؤال الجديد.');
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
          className={x.field}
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
        <button type="submit" className={`${x.chunk} ${x.primary} ${x.wide}`} disabled={pending || !value.trim()}><Icon name="lock" /> {pending ? 'نفتح الركن' : 'ادخل'}</button>
        <Link to={nav.href('letters')} go={() => nav.go('letters')} className={x.alt}>أنا طفل، أعدني إلى الحروف</Link>
      </form>
    </div>
  );
}

/** A4 tracing sheet, rendered on <body> and visible only in print. */
function PrintSheet({ child, letters }: { child: string; letters: Letter[] }) {
  const height = `${Math.min(45, Math.floor(240 / letters.length))}mm`;
  return createPortal(
    <div className={x.sheet} dir="rtl" lang="ar">
      <header>
        <h1>ورقة تتبّع</h1>
        <p>الاسم: {child}</p>
        <p>التاريخ: {gDate(todayIso(), { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </header>
      {letters.map((l) => (
        <svg key={l.id} viewBox="0 0 800 160" style={{ height }} role="img" aria-label={`حرف ${l.name}`}>
          {[700, 500, 300, 100].map((cx) => (
            <text key={cx} x={cx} y="112" textAnchor="middle">{l.ch}</text>
          ))}
          <line className={x.mid} x1="0" x2="800" y1="52" y2="52" />
          <line x1="0" x2="800" y1="112" y2="112" />
        </svg>
      ))}
    </div>,
    document.body,
  );
}

interface ParentProps {
  log: Entry[];
  child: string;
  rename: (n: string) => void;
  askReset: () => void;
  askNewChild: () => void;
  canReset: boolean;
  undo: (() => void) | null;
}

function Parent({ log, child, rename, askReset, askNewChild, canReset, undo }: ParentProps) {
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
  const unfinished = LETTERS.filter((l) => bestOf(log, l.id) < 3);
  const toPrint = unfinished.length ? unfinished : LETTERS.slice(0, 4);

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
          <p>متقن: <span className={s.num}>{LETTERS.filter((l) => bestOf(log, l.id) === 3).length}</span> · يحتاج إعادة: <span className={s.num}>{needs.length}</span></p>
        </div>
      </header>

      <section className={x.panel}>
        <h2>تمارين هذا الأسبوع</h2>
        <div className={x.week} role="img" aria-label={week.map((d) => `${gDate(d.date, { weekday: 'long' })}: ${d.n}`).join('، ')}>
          {week.map((d) => (
            <div key={d.date}><b className={s.num}>{d.n}</b><i style={{ height: `${(d.n / top) * 72 + 6}px` }} /><span>{gDate(d.date, { weekday: 'narrow' })}</span></div>
          ))}
        </div>
      </section>

      <section className={x.panel}>
        <h2>الحروف</h2>
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr><th scope="col">الحرف</th><th scope="col">أفضل نجوم</th><th scope="col">المحاولات</th><th scope="col">آخر تمرين</th></tr>
            </thead>
            <tbody>
              {LETTERS.map((l) => {
                const tries = log.filter((e) => e.kind === 'trace' && e.letter === l.id);
                const lastDate = tries.reduce((a, e) => (e.date > a ? e.date : a), '');
                return (
                  <tr key={l.id}>
                    <th scope="row"><span className={x.naskh}>{l.ch}</span> {l.name}</th>
                    <td>{tries.length ? <Stars n={bestOf(log, l.id)} /> : 'لم يبدأ'}</td>
                    <td className={x.count}>{tries.length}</td>
                    <td>{lastDate ? gDate(lastDate) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button type="button" className={`${x.chunk} ${x.plain} ${x.wide}`} onClick={() => window.print()}>اطبع ورقة تتبّع</button>
      </section>
      <PrintSheet child={child} letters={toPrint} />

      <section className={x.panel}>
        <h2>السجل</h2>
        {recent.length === 0 ? (
          <p className={x.muted}>السجل فارغ. يظهر هنا أول تمرين أو جولة.</p>
        ) : (
          <ul className={x.rows}>
            {recent.map((e) => (
              <li key={e.id}><span>{e.kind === 'match' ? 'جولة مطابقة' : `تتبّع حرف ال${byId.get(e.letter ?? '')?.name ?? ''}`}</span><small>{gDate(e.date)}</small><Stars n={e.stars} /></li>
            ))}
          </ul>
        )}
      </section>

      <form className={x.panel} onSubmit={submit} noValidate>
        <label htmlFor="huruf-name">اسم الطفل</label>
        <input id="huruf-name" className={x.field} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} />
        {error && (
          <p className={x.error} role="alert">{error}</p>
        )}
        <button type="submit" className={`${x.chunk} ${x.primary} ${x.wide}`} disabled={pending || name.trim() === child}>{pending ? 'نحفظ' : 'احفظ الاسم'}</button>
        <button type="button" className={`${x.chunk} ${x.plain} ${x.wide}`} onClick={askNewChild}><Icon name="plus" /> طفل جديد</button>
        <button type="button" className={`${x.chunk} ${x.plain} ${x.wide} ${x.reset}`} onClick={askReset} disabled={!canReset}><Icon name="trash" /> ابدأ التعلم من جديد</button>
        {undo && (
          <button type="button" className={x.alt} onClick={undo}>تراجع عن المسح</button>
        )}
      </form>
    </div>
  );
}

/* ───────── app ───────── */
const TABS: { id: Page; label: string; icon: IconName }[] = [
  { id: 'letters', label: 'الحروف', icon: 'grid' },
  { id: 'match', label: 'ألعب', icon: 'layers' },
  { id: 'stickers', label: 'ملصقاتي', icon: 'star' },
  { id: 'parent', label: 'للوالدين', icon: 'lock' },
];
const TITLES: Record<Page, string> = { letters: 'الحروف', letter: 'الحرف', match: 'المطابقة', stickers: 'الملصقات', parent: 'ركن الوالدين' };

export default function Huruf() {
  const { page, param, go, href } = useRoute<Page>('huruf', PAGES, PAGES[0]);
  const [log, setLog] = usePersisted<Entry[]>('huruf:log:v2', seedLog);
  const [child, setChild] = usePersisted('huruf:child', 'ليان');
  const [scene, setScene] = usePersisted<string[]>('huruf:scene:v2', ['duck', 'sun']);
  const [unlocked, setUnlocked] = useState(false);
  const [confirm, setConfirm] = useState<'reset' | 'child' | null>(null);
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState('');
  const [backup, setBackup] = usePersisted<{ log: Entry[]; scene: string[]; child: string } | null>('huruf:undo', null);
  const [game, setGame] = useState(() => newGame(log.filter((e) => e.kind === 'match').length + 1));
  const [toast, showToast] = useToast();
  const nav: Nav = { href, go };
  const letter = byId.get(param);
  useTitle(`${page === 'letter' && letter ? `حرف ال${letter.name}` : TITLES[page]} | حروف`);
  // some browsers load the voice list lazily: ask for it early
  useEffect(() => {
    window.speechSynthesis?.getVoices();
    return () => window.speechSynthesis?.cancel();
  }, []);
  const listen = (l: Letter) => {
    if (!speak(l.name, l.word, l.line)) showToast(NO_VOICE, 'err');
  };

  // the parent area locks again as soon as the child leaves it
  useEffect(() => {
    if (page !== 'parent') setUnlocked(false);
  }, [page]);

  const add: Add = (e) => {
    const next = [...log, { ...e, id: uid(), date: todayIso() }];
    const before = totalStars(log);
    const after = totalStars(next);
    setLog(next);
    setBackup(null);
    const fresh = STICKERS.filter((st) => st.need > before && st.need <= after).pop();
    if (fresh) showToast(`ملصق جديد: ${fresh.name}`);
  };

  // practice entries the visitor added stay; the seeded history and stickers go
  useStartBlank(() => {
    const seeded = new Set(seedLog().map((e) => e.id));
    setLog((all) => all.filter((e) => !seeded.has(e.id)));
    setScene([]);
    setBackup(null);
    setGame(newGame(1));
  });

  const wipe = (message: string) => {
    setBackup({ log, scene, child });
    setLog([]);
    setScene([]);
    setGame(newGame(1));
    setConfirm(null);
    showToast(message);
  };
  const addChild = (e: FormEvent) => {
    e.preventDefault();
    const v = newName.trim();
    if (v.length < 2 || v.length > 14) {
      setNameError('الاسم من حرفين إلى 14 حرفاً.');
      return;
    }
    wipe(`سجل جديد باسم ${v}`);
    setChild(v);
  };
  const undo = backup
    ? () => {
        setLog(backup.log);
        setScene(backup.scene);
        setChild(backup.child);
        setGame(newGame(backup.log.filter((e) => e.kind === 'match').length + 1));
        setBackup(null);
        showToast('رجع السجل السابق');
      }
    : null;

  let body: ReactNode;
  if (page === 'letter') {
    body = letter ? (
      <LetterPage key={letter.id} letter={letter} log={log} add={add} nav={nav} listen={listen} />
    ) : (
      <div className={x.page}>
        <div className={x.result}>
          <h1>لم نجد هذا الحرف</h1>
          <p>ربما تغيّر الرابط.</p>
          <Link to={href('letters')} go={() => go('letters')} className={`${x.chunk} ${x.primary} ${x.wide}`}>عد إلى الحروف</Link>
        </div>
      </div>
    );
  } else if (page === 'match') body = <Match log={log} add={add} nav={nav} game={game} setGame={setGame} listen={listen} />;
  else if (page === 'stickers') body = <Stickers total={totalStars(log)} scene={scene} setScene={setScene} nav={nav} full={() => showToast(`اللوحة ${SPOTS}/${SPOTS}. انزع ملصقاً أولاً`, 'err')} />;
  else if (page === 'parent')
    body = unlocked ? (
      <Parent
        key={child}
        log={log}
        child={child}
        rename={(n) => { setChild(n); showToast('حُفظ الاسم'); }}
        askReset={() => setConfirm('reset')}
        askNewChild={() => { setNewName(''); setNameError(''); setConfirm('child'); }}
        canReset={log.length > 0 || scene.length > 0}
        undo={undo}
      />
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
          <h2>حروف</h2>
          <Ruled text="ح" size="hero" />
          <p>تعليم الحروف للأطفال من 4 إلى 7 سنوات</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((tab) => (
            <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} current={(page === 'letter' ? 'letters' : page) === tab.id} className={x.tab}>
              <Icon name={tab.icon} size={22} />
              <span>{tab.label}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {confirm === 'reset' && (
            <Modal title="تبدأ من جديد؟" onClose={() => setConfirm(null)}>
              <p>تُمسح النجوم والملصقات والسجل. يمكنك التراجع من ركن الوالدين قبل أول تمرين جديد.</p>
              <div className={x.pair}>
                <button type="button" className={`${x.chunk} ${x.primary} ${x.danger}`} onClick={() => wipe('بدأنا من جديد')}>امسح التقدم</button>
                <button type="button" className={`${x.chunk} ${x.plain}`} onClick={() => setConfirm(null)}>إلغاء</button>
              </div>
            </Modal>
          )}
          {confirm === 'child' && (
            <Modal title="طفل جديد" onClose={() => setConfirm(null)}>
              <form className={x.newChild} onSubmit={addChild} noValidate>
                <p>يُمسح سجل {child} وملصقاته. يمكنك التراجع قبل أول تمرين جديد.</p>
                <label htmlFor="huruf-new">اسم الطفل</label>
                <input id="huruf-new" className={x.field} value={newName} onChange={(e) => setNewName(e.target.value)} aria-invalid={!!nameError} />
                {nameError && (
                  <p className={x.error} role="alert">{nameError}</p>
                )}
                <div className={x.pair}>
                  <button type="submit" className={`${x.chunk} ${x.primary} ${x.danger}`}>ابدأ السجل الجديد</button>
                  <button type="button" className={`${x.chunk} ${x.plain}`} onClick={() => setConfirm(null)}>إلغاء</button>
                </div>
              </form>
            </Modal>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
