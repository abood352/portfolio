import { Color, type AmbientLight, type HemisphereLight, type Light, type Scene } from 'three';
import { palette } from '../config/tokens';
import { mats } from './materials';

const { forest, wheat, charcoal } = palette;

/**
 * إضاءة القاعة فعلية: الخامات ثابتة لا تتغير، والذي يتغير هو المصابيح نفسها.
 *
 * - «المصابيح مضاءة» (الثيم الفاتح): الثريات المعلّقة، كشافات السقف، الفوانيس، مصباح المكتب
 *   وشرائط الإضاءة المخفية كلها تعمل، ومعها ضوء منعكس يملأ القاعة.
 * - «المصابيح مطفأة» (الثيم الداكن): تنطفئ كل تلك المصادر فعلاً، ولا يبقى إلا ضوء القمر
 *   الهابط من الفتحة السماوية وتوهّج الشاشات.
 *
 * عدّل القيم هنا لضبط الحالتين.
 */
export const lighting = {
  /** الضوء المحيط والمنعكس: [مطفأة، مضاءة] */
  ambient: { off: { color: forest.light, intensity: 0.32 }, on: { color: wheat.light, intensity: 0.4 } },
  hemi: {
    off: { sky: forest.light, ground: forest.deep, intensity: 0.26 },
    on: { sky: charcoal.white, ground: wheat.base, intensity: 0.55 },
  },
  /**
   * الضوء الموجَّه من الفتحة السماوية (مصدر الظلال): قمر خافت والمصابيح مطفأة،
   * وإضاءة علوية أقوى وهي مضاءة. الضوء المحيط منخفض عمداً ليبقى للظلال والتدرّج حضور،
   * فالإضاءة المحيطة العالية هي ما يسطّح المشهد ويحرق الأسطح الفاتحة.
   */
  sun: { off: 0.42, on: 1.0 },
  environment: { off: 0.08, on: 0.7 },
  /** ما يتبقى من توهّج عدسة المصباح وهو مطفأ (زجاج معتم لا أسود تام) */
  glowOff: 0.05,
  /** سطوع شاشات المشاريع في وضع السكون */
  screenIdle: { off: 0.72, on: 0.95 },
  /** شفافية حزمة ضوء القمر */
  shaft: 0.06,
  /** شدة الغسل الضوئي الوهمي أعلى إيوان المشاريع عند الإضاءة */
  wash: 0.3,
};

/** قيم يقرؤها المشهد كل إطار. `power` = نسبة إضاءة المصابيح (0 مطفأة، 1 مضاءة). */
export const sceneLook = { exposure: 1, screenIdle: lighting.screenIdle.off, shaft: lighting.shaft, power: 0 };

/** الخامات المتوهّجة التابعة للمصابيح: تنطفئ معها وتضيء معها */
const lampGlow = [
  { material: mats.bulb, base: new Color(wheat.light) },
  { material: mats.glowWheat, base: new Color(wheat.light) },
  { material: mats.glowGold, base: new Color(wheat.base) },
  { material: mats.glowForest, base: new Color(forest.light) },
];

const baseIntensity = new WeakMap<Light, number>();
const cache = new Map<string, Color>();
const color = (hex: string) => {
  let c = cache.get(hex);
  if (!c) cache.set(hex, (c = new Color(hex)));
  return c;
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * يطبّق حالة الإضاءة (k من 0 = مطفأة إلى 1 = مضاءة) على مصادر الضوء الحقيقية وعدساتها.
 * يُستدعى كل إطار أثناء الانتقال، فتخفت المصابيح أو تتوهّج تدريجياً.
 */
export function applyLook(scene: Scene, k: number) {
  const { ambient, hemi, environment, glowOff, sun } = lighting;

  for (const { material, base } of lampGlow) material.color.copy(base).multiplyScalar(glowOff + (1 - glowOff) * k);
  mats.wash.opacity = lighting.wash * k;
  scene.environmentIntensity = mix(environment.off, environment.on, k);

  scene.traverse((object) => {
    const light = object as Light;
    if (!light.isLight) return;
    if (object.name === 'ambient') {
      (object as AmbientLight).color.lerpColors(color(ambient.off.color), color(ambient.on.color), k);
      light.intensity = mix(ambient.off.intensity, ambient.on.intensity, k);
    } else if (object.name === 'hemi') {
      const h = object as HemisphereLight;
      h.color.lerpColors(color(hemi.off.sky), color(hemi.on.sky), k);
      h.groundColor.lerpColors(color(hemi.off.ground), color(hemi.on.ground), k);
      h.intensity = mix(hemi.off.intensity, hemi.on.intensity, k);
    } else if (object.name === 'sun') {
      light.intensity = mix(sun.off, sun.on, k);
    } else if (object.userData.lamp) {
      // مصباح حقيقي: شدته الأصلية مضروبة في نسبة الإضاءة — ينطفئ تماماً عند 0
      // الشدة الأصلية تُحفظ لكل مصباح على حدة (كائن userData مشترك بين المصابيح فلا يصلح للتخزين)
      let base = baseIntensity.get(light);
      if (base === undefined) baseIntensity.set(light, (base = light.intensity));
      light.intensity = base * k;
    }
  });

  sceneLook.power = k;
  sceneLook.screenIdle = mix(lighting.screenIdle.off, lighting.screenIdle.on, k);
}
