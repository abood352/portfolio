import { useMemo } from 'react';
import { Environment as EnvMap, Lightformer } from '@react-three/drei';
import { Object3D } from 'three';
import { anchors, half, room, skylight } from '../config/room';
import { palette } from '../config/tokens';
import { useStore } from '../store/useStore';

const { forest, wheat } = palette;
const H = room.height;

/** كشاف جداري بلا ظلال يغسل منطقة محددة بالضوء. */
function Wash({ from, to, intensity = 55, angle = 0.75 }: { from: [number, number, number]; to: [number, number, number]; intensity?: number; angle?: number }) {
  const target = useMemo(() => {
    const o = new Object3D();
    o.position.set(...to);
    return o;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to[0], to[1], to[2]]);
  return (
    <>
      <primitive object={target} />
      <spotLight position={from} target={target} color={wheat.light} intensity={intensity} angle={angle} penumbra={1} distance={14} decay={1.6} />
    </>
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

      <ambientLight name="ambient" color={forest.light} intensity={0.42} />
      <hemisphereLight name="hemi" args={[wheat.light, forest.deep, 0.58]} />

      {/* الضوء الرئيسي من الفتحة السماوية — المصدر الوحيد للظلال */}
      <directionalLight
        name="sun"
        position={[skylight.x + 2.2, 12, skylight.z + 1.5]}
        color={wheat.light}
        intensity={1.5}
        castShadow={high}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-radius={5}
      >
        <orthographicCamera attach="shadow-camera" args={[-11, 11, 12, -12, 1, 24]} />
      </directionalLight>
      {/* وهج البئر الضوئي فوق البحرة */}
      <pointLight position={[skylight.x, H - 0.5, skylight.z]} color={wheat.light} intensity={30} distance={15} decay={1.7} />

      <Wash from={[-3.4, H - 0.4, -4.6]} to={[-3.4, 2.3, -half.z]} />
      <Wash from={[3.4, H - 0.4, -4.6]} to={[3.4, 2.3, -half.z]} />
      <Wash from={[-3.6, H - 0.4, anchors.about.z]} to={[-half.x, 2.2, anchors.about.z]} intensity={40} />
      <Wash from={[3.4, H - 0.4, anchors.desk.z]} to={[half.x, 2.2, anchors.desk.z]} intensity={48} angle={0.85} />
      <Wash from={[anchors.contact.x, H - 0.4, 5.4]} to={[anchors.contact.x, 2.2, half.z]} intensity={40} />
      {/* كشاف المدخل الخارجي */}
      <Wash from={[0, 7.5, half.z + 5]} to={[0, 2.5, half.z]} intensity={90} angle={0.7} />
    </>
  );
}
