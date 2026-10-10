import { useMemo } from 'react';
import { MeshBasicMaterial } from 'three';
import { anchors, gallerySlots, half, iwan, room } from '../config/room';
import { canvasFont, palette } from '../config/tokens';
import { projects } from '../data/projects';
import { ltr, makeTexture, rtl, star8Path } from '../lib/canvas';
import { useStore } from '../store/useStore';
import { ProjectScreen } from './ProjectScreen';

/** جدار المشاريع: يوزّع المشاريع على فتحات الجدار المعرّفة في config/room.ts. */
export function ProjectGallery() {
  const light = useStore((s) => s.theme === 'light');
  const title = useMemo(
    () =>
      new MeshBasicMaterial({
        transparent: true,
        toneMapped: false,
        map: makeTexture(2000, 130, (ctx, w, h) => {
          ctx.strokeStyle = light ? palette.wheat.deep : palette.wheat.base;
          ctx.lineWidth = 4;
          star8Path(ctx, w / 2, h / 2, 34);
          rtl(ctx);
          ctx.fillStyle = light ? palette.forest.deep : palette.wheat.light;
          ctx.font = canvasFont(700, 86);
          ctx.textAlign = 'left';
          ctx.fillText('مشاريعي', w / 2 + 80, h - 34);
          ltr(ctx);
          ctx.fillStyle = light ? palette.forest.base : palette.wheat.base;
          ctx.font = canvasFont(500, 50);
          ctx.textAlign = 'right';
          ctx.fillText('SELECTED WORK', w / 2 - 80, h - 42);
        }),
      }),
    [light],
  );
  return (
    <group position-z={anchors.galleryZ}>
      <mesh position={[0, (iwan.lintel + room.height) / 2, -half.z + iwan.depth + 0.006 - anchors.galleryZ]} material={title}>
        <planeGeometry args={[5.52, 0.36]} />
      </mesh>
      {projects.slice(0, gallerySlots.length).map((project, i) => (
        <ProjectScreen key={project.id} project={project} index={i} slot={gallerySlots[i]} />
      ))}
    </group>
  );
}
