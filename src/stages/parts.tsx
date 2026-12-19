import { CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import { useMemo } from "react";
import type { Material } from "three";
import { Box, Tube, WindowGrid, type V3 } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { rng } from "@/components/Environment/textures";
import { clipSpan, useStageFrame } from "./frame";
import { SM, signMaterial } from "./materials";

/**
 * Building blocks for the stages. Everything that can touch the pane has a
 * collider matching what is drawn, so nothing is ever hit that cannot be seen.
 * Floors, walls, blocks and backdrops stop at the edge of their stage's
 * stretch of the route (see ./frame), so neighbouring stages never overlap.
 */

/** Walkable slab: its top surface at `top`. */
export function Slab({
  x0,
  x1,
  top,
  z0 = -1.3,
  z1 = 1.3,
  thick = 0.3,
  material = M.concrete,
  label,
}: {
  x0: number;
  x1: number;
  top: number;
  z0?: number;
  z1?: number;
  thick?: number;
  material?: Material;
  label?: string;
}) {
  const span = clipSpan(useStageFrame(), x0, x1);
  if (!span) return null;
  const [a, b] = span;
  return (
    <Box
      position={[(a + b) / 2, top - thick / 2, (z0 + z1) / 2]}
      size={[b - a, thick, z1 - z0]}
      material={material}
      label={label}
    />
  );
}

/** A straight ramp whose top surface runs from (x0, y0) to (x1, y1). */
export function Ramp({
  x0,
  x1,
  y0,
  y1,
  z0 = -1.3,
  z1 = 1.3,
  thick = 0.3,
  material = M.concrete,
  label = "the ramp",
}: {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0?: number;
  z1?: number;
  thick?: number;
  material?: Material;
  label?: string;
}) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const ang = Math.atan2(y1 - y0, x1 - x0);
  return (
    <Box
      position={[
        (x0 + x1) / 2 + (Math.sin(ang) * thick) / 2,
        (y0 + y1) / 2 - (Math.cos(ang) * thick) / 2,
        (z0 + z1) / 2,
      ]}
      size={[len + 0.02, thick, z1 - z0]}
      rotation={[0, 0, ang]}
      material={material}
      label={label}
    />
  );
}

/** Overhead beam across the lane with its underside at `y`, striped as a warning. */
export function Header({
  x,
  y,
  w = 0.3,
  h = 0.3,
  z0 = -1.4,
  z1 = 1.4,
  material = M.beamSteel,
  label = "a low beam",
  stripe = true,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  z0?: number;
  z1?: number;
  material?: Material;
  label?: string;
  stripe?: boolean;
}) {
  return (
    <>
      <Box
        position={[x, y + h / 2, (z0 + z1) / 2]}
        size={[w, h, z1 - z0]}
        material={material}
        label={label}
      />
      {stripe && (
        <mesh position={[x, y + 0.06, z1 + 0.003]} material={M.hazard}>
          <planeGeometry args={[w, 0.12]} />
        </mesh>
      )}
    </>
  );
}

/** Pipe across the lane (axis along z) with a true cylinder collider. */
export function CrossPipe({
  x,
  y,
  r = 0.12,
  z0 = -1.4,
  z1 = 1.4,
  material = M.rust,
  label = "a pipe",
}: {
  x: number;
  y: number;
  r?: number;
  z0?: number;
  z1?: number;
  material?: Material;
  label?: string;
}) {
  const len = z1 - z0;
  const z = (z0 + z1) / 2;
  return (
    <>
      <RigidBody
        type="fixed"
        colliders={false}
        position={[x, y, z]}
        rotation={[Math.PI / 2, 0, 0]}
        userData={{ label }}
      >
        <CylinderCollider args={[len / 2, r]} />
      </RigidBody>
      <mesh position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]} material={material} castShadow>
        <cylinderGeometry args={[r, r, len, 20]} />
      </mesh>
      {[z0 + 0.25, z1 - 0.25].map((zz) => (
        <mesh key={zz} position={[x, y, zz]} rotation={[Math.PI / 2, 0, 0]} material={M.steelDark}>
          <cylinderGeometry args={[r * 1.25, r * 1.25, 0.06, 20]} />
        </mesh>
      ))}
    </>
  );
}

