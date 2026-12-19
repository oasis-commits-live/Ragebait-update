import { useFrame } from "@react-three/fiber";
import {
  CuboidCollider,
  RigidBody,
  useBeforePhysicsStep,
  type RapierRigidBody,
} from "@react-three/rapier";
import { useMemo, useRef } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  DoubleSide,
  Euler,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  type Group,
  Quaternion,
  Vector3,
  type Mesh,
} from "three";
import { audio } from "@/audio/AudioManager";
import { runtime } from "@/game/runtime";
import { gateOf, gust, windFactor } from "@/game/wind";
import type { WindZone } from "@/stages/meta";
import { hazardGroups } from "@/physics/collisionGroups";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { useStageFrame } from "@/stages/frame";
import { useGameStore } from "@/store/gameStore";
import { M } from "./materials";
import { rng } from "./textures";

let radial: CanvasTexture | null = null;
/** Soft round falloff used for light pools on the floor. */
function radialTexture() {
  if (radial) return radial;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  radial = new CanvasTexture(c);
  return radial;
}

/**
 * Bundle of steel beams swinging from a crane cable on a fixed pendulum rhythm.
 * Telegraphed three ways: a beacon that strobes as it closes in, an amber light
 * cone and floor marker showing where it is, and a horn when it swings toward the pane.
 */
export function SwingingLoad({
  pivot,
  length,
  amplitude = 0.24,
  floorY,
}: {
  pivot: [number, number, number];
  length: number;
  amplitude?: number;
  floorY: number;
}) {
  const body = useRef<RapierRigidBody>(null);
  const cable = useRef<Mesh>(null);
  const beacon = useRef<Mesh>(null);
  const beam = useRef<Mesh>(null);
  const marker = useRef<Mesh>(null);
  // Drawn in the stage's local frame; the physics body lives in world space.
  const o = useStageFrame();
  const omega = Math.sqrt(-PHYSICS.gravity / length);
  const q = useMemo(() => new Quaternion(), []);
  const e = useMemo(() => new Euler(), []);
  const mats = useMemo(
    () => ({
      beacon: M.amberGlow.clone(),
      beam: new MeshBasicMaterial({
        color: "#ffb347",
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: false,
      }),
      marker: new MeshBasicMaterial({
        map: radialTexture(),
        color: "#ffa23a",
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    }),
    [],
  );
  const pose = (t: number) => {
    const theta = Math.sin(t * omega) * amplitude;
    return {
      x: pivot[0] + Math.sin(theta) * length,
      y: pivot[1] - Math.cos(theta) * length,
      theta,
      vx: Math.cos(t * omega) * amplitude * omega * length,
    };
  };
  useBeforePhysicsStep(() => {
    const p = pose(runtime.time + runtime.dt);
    body.current?.setNextKinematicTranslation({ x: p.x + o.x, y: p.y + o.y, z: pivot[2] });
    q.setFromEuler(e.set(0, 0, p.theta));
    body.current?.setNextKinematicRotation(q);
  });
  useFrame((state) => {
    if (!cable.current || !body.current) return;
    const w = body.current.translation();
    const t = { x: w.x - o.x, y: w.y - o.y, z: w.z };
    const top = new Vector3(...pivot);
    const bottom = new Vector3(t.x, t.y + 0.25, t.z);
    cable.current.position.copy(top).add(bottom).multiplyScalar(0.5);
    const dir = bottom.clone().sub(top);
    cable.current.scale.set(1, dir.length(), 1);
    cable.current.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());

    // Threat: how close the load is to the pane, and whether it is coming toward it.
    const p = pose(runtime.time);
    const gap = runtime.glassPosition.x - w.x;
    const near = Math.max(0, 1 - Math.abs(gap) / 2.6);
    const closing = Math.sign(p.vx) === Math.sign(gap) && Math.abs(gap) < 2.2;
    const clock = state.clock.elapsedTime;
    const rate = 3 + near * 9;
    const flash = Math.max(0, Math.sin(clock * rate * Math.PI));
    mats.beacon.emissiveIntensity = 1 + flash * (2 + near * 6);
    mats.beam.opacity = 0.05 + near * 0.12;
    mats.marker.opacity = 0.25 + near * 0.55 + flash * near * 0.2;
    if (beam.current) {
      const h = t.y - 0.2 - floorY;
      beam.current.position.set(t.x, floorY + h / 2, t.z);
      beam.current.scale.set(1, h, 1);
    }
    marker.current?.position.set(t.x, floorY + 0.015, t.z);
    if (beacon.current) beacon.current.rotation.y = clock * 6;
    const s = useGameStore.getState();
    const active = s.status === "PLAYING" || s.status === "GLASS_DAMAGED";
    if (active && closing && near > 0.35 && Math.abs(runtime.feet.x - o.x - pivot[0]) < 4.5) {
      audio.horn(0.6 + near * 0.6);
    }
  });
  const start = pose(0);
  return (
    <>
      <mesh ref={cable} material={M.black}>
        <cylinderGeometry args={[0.018, 0.018, 1, 6]} />
      </mesh>
      <mesh ref={beam} material={mats.beam}>
        <cylinderGeometry args={[0.32, 0.9, 1, 24, 1, true]} />
      </mesh>
      <mesh ref={marker} rotation={[-Math.PI / 2, 0, 0]} material={mats.marker}>
        <circleGeometry args={[0.9, 32]} />
      </mesh>
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[start.x, start.y, pivot[2]]}
        userData={{ label: "the swinging crane load" }}
      >
        <CuboidCollider args={[0.36, 0.2, 1.2]} collisionGroups={hazardGroups} />
        {[-0.22, 0, 0.22].map((x, i) => (
          <group key={x} position={[x, i === 1 ? 0.06 : -0.06, 0]}>
            <mesh material={M.orange} castShadow>
              <boxGeometry args={[0.16, 0.22, 2.4]} />
            </mesh>
          </group>
        ))}
        {[-0.9, 0.9].map((z) => (
          <mesh key={z} position={[0, 0.02, z]} material={M.hazard}>
            <boxGeometry args={[0.72, 0.06, 0.12]} />
          </mesh>
        ))}
        <mesh position={[0, 0.2, 0]} material={M.steelDark}>
          <boxGeometry args={[0.7, 0.05, 0.08]} />
        </mesh>
        <mesh position={[0, 0.26, 0]} material={M.yellow} castShadow>
          <torusGeometry args={[0.12, 0.03, 8, 16]} />
        </mesh>
        <mesh ref={beacon} position={[0.28, 0.27, 0.5]} material={mats.beacon}>
          <cylinderGeometry args={[0.05, 0.06, 0.1, 12]} />
        </mesh>
      </RigidBody>
    </>
  );
}

