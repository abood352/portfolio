import { Color, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { palette } from '../config/tokens';
import { floorTexture, plasterTexture } from '../lib/canvas';

const { forest, wheat, umber, charcoal } = palette;

/** معامل سطوع محايد يُضرب في خامة شاشة (ليس لوناً من الهوية). */
export const brightness = (v: number) => new Color(v, v, v);

/**
 * خامات مشتركة: مشاركة الخامة بين المجسمات تقلل تبديل الحالة وعدد البرامج المظلِّلة.
 * كل الألوان من لوحة الهوية؛ التموّج الجصّي خامة رمادية تُضرب في اللون فقط.
 */
export const mats = {
  /** جدران صندوقية (UV من 0 إلى 1 على كامل الوجه) */
  wall: new MeshStandardMaterial({ color: forest.base, roughness: 0.92, map: plasterTexture(2, 0.5) }),
  /** جدران مبثوقة (UV بالمتر) */
  wallExtruded: new MeshStandardMaterial({ color: forest.base, roughness: 0.92, map: plasterTexture(0.16, 0.5) }),
  wallDark: new MeshStandardMaterial({ color: forest.deep, roughness: 0.82 }),
  gold: new MeshStandardMaterial({ color: wheat.base, metalness: 0.85, roughness: 0.3 }),
  goldMatte: new MeshStandardMaterial({ color: wheat.deep, metalness: 0.4, roughness: 0.6 }),
  stoneLight: new MeshStandardMaterial({ color: wheat.light, roughness: 0.92, map: plasterTexture(0.35, 0.35) }),
  stoneDark: new MeshStandardMaterial({ color: charcoal.base, roughness: 0.88 }),
  metalDark: new MeshStandardMaterial({ color: charcoal.deep, metalness: 0.65, roughness: 0.38 }),
  /** أرضية القاعة المصقولة (خامتها تتبدّل مع الثيم) */
  floor: new MeshStandardMaterial({ map: floorTexture('dark'), roughness: 0.3, metalness: 0.28 }),
  /** الأرض الخارجية أمام المبنى */
  ground: new MeshStandardMaterial({ color: charcoal.deep, metalness: 0.4, roughness: 0.55 }),
  umber: new MeshStandardMaterial({ color: umber.light, roughness: 0.75 }),
  umberDeep: new MeshStandardMaterial({ color: umber.base, roughness: 0.85 }),
  foliage: new MeshStandardMaterial({ color: forest.base, roughness: 0.95, flatShading: true }),
  water: new MeshStandardMaterial({ color: forest.base, roughness: 0.06, metalness: 0.7 }),
  glowWheat: new MeshBasicMaterial({ color: wheat.light, toneMapped: false }),
  glowGold: new MeshBasicMaterial({ color: wheat.base, toneMapped: false }),
  glowForest: new MeshBasicMaterial({ color: forest.light, toneMapped: false }),
  /** جص مضاء دافئ (جوانب البئر الضوئي) */
  litPlaster: new MeshBasicMaterial({ color: wheat.deep }),
};
