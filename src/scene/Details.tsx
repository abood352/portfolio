import { useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Group, MathUtils } from 'three';
import { half, room, vestibule } from '../config/room';
import { motion } from '../store/useStore';
import { motionReduced } from '../lib/motion';
import { mats } from './materials';

/**
 * طبقة التفاصيل: عناصر صغيرة تُغني القاعة دون أن تزحمها أو تعترض مسار الكاميرا.
 * كلها مجسمات بسيطة بخامات مشتركة، ومواضعها مشتقة من مخطط الغرفة في config/room.ts.
 */

const H = room.height;
const faceZ = half.z + room.wall;

/** سجادة ممر من الدهليز نحو البحرة. */
function Runner() {
  const z0 = half.z - vestibule.depth - 0.25;
  const length = 3.4;
  return (
    <group position={[0, 0.006, z0 - length / 2]}>
      <mesh rotation-x={-Math.PI / 2} material={mats.umberDeep} receiveShadow>
        <planeGeometry args={[2.2, length]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.96, 0.002, 0]} rotation-x={-Math.PI / 2} material={mats.goldMatte}>
          <planeGeometry args={[0.05, length - 0.3]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.002, s * (length / 2 - 0.15)]} rotation-x={-Math.PI / 2} material={mats.goldMatte}>
          <planeGeometry args={[1.97, 0.05]} />
        </mesh>
      ))}
    </group>
  );
}

/** مصراعان بمفصلات: التمرير يفتحهما عند الاقتراب ويغلقهما بعد العبور. */
function DoorLeaves() {
  const height = room.door.straight + 0.5;
  const width = room.door.width / 2 - 0.04;
  const hinges = useRef<(Group | null)[]>([]);
  const opening = useRef(0);
  const manual = useRef<{ open: boolean; scroll: number } | null>(null);
  useFrame(({ camera }, dt) => {
    if (manual.current && Math.abs(motion.scroll - manual.current.scroll) > 0.003) manual.current = null;
    const automatic = (1 - MathUtils.smoothstep(camera.position.z, faceZ + 2, faceZ + 6))
      * MathUtils.smoothstep(camera.position.z, faceZ - 3.5, faceZ - 1.5);
    const target = manual.current ? Number(manual.current.open) : automatic;
    opening.current = motionReduced() ? target : MathUtils.damp(opening.current, target, 5, Math.min(dt, 0.1));
    hinges.current.forEach((hinge, index) => {
      if (hinge) hinge.rotation.y = (index === 0 ? -1 : 1) * opening.current * Math.PI * 0.47;
    });
  });
  const toggle = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    manual.current = { open: !(manual.current?.open ?? opening.current > 0.5), scroll: motion.scroll };
  };
  const hover = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    document.body.style.cursor = 'pointer';
  };
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} ref={(group) => { hinges.current[s === -1 ? 0 : 1] = group; }} position={[s * width, 0, faceZ + 0.07]}>
          <mesh position={[-s * width / 2, (height + room.groundY) / 2, 0]} material={mats.umberDeep} castShadow receiveShadow>
            <boxGeometry args={[width, height - room.groundY, 0.09]} />
          </mesh>
          {[0.6, 1.5, 2.4].map((y) => (
            <mesh key={y} position={[-s * width / 2, y, 0]} material={mats.gold}>
              <boxGeometry args={[width - 0.10, 0.055, 0.104]} />
            </mesh>
          ))}
          {[-1, 1].map((face) => (
            <group key={face} position={[-s * (width - 0.22), 1.25, face * 0.065]} onClick={toggle} onPointerOver={hover} onPointerOut={() => { document.body.style.cursor = ''; }}>
              <mesh material={mats.gold}>
                <boxGeometry args={[0.16, 0.24, 0.015]} />
              </mesh>
              <mesh position={[0, 0.025, face * 0.027]} material={mats.gold}>
                <torusGeometry args={[0.07, 0.014, 10, 24]} />
              </mesh>
              <mesh position={[0, -0.057, face * 0.011]} material={mats.metalDark}>
                <circleGeometry args={[0.013, 16]} />
              </mesh>
              <mesh position={[0, -0.079, face * 0.013]} material={mats.metalDark}>
                <boxGeometry args={[0.012, 0.032, 0.002]} />
              </mesh>
              {/* مساحة لمس أوسع من الحلقة؛ تعمل من داخل الباب وخارجه. */}
              <mesh>
                <boxGeometry args={[0.34, 0.38, 0.14]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

/** شرفات تتوّج الواجهة. */
function Merlons() {
  const span = room.width + room.wall * 2;
  const count = 13;
  const step = span / count;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} position={[-span / 2 + step * (i + 0.5), room.facadeHeight + 0.2, half.z + room.wall / 2]} material={mats.wall} castShadow>
          <boxGeometry args={[step * 0.55, 0.4, room.wall + 0.06]} />
        </mesh>
      ))}
    </>
  );
}

/** زهرات ذهبية عند تقاطع عوارض السقف. */
function CeilingBosses({ beams }: { beams: number[] }) {
  return (
    <>
      {beams.flatMap((z) =>
        [-2.7, 2.7].map((x) => (
          <mesh key={`${x}-${z}`} position={[x, H - 0.3, z]} rotation-y={Math.PI / 4} material={mats.gold}>
            <octahedronGeometry args={[0.13]} />
          </mesh>
        )),
      )}
    </>
  );
}

export function Details() {
  return (
    <group>
      <Runner />
      <CeilingBosses beams={[-8.2, -5.6, -3, -0.6, 5.6, 8]} />
      <DoorLeaves />
      <Merlons />
    </group>
  );
}
