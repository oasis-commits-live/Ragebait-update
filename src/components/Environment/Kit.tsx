import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { CoefficientCombineRule, CuboidCollider, RigidBody } from "@react-three/rapier";
import { useMemo, useRef } from "react";
import {
  MeshBasicMaterial,
  Quaternion,
  type Group,
  SpriteMaterial,
  Vector3,
  type Material,
  type Sprite,
} from "three";
import { fadeUpTexture, glowSprite, M, shaftMaterial } from "./materials";
import { radial, rng } from "./textures";

export type V3 = [number, number, number];
const UP = new Vector3(0, 1, 0);

export function Tube({
  a,
  b,
  r = 0.04,
  material = M.yellow,
  cast = true,
}: {
  a: V3;
  b: V3;
  r?: number;
  material?: Material;
  cast?: boolean;
}) {
  const t = useMemo(() => {
    const va = new Vector3(...a);
    const vb = new Vector3(...b);
    const dir = vb.clone().sub(va);
    const length = dir.length();
    const q = new Quaternion().setFromUnitVectors(UP, dir.normalize());
    return { p: va.add(vb).multiplyScalar(0.5).toArray() as V3, q, length };
  }, [a[0], a[1], a[2], b[0], b[1], b[2]]);
  return (
    <mesh position={t.p} quaternion={t.q} material={material} castShadow={cast}>
      <cylinderGeometry args={[r, r, t.length, 10]} />
    </mesh>
  );
}

// Only spread when wanted: the collider applies any present key, even an undefined one.
const SLICK = { friction: 0, frictionCombineRule: CoefficientCombineRule.Min };

export function Box({
  position,
  size,
  material = M.concrete,
  collide = true,
  rotation,
  cast = true,
  rounded = 0,
  slick = false,
  label,
}: {
  position: V3;
  size: V3;
  material?: Material;
  collide?: boolean;
  rotation?: V3;
  cast?: boolean;
  rounded?: number;
  /** Frictionless guide surface: things slide along it rather than snagging. */
  slick?: boolean;
  /** Named in the incident report when the pane strikes it. */
  label?: string;
}) {
  return (
    <>
      {collide && (
        <RigidBody
          type="fixed"
          colliders={false}
          position={position}
          rotation={rotation}
          userData={label ? { label } : undefined}
        >
          <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} {...(slick && SLICK)} />
        </RigidBody>
      )}
      {rounded > 0 ? (
        <RoundedBox
          args={size}
          radius={rounded}
          smoothness={2}
          position={position}
          rotation={rotation}
          material={material}
          castShadow={cast}
          receiveShadow
        />
      ) : (
        <mesh
          position={position}
          rotation={rotation}
          material={material}
          castShadow={cast}
          receiveShadow
        >
          <boxGeometry args={size} />
        </mesh>
      )}
    </>
  );
}

/**
 * Chunky bevelled concrete blocks stacked in staggered courses, like the key
 * art. The whole stack is one collider; each block is its own rounded mesh.
 */
