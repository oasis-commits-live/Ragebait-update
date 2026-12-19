import { useFrame } from "@react-three/fiber";
import {
  CapsuleCollider,
  CuboidCollider,
  type RapierCollider,
  RigidBody,
  useBeforePhysicsStep,
  type RapierRigidBody,
} from "@react-three/rapier";
import { useMemo, useRef, type ReactNode } from "react";
import { Euler, MeshBasicMaterial, Quaternion, type Group, type Mesh, type MeshStandardMaterial } from "three";
import { audio } from "@/audio/AudioManager";
import { DeliveryVanVisual, WalkerFigure } from "@/components/Environment/Assets";
import { Box, Steam } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { runtime } from "@/game/runtime";
import { isMechanismAudible } from "@/game/stairGait";
import { input } from "@/input/InputSystem";
import { hazardGroups, pushGroups } from "@/physics/collisionGroups";
import { isPlaying, useGameStore } from "@/store/gameStore";
import { useStageFrame } from "./frame";
import { SM, signMaterial } from "./materials";

type V3 = [number, number, number];

/*
 * Mechanisms are written in their stage's local coordinates, inside a group at
 * the stage origin. The physics world is in world coordinates, so each one
 * reads the worker's feet back into local space and adds the origin to every
 * kinematic pose it sets.
 */

const mod = (v: number, m: number) => ((v % m) + m) % m;

/** Offer `id` as the thing to operate while in reach; withdraw it once out of reach. */
function offer(id: string, inReach: boolean, label: string, progress?: number) {
  if (inReach) runtime.interact = { id, label, progress };
  else if (runtime.interact?.id === id) runtime.interact = null;
}

/**
 * A heavy prop the worker shoves with his body: a pallet, a cart. It is solid
 * to him and to the pane, slides with friction, and only turns about the
 * vertical, so it never tips onto the walkway in a way nobody could predict.
 */
export function Pushable({
  position,
  size,
  mass = 40,
  friction = 0.55,
  label,
  rotationY = 0,
  children,
}: {
  position: V3;
  size: V3;
  mass?: number;
  friction?: number;
  label: string;
  rotationY?: number;
  children: ReactNode;
}) {
  return (
    <RigidBody
      colliders={false}
      position={position}
      rotation={[0, rotationY, 0]}
      enabledRotations={[false, true, false]}
      linearDamping={0.8}
      angularDamping={3}
      userData={{ label }}
    >
      <CuboidCollider
        args={[size[0] / 2, size[1] / 2, size[2] / 2]}
        position={[0, size[1] / 2, 0]}
        mass={mass}
        friction={friction}
        collisionGroups={pushGroups}
      />
      {children}
    </RigidBody>
  );
}

/**
 * A loaded pallet on a roller lane that runs into its rack bay. Rollers turn
 * one way only, so it moves in depth and nowhere else: shoulder it from the
 * side and it rolls in; leave it and it stays exactly where it stopped. The
 * bay lamp turns green once its face is behind the aisle line.
 */
export function BayPallet({
  x,
  z,
  clear,
  mass = 70,
  label = "the pallet",
}: {
  x: number;
  /** Centre depth it starts at, sticking out into the aisle. */
  z: number;
  /** Depth its aisle-side face must be behind for the aisle to count as clear. */
  clear: number;
  mass?: number;
  label?: string;
}) {
  const body = useRef<RapierRigidBody>(null);
  const o = useStageFrame();
  const lamp = useMemo(() => SM.amber.clone() as MeshStandardMaterial, []);
  const lit = useRef(false);
  const hx = 0.6;
  const hz = 0.5;
  const top = 0.52;
  useFrame(() => {
    const p = body.current?.translation();
    if (!p) return;
    const home = p.z + hz <= clear;
    if (home !== lit.current) {
      lit.current = home;
      lamp.color.set(home ? "#9cf28e" : "#ffd08a");
      lamp.emissive.set(home ? "#46d43a" : "#ff9b3a");
      if (
        home &&
        isPlaying() &&
        isMechanismAudible(runtime.feet.x - o.x, runtime.feet.y - o.y, x, 0)
      )
        audio.clank(1.1);
    }
  });
  return (
    <>
      <RigidBody
        ref={body}
        colliders={false}
        position={[x, 0.015, z]}
        enabledTranslations={[false, false, true]}
        enabledRotations={[false, false, false]}
        linearDamping={2.6}
        userData={{ label }}
      >
        <CuboidCollider
          args={[hx, top / 2, hz]}
          position={[0, top / 2, 0]}
          mass={mass}
          friction={0.3}
          collisionGroups={pushGroups}
        />
        {[-0.5, 0, 0.5].map((dx) => (
          <mesh key={dx} position={[dx, 0.06, 0]} material={M.woodDark} castShadow>
            <boxGeometry args={[0.12, 0.1, hz * 2]} />
          </mesh>
        ))}
        <mesh position={[0, 0.13, 0]} material={M.wood} castShadow receiveShadow>
          <boxGeometry args={[hx * 2, 0.04, hz * 2]} />
        </mesh>
        {[
          [-0.3, -0.24, 0.56, 0.44],
          [0.3, -0.24, 0.56, 0.44],
          [-0.3, 0.24, 0.56, 0.48],
          [0.3, 0.24, 0.56, 0.44],
        ].map(([dx, dz, w, d], i) => (
          <mesh
            key={i}
            position={[dx, 0.15 + (top - 0.15) / 2, dz]}
            material={i % 2 ? M.cardboard : SM.paper}
            castShadow
          >
            <boxGeometry args={[w, top - 0.15, d]} />
          </mesh>
        ))}
        <mesh position={[0, top + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={M.hazard}>
          <planeGeometry args={[hx * 2 - 0.1, 0.1]} />
        </mesh>
      </RigidBody>
      {/* Roller lane: one direction of travel, in and out of the bay. */}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh
          key={i}
          position={[x, 0.012, clear - 1.0 + i * 0.2]}
          rotation={[0, 0, Math.PI / 2]}
          material={SM.chrome}
        >
          <cylinderGeometry args={[0.025, 0.025, hx * 2 - 0.1, 10]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[x + s * (hx + 0.03), 0.02, clear - 0.2]} material={M.yellow}>
          <boxGeometry args={[0.04, 0.04, 2.0]} />
        </mesh>
      ))}
      <mesh position={[x + hx + 0.12, 1.25, clear - 0.04]} material={lamp}>
        <sphereGeometry args={[0.06, 14, 10]} />
      </mesh>
    </>
  );
}

/**
 * A low flatbed cart on fixed castors: it rolls along the lane and nowhere
 * else, slowly coasting to a stop. Low enough for the pane to pass over, if
 * the pane is carried high enough while you lean on it.
 */
export function Cart({
  x,
  z = 0,
  length = 1.3,
  width = 0.8,
  height = 0.62,
  mass = 55,
  damping = 1.1,
  label = "the cart",
}: {
  x: number;
  z?: number;
  length?: number;
  width?: number;
  height?: number;
  mass?: number;
  damping?: number;
  label?: string;
}) {
  const hx = length / 2;
  const hz = width / 2;
  const deck = 0.34;
  return (
    <RigidBody
      colliders={false}
      position={[x, 0.015, z]}
      enabledTranslations={[true, false, false]}
      enabledRotations={[false, false, false]}
      linearDamping={damping}
      userData={{ label }}
    >
      <CuboidCollider
        args={[hx, height / 2, hz]}
        position={[0, height / 2, 0]}
        mass={mass}
        friction={0.3}
        collisionGroups={pushGroups}
      />
      <mesh position={[0, deck - 0.03, 0]} material={M.steelDark} castShadow receiveShadow>
        <boxGeometry args={[length, 0.06, width]} />
      </mesh>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh
            key={`${sx}${sz}`}
            position={[sx * (hx - 0.12), 0.1, sz * (hz - 0.1)]}
            rotation={[Math.PI / 2, 0, 0]}
            material={SM.tyre}
          >
            <cylinderGeometry args={[0.1, 0.1, 0.06, 14]} />
          </mesh>
        )),
      )}
      {/* Push bar at the back, kept inside the collider so what you see is what you hit */}
      <mesh position={[-hx + 0.03, (deck + height) / 2, 0]} material={M.yellow}>
        <boxGeometry args={[0.05, height - deck, width - 0.06]} />
      </mesh>
      <mesh position={[0.1, deck + (height - deck) / 2, 0]} material={M.cardboard} castShadow>
        <boxGeometry args={[length - 0.4, height - deck, width - 0.12]} />
      </mesh>
    </RigidBody>
  );
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * A platform that rides between two heights on a fixed timetable: wait, travel,
 * wait, travel back. Lamps show green while it waits, amber just before it
 * moves and red while it travels. Whoever stands on it rides with it.
 */
