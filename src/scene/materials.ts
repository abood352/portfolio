import { AdditiveBlending, Color, MeshBasicMaterial, MeshStandardMaterial, Vector2 } from 'three';
import { palette } from '../config/tokens';
import { fadeTexture, floorTexture, plasterTexture } from '../lib/canvas';
import { surfaceMaps } from '../lib/surfaceMaps';
import { room } from '../config/room';

const { forest, wheat, umber, charcoal } = palette;

/** معامل سطوع محايد يُضرب في خامة شاشة (ليس لوناً من الهوية). */
export const brightness = (v: number) => new Color(v, v, v);

/**
 * خامات مشتركة: مشاركة الخامة بين المجسمات تقلل تبديل الحالة وعدد البرامج المظلِّلة.
 * الخامات ثابتة في الحالتين (مصابيح مضاءة/مطفأة): قاعة جصّية فاتحة بسقف ولمسات خضراء.
 * الذي يتغير هو الضوء الواقع عليها، وخامات «التوهّج» التابعة للمصابيح (انظر theme.ts).
 */
export const mats = {
  /** جدران صندوقية (UV من 0 إلى 1 على كامل الوجه) */
  wall: new MeshStandardMaterial({ color: wheat.light, roughness: 1, map: plasterTexture(2, 0.5), ...surfaceMaps('plaster', 8, 3), normalScale: new Vector2(0.18, 0.18) }),
  /** جدران مبثوقة (UV بالمتر) */
  wallExtruded: new MeshStandardMaterial({ color: wheat.light, roughness: 1, map: plasterTexture(0.16, 0.5), ...surfaceMaps('plaster', 0.8), normalScale: new Vector2(0.18, 0.18) }),
  wallDark: new MeshStandardMaterial({ color: forest.base, roughness: 0.82 }),
  gold: new MeshStandardMaterial({ color: wheat.base, metalness: 0.85, roughness: 0.3 }),
  goldMatte: new MeshStandardMaterial({ color: wheat.deep, metalness: 0.4, roughness: 0.6 }),
  stoneLight: new MeshStandardMaterial({ color: charcoal.white, roughness: 0.95, map: plasterTexture(0.35, 0.35), ...surfaceMaps('plaster', 2), normalScale: new Vector2(0.22, 0.22) }),
  stoneDark: new MeshStandardMaterial({ color: wheat.deep, roughness: 0.88 }),
  metalDark: new MeshStandardMaterial({ color: charcoal.deep, metalness: 0.65, roughness: 0.38 }),
  /** أرضية القاعة الحجرية المصقولة */
  floor: new MeshStandardMaterial({ map: floorTexture('light'), color: brightness(0.72), roughness: 0.46, metalness: 0, ...surfaceMaps('stone', room.width, room.depth), normalScale: new Vector2(0.22, 0.22) }),
  /** الأرض الخارجية أمام المبنى */
  ground: new MeshStandardMaterial({ color: charcoal.base, metalness: 0, roughness: 0.9, ...surfaceMaps('stone', 70, 50), normalScale: new Vector2(0.3, 0.3) }),
  umber: new MeshStandardMaterial({ color: umber.light, roughness: 0.75 }),
  umberDeep: new MeshStandardMaterial({ color: umber.base, roughness: 0.85 }),
  foliage: new MeshStandardMaterial({ color: forest.light, roughness: 0.95, flatShading: true }),
  water: new MeshStandardMaterial({ color: forest.light, roughness: 0.06, metalness: 0.6 }),
  /** ماء جارٍ: نافورة وقطرات */
  waterFlow: new MeshBasicMaterial({ color: charcoal.white, transparent: true, opacity: 0.42, depthWrite: false }),

  /* ── خامات تتبع المصابيح: تنطفئ وتضيء معها (theme.ts) ── */
  /** عدسات المصابيح والفوانيس */
  bulb: new MeshBasicMaterial({ color: wheat.light, toneMapped: false }),
  glowWheat: new MeshBasicMaterial({ color: wheat.light, toneMapped: false }),
  /** شرائط الإضاءة المخفية */
  glowGold: new MeshBasicMaterial({ color: wheat.base, toneMapped: false }),
  /** الإضاءة الخلفية لألواح المشربية */
  glowForest: new MeshBasicMaterial({ color: forest.light, toneMapped: false }),
  /** غسل ضوئي أعلى إيوان المشاريع */
  wash: new MeshBasicMaterial({
    map: fadeTexture(),
    color: wheat.base,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }),

  /* ── ضوء القمر: ثابت لا يتأثر بالمفتاح ── */
  /** لوح الفتحة السماوية المضاء بالقمر */
  skyGlow: new MeshBasicMaterial({ color: new Color(wheat.light).multiplyScalar(0.6), toneMapped: false }),
  /** جوانب البئر الضوئي */
  litPlaster: new MeshBasicMaterial({ color: new Color(wheat.deep).multiplyScalar(0.45) }),
};
