import { useMemo, useRef, useState } from 'react';
import { Sparkles } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { MathUtils, MeshBasicMaterial, type Group } from 'three';
import { scenes } from '../config/camera';
import { anchors } from '../config/room';
import { canvasFont, palette } from '../config/tokens';
import { contactLinks, type ContactLink } from '../data/profile';
import { ltr, makeTexture, roundRect, rtl } from '../lib/canvas';
import { useStore } from '../store/useStore';
import { motionReduced } from '../lib/motion';
import { brightness, mats } from './materials';
import { setCursor } from './ProjectScreen';

const { forest, wheat, charcoal } = palette;
const contactScene = scenes.findIndex((s) => s.id === 'contact');
const idle = brightness(0.55);
const lit = brightness(1);

export function openLink(href: string) {
  if (href.startsWith('mailto:')) window.location.href = href;
  else window.open(href, '_blank', 'noopener,noreferrer');
}

function LinkButton({ link, index, reveal }: { link: ContactLink; index: number; reveal: { current: number } }) {
  const group = useRef<Group>(null);
  const [hovered, setHovered] = useState(false);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        toneMapped: false,
        transparent: true,
        color: idle,
        map: makeTexture(1080, 168, (ctx, w, h) => {
          ctx.fillStyle = forest.base;
          roundRect(ctx, 0, 0, w, h, 26);
          ctx.fill();
          ctx.strokeStyle = wheat.deep;
          ctx.lineWidth = 4;
          roundRect(ctx, 2, 2, w - 4, h - 4, 24);
          ctx.stroke();
          rtl(ctx);
          ctx.fillStyle = wheat.light;
          ctx.font = canvasFont(700, 54);
          ctx.fillText(link.label, w - 44, 104);
          ltr(ctx);
          ctx.fillStyle = wheat.base;
          ctx.font = canvasFont(500, 38);
          ctx.fillText(link.value, 100, 98, w * 0.5);
          ctx.strokeStyle = wheat.base;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(66, 62);
          ctx.lineTo(40, 62);
          ctx.lineTo(40, 88);
          ctx.moveTo(40, 62);
          ctx.lineTo(70, 92);
          ctx.stroke();
        }),
      }),
    [link],
  );

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    // ظهور متتابع للأزرار عند الوصول إلى المشهد الأخير
    const local = MathUtils.clamp(reveal.current * 1.8 - index * 0.2, 0, 1);
    g.position.x = (1 - local) * -0.5;
    g.position.z = MathUtils.damp(g.position.z, hovered ? 0.1 : 0, 9, dt);
    material.opacity = 0.25 + local * 0.75;
    material.color.lerp(hovered ? lit : idle, 1 - Math.exp(-dt * 8));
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

  return (
    <group position-y={anchors.contact.y + 0.6 - index * 0.5}>
      <group ref={group}>
        <mesh position-z={0.06} material={material} onPointerOver={over} onPointerOut={out} onClick={(e) => (e.stopPropagation(), openLink(link.href))}>
          <planeGeometry args={[2.4, 0.373]} />
        </mesh>
      </group>
    </group>
  );
}

/** لوحة التواصل على الجدار الجنوبي، تحيط بها نجمة ثمانية من حلقتين تدوران عكس بعضهما. */
export function ContactArea() {
  const ringA = useRef<Group>(null);
  const ringB = useRef<Group>(null);
  const reveal = useRef(0);
  const header = useMemo(
    () =>
      new MeshBasicMaterial({
        transparent: true,
        toneMapped: false,
        map: makeTexture(1080, 240, (ctx, w) => {
          rtl(ctx);
          ctx.fillStyle = charcoal.white;
          ctx.font = canvasFont(700, 112);
          ctx.fillText('لنتواصل', w - 10, 120);
          ctx.fillStyle = wheat.base;
          ctx.font = canvasFont(400, 42);
          ctx.fillText('يسعدني سماع فكرتك أو مشروعك القادم', w - 10, 200);
        }),
      }),
    [],
  );

  useFrame((state, dt) => {
    const { scene } = useStore.getState();
    const reducedMotion = motionReduced();
    reveal.current = MathUtils.damp(reveal.current, scene === contactScene ? 1 : 0, reducedMotion ? 20 : 1.6, dt);
    const r = reveal.current;
    const breathe = reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 0.7) * 0.012;
    // الحركة الختامية: مربع واحد ينفتح إلى نجمة ثمانية كاملة تحيط باللوحة ثم «تتنفس» بهدوء
    if (ringA.current && ringB.current) {
      ringB.current.rotation.z = (Math.PI / 4) * r * r * (3 - 2 * r);
      const s = 0.86 + 0.14 * r + breathe;
      ringA.current.scale.setScalar(s);
      ringB.current.scale.setScalar(s);
    }
  });

  return (
    <group position={[anchors.contact.x, 0, anchors.contact.z]} rotation-y={Math.PI}>
      <group position={[0, anchors.contact.y, 0]}>
        <group ref={ringA}>
          <mesh rotation-z={Math.PI / 4} material={mats.gold}>
            <torusGeometry args={[1.95, 0.022, 6, 4]} />
          </mesh>
        </group>
        <group ref={ringB}>
          <mesh rotation-z={Math.PI / 4} material={mats.gold}>
            <torusGeometry args={[1.95, 0.022, 6, 4]} />
          </mesh>
        </group>
        <Sparkles count={36} scale={[3.4, 3.4, 0.8]} position-z={0.5} size={2.2} speed={0.25} opacity={0.7} color={wheat.base} />
      </group>
      <mesh position={[0, anchors.contact.y, 0.01]} material={mats.umberDeep}>
        <boxGeometry args={[2.66, 3.0, 0.04]} />
      </mesh>
      <mesh position={[0, anchors.contact.y + 1.2, 0.06]} material={header}>
        <planeGeometry args={[2.4, 0.533]} />
      </mesh>
      {contactLinks.map((link, i) => (
        <LinkButton key={link.id} link={link} index={i} reveal={reveal} />
      ))}
    </group>
  );
}
