import * as THREE from 'three';
import { clearShapeCache, dustShape, getShape, type Shape } from './shapes';

export type ParticleTheme = 'dark' | 'light';

export interface Engine {
  readonly count: number;
  show(key: string, tint: readonly [string, string] | null): void;
  setTheme(theme: ParticleTheme): void;
  setReduced(reduced: boolean): void;
  pointer(ndcX: number, ndcY: number, active: boolean): void;
  resize(): void;
  dispose(): void;
}

const FOV = 45;
const CAM_Z = 10;
const MORPH_SECONDS = 2.2;

const vertex = /* glsl */ `
attribute vec3 aFrom;
attribute vec3 aTo;
attribute vec4 aRand;
uniform float uTime;
uniform float uMorph;
uniform float uPx;
uniform float uMotion;
uniform float uRepel;
uniform vec2 uMouse;
varying float vR;
void main() {
  float m = clamp(uMorph * 1.5 - aRand.w * 0.5, 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);
  vec3 p = mix(aFrom, aTo, m);
  float travel = sin(m * 3.14159);
  p += (aRand.xyz - 0.5) * 3.2 * travel * uMotion;
  p += vec3(
    sin(uTime * 0.6 + aRand.x * 40.0 + p.y * 0.8),
    cos(uTime * 0.5 + aRand.y * 40.0 + p.x * 0.8),
    sin(uTime * 0.4 + aRand.z * 40.0)
  ) * 0.04 * uMotion;
  vec2 d = p.xy - uMouse;
  float l = length(d);
  p.xy += normalize(d + vec2(1e-4)) * smoothstep(1.7, 0.0, l) * uRepel * 0.9;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float sz = 0.55 + fract(aRand.w * 91.7) * 1.1;
  vR = fract(aRand.w * 13.7);
  gl_PointSize = max(1.0, uPx * sz * (1.0 + travel * 0.4) / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const fragment = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uTint1;
uniform vec3 uTint2;
uniform float uTintAmt;
uniform float uAlpha;
varying float vR;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  a = a * a * (1.4 - 0.4 * a);
  vec3 col = mix(uColor, mix(uTint1, uTint2, vR), uTintAmt);
  gl_FragColor = vec4(col, a * uAlpha);
}`;

const lighten = (c: THREE.Color, amt: number) => c.lerp(new THREE.Color(1, 1, 1), amt);