/**
 * Giant wall-mounted ventilation fan. Its spin speed follows the same
 * deterministic gust that physically pushes the pane in the vent hall.
 */
export function IndustrialFan({
  position,
  radius = 1.6,
}: {
  position: [number, number, number];
  radius?: number;
}) {
  const blades = useRef<Group>(null);
  const spin = useRef(0);
  useFrame((_, delta) => {
    const g = Math.abs(gust(runtime.time));
    spin.current += Math.min(delta, 0.05) * (2 + g * 14);
    if (blades.current) blades.current.rotation.z = spin.current;
  });
  return (
    <group position={position}>
      <mesh material={M.steelDark} castShadow>
        <boxGeometry args={[radius * 2.4, radius * 2.4, 0.3]} />
      </mesh>
      <mesh position={[0, 0, 0.16]} material={M.black}>
        <circleGeometry args={[radius * 1.02, 40]} />
      </mesh>
      <group ref={blades} position={[0, 0, 0.28]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh
            key={i}
            rotation={[0.35, 0, (i / 5) * Math.PI * 2]}
            position={[0, 0, 0]}
            material={M.steel}
          >
            <boxGeometry args={[radius * 0.34, radius * 1.85, 0.03]} />
          </mesh>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]} material={M.yellow}>
          <cylinderGeometry args={[radius * 0.16, radius * 0.16, 0.18, 20]} />
        </mesh>
      </group>
      {Array.from({ length: 7 }, (_, i) => (
        <mesh
          key={`g${i}`}
          position={[0, 0, 0.42]}
          rotation={[0, 0, (i / 7) * Math.PI]}
          material={M.steel}
        >
          <boxGeometry args={[radius * 2.04, 0.025, 0.025]} />
        </mesh>
      ))}
      {[0.35, 0.7, 1].map((k) => (
        <mesh key={k} position={[0, 0, 0.42]} material={M.steel}>
          <torusGeometry args={[radius * k, 0.02, 6, 40]} />
        </mesh>
      ))}
      <mesh position={[0, radius * 1.32, 0.17]} material={M.ventSign}>
        <planeGeometry args={[2.2, 0.42]} />
      </mesh>
    </group>
  );
}

