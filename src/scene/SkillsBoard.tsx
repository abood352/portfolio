import { useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { MathUtils, MeshBasicMaterial, type Group } from 'three';
import { anchors } from '../config/room';
import { canvasFont, palette } from '../config/tokens';
import { skills, type Skill, type SkillCategory } from '../data/skills';
import { ltr, makeTexture, roundRect } from '../lib/canvas';
import { useStore } from '../store/useStore';
import { motionReduced } from '../lib/motion';
import { brightness, mats } from './materials';
import { setCursor } from './ProjectScreen';

const { forest, wheat, umber, charcoal } = palette;
const COLS = 6;
const TILE = 0.8;
const GAP = 0.12;
const rows = Math.ceil(skills.length / COLS);
const boardW = COLS * TILE + (COLS - 1) * GAP;
const boardH = rows * TILE + (rows - 1) * GAP;

export const categoryColors: Record<SkillCategory, string> = {
  frontend: forest.base,
  backend: umber.base,
  design: wheat.deep,
  data: charcoal.base,
};

const idle = brightness(0.5);
const lit = brightness(1);

function Tile({ skill, index }: { skill: Skill; index: number }) {
  const group = useRef<Group>(null);
  const [hovered, setHovered] = useState(false);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        toneMapped: false,
        color: idle,
        map: makeTexture(256, 256, (ctx, w, h) => {
          ctx.fillStyle = categoryColors[skill.category];
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(237,235,224,0.25)';
          ctx.lineWidth = 3;
          ctx.strokeRect(10, 10, w - 20, h - 20);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.direction = 'ltr';
          ctx.fillStyle = wheat.light;
          ctx.font = canvasFont(700, skill.mark.length > 3 ? 70 : 92);
          ctx.fillText(skill.mark, w / 2, 100);
          ctx.font = canvasFont(500, 31);
          ctx.fillStyle = 'rgba(237,235,224,0.85)';
          ctx.fillText(skill.name, w / 2, 184, w - 40);
          ltr(ctx);
          ctx.fillStyle = 'rgba(237,235,224,0.2)';
          roundRect(ctx, 34, 216, w - 68, 8, 4);
          ctx.fill();
          ctx.fillStyle = wheat.base;
          roundRect(ctx, 34, 216, ((w - 68) * skill.level) / 100, 8, 4);
          ctx.fill();
        }),
      }),
    [skill],
  );

  const col = index % COLS;
  const row = Math.floor(index / COLS);
  // الترتيب من اليمين إلى اليسار كما تُقرأ العربية
  const px = boardW / 2 - TILE / 2 - col * (TILE + GAP);
  const py = boardH / 2 - TILE / 2 - row * (TILE + GAP);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const reduced = motionReduced();
    const wave = reduced ? 0 : Math.pow(Math.max(0, Math.sin(state.clock.elapsedTime * 1.1 - (col + row) * 0.55)), 10) * 0.035;
    g.position.z = MathUtils.damp(g.position.z, hovered ? 0.16 : wave, 9, dt);
    material.color.lerp(hovered ? lit : idle, 1 - Math.exp(-dt * 8));
  });

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    setCursor(true);
    useStore.getState().set({ hoveredSkill: skill.id });
  };
  const out = () => {
    setHovered(false);
    setCursor(false);
    if (useStore.getState().hoveredSkill === skill.id) useStore.getState().set({ hoveredSkill: null });
  };

  return (
    <group position={[px, py, 0]}>
      <group ref={group}>
        <mesh position-z={0.04} material={mats.metalDark} castShadow onPointerOver={over} onPointerOut={out} onClick={over as never}>
          <boxGeometry args={[TILE, TILE, 0.08]} />
        </mesh>
        <mesh position-z={0.082} material={material}>
          <planeGeometry args={[TILE - 0.06, TILE - 0.06]} />
        </mesh>
      </group>
    </group>
  );
}

/** لوحة المهارات: بلاطات مادية تبرز عند المرور فوقها وتعرض تفاصيلها على شاشة الحاسوب. */
export function SkillsBoard() {
  const { x, y, z } = anchors.skills;
  return (
    <group position={[x, y, z]} rotation-y={-Math.PI / 2}>
      <mesh position-z={-0.03} material={mats.gold}>
        <boxGeometry args={[boardW + 0.5, boardH + 0.5, 0.05]} />
      </mesh>
      <mesh position-z={-0.01} material={mats.wallDark} receiveShadow>
        <boxGeometry args={[boardW + 0.4, boardH + 0.4, 0.05]} />
      </mesh>
      {skills.slice(0, COLS * 2).map((skill, i) => (
        <Tile key={skill.id} skill={skill} index={i} />
      ))}
    </group>
  );
}
