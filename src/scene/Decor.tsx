import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { AdditiveBlending, DoubleSide, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { fountain, room, skylight } from '../config/room';
import { palette } from '../config/tokens';
import { fadeTexture, glowTexture, latticeTexture } from '../lib/canvas';
import { useStore } from '../store/useStore';
import { mats } from './materials';
import { sceneLook } from './theme';

interface LatticeProps {
  position: [number, number, number];
  rotationY?: number;
  width: number;
  height: number;
  /** لون الإضاءة الخلفية */
  glow?: 'forest' | 'wheat';
}

/** لوح مشربية بإضاءة خلفية: شبكة ذهبية مفرّغة أمام سطح مضيء. */
export function LatticePanel({ position, rotationY = 0, width, height, glow = 'forest' }: LatticeProps) {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        map: latticeTexture(Math.round(width / 0.55), Math.round(height / 0.55)),
        color: palette.wheat.base,
        metalness: 0.75,
        roughness: 0.35,
        alphaTest: 0.5,
      }),
    [width, height],
  );
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position-z={0.025} material={mats.gold} castShadow>
        <boxGeometry args={[width + 0.16, height + 0.16, 0.05]} />
      </mesh>
      <mesh position-z={0.056} material={glow === 'forest' ? mats.glowForest : mats.glowGold}>
        <planeGeometry args={[width, height]} />
      </mesh>
      <mesh position-z={0.11} material={material}>
        <planeGeometry args={[width, height]} />
      </mesh>
    </group>
  );
}

const blobMaterial = new MeshBasicMaterial({
  map: null,
  color: palette.charcoal.deep,
  transparent: true,
  opacity: 0.62,
  depthWrite: false,
});

/** ظل تلامس ناعم تحت الأثاث: يثبّت المجسمات على الأرض بتكلفة شبه معدومة. */
export function Blob({ position, size }: { position: [number, number, number]; size: [number, number] }) {
  blobMaterial.map ??= glowTexture();
  return (
    <mesh position={position} rotation-x={-Math.PI / 2} material={blobMaterial} renderOrder={1}>
      <planeGeometry args={size} />
    </mesh>
  );
}

