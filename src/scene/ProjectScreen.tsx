import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { AdditiveBlending, MathUtils, MeshBasicMaterial, type Group } from 'three';
import { palette } from '../config/tokens';
import type { Project } from '../data/projects';
import { drawProjectCover, glowTexture, loadImage, makeTexture, redraw } from '../lib/canvas';
import { trackLoad, useStore } from '../store/useStore';
import { brightness, mats } from './materials';
import { sceneLook } from './theme';

interface Props {
  project: Project;
  index: number;
  slot: readonly [number, number, number, number];
}

const dim = brightness(0.1);
const idle = brightness(0.58);
const lit = brightness(1);

export function setCursor(pointer: boolean) {
  document.body.style.cursor = pointer ? 'pointer' : '';
}

/** شاشة مشروع واحدة: إطار معدني، غلاف مرسوم، وهالة ضوئية تستجيب للمؤشر والتركيز. */
export function ProjectScreen({ project, index, slot }: Props) {
  const [x, y, w, h] = slot;
  const group = useRef<Group>(null);
  const [hovered, setHovered] = useState(false);
  const active = useStore((s) => s.activeProject);
  const isActive = active === project.id;

  const texture = useMemo(
    () => makeTexture(Math.round(w * 400), Math.round(h * 400), (ctx, cw, ch) => drawProjectCover(ctx, cw, ch, project, index)),
    [project, index, w, h],
  );
  const screenMat = useMemo(() => new MeshBasicMaterial({ map: texture, toneMapped: false, color: idle }), [texture]);
  const glowMat = useMemo(
    () =>
      new MeshBasicMaterial({
        map: glowTexture(),
        color: palette.wheat.base,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    if (!project.image) return;
    let alive = true;
    trackLoad(loadImage(project.image)).then((img) => {
      if (alive && img) redraw(texture, (ctx, cw, ch) => drawProjectCover(ctx, cw, ch, project, index, img));
    });
    return () => {
      alive = false;
    };
  }, [project, index, texture]);

  useEffect(() => () => texture.dispose(), [texture]);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const on = hovered || isActive;
    const breathe = on ? 0 : Math.sin(state.clock.elapsedTime * 0.9 + index * 1.3) * 0.03;
    // الشاشة المفتوحة تتقدم داخل الإيوان أكثر من مجرد المرور فوقها
    g.position.z = MathUtils.damp(g.position.z, isActive ? 0.2 : hovered ? 0.12 : 0, 6, dt);
    const s = MathUtils.damp(g.scale.x, isActive ? 1.05 : hovered ? 1.03 : 1, 6, dt);
    g.scale.set(s, s, 1);
    glowMat.opacity = MathUtils.damp(glowMat.opacity, isActive ? 0.75 : hovered ? 0.5 : active ? 0.02 : 0.1 + breathe, 5, dt);
    idle.setScalar(sceneLook.screenIdle);
    screenMat.color.lerp(on ? lit : active ? dim : idle, 1 - Math.exp(-dt * 7));
  });

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    setCursor(true);
  };
  const out = () => {
    setHovered(false);
    setCursor(false);
  };
  const open = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    setCursor(false);
    useStore.getState().set({ activeProject: project.id });
  };

  return (
    <group position={[x, y, 0]}>
      <group ref={group}>
        <mesh position-z={-0.02} material={glowMat}>
          <planeGeometry args={[w * 1.5, h * 1.7]} />
        </mesh>
        <mesh position-z={0.03} material={mats.gold} castShadow>
          <boxGeometry args={[w + 0.16, h + 0.16, 0.06]} />
        </mesh>
        <mesh position-z={0.055} material={mats.metalDark}>
          <boxGeometry args={[w + 0.08, h + 0.08, 0.07]} />
        </mesh>
        <mesh position-z={0.092} material={screenMat} onPointerOver={over} onPointerOut={out} onClick={open}>
          <planeGeometry args={[w, h]} />
        </mesh>
      </group>
    </group>
  );
}