export function ConcreteRun({
  x0,
  x1,
  top = 0,
  z0 = -1.3,
  z1 = 1.3,
  height = 1.6,
  course = 0.8,
  material = M.block,
  lowerMaterial = M.blockDark,
  seg = 1.6,
  collide = true,
}: {
  x0: number;
  x1: number;
  top?: number;
  z0?: number;
  z1?: number;
  height?: number;
  course?: number;
  material?: Material;
  lowerMaterial?: Material;
  seg?: number;
  collide?: boolean;
}) {
  const len = x1 - x0;
  const depth = z1 - z0;
  const zc = (z0 + z1) / 2;
  const blocks = useMemo(() => {
    const out: { x: number; y: number; w: number; h: number; d: number; c: number; z: number }[] =
      [];
    const courses = Math.max(1, Math.ceil(height / course - 0.05));
    const n = Math.max(1, Math.round(len / seg));
    const s = len / n;
    for (let c = 0; c < courses; c++) {
      const yTop = top - c * course;
      const h = Math.min(course, height - c * course);
      if (h < 0.05) break;
      const offset = c % 2 ? s / 2 : 0;
      let a = x0;
      let b = x0 + (offset || s);
      while (a < x1 - 1e-3) {
        const bb = Math.min(b, x1);
        if (bb - a > 0.08) {
          if (c === 0 && depth > 1.6) {
            // Top course: a front and a back row, so the walking surface reads as blocks.
            const front = depth * 0.55;
            out.push({
              x: (a + bb) / 2,
              y: yTop - h / 2,
              w: bb - a,
              h,
              d: front,
              c,
              z: z1 - front / 2,
            });
          } else {
            out.push({
              x: (a + bb) / 2,
              y: yTop - h / 2,
              w: bb - a,
              h,
              d: c === 0 ? depth : depth - 0.06,
              c,
              z: zc,
            });
          }
        }
        a = bb;
        b = a + s;
      }
    }
    if (depth > 1.6) {
      const back = depth * 0.45;
      const h = Math.min(course, height);
      let a = x0;
      let b = x0 + s * 0.5;
      while (a < x1 - 1e-3) {
        const bb = Math.min(b, x1);
        if (bb - a > 0.08)
          out.push({
            x: (a + bb) / 2,
            y: top - h / 2,
            w: bb - a,
            h,
            d: back,
            c: 0,
            z: z0 + back / 2,
          });
        a = bb;
        b = a + s;
      }
    }
    return out;
  }, [x0, x1, z0, z1, zc, len, top, height, course, seg, depth]);
  return (
    <>
      {collide && (
        <RigidBody type="fixed" colliders={false} position={[x0 + len / 2, top - height / 2, zc]}>
          <CuboidCollider args={[len / 2, height / 2, depth / 2]} />
        </RigidBody>
      )}
      {blocks.map((k, i) => (
        <RoundedBox
          key={i}
          args={[k.w - 0.04, k.h - 0.035, k.d - 0.03]}
          radius={0.045}
          smoothness={2}
          position={[k.x, k.y, k.z]}
          material={k.c === 0 ? material : lowerMaterial}
          castShadow={k.c === 0}
          receiveShadow
        />
      ))}
    </>
  );
}

export function IBeam({
  x0,
  x1,
  y,
  z = 0,
  width = 0.42,
  h = 0.3,
}: {
  x0: number;
  x1: number;
  y: number;
  z?: number;
  width?: number;
  h?: number;
}) {
  const len = x1 - x0;
  const xc = (x0 + x1) / 2;
  return (
    <>
      <RigidBody type="fixed" colliders={false} position={[xc, y - h / 2, z]}>
        <CuboidCollider args={[len / 2, h / 2, width / 2]} />
      </RigidBody>
      <mesh position={[xc, y - 0.025, z]} material={M.beamSteel} castShadow receiveShadow>
        <boxGeometry args={[len, 0.05, width]} />
      </mesh>
      <mesh position={[xc, y - h / 2, z]} material={M.rust} castShadow>
        <boxGeometry args={[len, h - 0.08, 0.06]} />
      </mesh>
      <mesh position={[xc, y - h + 0.02, z]} material={M.steelDark} castShadow>
        <boxGeometry args={[len, 0.04, width]} />
      </mesh>
      {Array.from({ length: Math.floor(len / 0.6) }, (_, i) => (
        <mesh
          key={i}
          position={[x0 + 0.3 + i * 0.6, y - 0.005, z + width / 2 - 0.05]}
          material={M.steelDark}
        >
          <cylinderGeometry args={[0.018, 0.018, 0.02, 8]} />
        </mesh>
      ))}
    </>
  );
}

/** Tubular safety railing through a list of [x, y] floor points. */
export function Railing({
  points,
  z,
  height = 1.05,
  material = M.yellow,
  collide = true,
}: {
  points: [number, number][];
  z: number;
  height?: number;
  material?: Material;
  collide?: boolean;
}) {
  return (
    <group>
      {points.map(([x, y], i) => (
        <group key={`p${i}`}>
          <Tube a={[x, y, z]} b={[x, y + height, z]} r={0.035} material={material} />
          {collide && (
            <RigidBody type="fixed" colliders={false} position={[x, y + height / 2, z]}>
              <CuboidCollider args={[0.04, height / 2, 0.04]} />
            </RigidBody>
          )}
        </group>
      ))}
      {points.slice(1).map(([x, y], i) => {
        const [px, py] = points[i];
        const len = Math.hypot(x - px, y - py);
        const angle = Math.atan2(y - py, x - px);
        return (
          <group key={`r${i}`}>
            <Tube a={[px, py + height, z]} b={[x, y + height, z]} r={0.032} material={material} />
            <Tube
              a={[px, py + height * 0.52, z]}
              b={[x, y + height * 0.52, z]}
              r={0.024}
              material={material}
            />
            {collide && (
              <RigidBody
                type="fixed"
                colliders={false}
                position={[(px + x) / 2, (py + y) / 2 + height, z]}
                rotation={[0, 0, angle]}
              >
                <CuboidCollider args={[len / 2, 0.035, 0.035]} />
              </RigidBody>
            )}
          </group>
        );
      })}
    </group>
  );
}

