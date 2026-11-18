import { canvasFont } from '../../config/tokens';
import { profile } from '../../data/profile';
import { findProject } from '../../data/projects';

/** A particle formation: xyz triplets in world units plus whether it sits centred or beside the text panel. */
export interface Shape {
  pos: Float32Array;
  center: boolean;
}

const cache = new Map<string, Promise<Shape>>();
export const clearShapeCache = () => cache.clear();

/** Scattered terrain: layered sine waves seen at a grazing angle (the "dust field" between sections). */
export function dustShape(n: number): Shape {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = (Math.random() - 0.5) * 22;
    const z = -9 + Math.random() * 11;
    const y = -2.6 + Math.sin(x * 0.55 + z * 0.4) * 0.55 + Math.sin(x * 0.23 - z * 0.7) * 0.45 + Math.cos(z * 0.35) * 0.3;
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
  }
  return { pos, center: true };
}

/** Picks `n` filled pixels (alpha) from a canvas and maps them into a box of maxW x maxH world units. */
function sampleCanvas(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, maxW: number, maxH: number, depth: number): Float32Array {
  const data = ctx.getImageData(0, 0, w, h).data;
  const xs: number[] = [];
  const ys: number[] = [];
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 128) {
        xs.push(x);
        ys.push(y);
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  const pos = new Float32Array(n * 3);
  if (!xs.length) return pos;
  const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
  const k = Math.min(maxW / bw, maxH / bh);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (let i = 0; i < n; i++) {
    const j = (Math.random() * xs.length) | 0;
    pos[i * 3] = (xs[j] + Math.random() - cx) * k;
    pos[i * 3 + 1] = -(ys[j] + Math.random() - cy) * k;
    pos[i * 3 + 2] = (Math.random() - 0.5) * depth;
  }
  return pos;
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2d canvas unavailable');
  return { c, ctx };
}

async function textShape(text: string, n: number, maxW: number, maxH: number): Promise<Shape> {
  try {
    await document.fonts.load(canvasFont(700, 100), text);
    await document.fonts.ready;
  } catch {
    /* system fallback font is fine */
  }
  const W = 1400, H = 460;
  const { ctx } = makeCanvas(W, H);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.font = canvasFont(700, 300);
  const width = ctx.measureText(text).width;
  const size = Math.round(300 * Math.min(1, (W - 60) / Math.max(1, width)));
  ctx.font = canvasFont(700, size);
  ctx.fillText(text, W / 2, H / 2);
  return { pos: sampleCanvas(ctx, W, H, n, maxW, maxH, 0.25), center: true };
}

function starShape(n: number): Shape {
  const S = 640;
  const { ctx } = makeCanvas(S, S);
  const c = S / 2, R = S * 0.46, r = R * 0.62;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? R : r;
    ctx.lineTo(c + Math.cos(a) * rad, c + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(c, c, R * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#fff';
  ctx.beginPath();
  ctx.arc(c, c, R * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  return { pos: sampleCanvas(ctx, S, S, n, 6, 6, 0.3), center: false };
}

async function eagleShape(n: number): Promise<Shape> {
  const img = new Image();
  img.src = '/brand/eagle.svg';
  try {
    await img.decode();
  } catch {
    return starShape(n);
  }
  const S = 720;
  const { ctx } = makeCanvas(S, S);
  ctx.drawImage(img, 0, 0, S, S);
  return { pos: sampleCanvas(ctx, S, S, n, 6, 6, 0.35), center: false };
}

/** Builds (once per count) the formation for a station key. */
export function getShape(key: string, n: number): Promise<Shape> {
  const id = `${key}:${n}`;
  let p = cache.get(id);
  if (!p) {
    if (key === 'name') p = textShape(profile.name, n, 10, 3.4);
    else if (key === 'eagle') p = eagleShape(n);
    else if (key === 'star') p = Promise.resolve(starShape(n));
    else if (key === 'words') p = textShape('مشاريع', n, 9, 3.2);
    else if (key === 'contact') p = textShape('تواصل', n, 8, 3.2);
    else if (key.startsWith('p:')) p = textShape(findProject(key.slice(2))?.name ?? profile.name, n, 9, 3.2);
    else p = Promise.resolve(dustShape(n));
    cache.set(id, p);
  }
  return p;
}
