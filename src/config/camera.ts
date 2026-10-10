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
  { scene: 'entrance', position: [0, 1.9, 17.5], target: [0, 2.5, 6] },
  { position: [0, 1.78, 11.4], target: [0, 2.1, 3] },
  { position: [0, 1.72, 8.3], target: [-0.8, 2.0, 1.5] },
  { position: [-1.5, 1.8, 6.1], target: [-5.2, 2.2, 2.6] },
  { scene: 'about', position: [-2.7, 1.95, 3.5], target: [-6.9, 2.3, 3.2] },
  { position: [-2.6, 2.1, 0.5], target: [-5.0, 2.4, -6.5] },
  { scene: 'projects', position: [0, 2.35, -1.0], target: [0, 2.5, -8.9] },
  { position: [2.1, 2.15, -0.5], target: [5.6, 2.4, -4.2] },
  { scene: 'workspace', position: [2.4, 1.98, 1.6], target: [6.9, 2.4, 1.6] },
  { position: [3.0, 1.95, 4.3], target: [6.0, 2.35, 7.8] },
  { scene: 'contact', position: [4.55, 1.92, 5.0], target: [4.55, 2.45, 8.9] },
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

const sceneNodeIndex = scenes.map((s) => cameraNodes.findIndex((n) => n.scene === s.id));
const lastNode = cameraNodes.length - 1;

const positionCurve = new CatmullRomCurve3(
  cameraNodes.map((n) => new Vector3(...n.position)),
  false,
  'centripetal',
);
const targetCurve = new CatmullRomCurve3(
  cameraNodes.map((n) => new Vector3(...n.target)),
  false,
  'centripetal',
);
positionCurve.arcLengthDivisions = 600;

/**
 * نسبة طول القوس عند كل مشهد. التقدّم يُحوَّل إلى مسافة مقطوعة على المنحنى
 * (لا إلى وسيط المنحنى الخام)، فتكون سرعة الكاميرا منتظمة مهما تباعدت العقد.
 */
const lengths = positionCurve.getLengths(600);
const totalLength = lengths[lengths.length - 1];
const sceneArc = sceneNodeIndex.map((node) => lengths[Math.round((node / lastNode) * 600)] / totalLength);

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

const tangent = new Vector3();

export interface PathSample {
  /** 0 عند المشاهد و1 في منتصف الانتقال */
  transit: number;
}

/** يحسب موضع الكاميرا ونقطة النظر لتقدّم معيّن (0–1). */
export function samplePath(progress: number, outPosition: Vector3, outTarget: Vector3): PathSample {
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
export function validateCameraPath(samples = 2000) {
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
    samplePath(k / samples, p, tgt);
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
