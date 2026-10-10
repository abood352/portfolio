import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import type { InstancedMesh, Mesh } from 'three';
import { AdditiveBlending, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, Object3D } from 'three';
import { fountain, room, skylight } from '../config/room';
import { palette } from '../config/tokens';
import { fadeTexture, glowTexture, latticeTexture } from '../lib/canvas';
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

const DROPS = 170;
const JET_DROPS = 80;

/**
 * البحرة: حوض مثمّن في مركز القاعة كما في فناء البيت الدمشقي.
 * تمنح المشهد مركزاً بصرياً وعمقاً، ويلتف مسار الكاميرا حولها.
 */
export function Fountain() {
  const ripples = useRef<(Mesh | null)[]>([]);
  const drops = useRef<InstancedMesh>(null);
  const jet = useRef<Mesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const rippleMats = useMemo(
    () =>
      [0, 1, 2].map(
        () => new MeshBasicMaterial({ color: palette.wheat.light, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }),
      ),
    [],
  );
  // النافورة تعمل دائماً: الماء يصعد من الطاسة، يسقط فيها، ثم ينسكب من حافتها إلى الحوض
  useFrame((state) => {
    const time = state.clock.elapsedTime;
    ripples.current.forEach((mesh, i) => {
      if (!mesh) return;
      const t = (time * 0.42 + i / 3) % 1;
      mesh.scale.setScalar(0.5 + t * 0.5);
      rippleMats[i].opacity = (1 - t) * 0.3;
    });
    if (jet.current) jet.current.scale.set(1 + Math.sin(time * 9) * 0.12, 1 + Math.sin(time * 6.3) * 0.06, 1 + Math.cos(time * 8) * 0.12);
    const mesh = drops.current;
    if (!mesh) return;
    for (let i = 0; i < DROPS; i++) {
      const angle = i * 2.39996;
      const phase = (i * 0.618034) % 1;
      let x: number;
      let y: number;
      let z: number;
      let speed: number;
      if (i < JET_DROPS) {
        // قطرات النافورة الصاعدة: مسار قذيفة ينتهي داخل الطاسة
        const life = 0.56;
        const t = ((time / life + phase) % 1) * life;
        const radial = (0.34 + (i % 5) * 0.04) * t;
        x = Math.cos(angle) * radial;
        z = Math.sin(angle) * radial;
        y = 1.12 + 2.6 * t - 4.9 * t * t;
        speed = Math.abs(2.6 - 9.8 * t);
      } else {
        // انسكاب الماء من حافة الطاسة إلى الحوض
        const life = 0.33;
        const t = ((time / life + phase) % 1) * life;
        const radial = 0.45 + 0.24 * t;
        x = Math.cos(angle) * radial;
        z = Math.sin(angle) * radial;
        y = 0.99 - 4.9 * t * t;
        speed = 9.8 * t;
      }
      dummy.position.set(x, y, z);
      // القطرة تستطيل مع سرعتها فتبدو خيط ماء لا كرات متفرقة
      dummy.scale.set(0.007, 0.012 + speed * 0.012, 0.007);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  const r = fountain.radius;
  return (
    <group position={[fountain.x, 0, fountain.z]}>
      <Blob position={[0, 0.012, 0]} size={[r * 3.2, r * 3.2]} />
      {/* جسم البحرة الحجري في hall.glb؛ هنا سطح الماء وحركته فقط */}
      <mesh position-y={0.44} rotation-y={Math.PI / 8} material={mats.water}>
        <cylinderGeometry args={[r - 0.175, r - 0.175, 0.01, 8]} />
      </mesh>
      {rippleMats.map((material, i) => (
        <mesh
          key={i}
          ref={(m) => {
            ripples.current[i] = m;
          }}
          position-y={0.45}
          rotation-x={-Math.PI / 2}
          material={material}
        >
          <ringGeometry args={[r - 0.26, r - 0.235, 48]} />
        </mesh>
      ))}
      <mesh position-y={1.045} material={mats.water}>
        <cylinderGeometry args={[0.44, 0.44, 0.006, 40]} />
      </mesh>
      {/* عمود الماء الصاعد والقطرات */}
      <mesh ref={jet} position-y={1.3} material={mats.waterFlow}>
        <cylinderGeometry args={[0.012, 0.026, 0.34, 8]} />
      </mesh>
      <instancedMesh ref={drops} args={[undefined, undefined, DROPS]} material={mats.waterFlow} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 5]} />
      </instancedMesh>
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

const PLANTER_MODEL = `${import.meta.env.BASE_URL}models/entrance-planter.glb`;

/** حوض حجري بحواف مشطوفة وشجرة زيتون مبنيان في Blender. */
export function Planter({ position }: { position: [number, number, number] }) {
  const { scene } = useGLTF(PLANTER_MODEL);
  const model = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    return copy;
  }, [scene]);
  return (
    <group position={position}>
      <primitive object={model} />
    </group>
  );
}