export function Lift({
  x0,
  x1,
  z0 = -1.0,
  z1 = 1.0,
  y0,
  y1,
  wait = 5,
  speed = 0.5,
  phase = 0,
  label = "the hoist",
  lamp,
  children,
}: {
  x0: number;
  x1: number;
  z0?: number;
  z1?: number;
  y0: number;
  y1: number;
  wait?: number;
  speed?: number;
  phase?: number;
  label?: string;
  /** Where the status lamp sits, relative to the deck centre. */
  lamp?: V3;
  children?: ReactNode;
}) {
  const body = useRef<RapierRigidBody>(null);
  const group = useRef<Group>(null);
  const o = useStageFrame();
  const lampMat = useMemo(() => SM.green.clone(), []);
  const lampRef = useRef<Mesh>(null);
  const travel = Math.abs(y1 - y0) / speed;
  const period = 2 * (wait + travel);
  const thick = 0.16;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const state = useRef({ moving: false, warned: -1 });
  /** Deck height and phase at time t; easing in and out jolts the load less, not never. */
  const at = (t: number) => {
    const u = (((t + phase) % period) + period) % period;
    if (u < wait) return { y: y0, mode: "wait" as const, left: wait - u };
    if (u < wait + travel)
      return { y: y0 + (y1 - y0) * smooth((u - wait) / travel), mode: "move" as const, left: 0 };
    if (u < 2 * wait + travel) return { y: y1, mode: "wait" as const, left: 2 * wait + travel - u };
    return {
      y: y1 + (y0 - y1) * smooth((u - 2 * wait - travel) / travel),
      mode: "move" as const,
      left: 0,
    };
  };
  useBeforePhysicsStep(() => {
    const now = at(runtime.time);
    const next = at(runtime.time + runtime.dt);
    body.current?.setNextKinematicTranslation({ x: cx + o.x, y: next.y - thick / 2 + o.y, z: cz });
    const f = { x: runtime.feet.x - o.x, y: runtime.feet.y - o.y, z: runtime.feet.z };
    const onDeck =
      f.x > x0 - 0.1 && f.x < x1 + 0.1 && f.z > z0 && f.z < z1 && Math.abs(f.y - now.y) < 0.08;
    if (onDeck && next.y > now.y) runtime.carrier = next.y - now.y;
    const moving = now.mode === "move";
    const near = isMechanismAudible(f.x, f.y, cx, now.y);
    if (moving !== state.current.moving) {
      state.current.moving = moving;
      if (isPlaying() && near) audio.motor(moving);
    }
    if (!moving && now.left < 1.6 && state.current.warned !== Math.floor(runtime.time / period)) {
      state.current.warned = Math.floor(runtime.time / period);
      if (isPlaying() && near) audio.beep(0.8);
    }
  });
  useFrame((st) => {
    const now = at(runtime.time);
    if (group.current) group.current.position.y = now.y;
    const warn = now.mode === "wait" && now.left < 1.6;
    const blink = Math.sin(st.clock.elapsedTime * 14) > 0;
    const color = now.mode === "move" ? "#ff3020" : warn ? "#ff9b3a" : "#46d43a";
    lampMat.emissive.set(color);
    lampMat.color.set(color);
    lampMat.emissiveIntensity = warn && !blink ? 0.4 : 3;
  });
  return (
    <>
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[cx, y0 - thick / 2, cz]}
        userData={{ label }}
      >
        <CuboidCollider args={[(x1 - x0) / 2, thick / 2, (z1 - z0) / 2]} />
      </RigidBody>
      <group ref={group} position={[0, y0, 0]}>
        {/* 1 mm under its mat, so a deck at rest in a floor never shares the floor's face. */}
        <mesh position={[cx, -thick / 2 - 0.001, cz]} material={SM.scaffold} receiveShadow castShadow>
          <boxGeometry args={[x1 - x0, thick, z1 - z0]} />
        </mesh>
        <mesh position={[cx, 0.003, cz]} rotation={[-Math.PI / 2, 0, 0]} material={M.greenMat}>
          <planeGeometry args={[x1 - x0 - 0.12, z1 - z0 - 0.12]} />
        </mesh>
        <mesh
          ref={lampRef}
          position={[cx + (lamp?.[0] ?? 0), lamp?.[1] ?? 1.2, cz + (lamp?.[2] ?? z1 - cz)]}
          material={lampMat}
        >
          <sphereGeometry args={[0.09, 16, 12]} />
        </mesh>
        {children}
      </group>
    </>
  );
}

/**
 * A site hoist on a dead-man control: it only moves while interact is held,
 * standing still, on the deck or at a call plate. Let go and the brake holds
 * it where it is. Each press drives it toward whichever end it is not at.
 */
export function Hoist({
  x0,
  x1,
  z0 = -0.9,
  z1 = 0.9,
  y0,
  y1,
  speed = 0.45,
  calls = [],
  label = "the hoist deck",
  children,
}: {
  x0: number;
  x1: number;
  z0?: number;
  z1?: number;
  y0: number;
  y1: number;
  speed?: number;
  /** Call plates (x, y of the floor) on the landings, each bringing the deck to it. */
  calls?: { x: number; y: number }[];
  label?: string;
  children?: ReactNode;
}) {
  const id = `hoist-${x0}`;
  const body = useRef<RapierRigidBody>(null);
  const group = useRef<Group>(null);
  const o = useStageFrame();
  const lampMat = useMemo(() => SM.amber.clone() as MeshStandardMaterial, []);
  const h = useRef(y0);
  const goal = useRef(y1);
  const moving = useRef(false);
  const thick = 0.16;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  useBeforePhysicsStep(() => {
    const dt = runtime.dt;
    const f = { x: runtime.feet.x - o.x, y: runtime.feet.y - o.y, z: runtime.feet.z };
    const live = isPlaying();
    const still = Math.abs(runtime.velocity.x) < 0.3 && Math.abs(runtime.velocity.z) < 0.3;
    const onDeck =
      f.x > x0 - 0.05 && f.x < x1 + 0.05 && f.z > z0 && f.z < z1 && Math.abs(f.y - h.current) < 0.1;
    const call = calls.find((c) => Math.abs(f.x - c.x) < 0.45 && Math.abs(f.y - c.y) < 0.15);
    const atEnd = Math.abs(h.current - goal.current) < 1e-4;
    if (onDeck && atEnd) goal.current = Math.abs(h.current - y0) < 1e-3 ? y1 : y0;
    if (call && !onDeck) goal.current = call.y;
    const inReach = live && (onDeck || !!call);
    const there = Math.abs(h.current - goal.current) < 1e-4;
    offer(
      id,
      inReach && !there,
      still ? (goal.current > h.current ? "Hold to raise the hoist" : "Hold to lower the hoist") : "Stand still to drive the hoist",
      (h.current - y0) / (y1 - y0),
    );
    const drive = inReach && still && input.held("interact") && !there;
    const prev = h.current;
    if (drive) {
      const step = speed * dt;
      h.current =
        goal.current > h.current
          ? Math.min(goal.current, h.current + step)
          : Math.max(goal.current, h.current - step);
    }
    if (drive !== moving.current) {
      moving.current = drive;
      if (live) audio.motor(drive);
    }
    if (onDeck && h.current > prev) runtime.carrier = h.current - prev;
    body.current?.setNextKinematicTranslation({
      x: cx + o.x,
      y: h.current - thick / 2 + o.y,
      z: cz,
    });
  });
  useFrame((st) => {
    if (group.current) group.current.position.y = h.current;
    const blink = Math.sin(st.clock.elapsedTime * 10) > 0;
    lampMat.emissiveIntensity = moving.current ? (blink ? 4 : 0.6) : 1.2;
  });
  return (
    <>
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[cx, y0 - thick / 2, cz]}
        userData={{ label }}
      >
        <CuboidCollider args={[(x1 - x0) / 2, thick / 2, (z1 - z0) / 2]} />
      </RigidBody>
      <group ref={group} position={[0, y0, 0]}>
        {/* 1 mm under its mat, so a deck at rest in a floor never shares the floor's face. */}
        <mesh position={[cx, -thick / 2 - 0.001, cz]} material={SM.scaffold} receiveShadow castShadow>
          <boxGeometry args={[x1 - x0, thick, z1 - z0]} />
        </mesh>
        <mesh position={[cx, 0.004, cz]} rotation={[-Math.PI / 2, 0, 0]} material={M.greenMat}>
          <planeGeometry args={[x1 - x0 - 0.12, z1 - z0 - 0.12]} />
        </mesh>
        <mesh position={[x0 + 0.05, 0.6, z0 + 0.06]} material={lampMat}>
          <sphereGeometry args={[0.07, 14, 10]} />
        </mesh>
        <mesh position={[x0 + 0.05, 0.3, z0 + 0.06]} material={M.machine}>
          <boxGeometry args={[0.18, 0.5, 0.12]} />
        </mesh>
        {children}
      </group>
      {calls.map((c) => (
        <mesh key={c.x} position={[c.x, c.y + 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} material={M.hazard}>
          <planeGeometry args={[0.6, 0.6]} />
        </mesh>
      ))}
    </>
  );
}