/** Braced wooden crate. Only the camera-facing side is detailed. */
export function Crate({
  position,
  size = 1,
  rotationY = 0,
  collide = true,
}: {
  position: V3;
  size?: number;
  rotationY?: number;
  collide?: boolean;
}) {
  const s = size;
  const b = s * 0.11;
  const f = s / 2 + 0.012;
  const diag = Math.hypot(s - b * 2, s - b * 2);
  return (
    <>
      {collide && (
        <RigidBody
          type="fixed"
          colliders={false}
          position={position}
          rotation={[0, rotationY, 0]}
          userData={{ label: "a crate" }}
        >
          <CuboidCollider args={[s / 2, s / 2, s / 2]} position={[0, s / 2, 0]} />
        </RigidBody>
      )}
      <group position={position} rotation={[0, rotationY, 0]}>
        <mesh position={[0, s / 2, 0]} material={M.wood} castShadow receiveShadow>
          <boxGeometry args={[s * 0.97, s * 0.97, s * 0.97]} />
        </mesh>
        {[f, -f].map((zz) => (
          <group key={zz} position={[0, s / 2, zz]}>
            <mesh position={[0, s / 2 - b / 2, 0]} material={M.woodFrame} castShadow>
              <boxGeometry args={[s, b, 0.04]} />
            </mesh>
            <mesh position={[0, -s / 2 + b / 2, 0]} material={M.woodFrame}>
              <boxGeometry args={[s, b, 0.04]} />
            </mesh>
            <mesh position={[s / 2 - b / 2, 0, 0]} material={M.woodFrame}>
              <boxGeometry args={[b, s, 0.045]} />
            </mesh>
            <mesh position={[-s / 2 + b / 2, 0, 0]} material={M.woodFrame}>
              <boxGeometry args={[b, s, 0.045]} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 4]} material={M.woodFrame}>
              <boxGeometry args={[diag, b * 0.9, 0.035]} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, s + 0.01, 0]} material={M.woodFrame}>
          <boxGeometry args={[s, 0.03, b]} />
        </mesh>
      </group>
    </>
  );
}

export function Cone({ position, collide = true }: { position: V3; collide?: boolean }) {
  return (
    <>
      {collide && (
        <RigidBody type="fixed" colliders={false} position={position}>
          <CuboidCollider args={[0.17, 0.33, 0.17]} position={[0, 0.33, 0]} />
        </RigidBody>
      )}
      <group position={position}>
        <mesh position={[0, 0.025, 0]} material={M.orangeDark} castShadow receiveShadow>
          <boxGeometry args={[0.44, 0.05, 0.44]} />
        </mesh>
        <mesh position={[0, 0.36, 0]} material={M.orange} castShadow>
          <cylinderGeometry args={[0.03, 0.17, 0.64, 24]} />
        </mesh>
        <mesh position={[0, 0.3, 0]} material={M.white}>
          <cylinderGeometry args={[0.116, 0.134, 0.1, 24]} />
        </mesh>
        <mesh position={[0, 0.5, 0]} material={M.white}>
          <cylinderGeometry args={[0.07, 0.087, 0.08, 24]} />
        </mesh>
      </group>
    </>
  );
}

export function Pallet({ position, collide = true }: { position: V3; collide?: boolean }) {
  return (
    <>
      {collide && (
        <RigidBody type="fixed" colliders={false} position={position} userData={{ label: "a pallet" }}>
          <CuboidCollider args={[0.6, 0.08, 0.5]} position={[0, 0.08, 0]} />
        </RigidBody>
      )}
      <group position={position}>
        {[-0.45, 0, 0.45].map((z) => (
          <mesh key={z} position={[0, 0.05, z]} material={M.woodDark} castShadow>
            <boxGeometry args={[1.2, 0.1, 0.1]} />
          </mesh>
        ))}
        {[-0.5, -0.25, 0, 0.25, 0.5].map((x) => (
          <mesh key={x} position={[x, 0.13, 0]} material={M.wood} castShadow receiveShadow>
            <boxGeometry args={[0.18, 0.04, 1.0]} />
          </mesh>
        ))}
      </group>
    </>
  );
}

