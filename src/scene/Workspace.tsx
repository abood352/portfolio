import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, MeshBasicMaterial, type Group } from 'three';
import { anchors, platform } from '../config/room';
import { canvasFont, palette } from '../config/tokens';
import { projects } from '../data/projects';
import { categoryLabels, skills } from '../data/skills';
import { glowTexture, ltr, makeTexture, redraw, roundRect, rtl, wrapText } from '../lib/canvas';
import { useStore } from '../store/useStore';
import { Blob } from './Decor';
import { lamp as lampLight } from './Lighting';
import { mats } from './materials';
import { categoryColors } from './SkillsBoard';

const { forest, wheat, charcoal, umber } = palette;

function drawMonitor(ctx: CanvasRenderingContext2D, w: number, h: number, skillId: string | null) {
  ctx.fillStyle = charcoal.deep;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = forest.deep;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(237,235,224,0.06)';
  ctx.fillRect(0, 0, w, 56);
  [umber.light, wheat.base, forest.light].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(34 + i * 30, 28, 9, 0, Math.PI * 2);
    ctx.fill();
  });

  const skill = skills.find((s) => s.id === skillId);
  if (!skill) {
    // محرر كود توضيحي
    ltr(ctx);
    ctx.font = canvasFont(500, 24);
    ctx.fillStyle = 'rgba(237,235,224,0.5)';
    ctx.fillText('portfolio.tsx', 140, 37);
    const colors = [forest.light, wheat.base, wheat.light, umber.light, 'rgba(237,235,224,0.35)'];
    let k = 7;
    for (let line = 0; line < 12; line++) {
      const indent = [0, 1, 2, 2, 3, 3, 2, 1, 1, 2, 1, 0][line] * 46;
      ctx.fillStyle = 'rgba(237,235,224,0.25)';
      ctx.fillText(String(line + 1).padStart(2, ' '), 30, 112 + line * 38);
      let x = 90 + indent;
      for (let seg = 0; seg < 2 + (line % 3); seg++) {
        k = (k * 31 + 17) % 97;
        const len = 50 + (k % 5) * 34;
        ctx.fillStyle = colors[(k + seg) % colors.length];
        roundRect(ctx, x, 96 + line * 38, len, 16, 8);
        ctx.fill();
        x += len + 16;
      }
    }
    rtl(ctx);
    ctx.fillStyle = wheat.base;
    ctx.font = canvasFont(700, 40);
    ctx.fillText('مرّر فوق أي مهارة على اللوحة', w - 44, h - 78);
    ctx.fillStyle = 'rgba(237,235,224,0.6)';
    ctx.font = canvasFont(400, 28);
    ctx.fillText('لعرض تفاصيلها والمشاريع التي استُخدمت فيها', w - 44, h - 34);
    return;
  }

  ctx.fillStyle = categoryColors[skill.category];
  ctx.fillRect(0, 56, 14, h - 56);
  rtl(ctx);
  ctx.fillStyle = wheat.base;
  ctx.font = canvasFont(500, 30);
  ctx.fillText(categoryLabels[skill.category], w - 50, 122);
  ltr(ctx);
  ctx.textAlign = 'right';
  ctx.fillStyle = charcoal.white;
  ctx.font = canvasFont(700, 108);
  ctx.fillText(skill.name, w - 50, 240, w - 320);
  ctx.textAlign = 'left';
  ctx.fillStyle = wheat.light;
  ctx.font = canvasFont(700, 92);
  ctx.fillText(`${skill.level}%`, 56, 236);

  ctx.fillStyle = 'rgba(237,235,224,0.14)';
  roundRect(ctx, 56, 282, w - 106, 16, 8);
  ctx.fill();
  ctx.fillStyle = wheat.base;
  // الشريط يمتلئ من اليمين كما في الواجهات العربية
  const bar = ((w - 106) * skill.level) / 100;
  roundRect(ctx, w - 50 - bar, 282, bar, 16, 8);
  ctx.fill();

  rtl(ctx);
  ctx.fillStyle = 'rgba(237,235,224,0.88)';
  ctx.font = canvasFont(400, 36);
  const y = wrapText(ctx, skill.note, w - 50, 378, w - 110, 54, 2);
  const used = projects.filter((p) => p.tech.includes(skill.name));
  ctx.fillStyle = wheat.base;
  ctx.font = canvasFont(500, 28);
  ctx.fillText(used.length ? 'مستخدمة في' : 'مهارة داعمة في معظم المشاريع', w - 50, y + 46);
  let cx = w - 50;
  ctx.font = canvasFont(500, 28);
  used.slice(0, 4).forEach((p) => {
    const cw = ctx.measureText(p.name).width + 44;
    if (cx - cw < 40) return;
    ctx.fillStyle = 'rgba(66,129,119,0.35)';
    roundRect(ctx, cx - cw, y + 70, cw, 56, 28);
    ctx.fill();
    ctx.fillStyle = wheat.light;
    ctx.fillText(p.name, cx - 22, y + 108);
    cx -= cw + 14;
  });
}

