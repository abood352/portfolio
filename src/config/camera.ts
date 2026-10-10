import { CatmullRomCurve3, Vector3 } from 'three';
import { arcade, fountain, half, platform, room, skylight, vestibule } from './room';

/**
 * مسار الكاميرا. عدّل هذا الملف لتغيير الرحلة كاملة.
 *
 * - كل عقدة تحدد موضع الكاميرا `position` والنقطة التي تنظر إليها `target`.
 * - العقدة التي تحمل `scene` هي نقطة توقف (مشهد)، وما عداها نقاط عبور
 *   تشكّل انحناء المسار: الدخول عبر الدهليز، الالتفاف حول البحرة، ثم الدوران
 *   مع عقارب الساعة حول القاعة.
 * - يمر منحنيا Catmull-Rom (للموضع وللنظر) عبر العقد بالترتيب.
 */
export type SceneId = 'entrance' | 'about' | 'projects' | 'workspace' | 'contact';

interface PathNode {
  position: [number, number, number];
  target: [number, number, number];
  scene?: SceneId;
}

export const cameraNodes: PathNode[] = [
  { scene: 'entrance', position: [0, 1.9, 18.8], target: [0, 2.7, 7] },
  { position: [0, 1.78, 12.4], target: [0, 2.2, 4] },
  { position: [0, 1.72, 9.3], target: [-0.8, 2.05, 2] },
  { position: [-1.7, 1.8, 6.8], target: [-6, 2.2, 2.6] },
  { scene: 'about', position: [-3.3, 1.95, 3.3], target: [-7.9, 2.3, 3.0] },
  { position: [-3.1, 2.1, 0.1], target: [-5.6, 2.45, -7.6] },
  { scene: 'projects', position: [0, 2.4, -1.6], target: [0, 2.6, -9.9] },
  // الاستوديو: لقطة واسعة تكشفه كاملاً ← أمامية للمكتب والشاشات ← قريبة ← جانبية للحاسوب والكرسي
  { position: [1.3, 2.45, -1.3], target: [7.6, 2.3, 1.5] },
  { scene: 'workspace', position: [3.0, 1.95, 1.4], target: [7.9, 2.3, 1.4] },
  { position: [4.4, 1.6, 1.25], target: [7.3, 1.45, 1.35] },
  { position: [4.2, 1.62, 3.9], target: [6.4, 1.05, 1.7] },
  { position: [4.3, 1.9, 5.3], target: [6.7, 2.3, 8.8] },
  { scene: 'contact', position: [5.2, 1.92, 5.8], target: [5.2, 2.45, 9.9] },
];

/**
 * مسار الشاشات الطولية (الهواتف). مجال الرؤية الأفقي هناك ضيق، فلا يدخل جدار كامل
 * في الإطار من نقطة واحدة. لذلك تقترب الكاميرا أكثر وتمشي بمحاذاة الجدران:
 * تمر على شاشات المشاريع اليسرى، تتوقف عند الوسطى، ثم تمر على اليمنى،
 * وتمسح لوحة المهارات قبل وبعد التوقف عند المكتب.
 */
export const cameraNodesPortrait: PathNode[] = [
  { scene: 'entrance', position: [0, 1.9, 18.8], target: [0, 2.7, 7] },
  { position: [0, 1.78, 12.4], target: [0, 2.2, 4] },
  { position: [0, 1.72, 9.3], target: [-0.8, 2.05, 2] },
  { position: [-1.7, 1.8, 6.8], target: [-6, 2.2, 2.8] },
  { scene: 'about', position: [-2.4, 1.95, 3.1], target: [-7.9, 2.3, 3.0] },
  { position: [-3.4, 2.2, -1.2], target: [-5.2, 2.5, -8] },
  { position: [-3.7, 2.3, -3.6], target: [-4.0, 2.45, -9.9] },
  { scene: 'projects', position: [0, 2.35, -3.2], target: [0, 2.25, -9.9] },
  { position: [3.8, 2.3, -3.6], target: [4.0, 2.55, -9.9] },
  { position: [3.0, 2.3, -1.2], target: [7.4, 2.6, 0.4] },
  { scene: 'workspace', position: [3.2, 1.9, 1.4], target: [7.9, 2.0, 1.4] },
  { position: [4.4, 1.62, 1.35], target: [7.3, 1.45, 1.4] },
  { position: [4.2, 1.62, 3.9], target: [6.4, 1.1, 1.9] },
  { position: [4.2, 1.95, 5.1], target: [6.6, 2.4, 8.7] },
  { scene: 'contact', position: [5.2, 1.92, 5.5], target: [5.2, 2.45, 9.9] },
];

