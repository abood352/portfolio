import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { canvasFont, palette } from '../config/tokens';
import { fountain, room } from '../config/room';
import type { Project } from '../data/projects';

type Ctx = CanvasRenderingContext2D;
const { forest, wheat, umber, charcoal } = palette;

/**
 * كل النصوص داخل المشهد تُرسم على Canvas 2D ثم تُحمَّل كخامة:
 * المتصفح يتكفّل بتشكيل الحروف العربية واتجاه RTL بدقة، وبالخط نفسه المستخدم في الواجهة.
 */
export function makeTexture(width: number, height: number, draw: (ctx: Ctx, w: number, h: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // أقصى ترشيح متباين يدعمه الجهاز: يُبقي نصوص الشاشات حادة عند النظر إليها بزاوية
  texture.anisotropy = 16;
  return texture;
}

export function redraw(texture: CanvasTexture, draw: (ctx: Ctx, w: number, h: number) => void) {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  draw(ctx, canvas.width, canvas.height);
  texture.needsUpdate = true;
}

export function rtl(ctx: Ctx) {
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
}

export function ltr(ctx: Ctx) {
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** يلفّ النص على أسطر ضمن عرض محدد، ويعيد إحداثي السطر التالي. */
export function wrapText(ctx: Ctx, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines = 99) {
  const words = text.split(/\s+/);
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      lines++;
      if (lines === maxLines) {
        ctx.fillText(`${line}…`, x, y);
        return y + lineHeight;
      }
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** نجمة ثمانية (مربعان متراكبان) — عنصر زخرفي من الهندسة الدمشقية التقليدية. */
export function star8Path(ctx: Ctx, cx: number, cy: number, r: number) {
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

export function drawLattice(ctx: Ctx, w: number, h: number, cell: number, color: string, lineWidth: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'miter';
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) latticeCell(ctx, x, y, cell);
}

let latticeBase: CanvasTexture | null = null;
/** خامة مشربية شفافة قابلة للتكرار؛ `repeatX/Y` عدد الخلايا على اللوح. */
export function latticeTexture(repeatX: number, repeatY: number) {
  latticeBase ??= makeTexture(256, 256, (ctx, w, h) => {
    drawLattice(ctx, w, h, 256, '#ffffff', 17);
  });
  const texture = latticeBase.clone();
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.needsUpdate = true;
  return texture;
}

let glow: CanvasTexture | null = null;
export function glowTexture() {
  glow ??= makeTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return glow;
}

/** أرضية حجرية مصقولة ببلاطات متر × متر، إطار ذهبي، ونجمة ثمانية مطعّمة في المركز. */
const floors: Partial<Record<'dark' | 'light', CanvasTexture>> = {};
export function floorTexture(theme: 'dark' | 'light' = 'dark') {
  const cached = floors[theme];
  if (cached) return cached;
  const light = theme === 'light';
  const pxPerM = 110;
  return (floors[theme] = makeTexture(room.width * pxPerM, room.depth * pxPerM, (ctx, w, h) => {
    // الداكنة: مزيج لوني Charcoal. الفاتحة: حجر Golden Wheat فاتح بعروق أغمق.
    ctx.fillStyle = light ? wheat.light : charcoal.deep;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = light ? wheat.base : charcoal.base;
    for (let z = 0; z < room.depth; z++) {
      for (let x = 0; x < room.width; x++) {
        ctx.globalAlpha = 0.1 + ((x * 7 + z * 13) % 5) * 0.035 + ((x + z) % 2) * 0.12;
        ctx.fillRect(x * pxPerM + 1.5, z * pxPerM + 1.5, pxPerM - 3, pxPerM - 3);
      }
    }
    // عروق رخامية خافتة داخل كل بلاطة، وفواصل واضحة بين البلاطات
    const vein = seeded('marble');
    ctx.strokeStyle = light ? charcoal.base : wheat.light;
    ctx.lineCap = 'round';
    for (let z = 0; z < room.depth; z++) {
      for (let x = 0; x < room.width; x++) {
        const count = 1 + Math.floor(vein() * 3);
        for (let v = 0; v < count; v++) {
          let px = (x + vein()) * pxPerM;
          let py = (z + vein()) * pxPerM;
          const angle = vein() * Math.PI;
          ctx.globalAlpha = 0.035 + vein() * 0.06;
          ctx.lineWidth = 0.6 + vein() * 1.6;
          ctx.beginPath();
          ctx.moveTo(px, py);
          for (let s = 0; s < 6; s++) {
            const bend = angle + (vein() - 0.5) * 1.1;
            px = Math.min(Math.max(px + Math.cos(bend) * pxPerM * 0.16, x * pxPerM + 3), (x + 1) * pxPerM - 3);
            py = Math.min(Math.max(py + Math.sin(bend) * pxPerM * 0.16, z * pxPerM + 3), (z + 1) * pxPerM - 3);
            ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = light ? 0.55 : 0.8;
    ctx.strokeStyle = light ? wheat.deep : charcoal.deep;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= room.width; x++) {
      ctx.moveTo(x * pxPerM, 0);
      ctx.lineTo(x * pxPerM, h);
    }
    for (let z = 0; z <= room.depth; z++) {
      ctx.moveTo(0, z * pxPerM);
      ctx.lineTo(w, z * pxPerM);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = light ? forest.base : wheat.deep;
    ctx.lineWidth = 5;
    ctx.strokeRect(pxPerM * 0.75, pxPerM * 0.75, w - pxPerM * 1.5, h - pxPerM * 1.5);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pxPerM * 0.9, pxPerM * 0.9, w - pxPerM * 1.8, h - pxPerM * 1.8);
    // شريط أحمر (Deep Umber) يؤطّر أرضية القاعة من الداخل
    ctx.strokeStyle = umber.base;
    ctx.lineWidth = 16;
    ctx.strokeRect(pxPerM * 1.2, pxPerM * 1.2, w - pxPerM * 2.4, h - pxPerM * 2.4);

    const cx = w / 2;
    // الحلية المركزية تحيط بالبحرة
    const cy = (fountain.z + room.depth / 2) * pxPerM;
    const R = pxPerM * 2.3;
    ctx.fillStyle = light ? forest.base : forest.deep;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = wheat.base;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = umber.base;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i + (k * Math.PI) / 4;
        ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.lineWidth = 7;
    star8Path(ctx, cx, cy, R);
    ctx.lineWidth = 4;
    star8Path(ctx, cx, cy, R * 0.62);
    ctx.fillStyle = wheat.base;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }));
}

/**
 * تموّج جصّي ناعم يُضرب في لون الجدار فيكسر التسطّح دون إدخال أي لون جديد
 * (الخامة بيضاء/رمادية فقط، واللون يأتي من خامة الجدار نفسها).
 */
export function plasterTexture(repeat = 1, strength = 1) {
  const size = 256;
  const texture = makeTexture(size, size, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    const rand = seeded('plaster');
    for (let i = 0; i < 260; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 14 + rand() * 60;
      const a = (0.03 + rand() * 0.07) * strength;
      // تُرسم كل بقعة مع نسخها عند الحواف لتبقى الخامة قابلة للتكرار بلا فواصل
      for (let ox = -size; ox <= size; ox += size) {
        for (let oy = -size; oy <= size; oy += size) {
          const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          g.addColorStop(0, `rgba(0,0,0,${a})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
      }
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  return texture;
}

let fade: CanvasTexture | null = null;
/** تدرّج عمودي من الأبيض (أعلى) إلى الشفاف (أسفل): لحزم الضوء وغسل الجدران. */
export function fadeTexture() {
  fade ??= makeTexture(8, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return fade;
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
 * غلاف شاشة المشروع: صورة المشروع إن وُجدت، وإلا واجهة توضيحية مؤقتة،
 * وفوقها شريط الاسم والتصنيف. تُستخدم للشاشة ثلاثية الأبعاد وللمعاينة المكبّرة.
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

  if (bare) {
    if (!project.image) {
      rtl(ctx);
      ctx.font = canvasFont(500, 4.2 * u);
      const label = 'غلاف مؤقت';
      const lw = ctx.measureText(label).width + 6 * u;
      ctx.fillStyle = 'rgba(22,22,22,0.7)';
      roundRect(ctx, w - lw - 4 * u, 3.5 * u, lw, 8 * u, 4 * u);
      ctx.fill();
      ctx.fillStyle = wheat.base;
      ctx.fillText(label, w - 7 * u, 9 * u);
    }
    return;
  }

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

  if (!project.image) {
    // وسم صريح: هذا ليس لقطة حقيقية للمشروع
    ctx.font = canvasFont(500, 4.2 * u);
    const label = 'غلاف مؤقت';
    const lw = ctx.measureText(label).width + 6 * u;
    ctx.fillStyle = 'rgba(22,22,22,0.7)';
    roundRect(ctx, w - lw - 4 * u, 3.5 * u, lw, 8 * u, 4 * u);
    ctx.fill();
    ctx.fillStyle = wheat.base;
    ctx.fillText(label, w - 7 * u, 9 * u);
  }

  ltr(ctx);
  ctx.font = canvasFont(700, 5.4 * u);
  ctx.fillStyle = wheat.light;
  ctx.fillText(String(index + 1).padStart(2, '0'), 6 * u, h - 5.5 * u);
  ctx.strokeStyle = wheat.base;
  ctx.lineWidth = 0.5 * u;
  star8Path(ctx, 9 * u, h - 17 * u, 3 * u);
}

/** شعار صاحب الموقع (نسر الهوية البصرية) لرسمه على شاشات ولوحات المشهد. */
export const loadEagle = () => loadImage(`${import.meta.env.BASE_URL}brand/eagle.svg`);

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
