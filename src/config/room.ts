/**
 * مخطط الغرفة (بالمتر). المحور X: غرب(-) ← شرق(+)، المحور Z: شمال(-) ← جنوب(+).
 *
 *                 شمال  z = -9   ← إيوان المشاريع (تجويف بعمق 0.4م، 6 شاشات)
 *        ┌──────────────────────────────┐
 *        │ ⌒ مشربية            مشربية ⌒ │
 *  غرب   │                              │  شرق
 * x = -7 │ ⌒ «من أنا»    ◯      منصّة   │ x = +7
 *        │              البحرة  المكتب  │
 *        │ ⌒ مشربية   ┌──────┐  التواصل │
 *        └────────────┤ دهليز ├─────────┘
 *                 جنوب  z = +9   ← المدخل المقوّس
 *
 * الجداران الجانبيان مكسوّان بـ«رواق أعمى»: طبقة بسماكة arcade.depth فيها فتحات
 * مقوّسة، فتظهر الشاشات والمشربيات داخل محاريب حقيقية ذات عمق وظلال.
 */
export const room = {
  width: 16,
  depth: 20,
  height: 5.8,
  wall: 0.3,
  /** ارتفاع الواجهة الخارجية (أعلى من السقف لتشكّل تاجاً للمبنى) */
  facadeHeight: 6.8,
  door: { width: 3.2, straight: 2.6 },
  /** منسوب الأرض الخارجية تحت أرضية الغرفة (درجتا المدخل) */
  groundY: -0.24,
} as const;

export const half = { x: room.width / 2, z: room.depth / 2 } as const;

/** الدهليز: ممر مقوّس قصير بين الباب الخارجي والقاعة */
export const vestibule = { halfWidth: 2.5, depth: 1.25, height: 5.0, wall: 0.25 } as const;

/** البحرة (نافورة الفناء) تحت الفتحة السماوية */
export const fountain = { x: 0, z: 2.4, radius: 1.15 } as const;

/** الفتحة السماوية فوق البحرة: [العرض على X، الطول على Z، عمق البئر الضوئي] */
export const skylight = { x: 0, z: 2.4, width: 3.2, length: 4.6, well: 0.9 } as const;

/** منصّة المكتب المرتفعة */
export const platform = { x0: 4.7, x1: 7.6, z0: -2.2, z1: 4.85, height: 0.14 } as const;

export interface ArcadeOpening {
  /** مركز الفتحة على امتداد الجدار (إحداثي Z العالمي) */
  center: number;
  width: number;
  /** فتحة مقوّسة (نصف دائرة) أو بعتبة أفقية عند ارتفاع `top` */
  arch: boolean;
  top: number;
}

/** قمة كل الأقواس على منسوب واحد كما في الأروقة الحقيقية */
const apex = 5.2;
export const arcade = {
  depth: 0.4,
  west: [
    { center: -4.4, width: 3.7, arch: true, top: apex },
    { center: 3.0, width: 4.2, arch: true, top: apex },
    { center: 7.9, width: 2.5, arch: true, top: apex },
  ] as ArcadeOpening[],
  east: [
    { center: -5.6, width: 3.7, arch: true, top: apex },
    { center: 1.4, width: 6.7, arch: false, top: 4.75 },
    { center: 7.8, width: 2.5, arch: true, top: apex },
  ] as ArcadeOpening[],
} as const;

/** إيوان المشاريع: تجويف الجدار الشمالي */
export const iwan = { halfWidth: 6.6, sill: 0.3, lintel: 5.3, depth: 0.4 } as const;

/** فتحة وحيّز كل شاشة مشروع على الجدار الشمالي: [x, y, العرض, الارتفاع] */
export const gallerySlots: readonly [number, number, number, number][] = [
  [0, 3.0, 4.0, 2.25],
  [-4.1, 3.3, 3.2, 1.8],
  [3.75, 3.55, 2.5, 1.4],
  [-3.85, 1.35, 2.7, 1.5],
  [4.2, 1.6, 3.4, 1.9],
  [0, 1.05, 3.0, 1.2],
];

export const anchors = {
  about: { x: -half.x + 0.16, y: 2.3, z: 3.0, w: 3.4, h: 2.0 },
  galleryZ: -half.z + 0.16,
  desk: { x: half.x - 1.45, z: 1.4 },
  skills: { x: half.x - 0.16, y: 3.25, z: 1.4 },
  contact: { x: 5.2, y: 2.45, z: half.z - 0.16 },
} as const;