/** Industrial dome pendant: ceiling rose, ribbed ballast, enamel shade, wire cage and glowing bulb. */
export function Lamp({
  position,
  cable = 5,
  scale = 1,
  glow = 2.2,
}: {
  position: V3;
  cable?: number;
  scale?: number;
  glow?: number;
}) {
  return (
    <group position={position} scale={scale}>
      {/* Ceiling rose canopy & cord */}
      <mesh position={[0, cable, 0]} material={M.steelDark}>
        <cylinderGeometry args={[0.075, 0.06, 0.04, 12]} />
      </mesh>
      <Tube a={[0, 0.28, 0]} b={[0, cable, 0]} r={0.013} material={M.black} cast={false} />
      {/* Ribbed industrial ballast housing & strain relief collar */}
      <mesh position={[0, 0.25, 0]} material={M.steelDark}>
        <cylinderGeometry args={[0.055, 0.075, 0.14, 14]} />
      </mesh>
      <mesh position={[0, 0.16, 0]} material={M.steel}>
        <cylinderGeometry args={[0.085, 0.11, 0.07, 14]} />
      </mesh>
      {/* Enamel dome shade with rolled lower rim & bright inner reflector */}
      <mesh position={[0, 0.0, 0]} material={M.lampShade} castShadow>
        <sphereGeometry args={[0.37, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position={[0, 0.005, 0]} rotation={[Math.PI / 2, 0, 0]} material={M.steelDark}>
        <torusGeometry args={[0.37, 0.016, 8, 24]} />
      </mesh>
      <mesh position={[0, 0.0, 0]} rotation={[Math.PI / 2, 0, 0]} material={M.lampUnder}>
        <circleGeometry args={[0.35, 24]} />
      </mesh>
      {/* Protective cage ring & frosted glowing bulb */}
      <mesh position={[0, -0.1, 0]} rotation={[Math.PI / 2, 0, 0]} material={M.steelDark}>
        <torusGeometry args={[0.145, 0.009, 6, 16]} />
      </mesh>
      <mesh position={[0, -0.05, 0]} material={M.bulb}>
        <sphereGeometry args={[0.105, 16, 12]} />
      </mesh>
      <sprite position={[0, -0.1, 0]} scale={[glow, glow, 1]} material={glowSprite} />
    </group>
  );
}

/** Rising, fading puffs of steam made of soft sprites. */
export function Steam({
  position,
  count = 6,
  height = 3,
  scale = 1.6,
}: {
  position: V3;
  count?: number;
  height?: number;
  scale?: number;
}) {
  const sprites = useRef<(Sprite | null)[]>([]);
  const mats = useMemo(
    () =>
      Array.from(
        { length: count },
        () =>
          new SpriteMaterial({
            map: radial(),
            color: "#d6dcef",
            transparent: true,
            opacity: 0.2,
            depthWrite: false,
          }),
      ),
    [count],
  );
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    sprites.current.forEach((sp, i) => {
      if (!sp) return;
      const p = (t * 0.22 + i / count) % 1;
      sp.position.set(Math.sin(t * 0.6 + i) * 0.25 * p, p * height, Math.cos(t * 0.4 + i) * 0.15);
      const s = scale * (0.4 + p * 1.4);
      sp.scale.set(s, s, 1);
      mats[i].opacity = Math.sin(p * Math.PI) * 0.22;
    });
  });
  return (
    <group position={position}>
      {mats.map((m, i) => (
        <sprite key={i} ref={(el) => (sprites.current[i] = el)} material={m} />
      ))}
    </group>
  );
}

export function LightShaft({
  position,
  rotation = [0, 0, 0],
  size = [2.5, 10] as [number, number],
  opacity,
}: {
  position: V3;
  rotation?: V3;
  size?: [number, number];
  opacity?: number;
}) {
  const material = useMemo(() => {
    if (opacity === undefined) return shaftMaterial;
    const m = shaftMaterial.clone();
    m.opacity = opacity;
    return m;
  }, [opacity]);
  return (
    <mesh position={position} rotation={rotation} material={material}>
      <planeGeometry args={size} />
    </mesh>
  );
}