/** Dust streaks blown across the walkway by the vent hall fan. */
export function WindStreaks({
  x0,
  x1,
  y0,
  y1,
  zone = PHYSICS.wind,
}: {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** The wind zone the streaks visualise; the vent hall's by default. */
  zone?: WindZone;
}) {
  const count = 70;
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: count }, () => ({
      x: x0 + r() * (x1 - x0),
      y: y0 + r() * (y1 - y0),
      o: r(),
      l: 0.5 + r() * 1.4,
    }));
  }, [x0, x1, y0, y1]);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    [],
  );
  useFrame(() => {
    if (!mesh.current) return;
    // A gated zone (an exhaust louvre) shows nothing while no air comes through it.
    const g = (zone.steady ? 1 : gust(runtime.time + (zone.phase ?? 0))) * gateOf(zone);
    const strength = Math.min(1, g);
    const dir = 1;
    material.opacity = (zone.gate ? 0 : 0.04) + strength * 0.3;
    seeds.forEach((s, i) => {
      const p = (runtime.time * (0.5 + strength * 1.6) + s.o) % 1;
      dummy.position.set(
        s.x + Math.sin(i + runtime.time) * 0.3,
        s.y + Math.sin(p * 6 + i) * 0.1,
        dir * (-4 + p * 8),
      );
      // Behind the screens the draught is weaker, so the streaks shrink there.
      dummy.scale.set(1, 1, s.l * (0.25 + strength * windFactor(s.x, zone)));
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, count]}
      material={material}
      frustumCulled={false}
    >
      <boxGeometry args={[0.012, 0.012, 1]} />
    </instancedMesh>
  );
}

/**
 * Three warning lamps over the fan. They forecast the next surge a second
 * before it lands, so the player can duck behind a screen and brace.
 */
export function GustLamps({
  position,
  phase = 0,
}: {
  position: [number, number, number];
  /** Gust clock offset of the wind zone these lamps forecast. */
  phase?: number;
}) {
  const mats = useMemo(() => [0, 1, 2].map(() => M.amberGlow.clone()), []);
  useFrame((st) => {
    const now = gust(runtime.time + phase);
    const soon = gust(runtime.time + phase + PHYSICS.wind.forecast);
    const warning = soon > 0.55 && now < 0.55;
    const blowing = now >= 0.55;
    const clock = st.clock.elapsedTime;
    mats.forEach((m, i) => {
      const chase = Math.max(0, Math.sin(clock * 10 - i * 1.4));
      m.color.set(blowing ? "#ff5b4a" : "#ffd08a");
      m.emissive.set(blowing ? "#ff3020" : "#ff9b3a");
      m.emissiveIntensity = blowing ? 4 : warning ? 1 + chase * 6 : 0.4;
    });
  });
  return (
    <group position={position}>
      <mesh material={M.steelDark}>
        <boxGeometry args={[1.5, 0.34, 0.12]} />
      </mesh>
      {[-0.45, 0, 0.45].map((x, i) => (
        <mesh key={x} position={[x, 0, 0.09]} rotation={[Math.PI / 2, 0, 0]} material={mats[i]}>
          <cylinderGeometry args={[0.11, 0.11, 0.08, 20]} />
        </mesh>
      ))}
    </group>
  );
}

/** Louvred wind screen standing between the fan and the walkway. */
export function WindScreen({ x0, x1, y, z }: { x0: number; x1: number; y: number; z: number }) {
  const width = x1 - x0;
  const height = 4.2;
  const slats = Math.round(height / 0.3);
  return (
    <group>
      <RigidBody
        type="fixed"
        colliders={false}
        position={[(x0 + x1) / 2, y + height / 2, z]}
        userData={{ label: "a wind screen" }}
      >
        <CuboidCollider args={[width / 2, height / 2, 0.06]} />
      </RigidBody>
      {[x0 + 0.05, x1 - 0.05].map((x) => (
        <mesh key={x} position={[x, y + height / 2, z]} material={M.yellow} castShadow>
          <boxGeometry args={[0.1, height, 0.12]} />
        </mesh>
      ))}
      {Array.from({ length: slats }, (_, i) => (
        <mesh
          key={i}
          position={[(x0 + x1) / 2, y + 0.2 + i * 0.3, z]}
          rotation={[0.55, 0, 0]}
          material={M.blueSteel}
          castShadow
        >
          <boxGeometry args={[width - 0.1, 0.24, 0.02]} />
        </mesh>
      ))}
      <mesh position={[(x0 + x1) / 2, y + height + 0.04, z]} material={M.hazard}>
        <boxGeometry args={[width, 0.08, 0.14]} />
      </mesh>
    </group>
  );
}