/** قاعدة حجرية تحمل مجسماً هندسياً ذهبياً يدور ببطء. */
export function Sculpture({ position }: { position: [number, number, number] }) {
  const spin = useRef<Group>(null);
  const reduced = useStore((s) => s.reducedMotion);
  useFrame((state, dt) => {
    if (!spin.current || reduced) return;
    spin.current.rotation.y += dt * 0.35;
    spin.current.position.y = 1.55 + Math.sin(state.clock.elapsedTime * 0.8) * 0.04;
  });
  return (
    <group position={position}>
      <Blob position={[0, 0.012, 0]} size={[1.5, 1.5]} />
      <mesh position-y={0.06} material={mats.stoneDark} receiveShadow>
        <boxGeometry args={[0.78, 0.12, 0.78]} />
      </mesh>
      <mesh position-y={0.56} material={mats.stoneLight} castShadow receiveShadow>
        <boxGeometry args={[0.62, 0.9, 0.62]} />
      </mesh>
      <mesh position-y={1.03} material={mats.gold}>
        <boxGeometry args={[0.7, 0.04, 0.7]} />
      </mesh>
      <group ref={spin} position-y={1.55}>
        <mesh material={mats.gold} castShadow>
          <octahedronGeometry args={[0.22]} />
        </mesh>
        <mesh rotation-y={Math.PI / 4}>
          <octahedronGeometry args={[0.36]} />
          <meshBasicMaterial color={palette.wheat.base} wireframe toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** مقعد معرض أمام جدار المشاريع. */
export function Bench({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <Blob position={[0, 0.012, 0]} size={[3.4, 1.5]} />
      <mesh position-y={0.45} material={mats.umber} castShadow receiveShadow>
        <boxGeometry args={[2.6, 0.12, 0.7]} />
      </mesh>
      <mesh position-y={0.375} material={mats.metalDark}>
        <boxGeometry args={[2.5, 0.04, 0.6]} />
      </mesh>
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} position={[x, 0.18, 0]} material={mats.gold} castShadow>
          <boxGeometry args={[0.08, 0.36, 0.6]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * البحرة: حوض مثمّن في مركز القاعة كما في فناء البيت الدمشقي.
 * تمنح المشهد مركزاً بصرياً وعمقاً، ويلتف مسار الكاميرا حولها.
 */
export function Fountain() {
  const ripples = useRef<(Mesh | null)[]>([]);
  const rippleMats = useMemo(
    () =>
      [0, 1].map(
        () => new MeshBasicMaterial({ color: palette.wheat.light, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }),
      ),
    [],
  );
  useFrame((state) => {
    if (useStore.getState().reducedMotion) return;
    ripples.current.forEach((mesh, i) => {
      if (!mesh) return;
      const t = (state.clock.elapsedTime * 0.28 + i * 0.5) % 1;
      mesh.scale.setScalar(0.25 + t * 0.75);
      rippleMats[i].opacity = (1 - t) * 0.22;
    });
  });
  const r = fountain.radius;
  return (
    <group position={[fountain.x, 0, fountain.z]}>
      <Blob position={[0, 0.012, 0]} size={[r * 3.2, r * 3.2]} />
      {/* درجة سفلية وحوض */}
      <mesh position-y={0.05} rotation-y={Math.PI / 8} material={mats.stoneDark} receiveShadow>
        <cylinderGeometry args={[r + 0.16, r + 0.16, 0.1, 8]} />
      </mesh>
      <mesh position-y={0.27} rotation-y={Math.PI / 8} material={mats.stoneLight} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, 0.36, 8]} />
      </mesh>
      <mesh position-y={0.452} rotation-y={Math.PI / 8} material={mats.water}>
        <cylinderGeometry args={[r - 0.17, r - 0.17, 0.01, 8]} />
      </mesh>
      <mesh position-y={0.458} rotation={[Math.PI / 2, 0, Math.PI / 8]} material={mats.gold}>
        <torusGeometry args={[r - 0.17, 0.014, 6, 8]} />
      </mesh>
      {rippleMats.map((material, i) => (
        <mesh
          key={i}
          ref={(m) => {
            ripples.current[i] = m;
          }}
          position-y={0.462}
          rotation-x={-Math.PI / 2}
          material={material}
        >
          <ringGeometry args={[r - 0.25, r - 0.22, 48]} />
        </mesh>
      ))}
      {/* العمود والطاسة */}
      <mesh position-y={0.68} rotation-y={Math.PI / 8} material={mats.stoneLight} castShadow>
        <cylinderGeometry args={[0.13, 0.2, 0.46, 8]} />
      </mesh>
      <mesh position-y={0.97} rotation-y={Math.PI / 8} material={mats.gold} castShadow>
        <cylinderGeometry args={[0.46, 0.14, 0.13, 8]} />
      </mesh>
      <mesh position-y={1.035} rotation-y={Math.PI / 8} material={mats.water}>
        <cylinderGeometry args={[0.41, 0.41, 0.006, 8]} />
      </mesh>
      <mesh position-y={1.12} material={mats.gold}>
        <octahedronGeometry args={[0.09]} />
      </mesh>
    </group>
  );
}

/** حزمة ضوء خافتة تهبط من الفتحة السماوية على البحرة. */
export function LightShaft() {
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        map: fadeTexture(),
        color: palette.wheat.light,
        transparent: true,
        opacity: 0.085,
        blending: AdditiveBlending,
        side: DoubleSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    [],
  );
  useFrame(() => {
    material.opacity = sceneLook.shaft;
  });
  const h = room.height;
  // منشور رباعي مفتوح الطرفين، يتسع قليلاً نحو الأرض
  return (
    <mesh
      position={[skylight.x, h / 2, skylight.z]}
      rotation-y={Math.PI / 4}
      scale={[1, 1, 1]}
      material={material}
      renderOrder={2}
    >
      <cylinderGeometry args={[skylight.width * 0.62, skylight.width * 0.8, h, 4, 1, true]} />
    </mesh>
  );
}

/** حوض حجري بشجيرة مخروطية يحرس المدخل. */
export function Planter({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position-y={0.3} material={mats.stoneLight} castShadow receiveShadow>
        <boxGeometry args={[0.8, 0.6, 0.8]} />
      </mesh>
      <mesh position-y={0.62} material={mats.gold}>
        <boxGeometry args={[0.86, 0.04, 0.86]} />
      </mesh>
      <mesh position-y={1.5} material={mats.foliage} castShadow>
        <coneGeometry args={[0.3, 1.7, 7]} />
      </mesh>
    </group>
  );
}