/**
 * A crane load that comes down into the lane on a fixed timetable: a beacon
 * flashes, it lowers, waits at the bottom, and goes back up. It stops at
 * `low`, about head height; anything taller than that in its way gets hit.
 */
export function TimedLoad({
  x,
  z = 0,
  size,
  high,
  low,
  period,
  phase = 0,
  down = 3.5,
  travel = 1.6,
  warn = 1.8,
  label = "the crane load",
}: {
  x: number;
  z?: number;
  size: V3;
  high: number;
  low: number;
  period: number;
  phase?: number;
  /** Seconds it waits at the bottom. */
  down?: number;
  travel?: number;
  warn?: number;
  label?: string;
}) {
  const body = useRef<RapierRigidBody>(null);
  const load = useRef<Group>(null);
  const cable = useRef<Mesh>(null);
  const o = useStageFrame();
  const beacon = useMemo(() => M.amberGlow.clone() as MeshStandardMaterial, []);
  const lastBeep = useRef(-1);
  /** Height of the load's underside at time t, and whether it is about to move. */
  const at = (t: number) => {
    const u = (((t + phase) % period) + period) % period;
    const up = period - down - 2 * travel;
    if (u < up) return { y: high, warn: u > up - warn };
    if (u < up + travel) return { y: high + (low - high) * smooth((u - up) / travel), warn: true };
    if (u < up + travel + down) return { y: low, warn: u > up + travel + down - warn };
    return { y: low + (high - low) * smooth((u - up - travel - down) / travel), warn: true };
  };
  useBeforePhysicsStep(() => {
    const next = at(runtime.time + runtime.dt);
    body.current?.setNextKinematicTranslation({ x: x + o.x, y: next.y + size[1] / 2 + o.y, z });
    const now = at(runtime.time);
    const tick = Math.floor(runtime.time * 2);
    if (
      now.warn &&
      tick !== lastBeep.current &&
      isPlaying() &&
      Math.abs(runtime.feet.x - o.x - x) < 8
    ) {
      lastBeep.current = tick;
      audio.beep(0.5);
    }
  });
  useFrame((st) => {
    const now = at(runtime.time);
    if (load.current) load.current.position.y = now.y;
    if (cable.current) {
      const len = high + 6 - now.y;
      cable.current.scale.y = len;
      cable.current.position.y = now.y + size[1] + len / 2;
    }
    const blink = Math.sin(st.clock.elapsedTime * 12) > 0;
    beacon.emissiveIntensity = now.warn ? (blink ? 5 : 0.3) : 0.3;
  });
  return (
    <>
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[x, high + size[1] / 2, z]}
        userData={{ label }}
      >
        <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
      </RigidBody>
      <group ref={load} position={[0, high, 0]}>
        <mesh position={[x, size[1] / 2, z]} material={SM.brick} castShadow>
          <boxGeometry args={[size[0] - 0.06, size[1] - 0.12, size[2] - 0.06]} />
        </mesh>
        <mesh position={[x, 0.05, z]} material={M.woodDark}>
          <boxGeometry args={[size[0], 0.1, size[2]]} />
        </mesh>
        <mesh position={[x, size[1] + 0.1, z]} material={beacon}>
          <sphereGeometry args={[0.08, 12, 8]} />
        </mesh>
      </group>
      <mesh ref={cable} position={[x, high + 3, z]} material={M.black}>
        <cylinderGeometry args={[0.015, 0.015, 1, 6]} />
      </mesh>
    </>
  );
}

/**
 * A roller shutter worked by foot pedals, one each side so it can be opened
 * from either way. Standing on a pedal plate, still, and holding interact pumps
 * it up; let go and the worn ratchet lets it creep back down. It stops on the
 * worker's head rather than on him, never on the glass.
 */
