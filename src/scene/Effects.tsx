import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

/**
 * المعالجة اللاحقة (في وضع «جودة عالية» فقط):
 * - N8AO: تظليل محيطي يُظهر التقاء الأسطح والزوايا، وهو ما يمنح المجسمات ثقلاً وواقعية.
 * - Bloom: توهّج حقيقي لخطوط LED والمصابيح (تلتقط فقط ما سطوعه فوق 1).
 * - ACES ثم SMAA: خريطة الألوان وتنعيم الحواف في آخر السلسلة.
 */
export function Effects() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={0.75} distanceFalloff={0.8} intensity={2.1} quality="medium" halfRes />
      <Bloom mipmapBlur intensity={0.5} luminanceThreshold={1.0} luminanceSmoothing={0.25} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
    </EffectComposer>
  );
}
