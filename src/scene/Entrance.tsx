import { useEffect, useMemo } from 'react';
import { Stars } from '@react-three/drei';
import { BoxGeometry, BufferGeometry, ExtrudeGeometry, MeshBasicMaterial, Shape } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { half, room, vestibule } from '../config/room';
import { canvasFont, palette } from '../config/tokens';
import { profile } from '../data/profile';
import { loadEagle, ltr, makeTexture, redraw, rtl } from '../lib/canvas';
import { LatticePanel, Planter } from './Decor';
import { archedWallShape } from './Environment';
import { useStore } from '../store/useStore';
import { lamp } from './Lighting';
import { mats } from './materials';

const { wall: T, door, groundY: GY, facadeHeight: FH } = room;
const faceZ = half.z + T;
const innerZ = half.z - vestibule.depth;

/**
 * إطار الباب بأسلوب «الأبلق» (تناوب الحجر الفاتح والداكن) المعروف في العمارة الدمشقية.
 * تُدمج القطع في مجسمين فقط (واحد لكل لون) لتقليل Draw Calls.
 */
function useAblaq() {
  return useMemo(() => {
    const light: BufferGeometry[] = [];
    const dark: BufferGeometry[] = [];
    const rIn = door.width / 2;
    const rOut = rIn + 0.56;
    const depth = 0.14;
    const count = 13;
    for (let i = 0; i < count; i++) {
      const a0 = (Math.PI * i) / count;
      const a1 = (Math.PI * (i + 1)) / count;
      const shape = new Shape();
      shape.absarc(0, 0, rOut, a0, a1, false);
      shape.absarc(0, 0, rIn, a1, a0, true);
      shape.closePath();
      const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
      g.translate(0, door.straight, 0);
      (i % 2 === 0 ? light : dark).push(g);
    }
    const rows = 6;
    const blockH = (door.straight - GY) / rows;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < rows; i++) {
        // BoxGeometry مفهرسة و ExtrudeGeometry غير مفهرسة: نوحّدهما قبل الدمج
        const g = new BoxGeometry(0.56, blockH, depth).toNonIndexed();
        g.translate(side * (rIn + 0.28), GY + blockH * (i + 0.5), depth / 2);
        (i % 2 === 0 ? dark : light).push(g);
      }
    }
    return { light: mergeGeometries(light), dark: mergeGeometries(dark) };
  }, []);
}

