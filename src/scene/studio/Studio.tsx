import { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Mesh, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, type Object3D } from 'three';
import { anchors, platform } from '../../config/room';
import { palette } from '../../config/tokens';
import { projects } from '../../data/projects';
import { drawProjectCover, loadImage, makeTexture, redraw } from '../../lib/canvas';
import { trackLoad, useStore } from '../../store/useStore';
import { motionReduced } from '../../lib/motion';
import { drawBookSpines, drawKeyLegends, drawMottoScreen, drawNoteCover, drawPhoneScreen, drawSkillScreen, drawTabletScreen } from './screens';

/**
 * استوديو الألعاب/التطوير. المجسمات مبنية في Blender ومصدَّرة إلى GLB واحد
 * (tools/blender/build_studio.py ← public/models/studio.glb): حواف مشطوفة، أسطح ناعمة،
 * وخامات PBR. هذا المكوّن يحمّل الملف ويحيي ما يتغير وقت التشغيل:
 *   Screen_C / Screen_L / Screen_R   شاشات تعرض مشاريع من data/projects.ts
 *   Key_Legends / Note_Cover / Book_Spines / Panel_*   لوحات تُكتب عليها الأحرف والعبارات (مفاتيح، دفتر، كتب، جوال، تابلت)
 *   Rotor_*                          مراوح تدور باستمرار
 *   LED_*                            خامات مضيئة يلتقطها مؤثر التوهّج
 */
const MODEL = `${import.meta.env.BASE_URL}models/studio.glb?v=10`;

/** خريطة نتوء إجرائية لحياكة القماش (بيانات اتجاه، لا ألوان معروضة). */
function weaveNormal() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      const horizontal = (x / 8 + y / 8) % 2 === 0;
      const g = horizontal ? ctx.createLinearGradient(x, y, x, y + 8) : ctx.createLinearGradient(x, y, x + 8, y);
      g.addColorStop(0, horizontal ? 'rgb(128,92,232)' : 'rgb(92,128,232)');
      g.addColorStop(0.5, 'rgb(128,128,255)');
      g.addColorStop(1, horizontal ? 'rgb(128,164,232)' : 'rgb(164,128,232)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(14, 14);
  return texture;
}

/** شاشة تعرض غلاف مشروع من البيانات (صورته الحقيقية إن وُجدت). */
function useProjectScreen(index: number) {
  const project = projects[index % projects.length];
  const texture = useMemo(() => {
    // إحداثيات UV في glTF تبدأ من الأعلى، فلا نقلب خامة الـCanvas
    const t = makeTexture(1280, 720, (ctx, w, h) => drawProjectCover(ctx, w, h, project, index));
    t.flipY = false;
    return t;
  }, [project, index]);
  useEffect(() => {
    if (!project.image) return;
    let alive = true;
    trackLoad(loadImage(project.image)).then((img) => {
      if (alive && img) redraw(texture, (ctx, w, h) => drawProjectCover(ctx, w, h, project, index, img));
    });
    return () => {
      alive = false;
    };
  }, [project, index, texture]);
  return texture;
}

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
const panels: Record<string, [number, number, Draw, boolean?]> = {
  Key_Legends: [2400, 800, drawKeyLegends],
  Note_Cover: [800, 1100, drawNoteCover],
  Book_Spines: [592, 960, drawBookSpines],
  Panel_Phone: [528, 1152, drawPhoneScreen, true],
  Panel_Tablet: [1200, 800, drawTabletScreen, true],
};

