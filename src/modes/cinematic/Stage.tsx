import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { projects, type Project } from '../../data/projects';
import { skills } from '../../data/skills';
import type { Theme } from '../../store/useStore';

/** World distance between two scenes (camera slides along -Y). */
export const SPACING = 14;
const PROJECT_START = 2;

const WHEAT = '#b9a779';
const UMBER = '#6b1f2a';
const CREAM = '#edebe0';
const FOREST = '#428177';

interface StageProps {
  index: number;
  calm: boolean;
  low: boolean;
  theme: Theme;
  onFail: () => void;
}

/** Where the 3D subject sits relative to the slot centre: beside the text on wide screens, above it on narrow ones. */
function useLayout() {
  const size = useThree((s) => s.size);
  const aspect = size.width / size.height;
  const halfW = 9 * Math.tan(THREE.MathUtils.degToRad(20)) * aspect;
  if (aspect > 1.1) return { x: -Math.min(halfW * 0.46, 3.8), y: 0, scale: 1 };
  return { x: 0, y: aspect < 0.75 ? 1.5 : 1.1, scale: aspect < 0.75 ? 0.58 : 0.75 };
}

function Rig({ index, calm }: { index: number; calm: boolean }) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const first = useRef(true);
  useEffect(() => {
    const y = -index * SPACING;
    if (calm || first.current) {
      first.current = false;
      camera.position.y = y;
      invalidate();
      return;
    }
    const tween = gsap.to(camera.position, { y, duration: 1.2, ease: 'power3.inOut', onUpdate: invalidate });
    return () => {
      tween.kill();
    };
  }, [index, calm, camera, invalidate]);
  return null;
}

/** Slot = one scene's local space; the inner group carries layout + pointer parallax. */
function Slot({ i, calm, children }: { i: number; calm: boolean; children: React.ReactNode }) {
  const layout = useLayout();
  const inner = useRef<THREE.Group>(null);
  useFrame((state) => {
    const g = inner.current;
    if (!g || calm) return;
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, state.pointer.x * 0.28, 0.06);
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, -state.pointer.y * 0.16, 0.06);
  });
  return (
    <group position={[0, -i * SPACING, 0]}>
      <group position={[layout.x, layout.y, 0]} scale={layout.scale}>
        <group ref={inner}>{children}</group>
      </group>
    </group>
  );
}