/**
 * منطقة المكتب. المجموعة مُدارة بحيث يكون المحور المحلي +Z باتجاه الزائر (غرب الغرفة)
 * والمحور المحلي X بمحاذاة الجدار الشرقي.
 */

/** شاشة جانبية ثابتة: محرر كود أو لوحة مؤشرات. */
function drawSideScreen(ctx: CanvasRenderingContext2D, w: number, h: number, kind: 'code' | 'chart') {
  ctx.fillStyle = charcoal.deep;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = forest.deep;
  ctx.globalAlpha = 0.6;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(237,235,224,0.07)';
  ctx.fillRect(0, 0, w, 44);
  [umber.light, wheat.base, forest.light].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(26 + i * 24, 22, 7, 0, Math.PI * 2);
    ctx.fill();
  });
  if (kind === 'code') {
    const colors = [forest.light, wheat.base, wheat.light, umber.light, 'rgba(237,235,224,0.35)'];
    let k = 11;
    for (let line = 0; line < 15; line++) {
      const indent = [0, 1, 2, 2, 3, 2, 1, 1, 2, 3, 3, 2, 1, 0, 0][line] * 34;
      let x = 40 + indent;
      for (let seg = 0; seg < 2 + (line % 3); seg++) {
        k = (k * 29 + 13) % 101;
        const len = 36 + (k % 5) * 26;
        ctx.fillStyle = colors[(k + seg) % colors.length];
        roundRect(ctx, x, 70 + line * 28, len, 12, 6);
        ctx.fill();
        x += len + 12;
      }
    }
    return;
  }
  // لوحة مؤشرات: منحنى، أعمدة، وبطاقتان
  ctx.strokeStyle = 'rgba(237,235,224,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(40, 110 + i * 46);
    ctx.lineTo(w - 40, 110 + i * 46);
    ctx.stroke();
  }
  ctx.strokeStyle = wheat.base;
  ctx.lineWidth = 5;
  ctx.beginPath();
  const pts = [0.72, 0.6, 0.66, 0.42, 0.5, 0.3, 0.36, 0.18];
  pts.forEach((p, i) => {
    const x = 40 + (i * (w - 80)) / (pts.length - 1);
    const y = 90 + p * 200;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const bh = 30 + ((i * 37) % 70);
    ctx.fillStyle = i % 4 === 1 ? umber.light : forest.light;
    roundRect(ctx, 44 + i * ((w - 88) / 12), h - 40 - bh, (w - 88) / 12 - 8, bh, 4);
    ctx.fill();
  }
}

/** سطح لوحة المفاتيح: مفاتيح مضيئة بألوان الهوية. */
function drawKeys(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = charcoal.deep;
  ctx.fillRect(0, 0, w, h);
  const rows = 5;
  const cols = 15;
  const kw = w / cols;
  const kh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === rows - 1 && c > 3 && c < 10) continue;
      // تدرّج لوني قطري عبر اللوحة: أخضر ← ذهبي ← أحمر
      const t = (c / cols + r / rows) / 2;
      ctx.fillStyle = t < 0.38 ? forest.light : t < 0.7 ? wheat.base : umber.light;
      roundRect(ctx, c * kw + 3, r * kh + 3, kw - 6, kh - 6, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(22,22,22,0.62)';
      roundRect(ctx, c * kw + 6, r * kh + 6, kw - 12, kh - 12, 3);
      ctx.fill();
    }
  }
  ctx.fillStyle = wheat.base;
  roundRect(ctx, 4 * kw + 3, (rows - 1) * kh + 3, 6 * kw - 6, kh - 6, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(22,22,22,0.62)';
  roundRect(ctx, 4 * kw + 6, (rows - 1) * kh + 6, 6 * kw - 12, kh - 12, 3);
  ctx.fill();
}