export const scenes: { id: SceneId; label: string; caption: string }[] = [
  { id: 'entrance', label: 'المدخل', caption: 'ادخل المعرض' },
  { id: 'about', label: 'من أنا', caption: 'تعريف مختصر' },
  { id: 'projects', label: 'المشاريع', caption: 'انقر على أي شاشة لعرض التفاصيل' },
  { id: 'workspace', label: 'المكتب والمهارات', caption: 'مرّر فوق أي مهارة لعرضها على الشاشة' },
  { id: 'contact', label: 'التواصل', caption: 'لنبنِ شيئاً معاً' },
];

export const cameraSettings = {
  fov: 50,
  /** طول التمرير المخصص لكل انتقال بين مشهدين (بوحدة ارتفاع الشاشة) */
  scrollPerTransition: 1.5,
  /**
   * مقدار التمهّل عند المشاهد (0 = سرعة ثابتة، 1 = توقف تام عند كل مشهد).
   * قيمة متوسطة تُبقي الحركة مستمرة مع إبطاء واضح أمام كل محطة.
   */
  dwell: 0.72,
  /** زمن لحاق الكاميرا بالتمرير بالثواني (نابض بتخميد حرج — بلا اهتزاز ولا تجاوز) */
  smoothTime: 0.55,
  /** أقصى سرعة على المسار (جزء من الرحلة في الثانية) لمنع القفز عند التنقل المباشر */
  maxSpeed: 0.3,
  /** أثناء العبور ينظر جزء من الكاميرا إلى «أمام الطريق» فتبدو المنعطفات كمشي حقيقي */
  lookAhead: 0.42,
  lookAheadDistance: 5,
  /** اتساع طفيف لمجال الرؤية في منتصف الانتقال يوحي بالسرعة */
  fovBreath: 2.5,
  /** مدة حركة الافتتاح بالثواني، وإزاحة البداية عن أول عقدة */
  introDuration: 4.2,
  introOffset: [0, 1.1, 9] as [number, number, number],
  /** مقدار انزياح النظر مع حركة المؤشر (بالمتر عند الهدف) */
  parallax: 0.2,
  /** مدتا الاقتراب من المشروع والعودة منه بالثواني */
  focusIn: 1.25,
  focusOut: 1.0,
} as const;

interface CameraPath {
  position: CatmullRomCurve3;
  target: CatmullRomCurve3;
  /** نسبة طول القوس عند كل مشهد */
  sceneArc: number[];
  length: number;
}

/**
 * يبني منحنيي Catmull-Rom (للموضع وللنظر) ونِسَب طول القوس عند المشاهد.
 * التقدّم يُحوَّل إلى مسافة مقطوعة على المنحنى (لا إلى وسيط المنحنى الخام)،
 * فتكون سرعة الكاميرا منتظمة مهما تباعدت العقد.
 */
function buildPath(nodes: PathNode[]): CameraPath {
  const position = new CatmullRomCurve3(nodes.map((n) => new Vector3(...n.position)), false, 'centripetal');
  const target = new CatmullRomCurve3(nodes.map((n) => new Vector3(...n.target)), false, 'centripetal');
  position.arcLengthDivisions = 600;
  const lengths = position.getLengths(600);
  const length = lengths[lengths.length - 1];
  const last = nodes.length - 1;
  const sceneArc = scenes.map((s) => {
    const node = nodes.findIndex((n) => n.scene === s.id);
    return lengths[Math.round((node / last) * 600)] / length;
  });
  return { position, target, sceneArc, length };
}

const paths = { landscape: buildPath(cameraNodes), portrait: buildPath(cameraNodesPortrait) };

/** الشاشة تُعدّ طولية (مسار الهاتف) إذا كانت نسبة العرض إلى الارتفاع أقل من هذا الحد */
export const PORTRAIT_ASPECT = 0.8;

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

const tangent = new Vector3();

export interface PathSample {
  /** 0 عند المشاهد و1 في منتصف الانتقال */
  transit: number;
}