/** Pipe running along the route (axis along x), for floor conduits and wall runs. */
export function RunPipe({
  x0,
  x1,
  y,
  z,
  r = 0.1,
  material = M.steel,
  label = "a conduit",
  collide = true,
}: {
  x0: number;
  x1: number;
  y: number;
  z: number;
  r?: number;
  material?: Material;
  label?: string;
  collide?: boolean;
}) {
  const len = x1 - x0;
  const x = (x0 + x1) / 2;
  return (
    <>
      {collide && (
        <RigidBody
          type="fixed"
          colliders={false}
          position={[x, y, z]}
          rotation={[0, 0, Math.PI / 2]}
          userData={{ label }}
        >
          <CylinderCollider args={[len / 2, r]} />
        </RigidBody>
      )}
      <mesh position={[x, y, z]} rotation={[0, 0, Math.PI / 2]} material={material} castShadow>
        <cylinderGeometry args={[r, r, len, 16]} />
      </mesh>
    </>
  );
}

/**
 * A wall across the lane with an opening: header above, optional sill below,
 * and jambs either side of the opening in depth. Heights are above `floor`.
 */
export function Doorway({
  x,
  floor,
  top,
  sill = 0,
  open = [-0.65, 0.65],
  thick = 0.24,
  wallTop,
  z0 = -1.5,
  z1 = 1.3,
  material = M.concreteDark,
  label = "the door frame",
  frontJamb = true,
}: {
  x: number;
  floor: number;
  top: number;
  sill?: number;
  open?: [number, number];
  thick?: number;
  wallTop?: number;
  z0?: number;
  z1?: number;
  material?: Material;
  label?: string;
  /** The jamb nearest the camera; leave it out where it would hide the worker. */
  frontJamb?: boolean;
}) {
  const roof = wallTop ?? top + 0.7;
  const [a, b] = open;
  return (
    <group>
      <Box
        position={[x, floor + (top + roof) / 2, (z0 + z1) / 2]}
        size={[thick, roof - top, z1 - z0]}
        material={material}
        label={label}
      />
      <mesh position={[x, floor + top + 0.05, z1 + 0.003]} material={M.hazard}>
        <planeGeometry args={[thick, 0.1]} />
      </mesh>
      {sill > 0 && (
        <Box
          position={[x, floor + sill / 2, (a + b) / 2]}
          size={[thick, sill, b - a]}
          material={M.steelDark}
          label="the door sill"
        />
      )}
      <Box
        position={[x, floor + top / 2, (z0 + a) / 2]}
        size={[thick, top, a - z0]}
        material={material}
        label={label}
      />
      {frontJamb && (
        <Box
          position={[x, floor + top / 2, (b + z1) / 2]}
          size={[thick, top, z1 - b]}
          material={material}
          label={label}
        />
      )}
    </group>
  );
}

/** A solid block in the lane or beside it: rack ends, crates, walls, columns. */
export function Block({
  x0,
  x1,
  y0,
  y1,
  z0,
  z1,
  material = M.concreteDark,
  label,
  rounded = 0,
}: {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  material?: Material;
  label?: string;
  rounded?: number;
}) {
  const span = clipSpan(useStageFrame(), x0, x1);
  if (!span) return null;
  const [a, b] = span;
  return (
    <Box
      position={[(a + b) / 2, (y0 + y1) / 2, (z0 + z1) / 2]}
      size={[b - a, y1 - y0, z1 - z0]}
      material={material}
      label={label}
      rounded={rounded}
    />
  );
}