/* إضاءة LED الخاصة بالسيت أب: تعمل دائماً لأن الحاسوب يعمل، ولا تتبع مفتاح إضاءة القاعة */
const led = new MeshBasicMaterial({ color: forest.light, toneMapped: false });
const ledWarm = new MeshBasicMaterial({ color: wheat.base, toneMapped: false });
const ledRed = new MeshBasicMaterial({ color: umber.light, toneMapped: false });
const glass = new MeshBasicMaterial({ color: forest.light, transparent: true, opacity: 0.12, depthWrite: false });

/** مروحة حاسوب: حلقة مضيئة وسبع شفرات تدور باستمرار. */
function Fan({ position, radius = 0.095, speed = 14, ring = led }: { position: [number, number, number]; radius?: number; speed?: number; ring?: MeshBasicMaterial }) {
  const blades = useRef<Group>(null);
  useFrame((_, dt) => {
    if (blades.current) blades.current.rotation.z -= dt * speed;
  });
  return (
    <group position={position}>
      <mesh material={ring}>
        <torusGeometry args={[radius, radius * 0.11, 8, 28]} />
      </mesh>
      <mesh position-z={-0.012} material={mats.metalDark}>
        <circleGeometry args={[radius * 1.02, 24]} />
      </mesh>
      <group ref={blades}>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} rotation-z={(i / 7) * Math.PI * 2} material={mats.stoneDark}>
            <boxGeometry args={[radius * 1.7, radius * 0.3, 0.006]} />
          </mesh>
        ))}
        <mesh position-z={0.006} material={mats.gold}>
          <circleGeometry args={[radius * 0.27, 16]} />
        </mesh>
      </group>
    </group>
  );
}

/** حاسوب ألعاب بواجهة زجاجية: مراوح تدور، كرت شاشة، ذاكرة مضيئة، وأنابيب تبريد مائي. */
function GamingPC({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const W = 0.56;
  const Hc = 0.58;
  const D = 0.26;
  return (
    <group position={position} scale={scale}>
      {/* الهيكل: ظهر وأرضية وسقف وجانبان يتركون الوجه الأمامي مفتوحاً خلف الزجاج */}
      <mesh position-z={-D / 2 + 0.01} material={mats.metalDark} castShadow>
        <boxGeometry args={[W, Hc, 0.02]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[0, s * (Hc / 2 - 0.012), 0]} material={mats.metalDark} castShadow>
            <boxGeometry args={[W, 0.024, D]} />
          </mesh>
          <mesh position={[s * (W / 2 - 0.012), 0, 0]} material={mats.metalDark} castShadow>
            <boxGeometry args={[0.024, Hc, D]} />
          </mesh>
          <mesh position={[s * (W / 2 - 0.03), 0, D / 2 - 0.004]} material={s === 1 ? ledWarm : led}>
            <boxGeometry args={[0.008, Hc - 0.06, 0.008]} />
          </mesh>
        </group>
      ))}
      {/* اللوحة الأم وما عليها */}
      <mesh position={[0.04, 0.02, -D / 2 + 0.03]} material={mats.wallDark}>
        <boxGeometry args={[W - 0.2, Hc - 0.1, 0.012]} />
      </mesh>
      <Fan position={[-0.17, 0.13, -0.02]} />
      <Fan position={[-0.17, -0.11, -0.02]} speed={-11} ring={ledWarm} />
      <Fan position={[0.06, 0.13, 0.02]} radius={0.062} speed={19} ring={ledRed} />
      {/* ذاكرة مضيئة */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0.17 + i * 0.018, 0.13, -0.03]} material={i % 2 ? ledWarm : led}>
          <boxGeometry args={[0.008, 0.13, 0.03]} />
        </mesh>
      ))}
      {/* كرت الشاشة */}
      <mesh position={[0.06, -0.1, 0.0]} material={mats.metalDark}>
        <boxGeometry args={[0.3, 0.07, 0.12]} />
      </mesh>
      <mesh position={[0.06, -0.064, 0.058]} material={ledWarm}>
        <boxGeometry args={[0.26, 0.008, 0.006]} />
      </mesh>
      {/* أنابيب التبريد المائي */}
      <mesh position={[0.13, 0.03, 0.03]} rotation-z={0.3} material={led}>
        <torusGeometry args={[0.1, 0.008, 6, 18, Math.PI]} />
      </mesh>
      <mesh position={[0.0, -0.01, 0.04]} rotation-z={Math.PI + 0.5} material={ledRed}>
        <torusGeometry args={[0.075, 0.008, 6, 18, Math.PI * 0.9]} />
      </mesh>
      {/* الزجاج الأمامي */}
      <mesh position-z={D / 2} material={glass}>
        <planeGeometry args={[W - 0.03, Hc - 0.03]} />
      </mesh>
      <mesh position={[0, -Hc / 2 - 0.012, 0]} material={mats.gold}>
        <boxGeometry args={[W - 0.08, 0.024, D - 0.06]} />
      </mesh>
    </group>
  );
}

