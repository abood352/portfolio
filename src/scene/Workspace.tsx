import { useEffect, useMemo } from 'react';
import { MeshBasicMaterial } from 'three';
import { anchors, platform } from '../config/room';
import { canvasFont, palette } from '../config/tokens';
import { projects } from '../data/projects';
import { categoryLabels, skills } from '../data/skills';
import { ltr, makeTexture, redraw, roundRect, rtl, wrapText } from '../lib/canvas';
import { useStore } from '../store/useStore';
import { Blob } from './Decor';
import { lamp as lampLight } from './Lighting';
import { mats } from './materials';
import { categoryColors } from './SkillsBoard';
import { useThemeTrigger } from './ThemeSwitch';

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
export function Workspace() {
  const hoveredSkill = useStore((s) => s.hoveredSkill);
  const lamp = useThemeTrigger();
  const texture = useMemo(() => makeTexture(1280, 720, (ctx, w, h) => drawMonitor(ctx, w, h, null)), []);
  const screenMat = useMemo(() => new MeshBasicMaterial({ map: texture, toneMapped: false }), [texture]);
  useEffect(() => {
    redraw(texture, (ctx, w, h) => drawMonitor(ctx, w, h, hoveredSkill));
  }, [hoveredSkill, texture]);

  return (
    <group position={[anchors.desk.x, platform.height, anchors.desk.z]} rotation-y={-Math.PI / 2}>
      {/* سجادة وظلال تلامس */}
      <mesh position={[0, 0.006, 0.45]} rotation-x={-Math.PI / 2} material={mats.umberDeep} receiveShadow>
        <planeGeometry args={[4.2, 2.5]} />
      </mesh>
      <Blob position={[0, 0.012, 0]} size={[3.8, 2]} />
      <Blob position={[-1.05, 0.013, 1.3]} size={[1.1, 1.1]} />
      {/* سطح المكتب والقوائم */}
      <mesh position-y={0.76} material={mats.wallDark} castShadow receiveShadow>
        <boxGeometry args={[3, 0.06, 1.25]} />
      </mesh>
      <mesh position={[0, 0.725, 0.61]} material={mats.gold}>
        <boxGeometry args={[3, 0.02, 0.03]} />
      </mesh>
      {[-1.38, 1.38].map((x) => (
        <mesh key={x} position={[x, 0.365, 0]} material={mats.metalDark} castShadow>
          <boxGeometry args={[0.06, 0.73, 1.1]} />
        </mesh>
      ))}
      <mesh position={[0, 0.45, -0.52]} material={mats.metalDark}>
        <boxGeometry args={[2.7, 0.5, 0.03]} />
      </mesh>

      {/* الشاشة */}
      <group position={[0, 0.79, -0.28]}>
        <mesh position-y={0.01} material={mats.metalDark} castShadow>
          <cylinderGeometry args={[0.2, 0.22, 0.02, 32]} />
        </mesh>
        <mesh position-y={0.17} material={mats.metalDark}>
          <boxGeometry args={[0.06, 0.32, 0.04]} />
        </mesh>
        <mesh position-y={0.72} material={mats.metalDark} castShadow>
          <boxGeometry args={[1.66, 0.96, 0.05]} />
        </mesh>
        <mesh position={[0, 0.72, 0.027]} material={screenMat}>
          <planeGeometry args={[1.6, 0.9]} />
        </mesh>
        <mesh position={[0, 0.225, 0.03]} material={mats.glowGold}>
          <boxGeometry args={[0.5, 0.012, 0.012]} />
        </mesh>
      </group>

      {/* لوحة المفاتيح والفأرة */}
      <mesh position={[-0.05, 0.802, 0.3]} material={mats.metalDark} castShadow>
        <boxGeometry args={[0.72, 0.024, 0.24]} />
      </mesh>
      <mesh position={[-0.05, 0.816, 0.3]} material={mats.goldMatte}>
        <boxGeometry args={[0.66, 0.006, 0.18]} />
      </mesh>
      <mesh position={[0.52, 0.805, 0.32]} material={mats.metalDark}>
        <boxGeometry args={[0.1, 0.03, 0.16]} />
      </mesh>

      {/* حاسوب محمول مفتوح */}
      <group position={[-0.98, 0.79, 0.02]} rotation-y={0.45}>
        <mesh position-y={0.01} material={mats.metalDark} castShadow>
          <boxGeometry args={[0.44, 0.018, 0.3]} />
        </mesh>
        <group position={[0, 0.02, -0.15]} rotation-x={-0.3}>
          <mesh position-y={0.15} material={mats.metalDark} castShadow>
            <boxGeometry args={[0.44, 0.3, 0.014]} />
          </mesh>
          <mesh position={[0, 0.15, 0.008]} material={mats.glowForest}>
            <planeGeometry args={[0.4, 0.26]} />
          </mesh>
        </group>
      </group>

      {/* كتب ونبتة */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[1.15 - i * 0.015, 0.81 + i * 0.045, 0.32]} rotation-y={0.1 * (i - 1)} material={[mats.umber, mats.goldMatte, mats.wallDark][i]} castShadow>
          <boxGeometry args={[0.3 - i * 0.03, 0.04, 0.22]} />
        </mesh>
      ))}
      <group position={[-1.28, 0.79, -0.36]}>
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

      {/* دفتر وكوب */}
      <mesh position={[0.6, 0.8, 0.05]} rotation-y={-0.15} material={mats.umber} castShadow>
        <boxGeometry args={[0.2, 0.02, 0.28]} />
      </mesh>
      <mesh position={[0.95, 0.85, 0.05]} material={mats.stoneLight} castShadow>
        <cylinderGeometry args={[0.055, 0.045, 0.12, 20]} />
      </mesh>

      {/* مصباح المكتب */}
      <group position={[1.2, 0.79, -0.35]} scale={lamp.hovered ? 1.08 : 1}>
        {/* النقر على المصباح يبدّل الثيم (منطقة نقر شفافة تغطيه) */}
        <mesh position={[-0.06, 0.36, 0.04]} {...lamp.handlers}>
          <boxGeometry args={[0.44, 0.78, 0.36]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <mesh position-y={0.01} material={mats.gold}>
          <cylinderGeometry args={[0.1, 0.11, 0.02, 24]} />
        </mesh>
        <mesh position-y={0.3} material={mats.gold}>
          <cylinderGeometry args={[0.012, 0.012, 0.6, 8]} />
        </mesh>
        <mesh position={[-0.12, 0.6, 0.06]} rotation-z={-0.5} material={mats.gold}>
          <coneGeometry args={[0.13, 0.2, 24, 1, true]} />
        </mesh>
        <mesh position={[-0.14, 0.55, 0.06]} material={mats.bulb}>
          <sphereGeometry args={[0.045, 12, 12]} />
        </mesh>
        <pointLight position={[-0.2, 0.45, 0.1]} color={wheat.light} intensity={5} distance={4.5} decay={2} userData={lampLight} />
      </group>

      {/* وحدة الحاسوب تحت المكتب */}
      <group position={[1.05, 0.26, -0.1]}>
        <mesh material={mats.metalDark} castShadow>
          <boxGeometry args={[0.24, 0.5, 0.52]} />
        </mesh>
        <mesh position={[0, 0, 0.262]} material={mats.glowForest}>
          <boxGeometry args={[0.02, 0.38, 0.006]} />
        </mesh>
      </group>

      {/* الكرسي */}
      <group position={[-1.05, 0, 1.3]} rotation-y={0.55}>
        <mesh position-y={0.5} material={mats.umber} castShadow>
          <boxGeometry args={[0.56, 0.09, 0.54]} />
        </mesh>
        <mesh position={[0, 0.9, 0.26]} rotation-x={0.12} material={mats.umber} castShadow>
          <boxGeometry args={[0.54, 0.68, 0.07]} />
        </mesh>
        <mesh position-y={0.26} material={mats.gold}>
          <cylinderGeometry args={[0.03, 0.03, 0.44, 12]} />
        </mesh>
        <mesh position-y={0.03} material={mats.gold} castShadow>
          <cylinderGeometry args={[0.3, 0.32, 0.03, 5]} />
        </mesh>
      </group>
    </group>
  );
}
