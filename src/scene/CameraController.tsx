import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { cameraSettings, PORTRAIT_ASPECT, progressToScene, samplePath, validateCameraPath } from '../config/camera';
import { anchors, arcade, gallerySlots, half } from '../config/room';
import { projects } from '../data/projects';
import { motion, useStore } from '../store/useStore';
import { motionReduced } from '../lib/motion';

const pathPos = new Vector3();
const pathTgt = new Vector3();
const focusPos = new Vector3();
const focusTgt = new Vector3();
const right = new Vector3();
const forward = new Vector3();
const UP = new Vector3(0, 1, 0);

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * نابض بتخميد حرج (SmoothDamp): يلحق بالهدف دون تجاوزه ودون انقطاع في السرعة،
 * فلا تهتز الكاميرا عند توقف التمرير ولا تقفز عند تغيير الاتجاه.
 */
function smoothDamp(current: number, target: number, velocity: { v: number }, smoothTime: number, maxSpeed: number, dt: number) {
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const maxChange = maxSpeed * smoothTime;
  const change = MathUtils.clamp(current - target, -maxChange, maxChange);
  const goal = current - change;
  const temp = (velocity.v + omega * change) * dt;
  velocity.v = (velocity.v - omega * temp) * exp;
  let out = goal + (change + temp) * exp;
  if (target - current > 0 === out > target) {
    out = target;
    velocity.v = 0;
  }
  return out;
}

/**
 * يحرّك الكاميرا على مسار ثابت يقوده التمرير.
 * الكاميرا لا تتبع «موضعاً» بل «تقدّماً» على المنحنى، فتبقى دائماً فوق المسار المدروس
 * ولا تخترق جداراً مهما كانت سرعة التمرير أو القفز بين المشاهد.
 */
