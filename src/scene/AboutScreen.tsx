import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, MathUtils, MeshBasicMaterial, type Mesh } from 'three';
import { anchors } from '../config/room';
import { canvasFont, palette } from '../config/tokens';
import { profile } from '../data/profile';
import { drawLattice, loadEagle, ltr, makeTexture, redraw, roundRect, rtl, star8Path, wrapText } from '../lib/canvas';
import { useStore } from '../store/useStore';
import { brightness, mats } from './materials';

const { forest, wheat, charcoal } = palette;
const { x, y, z, w, h } = anchors.about;
const far = brightness(0.3);
const near = brightness(1);

function drawAbout(ctx: CanvasRenderingContext2D, cw: number, ch: number, eagle?: HTMLImageElement | null) {
  const g = ctx.createLinearGradient(0, 0, cw, ch);
  g.addColorStop(0, forest.base);
  g.addColorStop(0.55, forest.deep);
  g.addColorStop(1, forest.deep);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
  ctx.globalAlpha = 0.07;
  drawLattice(ctx, cw, ch, 200, wheat.light, 3);
  ctx.globalAlpha = 1;

  // عمود الصورة الرمزية (يسار)
  const ax = 300;
  const ay = 390;
  ctx.fillStyle = forest.base;
  ctx.beginPath();
  ctx.arc(ax, ay, 170, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = wheat.base;
  ctx.lineWidth = 5;
  star8Path(ctx, ax, ay, 232);
  ctx.fillStyle = wheat.light;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (eagle) {
    // الشعار: نسر الهوية داخل الدائرة (الحرف يظهر فقط إلى أن يُحمَّل الشعار)
    const size = 250;
    ctx.drawImage(eagle, ax - size / 2, ay - size / 2, size, size);
  } else {
    ctx.font = canvasFont(700, 170);
    ctx.fillText(profile.monogram, ax, ay + 6);
  }
  ctx.font = canvasFont(500, 34);
  const chipW = ctx.measureText(profile.available).width + 90;
  ctx.fillStyle = 'rgba(66,129,119,0.3)';
  roundRect(ctx, ax - chipW / 2, 706, chipW, 68, 34);
  ctx.fill();
  ctx.fillStyle = forest.light;
  ctx.beginPath();
  ctx.arc(ax + chipW / 2 - 34, 740, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = wheat.light;
  ctx.fillText(profile.available, ax - 14, 742);

  // عمود النص (يمين)
  const right = cw - 90;
  const textW = cw - 700;
  rtl(ctx);
  ctx.fillStyle = wheat.base;
  ctx.font = canvasFont(500, 46);
  ctx.fillText('من أنا', right, 130);
  ctx.fillRect(right - 150, 152, 150, 4);
  ctx.fillStyle = charcoal.white;
  ctx.font = canvasFont(700, 128);
  ctx.fillText(profile.name, right, 264, textW);
  ctx.fillStyle = wheat.base;
  ctx.font = canvasFont(500, 58);
  ctx.fillText(profile.role, right, 382, textW);
  ctx.fillStyle = 'rgba(237,235,224,0.86)';
  ctx.font = canvasFont(400, 47);
  wrapText(ctx, profile.bio, right, 474, textW, 72, 4);

  // الإحصاءات
  const statW = textW / profile.stats.length;
  profile.stats.forEach((stat, i) => {
    // كل إحصاء موسَّط داخل عموده: الخط والرقم والتسمية على محور واحد
    const colW = statW - 30;
    const cx = right - i * statW - colW / 2;
    ctx.fillStyle = 'rgba(185,167,121,0.35)';
    ctx.fillRect(cx - colW / 2, 772, colW, 2);
    ltr(ctx);
    ctx.textAlign = 'center';
    ctx.fillStyle = wheat.light;
    ctx.font = canvasFont(700, 88);
    ctx.fillText(stat.value, cx, 880);
    rtl(ctx);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(237,235,224,0.7)';
    ctx.font = canvasFont(400, 36);
    ctx.fillText(stat.label, cx, 934, colW - 20);
  });
}

/** شاشة «من أنا» على الجدار الغربي: تزداد سطوعاً كلما اقتربت الكاميرا، مع خط مسح ضوئي هادئ. */
export function AboutScreen() {
  const scan = useRef<Mesh>(null);
  const texture = useMemo(() => makeTexture(1700, 1000, (ctx, w, h) => drawAbout(ctx, w, h)), []);
  useEffect(() => {
    let alive = true;
    loadEagle().then((img) => {
      if (alive && img) redraw(texture, (ctx, w, h) => drawAbout(ctx, w, h, img));
    });
    return () => {
      alive = false;
    };
  }, [texture]);
  const screenMat = useMemo(
    () => new MeshBasicMaterial({ map: texture, toneMapped: false, color: far }),
    [texture],
  );
  const scanMat = useMemo(
    () => new MeshBasicMaterial({ color: wheat.light, transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false }),
    [],
  );

  useFrame((state, dt) => {
    const d = state.camera.position.distanceTo(scan.current!.parent!.position);
    const proximity = 1 - MathUtils.smoothstep(d, 4.5, 11);
    screenMat.color.lerp(proximity > 0.5 ? near : far, 1 - Math.exp(-dt * 3));
    if (useStore.getState().reducedMotion) {
      scanMat.opacity = 0;
      return;
    }
    scan.current!.position.y = ((state.clock.elapsedTime * 0.22) % 1) * h - h / 2;
    scanMat.opacity = 0.03 + proximity * 0.09;
  });

  return (
    <group position={[x, y, z]} rotation-y={Math.PI / 2}>
      <mesh position-z={-0.03} material={mats.gold} castShadow>
        <boxGeometry args={[w + 0.2, h + 0.2, 0.06]} />
      </mesh>
      <mesh material={mats.metalDark}>
        <boxGeometry args={[w + 0.1, h + 0.1, 0.08]} />
      </mesh>
      <mesh position-z={0.045} material={screenMat}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <mesh ref={scan} position-z={0.05} material={scanMat}>
        <planeGeometry args={[w, 0.05]} />
      </mesh>
      {/* رفّ سفلي مضيء */}
      <mesh position={[0, -h / 2 - 0.22, 0.03]} material={mats.glowGold}>
        <boxGeometry args={[w * 0.6, 0.025, 0.025]} />
      </mesh>
    </group>
  );
}
