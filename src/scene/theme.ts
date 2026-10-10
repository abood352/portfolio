import { Color, type AmbientLight, type DirectionalLight, type Fog, type HemisphereLight, type Light, type Scene } from 'three';
import { palette } from '../config/tokens';
import { floorTexture } from '../lib/canvas';
import type { Theme } from '../store/useStore';
import { mats } from './materials';

const { forest, wheat, charcoal } = palette;

/**
 * مظهر المشهد لكل ثيم. الثيم الفاتح ليس عكساً للألوان: هو قاعة جصّية فاتحة
 * في ضوء النهار بسقف ولمسات خضراء، والداكن قاعة ليلية خضراء بإضاءة ذهبية.
 * كل الألوان من لوحة الهوية؛ عدّل القيم هنا لتغيير أي من المظهرين.
 */
interface Look {
  materials: Partial<Record<keyof typeof mats, string>>;
  background: string;
  fog: string;
  ambient: { color: string; intensity: number };
  hemi: { sky: string; ground: string; intensity: number };
  sun: number;
  /** معامل شدة الكشافات الجدارية والإضاءات الموضعية */
  accent: number;
  environment: number;
  exposure: number;
  /** سطوع شاشات المشاريع في وضع السكون */
  screenIdle: number;
  /** شفافية حزمة الضوء الهابطة من الفتحة السماوية */
  shaft: number;
}

export const looks: Record<Theme, Look> = {
  dark: {
    materials: {
      wall: forest.base,
      wallExtruded: forest.base,
      wallDark: forest.deep,
      stoneLight: wheat.light,
      stoneDark: charcoal.base,
      metalDark: charcoal.deep,
      ground: charcoal.deep,
      foliage: forest.base,
      water: forest.base,
      litPlaster: wheat.deep,
      floor: charcoal.white,
    },
    background: charcoal.deep,
    fog: forest.deep,
    ambient: { color: forest.light, intensity: 0.42 },
    hemi: { sky: wheat.light, ground: forest.deep, intensity: 0.58 },
    sun: 1.5,
    accent: 1,
    environment: 0.55,
    exposure: 1,
    screenIdle: 0.58,
    shaft: 0.085,
  },
  light: {
    materials: {
      wall: wheat.light,
      wallExtruded: wheat.light,
      wallDark: forest.base,
      stoneLight: charcoal.white,
      stoneDark: wheat.deep,
      metalDark: charcoal.base,
      ground: wheat.base,
      foliage: forest.light,
      water: forest.light,
      litPlaster: charcoal.white,
      floor: charcoal.white,
    },
    background: wheat.light,
    fog: wheat.light,
    ambient: { color: wheat.light, intensity: 1.05 },
    hemi: { sky: charcoal.white, ground: wheat.base, intensity: 1.1 },
    sun: 2.3,
    accent: 0.4,
    environment: 0.9,
    exposure: 0.92,
    screenIdle: 0.9,
    shaft: 0.03,
  },
};

/** قيم يقرؤها المشهد كل إطار (السطوع العام، سطوع الشاشات، حزمة الضوء). */
export const sceneLook = { exposure: 1, screenIdle: looks.dark.screenIdle, shaft: looks.dark.shaft };

const cache = new Map<string, Color>();
const color = (hex: string) => {
  let c = cache.get(hex);
  if (!c) cache.set(hex, (c = new Color(hex)));
  return c;
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * يطبّق مزيجاً بين المظهرين (0 = داكن، 1 = فاتح) على الخامات المشتركة والإضاءة والخلفية.
 * يُستدعى كل إطار أثناء انتقال الثيم، فتتحوّل القاعة تدريجياً دون أي فلتر CSS على الـCanvas.
 */
export function applyLook(scene: Scene, k: number) {
  const { dark, light } = looks;
  for (const key of Object.keys(dark.materials) as (keyof typeof mats)[]) {
    mats[key].color.lerpColors(color(dark.materials[key]!), color(light.materials[key]!), k);
  }
  // خامة الأرضية نفسها تتبدّل عند منتصف الانتقال (بلاط داكن ↔ بلاط فاتح)
  const floorMap = floorTexture(k > 0.5 ? 'light' : 'dark');
  if (mats.floor.map !== floorMap) {
    mats.floor.map = floorMap;
    mats.floor.needsUpdate = true;
  }

  (scene.background as Color).lerpColors(color(dark.background), color(light.background), k);
  (scene.fog as Fog).color.lerpColors(color(dark.fog), color(light.fog), k);
  scene.environmentIntensity = mix(dark.environment, light.environment, k);

  const accent = mix(dark.accent, light.accent, k);
  scene.traverse((object) => {
    const lightObject = object as Light;
    if (!lightObject.isLight) return;
    if (object.name === 'ambient') {
      (object as AmbientLight).color.lerpColors(color(dark.ambient.color), color(light.ambient.color), k);
      lightObject.intensity = mix(dark.ambient.intensity, light.ambient.intensity, k);
    } else if (object.name === 'hemi') {
      const hemi = object as HemisphereLight;
      hemi.color.lerpColors(color(dark.hemi.sky), color(light.hemi.sky), k);
      hemi.groundColor.lerpColors(color(dark.hemi.ground), color(light.hemi.ground), k);
      hemi.intensity = mix(dark.hemi.intensity, light.hemi.intensity, k);
    } else if (object.name === 'sun') {
      (object as DirectionalLight).intensity = mix(dark.sun, light.sun, k);
    } else {
      // أول مرة: نحفظ الشدة الأصلية لنضربها في معامل الثيم لاحقاً
      object.userData.base ??= lightObject.intensity;
      lightObject.intensity = object.userData.base * accent;
    }
  });

  sceneLook.exposure = mix(dark.exposure, light.exposure, k);
  sceneLook.screenIdle = mix(dark.screenIdle, light.screenIdle, k);
  sceneLook.shaft = mix(dark.shaft, light.shaft, k);
}
