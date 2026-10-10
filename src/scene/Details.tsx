import { anchors, arcade, half, iwan, platform, room, vestibule, type ArcadeOpening } from '../config/room';
import { Blob } from './Decor';
import { mats } from './materials';

/**
 * طبقة التفاصيل: عناصر صغيرة تُغني القاعة دون أن تزحمها أو تعترض مسار الكاميرا.
 * كلها مجسمات بسيطة بخامات مشتركة، ومواضعها مشتقة من مخطط الغرفة في config/room.ts.
 */

const A = arcade.depth;
const H = room.height;
const faceZ = half.z + room.wall;

/** مراكز الأكتاف الواقعة بين فتحتين متجاورتين في الرواق */
function piers(openings: readonly ArcadeOpening[]) {
  const sorted = [...openings].sort((a, b) => a.center - b.center);
  return sorted.slice(1).map((o, i) => (sorted[i].center + sorted[i].width / 2 + o.center - o.width / 2) / 2);
}

/** شمعدان جداري: ذراع ذهبية وغطاء مخروطي ومصباح يتبع مفتاح الإضاءة. */
function Sconce({ position, rotationY }: { position: [number, number, number]; rotationY: number }) {
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position-z={0.02} material={mats.gold}>
        <boxGeometry args={[0.12, 0.34, 0.04]} />
      </mesh>
      <mesh position={[0, -0.06, 0.12]} material={mats.gold}>
        <boxGeometry args={[0.03, 0.03, 0.2]} />
      </mesh>
      <mesh position={[0, 0.02, 0.22]} material={mats.gold}>
        <cylinderGeometry args={[0.07, 0.035, 0.1, 8]} />
      </mesh>
      <mesh position={[0, 0.13, 0.22]} material={mats.bulb}>
        <sphereGeometry args={[0.06, 12, 10]} />
      </mesh>
    </group>
  );
}

function Vase({ position, tall = false }: { position: [number, number, number]; tall?: boolean }) {
  return (
    <group position={position}>
      <mesh position-y={tall ? 0.19 : 0.12} material={tall ? mats.gold : mats.umber} castShadow>
        <cylinderGeometry args={[tall ? 0.06 : 0.09, tall ? 0.09 : 0.06, tall ? 0.38 : 0.24, 10]} />
      </mesh>
      <mesh position-y={tall ? 0.52 : 0.36} material={mats.foliage} castShadow>
        <icosahedronGeometry args={[tall ? 0.16 : 0.14, 0]} />
      </mesh>
    </group>
  );
}

/** مصطبة المحراب تتحول إلى مجلس: وسادة جلوس ومزهرية. */
function NicheSeat({ opening, side }: { opening: ArcadeOpening; side: -1 | 1 }) {
  const x = side * (half.x - A / 2);
  const isScreenNiche = side === -1 && opening.center === anchors.about.z;
  const end = opening.width / 2 - 0.32;
  return (
    <group position={[x, 0.56, opening.center]}>
      {!isScreenNiche && (
        <mesh position={[-side * 0.03, 0.045, -0.15]} material={mats.umber} castShadow>
          <boxGeometry args={[0.4, 0.09, opening.width * 0.52]} />
        </mesh>
      )}
      <Vase position={[-side * 0.02, 0, end]} tall={isScreenNiche} />
      {isScreenNiche && <Vase position={[-side * 0.02, 0, -end]} tall />}
    </group>
  );
}

/** حواجز المعرض أمام جدار المشاريع: أعمدة ذهبية يصل بينها حبل مخملي. */
function Stanchions() {
  const z = -half.z + 1.55;
  const xs = [-6, -3.6, -1.2, 1.2, 3.6, 6];
  return (
    <group position-z={z}>
      {xs.map((x) => (
        <group key={x} position-x={x}>
          <mesh position-y={0.015} material={mats.gold}>
            <cylinderGeometry args={[0.14, 0.15, 0.03, 16]} />
          </mesh>
          <mesh position-y={0.45} material={mats.gold} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.86, 8]} />
          </mesh>
          <mesh position-y={0.9} material={mats.gold}>
            <sphereGeometry args={[0.045, 10, 8]} />
          </mesh>
        </group>
      ))}
      {xs.slice(1).map((x, i) => (
        <mesh key={x} position={[(x + xs[i]) / 2, 0.78, 0]} material={mats.umber}>
          <boxGeometry args={[x - xs[i] - 0.08, 0.035, 0.035]} />
        </mesh>
      ))}
    </group>
  );
}