/** Atmospheric haze card: thicker near the floor, fading upward. */
export function Haze({
  position,
  size,
  color,
  opacity = 0.18,
}: {
  position: V3;
  size: [number, number];
  color: string;
  opacity?: number;
}) {
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        map: fadeUpTexture(),
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    [color, opacity],
  );
  return (
    <mesh position={position} material={material}>
      <planeGeometry args={size} />
    </mesh>
  );
}

export function SteelColumn({
  x,
  z,
  y0 = -1.6,
  height = 12,
  material = M.steel,
}: {
  x: number;
  z: number;
  y0?: number;
  height?: number;
  material?: Material;
}) {
  const y = y0 + height / 2;
  return (
    <group>
      <mesh position={[x, y, z]} material={material} castShadow>
        <boxGeometry args={[0.08, height, 0.36]} />
      </mesh>
      <mesh position={[x - 0.16, y, z]} material={material} castShadow>
        <boxGeometry args={[0.04, height, 0.4]} />
      </mesh>
      <mesh position={[x + 0.16, y, z]} material={material}>
        <boxGeometry args={[0.04, height, 0.4]} />
      </mesh>
    </group>
  );
}

export function Truss({
  x0,
  x1,
  y,
  z,
  depth = 1,
  material = M.steelDark,
}: {
  x0: number;
  x1: number;
  y: number;
  z: number;
  depth?: number;
  material?: Material;
}) {
  const len = x1 - x0;
  const bays = Math.max(1, Math.round(len / 1.5));
  const w = len / bays;
  return (
    <group>
      <mesh position={[(x0 + x1) / 2, y, z]} material={material}>
        <boxGeometry args={[len, 0.12, 0.14]} />
      </mesh>
      <mesh position={[(x0 + x1) / 2, y - depth, z]} material={material}>
        <boxGeometry args={[len, 0.12, 0.14]} />
      </mesh>
      {Array.from({ length: bays }, (_, i) => (
        <Tube
          key={i}
          a={[x0 + i * w, i % 2 ? y : y - depth, z]}
          b={[x0 + (i + 1) * w, i % 2 ? y - depth : y, z]}
          r={0.04}
          material={material}
          cast={false}
        />
      ))}
    </group>
  );
}

/** Background pallet racking loaded with crates and boxes. */
export function Rack({
  x,
  z,
  width = 4.2,
  levels = 4,
  seed = 1,
  y0 = -1.6,
}: {
  x: number;
  z: number;
  width?: number;
  levels?: number;
  seed?: number;
  y0?: number;
}) {
  const r = useMemo(() => rng(seed), [seed]);
  const items = useMemo(() => {
    const out: { p: V3; s: V3; m: Material }[] = [];
    for (let l = 0; l < levels; l++) {
      let cx = x - width / 2 + 0.15;
      while (cx < x + width / 2 - 0.6) {
        const w = 0.6 + r() * 0.6;
        const h = 0.5 + r() * 0.75;
        if (r() > 0.18) {
          out.push({
            p: [cx + w / 2, y0 + l * 1.7 + 0.12 + h / 2, z],
            s: [w - 0.06, h, 0.9],
            m: r() > 0.5 ? M.cardboard : M.wood,
          });
        }
        cx += w;
      }
    }
    return out;
  }, [r, x, z, width, levels, y0]);
  const height = levels * 1.7 + 0.4;
  return (
    <group>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[x + (side * width) / 2, y0 + height / 2, z]}
          material={M.blueSteel}
        >
          <boxGeometry args={[0.1, height, 1.1]} />
        </mesh>
      ))}
      {Array.from({ length: levels + 1 }, (_, l) => (
        <mesh key={l} position={[x, y0 + l * 1.7 + 0.06, z + 0.5]} material={M.blueSteel}>
          <boxGeometry args={[width, 0.12, 0.08]} />
        </mesh>
      ))}
      {items.map((it, i) => (
        <mesh key={i} position={it.p} material={it.m}>
          <boxGeometry args={it.s} />
        </mesh>
      ))}
    </group>
  );
}