/** كرسي ألعاب: ظهر مرتفع بجناحين ومسند رأس، ذراعان، وقاعدة خماسية بعجلات. */
function GamingChair({ position, rotationY }: { position: [number, number, number]; rotationY: number }) {
  return (
    <group position={position} rotation-y={rotationY}>
      <Blob position={[0, 0.012, 0]} size={[1.3, 1.3]} />
      <mesh position-y={0.5} material={mats.metalDark} castShadow>
        <boxGeometry args={[0.56, 0.1, 0.54]} />
      </mesh>
      <mesh position-y={0.555} material={mats.umber}>
        <boxGeometry args={[0.44, 0.02, 0.46]} />
      </mesh>
      <group position={[0, 0.56, 0.25]} rotation-x={0.14}>
        <mesh position-y={0.42} material={mats.metalDark} castShadow>
          <boxGeometry args={[0.5, 0.84, 0.08]} />
        </mesh>
        <mesh position={[0, 0.4, -0.045]} material={mats.umber}>
          <boxGeometry args={[0.3, 0.7, 0.012]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.27, 0.56, -0.02]} rotation-y={s * 0.35} material={mats.metalDark} castShadow>
            <boxGeometry args={[0.1, 0.5, 0.07]} />
          </mesh>
        ))}
        <mesh position={[0, 0.92, -0.01]} material={mats.umber} castShadow>
          <boxGeometry args={[0.3, 0.2, 0.1]} />
        </mesh>
        <mesh position={[0, 0.78, -0.047]} material={mats.gold}>
          <boxGeometry args={[0.2, 0.012, 0.01]} />
        </mesh>
      </group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.31, 0, 0]}>
          <mesh position-y={0.62} material={mats.metalDark}>
            <boxGeometry args={[0.035, 0.2, 0.035]} />
          </mesh>
          <mesh position={[0, 0.73, -0.02]} material={mats.metalDark} castShadow>
            <boxGeometry args={[0.07, 0.03, 0.3]} />
          </mesh>
        </group>
      ))}
      <mesh position-y={0.27} material={mats.gold}>
        <cylinderGeometry args={[0.03, 0.03, 0.4, 12]} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => (
        <group key={i} rotation-y={(i / 5) * Math.PI * 2}>
          <mesh position={[0.17, 0.07, 0]} material={mats.metalDark}>
            <boxGeometry args={[0.34, 0.03, 0.045]} />
          </mesh>
          <mesh position={[0.33, 0.035, 0]} rotation-x={Math.PI / 2} material={mats.metalDark}>
            <cylinderGeometry args={[0.035, 0.035, 0.03, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** مقتنيات الرفوف: مجسمات صغيرة ثمينة الطابع، كلها من خامات القاعة. */
function Treasure({ kind }: { kind: number }) {
  switch (kind % 8) {
    case 0: // كأس ذهبية
      return (
        <group>
          <mesh position-y={0.02} material={mats.metalDark}>
            <boxGeometry args={[0.11, 0.04, 0.11]} />
          </mesh>
          <mesh position-y={0.09} material={mats.gold}>
            <cylinderGeometry args={[0.012, 0.03, 0.1, 10]} />
          </mesh>
          <mesh position-y={0.2} material={mats.gold} castShadow>
            <cylinderGeometry args={[0.075, 0.03, 0.13, 14]} />
          </mesh>
        </group>
      );
    case 1: // بلّورة مضيئة على قاعدة
      return (
        <group>
          <mesh position-y={0.015} material={mats.gold}>
            <cylinderGeometry args={[0.06, 0.07, 0.03, 8]} />
          </mesh>
          <mesh position-y={0.15} material={led}>
            <octahedronGeometry args={[0.085]} />
          </mesh>
        </group>
      );
    case 2: // كتب مصفوفة
      return (
        <group>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} position={[-0.09 + i * 0.058, 0.12 - (i % 2) * 0.015, 0]} rotation-z={i === 3 ? -0.18 : 0} material={[mats.umber, mats.goldMatte, mats.wallDark, mats.stoneLight][i]} castShadow>
              <boxGeometry args={[0.048, 0.24 - (i % 2) * 0.03, 0.17]} />
            </mesh>
          ))}
        </group>
      );
    case 3: // كرة أرضية ذهبية
      return (
        <group>
          <mesh position-y={0.012} material={mats.metalDark}>
            <cylinderGeometry args={[0.055, 0.065, 0.024, 12]} />
          </mesh>
          <mesh position-y={0.05} material={mats.gold}>
            <cylinderGeometry args={[0.008, 0.008, 0.06, 6]} />
          </mesh>
          <mesh position-y={0.16} material={mats.wallDark}>
            <sphereGeometry args={[0.08, 16, 12]} />
          </mesh>
          <mesh position-y={0.16} rotation-x={0.4}>
            <sphereGeometry args={[0.086, 10, 7]} />
            <meshBasicMaterial color={wheat.base} wireframe toneMapped={false} />
          </mesh>
        </group>
      );
    case 4: // شهادة في إطار ذهبي
      return (
        <group position-z={-0.05} rotation-x={-0.12}>
          <mesh position-y={0.14} material={mats.gold} castShadow>
            <boxGeometry args={[0.26, 0.2, 0.014]} />
          </mesh>
          <mesh position={[0, 0.14, 0.008]} material={mats.stoneLight}>
            <planeGeometry args={[0.21, 0.15]} />
          </mesh>
          <mesh position={[0, 0.14, 0.01]} material={mats.umber}>
            <circleGeometry args={[0.028, 8]} />
          </mesh>
        </group>
      );
    case 5: // منحوتة عقدة ذهبية
      return (
        <group>
          <mesh position-y={0.02} material={mats.stoneLight}>
            <boxGeometry args={[0.1, 0.04, 0.1]} />
          </mesh>
          <mesh position-y={0.15} material={mats.gold} castShadow>
            <torusKnotGeometry args={[0.055, 0.018, 48, 8]} />
          </mesh>
        </group>
      );
    case 6: // مكعب مقتنيات متوهّج
      return (
        <group>
          <mesh position-y={0.075} rotation-y={0.5} material={mats.metalDark} castShadow>
            <boxGeometry args={[0.13, 0.13, 0.13]} />
          </mesh>
          <mesh position-y={0.075} rotation-y={0.5} material={ledWarm}>
            <boxGeometry args={[0.134, 0.02, 0.134]} />
          </mesh>
        </group>
      );
    default: // مزهرية حمراء بنبتة
      return (
        <group>
          <mesh position-y={0.09} material={mats.umber} castShadow>
            <cylinderGeometry args={[0.05, 0.035, 0.18, 10]} />
          </mesh>
          <mesh position-y={0.25} material={mats.foliage}>
            <icosahedronGeometry args={[0.09, 0]} />
          </mesh>
        </group>
      );
  }
}