export function CameraController() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const baseFov = useRef<number>(cameraSettings.fov);
  const portrait = useRef(false);
  // على شاشات اللمس يبقى «المؤشر» عند آخر لمسة، فانزياح النظر معه يُميل المشهد بلا سبب
  const touch = useRef(typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  const state = useRef({ intro: 0, focus: 0, focusId: null as string | null, look: new Vector3(), ready: false, velocity: { v: 0 }, dim: undefined as HTMLElement | null | undefined });

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const report = validateCameraPath();
    const portraitReport = validateCameraPath(true);
    Object.assign(window, { __cameraReport: report, __cameraReportPortrait: portraitReport, __motion: motion });
    if (portraitReport.issues.length) console.warn('[camera] المسار الطولي يقترب من عائق عند:', portraitReport.issues.slice(0, 12));
    if (report.issues.length) console.warn('[camera] المسار يقترب من عائق عند:', report.issues.slice(0, 12), report);
    else console.info('[camera] path OK', JSON.stringify({ ...report, issues: 0 }));
  }, []);

  // مجال رؤية أوسع على الشاشات المربعة والطولية حتى يبقى الجدار كاملاً ضمن الإطار
  useEffect(() => {
    const aspect = size.width / size.height;
    const base = Math.tan(MathUtils.degToRad(cameraSettings.fov / 2));
    const fov = aspect >= 1.75 ? cameraSettings.fov : MathUtils.radToDeg(2 * Math.atan((base * 1.75) / aspect));
    baseFov.current = Math.min(fov, 85);
    portrait.current = aspect < PORTRAIT_ASPECT;
  }, [size]);

  // الاقتراب من المشروع والعودة منه: حركة موقوتة بمنحنى تسارع سينمائي
  useEffect(() => {
    const s = state.current;
    return useStore.subscribe((now, before) => {
      if (now.activeProject === before.activeProject) return;
      const opening = !!now.activeProject;
      if (opening) s.focusId = now.activeProject;
      const fresh = opening && !before.activeProject;
      gsap.killTweensOf(s, 'focus');
      // التنقل بين مشروع وآخر يبقى في وضع التركيز، فالكاميرا تنزلق بينهما مباشرة
      if (opening && !fresh) return;
      gsap.to(s, {
        focus: opening ? 1 : 0,
        duration: motionReduced() ? 0.01 : opening ? cameraSettings.focusIn : cameraSettings.focusOut,
        ease: opening ? 'power3.inOut' : 'power2.inOut',
      });
    });
  }, []);

  useFrame((three, rawDt) => {
    if (useStore.getState().cleanView) return;
    const dt = Math.min(rawDt, 0.1);
    const s = state.current;
    const { entered, scene, set, introDone } = useStore.getState();
    const reducedMotion = motionReduced();

    // 1) تقدّم الكاميرا يلحق بتقدّم التمرير بنابض مخمَّد وسرعة قصوى محددة
    motion.camera = smoothDamp(
      motion.camera,
      motion.scroll,
      s.velocity,
      reducedMotion ? 0.08 : cameraSettings.smoothTime,
      reducedMotion ? 6 : cameraSettings.maxSpeed,
      dt,
    );
    if (motion.snap) {
      motion.camera = motion.scroll;
      s.velocity.v = 0;
      s.intro = 1;
    }
    const { transit } = samplePath(motion.camera, pathPos, pathTgt, portrait.current);

    const sceneNow = progressToScene(motion.camera);
    if (sceneNow !== scene) set({ scene: sceneNow });

    // 2) حركة الافتتاح: اقتراب هادئ من خارج المبنى مع إضاءة تتصاعد
    if (entered && s.intro < 1) {
      s.intro = motion.skipIntro || reducedMotion ? 1 : Math.min(1, s.intro + dt / cameraSettings.introDuration);
      if (s.intro === 1 && !introDone) set({ introDone: true });
    }
    const introLeft = 1 - easeOutCubic(s.intro);
    pathPos.x += cameraSettings.introOffset[0] * introLeft;
    pathPos.y += cameraSettings.introOffset[1] * introLeft;
    pathPos.z += cameraSettings.introOffset[2] * introLeft;

    // 3) التركيز على مشروع مفتوح
    if (s.focus > 0.0005 && s.focusId) {
      const slot = gallerySlots[projects.findIndex((p) => p.id === s.focusId)];
      if (slot) {
        const [x, y, w, h] = slot;
        const aspect = camera.aspect;
        const tanV = Math.tan(MathUtils.degToRad(baseFov.current / 2));
        const portrait = aspect < 1;
        // اللوحة الجانبية تغطي جزءاً من الشاشة، فنُزيح الكاميرا لتظهر الشاشة في الجزء الحر
        const freeW = portrait ? 1 : 0.5;
        const freeH = portrait ? 0.42 : 1;
        const dist = Math.max(h / (2 * tanV * freeH), w / (2 * tanV * aspect * freeW)) * 1.25;
        const viewH = 2 * tanV * dist;
        // تبقى الكاميرا داخل القاعة حتى عند التركيز على الشاشات الطرفية
        const limitX = half.x - arcade.depth - 1;
        const goalX = MathUtils.clamp(x - (portrait ? 0 : viewH * aspect * 0.23), -limitX, limitX);
        // على الهاتف تبقى الكاميرا بارتفاع الوقوف وتميل نظرتها للأسفل، فتظهر الشاشة فوق الورقة السفلية
        const goalY = portrait ? Math.max(y, 1.5) : y;
        const lookDrop = portrait ? viewH * 0.24 : 0;
        // عند التنقل بين المشاريع تنزلق نقطة التركيز بنعومة بدل القفز
        const glide = s.focus < 0.02 || reducedMotion ? 1 : 1 - Math.exp(-dt * 4.5);
        focusPos.x += (goalX - focusPos.x) * glide;
        focusPos.y += (goalY - focusPos.y) * glide;
        focusPos.z += (anchors.galleryZ + dist - focusPos.z) * glide;
        focusTgt.set(focusPos.x, focusPos.y - lookDrop, anchors.galleryZ);
        const k = s.focus;
        pathPos.lerp(focusPos, k);
        pathTgt.lerp(focusTgt, k);
        // قوس خفيف: الكاميرا ترتفع قليلاً في منتصف الاقتراب بدل خط مستقيم جامد
        pathPos.y += Math.sin(k * Math.PI) * 0.12;
      }
    }
    const light = (0.04 + 0.96 * smooth(Math.min(1, s.intro * 1.6))) * (1 - 0.22 * s.focus);
    if (s.dim === undefined) s.dim = document.getElementById('stage-dim');
    if (s.dim) s.dim.style.opacity = String(1 - light);

    // 4) انزياح خفيف للنظر مع المؤشر يمنح المشهد حياة دون دوار
    if (!reducedMotion && !touch.current) {
      const amount = cameraSettings.parallax * (1 - s.focus);
      forward.subVectors(pathTgt, pathPos).normalize();
      right.crossVectors(forward, UP).normalize();
      pathTgt.addScaledVector(right, three.pointer.x * amount);
      pathTgt.y += three.pointer.y * amount * 0.5;
    }

    // 5) مجال الرؤية يتنفس قليلاً أثناء العبور
    const fov = baseFov.current + (reducedMotion ? 0 : cameraSettings.fovBreath * transit * (1 - s.focus));
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    camera.position.copy(pathPos);
    if (!s.ready) {
      s.look.copy(pathTgt);
      s.ready = true;
    }
    s.look.lerp(pathTgt, motion.snap ? 1 : 1 - Math.exp(-dt * 7));
    camera.lookAt(s.look);
  });

  return null;
}