export function Shutter({
  x,
  floor,
  open = 3.55,
  z0 = -1.3,
  z1 = 1.3,
  pedals,
  rate = 0.55,
  slip = 0.16,
  start = 0.04,
}: {
  x: number;
  floor: number;
  open?: number;
  z0?: number;
  z1?: number;
  /** Pedal plate centres (x, z). The pump housing stands behind each, away from the camera. */
  pedals: [number, number][];
  rate?: number;
  slip?: number;
  /** Height it is left at when the stage begins; it creeps down from there. */
  start?: number;
}) {
  const id = `shutter-${x}`;
  const body = useRef<RapierRigidBody>(null);
  const panel = useRef<Group>(null);
  const pedalMeshes = useRef<(Mesh | null)[]>([]);
  const pressed = useRef(-1);
  const o = useStageFrame();
  const closed = 0.04;
  const h = useRef(start);
  const lastTooth = useRef(0);
  const pumping = useRef(false);
  const tall = open + 0.4;
  useBeforePhysicsStep(() => {
    const dt = runtime.dt;
    const f = { x: runtime.feet.x - o.x, y: runtime.feet.y - o.y, z: runtime.feet.z };
    const live = isPlaying();
    const plate = live
      ? pedals.findIndex(
          (p) =>
            Math.abs(f.x - p[0]) < 0.42 && Math.abs(f.z - p[1]) < 0.45 && Math.abs(f.y - floor) < 0.15,
        )
      : -1;
    const onPlate = plate >= 0;
    const still = Math.abs(runtime.velocity.x) < 0.3 && Math.abs(runtime.velocity.z) < 0.3;
    pumping.current = onPlate && still && input.held("interact");
    pressed.current = pumping.current ? plate : -1;
    const range = open - closed;
    offer(
      id,
      onPlate,
      still ? "Hold to pump the shutter" : "Stand still to pump",
      (h.current - closed) / range,
    );
    if (pumping.current) h.current = Math.min(open, h.current + rate * dt);
    else {
      // A safety edge: it comes to rest on top of anyone standing in the doorway.
      const under = Math.abs(f.x - x) < 0.32 && f.z > z0 && f.z < z1;
      const rest = under ? 1.86 : closed;
      if (h.current > rest) h.current = Math.max(rest, h.current - slip * dt);
    }
    const tooth = Math.floor(h.current / 0.18);
    if (tooth !== lastTooth.current) {
      lastTooth.current = tooth;
      if (live && isMechanismAudible(f.x, f.y, x, floor, 9, 5))
        audio.clank(pumping.current ? 1 : 0.45);
    }
    body.current?.setNextKinematicTranslation({
      x: x + o.x,
      y: floor + h.current + tall / 2 + o.y,
      z: (z0 + z1) / 2,
    });
  });
  useFrame((st) => {
    if (panel.current) panel.current.position.y = floor + h.current;
    pedalMeshes.current.forEach((m, i) => {
      if (m)
        m.position.y =
          floor + 0.03 + (pressed.current === i ? 0.02 * Math.sin(st.clock.elapsedTime * 18) - 0.02 : 0);
    });
  });
  return (
    <>
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[x, floor + start + tall / 2, (z0 + z1) / 2]}
        userData={{ label: "the shutter" }}
      >
        <CuboidCollider args={[0.05, tall / 2, (z1 - z0) / 2]} />
      </RigidBody>
      <group ref={panel} position={[0, floor + start, 0]}>
        <mesh position={[x, tall / 2, (z0 + z1) / 2]} material={SM.shutter} castShadow>
          <boxGeometry args={[0.1, tall, z1 - z0]} />
        </mesh>
        <mesh position={[x, 0.06, (z0 + z1) / 2]} material={M.hazard}>
          <boxGeometry args={[0.13, 0.12, z1 - z0 + 0.02]} />
        </mesh>
      </group>
      {/* Pedal plates and pump housings */}
      {pedals.map((p, i) => (
        <group key={p.join()}>
          <mesh
            ref={(m) => {
              pedalMeshes.current[i] = m;
            }}
            position={[p[0], floor + 0.03, p[1]]}
            material={M.hazard}
          >
            <boxGeometry args={[0.7, 0.04, 0.8]} />
          </mesh>
          <Box
            position={[p[0], floor + 0.55, p[1] - 0.95]}
            size={[0.5, 1.1, 0.4]}
            material={M.machine}
            rounded={0.04}
          />
          <mesh position={[p[0], floor + 0.9, p[1] - 0.74]} material={M.amberGlow}>
            <planeGeometry args={[0.3, 0.1]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

type RoutePoint = { x: number; y: number; z: number; dx: number; dz: number };

/** A polyline walked at constant speed, looping from its last point back to its first. */
function makeRoute(path: readonly V3[]) {
  const segs: { a: V3; b: V3; len: number; start: number }[] = [];
  let length = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    segs.push({ a, b, len, start: length });
    length += len;
  }
  const at = (s: number, out: RoutePoint) => {
    const u = mod(s, length);
    const seg = segs.find((g) => u < g.start + g.len) ?? segs[segs.length - 1];
    const k = seg.len > 0 ? (u - seg.start) / seg.len : 0;
    const [a, b] = [seg.a, seg.b];
    out.x = a[0] + (b[0] - a[0]) * k;
    out.y = a[1] + (b[1] - a[1]) * k;
    out.z = a[2] + (b[2] - a[2]) * k;
    out.dx = seg.len > 0 ? (b[0] - a[0]) / seg.len : 0;
    out.dz = seg.len > 0 ? (b[2] - a[2]) / seg.len : 0;
    return out;
  };
  return { length, at };
}

export type Person = { offset: number; speed: number };

/**
 * Pedestrians walking a fixed loop: out of one doorway, along the pavement and
 * in at another, then round again unseen behind the shop fronts. The path's
 * first and last points must be out of sight. They are a hazard to the pane,
 * and anyone stepping into their line gets shouldered aside. Their timing never
 * varies, so a gap can be waited for.
 */
export function Walkers({ path, people }: { path: readonly V3[]; people: readonly Person[] }) {
  const o = useStageFrame();
  const route = useMemo(() => makeRoute(path), [path]);
  const coats = [SM.coatA, SM.coatB, SM.coatC, SM.coatD];
  const bodies = useRef<(RapierRigidBody | null)[]>([]);
  const figures = useRef<(Group | null)[]>([]);
  const bumped = useRef<number[]>(people.map(() => -10));
  const p = useMemo<RoutePoint>(() => ({ x: 0, y: 0, z: 0, dx: 0, dz: 0 }), []);
  const posAt = (w: Person, t: number) => route.at(w.offset + w.speed * t, p);
  useBeforePhysicsStep(() => {
    const t = runtime.time;
    const f = { x: runtime.feet.x - o.x, y: runtime.feet.y - o.y, z: runtime.feet.z };
    people.forEach((w, i) => {
      posAt(w, t + runtime.dt);
      bodies.current[i]?.setNextKinematicTranslation({ x: p.x + o.x, y: p.y + 0.9 + o.y, z: p.z });
      // Walking into the worker: a shoulder barge that rocks him back.
      if (
        isPlaying() &&
        Math.abs(f.x - p.x) < 0.42 &&
        Math.abs(f.y - p.y) < 1.2 &&
        Math.abs(f.z - p.z) < 0.42 &&
        t - bumped.current[i] > 1.2
      ) {
        bumped.current[i] = t;
        const dir = p.dx < 0 ? -1 : 1;
        runtime.stagger = 1;
        runtime.staggerDir = dir;
        runtime.velocity.x += p.dx * 0.7;
        runtime.velocity.z += Math.sign(f.z - p.z || 1) * 0.6;
        audio.impact(2);
      }
    });
  });
  useFrame(() => {
    people.forEach((w, i) => {
      const g = figures.current[i];
      if (!g) return;
      posAt(w, runtime.time);
      const phase = (runtime.time * w.speed * 4.2 + i) % (Math.PI * 2);
      g.position.set(p.x, p.y + Math.abs(Math.sin(phase)) * 0.03, p.z);
      g.rotation.y = Math.atan2(-p.dz, p.dx);
      const [legA, legB, armA, armB] = g.children;
      if (legA && legB) {
        legA.rotation.z = Math.sin(phase) * 0.45;
        legB.rotation.z = -Math.sin(phase) * 0.45;
      }
      if (armA && armB) {
        armA.rotation.z = -Math.sin(phase) * 0.38;
        armB.rotation.z = Math.sin(phase) * 0.38;
      }
    });
  });
  const start = (w: Person) => {
    const q = route.at(w.offset, { x: 0, y: 0, z: 0, dx: 0, dz: 0 });
    return [q.x, q.y, q.z] as V3;
  };
  return (
    <>
      {people.map((w, i) => {
        const [sx, sy, sz] = start(w);
        return (
          <group key={`w${i}`}>
            <RigidBody
              ref={(r) => {
                bodies.current[i] = r;
              }}
              type="kinematicPosition"
              colliders={false}
              position={[sx, sy + 0.9, sz]}
              userData={{ label: "a pedestrian" }}
            >
              <CapsuleCollider args={[0.6, 0.24]} collisionGroups={hazardGroups} />
            </RigidBody>
            <group
              ref={(g) => {
                figures.current[i] = g;
              }}
              position={[sx, sy, sz]}
            >
              <WalkerFigure coat={coats[i % coats.length]} variant={i} />
            </group>
          </group>
        );
      })}
    </>
  );
}

/**
 * A pedestrian signal for a one-way-at-a-time footway. It shows WALK only when
 * nobody on the walkers' timetable is in the footway now, or will be for the
 * next `cross` seconds: long enough to get through it. It is computed from the
 * same timetable the walkers follow, so it never lies.
 */
export function FootwaySignal({
  path,
  people,
  zone,
  cross,
  position,
}: {
  path: readonly V3[];
  people: readonly Person[];
  /** The footway, in local x and the depth band in which a walker is inside it. */
  zone: { x0: number; x1: number; zMin: number; zMax?: number };
  cross: number;
  /** Signal head, facing the camera. */
  position: V3;
}) {
  const route = useMemo(() => makeRoute(path), [path]);
  const q = useMemo<RoutePoint>(() => ({ x: 0, y: 0, z: 0, dx: 0, dz: 0 }), []);
  const red = useMemo(() => SM.red.clone() as MeshStandardMaterial, []);
  const green = useMemo(() => SM.green.clone() as MeshStandardMaterial, []);
  const lastBeep = useRef(-1);
  const occupied = (t: number) =>
    people.some((w) => {
      route.at(w.offset + w.speed * t, q);
      return q.x > zone.x0 && q.x < zone.x1 && q.z > zone.zMin && q.z < (zone.zMax ?? Infinity);
    });
  const clear = (t: number) => {
    for (let k = 0; k <= cross; k += 0.25) if (occupied(t + k)) return false;
    return true;
  };
  useFrame((st) => {
    const t = runtime.time;
    const walk = clear(t);
    // Flashing green: still safe to be in it, too late to set off.
    const ending = walk && !clear(t + 2);
    const blink = Math.sin(st.clock.elapsedTime * 9) > 0;
    green.emissive.set("#3bff6a");
    green.emissiveIntensity = walk ? (ending && !blink ? 0.15 : 3.2) : 0.05;
    red.emissive.set("#ff3a24");
    red.emissiveIntensity = walk ? 0.05 : 3.2;
    const tick = Math.floor(t * 2.5);
    if (walk && !ending && tick !== lastBeep.current && isPlaying()) {
      lastBeep.current = tick;
      const f = runtime.feet;
      if (Math.abs(f.x - position[0]) < 30) audio.beep(0.25);
    }
  });
  const [x, y, z] = position;
  return (
    <group>
      <mesh position={[x, (y - 0.4) / 2, z - 0.06]} material={M.steelDark}>
        <boxGeometry args={[0.08, y - 0.4, 0.08]} />
      </mesh>
      <Box position={[x, y, z]} size={[0.34, 0.74, 0.16]} material={M.black} collide={false} />
      <mesh position={[x, y + 0.17, z + 0.082]} material={red}>
        <circleGeometry args={[0.12, 20]} />
      </mesh>
      <mesh position={[x, y - 0.17, z + 0.082]} material={green}>
        <circleGeometry args={[0.12, 20]} />
      </mesh>
    </group>
  );
}

/**
 * A van that cannot get the angle right: on a fixed timetable it backs out of
 * the car park across the pavement to the kerb, waits, and drives back in. The
 * barrier lifts and the beacon flashes for `warn` seconds before it moves.
 * It is solid to the worker and the pane; being in its path while it moves
 * ends the delivery.
 */
export function CarParkVan({
  x,
  zIn,
  zOut,
  wait,
  warn = 2.4,
  hold,
  speed,
  phase = 0,
  floor = 0,
  barrierZ = -1.75,
}: {
  x: number;
  /** Centre depth parked in the car park, and backed out with its tail at the kerb. */
  zIn: number;
  zOut: number;
  wait: number;
  warn?: number;
  hold: number;
  speed: number;
  phase?: number;
  floor?: number;
  barrierZ?: number;
}) {
  const body = useRef<RapierRigidBody>(null);
  const van = useRef<Group>(null);
  const barrier = useRef<Group>(null);
  const o = useStageFrame();
  const beacon = useMemo(() => M.amberGlow.clone() as MeshStandardMaterial, []);
  const reverse = useMemo(() => M.bulb.clone() as MeshStandardMaterial, []);
  const lastBeep = useRef(-1);
  const travel = Math.abs(zOut - zIn) / speed;
  const period = wait + warn + travel + hold + travel;
  const half = { x: 1.0, y: 1.05, z: 2.4 };
  /** Depth, whether it is about to move or moving, and whether it is moving now. */
  const pose = (t: number) => {
    let u = mod(t + phase, period);
    if (u < wait) return { z: zIn, warn: false, moving: false, out: false };
    u -= wait;
    if (u < warn) return { z: zIn, warn: true, moving: false, out: false };
    u -= warn;
    if (u < travel) return { z: zIn + (zOut - zIn) * smooth(u / travel), warn: true, moving: true, out: true };
    u -= travel;
    if (u < hold) return { z: zOut, warn: true, moving: false, out: false };
    u -= hold;
    return { z: zOut + (zIn - zOut) * smooth(u / travel), warn: true, moving: true, out: false };
  };
  useBeforePhysicsStep(() => {
    const p = pose(runtime.time + runtime.dt);
    body.current?.setNextKinematicTranslation({ x: x + o.x, y: floor + half.y + 0.25 + o.y, z: p.z });
    const f = { x: runtime.feet.x - o.x, z: runtime.feet.z };
    const store = useGameStore.getState();
    if (
      isPlaying() &&
      p.moving &&
      Math.abs(f.x - x) < half.x + 0.2 &&
      Math.abs(f.z - p.z) < half.z + 0.2
    ) {
      runtime.lastHit = {
        label: "a van backing out of the car park",
        part: "worker",
        speed,
        amount: 100,
        before: store.integrity,
        time: runtime.time,
      };
      store.fail("struck");
    }
    // The beeper: while warning and while backing out.
    const tick = Math.floor(runtime.time * 2.4);
    if ((p.out || (p.warn && !p.moving && p.z === zIn)) && tick !== lastBeep.current) {
      lastBeep.current = tick;
      if (isPlaying() && Math.abs(f.x - x) < 10) audio.beep(0.5);
    }
  });
  useFrame((st) => {
    const p = pose(runtime.time);
    if (van.current) van.current.position.z = p.z;
    if (barrier.current) {
      const target = p.warn ? Math.PI / 2.3 : 0;
      barrier.current.rotation.z += (target - barrier.current.rotation.z) * 0.12;
    }
    const blink = Math.sin(st.clock.elapsedTime * 12) > 0;
    beacon.emissiveIntensity = p.warn ? (blink ? 5 : 0.3) : 0.2;
    reverse.emissiveIntensity = p.out ? 3 : 0.1;
  });
  return (
    <>
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[x, floor + half.y + 0.25, zIn]}
        userData={{ label: "a van backing out of the car park" }}
      >
        {/* Default groups: a wall to the worker when it stands across the pavement, and to the pane. */}
        <CuboidCollider args={[half.x, half.y, half.z]} />
      </RigidBody>
      {/* Cab toward the car park, back doors toward the street. */}
      <group ref={van} position={[x, floor, zIn]}>
        <DeliveryVanVisual
          bodyMaterial={SM.truckWhite}
          reverseMaterial={reverse}
          width={half.x * 2}
          height={half.y * 2 + 0.25}
          length={half.z * 2}
        />
      </group>
      {/* Barrier arm across the car-park exit, and the beacon on its post */}
      <group position={[x - half.x - 0.45, floor + 1.0, barrierZ]}>
        <mesh position={[0, -0.5, 0]} material={M.steelDark}>
          <boxGeometry args={[0.24, 1.0, 0.24]} />
        </mesh>
        <mesh position={[0, 0.32, 0]} material={beacon}>
          <sphereGeometry args={[0.12, 14, 10]} />
        </mesh>
        <group ref={barrier}>
          <mesh position={[1.3, 0.05, 0]} material={M.barrier}>
            <boxGeometry args={[2.6, 0.08, 0.08]} />
          </mesh>
        </group>
      </group>
    </>
  );
}

/**
 * A fire door across a wall opening, on a release timer. Stand still on a
 * release plate and press interact: it slides open into the wall at once,
 * holds for `hold` seconds while its lamp counts down, then slides shut. Its
 * safety sensor sees the worker in the opening, and holds; it does not see
 * the pane he is carrying ahead of him. Plates on both sides, so it can be
 * opened coming back the other way.
 */
export function FireDoor({
  x,
  floor,
  z0,
  z1,
  clear,
  plates,
  hold = 6,
  label = "the fire door",
}: {
  x: number;
  floor: number;
  z0: number;
  z1: number;
  /** Height of the opening above `floor`; shut, the door fills it. */
  clear: number;
  /** Release plate centres: x, z and the floor height each one stands on. */
  plates: [number, number, number][];
  hold?: number;
  label?: string;
}) {
  const id = `firedoor-${x}`;
  const body = useRef<RapierRigidBody>(null);
  const panel = useRef<Group>(null);
  const plateMeshes = useRef<(Mesh | null)[]>([]);
  const o = useStageFrame();
  const lamp = useMemo(() => SM.amber.clone() as MeshStandardMaterial, []);
  const width = z1 - z0;
  /** How far open, 0 shut to 1 fully in its pocket; and the hold time left. */
  const open = useRef(0);
  const left = useRef(0);
  const pressed = useRef(-1);
  const lastTick = useRef(-1);
  useBeforePhysicsStep(() => {
    const dt = runtime.dt;
    const f = { x: runtime.feet.x - o.x, y: runtime.feet.y - o.y, z: runtime.feet.z };
    const live = isPlaying();
    const plate = live
      ? plates.findIndex(
          (p) =>
            Math.abs(f.x - p[0]) < 0.42 && Math.abs(f.z - p[1]) < 0.45 && Math.abs(f.y - p[2]) < 0.15,
        )
      : -1;
    const still = Math.abs(runtime.velocity.x) < 0.3 && Math.abs(runtime.velocity.z) < 0.3;
    offer(
      id,
      plate >= 0,
      still ? "Press to release the fire door" : "Stand still on the plate",
      left.current / hold,
    );
    pressed.current = plate >= 0 && still && input.held("interact") ? plate : -1;
    if (pressed.current >= 0) {
      if (left.current <= 0 && live) audio.clank(1);
      left.current = hold;
    }
    if (left.current > 0) {
      left.current = Math.max(0, left.current - dt);
      open.current = Math.min(1, open.current + dt * 1.6);
      // The countdown ticks, then hurries over the last two seconds.
      const tick = Math.floor(left.current * (left.current < 2 ? 5 : 1.5));
      if (tick !== lastTick.current) {
        lastTick.current = tick;
        if (live && isMechanismAudible(f.x, f.y, x, floor, 12))
          audio.beep(left.current < 2 ? 0.55 : 0.25);
      }
      if (left.current === 0 && live && isMechanismAudible(f.x, f.y, x, floor, 12)) audio.clank(0.7);
    } else {
      // The sensor sees a body in the opening and holds the door where it is.
      const inOpening = Math.abs(f.x - x) < 0.45 && f.z > z0 - 0.2 && f.z < z1 + 0.2;
      if (!inOpening) open.current = Math.max(0, open.current - dt * 0.6);
    }
    body.current?.setNextKinematicTranslation({
      x: x + o.x,
      y: floor + clear / 2 + o.y,
      z: (z0 + z1) / 2 - open.current * width,
    });
  });
  useFrame((st) => {
    if (panel.current) panel.current.position.z = -open.current * width;
    const blink = Math.sin(st.clock.elapsedTime * 10) > 0;
    const t = left.current;
    lamp.emissive.set(t > 2 ? "#3bff6a" : t > 0 ? "#ffb02e" : "#ff3a24");
    lamp.emissiveIntensity = t > 2 ? 3 : t > 0 ? (blink ? 4 : 0.3) : 2.2;
    plateMeshes.current.forEach((m, i) => {
      if (m) m.position.y = plates[i][2] + (pressed.current === i ? 0.012 : 0.03);
    });
  });
  return (
    <>
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[x, floor + clear / 2, (z0 + z1) / 2]}
        userData={{ label }}
      >
        <CuboidCollider args={[0.04, clear / 2, width / 2]} />
      </RigidBody>
      <group ref={panel}>
        <mesh position={[x, floor + clear / 2, (z0 + z1) / 2]} material={SM.fireDoor} castShadow>
          <boxGeometry args={[0.08, clear, width]} />
        </mesh>
        <mesh position={[x + 0.045, floor + 1.1, (z0 + z1) / 2 + width * 0.3]} material={M.steel}>
          <boxGeometry args={[0.02, 0.05, width * 0.3]} />
        </mesh>
      </group>
      {/* Countdown lamp over the opening, on the side the camera sees */}
      <mesh position={[x - 0.06, floor + clear + 0.25, z1 + 0.05]} material={lamp}>
        <boxGeometry args={[0.1, 0.12, 0.1]} />
      </mesh>
      {plates.map((p, i) => (
        <group key={p.join()}>
          <mesh
            ref={(m) => {
              plateMeshes.current[i] = m;
            }}
            position={[p[0], p[2] + 0.03, p[1]]}
            material={M.hazard}
          >
            <boxGeometry args={[0.7, 0.04, 0.8]} />
          </mesh>
          <mesh position={[p[0], p[2] + 0.052, p[1]]} rotation={[-Math.PI / 2, 0, 0]} material={SM.green}>
            <planeGeometry args={[0.28, 0.28]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/**
 * A shaft platform hung on a counterweight. Empty, it rests at the floor
 * below. Its counterweight cradle sits at the end of a pair of skip rails,
 * behind the lane where nobody can stand on it: roll the skip of blocks along
 * the rails onto the cradle and the platform rises level with the landing, and
 * stays there for as long as the skip does. Its brake never lets it sink with
 * anyone on the deck. The skip runs on the rails and nowhere else, between
 * buffers at both ends, so it can never be lost down a hole.
 */
export function CounterweightLift({
  x0,
  x1,
  z0 = -0.9,
  z1 = 0.9,
  y0,
  y1,
  rail,
  skip,
  load,
  speed = 0.5,
  sink = 0.6,
  label = "the shaft platform",
}: {
  x0: number;
  x1: number;
  z0?: number;
  z1?: number;
  /** Where it rests empty (the floor below) and the landing it rises to. */
  y0: number;
  y1: number;
  /** The skip rails along x on the landing at `y1`, centred at depth z. */
  rail: { x0: number; x1: number; z: number };
  /** Skip centre x at the start. */
  skip: number;
  /** Skip centre x from which its weight is on the cradle. */
  load: number;
  speed?: number;
  sink?: number;
  label?: string;
}) {
  const body = useRef<RapierRigidBody>(null);
  const skipBody = useRef<RapierRigidBody>(null);
  const deck = useRef<Group>(null);
  const tray = useRef<Group>(null);
  const hanger = useRef<Mesh>(null);
  const o = useStageFrame();
  const lamp = useMemo(() => SM.red.clone() as MeshStandardMaterial, []);
  const h = useRef(y0);
  const loaded = useRef(false);
  const moving = useRef(false);
  const thick = 0.16;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const sk = { hx: 0.4, hy: 0.2, hz: 0.38 };
  /** The wheel the rope runs over, high over the cradle end of the rails. */
  const wheelY = y1 + 3.3;
  useBeforePhysicsStep(() => {
    const dt = runtime.dt;
    const p = skipBody.current?.translation();
    const on = !!p && p.x - o.x >= load;
    const f = { x: runtime.feet.x - o.x, y: runtime.feet.y - o.y, z: runtime.feet.z };
    const near = isMechanismAudible(f.x, f.y, cx, h.current);
    if (on !== loaded.current) {
      loaded.current = on;
      if (isPlaying() && near) audio.clank(on ? 1.2 : 0.8);
    }
    const onDeck =
      f.x > x0 - 0.05 && f.x < x1 + 0.05 && f.z > z0 && f.z < z1 && Math.abs(f.y - h.current) < 0.12;
    const prev = h.current;
    if (on) h.current = Math.min(y1, h.current + speed * dt);
    else if (!onDeck) h.current = Math.max(y0, h.current - sink * dt);
    if (onDeck && h.current > prev) runtime.carrier = h.current - prev;
    const now = h.current !== prev;
    if (now !== moving.current) {
      moving.current = now;
      if (isPlaying() && near) audio.motor(now);
      if (!now && isPlaying() && near) audio.clank(0.6);
    }
    body.current?.setNextKinematicTranslation({ x: cx + o.x, y: h.current - thick / 2 + o.y, z: cz });
  });
  useFrame((st) => {
    if (deck.current) deck.current.position.y = h.current;
    if (tray.current) tray.current.position.y = y1 + (loaded.current ? -0.035 : 0);
    if (hanger.current) {
      const len = wheelY - h.current;
      hanger.current.scale.y = len;
      hanger.current.position.y = h.current + len / 2;
    }
    const level = Math.abs(h.current - y1) < 1e-3;
    const blink = Math.sin(st.clock.elapsedTime * 10) > 0;
    const color = level ? "#46d43a" : moving.current ? "#ffb02e" : "#ff3a24";
    lamp.color.set(color);
    lamp.emissive.set(color);
    lamp.emissiveIntensity = moving.current && !blink ? 0.5 : 3;
  });
  const bufferZ: [number, number] = [rail.z - sk.hz + 0.03, -0.92];
  return (
    <>
      {/* The platform */}
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[cx, y0 - thick / 2, cz]}
        userData={{ label }}
      >
        <CuboidCollider args={[(x1 - x0) / 2, thick / 2, (z1 - z0) / 2]} />
      </RigidBody>
      <group ref={deck} position={[0, y0, 0]}>
        {/* 1 mm under its mat, so a deck at rest in a floor never shares the floor's face. */}
        <mesh position={[cx, -thick / 2 - 0.001, cz]} material={SM.scaffold} receiveShadow castShadow>
          <boxGeometry args={[x1 - x0, thick, z1 - z0]} />
        </mesh>
        <mesh position={[cx, 0.003, cz]} rotation={[-Math.PI / 2, 0, 0]} material={M.greenMat}>
          <planeGeometry args={[x1 - x0 - 0.12, z1 - z0 - 0.12]} />
        </mesh>
        {/* Toe boards front and back, and the hanger bar the rope takes */}
        {[x0 + 0.04, x1 - 0.04].map((x) => (
          <mesh key={x} position={[x, 0.05, z0 + 0.1]} material={M.yellow}>
            <boxGeometry args={[0.06, 0.1, 0.2]} />
          </mesh>
        ))}
        <mesh position={[cx, 0.03, z0 + 0.05]} material={M.hazard}>
          <boxGeometry args={[x1 - x0, 0.06, 0.06]} />
        </mesh>
      </group>
      <mesh ref={hanger} position={[cx, (y0 + wheelY) / 2, z0 + 0.05]} material={SM.cable}>
        <boxGeometry args={[0.025, 1, 0.025]} />
      </mesh>
      {/* Rope over the wheels, back to the cradle */}
      <Box position={[(rail.x1 - 0.3 + cx) / 2, wheelY + 0.06, z0 + 0.05]} size={[cx - rail.x1 + 0.3, 0.025, 0.025]} material={SM.cable} collide={false} cast={false} />
      {[cx, rail.x1 - 0.3].map((x) => (
        <mesh key={x} position={[x, wheelY, z0 + 0.05]} rotation={[Math.PI / 2, 0, 0]} material={M.steelDark}>
          <cylinderGeometry args={[0.12, 0.12, 0.06, 18]} />
        </mesh>
      ))}
      <Box position={[(rail.x1 - 0.6 + x1) / 2, wheelY + 0.2, z0 + 0.05]} size={[x1 - rail.x1 + 0.6, 0.16, 0.16]} material={M.beamSteel} collide={false} />
      <Box position={[rail.x1 - 0.3, (y1 + wheelY) / 2, rail.z - sk.hz - 0.06]} size={[0.025, wheelY - y1, 0.025]} material={SM.cable} collide={false} cast={false} />
      <mesh position={[x0 - 0.12, y1 + 1.6, z0 + 0.02]} material={lamp}>
        <boxGeometry args={[0.12, 0.14, 0.1]} />
      </mesh>
      {/* Rails, buffers and the counterweight cradle at the far end */}
      {[rail.z - 0.24, rail.z + 0.24].map((z) => (
        <mesh key={z} position={[(rail.x0 + rail.x1) / 2, y1 + 0.012, z]} material={M.steel}>
          <boxGeometry args={[rail.x1 - rail.x0, 0.024, 0.05]} />
        </mesh>
      ))}
      {[
        [rail.x0 - 0.12, rail.x0],
        [rail.x1, rail.x1 + 0.12],
      ].map(([a, b]) => (
        <Box
          key={a}
          position={[(a + b) / 2, y1 + 0.17, (bufferZ[0] + bufferZ[1]) / 2]}
          size={[b - a, 0.3, bufferZ[1] - bufferZ[0]]}
          material={M.hazard}
          label="a rail buffer"
        />
      ))}
      <group ref={tray} position={[0, y1, 0]}>
        <mesh position={[(load - sk.hx + rail.x1) / 2, 0.01, rail.z]} material={M.steelDark} receiveShadow>
          <boxGeometry args={[rail.x1 - load + sk.hx, 0.02, sk.hz * 2 + 0.12]} />
        </mesh>
        <mesh position={[(load - sk.hx + rail.x1) / 2, 0.022, rail.z + sk.hz + 0.04]} material={M.hazard}>
          <boxGeometry args={[rail.x1 - load + sk.hx, 0.02, 0.05]} />
        </mesh>
      </group>
      {/* The skip of blocks: rolls along its rails, nowhere else */}
      <RigidBody
        ref={skipBody}
        colliders={false}
        position={[skip, y1 + 0.03, rail.z]}
        enabledTranslations={[true, false, false]}
        enabledRotations={[false, false, false]}
        linearDamping={1.3}
        userData={{ label: "the skip of blocks" }}
      >
        <CuboidCollider
          args={[sk.hx, sk.hy, sk.hz]}
          position={[0, sk.hy, 0]}
          mass={90}
          friction={0.3}
          collisionGroups={pushGroups}
        />
        <mesh position={[0, sk.hy + 0.04, 0]} material={M.orange} castShadow receiveShadow>
          <boxGeometry args={[sk.hx * 2, sk.hy * 2 - 0.08, sk.hz * 2]} />
        </mesh>
        {[-0.2, 0.2].flatMap((dx) =>
          [-0.18, 0.18].map((dz) => (
            <mesh key={`${dx}${dz}`} position={[dx, sk.hy * 2 - 0.04, dz]} material={M.block} castShadow>
              <boxGeometry args={[0.36, 0.14, 0.32]} />
            </mesh>
          )),
        )}
        {[-1, 1].flatMap((sx) =>
          [-0.24, 0.24].map((dz) => (
            <mesh key={`${sx}${dz}`} position={[sx * (sk.hx - 0.1), 0.04, dz]} rotation={[0, 0, Math.PI / 2]} material={SM.tyre}>
              <cylinderGeometry args={[0.045, 0.045, 0.04, 12]} />
            </mesh>
          )),
        )}
        <mesh position={[0, sk.hy + 0.02, sk.hz + 0.003]} material={M.hazard}>
          <planeGeometry args={[sk.hx * 2 - 0.1, 0.08]} />
        </mesh>
      </RigidBody>
    </>
  );
}

/**
 * The plant room's exhaust, on a chain of dampers. Air from the fan meets
 * damper 1 first: open to its louvre, it blows out across the ledge there;
 * shut, it passes on to damper 2, and so on; past the last one it goes up the
 * stack, where it harms nobody. Only the first open damper blows, so turning
 * one further along changes nothing you can feel until the air reaches it.
 * Each damper has a plate: stand still on it and press interact to turn it.
 */
export function ExhaustDampers({
  louvres,
  plates,
  start,
  floor,
  wall,
  stack,
}: {
  /** Louvre openings on the wall face, in chain order, each driving its wind gate. */
  louvres: { x0: number; x1: number; y0: number; y1: number; gate: string }[];
  /** One plate per damper: x, z and the floor height it stands on. */
  plates: [number, number, number][];
  /** Which dampers start open to their louvres. */
  start: boolean[];
  floor: number;
  /** Depth of the wall face the louvres are set in. */
  wall: number;
  /** Top of the stack, where the air goes once every damper is shut. */
  stack: V3;
}) {
  const open = useRef(start.slice());
  const held = useRef(-1);
  const o = useStageFrame();
  const slats = useRef<(Group | null)[]>([]);
  const lamps = useMemo(() => louvres.map(() => SM.red.clone() as MeshStandardMaterial), [louvres]);
  const plateLamps = useMemo(() => plates.map(() => SM.amber.clone() as MeshStandardMaterial), [plates]);
  const plume = useRef<Group>(null);
  const angle = useRef(louvres.map((_, i) => (start[i] ? 1 : 0)));
  const outlet = () => open.current.findIndex((v) => v);
  useBeforePhysicsStep(() => {
    const dt = runtime.dt;
    const f = { x: runtime.feet.x - o.x, y: runtime.feet.y - o.y, z: runtime.feet.z };
    const live = isPlaying();
    const still = Math.abs(runtime.velocity.x) < 0.3 && Math.abs(runtime.velocity.z) < 0.3;
    const plate = live
      ? plates.findIndex(
          (p) => Math.abs(f.x - p[0]) < 0.42 && Math.abs(f.z - p[1]) < 0.45 && Math.abs(f.y - p[2]) < 0.15,
        )
      : -1;
    plates.forEach((_, i) => {
      const id = `damper-${plates[0][0]}-${i}`;
      const label = !still
        ? "Stand still on the plate"
        : open.current[i]
          ? `Press to shut louvre ${i + 1}`
          : `Press to open louvre ${i + 1}`;
      offer(id, plate === i, label);
    });
    // One turn per press: holding the button does not keep flipping it.
    const pressing = plate >= 0 && still && input.held("interact");
    if (pressing && held.current !== plate) {
      open.current[plate] = !open.current[plate];
      if (live) audio.clank(1);
    }
    held.current = pressing ? plate : -1;
    // The air spins up and down over a second or so; it never snaps on.
    const out = outlet();
    louvres.forEach((l, i) => {
      const g = runtime.windGates[l.gate] ?? 0;
      const target = out === i ? 1 : 0;
      runtime.windGates[l.gate] = target > g ? Math.min(1, g + dt * 0.9) : Math.max(0, g - dt * 1.4);
    });
  });
  useFrame((st, delta) => {
    const out = outlet();
    louvres.forEach((_, i) => {
      const a = angle.current;
      a[i] += ((open.current[i] ? 1 : 0) - a[i]) * Math.min(1, delta * 6);
      slats.current[i]?.children.forEach((c) => (c.rotation.x = 0.05 + a[i] * 0.95));
      const g = runtime.windGates[louvres[i].gate] ?? 0;
      lamps[i].emissive.set(g > 0.05 ? "#ff3020" : "#2a6b34");
      lamps[i].color.set(g > 0.05 ? "#ff5b4a" : "#3c8a48");
      lamps[i].emissiveIntensity = g > 0.05 ? 1 + 3 * g : 0.6;
    });
    const blink = Math.sin(st.clock.elapsedTime * 6) > 0;
    plateLamps.forEach((m, i) => {
      m.emissive.set(open.current[i] ? "#ff9b3a" : "#46d43a");
      m.emissiveIntensity = open.current[i] && i === out ? (blink ? 3.5 : 1) : 2;
    });
    if (plume.current) plume.current.visible = out < 0;
  });
  return (
    <>
      {louvres.map((l, i) => {
        const w = l.x1 - l.x0;
        const n = Math.max(3, Math.round((l.y1 - l.y0) / 0.22));
        return (
          <group key={l.gate}>
            <mesh position={[(l.x0 + l.x1) / 2, floor + (l.y0 + l.y1) / 2, wall + 0.01]} material={M.steelDark}>
              <boxGeometry args={[w + 0.12, l.y1 - l.y0 + 0.12, 0.04]} />
            </mesh>
            <mesh position={[(l.x0 + l.x1) / 2, floor + (l.y0 + l.y1) / 2, wall + 0.032]} material={M.black}>
              <planeGeometry args={[w, l.y1 - l.y0]} />
            </mesh>
            <group
              ref={(g) => {
                slats.current[i] = g;
              }}
            >
              {Array.from({ length: n }, (_, k) => (
                <mesh
                  key={k}
                  position={[(l.x0 + l.x1) / 2, floor + l.y0 + (k + 0.5) * ((l.y1 - l.y0) / n), wall + 0.05]}
                  material={M.blueSteel}
                >
                  <boxGeometry args={[w - 0.04, (l.y1 - l.y0) / n - 0.01, 0.015]} />
                </mesh>
              ))}
            </group>
            <mesh position={[(l.x0 + l.x1) / 2, floor + l.y1 + 0.22, wall + 0.06]} material={lamps[i]}>
              <sphereGeometry args={[0.07, 14, 10]} />
            </mesh>
            <mesh position={[(l.x0 + l.x1) / 2, floor + l.y1 + 0.42, wall + 0.012]} material={signMaterial(`louvre${i}`, `${i + 1}`, "#14161c", "#e9e3d6", 1)}>
              <planeGeometry args={[0.22, 0.22]} />
            </mesh>
          </group>
        );
      })}
      {plates.map((p, i) => (
        <group key={p.join()}>
          <mesh position={[p[0], p[2] + 0.02, p[1]]} material={M.hazard}>
            <boxGeometry args={[0.7, 0.03, 0.8]} />
          </mesh>
          <mesh position={[p[0], p[2] + 0.037, p[1]]} rotation={[-Math.PI / 2, 0, 0]} material={signMaterial(`damper${i}`, `${i + 1}`, "#14161c", "#e9e3d6", 1)}>
            <planeGeometry args={[0.3, 0.3]} />
          </mesh>
          {/* Amber while its damper is open to the louvre, green once shut */}
          <mesh position={[p[0], p[2] + 0.05, p[1] - 0.3]} material={plateLamps[i]}>
            <boxGeometry args={[0.36, 0.04, 0.08]} />
          </mesh>
        </group>
      ))}
      <group ref={plume} position={stack} visible={false}>
        <Steam position={[0, 0, 0]} count={7} height={3.4} scale={1.8} />
      </group>
    </>
  );
}

/**
 * A glass security gate hung on a hinge at the back of the lane. Badge in at
 * a reader plate and it unlocks, then swings open TOWARD the side you badged
 * in from, sweeping the quarter circle painted on the floor, holds open on a
 * countdown and swings shut again. The leaf can only hurt the pane; its sensor
 * sees the worker's body in the sweep and waits for him, never for the glass.
 * Shut, it stops anyone walking through. Readers on both sides, for the way back.
 */
export function SwingGate({
  x,
  hinge,
  leaf,
  floor,
  plates,
  height = 2.2,
  unlock = 1.4,
  swing = 1.8,
  hold = 7,
  label = "the security gate",
}: {
  /** The gate line across the lane. */
  x: number;
  /** Depth of the hinge, at the back of the lane. */
  hinge: number;
  /** Length of the leaf: shut, it reaches from the hinge across the lane. */
  leaf: number;
  floor: number;
  /** Reader plates: x and z on `floor`. */
  plates: [number, number][];
  height?: number;
  unlock?: number;
  swing?: number;
  hold?: number;
  label?: string;
}) {
  const id = `gate-${x}`;
  const body = useRef<RapierRigidBody>(null);
  const blocker = useRef<RapierCollider>(null);
  const leafGroup = useRef<Group>(null);
  const o = useStageFrame();
  const lamp = useMemo(() => SM.red.clone() as MeshStandardMaterial, []);
  const zoneMat = useMemo(
    () => new MeshBasicMaterial({ color: "#ffb02e", transparent: true, opacity: 0.1, depthWrite: false }),
    [],
  );
  const st = useRef({ phase: "shut" as "shut" | "unlocking" | "opening" | "open" | "closing", a: 0, t: 0, held: false, tick: -1 });
  const q = useMemo(() => new Quaternion(), []);
  const e = useMemo(() => new Euler(), []);
  /** Is a local point inside the leaf's sweep (with a margin), or on the gate line? */
  const inSweep = (px: number, pz: number, margin: number) => {
    const dx = px - x;
    const dz = pz - hinge;
    const onLine = Math.abs(dx) < 0.32 && pz > hinge - 0.1 && pz < hinge + leaf + 0.1;
    return onLine || (dx < margin && dz > -margin && Math.hypot(dx, dz) < leaf + margin);
  };
  useBeforePhysicsStep(() => {
    const dt = runtime.dt;
    const s = st.current;
    const f = { x: runtime.feet.x - o.x, y: runtime.feet.y - o.y, z: runtime.feet.z };
    const live = isPlaying();
    const plate = live
      ? plates.findIndex((p) => Math.abs(f.x - p[0]) < 0.42 && Math.abs(f.z - p[1]) < 0.45 && Math.abs(f.y - floor) < 0.15)
      : -1;
    const still = Math.abs(runtime.velocity.x) < 0.3 && Math.abs(runtime.velocity.z) < 0.3;
    const label =
      !still
        ? "Stand still on the reader"
        : s.phase === "shut"
          ? "Press to badge in"
          : s.phase === "open"
            ? "Press to keep it open"
            : "Gate moving";
    offer(id, plate >= 0, label, s.phase === "open" ? s.t / hold : s.phase === "shut" ? 0 : s.a);
    const press = plate >= 0 && still && input.held("interact");
    if (press && !s.held) {
      if (s.phase === "shut") {
        s.phase = "unlocking";
        s.t = unlock;
        if (live) audio.clank(0.7);
      } else if (s.phase === "open") s.t = hold;
    }
    s.held = press;
    const near = isMechanismAudible(f.x, f.y, x, floor, 12);
    const body0 = inSweep(f.x, f.z, 0.25);
    switch (s.phase) {
      case "unlocking":
        s.t -= dt;
        if (s.t <= 0) {
          s.phase = "opening";
          if (live && near) audio.motor(true);
        }
        break;
      case "opening":
        s.a = Math.min(1, s.a + dt / swing);
        if (s.a >= 1) {
          s.phase = "open";
          s.t = hold;
          if (live && near) {
            audio.motor(false);
            audio.clank(0.9);
          }
        }
        break;
      case "open":
        s.t -= dt;
        if (s.t <= 0) {
          s.phase = "closing";
          if (live && near) audio.motor(true);
        }
        break;
      case "closing":
        // The sensor sees a body in the sweep and waits; the pane it does not see.
        if (!body0) s.a = Math.max(0, s.a - dt / (swing * 1.3));
        if (s.a <= 0) {
          s.phase = "shut";
          if (live && near) {
            audio.motor(false);
            audio.clank(1.1);
          }
        }
        break;
    }
    // Countdown pips while it unlocks and while it is about to close.
    const counting = s.phase === "unlocking" || (s.phase === "open" && s.t < 2.5);
    const tick = counting ? Math.floor(s.t * (s.phase === "unlocking" ? 4 : 3)) : -1;
    if (tick !== s.tick) {
      s.tick = tick;
      if (counting && live && isMechanismAudible(f.x, f.y, x, floor, 10))
        audio.beep(s.phase === "unlocking" ? 0.35 : 0.55);
    }
    const theta = smooth(s.a) * (Math.PI / 2);
    // Shut, the leaf runs from the hinge toward the camera; open, it lies back along the lane.
    const cx = x - Math.sin(theta) * (leaf / 2);
    const cz = hinge + Math.cos(theta) * (leaf / 2);
    q.setFromEuler(e.set(0, -theta, 0));
    body.current?.setNextKinematicTranslation({ x: cx + o.x, y: floor + height / 2 + 0.04 + o.y, z: cz });
    body.current?.setNextKinematicRotation(q);
    blocker.current?.setEnabled(s.phase === "shut");
  });
  useFrame((stt) => {
    const s = st.current;
    const theta = smooth(s.a) * (Math.PI / 2);
    if (leafGroup.current) leafGroup.current.rotation.y = -theta;
    const blink = Math.sin(stt.clock.elapsedTime * 12) > 0;
    const color =
      s.phase === "open" ? (s.t < 2.5 && !blink ? "#ffb02e" : "#46d43a") : s.phase === "shut" ? "#ff3a24" : "#ffb02e";
    lamp.color.set(color);
    lamp.emissive.set(color);
    lamp.emissiveIntensity = s.phase === "unlocking" && !blink ? 0.4 : 3;
    zoneMat.opacity = s.phase === "shut" ? 0.08 : 0.16 + (s.phase === "open" ? 0 : 0.12 * (blink ? 1 : 0));
  });
  return (
    <>
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[x, floor + height / 2 + 0.04, hinge + leaf / 2]}
        userData={{ label }}
      >
        <CuboidCollider args={[0.03, height / 2, leaf / 2]} collisionGroups={hazardGroups} />
      </RigidBody>
      {/* Shut, the gate is a wall to the worker too; open, he walks through its frame. */}
      <RigidBody type="fixed" colliders={false} position={[x, floor + height / 2, hinge + leaf / 2]}>
        <CuboidCollider ref={blocker} args={[0.05, height / 2, leaf / 2]} />
      </RigidBody>
      <group position={[x, floor + 0.04, hinge]}>
        <group ref={leafGroup}>
          <mesh position={[0, height / 2, leaf / 2]} material={M.decorGlass}>
            <boxGeometry args={[0.03, height - 0.1, leaf - 0.1]} />
          </mesh>
          {[0.03, leaf - 0.03].map((z) => (
            <mesh key={z} position={[0, height / 2, z]} material={M.steelDark} castShadow>
              <boxGeometry args={[0.06, height, 0.06]} />
            </mesh>
          ))}
          {[0.04, height - 0.04].map((y) => (
            <mesh key={y} position={[0, y, leaf / 2]} material={M.steelDark}>
              <boxGeometry args={[0.06, 0.08, leaf]} />
            </mesh>
          ))}
          <mesh position={[-0.05, 1.05, leaf - 0.22]} material={M.steel}>
            <boxGeometry args={[0.04, 0.04, 0.3]} />
          </mesh>
        </group>
      </group>
      {/* The sweep, painted on the floor: where the leaf will be */}
      <mesh position={[x, floor + 0.004, hinge]} rotation={[-Math.PI / 2, 0, 0]} material={zoneMat}>
        <circleGeometry args={[leaf, 32, Math.PI, Math.PI / 2]} />
      </mesh>
      <mesh position={[x, floor + 0.006, hinge]} rotation={[-Math.PI / 2, 0, 0]} material={M.hazard}>
        <ringGeometry args={[leaf - 0.05, leaf, 40, 1, Math.PI, Math.PI / 2]} />
      </mesh>
      {/* Hinge post, header and the status lamp */}
      <Box position={[x, floor + (height + 0.6) / 2, hinge - 0.06]} size={[0.12, height + 0.6, 0.12]} material={M.steelDark} label="the gate post" />
      <mesh position={[x - 0.08, floor + height + 0.32, hinge + 0.02]} material={lamp}>
        <boxGeometry args={[0.06, 0.12, 0.12]} />
      </mesh>
      {plates.map((p) => (
        <group key={p.join()}>
          <mesh position={[p[0], floor + 0.02, p[1]]} material={M.hazard}>
            <boxGeometry args={[0.7, 0.03, 0.8]} />
          </mesh>
          <mesh position={[p[0], floor + 0.037, p[1]]} rotation={[-Math.PI / 2, 0, 0]} material={SM.green}>
            <planeGeometry args={[0.26, 0.18]} />
          </mesh>
        </group>
      ))}
    </>
  );
}