/** خزانة رفوف مفتوحة بظهر أحمر وإضاءة تحت كل رف، تعرض المقتنيات. */
function ShelfTower({ position, seed }: { position: [number, number, number]; seed: number }) {
  const w = 0.92;
  const d = 0.36;
  const levels = [0.08, 0.52, 0.96, 1.4, 1.84];
  return (
    <group position={position}>
      <Blob position={[0, 0.012, 0.1]} size={[1.5, 1.1]} />
      <mesh position={[0, 0.98, -d / 2 + 0.01]} material={mats.umberDeep}>
        <boxGeometry args={[w, 1.96, 0.02]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (w / 2 - 0.015), 0.98, 0]} material={mats.metalDark} castShadow>
          <boxGeometry args={[0.03, 1.96, d]} />
        </mesh>
      ))}
      {levels.map((y, i) => (
        <group key={y} position-y={y}>
          <mesh material={mats.metalDark} castShadow receiveShadow>
            <boxGeometry args={[w, 0.03, d]} />
          </mesh>
          <mesh position={[0, 0, d / 2]} material={mats.gold}>
            <boxGeometry args={[w, 0.012, 0.012]} />
          </mesh>
          {/* شريط إضاءة تحت الرف الذي فوقه */}
          {i > 0 && (
            <mesh position={[0, -0.02, d / 2 - 0.03]} material={i % 2 ? ledWarm : led}>
              <boxGeometry args={[w - 0.1, 0.008, 0.012]} />
            </mesh>
          )}
          {i < levels.length - 1 && (
            <>
              <group position={[-0.2, 0.015, 0]}>
                <Treasure kind={seed + i * 2} />
              </group>
              <group position={[0.2, 0.015, 0.02]}>
                <Treasure kind={seed + i * 2 + 1} />
              </group>
            </>
          )}
        </group>
      ))}
    </group>
  );
}

