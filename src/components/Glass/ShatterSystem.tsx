import { useFrame } from "@react-three/fiber";
import { RigidBody } from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  Quaternion,
  TetrahedronGeometry,
  Vector3,
} from "three";
import { rng } from "@/components/Environment/textures";
import { fragmentGroups } from "@/physics/collisionGroups";
import { PHYSICS } from "@/physics/PhysicsConfig";

export type ShatterSnapshot = {
  position: Vector3;
  quaternion: Quaternion;
  linvel: Vector3;
  angvel: Vector3;
  impact: Vector3;
};

const shardMaterial = new MeshPhysicalMaterial({
  color: "#cdeee7",
  transparent: true,
  opacity: 0.6,
  roughness: 0.05,
  metalness: 0.1,
  envMapIntensity: 1.8,
  side: DoubleSide,
  clearcoat: 1,
});
const glitterMaterial = new MeshBasicMaterial({
  color: "#f1fffd",
  transparent: true,
  opacity: 0.9,
});

type Shard = {
  geometry: BufferGeometry;
  position: [number, number, number];
  rotation: [number, number, number];
  linvel: [number, number, number];
  angvel: [number, number, number];
};

function prism(a: [number, number], b: [number, number], c: [number, number], t: number) {
  const h = t / 2;
  const f = [
    [a, b, c, h],
    [a, c, b, -h],
  ] as const;
  const pos: number[] = [];
  for (const [p, q, r, z] of f) pos.push(p[0], p[1], z, q[0], q[1], z, r[0], r[1], z);
  const edges: [[number, number], [number, number]][] = [
    [a, b],
    [b, c],
    [c, a],
  ];
  for (const [p, q] of edges) {
    pos.push(p[0], p[1], h, p[0], p[1], -h, q[0], q[1], -h);
    pos.push(p[0], p[1], h, q[0], q[1], -h, q[0], q[1], h);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Splits the pane into ~30 irregular triangular shards with outward impulses. */
function buildShards(s: ShatterSnapshot): Shard[] {
  const r = rng(Math.floor(s.position.x * 1000) + 17);
  const W = PHYSICS.glass.width;
  const H = PHYSICS.glass.height;
  const cols = 3;
  const rows = 5;
  const grid: [number, number][][] = [];
  for (let i = 0; i <= cols; i++) {
    grid[i] = [];
    for (let j = 0; j <= rows; j++) {
      let x = -W / 2 + (W * i) / cols;
      let y = -H / 2 + (H * j) / rows;
      if (i > 0 && i < cols) x += (r() - 0.5) * (W / cols) * 0.6;
      if (j > 0 && j < rows) y += (r() - 0.5) * (H / rows) * 0.6;
      grid[i][j] = [x, y];
    }
  }
  const out: Shard[] = [];
  const euler = new Euler().setFromQuaternion(s.quaternion);
  const rot: [number, number, number] = [euler.x, euler.y, euler.z];
  const tmp = new Vector3();
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const p00 = grid[i][j];
      const p10 = grid[i + 1][j];
      const p01 = grid[i][j + 1];
      const p11 = grid[i + 1][j + 1];
      const tris: [number, number][][] =
        (i + j) % 2
          ? [
              [p00, p10, p11],
              [p00, p11, p01],
            ]
          : [
              [p00, p10, p01],
              [p10, p11, p01],
            ];
      for (const tri of tris) {
        const gx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
        const gy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const local = tri.map(([x, y]) => [x - gx, y - gy] as [number, number]);
        const geometry = prism(local[0], local[1], local[2], PHYSICS.glass.thickness * 0.9);
        const offset = tmp.set(gx, gy, 0).applyQuaternion(s.quaternion);
        const world = offset.clone().add(s.position);
        const spin = new Vector3().crossVectors(s.angvel, offset);
        const out2d = new Vector3(gx - s.impact.x, gy - s.impact.y, (r() - 0.5) * 1.4).normalize();
        const push = out2d.applyQuaternion(s.quaternion).multiplyScalar(1.2 + r() * 1.8);
        const v = s.linvel.clone().add(spin).add(push);
        out.push({
          geometry,
          position: [world.x, world.y, world.z],
          rotation: rot,
          linvel: [v.x, v.y + r() * 1.2, v.z],
          angvel: [(r() - 0.5) * 9, (r() - 0.5) * 9, (r() - 0.5) * 9],
        });
      }
    }
  return out;
}

function Glitter({ snapshot }: { snapshot: ShatterSnapshot }) {
  const count = 90;
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const particles = useMemo(() => {
    const r = rng(99);
    return Array.from({ length: count }, () => {
      const p = new Vector3(
        (r() - 0.5) * PHYSICS.glass.width,
        (r() - 0.5) * PHYSICS.glass.height,
        0,
      )
        .applyQuaternion(snapshot.quaternion)
        .add(snapshot.position);
      const v = new Vector3((r() - 0.5) * 5, r() * 4, (r() - 0.5) * 5).add(snapshot.linvel);
      return { p, v, s: 0.015 + r() * 0.03, life: 0.8 + r() * 0.9 };
    });
  }, [snapshot]);
  const age = useRef(0);
  useFrame((_, delta) => {
    if (!mesh.current) return;
    const dt = Math.min(delta, 0.05);
    age.current += dt;
    particles.forEach((pt, i) => {
      pt.v.y += PHYSICS.gravity * dt;
      pt.p.addScaledVector(pt.v, dt);
      const k = Math.max(0, 1 - age.current / pt.life);
      dummy.position.copy(pt.p);
      dummy.rotation.set(age.current * 9 + i, age.current * 7, 0);
      dummy.scale.setScalar(pt.s * k);
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, count]}
      material={glitterMaterial}
      frustumCulled={false}
    >
      <tetrahedronGeometry args={[1, 0]} />
    </instancedMesh>
  );
}

/**
 * One shard and one speck of glitter, made the way a breakage makes them, for
 * compiling their shaders ahead of time (see GameScene's Precompile): the
 * moment the pane breaks is the worst moment for a stall.
 */
export function shatterWarmup() {
  const group = new Group();
  const shard = new Mesh(prism([0, 0], [0.1, 0], [0, 0.1], 0.01), shardMaterial);
  shard.castShadow = true;
  group.add(shard);
  group.add(new InstancedMesh(new TetrahedronGeometry(1, 0), glitterMaterial, 1));
  return group;
}

export function ShatterSystem({ snapshot }: { snapshot: ShatterSnapshot }) {
  const shards = useMemo(() => buildShards(snapshot), [snapshot]);
  useEffect(() => () => shards.forEach((s) => s.geometry.dispose()), [shards]);
  return (
    <>
      {shards.map((s, i) => (
        <RigidBody
          key={i}
          position={s.position}
          rotation={s.rotation}
          linearVelocity={s.linvel}
          angularVelocity={s.angvel}
          colliders="hull"
          collisionGroups={fragmentGroups}
          linearDamping={0.15}
          angularDamping={0.4}
          restitution={0.2}
          friction={0.6}
        >
          <mesh geometry={s.geometry} material={shardMaterial} castShadow />
        </RigidBody>
      ))}
      <Glitter snapshot={snapshot} />
    </>
  );
}