export function Studio() {
  const { scene } = useGLTF(MODEL);
  const hoveredSkill = useStore((s) => s.hoveredSkill);
  const centre = useProjectScreen(0);
  // الشاشتان الجانبيتان خلفيتان بعبارة، والوسطى تعرض المشروع
  const [left, right] = useMemo(
    () =>
      [0, 1].map((i) => {
        const t = makeTexture(1280, 720, (ctx, w, h) => drawMottoScreen(ctx, w, h, i));
        t.flipY = false;
        return t;
      }),
    [],
  );

  const { rotors, screens } = useMemo(() => {
    const rotors: Object3D[] = [];
    const screens: Record<string, Mesh> = {};
    const weave = weaveNormal();
    scene.traverse((object) => {
      if (object.name.startsWith('Rotor_')) rotors.push(object);
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as MeshStandardMaterial;
      const name = material.name;
      if (object.name.startsWith('Screen_')) {
        screens[object.name] = mesh;
        return;
      }
      // لوحات تُرسم عليها نصوص: الشفافة تُركَّب فوق سطح الغرض، والمعتمة شاشات كاملة
      const lettering = Object.entries(panels).find(([prefix]) => object.name.startsWith(prefix))?.[1];
      if (lettering) {
        const [width, height, draw, opaque] = lettering;
        const texture = makeTexture(width, height, draw);
        texture.flipY = false;
        mesh.material = new MeshBasicMaterial({ map: texture, transparent: !opaque, depthWrite: !!opaque, toneMapped: false });
        return;
      }
      const emissive = name.startsWith('LED_');
      const glass = name === 'Glass';
      mesh.castShadow = !emissive && !glass;
      mesh.receiveShadow = !emissive && !glass;
      if (glass) {
        material.transparent = true;
        material.depthWrite = false;
        material.envMapIntensity = 2.2;
      }
      if (name.startsWith('Fabric')) {
        material.normalMap ??= weave;
        material.normalScale.set(0.3, 0.3);
      }
      if (material.map) material.map.anisotropy = 8;
      if (material.normalMap) material.normalMap.anisotropy = 8;
      if (name === 'FloorGloss' || name === 'Lacquer') material.envMapIntensity = 1;
    });
    return { rotors, screens };
  }, [scene]);

  // الشاشات: مشاريع من ملف البيانات؛ الوسطى تتحول إلى تفاصيل المهارة عند المرور على لوحة المهارات
  useEffect(() => {
    const assign = (key: string, texture: CanvasTexture) => {
      // لوح زجاجي لامع يبعث صورته: يلتقط انعكاسات الغرفة كشاشة حقيقية
      if (screens[key]) {
        screens[key].material = new MeshStandardMaterial({
          color: palette.charcoal.deep,
          emissive: palette.charcoal.white,
          emissiveMap: texture,
          toneMapped: false,
          roughness: 0.16,
          metalness: 0,
          envMapIntensity: 0.5,
        });
      }
    };
    assign('Screen_C', centre);
    assign('Screen_L', left);
    assign('Screen_R', right);
  }, [screens, centre, left, right]);

  const skillTexture = useMemo(() => {
    const t = makeTexture(1280, 720, (ctx, w, h) => drawSkillScreen(ctx, w, h, null));
    t.flipY = false;
    return t;
  }, []);
  useEffect(() => {
    const mesh = screens.Screen_C;
    if (!mesh) return;
    const material = mesh.material as MeshStandardMaterial;
    if (hoveredSkill) {
      redraw(skillTexture, (ctx, w, h) => drawSkillScreen(ctx, w, h, hoveredSkill));
      material.emissiveMap = skillTexture;
    } else {
      material.emissiveMap = centre;
    }
    material.needsUpdate = true;
  }, [hoveredSkill, screens, skillTexture, centre]);

  // المراوح تدور دائماً (محور الدوران المحلي Z في Blender يصير Y بعد التصدير)
  useFrame((_, dt) => {
    if (motionReduced()) return;
    for (let i = 0; i < rotors.length; i++) rotors[i].rotateY(dt * (i % 2 ? -13 : 17));
  });

  return (
    <group position={[anchors.desk.x, platform.height, anchors.desk.z]} rotation-y={-Math.PI / 2}>
      <primitive object={scene} />
      {/* ضوء أخضر خافت من خطوط LED يلوّن الاستوديو ليلاً (لا يتبع مفتاح القاعة) */}
      <pointLight position={[0, 4.3, -0.2]} color={palette.forest.light} intensity={7} distance={7} decay={1.8} />
      <pointLight position={[0, 1.5, -0.4]} color={palette.wheat.light} intensity={2.2} distance={3.5} decay={2} />
    </group>
  );
}

useGLTF.preload(MODEL);