/**
 * منطقة المكتب: سيت أب احترافي. المجموعة مُدارة بحيث يكون المحور المحلي +Z باتجاه الزائر
 * (غرب القاعة) والمحور المحلي X بمحاذاة الجدار الشرقي.
 */
export function Workspace() {
  const hoveredSkill = useStore((s) => s.hoveredSkill);
  const texture = useMemo(() => makeTexture(1280, 720, (ctx, w, h) => drawMonitor(ctx, w, h, null)), []);
  const screenMat = useMemo(() => new MeshBasicMaterial({ map: texture, toneMapped: false }), [texture]);
  const sideMats = useMemo(
    () =>
      (['code', 'chart'] as const).map(
        (kind) => new MeshBasicMaterial({ map: makeTexture(880, 500, (ctx, w, h) => drawSideScreen(ctx, w, h, kind)), toneMapped: false }),
      ),
    [],
  );
  const keysMat = useMemo(() => new MeshBasicMaterial({ map: makeTexture(480, 160, drawKeys), toneMapped: false }), []);
  const floorGlow = useMemo(
    () => new MeshBasicMaterial({ map: glowTexture(), color: forest.light, transparent: true, opacity: 0.32, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
    [],
  );
  useEffect(() => {
    redraw(texture, (ctx, w, h) => drawMonitor(ctx, w, h, hoveredSkill));
  }, [hoveredSkill, texture]);

  const deskW = 4.7;
  const top = 0.79;

  return (
    <group position={[anchors.desk.x, platform.height, anchors.desk.z]} rotation-y={-Math.PI / 2}>
      {/* سجادة وظل تلامس وتوهّج LED تحت المكتب */}
      <mesh position={[0, 0.006, 0.5]} rotation-x={-Math.PI / 2} material={mats.umberDeep} receiveShadow>
        <planeGeometry args={[5.3, 2.5]} />
      </mesh>
      <Blob position={[0, 0.012, 0]} size={[5.2, 2]} />
      <mesh position={[0, 0.014, 0.35]} rotation-x={-Math.PI / 2} material={floorGlow}>
        <planeGeometry args={[5.0, 1.9]} />
      </mesh>

      {/* المكتب */}
      <mesh position-y={0.76} material={mats.wallDark} castShadow receiveShadow>
        <boxGeometry args={[deskW, 0.06, 1.25]} />
      </mesh>
      <mesh position={[0, 0.725, 0.61]} material={mats.gold}>
        <boxGeometry args={[deskW, 0.02, 0.03]} />
      </mesh>
      <mesh position={[0, 0.705, 0.585]} material={led}>
        <boxGeometry args={[deskW - 0.2, 0.012, 0.016]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (deskW / 2 - 0.12), 0.365, 0]} material={mats.metalDark} castShadow>
          <boxGeometry args={[0.06, 0.73, 1.1]} />
        </mesh>
      ))}
      <mesh position={[0, 0.45, -0.52]} material={mats.metalDark}>
        <boxGeometry args={[deskW - 0.3, 0.5, 0.03]} />
      </mesh>
      {/* وحدة أدراج */}
      <group position={[-1.68, 0.3, 0.05]}>
        <mesh material={mats.metalDark} castShadow>
          <boxGeometry args={[0.5, 0.56, 0.95]} />
        </mesh>
        {[-0.14, 0.14].map((y) => (
          <mesh key={y} position={[0, y, 0.48]} material={mats.gold}>
            <boxGeometry args={[0.2, 0.014, 0.012]} />
          </mesh>
        ))}
      </group>

      {/* خط إضاءة هندسي على الجدار خلف الشاشات */}
      <group position={[0, 1.02, -1.43]}>
        <mesh position-x={-1.25} material={led}>
          <boxGeometry args={[1.3, 0.018, 0.012]} />
        </mesh>
        <mesh position={[-0.47, 0.13, 0]} rotation-z={0.86} material={led}>
          <boxGeometry args={[0.36, 0.018, 0.012]} />
        </mesh>
        <mesh position={[0.4, 0.27, 0]} material={ledWarm}>
          <boxGeometry args={[1.52, 0.018, 0.012]} />
        </mesh>
        <mesh position={[1.28, 0.13, 0]} rotation-z={-0.86} material={ledWarm}>
          <boxGeometry args={[0.36, 0.018, 0.012]} />
        </mesh>
        <mesh position-x={1.75} material={ledWarm}>
          <boxGeometry args={[0.7, 0.018, 0.012]} />
        </mesh>
      </group>

      {/* ثلاث شاشات */}
      <group position={[0, top, -0.3]}>
        <mesh position-y={0.01} material={mats.metalDark} castShadow>
          <cylinderGeometry args={[0.2, 0.22, 0.02, 32]} />
        </mesh>
        <mesh position-y={0.17} material={mats.metalDark}>
          <boxGeometry args={[0.06, 0.32, 0.04]} />
        </mesh>
        <mesh position={[0, 0.5, -0.04]} material={mats.metalDark}>
          <boxGeometry args={[2.5, 0.05, 0.03]} />
        </mesh>
        <mesh position-y={0.72} material={mats.metalDark} castShadow>
          <boxGeometry args={[1.66, 0.96, 0.05]} />
        </mesh>
        <mesh position={[0, 0.72, 0.027]} material={screenMat}>
          <planeGeometry args={[1.6, 0.9]} />
        </mesh>
        {/* شريط إضاءة أعلى الشاشة الوسطى */}
        <mesh position={[0, 1.225, 0.03]} material={ledWarm}>
          <boxGeometry args={[0.7, 0.02, 0.03]} />
        </mesh>
        {[-1, 1].map((s, i) => (
          <group key={s} position={[s * 1.28, 0.72, 0.25]} rotation-y={-s * 0.52}>
            <mesh material={mats.metalDark} castShadow>
              <boxGeometry args={[1.04, 0.62, 0.045]} />
            </mesh>
            <mesh position-z={0.024} material={sideMats[i]}>
              <planeGeometry args={[1.0, 0.57]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* سطح المكتب: حصيرة، كيبورد وماوس مضيئان */}
      <mesh position={[0.05, top + 0.004, 0.3]} material={mats.metalDark} receiveShadow>
        <boxGeometry args={[1.5, 0.008, 0.52]} />
      </mesh>
      <mesh position={[0.05, top + 0.006, 0.565]} material={ledRed}>
        <boxGeometry args={[1.5, 0.006, 0.008]} />
      </mesh>
      <group position={[-0.1, top + 0.01, 0.3]}>
        <mesh position-y={0.012} material={mats.metalDark} castShadow>
          <boxGeometry args={[0.56, 0.024, 0.2]} />
        </mesh>
        <mesh position-y={0.0255} rotation-x={-Math.PI / 2} material={keysMat}>
          <planeGeometry args={[0.53, 0.175]} />
        </mesh>
        <mesh position={[0, 0.004, 0.103]} material={led}>
          <boxGeometry args={[0.54, 0.008, 0.006]} />
        </mesh>
      </group>
      <group position={[0.46, top + 0.01, 0.32]}>
        <mesh position-y={0.016} scale={[1, 0.55, 1.6]} material={mats.metalDark} castShadow>
          <sphereGeometry args={[0.04, 14, 10]} />
        </mesh>
        <mesh position={[0, 0.012, 0.0]} scale={[1, 1, 1.55]} rotation-x={Math.PI / 2} material={ledWarm}>
          <torusGeometry args={[0.04, 0.004, 6, 20]} />
        </mesh>
        <mesh position={[0, 0.036, -0.03]} material={led}>
          <boxGeometry args={[0.008, 0.006, 0.03]} />
        </mesh>
      </group>

      {/* حاسوب الألعاب على طرف المكتب */}
      {/* في الزاوية الأمامية اليمنى ومائل نحو الزائر، فلا تحجبه الشاشة الجانبية */}
      <group position={[2.0, top + 0.36, 0.3]} rotation-y={-0.28}>
        <GamingPC position={[0, 0, 0]} scale={1.22} />
      </group>

      {/* سماعة على حامل */}
      <group position={[-1.3, top, 0.15]}>
        <mesh position-y={0.012} material={mats.metalDark}>
          <cylinderGeometry args={[0.07, 0.08, 0.024, 16]} />
        </mesh>
        <mesh position-y={0.17} material={mats.gold}>
          <cylinderGeometry args={[0.01, 0.01, 0.3, 8]} />
        </mesh>
        <mesh position-y={0.33} rotation-y={Math.PI / 2} material={mats.metalDark}>
          <torusGeometry args={[0.09, 0.014, 8, 20, Math.PI]} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s} position={[0, 0.31, s * 0.09]}>
            <mesh rotation-x={Math.PI / 2} material={mats.metalDark} castShadow>
              <cylinderGeometry args={[0.045, 0.045, 0.035, 14]} />
            </mesh>
            <mesh position-z={s * 0.019} rotation-x={Math.PI / 2} material={s === 1 ? led : ledWarm}>
              <torusGeometry args={[0.032, 0.004, 6, 16]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* كوب، نبتة، ومصباح المكتب */}
      <mesh position={[-0.62, top + 0.06, 0.42]} material={mats.stoneLight} castShadow>
        <cylinderGeometry args={[0.045, 0.038, 0.11, 16]} />
      </mesh>
      <group position={[-2.0, top, -0.38]}>
        <mesh position-y={0.09} material={mats.stoneLight} castShadow>
          <cylinderGeometry args={[0.1, 0.075, 0.18, 8]} />
        </mesh>
        <mesh position-y={0.34} material={mats.foliage} castShadow>
          <icosahedronGeometry args={[0.19, 0]} />
        </mesh>
        <mesh position={[0.07, 0.5, 0.03]} material={mats.foliage}>
          <icosahedronGeometry args={[0.11, 0]} />
        </mesh>
      </group>
      <group position={[-1.8, top, 0.0]}>
        <mesh position-y={0.01} material={mats.gold}>
          <cylinderGeometry args={[0.09, 0.1, 0.02, 20]} />
        </mesh>
        <mesh position-y={0.26} material={mats.gold}>
          <cylinderGeometry args={[0.011, 0.011, 0.52, 8]} />
        </mesh>
        <mesh position={[0.11, 0.52, 0.05]} rotation-z={0.5} material={mats.gold}>
          <coneGeometry args={[0.12, 0.18, 20, 1, true]} />
        </mesh>
        <mesh position={[0.13, 0.48, 0.05]} material={mats.bulb}>
          <sphereGeometry args={[0.042, 12, 12]} />
        </mesh>
        <pointLight position={[0.2, 0.4, 0.1]} color={wheat.light} intensity={5} distance={4.5} decay={2} userData={lampLight} />
      </group>

      {/* خزانتا الرفوف على طرفي المكتب */}
      <ShelfTower position={[-2.9, 0, -0.9]} seed={0} />
      <ShelfTower position={[2.88, 0, -0.9]} seed={3} />

      <GamingChair position={[-1.75, 0, 1.45]} rotationY={0.95} />
    </group>
  );
}