/** سجادة ممر من الدهليز نحو البحرة. */
function Runner() {
  const z0 = half.z - vestibule.depth - 0.25;
  const length = 3.4;
  return (
    <group position={[0, 0.006, z0 - length / 2]}>
      <mesh rotation-x={-Math.PI / 2} material={mats.umberDeep} receiveShadow>
        <planeGeometry args={[2.2, length]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.96, 0.002, 0]} rotation-x={-Math.PI / 2} material={mats.goldMatte}>
          <planeGeometry args={[0.05, length - 0.3]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.002, s * (length / 2 - 0.15)]} rotation-x={-Math.PI / 2} material={mats.goldMatte}>
          <planeGeometry args={[1.97, 0.05]} />
        </mesh>
      ))}
    </group>
  );
}

/** مصراعا الباب الخشبيان مفتوحان إلى الخارج، بمسامير ذهبية. */
function DoorLeaves() {
  const height = room.door.straight + 0.5;
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (room.door.width / 2 - 0.04), 0, faceZ + 0.72]}>
          <mesh position-y={(height + room.groundY) / 2} material={mats.umberDeep} castShadow>
            <boxGeometry args={[0.07, height - room.groundY, 1.3]} />
          </mesh>
          {[0.6, 1.5, 2.4].map((y) => (
            <mesh key={y} position={[-s * 0.04, y, 0]} material={mats.gold}>
              <boxGeometry args={[0.02, 0.06, 1.22]} />
            </mesh>
          ))}
          <mesh position={[-s * 0.05, 1.25, 0.5]} material={mats.gold}>
            <torusGeometry args={[0.07, 0.014, 6, 16]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** شرفات تتوّج الواجهة. */
function Merlons() {
  const span = room.width + room.wall * 2;
  const count = 13;
  const step = span / count;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} position={[-span / 2 + step * (i + 0.5), room.facadeHeight + 0.2, half.z + room.wall / 2]} material={mats.wall} castShadow>
          <boxGeometry args={[step * 0.55, 0.4, room.wall + 0.06]} />
        </mesh>
      ))}
    </>
  );
}

/** خزانة منخفضة بجانب المكتب عليها كتب ومزهرية. */
function Sideboard() {
  const x = half.x - A - 0.32;
  const z = platform.z1 - 0.45;
  return (
    <group position={[x, platform.height, z]}>
      <Blob position={[-0.1, 0.012, 0]} size={[1.1, 1.3]} />
      <mesh position-y={0.42} material={mats.wallDark} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.84, 0.8]} />
      </mesh>
      <mesh position-y={0.85} material={mats.gold}>
        <boxGeometry args={[0.54, 0.025, 0.84]} />
      </mesh>
      {[-0.2, 0.2].map((dz) => (
        <mesh key={dz} position={[-0.255, 0.45, dz]} material={mats.gold}>
          <boxGeometry args={[0.012, 0.16, 0.02]} />
        </mesh>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0.02, 0.98, -0.3 + i * 0.075]} rotation-x={i === 3 ? 0.22 : 0} material={[mats.umber, mats.goldMatte, mats.stoneLight, mats.umberDeep][i]} castShadow>
          <boxGeometry args={[0.2, 0.26 - (i % 2) * 0.04, 0.055]} />
        </mesh>
      ))}
      <Vase position={[0, 0.86, 0.22]} tall />
    </group>
  );
}

/** زهرات ذهبية عند تقاطع عوارض السقف. */
function CeilingBosses({ beams }: { beams: number[] }) {
  return (
    <>
      {beams.flatMap((z) =>
        [-2.7, 2.7].map((x) => (
          <mesh key={`${x}-${z}`} position={[x, H - 0.3, z]} rotation-y={Math.PI / 4} material={mats.gold}>
            <octahedronGeometry args={[0.13]} />
          </mesh>
        )),
      )}
    </>
  );
}

export function Details() {
  const westPiers = piers(arcade.west);
  const eastPiers = piers(arcade.east);
  return (
    <group>
      {westPiers.map((z) => (
        <Sconce key={`w${z}`} position={[-half.x + A, 2.75, z]} rotationY={Math.PI / 2} />
      ))}
      {eastPiers.map((z) => (
        <Sconce key={`e${z}`} position={[half.x - A, 2.75, z]} rotationY={-Math.PI / 2} />
      ))}
      {[-1, 1].map((s) => (
        <Sconce key={s} position={[s * (iwan.halfWidth + (half.x - iwan.halfWidth) / 2), 2.75, -half.z + iwan.depth]} rotationY={0} />
      ))}

      {arcade.west.filter((o) => o.arch).map((o) => (
        <NicheSeat key={`w${o.center}`} opening={o} side={-1} />
      ))}
      {arcade.east.filter((o) => o.arch).map((o) => (
        <NicheSeat key={`e${o.center}`} opening={o} side={1} />
      ))}

      <Stanchions />
      <Runner />
      <Sideboard />
      <CeilingBosses beams={[-8.2, -5.6, -3, -0.6, 5.6, 8]} />
      <DoorLeaves />
      <Merlons />
    </group>
  );
}
