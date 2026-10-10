import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Mesh, Vector3, type MeshStandardMaterial, type Object3D } from 'three';
import { useStore } from '../store/useStore';
import { mats } from './materials';

/**
 * مفروشات القاعة المبنية في Blender (tools/blender/build_hall.py ← public/models/hall.glb):
 * البحرة، المنحوتتان، مقعد المعرض، الحواجز، مجالس المحاريب ومزهرياتها، الشمعدانات والثريات.
 * كل عنصر منمذج في موضعه النهائي، فيُضاف الملف عند أصل الإحداثيات.
 *
 * ما يُحيا وقت التشغيل:
 *   خامة "Bulb"  ← تُستبدل بخامة المصابيح فتضيء وتنطفئ مع مفتاح الإضاءة
 *   عقد "Spin_*" ← حلقات المنحوتة الحركية، تدور حول المحور الرأسي
 */
const MODEL = `${import.meta.env.BASE_URL}models/hall.glb?v=2`;
const UP = new Vector3(0, 1, 0);

export function Hall() {
  const { scene } = useGLTF(MODEL);

  const spinners = useMemo(() => {
    const spinners: Object3D[] = [];
    scene.traverse((object) => {
      if (object.name.startsWith('Spin_')) spinners.push(object);
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as MeshStandardMaterial;
      if (material.name === 'Bulb') {
        mesh.material = mats.bulb;
        return;
      }
      const glass = material.name === 'FrostGlass';
      mesh.castShadow = !glass;
      mesh.receiveShadow = !glass;
      if (glass) {
        material.transparent = true;
        material.depthWrite = false;
      }
      if (material.name.startsWith('Marble')) material.envMapIntensity = 1.3;
    });
    return spinners;
  }, [scene]);

  useFrame((_, dt) => {
    if (useStore.getState().reducedMotion) return;
    for (let i = 0; i < spinners.length; i++) spinners[i].rotateOnWorldAxis(UP, dt * (i % 2 ? -0.55 : 0.4));
  });

  return <primitive object={scene} />;
}

useGLTF.preload(MODEL);