export function Entrance() {
  const ablaq = useAblaq();
  const light = useStore((s) => s.theme === 'light');
  const innerArch = useMemo(
    () =>
      new ExtrudeGeometry(archedWallShape(vestibule.halfWidth, 0, vestibule.height), {
        depth: vestibule.wall,
        bevelEnabled: false,
        curveSegments: 32,
      }),
    [],
  );
  // شعار النسر في منتصف لوحة الواجهة، بين الاسم والاختصاص
  const eagle = useMemo(() => new MeshBasicMaterial({ map: makeTexture(384, 384, () => {}), transparent: true, toneMapped: false }), []);
  useEffect(() => {
    let alive = true;
    loadEagle().then((img) => {
      if (alive && img && eagle.map) redraw(eagle.map as ReturnType<typeof makeTexture>, (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h));
    });
    return () => {
      alive = false;
    };
  }, [eagle]);
  const sign = useMemo(
    () =>
      new MeshBasicMaterial({
        toneMapped: false,
        transparent: true,
        map: makeTexture(1600, 260, (ctx, w, h) => {
          ctx.strokeStyle = light ? palette.wheat.deep : palette.wheat.base;
          ctx.lineWidth = 5;
          rtl(ctx);
          // على الجص الفاتح يُكتب الاسم بالأخضر الداكن، وعلى الجدار الأخضر بالقمحي الفاتح
          ctx.fillStyle = light ? palette.forest.deep : palette.wheat.light;
          ctx.font = canvasFont(700, 104);
          // الاسم والمسمى يلاصقان النسر من الجانبين على محور أفقي واحد
          const gap = 170;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(profile.name, w / 2 + gap, h / 2 + 8, w / 2 - gap - 20);
          ltr(ctx);
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = light ? palette.forest.base : palette.wheat.base;
          ctx.font = canvasFont(500, 54);
          ctx.fillText(profile.roleLatin.toUpperCase(), w / 2 - gap, h / 2 + 4, w / 2 - gap - 20);
        }),
      }),
    [light],
  );
  const sideLength = vestibule.depth - vestibule.wall;
  const courseWidth = half.x + T - 2.2;

  return (
    <group>
      <Stars radius={70} depth={30} count={900} factor={3} saturation={0} fade speed={0.4} />

      {/* الأرض الخارجية والممر */}
      <mesh rotation-x={-Math.PI / 2} position={[0, GY, 20]} material={mats.ground} receiveShadow>
        <planeGeometry args={[120, 80]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, GY + 0.01, faceZ + 12]} material={mats.stoneDark} receiveShadow>
        <planeGeometry args={[3.4, 22]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.72, GY + 0.02, faceZ + 12]} material={mats.glowGold}>
          <boxGeometry args={[0.03, 0.02, 22]} />
        </mesh>
      ))}
      {/* فواصل بلاط الممر تعطي إحساساً بالمسافة أثناء الاقتراب */}
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} position={[0, GY + 0.014, faceZ + 2.4 + i * 2]} material={mats.goldMatte}>
          <boxGeometry args={[3.4, 0.006, 0.03]} />
        </mesh>
      ))}

      {/* العتبة والدرجات */}
      <mesh position={[0, GY / 2, half.z + T / 2]} material={mats.stoneLight} receiveShadow>
        <boxGeometry args={[door.width, -GY, T + 0.02]} />
      </mesh>
      <mesh position={[0, GY / 2, faceZ + 0.4]} material={mats.stoneLight} receiveShadow castShadow>
        <boxGeometry args={[4.6, -GY, 0.8]} />
      </mesh>
      <mesh position={[0, GY * 0.75, faceZ + 1.1]} material={mats.stoneLight} receiveShadow castShadow>
        <boxGeometry args={[5.2, -GY / 2, 0.6]} />
      </mesh>

      {/* الأبلق الخارجي */}
      <group position-z={faceZ}>
        <mesh geometry={ablaq.light} material={mats.stoneLight} castShadow />
        <mesh geometry={ablaq.dark} material={mats.stoneDark} castShadow />
      </group>

      {/* لوحة الاسم والإفريز */}
      <mesh position={[0, FH - 0.7, faceZ + 0.01]} material={sign}>
        <planeGeometry args={[5.6, 0.91]} />
      </mesh>
      <mesh position={[0, FH - 0.7, faceZ + 0.014]} material={eagle}>
        <planeGeometry args={[0.6, 0.6]} />
      </mesh>
      <mesh position={[0, FH - 0.06, faceZ + 0.05]} material={mats.gold}>
        <boxGeometry args={[room.width + T * 2 + 0.1, 0.12, 0.14]} />
      </mesh>
      <mesh position={[0, FH - 1.22, faceZ + 0.02]} material={mats.glowGold}>
        <boxGeometry args={[room.width + T * 2, 0.03, 0.03]} />
      </mesh>

      {/* قاعدة حجرية وأكتاف زاوية تمنح الواجهة ثقلاً */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * (2.2 + courseWidth / 2), GY + 0.28, faceZ + 0.05]} material={mats.umberDeep} receiveShadow>
            <boxGeometry args={[courseWidth, 0.56, 0.1]} />
          </mesh>
          <mesh position={[s * (half.x + T - 0.25), (FH + GY) / 2, faceZ + 0.09]} material={mats.wallDark} castShadow>
            <boxGeometry args={[0.5, FH - GY, 0.18]} />
          </mesh>
          <Planter position={[s * 3.45, GY, faceZ + 0.75]} />
        </group>
      ))}

      {/* نوافذ مشربية مضيئة وفوانيس */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <LatticePanel position={[s * 5.6, 2.6, faceZ]} width={2.4} height={3.6} glow="wheat" />
          <group position={[s * 2.95, 3.1, faceZ + 0.16]}>
            <mesh position-y={0.3} material={mats.gold}>
              <boxGeometry args={[0.06, 0.1, 0.3]} />
            </mesh>
            <mesh material={mats.gold}>
              <boxGeometry args={[0.22, 0.5, 0.22]} />
            </mesh>
            <mesh material={mats.bulb}>
              <boxGeometry args={[0.16, 0.38, 0.24]} />
            </mesh>
            <pointLight color={palette.wheat.light} intensity={9} distance={10} decay={2} position-z={0.3} userData={lamp} />
          </group>
        </group>
      ))}

      {/* ───── الدهليز: ممر مقوّس ثانٍ داخل القاعة يمنح الدخول عمقاً ───── */}
      <mesh geometry={innerArch} position-z={innerZ} material={mats.wallExtruded} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (vestibule.halfWidth - vestibule.wall / 2), vestibule.height / 2, half.z - sideLength / 2]} material={mats.umberDeep} castShadow receiveShadow>
          <boxGeometry args={[vestibule.wall, vestibule.height, sideLength]} />
        </mesh>
      ))}
      <mesh position={[0, vestibule.height + 0.05, half.z - vestibule.depth / 2]} material={mats.wallDark} castShadow>
        <boxGeometry args={[vestibule.halfWidth * 2, 0.1, vestibule.depth]} />
      </mesh>
      <mesh position={[0, vestibule.height + 0.02, innerZ - 0.03]} material={mats.gold}>
        <boxGeometry args={[vestibule.halfWidth * 2 + 0.08, 0.08, 0.08]} />
      </mesh>
      {/* أبلق القوس الداخلي (يُرى من داخل القاعة) */}
      <group position-z={innerZ} rotation-y={Math.PI}>
        <mesh geometry={ablaq.light} material={mats.stoneLight} castShadow />
        <mesh geometry={ablaq.dark} material={mats.stoneDark} castShadow />
      </group>
      {/* فانوس معلّق في الدهليز */}
      <group position={[0, 0, half.z - vestibule.depth / 2 + 0.1]}>
        <mesh position-y={(vestibule.height + 3.75) / 2} material={mats.gold}>
          <cylinderGeometry args={[0.008, 0.008, vestibule.height - 3.75, 6]} />
        </mesh>
        <mesh position-y={3.55} material={mats.bulb}>
          <octahedronGeometry args={[0.13]} />
        </mesh>
        <mesh position-y={3.55} rotation-y={Math.PI / 4}>
          <octahedronGeometry args={[0.2]} />
          <meshBasicMaterial color={palette.wheat.base} wireframe toneMapped={false} />
        </mesh>
        <pointLight position-y={3.4} color={palette.wheat.light} intensity={5} distance={7} decay={2} userData={lamp} />
      </group>
    </group>
  );
}
