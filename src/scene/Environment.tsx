import { useMemo } from 'react';
import { AdditiveBlending, ExtrudeGeometry, MeshBasicMaterial, Path, Shape, ShapeGeometry } from 'three';
import { anchors, arcade, half, iwan, platform, room, skylight, vestibule, type ArcadeOpening } from '../config/room';
import { palette } from '../config/tokens';
import { fadeTexture, latticeTexture } from '../lib/canvas';
import { Bench, Blob, Fountain, LatticePanel, LightShaft, Sculpture } from './Decor';
import { mats } from './materials';

const { width: W, depth: D, height: H, wall: T, facadeHeight: FH, groundY: GY, door } = room;
const wallH = FH - GY;
const wallY = (FH + GY) / 2;
const A = arcade.depth;

/** يرسم محيط جدار بفتحة باب مقوّسة في منتصفه (يُستخدم للواجهة ولقوس الدهليز الداخلي). */
export function archedWallShape(halfWidth: number, bottom: number, top: number) {
  const r = door.width / 2;
  const shape = new Shape();
  shape.moveTo(-halfWidth, bottom);
  shape.lineTo(-r, bottom);
  shape.lineTo(-r, door.straight);
  shape.absarc(0, door.straight, r, Math.PI, 0, true);
  shape.lineTo(r, bottom);
  shape.lineTo(halfWidth, bottom);
  shape.lineTo(halfWidth, top);
  shape.lineTo(-halfWidth, top);
  shape.closePath();
  return shape;
}

/**
 * «الرواق الأعمى»: طبقة جدارية بسماكة حقيقية فيها فتحات مقوّسة.
 * `mirror` يعكس المحور لأن الجدار الغربي يُدار بعكس الشرقي.
 */
function arcadeGeometry(openings: readonly ArcadeOpening[], mirror: boolean) {
  const shape = new Shape();
  const list = openings.map((o) => ({ ...o, c: mirror ? -o.center : o.center })).sort((a, b) => a.c - b.c);
  shape.moveTo(-half.z, 0);
  for (const o of list) {
    const r = o.width / 2;
    shape.lineTo(o.c - r, 0);
    if (o.arch) {
      shape.lineTo(o.c - r, o.top - r);
      shape.absarc(o.c, o.top - r, r, Math.PI, 0, true);
    } else {
      shape.lineTo(o.c - r, o.top);
      shape.lineTo(o.c + r, o.top);
    }
    shape.lineTo(o.c + r, 0);
  }
  shape.lineTo(half.z, 0);
  shape.lineTo(half.z, H);
  shape.lineTo(-half.z, H);
  shape.closePath();
  return new ExtrudeGeometry(shape, { depth: A, bevelEnabled: false, curveSegments: 28 });
}

/** سقف مستوٍ بفتحة مستطيلة للبئر الضوئي. */
function ceilingGeometry() {
  const shape = new Shape();
  shape.moveTo(-half.x, -half.z);
  shape.lineTo(half.x, -half.z);
  shape.lineTo(half.x, half.z);
  shape.lineTo(-half.x, half.z);
  shape.closePath();
  const hole = new Path();
  const hw = skylight.width / 2;
  const hl = skylight.length / 2;
  hole.moveTo(skylight.x - hw, skylight.z - hl);
  hole.lineTo(skylight.x - hw, skylight.z + hl);
  hole.lineTo(skylight.x + hw, skylight.z + hl);
  hole.lineTo(skylight.x + hw, skylight.z - hl);
  hole.closePath();
  shape.holes.push(hole);
  return new ShapeGeometry(shape);
}