/** Wall-mounted multi-pane window glowing with exterior light. */
export function WindowGrid({
  position,
  w,
  h,
  cols = 4,
  rows = 3,
  material = M.windowCool,
  frame = M.steelDark,
}: {
  position: V3;
  w: number;
  h: number;
  cols?: number;
  rows?: number;
  material?: Material;
  frame?: Material;
}) {
  return (
    <group position={position}>
      <mesh material={material}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {Array.from({ length: cols + 1 }, (_, i) => (
        <mesh key={`c${i}`} position={[-w / 2 + (i * w) / cols, 0, 0.03]} material={frame}>
          <boxGeometry args={[0.08, h, 0.06]} />
        </mesh>
      ))}
      {Array.from({ length: rows + 1 }, (_, i) => (
        <mesh key={`r${i}`} position={[0, -h / 2 + (i * h) / rows, 0.03]} material={frame}>
          <boxGeometry args={[w, 0.08, 0.06]} />
        </mesh>
      ))}
    </group>
  );
}

export function Barrier({
  position,
  rotationY = 0,
  collide = true,
}: {
  position: V3;
  rotationY?: number;
  collide?: boolean;
}) {
  return (
    <>
      {collide && (
        <RigidBody type="fixed" colliders={false} position={position} rotation={[0, rotationY, 0]}>
          <CuboidCollider args={[0.7, 0.5, 0.12]} position={[0, 0.5, 0]} />
        </RigidBody>
      )}
      <group position={position} rotation={[0, rotationY, 0]}>
        <mesh position={[0, 0.78, 0]} material={M.barrier} castShadow>
          <boxGeometry args={[1.4, 0.26, 0.05]} />
        </mesh>
        <mesh position={[0, 0.42, 0]} material={M.barrier} castShadow>
          <boxGeometry args={[1.4, 0.18, 0.05]} />
        </mesh>
        {[-0.6, 0.6].map((x) => (
          <group key={x}>
            <mesh position={[x, 0.48, 0]} material={M.white}>
              <boxGeometry args={[0.06, 0.96, 0.06]} />
            </mesh>
            <mesh position={[x, 0.03, 0]} material={M.black}>
              <boxGeometry args={[0.12, 0.06, 0.5]} />
            </mesh>
          </group>
        ))}
      </group>
    </>
  );
}

/** Concrete steps between two floor heights, with one collider per tread. */
export function Stairs({
  x0,
  y0,
  y1,
  steps,
  run = 0.38,
  z0 = -1.0,
  z1 = 1.0,
  base = -3.2,
}: {
  x0: number;
  y0: number;
  y1: number;
  steps: number;
  run?: number;
  z0?: number;
  z1?: number;
  base?: number;
}) {
  const rise = (y1 - y0) / steps;
  const zc = (z0 + z1) / 2;
  return (
    <group>
      {Array.from({ length: steps }, (_, i) => {
        const top = y0 + rise * (i + 1);
        const h = top - base;
        return (
          <Box
            key={i}
            position={[x0 + run * (i + 0.5), base + h / 2, zc]}
            size={[run, h, z1 - z0]}
            material={M.blockStep}
            rounded={0.02}
          />
        );
      })}
    </group>
  );
}

