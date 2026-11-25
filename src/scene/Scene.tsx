import { useEffect, useLayoutEffect, useRef } from 'react';
import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, events, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { ACESFilmicToneMapping, Mesh } from 'three';
import { cameraNodes, cameraSettings } from '../config/camera';
import { half, room } from '../config/room';
import { palette } from '../config/tokens';
import { trackLoad, useStore } from '../store/useStore';
import { motionReduced } from '../lib/motion';
import { AboutScreen } from './AboutScreen';
import { CameraController } from './CameraController';
import { FreeNavigation } from './FreeNavigation';
import { ContactArea } from './ContactArea';
import { Details } from './Details';
import { Entrance } from './Entrance';
import { Environment } from './Environment';
import { Hall } from './Hall';
import { Lighting } from './Lighting';
import { ProjectGallery } from './ProjectGallery';
import { SkillsBoard } from './SkillsBoard';
import { ThemeSwitch } from './ThemeSwitch';
import { applyLook } from './theme';
import { Effects } from './Effects';
import { Studio } from './studio/Studio';

/** يجمّع المظلِّلات ويرفع الخامات قبل إخفاء شاشة التحميل حتى لا يتقطع أول إطار. */
function Precompile() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let cancelled = false;
    const ready = () => {
      requestAnimationFrame(() => {
        if (!cancelled) useStore.getState().set({ sceneReady: true });
      });
    };
    // A failed precompile only costs a possible first-frame hitch: enter anyway instead of hanging on the loader.
    trackLoad(gl.compileAsync(scene, camera)).then(ready, (error: unknown) => {
      console.warn('[scene] shader precompile failed', error);
      ready();
    });
    if (import.meta.env.DEV) Object.assign(window, { __gl: gl, __scene: scene, __camera: camera, __store: useStore });
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera]);
  return null;
}

/**
 * يحوّل القاعة بين مظهري الثيم بانتقال تدريجي: ألوان الخامات، الإضاءة، الخلفية والضباب.
 * عند أول تركيب يُطبَّق المظهر فوراً حتى لا يظهر الثيم الخاطئ للحظة.
 */
function ThemeDriver() {
  const theme = useStore((s) => s.theme);
  const scene = useThree((s) => s.scene);
  const blend = useRef({ k: theme === 'light' ? 1 : 0, mounted: false });
  useLayoutEffect(() => {
    const state = blend.current;
    const goal = theme === 'light' ? 1 : 0;
    if (!state.mounted) {
      state.mounted = true;
      state.k = goal;
      applyLook(scene, goal);
      return;
    }
    const tween = gsap.to(state, {
      k: goal,
      duration: motionReduced() ? 0.01 : 0.9,
      ease: 'power2.inOut',
      onUpdate: () => applyLook(scene, state.k),
    });
    return () => {
      tween.kill();
    };
  }, [theme, scene]);
  return null;
}

export function Scene() {
  const quality = useStore((s) => s.quality);
  const high = quality === 'high';
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const start = cameraNodes[0].position;

  return (
    <Canvas
      events={(state) => ({
        ...events(state),
        filter: (hits, root) => {
          // Include scenery without handlers: Fiber normally raycasts only interactive objects.
          const blocker = root.raycaster.intersectObjects(root.scene.children, true).find((hit) => {
            if (!(hit.object instanceof Mesh)) return false;
            for (let object = hit.object; object; object = object.parent as Mesh) {
              if (!object.visible) return false;
            }
            const materials = Array.isArray(hit.object.material)
              ? [hit.object.material[hit.face?.materialIndex ?? 0]]
              : [hit.object.material];
            return materials.some((material) => material?.visible && material.opacity > 0 && material.depthWrite);
          });
          // Transparent touch targets remain clickable; decorative glows do not obstruct them.
          return blocker ? hits.filter((hit) => hit.distance <= blocker.distance + 0.001) : hits;
        },
      })}
      shadows={high ? 'soft' : false}
      // الهواتف شاشاتها عالية الكثافة (2x–3x): الرسم بدقة أقل من 2x يُظهر نصوص الشاشات مغبّشة
      dpr={high || touch ? [1, 2] : 1}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping }}
      camera={{
        fov: cameraSettings.fov,
        near: 0.1,
        far: 160,
        position: [start[0], start[1] + cameraSettings.introOffset[1], start[2] + cameraSettings.introOffset[2]],
      }}
      style={{ touchAction: 'pan-y' }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', () => {
          // عند مغادرة وضع 3D يُتلف السياق عمداً؛ نعدّه عطلاً فقط إن حدث والمشهد ما زال معروضاً
          if (!useStore.getState().simpleMode && gl.domElement.isConnected) useStore.getState().set({ webglFailed: true });
        });
      }}
      aria-hidden="true"
    >
      <color attach="background" args={[palette.charcoal.deep]} />
      <fog attach="fog" args={[palette.forest.deep, 26, 90]} />
      {/* تخفيض الجودة تلقائياً إذا هبط معدل الإطارات */}
      <PerformanceMonitor onDecline={() => useStore.getState().set({ quality: 'low' })} flipflops={2} />
      <Lighting />
      <Environment />
      <Entrance />
      <AboutScreen />
      <ProjectGallery />
      <Studio />
      <SkillsBoard />
      <ContactArea />
      <Hall />
      <Details />
      {/* مفتاح الإضاءة الوحيد: على الواجهة الخارجية بجانب الباب */}
      <ThemeSwitch position={[2.58, 1.5, half.z + room.wall + 0.005]} scale={1.7} />
      <CameraController />
      <FreeNavigation />
      <ThemeDriver />
      <Precompile />
      {high && <Effects />}
    </Canvas>
  );
}
