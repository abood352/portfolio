import { useMemo } from 'react';
import { Environment as EnvMap, Lightformer } from '@react-three/drei';
import { Object3D } from 'three';
import { anchors, half, room, skylight } from '../config/room';
import { palette } from '../config/tokens';
import { useStore } from '../store/useStore';
import { mats } from './materials';

const { forest, wheat } = palette;
const H = room.height;

/** علامة «مصباح حقيقي»: شدته تتبع مفتاح الإضاءة (انظر applyLook في theme.ts). */
export const lamp = { lamp: true };

interface SpotProps {
  from: [number, number, number];
  to: [number, number, number];
  intensity?: number;
  angle?: number;
  /** إظهار جسم الكشاف المعلّق في السقف (يُخفى للكشاف الخارجي البعيد) */
  fixture?: boolean;
}

/**
 * كشاف سقفي حقيقي: جسم معدني معلّق بعدسة متوهّجة، يخرج منه ضوء موجّه نحو الجدار.
 * عند إطفاء المفتاح تنطفئ العدسة وتصير شدة الضوء صفراً.
 */
function CeilingSpot({ from, to, intensity = 55, angle = 0.75, fixture = true }: SpotProps) {
  const target = useMemo(() => {
    const o = new Object3D();
    o.position.set(...to);
    return o;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to[0], to[1], to[2]]);
  const drop = H - from[1];
  return (
    <>
      <primitive object={target} />
      <spotLight position={from} target={target} color={wheat.light} intensity={intensity} angle={angle} penumbra={1} distance={14} decay={1.6} userData={lamp} />
      {fixture && (
        <group position={from}>
          <mesh position-y={drop / 2 + 0.06} material={mats.metalDark}>
            <cylinderGeometry args={[0.012, 0.012, drop, 6]} />
          </mesh>
          <mesh position-y={0.04} material={mats.metalDark} castShadow>
            <cylinderGeometry args={[0.07, 0.1, 0.16, 16]} />
          </mesh>
          <mesh position-y={-0.045} rotation-x={Math.PI / 2} material={mats.bulb}>
            <circleGeometry args={[0.085, 16]} />
          </mesh>
        </group>
      )}
    </>
  );
}

/** ثريا معلّقة: قفص ذهبي حول مصباح، مع ضوء نقطي حقيقي يملأ ما حولها. */
function Pendant({ position, intensity = 16 }: { position: [number, number, number]; intensity?: number }) {
  const drop = H - position[1];
  return (
    <group position={position}>
      <mesh position-y={drop / 2 + 0.2} material={mats.gold}>
        <cylinderGeometry args={[0.01, 0.01, drop - 0.4, 6]} />
      </mesh>
      <mesh position-y={0.24} material={mats.gold}>
        <coneGeometry args={[0.16, 0.14, 8]} />
      </mesh>
      <mesh material={mats.bulb}>
        <sphereGeometry args={[0.11, 16, 12]} />
      </mesh>
      <mesh rotation-y={Math.PI / 4}>
        <octahedronGeometry args={[0.26]} />
        <meshBasicMaterial color={wheat.base} wireframe toneMapped={false} />
      </mesh>
      <mesh position-y={-0.3} material={mats.gold}>
        <octahedronGeometry args={[0.045]} />
      </mesh>
      <pointLight color={wheat.light} intensity={intensity} distance={11} decay={1.8} userData={lamp} />
    </group>
  );
}

export function Lighting() {
  const high = useStore((s) => s.quality === 'high');

  return (
    <>
      {/* خريطة انعكاسات مولَّدة محلياً (دون تحميل HDR خارجي) لإحياء المعادن والأرضية المصقولة */}
      <EnvMap resolution={64} frames={1} background={false}>
        <color attach="background" args={[forest.deep]} />
        <Lightformer form="rect" intensity={3} color={wheat.light} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[6, 10, 1]} />
        <Lightformer form="rect" intensity={1.2} color={wheat.base} position={[0, 2, -9]} scale={[12, 3, 1]} />
        <Lightformer form="rect" intensity={1} color={forest.light} position={[-8, 2, 0]} rotation-y={Math.PI / 2} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={1} color={forest.light} position={[8, 2, 0]} rotation-y={-Math.PI / 2} scale={[10, 3, 1]} />
      </EnvMap>

      {/* ضوء محيط/منعكس: خافت مائل للأخضر والمصابيح مطفأة، دافئ ومرتفع وهي مضاءة */}
      <ambientLight name="ambient" color={forest.light} intensity={0.2} />
      <hemisphereLight name="hemi" args={[forest.light, forest.deep, 0.16]} />

      {/* ضوء القمر من الفتحة السماوية — ثابت لا يتأثر بالمفتاح، وهو مصدر الظلال */}
      <directionalLight
        position={[skylight.x + 2.2, 12, skylight.z + 1.5]}
        color={wheat.light}
        intensity={0.42}
        castShadow={high}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-radius={5}
      >
        <orthographicCamera attach="shadow-camera" args={[-12, 12, 13, -13, 1, 26]} />
      </directionalLight>
      <pointLight position={[skylight.x, H - 0.5, skylight.z]} color={forest.light} intensity={5} distance={12} decay={1.7} />

      {/* ───── المصابيح الحقيقية (كلها تتبع مفتاح الإضاءة) ───── */}
      <Pendant position={[-5.0, 4.25, -1.7]} />
      <Pendant position={[5.0, 4.25, -3.3]} />
      <Pendant position={[-4.6, 4.25, 6.4]} intensity={11} />
      <CeilingSpot from={[-3.6, H - 0.4, -5.3]} to={[-3.6, 2.4, -half.z]} intensity={62} />
      <CeilingSpot from={[3.6, H - 0.4, -5.3]} to={[3.6, 2.4, -half.z]} intensity={62} />
      <CeilingSpot from={[-4.4, H - 0.4, anchors.about.z]} to={[-half.x, 2.2, anchors.about.z]} intensity={42} />
      <CeilingSpot from={[4.4, H - 0.4, anchors.desk.z]} to={[half.x, 2.2, anchors.desk.z]} intensity={48} angle={0.85} />
      <CeilingSpot from={[anchors.contact.x, H - 0.4, 6.3]} to={[anchors.contact.x, 2.2, half.z]} intensity={42} />
      {/* كشاف الواجهة الخارجي */}
      <CeilingSpot from={[0, 7.5, half.z + 5]} to={[0, 2.5, half.z]} intensity={90} angle={0.7} fixture={false} />
    </>
  );
}