/** جانب واحد من الرواق: الطبقة الجدارية، حلية ذهبية على كل قوس، ومصطبة حجرية في كل محراب. */
function ArcadeSide({ side }: { side: -1 | 1 }) {
  const openings = side === -1 ? arcade.west : arcade.east;
  const geometry = useMemo(() => arcadeGeometry(openings, side === -1), [openings, side]);
  const face = side * (half.x - A);
  return (
    <group>
      <mesh geometry={geometry} position-x={side * half.x} rotation-y={-side * (Math.PI / 2)} material={mats.wallExtruded} castShadow receiveShadow />
      {openings.map((o) => {
        const r = o.width / 2;
        return (
          <group key={o.center}>
            {o.arch && (
              <mesh position={[face - side * 0.012, o.top - r, o.center]} rotation-y={Math.PI / 2} material={mats.gold}>
                <torusGeometry args={[r, 0.022, 6, 40, Math.PI]} />
              </mesh>
            )}
            {/* وسادتا ارتكاز القوس */}
            {o.arch &&
              [-1, 1].map((e) => (
                <mesh key={e} position={[face - side * 0.03, o.top - r, o.center + e * (r + 0.09)]} material={mats.gold}>
                  <boxGeometry args={[0.06, 0.07, 0.3]} />
                </mesh>
              ))}
            {/* مصطبة المحراب (لا تُبنى في خليج المكتب) */}
            {o.arch && (
              <group position={[side * (half.x - A / 2), 0, o.center]}>
                <mesh position-y={0.28} material={mats.stoneLight} receiveShadow>
                  <boxGeometry args={[A + 0.1, 0.56, o.width]} />
                </mesh>
                <mesh position={[-side * (A / 2 + 0.045), 0.565, 0]} material={mats.glowGold}>
                  <boxGeometry args={[0.02, 0.02, o.width - 0.2]} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

export function Environment() {
  const southWall = useMemo(
    () => new ExtrudeGeometry(archedWallShape(half.x + T, GY, FH), { depth: T, bevelEnabled: false, curveSegments: 32 }),
    [],
  );
  const ceiling = useMemo(ceilingGeometry, []);
  const skylightLattice = useMemo(
    () => new MeshBasicMaterial({ map: latticeTexture(6, 8), color: palette.forest.deep, alphaTest: 0.5 }),
    [],
  );
  const iwanWash = useMemo(
    () =>
      new MeshBasicMaterial({
        map: fadeTexture(),
        color: palette.wheat.base,
        transparent: true,
        opacity: 0.3,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const pw = platform.x1 - platform.x0;
  const pl = platform.z1 - platform.z0;
  const px = (platform.x0 + platform.x1) / 2;
  const pz = (platform.z0 + platform.z1) / 2;
  const southFree = half.x - vestibule.halfWidth;

  return (
    <group>
      {/* الأرضية */}
      <mesh rotation-x={-Math.PI / 2} material={mats.floor} receiveShadow>
        <planeGeometry args={[W, D]} />
      </mesh>

      {/* السقف والبئر الضوئي فوق البحرة */}
      <mesh geometry={ceiling} rotation-x={Math.PI / 2} position-y={H} material={mats.wallDark} />
      <group position={[skylight.x, H, skylight.z]}>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh position={[s * (skylight.width / 2), skylight.well / 2, 0]} rotation-y={-s * (Math.PI / 2)} material={mats.litPlaster}>
              <planeGeometry args={[skylight.length, skylight.well]} />
            </mesh>
            <mesh position={[0, skylight.well / 2, s * (skylight.length / 2)]} rotation-y={s === 1 ? Math.PI : 0} material={mats.litPlaster}>
              <planeGeometry args={[skylight.width, skylight.well]} />
            </mesh>
          </group>
        ))}
        <mesh rotation-x={Math.PI / 2} position-y={skylight.well} material={mats.glowWheat}>
          <planeGeometry args={[skylight.width, skylight.length]} />
        </mesh>
        <mesh rotation-x={Math.PI / 2} position-y={0.02} material={skylightLattice}>
          <planeGeometry args={[skylight.width, skylight.length]} />
        </mesh>
        {/* إطار ذهبي حول الفتحة */}
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh position={[s * (skylight.width / 2 + 0.05), -0.03, 0]} material={mats.gold}>
              <boxGeometry args={[0.1, 0.06, skylight.length + 0.2]} />
            </mesh>
            <mesh position={[0, -0.03, s * (skylight.length / 2 + 0.05)]} material={mats.gold}>
              <boxGeometry args={[skylight.width + 0.2, 0.06, 0.1]} />
            </mesh>
          </group>
        ))}
      </group>
      <LightShaft />

      {/* عوارض السقف */}
      {[-7, -4.2, -1.4, 5.9].map((z) => (
        <mesh key={z} position={[0, H - 0.13, z]} material={mats.wall}>
          <boxGeometry args={[W, 0.26, 0.34]} />
        </mesh>
      ))}
      {[-2.7, 2.7].map((x) => (
        <mesh key={x} position={[x, H - 0.13, 0]} material={mats.wall}>
          <boxGeometry args={[0.34, 0.26, D]} />
        </mesh>
      ))}

      {/* الجدران الحاملة */}
      <mesh position={[0, wallY, -half.z - T / 2]} material={mats.wall} receiveShadow>
        <boxGeometry args={[W + T * 2, wallH, T]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (half.x + T / 2), wallY, 0]} material={mats.wall} receiveShadow>
          <boxGeometry args={[T, wallH, D]} />
        </mesh>
      ))}
      <mesh geometry={southWall} position-z={half.z} material={mats.wallExtruded} receiveShadow />

      {/* الرواق الأعمى على الجدارين الجانبيين */}
      <ArcadeSide side={-1} />
      <ArcadeSide side={1} />

      {/* إيوان المشاريع: كتفان، عتبة علوية، ومصطبة سفلية تحيط بتجويف الشاشات */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (iwan.halfWidth + (half.x - iwan.halfWidth) / 2), H / 2, -half.z + iwan.depth / 2]} material={mats.wall} castShadow receiveShadow>
          <boxGeometry args={[half.x - iwan.halfWidth, H, iwan.depth]} />
        </mesh>
      ))}
      <mesh position={[0, (iwan.lintel + H) / 2, -half.z + iwan.depth / 2]} material={mats.wall} castShadow>
        <boxGeometry args={[iwan.halfWidth * 2, H - iwan.lintel, iwan.depth]} />
      </mesh>
      <mesh position={[0, iwan.lintel - 0.012, -half.z + iwan.depth - 0.03]} material={mats.glowGold}>
        <boxGeometry args={[iwan.halfWidth * 2, 0.024, 0.024]} />
      </mesh>
      <mesh position={[0, iwan.sill / 2, -half.z + 0.26]} material={mats.stoneDark} receiveShadow>
        <boxGeometry args={[iwan.halfWidth * 2, iwan.sill, 0.52]} />
      </mesh>
      <mesh position={[0, iwan.sill + 0.01, -half.z + 0.5]} material={mats.glowGold}>
        <boxGeometry args={[iwan.halfWidth * 2, 0.02, 0.02]} />
      </mesh>
      <mesh position={[0, (iwan.sill + iwan.lintel) / 2, -half.z + 0.03]} material={mats.wallDark} receiveShadow>
        <boxGeometry args={[iwan.halfWidth * 2, iwan.lintel - iwan.sill, 0.06]} />
      </mesh>
      {/* غسل ضوئي من أعلى التجويف */}
      <mesh position={[0, iwan.lintel - 0.9, -half.z + 0.065]} material={iwanWash}>
        <planeGeometry args={[iwan.halfWidth * 2, 1.8]} />
      </mesh>

      {/* إضاءة مخفية أعلى الجدران */}
      <mesh position={[0, H - 0.34, half.z - 0.04]} material={mats.glowGold}>
        <boxGeometry args={[W - A * 2, 0.045, 0.045]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (half.x - A - 0.04), H - 0.34, 0]} material={mats.glowGold}>
          <boxGeometry args={[0.045, 0.045, D]} />
        </mesh>
      ))}

      {/* وزرة ذهبية */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * (half.x - 0.025), 0.06, 0]} material={mats.gold}>
            <boxGeometry args={[0.05, 0.12, D]} />
          </mesh>
          <mesh position={[s * (vestibule.halfWidth + southFree / 2), 0.06, half.z - 0.025]} material={mats.gold}>
            <boxGeometry args={[southFree, 0.12, 0.05]} />
          </mesh>
        </group>
      ))}

      {/* منصّة المكتب المرتفعة بحافة مضيئة */}
      <mesh position={[px, platform.height / 2, pz]} material={mats.stoneDark} castShadow receiveShadow>
        <boxGeometry args={[pw, platform.height, pl]} />
      </mesh>
      <mesh position={[platform.x0 - 0.006, platform.height - 0.02, pz]} material={mats.glowGold}>
        <boxGeometry args={[0.012, 0.02, pl]} />
      </mesh>
      {[platform.z0 - 0.006, platform.z1 + 0.006].map((z) => (
        <mesh key={z} position={[px, platform.height - 0.02, z]} material={mats.glowGold}>
          <boxGeometry args={[pw, 0.02, 0.012]} />
        </mesh>
      ))}
      <Blob position={[platform.x0 - 0.25, 0.012, pz]} size={[1.1, pl + 0.6]} />

      {/* ألواح المشربية داخل المحاريب */}
      <LatticePanel position={[-half.x, 2.5, -3.6]} rotationY={Math.PI / 2} width={3.3} height={3.3} />
      <LatticePanel position={[-half.x, 2.5, 7.1]} rotationY={Math.PI / 2} width={2.2} height={3.3} />
      <LatticePanel position={[half.x, 2.5, -4.9]} rotationY={-Math.PI / 2} width={3.3} height={3.3} />
      <LatticePanel position={[half.x, 2.5, 7.0]} rotationY={-Math.PI / 2} width={2.2} height={3.3} />
      <LatticePanel position={[-4.75, 2.5, half.z]} rotationY={Math.PI} width={3.3} height={3.3} />

      <Fountain />
      <Sculpture position={[-5.8, 0, -7.4]} />
      <Sculpture position={[5.8, 0, -7.5]} />
      <Bench position={[0, 0, anchors.galleryZ + 5.2]} />
    </group>
  );
}