function starShape(outer: number, inner: number) {
  const shape = new THREE.Shape();
  for (let k = 0; k < 16; k++) {
    const r = k % 2 === 0 ? outer : inner;
    const a = (k / 16) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (k === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function Star({ scale = 1, calm, color = WHEAT }: { scale?: number; calm: boolean; color?: string }) {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(starShape(1.5, 0.78), {
      depth: 0.35,
      bevelEnabled: true,
      bevelSize: 0.05,
      bevelThickness: 0.06,
      bevelSegments: 2,
    });
    g.center();
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((_, dt) => {
    if (ref.current && !calm) ref.current.rotation.y += dt * 0.35;
  });
  return (
    <mesh ref={ref} geometry={geo} scale={scale} rotation={[0, calm ? 0.5 : 0, 0]}>
      <meshStandardMaterial color={color} metalness={0.6} roughness={0.34} emissive={color} emissiveIntensity={0.08} />
    </mesh>
  );
}

const beamVert = /* glsl */ `
  varying float vT;
  varying vec3 vN;
  varying vec3 vV;
  uniform float uH;
  void main() {
    vT = (position.y + uH * 0.5) / uH;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const beamFrag = /* glsl */ `
  varying float vT;
  varying vec3 vN;
  varying vec3 vV;
  uniform vec3 uColor;
  uniform float uOpacity;
  void main() {
    float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
    float along = pow(clamp(vT, 0.0, 1.0), 1.3);
    gl_FragColor = vec4(uColor, edge * along * uOpacity);
  }
`;

function Beam({ theme, calm }: { theme: Theme; calm: boolean }) {
  const H = 8;
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: beamVert,
        fragmentShader: beamFrag,
        uniforms: { uH: { value: H }, uColor: { value: new THREE.Color('#f3e3b0') }, uOpacity: { value: 0.5 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useEffect(() => {
    mat.uniforms.uOpacity.value = theme === 'dark' ? 0.55 : 0.28;
  }, [theme, mat]);
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    if (ref.current && !calm) ref.current.scale.x = ref.current.scale.z = 1 + Math.sin(s.clock.elapsedTime * 0.8) * 0.03;
  });
  return (
    <mesh ref={ref} position={[0, H / 2 - 1.2, -0.2]} material={mat}>
      <coneGeometry args={[2.6, H, 48, 1, true]} />
      {/* cone apex points up by default */}
    </mesh>
  );
}

/** Floating dust that drifts at a fraction of the camera speed, so it reads as depth during cuts. */
function Dust({ count, total, calm, theme }: { count: number; total: number; calm: boolean; theme: Theme }) {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let k = 0; k < count; k++) {
      arr[k * 3] = (Math.random() - 0.5) * 16;
      arr[k * 3 + 1] = -Math.random() * total * SPACING * 0.62 + 6;
      arr[k * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, [count, total]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((s) => {
    const p = ref.current;
    if (!p) return;
    p.position.y = s.camera.position.y * 0.38;
    if (!calm) p.rotation.y = s.clock.elapsedTime * 0.02;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial
        size={0.045}
        sizeAttenuation
        color={theme === 'dark' ? '#e9d9a6' : '#7a6a3f'}
        transparent
        opacity={theme === 'dark' ? 0.7 : 0.5}
        depthWrite={false}
        blending={theme === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending}
      />
    </points>
  );
}

function IntroScene({ theme, calm }: { theme: Theme; calm: boolean }) {
  return (
    <>
      <Beam theme={theme} calm={calm} />
      <Star calm={calm} scale={1.1} />
      <pointLight position={[0, 3.4, 2.4]} color="#ffe9b0" intensity={theme === 'dark' ? 30 : 18} distance={12} />
    </>
  );
}

/** Ablaq arch: voussoirs and jamb courses in alternating light/dark stripes. */
function AboutScene({ calm }: { calm: boolean }) {
  const R = 1.9;
  const T = 0.6;
  const N = 15;
  const course = 0.52;
  const pieces: { pos: [number, number, number]; rot: number; dark: boolean; size: [number, number, number] }[] = [];
  for (let k = 0; k < N; k++) {
    const a = ((k + 0.5) / N) * Math.PI;
    const r = R + T / 2;
    pieces.push({
      pos: [Math.cos(a) * r, 0.9 + Math.sin(a) * r, 0],
      rot: a,
      dark: k % 2 === 1,
      size: [T, ((Math.PI * (R + T / 2)) / N) * 1.02, 0.55],
    });
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      pieces.push({
        pos: [side * (R + T / 2), 0.9 - course / 2 - k * course, 0],
        rot: 0,
        dark: k % 2 === 0,
        size: [T, course * 1.01, 0.55],
      });
    }
  }
  return (
    <group position={[0, -0.2, 0]}>
      {pieces.map((p, k) => (
        <mesh key={k} position={p.pos} rotation={[0, 0, p.rot]}>
          <boxGeometry args={p.size} />
          <meshStandardMaterial color={p.dark ? UMBER : CREAM} roughness={0.7} metalness={0.05} />
        </mesh>
      ))}
      <mesh position={[0, 0.2, -0.4]}>
        <circleGeometry args={[R * 1.02, 48]} />
        <meshBasicMaterial color="#f3e3b0" transparent opacity={0.16} />
      </mesh>
      <group position={[0, 0.6, -0.1]}>
        <Star calm={calm} scale={0.55} />
      </group>
      <pointLight position={[0, 1, 3]} color="#ffe9b0" intensity={14} distance={9} />
    </group>
  );
}

function roundedRectGeometry(w: number, h: number, r: number) {
  const x = -w / 2;
  const y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ShapeGeometry(s, 8);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getX(k) / w + 0.5, pos.getY(k) / h + 0.5);
  return g;
}

function gradientTexture(colors: [string, string]) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 256, 160);
    g.addColorStop(0, colors[0]);
    g.addColorStop(1, colors[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 160);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ProjectScene({ project, load, calm }: { project: Project; load: boolean; calm: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const W = 4.4;
  const H = 2.75;
  const panelGeo = useMemo(() => roundedRectGeometry(W, H, 0.22), []);
  const frameGeo = useMemo(() => roundedRectGeometry(W + 0.16, H + 0.16, 0.28), []);
  const fallback = useMemo(() => gradientTexture(project.colors), [project.colors]);
  const [photo, setPhoto] = useState<THREE.Texture | null>(null);
  const floatRef = useRef<THREE.Group>(null);

  useEffect(
    () => () => {
      panelGeo.dispose();
      frameGeo.dispose();
      fallback.dispose();
    },
    [panelGeo, frameGeo, fallback],
  );
  useEffect(() => {
    if (!load || !project.image || photo) return;
    let alive = true;
    new THREE.TextureLoader().load(
      project.image,
      (tx) => {
        if (!alive) {
          tx.dispose();
          return;
        }
        tx.colorSpace = THREE.SRGBColorSpace;
        tx.anisotropy = 4;
        setPhoto(tx);
        invalidate();
      },
      undefined,
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [load, project.image, photo, invalidate]);
  useEffect(() => () => photo?.dispose(), [photo]);

  useFrame((s) => {
    if (floatRef.current && !calm) floatRef.current.position.y = Math.sin(s.clock.elapsedTime * 0.9) * 0.1;
  });

  return (
    <group ref={floatRef}>
      <mesh geometry={frameGeo} position={[0, 0, -0.03]}>
        <meshStandardMaterial color={WHEAT} metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh geometry={panelGeo}>
        <meshBasicMaterial map={photo ?? fallback} toneMapped={false} />
      </mesh>
      <mesh position={[0, -H / 2 - 0.55, -0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.6, 40]} />
        <meshBasicMaterial color={project.colors[0]} transparent opacity={0.18} depthWrite={false} />
      </mesh>
    </group>
  );
}

function SkillsScene({ calm }: { calm: boolean }) {
  const ring = useRef<THREE.Group>(null);
  const palette = [WHEAT, FOREST, UMBER, CREAM];
  useFrame((_, dt) => {
    if (ring.current && !calm) ring.current.rotation.y += dt * 0.3;
  });
  const R = 2.3;
  return (
    <group rotation={[0.45, 0, 0.12]}>
      <group ref={ring} rotation={[0, calm ? 0.6 : 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R, 0.025, 8, 96]} />
          <meshStandardMaterial color={WHEAT} metalness={0.6} roughness={0.35} />
        </mesh>
        {skills.map((_, k) => {
          const a = (k / skills.length) * Math.PI * 2;
          return (
            <mesh key={k} position={[Math.cos(a) * R, 0, Math.sin(a) * R]}>
              <icosahedronGeometry args={[0.2, 1]} />
              <meshStandardMaterial color={palette[k % palette.length]} metalness={0.35} roughness={0.4} flatShading />
            </mesh>
          );
        })}
      </group>
      <Star calm={calm} scale={0.6} />
    </group>
  );
}

function ContactScene({ calm }: { calm: boolean }) {
  return (
    <>
      <Star calm={calm} scale={0.95} />
      <mesh position={[0, 0, -0.8]}>
        <ringGeometry args={[2.2, 2.26, 64]} />
        <meshBasicMaterial color={WHEAT} transparent opacity={0.5} />
      </mesh>
      <pointLight position={[0, 2, 3]} color="#ffe9b0" intensity={16} distance={10} />
    </>
  );
}

function Lights({ theme }: { theme: Theme }) {
  const dark = theme === 'dark';
  return (
    <>
      <ambientLight intensity={dark ? 0.55 : 1.15} color={dark ? '#cfe6df' : '#fff6e0'} />
      <directionalLight position={[3, 5, 6]} intensity={dark ? 1.2 : 1.6} color={dark ? '#ffe7b0' : '#ffffff'} />
      <directionalLight position={[-4, -2, 3]} intensity={dark ? 0.5 : 0.7} color={dark ? '#6ab7a8' : '#d9c79a'} />
    </>
  );
}

export function Stage({ index, calm, low, theme, onFail }: StageProps) {
  // Only the current and the next project's image are ever requested.
  const [reach, setReach] = useState(index);
  useEffect(() => setReach((r) => Math.max(r, index)), [index]);
  const total = PROJECT_START + projects.length + 2;
  const skillsAt = PROJECT_START + projects.length;

  return (
    <Canvas
      aria-hidden="true"
      frameloop={calm ? 'demand' : 'always'}
      dpr={low ? 1 : [1, 1.75]}
      gl={{ antialias: !low, alpha: true, powerPreference: low ? 'default' : 'high-performance' }}
      camera={{ fov: 40, position: [0, 0, 9], near: 0.1, far: 60 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextcreationerror', onFail, { once: true });
        gl.setClearColor(0x000000, 0);
      }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <Lights theme={theme} />
      <Rig index={index} calm={calm} />
      <Dust count={low ? 60 : 220} total={total} calm={calm} theme={theme} />
      <Slot i={0} calm={calm}>
        <IntroScene theme={theme} calm={calm} />
      </Slot>
      <Slot i={1} calm={calm}>
        <AboutScene calm={calm} />
      </Slot>
      {projects.map((p, k) => {
        const i = PROJECT_START + k;
        return (
          <Slot key={p.id} i={i} calm={calm}>
            <ProjectScene project={p} load={i <= reach + 1} calm={calm} />
          </Slot>
        );
      })}
      <Slot i={skillsAt} calm={calm}>
        <SkillsScene calm={calm} />
      </Slot>
      <Slot i={skillsAt + 1} calm={calm}>
        <ContactScene calm={calm} />
      </Slot>
    </Canvas>
  );
}