/** يحسب موضع الكاميرا ونقطة النظر لتقدّم معيّن (0–1). */
export function samplePath(progress: number, outPosition: Vector3, outTarget: Vector3, portrait = false): PathSample {
  const { position: positionCurve, target: targetCurve, sceneArc } = portrait ? paths.portrait : paths.landscape;
  const span = scenes.length - 1;
  const s = clamp01(progress) * span;
  const i = Math.min(Math.floor(s), span - 1);
  const f = s - i;
  const { dwell, lookAhead, lookAheadDistance } = cameraSettings;
  const eased = f + (easeInOutSine(f) - f) * dwell;
  const arc = sceneArc[i] + (sceneArc[i + 1] - sceneArc[i]) * eased;
  const t = positionCurve.getUtoTmapping(arc, 0);

  positionCurve.getPoint(t, outPosition);
  targetCurve.getPoint(t, outTarget);

  const transit = Math.sin(Math.PI * f) ** 2;
  if (lookAhead > 0) {
    positionCurve.getTangent(t, tangent);
    const ahead = lookAhead * transit;
    outTarget.x += (outPosition.x + tangent.x * lookAheadDistance - outTarget.x) * ahead;
    outTarget.z += (outPosition.z + tangent.z * lookAheadDistance - outTarget.z) * ahead;
  }
  return { transit };
}

export const sceneProgress = (index: number) => index / (scenes.length - 1);
export const progressToScene = (progress: number) => Math.round(progress * (scenes.length - 1));

/**
 * فحص هندسي يُشغَّل في وضع التطوير: يمسح الرحلة كاملة ويتحقق من
 * 1) عدم اختراق الجدران أو الدهليز أو البحرة أو المكتب، بهامش أمان.
 * 2) عدم وجود قفزات: أقصى إزاحة وأقصى دوران بين عيّنتين متتاليتين.
 */
export function validateCameraPath(portrait = false, samples = 2000) {
  const totalLength = (portrait ? paths.portrait : paths.landscape).length;
  const issues: string[] = [];
  const margin = 0.5;
  const p = new Vector3();
  const tgt = new Vector3();
  const prevP = new Vector3();
  const dir = new Vector3();
  const prevDir = new Vector3();
  let maxStep = 0;
  let maxTurn = 0;
  let minClearance = Infinity;
  const doorHalf = room.door.width / 2 - margin;
  const inner = half.x - arcade.depth;

  for (let k = 0; k <= samples; k++) {
    samplePath(k / samples, p, tgt, portrait);
    dir.subVectors(tgt, p).normalize();
    if (k > 0) {
      maxStep = Math.max(maxStep, p.distanceTo(prevP));
      maxTurn = Math.max(maxTurn, (dir.angleTo(prevDir) * 180) / Math.PI);
    }
    prevP.copy(p);
    prevDir.copy(dir);

    const outside = p.z > half.z + room.wall + margin;
    const inDoorway = Math.abs(p.x) < doorHalf && p.y < room.door.straight;
    const inPassage = p.z > half.z - vestibule.depth - margin && !outside;
    const insideHall = Math.abs(p.x) < inner - margin && p.z > -half.z + 0.4 + margin && p.z <= half.z - vestibule.depth - margin;
    const wallClear = outside ? 9 : inPassage ? doorHalf + margin - Math.abs(p.x) : Math.min(inner - Math.abs(p.x), p.z + half.z - 0.4);
    const fountainClear = Math.hypot(p.x - fountain.x, p.z - fountain.z) - fountain.radius;
    const shaftClear = Math.max(Math.abs(p.x - skylight.x) - skylight.width / 2, Math.abs(p.z - skylight.z) - skylight.length / 2);
    const platformClear = Math.max(platform.x0 - p.x, platform.z0 - p.z, p.z - platform.z1);
    minClearance = Math.min(minClearance, wallClear, fountainClear, platformClear);

    const bad =
      (!outside && !insideHall && !(inPassage && inDoorway)) ||
      fountainClear < margin ||
      shaftClear < 0.15 ||
      platformClear < 0.1 ||
      p.y < 1.4 ||
      (!outside && p.y > room.height - 1.2);
    if (bad) issues.push(`p=${(k / samples).toFixed(3)} → (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
  }
  return {
    issues,
    lengthMeters: +totalLength.toFixed(2),
    /** أقصى إزاحة بين عيّنتين (متر) — قفزة إن كانت أكبر بكثير من المتوسط */
    maxStep: +maxStep.toFixed(4),
    avgStep: +(totalLength / samples).toFixed(4),
    /** أقصى دوران للنظر بين عيّنتين (درجة) */
    maxTurnDeg: +maxTurn.toFixed(3),
    minClearance: +minClearance.toFixed(2),
  };
}
