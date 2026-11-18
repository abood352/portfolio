import { useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { AdditiveBlending, MathUtils, MeshBasicMaterial, type Group, type Mesh } from 'three';
import { palette } from '../config/tokens';
import { glowTexture } from '../lib/canvas';
import { toggleTheme, useStore } from '../store/useStore';
import { motionReduced } from '../lib/motion';
import { mats } from './materials';
import { setCursor } from './ProjectScreen';

/** خصائص تجعل أي مجسم «مفتاحاً» للثيم: مؤشر يد عند المرور وتبديل عند النقر. */
export function useThemeTrigger() {
  const [hovered, setHovered] = useState(false);
  const handlers = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHovered(true);
      setCursor(true);
    },
    onPointerOut: () => {
      setHovered(false);
      setCursor(false);
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      toggleTheme();
    },
  };
  return { hovered, handlers };
}

/**
 * مفتاح إضاءة جداري: النقر عليه يبدّل بين الثيم الداكن والفاتح.
 * الزر القلّاب يميل حسب الحالة، وهالة نابضة حوله تدلّ على أنه قابل للنقر.
 */
export function ThemeSwitch({ position, rotationY = 0, scale = 1 }: { position: [number, number, number]; rotationY?: number; scale?: number }) {
  const rocker = useRef<Group>(null);
  const halo = useRef<Mesh>(null);
  const { hovered, handlers } = useThemeTrigger();
  const haloMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: glowTexture(),
        color: palette.wheat.base,
        transparent: true,
        opacity: 0.3,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  useFrame((state, dt) => {
    const { theme } = useStore.getState();
    const reducedMotion = motionReduced();
    if (rocker.current) {
      rocker.current.rotation.x = MathUtils.damp(rocker.current.rotation.x, theme === 'light' ? -0.22 : 0.22, 12, dt);
    }
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 2.2);
    haloMat.opacity = MathUtils.damp(haloMat.opacity, hovered ? 0.85 : 0.18 + pulse * 0.3, 8, dt);
    halo.current?.scale.setScalar(hovered ? 1.25 : 1 + pulse * 0.12);
  });

  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      <mesh ref={halo} position-z={0.004} material={haloMat}>
        <planeGeometry args={[0.75, 0.75]} />
      </mesh>
      <mesh position-z={0.012} material={mats.gold} castShadow>
        <boxGeometry args={[0.2, 0.3, 0.024]} />
      </mesh>
      <mesh position-z={0.026} material={mats.metalDark}>
        <boxGeometry args={[0.16, 0.26, 0.012]} />
      </mesh>
      <group ref={rocker} position-z={0.034}>
        <mesh material={mats.stoneLight}>
          <boxGeometry args={[0.08, 0.15, 0.03]} />
        </mesh>
      </group>
      <mesh position={[0, -0.105, 0.034]} material={mats.glowWheat}>
        <boxGeometry args={[0.03, 0.012, 0.006]} />
      </mesh>
      {/* منطقة نقر أوسع من المفتاح نفسه */}
      <mesh position-z={0.05} {...handlers}>
        <planeGeometry args={[0.5, 0.6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