/** Low bumps across the full lane width: they cannot be stepped round, only over. */
export function Bumps({
  x0,
  x1,
  top,
  count,
  seed = 1,
  max = 0.09,
  z0 = -1.0,
  z1 = 1.0,
  material = M.concreteDark,
}: {
  x0: number;
  x1: number;
  top: number;
  count: number;
  seed?: number;
  max?: number;
  z0?: number;
  z1?: number;
  material?: Material;
}) {
  const bumps = useMemo(() => {
    const r = rng(seed);
    const step = (x1 - x0) / count;
    return Array.from({ length: count }, (_, i) => ({
      x: x0 + step * (i + 0.2 + r() * 0.6),
      w: 0.22 + r() * 0.4,
      h: 0.035 + r() * (max - 0.035),
    }));
  }, [x0, x1, count, seed, max]);
  return (
    <>
      {bumps.map((b, i) => (
        <Box
          key={i}
          position={[b.x, top + b.h / 2, (z0 + z1) / 2]}
          size={[b.w, b.h, z1 - z0]}
          material={material}
          rounded={0.015}
          label="uneven ground"
        />
      ))}
    </>
  );
}

/** A painted sign. Text is drawn once per key and shared. */
export function Sign({
  position,
  text,
  w = 1.2,
  h = 0.3,
  fg = "#1c1c1c",
  bg = "#e8b021",
  rotation,
}: {
  position: V3;
  text: string;
  w?: number;
  h?: number;
  fg?: string;
  bg?: string;
  rotation?: V3;
}) {
  const material = useMemo(
    () => signMaterial(`sign-${text}-${bg}`, text, fg, bg, w / h),
    [text, fg, bg, w, h],
  );
  return (
    <mesh position={position} rotation={rotation} material={material}>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
}

/** Paint on the floor: a flat strip marking where to stand or what to avoid. */
export function FloorMark({
  x,
  y,
  z = 0,
  w,
  d,
  material = M.hazard,
}: {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  material?: Material;
}) {
  return (
    <mesh position={[x, y + 0.004, z]} rotation={[-Math.PI / 2, 0, 0]} material={material}>
      <planeGeometry args={[w, d]} />
    </mesh>
  );
}

/** A wall face behind the route. It never collides; it is only there to be seen. */
export function Backwall({
  x0,
  x1,
  y0,
  y1,
  z,
  material = SM.brick,
}: {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
  material?: Material;
}) {
  const span = clipSpan(useStageFrame(), x0, x1);
  if (!span) return null;
  const [a, b] = span;
  return (
    <mesh position={[(a + b) / 2, (y0 + y1) / 2, z]} material={material} receiveShadow>
      <boxGeometry args={[b - a, y1 - y0, 0.3]} />
    </mesh>
  );
}

/** A ceiling slab over the route, with a collider: the pane can and will hit it. */
export function Ceiling({
  x0,
  x1,
  y,
  z0 = -1.4,
  z1 = 1.4,
  thick = 0.3,
  material = M.concreteDark,
  label = "the ceiling",
}: {
  x0: number;
  x1: number;
  y: number;
  z0?: number;
  z1?: number;
  thick?: number;
  material?: Material;
  label?: string;
}) {
  const span = clipSpan(useStageFrame(), x0, x1);
  if (!span) return null;
  const [a, b] = span;
  return (
    <Box
      position={[(a + b) / 2, y + thick / 2, (z0 + z1) / 2]}
      size={[b - a, thick, z1 - z0]}
      material={material}
      label={label}
      cast={false}
    />
  );
}

/** Distant buildings with lit windows, far behind outdoor stages. */
export function Skyline({
  x0,
  x1,
  z,
  y0 = 0,
  seed = 3,
  tall = 18,
  material = SM.plasterDark,
  lit = M.windowDim,
}: {
  x0: number;
  x1: number;
  z: number;
  y0?: number;
  seed?: number;
  tall?: number;
  material?: Material;
  lit?: Material;
}) {
  const frame = useStageFrame();
  // Laid out over the full range and then trimmed, so a stage's skyline looks
  // the same wherever its neighbours happen to cut it off.
  const blocks = useMemo(() => {
    const r = rng(seed);
    const out: { x: number; w: number; h: number; d: number }[] = [];
    let x = x0;
    while (x < x1) {
      const w = 4 + r() * 7;
      const b = { x: x + w / 2, w, h: tall * (0.35 + r() * 0.75), d: 3 + r() * 4 };
      const span = clipSpan(frame, x, x + w);
      if (span) out.push({ ...b, x: (span[0] + span[1]) / 2, w: span[1] - span[0] });
      x += w + 0.6 + r() * 1.6;
    }
    return out;
  }, [x0, x1, seed, tall, frame]);
  return (
    <group>
      {blocks.map((b, i) => (
        <group key={i}>
          <mesh position={[b.x, y0 + b.h / 2, z - b.d / 2]} material={material}>
            <boxGeometry args={[b.w, b.h, b.d]} />
          </mesh>
          {/* Roof parapet trim */}
          <mesh position={[b.x, y0 + b.h + 0.22, z - b.d / 2]} material={M.concreteDark}>
            <boxGeometry args={[b.w + 0.18, 0.44, b.d + 0.16]} />
          </mesh>
          {/* Mechanical penthouse or rooftop tank silhouette */}
          {i % 2 === 0 && b.w > 3.2 && (
            <mesh position={[b.x - b.w * 0.14, y0 + b.h + 1.15, z - b.d * 0.45]} material={M.steelDark}>
              <boxGeometry args={[b.w * 0.36, 1.5, b.d * 0.45]} />
            </mesh>
          )}
          {i % 3 === 1 && b.w > 3.6 && (
            <group position={[b.x + b.w * 0.18, y0 + b.h + 0.4, z - b.d * 0.4]}>
              <mesh position={[0, 1.25, 0]} material={M.woodDark}>
                <cylinderGeometry args={[0.68, 0.72, 1.4, 12]} />
              </mesh>
              <mesh position={[0, 2.15, 0]} material={M.steelDark}>
                <coneGeometry args={[0.78, 0.5, 12]} />
              </mesh>
              <mesh position={[0, 0.35, 0]} material={M.steelDark}>
                <cylinderGeometry args={[0.52, 0.58, 0.7, 8]} />
              </mesh>
            </group>
          )}
          <WindowGrid
            position={[b.x, y0 + b.h * 0.52, z + 0.02]}
            w={b.w * 0.8}
            h={b.h * 0.78}
            cols={Math.max(2, Math.round(b.w / 1.4))}
            rows={Math.max(3, Math.round(b.h / 2.2))}
            material={i % 3 === 0 ? M.windowCool : lit}
          />
        </group>
      ))}
    </group>
  );
}

/** Ground plane far below or around the route, for outdoor stages. */
export function Ground({
  x0,
  x1,
  y,
  z0 = -30,
  z1 = 8,
  material = SM.asphalt,
}: {
  x0: number;
  x1: number;
  y: number;
  z0?: number;
  z1?: number;
  material?: Material;
}) {
  const span = clipSpan(useStageFrame(), x0, x1);
  if (!span) return null;
  const [a, b] = span;
  return (
    <mesh
      position={[(a + b) / 2, y, (z0 + z1) / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      material={material}
      receiveShadow
    >
      <planeGeometry args={[b - a, z1 - z0]} />
    </mesh>
  );
}

/** Handrail along x at depth z, collidable: lean the pane on it and you will know. */
export function Rail({
  x0,
  x1,
  y,
  z,
  height = 1.05,
  material = SM.scaffoldYellow,
  posts = 1.5,
}: {
  x0: number;
  x1: number;
  y: number;
  z: number;
  height?: number;
  material?: Material;
  posts?: number;
}) {
  const n = Math.max(1, Math.round((x1 - x0) / posts));
  return (
    <group>
      <RigidBody type="fixed" colliders={false} userData={{ label: "the handrail" }}>
        <CuboidCollider
          args={[(x1 - x0) / 2, 0.03, 0.03]}
          position={[(x0 + x1) / 2, y + height, z]}
        />
      </RigidBody>
      <Tube a={[x0, y + height, z]} b={[x1, y + height, z]} r={0.03} material={material} />
      <Tube a={[x0, y + height * 0.5, z]} b={[x1, y + height * 0.5, z]} r={0.022} material={material} />
      {Array.from({ length: n + 1 }, (_, i) => {
        const x = x0 + ((x1 - x0) * i) / n;
        return <Tube key={i} a={[x, y, z]} b={[x, y + height, z]} r={0.03} material={material} />;
      })}
    </group>
  );
}
