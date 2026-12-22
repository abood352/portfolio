import { canvasFont, palette } from '../config/tokens';
import type { Project } from '../data/projects';

type Ctx = CanvasRenderingContext2D;
const { forest, wheat, umber, charcoal } = palette;

function rtl(ctx: Ctx) {
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
}

function ltr(ctx: Ctx) {
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** نجمة ثمانية (مربعان متراكبان) — عنصر زخرفي من الهندسة الدمشقية التقليدية. */
function star8Path(ctx: Ctx, cx: number, cy: number, r: number) {
  for (let k = 0; k < 2; k++) {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i + (k * Math.PI) / 4;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
}

/** خلية مشربية قابلة للتكرار: نجمة ثمانية موصولة بأضلاع إلى حواف الخلية. */
function latticeCell(ctx: Ctx, x: number, y: number, c: number) {
  const cx = x + c / 2;
  const cy = y + c / 2;
  const r = c * 0.34;
  star8Path(ctx, cx, cy, r);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i;
    ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.lineTo(cx + Math.cos(a) * (c / 2), cy + Math.sin(a) * (c / 2));
    const d = a + Math.PI / 4;
    ctx.moveTo(cx + Math.cos(d) * r, cy + Math.sin(d) * r);
    ctx.lineTo(cx + Math.cos(d) * (c * Math.SQRT1_2), cy + Math.sin(d) * (c * Math.SQRT1_2));
  }
  ctx.stroke();
  const q = c * 0.13;
  ctx.strokeRect(cx - q, cy - q, q * 2, q * 2);
}

function drawLattice(ctx: Ctx, w: number, h: number, cell: number, color: string, lineWidth: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'miter';
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) latticeCell(ctx, x, y, cell);
}

function seeded(seed: string) {
  let s = 2166136261;
  for (let i = 0; i < seed.length; i++) s = Math.imul(s ^ seed.charCodeAt(i), 16777619);
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822507);
    s = Math.imul(s ^ (s >>> 13), 3266489909);
    return ((s ^= s >>> 16) >>> 0) / 4294967296;
  };
}

/**
 * غلاف شاشة المشروع: صورة المشروع إن وُجدت، وإلا واجهة توضيحية مرسومة،
 * وفوقها شريط الاسم والتصنيف.
 */
export function drawProjectCover(ctx: Ctx, w: number, h: number, project: Project, index: number, image?: HTMLImageElement | null, bare = false) {
  const u = h / 100;
  if (image) {
    const scale = Math.max(w / image.width, h / image.height);
    const iw = image.width * scale;
    const ih = image.height * scale;
    ctx.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih);
  } else {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, project.colors[0]);
    g.addColorStop(1, project.colors[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.1;
    drawLattice(ctx, w, h, 26 * u, wheat.light, 0.5 * u);
    ctx.globalAlpha = 1;

    // واجهة تطبيق توضيحية
    const rand = seeded(project.id);
    const mx = w * 0.09;
    const my = 10 * u;
    const mw = w - mx * 2;
    const mh = 62 * u;
    ctx.fillStyle = 'rgba(22,22,22,0.72)';
    roundRect(ctx, mx, my, mw, mh, 2.4 * u);
    ctx.fill();
    ctx.fillStyle = 'rgba(237,235,224,0.1)';
    roundRect(ctx, mx, my, mw, 6 * u, [2.4 * u, 2.4 * u, 0, 0]);
    ctx.fill();
    [umber.light, wheat.base, forest.light].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(mx + 4 * u + i * 3.6 * u, my + 3 * u, 1.1 * u, 0, Math.PI * 2);
      ctx.fill();
    });
    const side = mw * 0.2;
    ctx.fillStyle = 'rgba(237,235,224,0.07)';
    ctx.fillRect(mx + mw - side, my + 6 * u, side, mh - 6 * u);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i === 1 ? wheat.base : 'rgba(237,235,224,0.25)';
      roundRect(ctx, mx + mw - side + 3 * u, my + 11 * u + i * 7 * u, side - 6 * u - rand() * side * 0.3, 2.2 * u, u);
      ctx.fill();
    }
    const cw = (mw - side - 12 * u) / 3;
    for (let i = 0; i < 3; i++) {
      const x = mx + 3 * u + i * (cw + 3 * u);
      ctx.fillStyle = 'rgba(237,235,224,0.1)';
      roundRect(ctx, x, my + 10 * u, cw, 16 * u, 1.5 * u);
      ctx.fill();
      ctx.fillStyle = wheat.light;
      roundRect(ctx, x + 2.5 * u, my + 13 * u, cw * (0.3 + rand() * 0.3), 3.4 * u, u);
      ctx.fill();
      ctx.fillStyle = 'rgba(237,235,224,0.3)';
      roundRect(ctx, x + 2.5 * u, my + 20 * u, cw * 0.6, 1.8 * u, u);
      ctx.fill();
    }
    const chartX = mx + 3 * u;
    const chartW = mw - side - 6 * u;
    const base = my + mh - 4 * u;
    const bars = 14;
    for (let i = 0; i < bars; i++) {
      const bh = (6 + rand() * 22) * u;
      ctx.fillStyle = i % 4 === 2 ? wheat.base : 'rgba(237,235,224,0.32)';
      roundRect(ctx, chartX + (i * chartW) / bars + u, base - bh, chartW / bars - 2 * u, bh, 0.8 * u);
      ctx.fill();
    }
  }

  if (bare) return;

  const shade = ctx.createLinearGradient(0, h * 0.5, 0, h);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(0.55, 'rgba(0,38,35,0.82)');
  shade.addColorStop(1, 'rgba(0,38,35,0.96)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, h * 0.5, w, h * 0.5);

  rtl(ctx);
  ctx.fillStyle = charcoal.white;
  ctx.font = canvasFont(700, 10.5 * u);
  ctx.fillText(project.name, w - 6 * u, h - 14 * u);
  ctx.fillStyle = wheat.base;
  ctx.font = canvasFont(500, 5.4 * u);
  ctx.fillText(`${project.category}  ·  ${project.year}`, w - 6 * u, h - 5.5 * u);


  ltr(ctx);
  ctx.font = canvasFont(700, 5.4 * u);
  ctx.fillStyle = wheat.light;
  ctx.fillText(String(index + 1).padStart(2, '0'), 6 * u, h - 5.5 * u);
  ctx.strokeStyle = wheat.base;
  ctx.lineWidth = 0.5 * u;
  star8Path(ctx, 9 * u, h - 17 * u, 3 * u);
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
export function loadImage(src: string) {
  let pending = imageCache.get(src);
  if (!pending) {
    pending = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      // مسارات public المطلقة تُسبق بمسار النشر (مثل /portfolio/ على GitHub Pages)
      img.src = src.startsWith('/') ? import.meta.env.BASE_URL + src.slice(1) : src;
    });
    imageCache.set(src, pending);
  }
  return pending;
}