/** Slowly turning cog for background machinery. */
export function Gear({
  position,
  radius = 0.8,
  teeth = 14,
  speed = 0.2,
  material = M.brass,
  rotation = [0, 0, 0],
}: {
  position: V3;
  radius?: number;
  teeth?: number;
  speed?: number;
  material?: Material;
  rotation?: V3;
}) {
  const ref = useRef<Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z += dt * speed;
  });
  return (
    <group position={position} rotation={rotation}>
      <group ref={ref}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={material} castShadow>
          <cylinderGeometry args={[radius, radius, 0.16, 32]} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={M.machineDark}>
          <cylinderGeometry args={[radius * 0.28, radius * 0.28, 0.2, 16]} />
        </mesh>
        {Array.from({ length: teeth }, (_, i) => {
          const a = (i / teeth) * Math.PI * 2;
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * (radius + 0.07), Math.sin(a) * (radius + 0.07), 0]}
              rotation={[0, 0, a]}
              material={material}
            >
              <boxGeometry args={[0.16, radius * 0.22, 0.16]} />
            </mesh>
          );
        })}
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh
            key={`s${i}`}
            position={[0, 0, 0.09]}
            rotation={[0, 0, (i / 5) * Math.PI * 2]}
            material={M.machineDark}
          >
            <boxGeometry args={[radius * 1.4, 0.08, 0.02]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Machine cabinet with glowing teal readouts. */
export function Machine({
  position,
  size = [1.6, 1.4, 1] as V3,
  collide = false,
}: {
  position: V3;
  size?: V3;
  collide?: boolean;
}) {
  const [w, h, d] = size;
  return (
    <group>
      <Box
        position={[position[0], position[1] + h / 2, position[2]]}
        size={size}
        material={M.machine}
        collide={collide}
        rounded={0.05}
      />
      <mesh
        position={[position[0] - w * 0.18, position[1] + h * 0.66, position[2] + d / 2 + 0.01]}
        material={M.tealGlow}
      >
        <planeGeometry args={[w * 0.32, h * 0.18]} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          position={[
            position[0] + w * (0.12 + i * 0.1),
            position[1] + h * 0.66,
            position[2] + d / 2 + 0.01,
          ]}
          material={i === 2 ? M.amberGlow : M.tealGlow}
        >
          <circleGeometry args={[0.035, 12]} />
        </mesh>
      ))}
      <mesh
        position={[position[0], position[1] + h * 0.3, position[2] + d / 2 + 0.01]}
        material={M.hazard}
      >
        <planeGeometry args={[w * 0.8, 0.12]} />
      </mesh>
    </group>
  );
}

/** Thick pipe running through a list of points, with flanges at each joint. */
export function PipeRun({
  points,
  r = 0.16,
  material = M.steel,
}: {
  points: V3[];
  r?: number;
  material?: Material;
}) {
  return (
    <group>
      {points.slice(1).map((p, i) => (
        <Tube key={i} a={points[i]} b={p} r={r} material={material} />
      ))}
      {points.map((p, i) => (
        <mesh key={`j${i}`} position={p} material={M.steelDark}>
          <sphereGeometry args={[r * 1.18, 14, 10]} />
        </mesh>
      ))}
    </group>
  );
}

/** Background steel mezzanine deck with railing and stacked stock. */
export function Mezzanine({
  x0,
  x1,
  y,
  z,
  depth = 3,
  seed = 1,
}: {
  x0: number;
  x1: number;
  y: number;
  z: number;
  depth?: number;
  seed?: number;
}) {
  const r = useMemo(() => rng(seed), [seed]);
  const stock = useMemo(() => {
    const out: { p: V3; s: V3; m: Material }[] = [];
    let x = x0 + 0.4;
    while (x < x1 - 1) {
      const w = 0.7 + r() * 0.9;
      const h = 0.5 + r() * 1.2;
      if (r() > 0.25)
        out.push({
          p: [x + w / 2, y + 0.12 + h / 2, z - depth * 0.2 + r() * 0.3],
          s: [w - 0.08, h, 0.9 + r() * 0.4],
          m: r() > 0.55 ? M.wood : M.cardboard,
        });
      x += w;
    }
    return out;
  }, [r, x0, x1, y, z, depth]);
  const len = x1 - x0;
  const posts = Math.max(2, Math.round(len / 4) + 1);
  return (
    <group>
      <mesh position={[(x0 + x1) / 2, y, z]} material={M.steelDark} receiveShadow>
        <boxGeometry args={[len, 0.2, depth]} />
      </mesh>
      <mesh position={[(x0 + x1) / 2, y - 0.25, z + depth / 2 - 0.05]} material={M.steel}>
        <boxGeometry args={[len, 0.3, 0.06]} />
      </mesh>
      {Array.from({ length: posts }, (_, i) => {
        const x = x0 + (i * len) / (posts - 1);
        return (
          <mesh key={i} position={[x, (y - 3.2) / 2 - 0.1, z + depth / 2 - 0.2]} material={M.steel}>
            <boxGeometry args={[0.18, y + 3.2, 0.18]} />
          </mesh>
        );
      })}
      <Railing
        points={Array.from(
          { length: posts },
          (_, i) => [x0 + (i * len) / (posts - 1), y + 0.1] as [number, number],
        )}
        z={z + depth / 2 - 0.08}
        collide={false}
      />
      {stock.map((it, i) => (
        <mesh key={i} position={it.p} material={it.m}>
          <boxGeometry args={it.s} />
        </mesh>
      ))}
    </group>
  );
}
