import { useEffect, useRef } from 'react';
import type { Project } from '../data/projects';
import { drawProjectCover, loadImage } from '../lib/canvas';
import { useStore } from '../store/useStore';

interface Props {
  project: Project;
  index: number;
  className?: string;
  /** بلا شريط الاسم والتصنيف (حين يُعرض العنوان كنص بجانب الغلاف) */
  bare?: boolean;
  width?: number;
  height?: number;
}

/**
 * معاينة المشروع: الصورة الحقيقية إن وُجدت في البيانات، وإلا الغلاف الهندسي المؤقت نفسه
 * المستخدم على شاشات العالم ثلاثي الأبعاد — مصدر واحد للوضعين.
 */
export function ProjectCover({ project, index, className, bare = false, width = 1280, height = 720 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  // نصوص الغلاف تُرسم بخط الموقع، فننتظر تحميله
  const fontsReady = useStore((s) => s.fontsReady);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let alive = true;
    const paint = (img?: HTMLImageElement | null) => {
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawProjectCover(ctx, canvas.width, canvas.height, project, index, img, bare);
    };
    paint();
    if (project.image) loadImage(project.image).then((img) => alive && img && paint(img));
    return () => {
      alive = false;
    };
  }, [project, index, bare, fontsReady, width, height]);

  return <canvas ref={ref} className={className} width={width} height={height} role="img" aria-label={`معاينة ${project.name}`} />;
}
