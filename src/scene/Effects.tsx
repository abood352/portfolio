import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useStore } from '../store/useStore';

/**
 * المعالجة اللاحقة (في وضع «جودة عالية» فقط):
 * - N8AO: تظليل محيطي يُظهر التقاء الأسطح والزوايا، وهو ما يمنح المجسمات ثقلاً وواقعية.
 * - Bloom: توهّج حقيقي لخطوط LED والمصابيح (تلتقط فقط ما سطوعه فوق 1).
 * - ACES ثم SMAA: خريطة الألوان وتنعيم الحواف في آخر السلسلة.
 */
export function Effects() {
  const reduceEffects = useStore((s) => s.reduceEffects);
  if (reduceEffects) return null;
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={0.3} distanceFalloff={0.6} intensity={1.35} quality="medium" halfRes />
      <Bloom mipmapBlur intensity={0.22} luminanceThreshold={1.15} luminanceSmoothing={0.25} radius={0.5} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
    </EffectComposer>
  );
}