export function createEngine(canvas: HTMLCanvasElement, count: number): Engine {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.z = CAM_Z;

  const initial: Shape = dustShape(count);
  const geometry = new THREE.BufferGeometry();
  const aFrom = new THREE.BufferAttribute(new Float32Array(initial.pos), 3).setUsage(THREE.DynamicDrawUsage);
  const aTo = new THREE.BufferAttribute(new Float32Array(initial.pos), 3).setUsage(THREE.DynamicDrawUsage);
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < rand.length; i++) rand[i] = Math.random();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aFrom', aFrom);
  geometry.setAttribute('aTo', aTo);
  geometry.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);

  const uniforms = {
    uTime: { value: 0 },
    uMorph: { value: 1 },
    uPx: { value: 100 },
    uMotion: { value: 1 },
    uRepel: { value: 0 },
    uMouse: { value: new THREE.Vector2(1e3, 1e3) },
    uColor: { value: new THREE.Color('#b9a779') },
    uTint1: { value: new THREE.Color('#b9a779') },
    uTint2: { value: new THREE.Color('#b9a779') },
    uTintAmt: { value: 0 },
    uAlpha: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  let theme: ParticleTheme = 'dark';
  let reduced = false;
  let disposed = false;
  let raf = 0;
  let last = 0;
  let morph = 1;
  let currentKey = '';
  let pendingKey = '';
  let center = true;
  /** half-width (world units) of the current target shape; drives the fit-to-viewport scale */
  let shapeHalfW = 4.5;
  let tintKey: readonly [string, string] | null = null;
  let aspect = 1;
  let width = 1;
  let height = 1;
  let ptrX = 0, ptrY = 0, ptrOn = false;

  const targetTint1 = new THREE.Color();
  const targetTint2 = new THREE.Color();
  let targetAmt = 0;
  const targetPos = new THREE.Vector3();
  let targetScale = 1;

  const applyTheme = () => {
    const dark = theme === 'dark';
    uniforms.uColor.value.set(dark ? '#b9a779' : '#054239');
    material.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    uniforms.uAlpha.value = dark ? 0.9 : 0.8;
    material.needsUpdate = true;
    applyTint();
  };

  function applyTint() {
    if (tintKey) {
      targetTint1.set(tintKey[0]);
      targetTint2.set(tintKey[1]);
      if (theme === 'dark') {
        lighten(targetTint1, 0.5);
        lighten(targetTint2, 0.5);
      }
      targetAmt = 0.7;
    } else {
      targetAmt = 0;
    }
    if (reduced) {
      uniforms.uTint1.value.copy(targetTint1);
      uniforms.uTint2.value.copy(targetTint2);
      uniforms.uTintAmt.value = targetAmt;
    }
  }

  const layout = () => {
    const halfH = Math.tan((FOV * Math.PI) / 360) * CAM_Z;
    const halfW = halfH * aspect;
    const wide = aspect > 1.15;
    // Fit the current shape's real half-width into the space it has (beside the panel on wide
    // screens, centered otherwise), so long names never run off the viewport edges.
    let avail = halfW * 0.88;
    if (wide && !center) {
      targetPos.set(-halfW * 0.34, 0, 0);
      avail = halfW * 0.55;
    } else if (wide) {
      targetPos.set(0, halfH * 0.22, 0);
    } else {
      targetPos.set(0, halfH * (center ? 0.3 : 0.32), 0);
    }
    targetScale = Math.max(0.12, Math.min(1, avail / shapeHalfW));
    if (reduced) {
      points.position.copy(targetPos);
      points.scale.setScalar(targetScale);
    }
  };

  const mouseLocal = new THREE.Vector3();
  const step = (dt: number) => {
    uniforms.uTime.value += dt;
    if (morph < 1) {
      morph = Math.min(1, morph + dt / MORPH_SECONDS);
      uniforms.uMorph.value = morph;
    }
    const k = 1 - Math.exp(-dt * 3);
    points.position.lerp(targetPos, k);
    points.scale.setScalar(points.scale.x + (targetScale - points.scale.x) * k);
    uniforms.uTint1.value.lerp(targetTint1, k);
    uniforms.uTint2.value.lerp(targetTint2, k);
    uniforms.uTintAmt.value += (targetAmt - uniforms.uTintAmt.value) * k;

    const halfH = Math.tan((FOV * Math.PI) / 360) * CAM_Z;
    mouseLocal.set(ptrX * halfH * aspect, ptrY * halfH, 0).sub(points.position).divideScalar(points.scale.x);
    uniforms.uMouse.value.set(mouseLocal.x, mouseLocal.y);
    const wantRepel = ptrOn ? 1 : 0;
    uniforms.uRepel.value += (wantRepel - uniforms.uRepel.value) * (1 - Math.exp(-dt * 6));
  };

  const frame = (now: number) => {
    raf = 0;
    if (disposed) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    step(dt);
    renderer.render(scene, camera);
    if (!reduced) raf = requestAnimationFrame(frame);
    else last = 0;
  };
  const schedule = () => {
    if (!raf && !disposed) raf = requestAnimationFrame(frame);
  };

  const retarget = (shape: Shape) => {
    const from = aFrom.array as Float32Array;
    const to = aTo.array as Float32Array;
    // Freeze the current (possibly mid-morph) positions as the new start.
    if (morph < 1) {
      for (let i = 0; i < count; i++) {
        let m = Math.min(1, Math.max(0, morph * 1.5 - rand[i * 4 + 3] * 0.5));
        m = m * m * (3 - 2 * m);
        for (let c = 0; c < 3; c++) from[i * 3 + c] += (to[i * 3 + c] - from[i * 3 + c]) * m;
      }
    } else {
      from.set(to);
    }
    to.set(shape.pos);
    aFrom.needsUpdate = true;
    aTo.needsUpdate = true;
    center = shape.center;
    let maxX = 0;
    for (let i = 0; i < shape.pos.length; i += 3) maxX = Math.max(maxX, Math.abs(shape.pos[i]));
    shapeHalfW = Math.max(1, maxX);
    layout();
    morph = reduced ? 1 : 0;
    uniforms.uMorph.value = morph;
    schedule();
  };

  const syncUniforms = () => {
    const pr = renderer.getPixelRatio();
    const base = count > 20000 ? 0.034 : 0.05;
    uniforms.uPx.value = (pr * height) / (2 * Math.tan((FOV * Math.PI) / 360)) * base;
  };

  const engine: Engine = {
    count,
    show(key, tint) {
      tintKey = tint;
      applyTint();
      if (key === pendingKey) {
        schedule();
        return;
      }
      pendingKey = key;
      void getShape(key, count).then((shape) => {
        if (disposed || pendingKey !== key) return;
        currentKey = key;
        retarget(shape);
      });
    },
    setTheme(t) {
      theme = t;
      applyTheme();
      schedule();
    },
    setReduced(r) {
      reduced = r;
      uniforms.uMotion.value = r ? 0 : 1;
      if (r) {
        morph = 1;
        uniforms.uMorph.value = 1;
        uniforms.uRepel.value = 0;
        uniforms.uMouse.value.set(1e3, 1e3);
        ptrOn = false;
        layout();
        applyTint();
      }
      schedule();
    },
    pointer(x, y, active) {
      if (reduced) return;
      ptrX = x;
      ptrY = y;
      ptrOn = active;
    },
    resize() {
      width = Math.max(1, canvas.clientWidth || window.innerWidth);
      height = Math.max(1, canvas.clientHeight || window.innerHeight);
      aspect = width / height;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, count > 20000 ? 2 : 1.5));
      renderer.setSize(width, height, false);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      syncUniforms();
      layout();
      if (reduced || !currentKey) {
        points.position.copy(targetPos);
        points.scale.setScalar(targetScale);
      }
      schedule();
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      clearShapeCache();
    },
  };
  applyTheme();
  return engine;
}
